import fs from "fs"
import path from "path"
import { isLatexFile } from "./fileValidation.js"

export interface ProjectFile {
  filename: string
  size: number
}

export interface MainFileDetectionResult {
  mainFile: string | null
  reason: string
}

/**
 * Auto-detect the main LaTeX file from a list of project files
 * Priority:
 * 1. File named "main.tex"
 * 2. File containing "\documentclass" command
 * 3. First .tex file alphabetically
 * 4. First file in project
 */
export function detectMainFile(projectFiles: ProjectFile[]): MainFileDetectionResult {
  if (!projectFiles || projectFiles.length === 0) {
    return { mainFile: null, reason: "项目为空" }
  }

  // Priority 1: File named "main.tex"
  const mainTex = projectFiles.find((f) => f.filename.toLowerCase() === "main.tex")
  if (mainTex) {
    return { mainFile: mainTex.filename, reason: "找到 main.tex" }
  }

  // Priority 2: File containing \documentclass (requires reading files)
  // For now, skip this as we don't have file content here
  // This will be done in the projectStorage service when files are added

  // Priority 3: First .tex file alphabetically
  const texFiles = projectFiles.filter((f) => isLatexFile(f.filename))
  if (texFiles.length > 0) {
    texFiles.sort((a, b) => a.filename.localeCompare(b.filename))
    return { mainFile: texFiles[0].filename, reason: `找到 .tex 文件 (${texFiles[0].filename})` }
  }

  // Priority 4: First file in project
  return { mainFile: projectFiles[0].filename, reason: "使用第一个文件" }
}

/**
 * Detect main file by reading file contents to find \documentclass
 * This requires access to the actual file system
 */
export async function detectMainFileByContent(
  projectDir: string,
  projectFiles: ProjectFile[]
): Promise<MainFileDetectionResult> {
  if (!projectFiles || projectFiles.length === 0) {
    return { mainFile: null, reason: "项目为空" }
  }

  // Priority 1: File named "main.tex"
  const mainTex = projectFiles.find((f) => f.filename.toLowerCase() === "main.tex")
  if (mainTex) {
    return { mainFile: mainTex.filename, reason: "找到 main.tex" }
  }

  // Priority 2: File containing \documentclass
  const texFiles = projectFiles.filter((f) => isLatexFile(f.filename))
  for (const file of texFiles) {
    const filePath = path.join(projectDir, file.filename)
    try {
      const content = fs.readFileSync(filePath, "utf-8")
      if (content.includes("\\documentclass")) {
        return { mainFile: file.filename, reason: `包含 \\documentclass (${file.filename})` }
      }
    } catch {
      // Skip files that can't be read
    }
  }

  // Priority 3: First .tex file alphabetically
  if (texFiles.length > 0) {
    texFiles.sort((a, b) => a.filename.localeCompare(b.filename))
    return { mainFile: texFiles[0].filename, reason: `找到 .tex 文件 (${texFiles[0].filename})` }
  }

  // Priority 4: First file in project
  return { mainFile: projectFiles[0].filename, reason: "使用第一个文件" }
}
