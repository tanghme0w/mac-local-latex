import path from "path"

// File extension whitelist for security
export const ALLOWED_EXTENSIONS = [
  // LaTeX files
  ".tex",
  ".bib",
  ".bst",
  ".sty",
  ".cls",
  ".def",
  ".cfg",
  ".fd",
  ".map",
  ".tfm",
  ".vf",
  ".dtx",
  ".ins",
  ".lbx",
  ".cbx",
  ".bbx",
  ".clo",
  // Images
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".pdf",
  ".eps",
  ".svg",
  ".tiff",
  ".bmp",
  // Data files
  ".csv",
  ".json",
  ".txt",
  ".md",
  ".xml",
  // Fonts
  ".ttf",
  ".otf",
  ".woff",
  ".woff2",
]

// Allowed filenames without extension (for special project files)
export const ALLOWED_NO_EXT_FILES = [
  "Makefile",
  "README",
  "LICENSE",
  "CHANGELOG",
  "CONTRIBUTING",
  ".gitignore",
  ".gitattributes",
  ".editorconfig",
]

// File size limits (in bytes)
export const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10MB per file
export const MAX_ZIP_SIZE = 100 * 1024 * 1024 // 100MB for ZIP
export const MAX_PROJECT_SIZE = 200 * 1024 * 1024 // 200MB per project

export interface FileValidationResult {
  valid: boolean
  error?: string
}

/**
 * Validate a file based on extension and size
 */
export function validateFile(filename: string, size: number): FileValidationResult {
  // Check if filename is provided
  if (!filename || filename.trim().length === 0) {
    return { valid: false, error: "文件名不能为空" }
  }

  // Sanitize filename (prevent path traversal)
  const sanitized = sanitizePath(filename)
  if (sanitized !== filename) {
    return { valid: false, error: "文件名包含非法字符" }
  }

  // Check file extension or special files
  const ext = getFileExtension(filename).toLowerCase()
  const basename = path.basename(filename)

  // Files without extension are allowed if they're in the special list
  if (!ext) {
    const isAllowedNoExt = ALLOWED_NO_EXT_FILES.some((allowed) =>
      basename === allowed || basename.startsWith(allowed + ".") || basename.endsWith(allowed)
    )
    if (!isAllowedNoExt) {
      return {
        valid: false,
        error: `不支持的文件类型。无扩展名的文件仅限: ${ALLOWED_NO_EXT_FILES.join(", ")}`,
      }
    }
  } else if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return {
      valid: false,
      error: `不支持的文件类型: ${ext}。允许的类型: ${ALLOWED_EXTENSIONS.join(", ")}`,
    }
  }

  // Check file size
  if (size > MAX_FILE_SIZE) {
    return {
      valid: false,
      error: `文件过大 (${(size / 1024 / 1024).toFixed(2)}MB)。最大允许 ${MAX_FILE_SIZE / 1024 / 1024}MB`,
    }
  }

  if (size <= 0) {
    return { valid: false, error: "文件为空" }
  }

  return { valid: true }
}

/**
 * Validate a ZIP file based on size
 */
export function validateZipFile(size: number): FileValidationResult {
  if (size > MAX_ZIP_SIZE) {
    return {
      valid: false,
      error: `ZIP 文件过大 (${(size / 1024 / 1024).toFixed(2)}MB)。最大允许 ${MAX_ZIP_SIZE / 1024 / 1024}MB`,
    }
  }

  if (size <= 0) {
    return { valid: false, error: "ZIP 文件为空" }
  }

  return { valid: true }
}

/**
 * Sanitize a path to prevent directory traversal attacks
 * Only removes actual path traversal attempts (..), not legitimate uses of dots
 */
export function sanitizePath(inputPath: string): string {
  if (!inputPath) return ""

  // Normalize path separators
  let sanitized = inputPath.replace(/\\/g, "/")

  // Split into parts and check for actual path traversal
  const parts = sanitized.split("/")
  const sanitizedParts: string[] = []

  for (const part of parts) {
    // Skip empty parts (from double slashes)
    if (part === "") continue

    // Check for actual path traversal (standalone ".." at the start)
    // Allow dots in the middle or end of filenames (e.g., "file-v2..backup.tex")
    if (part === "..") {
      continue // Remove standalone ".." components
    }

    // Skip standalone "." current directory references
    if (part === ".") {
      continue
    }

    // Block paths starting with ~ (home directory references)
    if (part.startsWith("~")) {
      continue
    }

    // Block null bytes
    if (part.includes("\0")) {
      continue
    }

    sanitizedParts.push(part)
  }

  // Join back together
  sanitized = sanitizedParts.join("/")

  // Remove leading slash to prevent absolute paths
  sanitized = sanitized.replace(/^\/+/, "")

  // Ensure we don't have an empty result
  if (sanitized === "" && inputPath.trim() !== "") {
    // If everything was removed, return a safe default
    return "file"
  }

  return sanitized
}

/**
 * Get the file extension from a filename
 */
export function getFileExtension(filename: string): string {
  const lastDot = filename.lastIndexOf(".")
  if (lastDot === -1) return ""
  return filename.substring(lastDot)
}

/**
 * Check if a filename is a valid LaTeX file
 */
export function isLatexFile(filename: string): boolean {
  const ext = getFileExtension(filename).toLowerCase()
  return ext === ".tex"
}

/**
 * Check if a filename is a bibliography file
 */
export function isBibFile(filename: string): boolean {
  const ext = getFileExtension(filename).toLowerCase()
  return ext === ".bib"
}

/**
 * Check if a filename is an image file
 */
export function isImageFile(filename: string): boolean {
  const ext = getFileExtension(filename).toLowerCase()
  return [".png", ".jpg", ".jpeg", ".gif", ".pdf", ".eps", ".svg", ".tiff", ".bmp"].includes(ext)
}

/**
 * Check if a filename is a style file
 */
export function isStyleFile(filename: string): boolean {
  const ext = getFileExtension(filename).toLowerCase()
  return [".sty", ".cls", ".def", ".cfg"].includes(ext)
}

/**
 * Get a display-safe filename (prevent XSS)
 */
export function escapeFilename(filename: string): string {
  return filename
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
}
