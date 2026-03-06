import fs from "fs"
import path from "path"
import os from "os"

const TEMP_PREFIX = "latex-studio-"
const PROJECTS_DIR_NAME = "latex-studio-projects"
const MAX_TEMP_AGE_MS = 5 * 60 * 1000 // 5 minutes for temp dirs
const MAX_PROJECT_AGE_MS = 24 * 60 * 60 * 1000 // 24 hours for projects

export function cleanupDir(dirPath: string): void {
  fs.rm(dirPath, { recursive: true, force: true }, (err) => {
    if (err) {
      console.error(`[Cleanup] Failed to remove ${dirPath}:`, err.message)
    }
  })
}

export function cleanupStaleTempDirs(): void {
  const tmpBase = os.tmpdir()
  
  fs.readdir(tmpBase, (err, entries) => {
    if (err) {
      console.error("[Cleanup] Failed to read tmp dir:", err.message)
      return
    }

    const now = Date.now()
    for (const entry of entries) {
      if (!entry.startsWith(TEMP_PREFIX)) continue
      
      const fullPath = path.join(tmpBase, entry)
      fs.stat(fullPath, (statErr, stats) => {
        if (statErr) return
        if (stats.isDirectory() && now - stats.mtimeMs > MAX_TEMP_AGE_MS) {
          cleanupDir(fullPath)
          console.log(`[Cleanup] Removed stale temp dir: ${entry}`)
        }
      })
    }
  })
}

export function startCleanupInterval(): NodeJS.Timeout {
  return setInterval(cleanupStaleTempDirs, 60 * 1000)
}

/**
 * Clean up stale project directories
 */
export function cleanupStaleProjectDirs(): void {
  const projectsDir = path.join(os.tmpdir(), PROJECTS_DIR_NAME)

  if (!fs.existsSync(projectsDir)) {
    return
  }

  const now = Date.now()

  fs.readdir(projectsDir, (err, entries) => {
    if (err) {
      console.error("[Cleanup] Failed to read projects dir:", err.message)
      return
    }

    for (const entry of entries) {
      const projectDir = path.join(projectsDir, entry)
      const metadataPath = path.join(projectDir, "project.json")

      fs.stat(projectDir, (statErr, stats) => {
        if (statErr || !stats.isDirectory()) return

        // Check metadata file for accessed time
        fs.readFile(metadataPath, "utf-8", (readErr, data) => {
          if (readErr) {
            // No metadata file, use mtime
            if (now - stats.mtimeMs > MAX_PROJECT_AGE_MS) {
              cleanupDir(projectDir)
              console.log(`[Cleanup] Removed stale project (no metadata): ${entry}`)
            }
            return
          }

          try {
            const metadata = JSON.parse(data)
            const accessedAt = metadata.accessedAt || stats.mtimeMs

            if (now - accessedAt > MAX_PROJECT_AGE_MS) {
              cleanupDir(projectDir)
              console.log(`[Cleanup] Removed stale project: ${entry}`)
            }
          } catch {
            // Invalid metadata, use mtime
            if (now - stats.mtimeMs > MAX_PROJECT_AGE_MS) {
              cleanupDir(projectDir)
              console.log(`[Cleanup] Removed stale project (invalid metadata): ${entry}`)
            }
          }
        })
      })
    }
  })
}
