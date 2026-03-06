import fs from "fs"
import path from "path"
import AdmZip from "adm-zip"
import { validateFile, sanitizePath, ALLOWED_EXTENSIONS, ALLOWED_NO_EXT_FILES } from "./fileValidation.js"

export interface ExtractedFile {
  filename: string
  size: number
}

export interface ZipExtractionResult {
  success: boolean
  files: ExtractedFile[]
  mainFile: string | null
  error?: string
  skippedFiles: string[]
}

/**
 * Extract a ZIP buffer to a project directory
 * Validates for zip slip vulnerabilities and file types
 */
export async function extractZipToProject(
  projectId: string,
  projectDir: string,
  zipBuffer: Buffer
): Promise<ZipExtractionResult> {
  const result: ZipExtractionResult = {
    success: false,
    files: [],
    mainFile: null,
    skippedFiles: [],
  }

  try {
    const zip = new AdmZip(zipBuffer)
    const entries = zip.getEntries()

    if (entries.length === 0) {
      result.error = "ZIP 文件为空"
      return result
    }

    const extractedFiles: ExtractedFile[] = []
    const skippedFiles: string[] = []

    for (const entry of entries) {
      const entryName = entry.entryName

      // Skip directories and macOS metadata
      if (
        entry.isDirectory ||
        entryName.startsWith("__MACOSX/") ||
        entryName.includes(".DS_Store") ||
        entryName.includes(".git/") ||
        entryName.includes("thumbs.db") ||
        entryName.includes("Thumbs.db")
      ) {
        continue
      }

      // Sanitize the path to prevent zip slip
      const sanitized = sanitizePath(entryName)

      // Validate that the sanitized path doesn't escape the project directory
      const resolvedPath = path.resolve(projectDir, sanitized)
      if (!resolvedPath.startsWith(projectDir)) {
        skippedFiles.push(`${entryName} (路径遍历尝试)`)
        continue
      }

      // Get file extension
      const ext = path.extname(sanitized).toLowerCase()
      const basename = path.basename(sanitized)

      // Check if file is allowed
      // Files with extension must be in ALLOWED_EXTENSIONS
      // Files without extension must be in ALLOWED_NO_EXT_FILES
      const hasAllowedExtension = ext && ALLOWED_EXTENSIONS.includes(ext)
      const isAllowedNoExt = !ext && ALLOWED_NO_EXT_FILES.some((allowed) =>
        basename === allowed ||
        basename.startsWith(allowed + ".") ||
        basename.endsWith(allowed)
      )

      if (!hasAllowedExtension && !isAllowedNoExt) {
        skippedFiles.push(`${entryName} (不支持的文件类型)`)
        continue
      }

      // Extract the file
      const targetPath = path.join(projectDir, sanitized)

      // Create parent directories if needed
      const targetDir = path.dirname(targetPath)
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true })
      }

      // Write the file
      const buffer = entry.getData()
      fs.writeFileSync(targetPath, buffer)

      extractedFiles.push({
        filename: sanitized,
        size: buffer.length,
      })
    }

    if (extractedFiles.length === 0) {
      result.error = "ZIP 文件中没有有效的 LaTeX 文件"
      result.skippedFiles = skippedFiles
      return result
    }

    result.files = extractedFiles
    result.skippedFiles = skippedFiles
    result.success = true

    // Auto-detect main file (prefer main.tex or files with \documentclass)
    const mainTex = extractedFiles.find((f) => f.filename.toLowerCase() === "main.tex")
    if (mainTex) {
      result.mainFile = mainTex.filename
    } else {
      // Look for .tex files with \documentclass
      for (const file of extractedFiles) {
        if (file.filename.endsWith(".tex")) {
          const filePath = path.join(projectDir, file.filename)
          try {
            const content = fs.readFileSync(filePath, "utf-8")
            if (content.includes("\\documentclass")) {
              result.mainFile = file.filename
              break
            }
          } catch {
            // Skip files that can't be read
          }
        }
      }
      // If no file with \documentclass, use first .tex file
      if (!result.mainFile) {
        const texFiles = extractedFiles.filter((f) => f.filename.endsWith(".tex"))
        if (texFiles.length > 0) {
          texFiles.sort((a, b) => a.filename.localeCompare(b.filename))
          result.mainFile = texFiles[0].filename
        } else {
          result.mainFile = extractedFiles[0].filename
        }
      }
    }

    return result
  } catch (error) {
    result.error = `解压失败: ${error instanceof Error ? error.message : String(error)}`
    return result
  }
}
