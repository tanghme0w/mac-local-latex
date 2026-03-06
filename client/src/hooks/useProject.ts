import { useState, useCallback, useEffect, useRef } from "react"
import * as projectApi from "../services/projectApi"
import type { ProjectMetadata, ProjectFile } from "../services/projectApi"
import { useToast } from "../components/Toast"

const STORAGE_KEY = "latex-studio-project-id"
const RECENT_PROJECTS_KEY = "latex-studio-recent-projects"

export interface RecentProject {
  id: string
  name: string
  accessedAt: number
}

export interface UseProjectReturn {
  project: ProjectMetadata | null
  loading: boolean
  error: string | null
  fileContents: Map<string, string>
  selectedFile: string | null
  recentProjects: RecentProject[]
  uploadFiles: (files: File[]) => Promise<void>
  uploadZip: (zipFile: File) => Promise<void>
  uploadZipToProject: (projectId: string, zipFile: File) => Promise<void>
  deleteFile: (filename: string) => Promise<void>
  setMainFile: (filename: string) => Promise<void>
  updateFile: (filename: string, content: string) => Promise<void>
  selectFile: (filename: string | null) => void
  getFileContent: (filename: string) => string | null
  setFileContent: (filename: string, content: string) => void
  refreshProject: () => Promise<void>
  createNewProject: (name?: string) => Promise<ProjectMetadata>
  createProjectFromTemplate: () => Promise<void>
  switchProject: (projectId: string) => Promise<void>
  listRecentProjects: () => Promise<RecentProject[]>
  clearProject: () => void
  renameProject: (name: string) => Promise<void>
  renameFile: (oldFilename: string, newFilename: string) => Promise<void>
  createFile: (filename: string, content?: string) => Promise<void>
  createDirectory: (dirPath: string) => Promise<void>
  downloadFile: (filename: string) => Promise<void>
  downloadProject: () => Promise<void>
}

export function useProject(): UseProjectReturn {
  const [project, setProject] = useState<ProjectMetadata | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [fileContents, setFileContents] = useState<Map<string, string>>(new Map())
  const [selectedFile, setSelectedFile] = useState<string | null>(null)
  const [recentProjects, setRecentProjects] = useState<RecentProject[]>([])
  const loadingRef = useRef(false)
  const { showToast } = useToast()

  /**
   * Update recent projects list in localStorage
   */
  const updateRecentProjects = useCallback((updatedProject: ProjectMetadata) => {
    const stored = localStorage.getItem(RECENT_PROJECTS_KEY)
    let recent: RecentProject[] = stored ? JSON.parse(stored) : []

    // Remove if already exists
    recent = recent.filter((p) => p.id !== updatedProject.id)

    // Add to front
    recent.unshift({
      id: updatedProject.id,
      name: updatedProject.name,
      accessedAt: updatedProject.accessedAt,
    })

    // Keep only last 10
    recent = recent.slice(0, 10)

    localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify(recent))
    setRecentProjects(recent)
  }, [])

  /**
   * Load recent projects from localStorage
   */
  const loadRecentProjects = useCallback(() => {
    const stored = localStorage.getItem(RECENT_PROJECTS_KEY)
    if (stored) {
      try {
        const recent: RecentProject[] = JSON.parse(stored)
        setRecentProjects(recent)
        return recent
      } catch {
        return []
      }
    }
    return []
  }, [])

  /**
   * Load project from localStorage on mount
   */
  useEffect(() => {
    const loadStoredProject = async () => {
      loadRecentProjects()
      const storedId = localStorage.getItem(STORAGE_KEY)
      if (storedId) {
        try {
          const data = await projectApi.getProject(storedId)
          if (data) {
            setProject(data)
            updateRecentProjects(data)
            // Load main file or first .tex file
            const fileToLoad = data.mainFile || data.files.find((f) => f.filename.endsWith(".tex"))?.filename || null
            if (fileToLoad) {
              await loadFileContent(storedId, fileToLoad)
              setSelectedFile(fileToLoad)
            }
          } else {
            // Project doesn't exist, clear storage
            localStorage.removeItem(STORAGE_KEY)
          }
        } catch (err) {
          console.error("Failed to load stored project:", err)
          localStorage.removeItem(STORAGE_KEY)
        }
      }
      setLoading(false)
    }

    if (!loadingRef.current) {
      loadingRef.current = true
      loadStoredProject()
    }
  }, [loadRecentProjects, updateRecentProjects])

  /**
   * Load a file's content from the server
   */
  const loadFileContent = useCallback(async (projectId: string, filename: string): Promise<void> => {
    try {
      const content = await projectApi.getFileContent(projectId, filename)
      setFileContents((prev) => {
        const next = new Map(prev)
        next.set(filename, content)
        return next
      })
    } catch (err) {
      console.error(`Failed to load file ${filename}:`, err)
    }
  }, [])

  /**
   * Refresh project data from server
   */
  const refreshProject = useCallback(async () => {
    if (!project) return

    try {
      const data = await projectApi.getProject(project.id)
      if (data) {
        setProject(data)
        updateRecentProjects(data)
      } else {
        setError("项目不存在")
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "刷新项目失败")
    }
  }, [project, updateRecentProjects])

  /**
   * Create a new project
   */
  const createNewProject = useCallback(async (name?: string, templateId?: string): Promise<ProjectMetadata> => {
    try {
      setLoading(true)
      setError(null)

      const newProject = await projectApi.createProject({ name, templateId })
      setProject(newProject)
      setFileContents(new Map())
      setSelectedFile(null)

      // Save to localStorage
      localStorage.setItem(STORAGE_KEY, newProject.id)
      updateRecentProjects(newProject)

      // Load main file or first .tex file
      const fileToLoad = newProject.mainFile || newProject.files.find((f) => f.filename.endsWith(".tex"))?.filename || null
      if (fileToLoad) {
        await loadFileContent(newProject.id, fileToLoad)
        setSelectedFile(fileToLoad)
      }

      setLoading(false)
      return newProject
    } catch (err) {
      setError(err instanceof Error ? err.message : "创建项目失败")
      setLoading(false)
      throw err
    }
  }, [updateRecentProjects, loadFileContent])

  /**
   * Create a new project from template
   */
  const createProjectFromTemplate = useCallback(async (templateId = "article") => {
    try {
      setLoading(true)
      setError(null)

      const newProject = await projectApi.createProject({ name: "示例项目", templateId })
      setProject(newProject)

      // Load main file
      if (newProject.mainFile) {
        await loadFileContent(newProject.id, newProject.mainFile)
        setSelectedFile(newProject.mainFile)
      }

      // Save to localStorage
      localStorage.setItem(STORAGE_KEY, newProject.id)
      updateRecentProjects(newProject)
      setLoading(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : "创建示例项目失败")
      setLoading(false)
      throw err
    }
  }, [updateRecentProjects, loadFileContent])

  /**
   * Switch to a different project
   */
  const switchProject = useCallback(async (projectId: string) => {
    try {
      setLoading(true)
      setError(null)

      const data = await projectApi.getProject(projectId)
      if (!data) {
        throw new Error("项目不存在")
      }

      setProject(data)
      setFileContents(new Map())
      setSelectedFile(null)

      // Save to localStorage
      localStorage.setItem(STORAGE_KEY, projectId)
      updateRecentProjects(data)

      // Load main file or first .tex file
      const fileToLoad = data.mainFile || data.files.find((f) => f.filename.endsWith(".tex"))?.filename || null
      if (fileToLoad) {
        await loadFileContent(projectId, fileToLoad)
        setSelectedFile(fileToLoad)
      }

      setLoading(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : "切换项目失败")
      setLoading(false)
      throw err
    }
  }, [updateRecentProjects, loadFileContent])

  /**
   * List recent projects
   */
  const listRecentProjects = useCallback(async (): Promise<RecentProject[]> => {
    try {
      const projects = await projectApi.listProjects()
      const recent: RecentProject[] = projects.map((p) => ({
        id: p.id,
        name: p.name,
        accessedAt: p.accessedAt,
      }))
      return recent
    } catch (err) {
      console.error("Failed to list projects:", err)
      return loadRecentProjects()
    }
  }, [loadRecentProjects])

  /**
   * Clear current project (without deleting from server)
   */
  const clearProject = useCallback(() => {
    setProject(null)
    setFileContents(new Map())
    setSelectedFile(null)
    setError(null)
    localStorage.removeItem(STORAGE_KEY)
  }, [])

  /**
   * Upload files to project
   */
  const uploadFiles = useCallback(async (files: File[]) => {
    if (!project) throw new Error("没有活动项目")

    try {
      setLoading(true)
      setError(null)

      const result = await projectApi.uploadFiles(project.id, files)

      if (result.project) {
        setProject(result.project)
        updateRecentProjects(result.project)
      }

      if (result.errors && result.errors.length > 0) {
        setError(result.errors.join("; "))
        showToast(result.errors.join("; "), "error")
      } else if (result.files.length > 0) {
        showToast(`成功上传 ${result.files.length} 个文件`, "success")
      }

      // Load content for newly added .tex files
      for (const file of result.files) {
        if (file.filename.endsWith(".tex")) {
          await loadFileContent(project.id, file.filename)
        }
      }

      setLoading(false)
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "上传文件失败"
      setError(errorMessage)
      showToast(errorMessage, "error")
      setLoading(false)
      throw err
    }
  }, [project, loadFileContent, updateRecentProjects, showToast])

  /**
   * Upload ZIP to project
   */
  const uploadZip = useCallback(async (zipFile: File) => {
    if (!project) throw new Error("没有活动项目")

    try {
      setLoading(true)
      setError(null)

      const result = await projectApi.uploadZip(project.id, zipFile)

      if (!result.success) {
        const errorMessage = result.error || "上传 ZIP 失败"
        setError(errorMessage)
        showToast(errorMessage, "error")
        setLoading(false)
        throw new Error(errorMessage)
      }

      if (result.project) {
        setProject(result.project)
        updateRecentProjects(result.project)
      }

      const skippedMessage = result.skippedFiles && result.skippedFiles.length > 0
        ? ` (跳过 ${result.skippedFiles.length} 个文件)`
        : ""

      showToast(`成功解压 ${result.files.length} 个文件${skippedMessage}`, "success")

      // Load content for .tex files
      for (const file of result.files) {
        if (file.filename.endsWith(".tex")) {
          await loadFileContent(project.id, file.filename)
        }
      }

      // Select main file if auto-detected
      if (result.mainFile && !selectedFile) {
        setSelectedFile(result.mainFile)
      }

      setLoading(false)
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "上传 ZIP 失败"
      setError(errorMessage)
      showToast(errorMessage, "error")
      setLoading(false)
      throw err
    }
  }, [project, loadFileContent, selectedFile, updateRecentProjects, showToast])

  /**
   * Upload ZIP to a specific project by ID (avoids stale closure on project state)
   */
  const uploadZipToProject = useCallback(async (projectId: string, zipFile: File) => {
    try {
      setLoading(true)
      setError(null)

      const result = await projectApi.uploadZip(projectId, zipFile)

      if (!result.success) {
        const errorMessage = result.error || "上传 ZIP 失败"
        setError(errorMessage)
        showToast(errorMessage, "error")
        setLoading(false)
        throw new Error(errorMessage)
      }

      if (result.project) {
        setProject(result.project)
        updateRecentProjects(result.project)
      }

      const skippedMessage = result.skippedFiles && result.skippedFiles.length > 0
        ? ` (跳过 ${result.skippedFiles.length} 个文件)`
        : ""

      showToast(`成功解压 ${result.files.length} 个文件${skippedMessage}`, "success")

      // Load content for .tex files
      for (const file of result.files) {
        if (file.filename.endsWith(".tex")) {
          await loadFileContent(projectId, file.filename)
        }
      }

      // Select main file if auto-detected
      if (result.mainFile) {
        setSelectedFile(result.mainFile)
      }

      setLoading(false)
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "上传 ZIP 失败"
      setError(errorMessage)
      showToast(errorMessage, "error")
      setLoading(false)
      throw err
    }
  }, [loadFileContent, updateRecentProjects, showToast])

  /**
   * Delete a file from project
   */
  const deleteFile = useCallback(async (filename: string) => {
    if (!project) throw new Error("没有活动项目")

    try {
      setError(null)
      await projectApi.deleteFile(project.id, filename)

      showToast(`已删除文件: ${filename}`, "success")

      // Remove from file contents
      setFileContents((prev) => {
        const next = new Map(prev)
        next.delete(filename)
        return next
      })

      // Update selected file if needed
      if (selectedFile === filename) {
        const remainingFiles = project.files.filter((f) => f.filename !== filename)
        const newSelected = project.mainFile && project.mainFile !== filename
          ? project.mainFile
          : remainingFiles.find((f) => f.filename.endsWith(".tex"))?.filename || null
        setSelectedFile(newSelected)
      }

      await refreshProject()
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "删除文件失败"
      setError(errorMessage)
      showToast(errorMessage, "error")
      throw err
    }
  }, [project, selectedFile, refreshProject, showToast])

  /**
   * Set the main file for the project
   */
  const setMainFile = useCallback(async (filename: string) => {
    if (!project) throw new Error("没有活动项目")

    try {
      setError(null)
      const result = await projectApi.setMainFile(project.id, filename)

      if (result.project) {
        setProject(result.project)
        updateRecentProjects(result.project)
      }

      showToast(`已设置主文件: ${filename}`, "success")
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "设置主文件失败"
      setError(errorMessage)
      showToast(errorMessage, "error")
      throw err
    }
  }, [project, updateRecentProjects, showToast])

  /**
   * Update file content
   */
  const updateFile = useCallback(async (filename: string, content: string) => {
    if (!project) throw new Error("没有活动项目")

    try {
      setError(null)
      await projectApi.updateFileContent(project.id, filename, content)

      // Update local cache
      setFileContents((prev) => {
        const next = new Map(prev)
        next.set(filename, content)
        return next
      })

      await refreshProject()
    } catch (err) {
      setError(err instanceof Error ? err.message : "更新文件失败")
      throw err
    }
  }, [project, refreshProject])

  /**
   * Select a file for editing. Saves the currently selected file first if it has been modified.
   */
  const selectFile = useCallback(async (filename: string | null) => {
    if (!project) {
      setSelectedFile(null)
      return
    }

    // Auto-save current file before switching
    if (selectedFile && selectedFile !== filename) {
      const currentContent = fileContents.get(selectedFile)
      if (currentContent !== undefined) {
        try {
          await projectApi.updateFileContent(project.id, selectedFile, currentContent)
        } catch {
          // Best effort save
        }
      }
    }

    if (filename === null) {
      setSelectedFile(null)
      return
    }

    // Load content if not already loaded
    if (!fileContents.has(filename)) {
      await loadFileContent(project.id, filename)
    }

    setSelectedFile(filename)
  }, [project, fileContents, loadFileContent, selectedFile])

  /**
   * Get file content from local cache
   */
  const getFileContent = useCallback((filename: string): string | null => {
    return fileContents.get(filename) || null
  }, [fileContents])

  /**
   * Set file content in local cache (without saving to server)
   */
  const setFileContent = useCallback((filename: string, content: string) => {
    setFileContents((prev) => {
      const next = new Map(prev)
      next.set(filename, content)
      return next
    })
  }, [])

  /**
   * Rename the current project
   */
  const renameProject = useCallback(async (name: string) => {
    if (!project) throw new Error("没有活动项目")

    try {
      setError(null)
      const result = await projectApi.renameProject(project.id, name)

      if (result.project) {
        setProject(result.project)
        updateRecentProjects(result.project)
      }

      showToast(`项目已重命名为: ${name}`, "success")
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "重命名项目失败"
      setError(errorMessage)
      showToast(errorMessage, "error")
      throw err
    }
  }, [project, updateRecentProjects, showToast])

  /**
   * Rename a file in the project
   */
  const renameFile = useCallback(async (oldFilename: string, newFilename: string) => {
    if (!project) throw new Error("没有活动项目")

    try {
      setError(null)
      const result = await projectApi.renameFile(project.id, oldFilename, newFilename)

      if (result.project) {
        setProject(result.project)
        updateRecentProjects(result.project)
      }

      showToast(`已重命名文件: ${oldFilename} → ${newFilename}`, "success")

      // Update file contents cache
      if (fileContents.has(oldFilename)) {
        const content = fileContents.get(oldFilename)!
        setFileContents((prev) => {
          const next = new Map(prev)
          next.delete(oldFilename)
          next.set(newFilename, content)
          return next
        })
      }

      // Update selected file if needed
      if (selectedFile === oldFilename) {
        setSelectedFile(newFilename)
      }

      // Update main file in project if needed
      if (project.mainFile === oldFilename && result.project) {
        // Will be updated by the project refresh
      }

      await refreshProject()
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "重命名文件失败"
      setError(errorMessage)
      showToast(errorMessage, "error")
      throw err
    }
  }, [project, fileContents, selectedFile, updateRecentProjects, refreshProject, showToast])

  /**
   * Create a new file in the project
   */
  const createFile = useCallback(async (filename: string, content = "") => {
    if (!project) throw new Error("没有活动项目")

    try {
      setError(null)
      const result = await projectApi.createFile(project.id, filename, content)

      if (result.project) {
        setProject(result.project)
        updateRecentProjects(result.project)
      }

      showToast(`已创建文件: ${filename}`, "success")

      // Load the new file content
      await loadFileContent(project.id, filename)

      await refreshProject()
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "创建文件失败"
      setError(errorMessage)
      showToast(errorMessage, "error")
      throw err
    }
  }, [project, updateRecentProjects, loadFileContent, refreshProject, showToast])

  /**
   * Create a new directory in the project
   */
  const createDirectory = useCallback(async (dirPath: string) => {
    if (!project) throw new Error("没有活动项目")

    try {
      setError(null)
      const result = await projectApi.createDirectory(project.id, dirPath)

      if (result.project) {
        setProject(result.project)
        updateRecentProjects(result.project)
      }

      showToast(`已创建目录: ${dirPath}`, "success")

      await refreshProject()
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "创建目录失败"
      setError(errorMessage)
      showToast(errorMessage, "error")
      throw err
    }
  }, [project, updateRecentProjects, refreshProject, showToast])

  /**
   * Download a single file from the project
   */
  const downloadFile = useCallback(async (filename: string) => {
    if (!project) throw new Error("没有活动项目")

    try {
      const blob = await projectApi.downloadFile(project.id, filename)

      // Create download link
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = filename.split("/").pop() || filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)

      showToast(`已下载文件: ${filename}`, "success")
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "下载文件失败"
      setError(errorMessage)
      showToast(errorMessage, "error")
      throw err
    }
  }, [project, showToast])

  /**
   * Download the entire project as a ZIP file
   */
  const downloadProject = useCallback(async () => {
    if (!project) throw new Error("没有活动项目")

    try {
      const blob = await projectApi.downloadProject(project.id)

      // Create download link
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      const safeName = project.name.replace(/[^a-zA-Z0-9\u4e00-\u9fa5._-]/g, "_")
      a.download = `${safeName}.zip`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)

      showToast(`已下载项目: ${project.name}`, "success")
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "下载项目失败"
      setError(errorMessage)
      showToast(errorMessage, "error")
      throw err
    }
  }, [project, showToast])

  return {
    project,
    loading,
    error,
    fileContents,
    selectedFile,
    recentProjects,
    uploadFiles,
    uploadZip,
    uploadZipToProject,
    deleteFile,
    setMainFile,
    updateFile,
    selectFile,
    getFileContent,
    setFileContent,
    refreshProject,
    createNewProject,
    createProjectFromTemplate,
    switchProject,
    listRecentProjects,
    clearProject,
    renameProject,
    renameFile,
    createFile,
    createDirectory,
    downloadFile,
    downloadProject,
  }
}
