import { execSync } from "child_process"

export interface TexInfo {
  available: boolean
  path: string
  version: string
}

/**
 * Detect a TeX tool by trying multiple candidate paths
 */
function detectTool(
  envVar: string | undefined,
  candidates: string[],
  versionRegex: RegExp,
  toolName: string
): TexInfo {
  // Try custom env path first
  if (envVar) {
    const version = getVersionGeneric(envVar, versionRegex)
    if (version) {
      return { available: true, path: envVar, version }
    }
    console.error(`[TexDetect] Custom path "${envVar}" for ${toolName} is not valid`)
  }

  for (const candidate of candidates) {
    const version = getVersionGeneric(candidate, versionRegex)
    if (version) {
      return { available: true, path: candidate, version }
    }
  }

  return { available: false, path: "", version: "" }
}

function getVersionGeneric(toolPath: string, versionRegex: RegExp): string | null {
  try {
    const result = execSync(`"${toolPath}" --version 2>/dev/null || true`, {
      encoding: "utf-8",
      timeout: 5000,
    })

    const match = result.match(versionRegex)
    if (match) {
      const versionLine = result.split("\n")[0]
      return versionLine.trim() || `${toolPath} detected`
    }
    return null
  } catch {
    return null
  }
}

const TEX_BIN_DIRS = [
  "/Library/TeX/texbin",
  "/usr/local/bin",
  "/opt/homebrew/bin",
  "/usr/bin",
]

function makeCandidates(name: string): string[] {
  return [name, ...TEX_BIN_DIRS.map((dir) => `${dir}/${name}`)]
}

export function detectXelatex(): TexInfo {
  return detectTool(
    process.env.XELATEX_PATH,
    makeCandidates("xelatex"),
    /XeTeX|xetex/i,
    "xelatex"
  )
}

export function detectPdflatex(): TexInfo {
  return detectTool(
    process.env.PDFLATEX_PATH,
    makeCandidates("pdflatex"),
    /pdfTeX|pdftex|pdflatex/i,
    "pdflatex"
  )
}

export function detectLualatex(): TexInfo {
  return detectTool(
    process.env.LUALATEX_PATH,
    makeCandidates("lualatex"),
    /LuaTeX|luatex|lualatex|LuaHBTeX/i,
    "lualatex"
  )
}

export function detectBibtex(): TexInfo {
  return detectTool(
    process.env.BIBTEX_PATH,
    makeCandidates("bibtex"),
    /BibTeX|bibtex/i,
    "bibtex"
  )
}

export function detectBiber(): TexInfo {
  return detectTool(
    process.env.BIBER_PATH,
    makeCandidates("biber"),
    /biber/i,
    "biber"
  )
}
