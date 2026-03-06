import fs from "fs"
import path from "path"
import os from "os"
import { v4 as uuidv4 } from "uuid"
import { detectMainFileByContent } from "../utils/mainFileDetector.js"

/**
 * Get platform-appropriate persistent storage directory
 */
function getPersistentStorageDir(): string {
  const platform = process.platform
  let baseDir: string

  if (platform === "darwin") {
    // macOS: ~/Library/Application Support/LaTeX Studio
    baseDir = path.join(os.homedir(), "Library", "Application Support", "LaTeX Studio")
  } else if (platform === "win32") {
    // Windows: %APPDATA%/LaTeX Studio
    baseDir = path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "LaTeX Studio")
  } else {
    // Linux: ~/.local/share/LaTeX Studio (XDG Base Directory Specification)
    const xdgDataHome = process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share")
    baseDir = path.join(xdgDataHome, "LaTeX Studio")
  }

  return path.join(baseDir, "projects")
}

const PROJECTS_DIR = getPersistentStorageDir()
const PROJECT_METADATA_FILE = "project.json"
// Increased from 24 hours to 30 days for persistent storage
const MAX_PROJECT_AGE_MS = 30 * 24 * 60 * 60 * 1000 // 30 days

export interface ProjectFile {
  filename: string
  size: number
  createdAt: number
  modifiedAt: number
}

export interface ProjectMetadata {
  id: string
  name: string
  mainFile: string | null
  files: ProjectFile[]
  totalSize: number
  createdAt: number
  accessedAt: number
}

export interface CreateProjectOptions {
  name?: string
}

/**
 * Project storage service with in-memory cache and disk persistence
 */
class ProjectStorage {
  private projects: Map<string, ProjectMetadata>
  private projectDir: string
  private changeEmitters: Map<string, Set<(project: ProjectMetadata) => void>> = new Map()

  constructor() {
    this.projects = new Map()
    this.projectDir = PROJECTS_DIR

    // Ensure projects directory exists
    this.ensureDirectoryExists()
  }

  /**
   * Subscribe to project changes
   */
  subscribe(projectId: string, callback: (project: ProjectMetadata) => void): () => void {
    if (!this.changeEmitters.has(projectId)) {
      this.changeEmitters.set(projectId, new Set())
    }
    this.changeEmitters.get(projectId)!.add(callback)

    // Return unsubscribe function
    return () => {
      const emitters = this.changeEmitters.get(projectId)
      if (emitters) {
        emitters.delete(callback)
        if (emitters.size === 0) {
          this.changeEmitters.delete(projectId)
        }
      }
    }
  }

  /**
   * Emit project change to subscribers
   */
  private emitChange(project: ProjectMetadata): void {
    const emitters = this.changeEmitters.get(project.id)
    if (emitters) {
      for (const callback of emitters) {
        try {
          callback(project)
        } catch (error) {
          console.error(`[ProjectStorage] Error in change emitter:`, error)
        }
      }
    }
  }

  /**
   * Ensure the projects directory exists
   */
  private ensureDirectoryExists(): void {
    if (!fs.existsSync(this.projectDir)) {
      fs.mkdirSync(this.projectDir, { recursive: true })
    }
  }

  /**
   * Get the directory path for a project
   */
  getProjectDir(projectId: string): string {
    return path.join(this.projectDir, projectId)
  }

  /**
   * Create a new project
   */
  createProject(options: CreateProjectOptions = {}): ProjectMetadata {
    const id = uuidv4()
    const now = Date.now()

    const project: ProjectMetadata = {
      id,
      name: options.name || `Project ${id.substring(0, 8)}`,
      mainFile: null,
      files: [],
      totalSize: 0,
      createdAt: now,
      accessedAt: now,
    }

    // Create project directory
    const projectDir = this.getProjectDir(id)
    fs.mkdirSync(projectDir, { recursive: true })

    // Cache in memory first (saveProjectMetadata reads from cache)
    this.projects.set(id, project)

    // Save metadata
    this.saveProjectMetadata(id)

    return project
  }

  /**
   * Get a project by ID
   */
  getProject(projectId: string): ProjectMetadata | null {
    // Check cache first
    let project = this.projects.get(projectId)

    if (!project) {
      // Try to load from disk
      const loaded = this.loadProjectMetadata(projectId)
      if (loaded) {
        project = loaded
        this.projects.set(projectId, project)
      }
    }

    if (project) {
      // Update accessed time
      project.accessedAt = Date.now()
      this.saveProjectMetadata(projectId)
    }

    // If project exists but has no files in metadata, scan the directory
    if (project && project.files.length === 0) {
      this.rebuildProjectMetadata(projectId)
      project = this.projects.get(projectId) || project
    }

    return project ?? null
  }

  /**
   * Rebuild project metadata by scanning the directory (public API for post-extraction sync)
   */
  rebuildProjectMetadataFromDisk(projectId: string): void {
    this.rebuildProjectMetadata(projectId)
  }

  /**
   * Rebuild project metadata by scanning the directory
   */
  private rebuildProjectMetadata(projectId: string): void {
    const projectDir = this.getProjectDir(projectId)
    if (!fs.existsSync(projectDir)) return

    const project = this.projects.get(projectId)
    if (!project) return

    try {
      const files: ProjectFile[] = []
      let totalSize = 0

      const scanDirectory = (dirPath: string, relativePath = "") => {
        const entries = fs.readdirSync(dirPath, { withFileTypes: true })

        for (const entry of entries) {
          // Skip metadata file and hidden files
          if (entry.name === PROJECT_METADATA_FILE || entry.name.startsWith(".")) {
            continue
          }

          const fullPath = path.join(dirPath, entry.name)
          const relativeName = relativePath ? path.join(relativePath, entry.name) : entry.name

          if (entry.isDirectory()) {
            scanDirectory(fullPath, relativeName)
          } else {
            const stat = fs.statSync(fullPath)
            const file: ProjectFile = {
              filename: relativeName.replace(/\\/g, "/"), // Normalize path separators
              size: stat.size,
              createdAt: stat.birthtimeMs,
              modifiedAt: stat.mtimeMs,
            }
            files.push(file)
            totalSize += stat.size
          }
        }
      }

      scanDirectory(projectDir)

      // Update project
      project.files = files
      project.totalSize = totalSize

      // Auto-detect main file if not set
      if (!project.mainFile) {
        this.detectMainFile(projectId)
      }

      // Save updated metadata
      this.saveProjectMetadata(projectId)

      console.log(`[ProjectStorage] Rebuilt metadata for ${projectId}: ${files.length} files`)
    } catch (error) {
      console.error(`[ProjectStorage] Failed to rebuild metadata for ${projectId}:`, error)
    }
  }

  /**
   * List all projects
   */
  listProjects(): ProjectMetadata[] {
    const projects: ProjectMetadata[] = []

    // Check in-memory projects
    for (const project of this.projects.values()) {
      projects.push(project)
    }

    // Also check on-disk projects
    try {
      const entries = fs.readdirSync(this.projectDir)
      for (const entry of entries) {
        if (!this.projects.has(entry)) {
          const metadataPath = path.join(this.projectDir, entry, PROJECT_METADATA_FILE)
          if (fs.existsSync(metadataPath)) {
            try {
              const content = fs.readFileSync(metadataPath, "utf-8")
              const metadata = JSON.parse(content) as ProjectMetadata
              projects.push(metadata)
              this.projects.set(entry, metadata)
            } catch {
              // Invalid metadata, skip
            }
          }
        }
      }
    } catch {
      // Ignore readdir errors
    }

    // Sort by accessedAt desc (most recent first)
    return projects.sort((a, b) => b.accessedAt - a.accessedAt)
  }

  /**
   * Add a file to a project
   */
  addFile(
    projectId: string,
    filename: string,
    content: Buffer
  ): { success: boolean; error?: string; file?: ProjectFile } {
    const project = this.getProject(projectId)
    if (!project) {
      return { success: false, error: "项目不存在" }
    }

    const projectDir = this.getProjectDir(projectId)
    const filePath = path.join(projectDir, filename)

    // Check if total size would exceed limit
    const newTotalSize = project.totalSize + content.length
    if (newTotalSize > 200 * 1024 * 1024) {
      // 200MB limit
      return { success: false, error: "项目总大小超过限制 (200MB)" }
    }

    try {
      // Ensure parent directory exists
      const parentDir = path.dirname(filePath)
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true })
      }

      // Write file
      fs.writeFileSync(filePath, content)

      const now = Date.now()
      const file: ProjectFile = {
        filename,
        size: content.length,
        createdAt: now,
        modifiedAt: now,
      }

      // Check if file already exists (update)
      const existingIndex = project.files.findIndex((f) => f.filename === filename)
      if (existingIndex >= 0) {
        const oldFile = project.files[existingIndex]
        project.totalSize -= oldFile.size
        file.createdAt = oldFile.createdAt // Preserve creation time
        project.files[existingIndex] = file
      } else {
        project.files.push(file)
      }

      project.totalSize += content.length
      project.accessedAt = now

      // Auto-detect main file if not set
      if (!project.mainFile) {
        this.detectMainFile(projectId)
      }

      this.saveProjectMetadata(projectId)

      return { success: true, file }
    } catch (error) {
      return {
        success: false,
        error: `文件保存失败: ${error instanceof Error ? error.message : String(error)}`,
      }
    }
  }

  /**
   * Update file content
   */
  updateFile(
    projectId: string,
    filename: string,
    content: string
  ): { success: boolean; error?: string } {
    const project = this.getProject(projectId)
    if (!project) {
      return { success: false, error: "项目不存在" }
    }

    const projectDir = this.getProjectDir(projectId)
    const filePath = path.join(projectDir, filename)

    if (!fs.existsSync(filePath)) {
      return { success: false, error: "文件不存在" }
    }

    try {
      const buffer = Buffer.from(content, "utf-8")

      // Get current file size
      const currentSize = project.files.find((f) => f.filename === filename)?.size || 0
      const sizeDiff = buffer.length - currentSize

      // Check if total size would exceed limit
      const newTotalSize = project.totalSize + sizeDiff
      if (newTotalSize > 200 * 1024 * 1024) {
        return { success: false, error: "项目总大小超过限制 (200MB)" }
      }

      // Write file
      fs.writeFileSync(filePath, buffer)

      // Update metadata
      const file = project.files.find((f) => f.filename === filename)
      if (file) {
        file.size = buffer.length
        file.modifiedAt = Date.now()
      }
      project.totalSize = newTotalSize
      project.accessedAt = Date.now()

      this.saveProjectMetadata(projectId)

      return { success: true }
    } catch (error) {
      return {
        success: false,
        error: `文件更新失败: ${error instanceof Error ? error.message : String(error)}`,
      }
    }
  }

  /**
   * Delete a file from a project
   */
  deleteFile(projectId: string, filename: string): { success: boolean; error?: string } {
    const project = this.getProject(projectId)
    if (!project) {
      return { success: false, error: "项目不存在" }
    }

    const projectDir = this.getProjectDir(projectId)
    const filePath = path.join(projectDir, filename)

    if (!fs.existsSync(filePath)) {
      return { success: false, error: "文件不存在" }
    }

    try {
      // Delete file
      fs.unlinkSync(filePath)

      // Remove from metadata
      const fileIndex = project.files.findIndex((f) => f.filename === filename)
      if (fileIndex >= 0) {
        const file = project.files[fileIndex]
        project.totalSize -= file.size
        project.files.splice(fileIndex, 1)
      }

      // If deleted file was main file, re-detect
      if (project.mainFile === filename) {
        this.detectMainFile(projectId)
      }

      project.accessedAt = Date.now()
      this.saveProjectMetadata(projectId)

      return { success: true }
    } catch (error) {
      return {
        success: false,
        error: `文件删除失败: ${error instanceof Error ? error.message : String(error)}`,
      }
    }
  }

  /**
   * Get file content
   */
  getFile(projectId: string, filename: string): Buffer | null {
    const project = this.getProject(projectId)
    if (!project) {
      return null
    }

    const projectDir = this.getProjectDir(projectId)
    const filePath = path.join(projectDir, filename)

    if (!fs.existsSync(filePath)) {
      return null
    }

    try {
      return fs.readFileSync(filePath)
    } catch {
      return null
    }
  }

  /**
   * Set the main file for a project
   */
  setMainFile(projectId: string, filename: string): { success: boolean; error?: string } {
    const project = this.getProject(projectId)
    if (!project) {
      return { success: false, error: "项目不存在" }
    }

    const file = project.files.find((f) => f.filename === filename)
    if (!file) {
      return { success: false, error: "文件不存在" }
    }

    project.mainFile = filename
    project.accessedAt = Date.now()
    this.saveProjectMetadata(projectId)

    return { success: true }
  }

  /**
   * Rename a project
   */
  renameProject(projectId: string, newName: string): { success: boolean; error?: string } {
    const project = this.getProject(projectId)
    if (!project) {
      return { success: false, error: "项目不存在" }
    }

    if (!newName || newName.trim().length === 0) {
      return { success: false, error: "项目名称不能为空" }
    }

    project.name = newName.trim()
    project.accessedAt = Date.now()
    this.saveProjectMetadata(projectId)

    return { success: true }
  }

  /**
   * Rename a file in a project
   */
  renameFile(projectId: string, oldFilename: string, newFilename: string): { success: boolean; error?: string } {
    const project = this.getProject(projectId)
    if (!project) {
      return { success: false, error: "项目不存在" }
    }

    if (!oldFilename || !newFilename) {
      return { success: false, error: "文件名不能为空" }
    }

    // Check if new filename already exists
    if (project.files.find((f) => f.filename === newFilename)) {
      return { success: false, error: "目标文件名已存在" }
    }

    const projectDir = this.getProjectDir(projectId)
    const oldPath = path.join(projectDir, oldFilename)
    const newPath = path.join(projectDir, newFilename)

    if (!fs.existsSync(oldPath)) {
      return { success: false, error: "源文件不存在" }
    }

    try {
      // Ensure parent directory exists for new path
      const newParentDir = path.dirname(newPath)
      if (!fs.existsSync(newParentDir)) {
        fs.mkdirSync(newParentDir, { recursive: true })
      }

      // Rename the file
      fs.renameSync(oldPath, newPath)

      // Update metadata
      const file = project.files.find((f) => f.filename === oldFilename)
      if (file) {
        file.filename = newFilename
        file.modifiedAt = Date.now()
      }

      // Update main file if needed
      if (project.mainFile === oldFilename) {
        project.mainFile = newFilename
      }

      project.accessedAt = Date.now()
      this.saveProjectMetadata(projectId)

      return { success: true }
    } catch (error) {
      return {
        success: false,
        error: `重命名文件失败: ${error instanceof Error ? error.message : String(error)}`,
      }
    }
  }

  /**
   * Move a file to a different directory
   */
  moveFile(projectId: string, filename: string, targetPath: string): { success: boolean; error?: string } {
    const project = this.getProject(projectId)
    if (!project) {
      return { success: false, error: "项目不存在" }
    }

    const projectDir = this.getProjectDir(projectId)
    const oldPath = path.join(projectDir, filename)
    const newPath = path.join(projectDir, targetPath, path.basename(filename))

    if (!fs.existsSync(oldPath)) {
      return { success: false, error: "源文件不存在" }
    }

    try {
      // Ensure target directory exists
      const targetDir = path.dirname(newPath)
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true })
      }

      // Move the file
      fs.renameSync(oldPath, newPath)

      // Update metadata
      const file = project.files.find((f) => f.filename === filename)
      if (file) {
        file.filename = path.join(targetPath, path.basename(filename))
        file.modifiedAt = Date.now()
      }

      // Update main file if needed
      if (project.mainFile === filename) {
        project.mainFile = file?.filename || null
      }

      project.accessedAt = Date.now()
      this.saveProjectMetadata(projectId)

      return { success: true }
    } catch (error) {
      return {
        success: false,
        error: `移动文件失败: ${error instanceof Error ? error.message : String(error)}`,
      }
    }
  }

  /**
   * Create a new file in a project
   */
  createFile(projectId: string, filename: string, content: string = ""): { success: boolean; error?: string; file?: ProjectFile } {
    const project = this.getProject(projectId)
    if (!project) {
      return { success: false, error: "项目不存在" }
    }

    if (!filename || filename.trim().length === 0) {
      return { success: false, error: "文件名不能为空" }
    }

    // Check if file already exists
    if (project.files.find((f) => f.filename === filename)) {
      return { success: false, error: "文件已存在" }
    }

    return this.addFile(projectId, filename, Buffer.from(content, "utf-8"))
  }

  /**
   * Create a new directory in a project
   */
  createDirectory(projectId: string, dirPath: string): { success: boolean; error?: string } {
    const project = this.getProject(projectId)
    if (!project) {
      return { success: false, error: "项目不存在" }
    }

    if (!dirPath || dirPath.trim().length === 0) {
      return { success: false, error: "目录名不能为空" }
    }

    const projectDir = this.getProjectDir(projectId)
    const newDirPath = path.join(projectDir, dirPath)

    if (fs.existsSync(newDirPath)) {
      return { success: false, error: "目录已存在" }
    }

    try {
      fs.mkdirSync(newDirPath, { recursive: true })
      project.accessedAt = Date.now()
      this.saveProjectMetadata(projectId)
      return { success: true }
    } catch (error) {
      return {
        success: false,
        error: `创建目录失败: ${error instanceof Error ? error.message : String(error)}`,
      }
    }
  }

  /**
   * Get project statistics
   */
  getProjectStats(projectId: string): { fileCount: number; totalSize: number; texFileCount: number; imageFileCount: number } | null {
    const project = this.getProject(projectId)
    if (!project) return null

    return {
      fileCount: project.files.length,
      totalSize: project.totalSize,
      texFileCount: project.files.filter((f) => f.filename.endsWith(".tex")).length,
      imageFileCount: project.files.filter((f) => {
        const ext = path.extname(f.filename).toLowerCase()
        return [".png", ".jpg", ".jpeg", ".gif", ".pdf", ".eps", ".svg", ".tiff", ".bmp"].includes(ext)
      }).length,
    }
  }

  /**
   * Auto-detect the main file for a project
   */
  private detectMainFile(projectId: string): void {
    const project = this.projects.get(projectId)
    if (!project) return

    const projectDir = this.getProjectDir(projectId)

    detectMainFileByContent(projectDir, project.files)
      .then((result) => {
        if (result.mainFile) {
          project.mainFile = result.mainFile
          this.saveProjectMetadata(projectId)
        }
      })
      .catch(() => {
        // Ignore detection errors
      })
  }

  /**
   * Save project metadata to disk
   */
  private saveProjectMetadata(projectId: string): void {
    const project = this.projects.get(projectId)
    if (!project) return

    const projectDir = this.getProjectDir(projectId)
    const metadataPath = path.join(projectDir, PROJECT_METADATA_FILE)

    try {
      fs.writeFileSync(metadataPath, JSON.stringify(project, null, 2), "utf-8")
      // Emit change to subscribers
      this.emitChange(project)
    } catch (error) {
      console.error(`[ProjectStorage] Failed to save metadata for ${projectId}:`, error)
    }
  }

  /**
   * Load project metadata from disk
   */
  private loadProjectMetadata(projectId: string): ProjectMetadata | null {
    const projectDir = this.getProjectDir(projectId)
    const metadataPath = path.join(projectDir, PROJECT_METADATA_FILE)

    if (!fs.existsSync(metadataPath)) {
      return null
    }

    try {
      const content = fs.readFileSync(metadataPath, "utf-8")
      const metadata = JSON.parse(content) as ProjectMetadata
      return metadata
    } catch (error) {
      console.error(`[ProjectStorage] Failed to load metadata for ${projectId}:`, error)
      return null
    }
  }

  /**
   * Delete a project
   */
  deleteProject(projectId: string): void {
    this.projects.delete(projectId)

    const projectDir = this.getProjectDir(projectId)
    if (fs.existsSync(projectDir)) {
      fs.rm(projectDir, { recursive: true, force: true }, () => {})
    }
  }

  /**
   * Clean up stale projects
   * Now logs warnings instead of deleting, since projects are in persistent storage
   */
  cleanupStaleProjects(): void {
    const now = Date.now()
    const staleIds: string[] = []

    // Check in-memory projects
    for (const [id, project] of this.projects.entries()) {
      if (now - project.accessedAt > MAX_PROJECT_AGE_MS) {
        staleIds.push(id)
      }
    }

    // Also check on-disk projects
    try {
      const entries = fs.readdirSync(this.projectDir)
      for (const entry of entries) {
        if (!staleIds.includes(entry)) {
          const metadataPath = path.join(this.projectDir, entry, PROJECT_METADATA_FILE)
          if (fs.existsSync(metadataPath)) {
            try {
              const content = fs.readFileSync(metadataPath, "utf-8")
              const metadata = JSON.parse(content) as ProjectMetadata
              if (now - metadata.accessedAt > MAX_PROJECT_AGE_MS) {
                staleIds.push(entry)
              }
            } catch (error) {
              console.error(`[ProjectStorage] Invalid metadata for ${entry}:`, error)
            }
          }
        }
      }
    } catch (error) {
      console.error("[ProjectStorage] Error reading projects directory:", error)
    }

    // Since we're using persistent storage, just log warnings instead of deleting
    if (staleIds.length > 0) {
      console.warn(`[ProjectStorage] Found ${staleIds.length} stale project(s) not accessed in ${MAX_PROJECT_AGE_MS / (24 * 60 * 60 * 1000)} days`)
      console.warn("[ProjectStorage] Projects are stored in persistent storage and will not be auto-deleted")
      console.warn("[ProjectStorage] To clean up old projects, delete them manually through the UI")
    }
  }

  /**
   * Force delete a stale project (for manual cleanup)
   */
  forceDeleteProject(projectId: string): { success: boolean; error?: string } {
    try {
      this.deleteProject(projectId)
      return { success: true }
    } catch (error) {
      return {
        success: false,
        error: `删除项目失败: ${error instanceof Error ? error.message : String(error)}`,
      }
    }
  }
}

// Singleton instance
export const projectStorage = new ProjectStorage()

// Start cleanup interval (every hour)
setInterval(() => {
  projectStorage.cleanupStaleProjects()
}, 60 * 60 * 1000)
