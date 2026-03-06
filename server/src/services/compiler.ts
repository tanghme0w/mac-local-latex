import { spawn, ChildProcess } from "child_process"
import fs from "fs"
import path from "path"
import os from "os"
import { v4 as uuidv4 } from "uuid"
import { cleanupDir } from "../utils/cleanup.js"

export type TexEngine = "xelatex" | "pdflatex" | "lualatex"

export interface CompileResult {
  success: boolean
  pdfId?: string
  log: string
  errors: string[]
  duration: number
}

export interface CompileProjectOptions {
  projectId: string
  mainFile: string
  engine?: TexEngine
}

const TEMP_PREFIX = "latex-studio-"
const COMPILE_TIMEOUT = 30000 // 30 seconds per step
const TOTAL_COMPILE_TIMEOUT = 120000 // 120 seconds total for multi-pass

// PDF cache: pdfId -> Buffer (with memory limit)
const pdfCache = new Map<string, { buffer: Buffer; timestamp: number }>()
const MAX_CACHE_SIZE = 10
const MAX_CACHE_MEMORY_MB = 100

// Current compilation process
let currentProcess: ChildProcess | null = null
let xelatexPath = "xelatex"
let pdflatexPath = "pdflatex"
let lualatexPath = "lualatex"
let bibtexPath = "bibtex"
let biberPath = "biber"
let bibtexAvailable = false
let biberAvailable = false

export function setXelatexPath(p: string): void {
  xelatexPath = p
}

export function setPdflatexPath(p: string): void {
  pdflatexPath = p
}

export function setLualatexPath(p: string): void {
  lualatexPath = p
}

export function setBibtexPath(p: string): void {
  bibtexPath = p
  bibtexAvailable = true
}

export function setBiberPath(p: string): void {
  biberPath = p
  biberAvailable = true
}

function getEnginePath(engine: TexEngine): string {
  switch (engine) {
    case "pdflatex": return pdflatexPath
    case "lualatex": return lualatexPath
    case "xelatex":
    default: return xelatexPath
  }
}

/**
 * Clean up old PDF cache entries based on memory usage
 */
function cleanPdfCache(): void {
  let totalMemory = 0
  for (const [, { buffer }] of pdfCache) {
    totalMemory += buffer.length
  }

  if (totalMemory > MAX_CACHE_MEMORY_MB * 1024 * 1024) {
    const entries = Array.from(pdfCache.entries()).sort((a, b) => a[1].timestamp - b[1].timestamp)
    for (const [key] of entries) {
      pdfCache.delete(key)
      totalMemory -= entries[0][1].buffer.length
      if (totalMemory <= MAX_CACHE_MEMORY_MB * 1024 * 1024 * 0.8) {
        break
      }
    }
  }

  if (pdfCache.size > MAX_CACHE_SIZE) {
    const entries = Array.from(pdfCache.entries()).sort((a, b) => a[1].timestamp - b[1].timestamp)
    const toRemove = pdfCache.size - MAX_CACHE_SIZE
    for (let i = 0; i < toRemove; i++) {
      pdfCache.delete(entries[i][0])
    }
  }
}

/**
 * Recursively copy a directory, excluding certain paths
 * Only copies files that don't already exist in destination (incremental)
 */
export function copyDirectoryIncremental(
  src: string,
  dest: string,
  exclude: string[] = []
): void {
  if (!fs.existsSync(src)) {
    throw new Error(`Source directory does not exist: ${src}`)
  }

  const stat = fs.statSync(src)

  if (stat.isDirectory()) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true })
    }

    const entries = fs.readdirSync(src)
    for (const entry of entries) {
      if (
        exclude.some((e) => entry.startsWith(e)) ||
        entry === ".DS_Store" ||
        entry === "project.json"
      ) {
        continue
      }

      const srcPath = path.join(src, entry)
      const destPath = path.join(dest, entry)

      if (!fs.existsSync(destPath)) {
        copyDirectoryIncremental(srcPath, destPath, exclude)
      } else {
        const srcStat = fs.statSync(srcPath)
        const destStat = fs.statSync(destPath)
        if (srcStat.mtimeMs > destStat.mtimeMs) {
          copyDirectoryIncremental(srcPath, destPath, exclude)
        }
      }
    }
  } else {
    const destExists = fs.existsSync(dest)
    if (!destExists) {
      fs.copyFileSync(src, dest)
    } else {
      const srcStat = fs.statSync(src)
      const destStat = fs.statSync(dest)
      if (srcStat.mtimeMs > destStat.mtimeMs) {
        fs.copyFileSync(src, dest)
      }
    }
  }
}

/**
 * Recursively copy a directory (full copy, used as fallback)
 */
export function copyDirectory(
  src: string,
  dest: string,
  exclude: string[] = []
): void {
  if (!fs.existsSync(src)) {
    throw new Error(`Source directory does not exist: ${src}`)
  }

  const stat = fs.statSync(src)

  if (stat.isDirectory()) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true })
    }

    const entries = fs.readdirSync(src)
    for (const entry of entries) {
      if (
        exclude.some((e) => entry.startsWith(e)) ||
        entry === ".DS_Store" ||
        entry === "project.json"
      ) {
        continue
      }

      const srcPath = path.join(src, entry)
      const destPath = path.join(dest, entry)
      copyDirectory(srcPath, destPath, exclude)
    }
  } else {
    fs.copyFileSync(src, dest)
  }
}

export function getPdf(pdfId: string): Buffer | null {
  const entry = pdfCache.get(pdfId)
  return entry ? entry.buffer : null
}

export function cancelCurrent(): void {
  if (currentProcess && !currentProcess.killed) {
    currentProcess.kill("SIGTERM")
    setTimeout(() => {
      if (currentProcess && !currentProcess.killed) {
        currentProcess.kill("SIGKILL")
      }
    }, 2000)
  }
}

export async function compile(texContent: string, engine: TexEngine = "xelatex"): Promise<CompileResult> {
  cancelCurrent()

  const startTime = Date.now()
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), TEMP_PREFIX))
  const texFile = path.join(tmpDir, "document.tex")

  fs.writeFileSync(texFile, texContent, "utf-8")

  return await runCompilation(tmpDir, texFile, startTime, true, engine)
}

/**
 * Get or create a persistent compilation cache directory for a project
 */
function getCompileCacheDir(projectId: string): string {
  const baseDir = path.join(os.tmpdir(), "latex-studio-compile-cache")
  if (!fs.existsSync(baseDir)) {
    fs.mkdirSync(baseDir, { recursive: true })
  }
  const cacheDir = path.join(baseDir, projectId)
  if (!fs.existsSync(cacheDir)) {
    fs.mkdirSync(cacheDir, { recursive: true })
  }
  return cacheDir
}

/**
 * Compile a project with multiple files
 */
export async function compileProject(
  projectId: string,
  projectDir: string,
  mainFile: string,
  engine: TexEngine = "xelatex"
): Promise<CompileResult> {
  cancelCurrent()

  const startTime = Date.now()
  const compileCacheDir = getCompileCacheDir(projectId)

  try {
    copyDirectoryIncremental(projectDir, compileCacheDir, [".git", "__MACOSX"])
  } catch (error) {
    return {
      success: false,
      log: "",
      errors: [`准备项目文件失败: ${error instanceof Error ? error.message : String(error)}`],
      duration: Date.now() - startTime,
    }
  }

  const texFile = path.join(compileCacheDir, mainFile)

  if (!fs.existsSync(texFile)) {
    return {
      success: false,
      log: "",
      errors: [`主文件不存在: ${mainFile}`],
      duration: Date.now() - startTime,
    }
  }

  return await runCompilation(compileCacheDir, texFile, startTime, false, engine)
}

// ============================================================================
// Bibliography detection
// ============================================================================

type BibMode = "none" | "bibtex" | "biber"

/**
 * Analyze .tex source to determine what bibliography tool is needed.
 *
 * Detected patterns (biber):
 *   - \usepackage[...]{biblatex}  /  \usepackage{biblatex}
 *   - \addbibresource{...}
 *   - \usepackage[...,backend=biber,...]{biblatex}
 *
 * Detected patterns (bibtex):
 *   - \bibliography{...}
 *   - \bibliographystyle{...}
 *   - \usepackage[...]{natbib}  /  \usepackage{natbib}
 *   - \usepackage[...,backend=bibtex,...]{biblatex}
 *   - \cite{...} / \citep{...} / \citet{...} combined with .bib files
 *
 * Detected patterns (none):
 *   - \begin{thebibliography}  (manually typed references)
 *   - No bib-related commands at all
 *
 * Also scans all \input / \include files recursively within workDir.
 */
function detectBibMode(texFile: string, workDir: string): BibMode {
  const visited = new Set<string>()
  return detectBibModeRecursive(texFile, workDir, visited)
}

function stripTexComments(content: string): string {
  return content
    .split("\n")
    .map((line) => {
      const idx = line.search(/(?<!\\)%/)
      return idx >= 0 ? line.substring(0, idx) : line
    })
    .join("\n")
}

function detectBibModeRecursive(texFile: string, workDir: string, visited: Set<string>): BibMode {
  const resolved = path.resolve(texFile)
  if (visited.has(resolved)) return "none"
  visited.add(resolved)

  let content: string
  try {
    content = fs.readFileSync(resolved, "utf-8")
  } catch {
    return "none"
  }

  const strippedContent = stripTexComments(content)

  // --- thebibliography environment: manually typed references → no tool needed ---
  if (/\\begin\{thebibliography\}/.test(strippedContent)) {
    return "none"
  }

  // --- biblatex with explicit backend=bibtex → bibtex ---
  const biblatexMatch = strippedContent.match(/\\usepackage\s*\[([^\]]*)\]\s*\{biblatex\}/)
  if (biblatexMatch) {
    const opts = biblatexMatch[1]
    if (/backend\s*=\s*bibtex/.test(opts)) {
      return "bibtex"
    }
    // biblatex defaults to biber
    return "biber"
  }

  // \usepackage{biblatex} without options → biber
  if (/\\usepackage\s*\{biblatex\}/.test(strippedContent)) {
    return "biber"
  }

  // \addbibresource{...} → biber
  if (/\\addbibresource\s*\{/.test(strippedContent)) {
    return "biber"
  }

  // --- natbib package → bibtex ---
  if (/\\usepackage\s*(\[.*?\])?\s*\{natbib\}/.test(strippedContent)) {
    return "bibtex"
  }

  // --- Traditional BibTeX indicators ---
  // \bibliography{...}
  if (/\\bibliography\s*\{/.test(strippedContent)) {
    return "bibtex"
  }
  // \bibliographystyle{...}
  if (/\\bibliographystyle\s*\{/.test(strippedContent)) {
    return "bibtex"
  }

  // --- Heuristic: \cite / \citep / \citet / \citeauthor etc. present ---
  // If the source uses any \cite variant AND there are .bib files, assume bibtex is needed
  if (/\\cite[tp]?\s*[\[{]/.test(strippedContent) || /\\cite(?:author|year|title|num|url|al[tp]?)\s*[\[{]/.test(strippedContent)) {
    if (hasBibFiles(workDir)) {
      return "bibtex"
    }
  }

  // --- Recursively check \input and \include files ---
  const inputRegex = /\\(?:input|include)\s*\{([^}]+)\}/g
  let match: RegExpExecArray | null
  while ((match = inputRegex.exec(strippedContent)) !== null) {
    let includedFile = match[1]
    if (!path.extname(includedFile)) {
      includedFile += ".tex"
    }
    const includedPath = path.resolve(workDir, includedFile)
    const subMode = detectBibModeRecursive(includedPath, workDir, visited)
    if (subMode !== "none") return subMode
  }

  return "none"
}

/**
 * Check if .bib files exist in workDir (flat or referenced)
 */
function hasBibFiles(workDir: string): boolean {
  try {
    const entries = fs.readdirSync(workDir, { recursive: true }) as string[]
    return entries.some((e) => typeof e === "string" && e.endsWith(".bib"))
  } catch {
    return false
  }
}

// ============================================================================
// Spawning helpers
// ============================================================================

interface SpawnResult {
  code: number | null
  stdout: string
  stderr: string
  timedOut: boolean
}

/**
 * Spawn a process and return a promise with collected output.
 * Updates `currentProcess` so cancellation works.
 */
function spawnStep(
  command: string,
  args: string[],
  cwd: string,
  timeout: number
): Promise<SpawnResult> {
  return new Promise<SpawnResult>((resolve) => {
    let stdout = ""
    let stderr = ""
    let timedOut = false

    const proc = spawn(command, args, {
      cwd,
      env: {
        ...process.env,
        HOME: os.homedir(),
        TEXINPUTS: cwd + path.delimiter + (process.env.TEXINPUTS || ""),
        BIBINPUTS: cwd + path.delimiter + (process.env.BIBINPUTS || ""),
        BSTINPUTS: cwd + path.delimiter + (process.env.BSTINPUTS || ""),
      },
    })

    currentProcess = proc

    const timer = setTimeout(() => {
      timedOut = true
      proc.kill("SIGTERM")
      setTimeout(() => {
        if (!proc.killed) proc.kill("SIGKILL")
      }, 2000)
    }, timeout)

    proc.stdout?.on("data", (data) => {
      stdout += data.toString()
    })

    proc.stderr?.on("data", (data) => {
      stderr += data.toString()
    })

    proc.on("close", (code) => {
      clearTimeout(timer)
      currentProcess = null
      resolve({ code, stdout, stderr, timedOut })
    })

    proc.on("error", (err) => {
      clearTimeout(timer)
      currentProcess = null
      resolve({ code: -1, stdout, stderr: stderr + "\n" + err.message, timedOut: false })
    })
  })
}

// ============================================================================
// Main compilation
// ============================================================================

/**
 * Run the full compilation pipeline:
 *
 * - If bibliography is detected:
 *     1) latex  (first pass — generates .aux with citation keys)
 *     2) bibtex / biber  (resolves citations → .bbl)
 *     3) latex  (second pass — inserts bibliography)
 *     4) latex  (third pass — resolves cross-references)
 *
 * - If no bibliography:
 *     1) latex  (single pass)
 *     — If log contains "Rerun" or undefined references, run a second pass.
 */
async function runCompilation(
  workDir: string,
  texFile: string,
  startTime: number,
  cleanupAfterCompile: boolean = true,
  engine: TexEngine = "xelatex"
): Promise<CompileResult> {
  const baseName = path.basename(texFile, ".tex")
  const enginePath = getEnginePath(engine)
  const engineArgs = [
    "-interaction=nonstopmode",
    "-halt-on-error",
    "-file-line-error",
    "-output-directory=" + workDir,
    texFile,
  ]

  // Detect bibliography mode from source
  const bibMode = detectBibMode(texFile, workDir)
  // Even if source has \bibliography, we need actual .bib files
  const bibFilesExist = hasBibFiles(workDir)
  const needsBib = bibMode !== "none" && bibFilesExist
  const useBiber = bibMode === "biber"

  // When bib is needed, the first pass MUST NOT use -halt-on-error because
  // undefined citations (\cite{...}) cause a non-zero exit code before the
  // .aux file is fully written — which is required for bibtex/biber to run.
  const firstPassArgs = needsBib
    ? [
        "-interaction=nonstopmode",
        "-file-line-error",
        "-output-directory=" + workDir,
        texFile,
      ]
    : engineArgs

  let allLogs = ""
  const logSeparator = (step: string) => `\n${"=".repeat(20)} ${step} ${"=".repeat(20)}\n`

  // Log bib detection result
  if (needsBib) {
    allLogs += `[参考文献] 检测到 ${useBiber ? "biblatex (Biber)" : "BibTeX"} 模式，将执行多步编译\n`
  }

  // Helper to check total timeout
  const checkTotalTimeout = (): boolean => {
    return Date.now() - startTime > TOTAL_COMPILE_TIMEOUT
  }

  // ---- PASS 1: First LaTeX run ----
  allLogs += logSeparator("第1次编译 (" + engine + ")")
  const pass1 = await spawnStep(enginePath, firstPassArgs, workDir, COMPILE_TIMEOUT)
  allLogs += pass1.stdout
  if (pass1.stderr) allLogs += "\n--- STDERR ---\n" + pass1.stderr

  if (pass1.timedOut) {
    if (cleanupAfterCompile) cleanupDir(workDir)
    return {
      success: false,
      log: allLogs + "\n\n[编译超时] 第1次编译耗时超过30秒，已自动终止。",
      errors: ["编译超时：第1次编译耗时超过30秒"],
      duration: Date.now() - startTime,
    }
  }

  // For bib workflow, first pass may exit non-zero due to undefined citations — that's expected.
  // Only bail out for non-bib compilations where there's no PDF produced.
  if (!needsBib && pass1.code !== 0) {
    const pdfPath = path.join(workDir, baseName + ".pdf")
    if (!fs.existsSync(pdfPath)) {
      const errors = extractErrors(allLogs)
      if (cleanupAfterCompile) cleanupDir(workDir)
      return {
        success: false,
        log: allLogs,
        errors: errors.length > 0 ? errors : ["编译失败，退出码: " + pass1.code],
        duration: Date.now() - startTime,
      }
    }
  }

  // For bib workflow, verify that .aux was generated (needed by bibtex/biber)
  if (needsBib) {
    const auxPath = path.join(workDir, baseName + ".aux")
    if (!fs.existsSync(auxPath)) {
      const errors = extractErrors(allLogs)
      if (cleanupAfterCompile) cleanupDir(workDir)
      return {
        success: false,
        log: allLogs,
        errors: errors.length > 0 ? errors : ["第1次编译未生成 .aux 文件，无法运行 BibTeX/Biber"],
        duration: Date.now() - startTime,
      }
    }
  }

  // ---- Bibliography step ----
  if (needsBib) {
    if (checkTotalTimeout()) {
      return timeoutResult(allLogs, startTime, cleanupAfterCompile, workDir, "总编译")
    }

    if (useBiber) {
      // ---- Biber ----
      if (!biberAvailable) {
        allLogs += logSeparator("Biber 未找到")
        allLogs += "检测到 biblatex 宏包，但系统中未找到 biber。\n"
        allLogs += "请安装 biber（通常随 TeX Live 附带）。\n"
        // Fall through — try to produce PDF without bib anyway
      } else {
        allLogs += logSeparator("Biber")
        const biberResult = await spawnStep(
          biberPath,
          [baseName],
          workDir,
          COMPILE_TIMEOUT
        )
        allLogs += biberResult.stdout
        if (biberResult.stderr) allLogs += "\n--- STDERR ---\n" + biberResult.stderr
        if (biberResult.timedOut) {
          return timeoutResult(allLogs, startTime, cleanupAfterCompile, workDir, "Biber")
        }
        if (biberResult.code !== 0) {
          allLogs += `\n[Biber 警告] biber 退出码: ${biberResult.code}，将尝试继续编译。\n`
        }
      }
    } else {
      // ---- BibTeX ----
      if (!bibtexAvailable) {
        allLogs += logSeparator("BibTeX 未找到")
        allLogs += "检测到 \\bibliography 命令，但系统中未找到 bibtex。\n"
        allLogs += "请安装 bibtex（通常随 TeX Live 附带）。\n"
      } else {
        allLogs += logSeparator("BibTeX")
        // bibtex needs to run in the directory where .aux is
        const auxBaseName = baseName
        const bibtexResult = await spawnStep(
          bibtexPath,
          [auxBaseName],
          workDir,
          COMPILE_TIMEOUT
        )
        allLogs += bibtexResult.stdout
        if (bibtexResult.stderr) allLogs += "\n--- STDERR ---\n" + bibtexResult.stderr
        if (bibtexResult.timedOut) {
          return timeoutResult(allLogs, startTime, cleanupAfterCompile, workDir, "BibTeX")
        }
        if (bibtexResult.code !== 0) {
          allLogs += `\n[BibTeX 警告] bibtex 退出码: ${bibtexResult.code}，将尝试继续编译。\n`
        }
      }
    }

    // ---- PASS 2: Second LaTeX run ----
    if (checkTotalTimeout()) {
      return timeoutResult(allLogs, startTime, cleanupAfterCompile, workDir, "总编译")
    }
    allLogs += logSeparator("第2次编译 (" + engine + ")")
    const pass2 = await spawnStep(enginePath, engineArgs, workDir, COMPILE_TIMEOUT)
    allLogs += pass2.stdout
    if (pass2.stderr) allLogs += "\n--- STDERR ---\n" + pass2.stderr
    if (pass2.timedOut) {
      return timeoutResult(allLogs, startTime, cleanupAfterCompile, workDir, "第2次编译")
    }

    // ---- PASS 3: Third LaTeX run (resolve cross-refs) ----
    if (checkTotalTimeout()) {
      return timeoutResult(allLogs, startTime, cleanupAfterCompile, workDir, "总编译")
    }
    allLogs += logSeparator("第3次编译 (" + engine + ")")
    const pass3 = await spawnStep(enginePath, engineArgs, workDir, COMPILE_TIMEOUT)
    allLogs += pass3.stdout
    if (pass3.stderr) allLogs += "\n--- STDERR ---\n" + pass3.stderr
    if (pass3.timedOut) {
      return timeoutResult(allLogs, startTime, cleanupAfterCompile, workDir, "第3次编译")
    }
  } else {
    // No bibliography — but check if a second pass is needed (cross-references, ToC, etc.)
    const needsRerun = /Rerun to get|undefined references|Label\(s\) may have changed/i.test(allLogs)
    if (needsRerun && !checkTotalTimeout()) {
      allLogs += logSeparator("第2次编译 (" + engine + ") — 解决交叉引用")
      const pass2 = await spawnStep(enginePath, engineArgs, workDir, COMPILE_TIMEOUT)
      allLogs += pass2.stdout
      if (pass2.stderr) allLogs += "\n--- STDERR ---\n" + pass2.stderr
    }
  }

  // ---- Collect result ----
  const duration = Date.now() - startTime
  const pdfPath = path.join(workDir, baseName + ".pdf")

  if (fs.existsSync(pdfPath)) {
    const pdfBuffer = fs.readFileSync(pdfPath)
    const pdfId = uuidv4()

    pdfCache.set(pdfId, { buffer: pdfBuffer, timestamp: Date.now() })
    cleanPdfCache()

    if (cleanupAfterCompile) {
      cleanupDir(workDir)
    } else {
      // Clean up auxiliary files only
      cleanAuxFiles(workDir, baseName)
    }

    return {
      success: true,
      pdfId,
      log: allLogs,
      errors: [],
      duration,
    }
  } else {
    const errors = extractErrors(allLogs)
    if (cleanupAfterCompile) cleanupDir(workDir)
    return {
      success: false,
      log: allLogs,
      errors: errors.length > 0 ? errors : ["编译失败：未生成 PDF 文件"],
      duration,
    }
  }
}

/**
 * Clean auxiliary files after successful compilation.
 * Keep .bib and .bst files since they are user sources.
 */
function cleanAuxFiles(workDir: string, baseName: string): void {
  try {
    const auxExts = [
      ".aux", ".log", ".out", ".toc", ".lof", ".lot",
      ".fls", ".fdb_latexmk",
      ".bbl", ".blg", ".bcf", ".run.xml",
    ]
    for (const ext of auxExts) {
      const auxPath = path.join(workDir, baseName + ext)
      if (fs.existsSync(auxPath)) {
        fs.unlinkSync(auxPath)
      }
    }
  } catch {
    // Ignore cleanup errors
  }
}

function timeoutResult(
  allLogs: string,
  startTime: number,
  cleanupAfterCompile: boolean,
  workDir: string,
  step: string
): CompileResult {
  if (cleanupAfterCompile) cleanupDir(workDir)
  return {
    success: false,
    log: allLogs + `\n\n[编译超时] ${step}耗时过长，已自动终止。`,
    errors: [`编译超时：${step}耗时过长`],
    duration: Date.now() - startTime,
  }
}

function extractErrors(log: string): string[] {
  const errors: string[] = []
  const lines = log.split("\n")

  for (const line of lines) {
    if (line.startsWith("!")) {
      errors.push(line.trim())
    }
    if (/^\S+\.tex:\d+:/.test(line)) {
      errors.push(line.trim())
    }
  }

  return [...new Set(errors)]
}
