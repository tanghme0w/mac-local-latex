import { Router, Request, Response } from "express"
import multer from "multer"
import fs from "fs"
import path from "path"
import archiver from "archiver"
import {
  projectStorage,
  ProjectMetadata,
  ProjectFile,
} from "../services/projectStorage.js"
import { extractZipToProject } from "../utils/zipExtractor.js"
import {
  validateFile,
  validateZipFile,
  sanitizePath,
  MAX_FILE_SIZE,
  MAX_ZIP_SIZE,
} from "../utils/fileValidation.js"
import { uploadRateLimiter } from "../utils/rateLimit.js"
import { getAllTemplates, getTemplateById } from "../services/templates.js"

const router = Router()

// Configure multer for file uploads (memory storage)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 20, // Max 20 files at once
  },
})

/**
 * POST /api/projects
 * Create a new project
 */
router.post("/api/projects", (req: Request, res: Response) => {
  try {
    const { name, templateId } = req.body

    const project = projectStorage.createProject({
      name: name || undefined,
    })

    // If template specified, add template files
    if (templateId) {
      const template = getTemplateById(templateId)
      if (template) {
        for (const [filename, content] of Object.entries(template.files)) {
          projectStorage.addFile(project.id, filename, Buffer.from(content, "utf-8"))
        }
        // Set main file if template has main.tex
        if (template.files["main.tex"]) {
          projectStorage.setMainFile(project.id, "main.tex")
        }
      }
    }

    // Return updated project
    const updatedProject = projectStorage.getProject(project.id)
    res.status(201).json(updatedProject)
  } catch (error) {
    console.error("[Project] Create project error:", error)
    res.status(500).json({
      success: false,
      error: "创建项目失败",
    })
  }
})

/**
 * GET /api/templates
 * Get all available templates
 */
router.get("/api/templates", (req: Request, res: Response) => {
  try {
    const templates = getAllTemplates()
    res.json(templates)
  } catch (error) {
    console.error("[Project] Get templates error:", error)
    res.status(500).json({
      success: false,
      error: "获取模板失败",
    })
  }
})

/**
 * GET /api/projects
 * List all projects
 */
router.get("/api/projects", (req: Request, res: Response) => {
  try {
    const projects = projectStorage.listProjects()
    res.json(projects)
  } catch (error) {
    console.error("[Project] List projects error:", error)
    res.status(500).json({
      success: false,
      error: "获取项目列表失败",
    })
  }
})

/**
 * GET /api/projects/:projectId
 * Get project metadata and files
 */
router.get("/api/projects/:projectId", (req: Request, res: Response) => {
  try {
    const { projectId } = req.params

    const project = projectStorage.getProject(projectId)
    if (!project) {
      res.status(404).json({
        success: false,
        error: "项目不存在",
      })
      return
    }

    res.json(project)
  } catch (error) {
    console.error("[Project] Get project error:", error)
    res.status(500).json({
      success: false,
      error: "获取项目失败",
    })
  }
})

/**
 * POST /api/projects/:projectId/files
 * Upload files to a project
 */
router.post(
  "/api/projects/:projectId/files",
  upload.array("files", 20) as any,
  async (req: Request, res: Response) => {
    const clientIp = (req.ip || req.socket.remoteAddress || "unknown").split(":").pop() || "unknown"

    if (!uploadRateLimiter.check(clientIp)) {
      const remaining = uploadRateLimiter.getResetTime(clientIp)
      const waitTime = remaining ? Math.ceil((remaining - Date.now()) / 1000 / 60) : 15
      res.status(429).json({
        success: false,
        error: `上传请求过多，请在 ${waitTime} 分钟后重试`,
      })
      return
    }

    try {
      const { projectId } = req.params
      const files = req.files as Express.Multer.File[]

      if (!files || files.length === 0) {
        res.status(400).json({
          success: false,
          error: "没有上传文件",
        })
        return
      }

      const project = projectStorage.getProject(projectId)
      if (!project) {
        res.status(404).json({
          success: false,
          error: "项目不存在",
        })
        return
      }

      const addedFiles: ProjectFile[] = []
      const errors: string[] = []

      for (const file of files) {
        const validation = validateFile(file.originalname, file.size)
        if (!validation.valid) {
          errors.push(`${file.originalname}: ${validation.error}`)
          continue
        }

        const result = projectStorage.addFile(projectId, file.originalname, file.buffer)
        if (!result.success) {
          errors.push(`${file.originalname}: ${result.error}`)
        } else if (result.file) {
          addedFiles.push(result.file)
        }
      }

      // Refresh project to get updated state
      const updatedProject = projectStorage.getProject(projectId)

      res.json({
        success: true,
        files: addedFiles,
        errors: errors.length > 0 ? errors : undefined,
        project: updatedProject,
      })
    } catch (error) {
      console.error("[Project] Upload files error:", error)
      res.status(500).json({
        success: false,
        error: "上传文件失败",
      })
    }
  }
)

/**
 * POST /api/projects/:projectId/zip
 * Upload and extract a ZIP archive to a project
 */
router.post(
  "/api/projects/:projectId/zip",
  upload.single("zip") as any,
  async (req: Request, res: Response) => {
    const clientIp = (req.ip || req.socket.remoteAddress || "unknown").split(":").pop() || "unknown"

    if (!uploadRateLimiter.check(clientIp)) {
      const remaining = uploadRateLimiter.getResetTime(clientIp)
      const waitTime = remaining ? Math.ceil((remaining - Date.now()) / 1000 / 60) : 15
      res.status(429).json({
        success: false,
        error: `上传请求过多，请在 ${waitTime} 分钟后重试`,
      })
      return
    }

    try {
      const { projectId } = req.params
      const file = req.file as Express.Multer.File | undefined

      if (!file) {
        res.status(400).json({
          success: false,
          error: "没有上传 ZIP 文件",
        })
        return
      }

      // Validate ZIP file
      const validation = validateZipFile(file.size)
      if (!validation.valid) {
        res.status(400).json({
          success: false,
          error: validation.error,
        })
        return
      }

      const project = projectStorage.getProject(projectId)
      if (!project) {
        res.status(404).json({
          success: false,
          error: "项目不存在",
        })
        return
      }

      // Extract ZIP
      const projectDir = projectStorage.getProjectDir(projectId)
      const result = await extractZipToProject(projectId, projectDir, file.buffer)

      if (!result.success) {
        res.status(400).json({
          success: false,
          error: result.error || "解压失败",
        })
        return
      }

      // Force rebuild metadata from disk to pick up newly extracted files
      projectStorage.rebuildProjectMetadataFromDisk(projectId)

      // Set main file if detected
      if (result.mainFile) {
        projectStorage.setMainFile(projectId, result.mainFile)
      }

      // Refresh project to get updated state
      const updatedProject = projectStorage.getProject(projectId)

      res.json({
        success: true,
        files: result.files,
        mainFile: result.mainFile,
        skippedFiles: result.skippedFiles.length > 0 ? result.skippedFiles : undefined,
        project: updatedProject,
      })
    } catch (error) {
      console.error("[Project] Upload ZIP error:", error)
      res.status(500).json({
        success: false,
        error: "上传 ZIP 失败",
      })
    }
  }
)

/**
 * DELETE /api/projects/:projectId/files/:filename
 * Delete a file from a project
 */
router.delete("/api/projects/:projectId/files/:filename", (req: Request, res: Response) => {
  try {
    const { projectId, filename } = req.params

    // Sanitize filename
    const sanitized = sanitizePath(filename)
    if (sanitized !== filename) {
      res.status(400).json({
        success: false,
        error: "文件名包含非法字符",
      })
      return
    }

    const project = projectStorage.getProject(projectId)
    if (!project) {
      res.status(404).json({
        success: false,
        error: "项目不存在",
      })
      return
    }

    const result = projectStorage.deleteFile(projectId, sanitized)
    if (!result.success) {
      res.status(400).json({
        success: false,
        error: result.error,
      })
      return
    }

    // Refresh project
    const updatedProject = projectStorage.getProject(projectId)

    res.json({
      success: true,
      project: updatedProject,
    })
  } catch (error) {
    console.error("[Project] Delete file error:", error)
    res.status(500).json({
      success: false,
      error: "删除文件失败",
    })
  }
})

/**
 * PUT/POST /api/projects/:projectId/files/:filename
 * Update file content (POST also accepted for sendBeacon compatibility)
 */
const updateFileHandler = (req: Request, res: Response) => {
  try {
    const { projectId, filename } = req.params
    const { content } = req.body

    if (typeof content !== "string") {
      res.status(400).json({
        success: false,
        error: "请求体必须包含 content 字符串",
      })
      return
    }

    // Sanitize filename
    const sanitized = sanitizePath(filename)
    if (sanitized !== filename) {
      res.status(400).json({
        success: false,
        error: "文件名包含非法字符",
      })
      return
    }

    const project = projectStorage.getProject(projectId)
    if (!project) {
      res.status(404).json({
        success: false,
        error: "项目不存在",
      })
      return
    }

    const result = projectStorage.updateFile(projectId, sanitized, content)
    if (!result.success) {
      res.status(400).json({
        success: false,
        error: result.error,
      })
      return
    }

    // Refresh project
    const updatedProject = projectStorage.getProject(projectId)

    res.json({
      success: true,
      project: updatedProject,
    })
  } catch (error) {
    console.error("[Project] Update file error:", error)
    res.status(500).json({
      success: false,
      error: "更新文件失败",
    })
  }
}

router.put("/api/projects/:projectId/files/:filename", updateFileHandler)
router.post("/api/projects/:projectId/files/:filename/save", updateFileHandler)

/**
 * GET /api/projects/:projectId/files/:filename
 * Get file content
 */
router.get("/api/projects/:projectId/files/:filename", (req: Request, res: Response) => {
  try {
    const { projectId, filename } = req.params

    // Sanitize filename
    const sanitized = sanitizePath(filename)
    if (sanitized !== filename) {
      res.status(400).json({
        success: false,
        error: "文件名包含非法字符",
      })
      return
    }

    const project = projectStorage.getProject(projectId)
    if (!project) {
      res.status(404).json({
        success: false,
        error: "项目不存在",
      })
      return
    }

    const content = projectStorage.getFile(projectId, sanitized)
    if (!content) {
      res.status(404).json({
        success: false,
        error: "文件不存在",
      })
      return
    }

    // Determine content type
    const ext = filename.substring(filename.lastIndexOf(".")).toLowerCase()
    const contentTypes: Record<string, string> = {
      ".tex": "text/plain",
      ".bib": "text/plain",
      ".sty": "text/plain",
      ".cls": "text/plain",
      ".txt": "text/plain",
      ".md": "text/markdown",
      ".json": "application/json",
      ".pdf": "application/pdf",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".gif": "image/gif",
      ".svg": "image/svg+xml",
    }

    const contentType = contentTypes[ext] || "application/octet-stream"

    res.set({
      "Content-Type": contentType,
      "Cache-Control": "no-cache",
    })

    // For text files, send as UTF-8 string
    if (contentType.startsWith("text/")) {
      res.send(content.toString("utf-8"))
    } else {
      res.send(content)
    }
  } catch (error) {
    console.error("[Project] Get file error:", error)
    res.status(500).json({
      success: false,
      error: "获取文件失败",
    })
  }
})

/**
 * PUT /api/projects/:projectId/main-file
 * Set the main file for a project
 */
router.put("/api/projects/:projectId/main-file", (req: Request, res: Response) => {
  try {
    const { projectId } = req.params
    const { filename } = req.body

    if (!filename || typeof filename !== "string") {
      res.status(400).json({
        success: false,
        error: "请求体必须包含 filename 字符串",
      })
      return
    }

    // Sanitize filename
    const sanitized = sanitizePath(filename)
    if (sanitized !== filename) {
      res.status(400).json({
        success: false,
        error: "文件名包含非法字符",
      })
      return
    }

    const result = projectStorage.setMainFile(projectId, sanitized)
    if (!result.success) {
      res.status(400).json({
        success: false,
        error: result.error,
      })
      return
    }

    // Refresh project
    const updatedProject = projectStorage.getProject(projectId)

    res.json({
      success: true,
      project: updatedProject,
    })
  } catch (error) {
    console.error("[Project] Set main file error:", error)
    res.status(500).json({
      success: false,
      error: "设置主文件失败",
    })
  }
})

/**
 * DELETE /api/projects/:projectId
 * Delete a project
 */
router.delete("/api/projects/:projectId", (req: Request, res: Response) => {
  try {
    const { projectId } = req.params

    const project = projectStorage.getProject(projectId)
    if (!project) {
      res.status(404).json({
        success: false,
        error: "项目不存在",
      })
      return
    }

    projectStorage.deleteProject(projectId)

    res.json({
      success: true,
    })
  } catch (error) {
    console.error("[Project] Delete project error:", error)
    res.status(500).json({
      success: false,
      error: "删除项目失败",
    })
  }
})

/**
 * PUT /api/projects/:projectId/name
 * Rename a project
 */
router.put("/api/projects/:projectId/name", (req: Request, res: Response) => {
  try {
    const { projectId } = req.params
    const { name } = req.body

    if (!name || typeof name !== "string") {
      res.status(400).json({
        success: false,
        error: "请求体必须包含 name 字符串",
      })
      return
    }

    const result = projectStorage.renameProject(projectId, name)
    if (!result.success) {
      res.status(400).json({
        success: false,
        error: result.error,
      })
      return
    }

    // Refresh project
    const updatedProject = projectStorage.getProject(projectId)

    res.json({
      success: true,
      project: updatedProject,
    })
  } catch (error) {
    console.error("[Project] Rename project error:", error)
    res.status(500).json({
      success: false,
      error: "重命名项目失败",
    })
  }
})

/**
 * GET /api/projects/:projectId/download
 * Download a project as a ZIP file
 */
router.get("/api/projects/:projectId/download", (req: Request, res: Response) => {
  try {
    const { projectId } = req.params

    const project = projectStorage.getProject(projectId)
    if (!project) {
      res.status(404).json({
        success: false,
        error: "项目不存在",
      })
      return
    }

    const projectDir = projectStorage.getProjectDir(projectId)

    // Create a ZIP archive
    const archive = archiver("zip", {
      zlib: { level: 9 }, // Maximum compression
    })

    // Set headers for download
    const safeFileName = project.name.replace(/[^a-zA-Z0-9\u4e00-\u9fa5._-]/g, "_")
    res.attachment(`${safeFileName}.zip`)
    archive.pipe(res)

    // Add all files except project.json
    const entries = fs.readdirSync(projectDir, { recursive: true }) as string[]
    for (const entry of entries) {
      const fullPath = path.join(projectDir, entry)
      const stat = fs.statSync(fullPath)

      if (stat.isFile() && path.basename(fullPath) !== "project.json") {
        archive.file(fullPath, { name: entry })
      }
    }

    archive.finalize()

    archive.on("error", (err) => {
      console.error("[Project] Archive error:", err)
      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          error: "创建 ZIP 失败",
        })
      }
    })
  } catch (error) {
    console.error("[Project] Download project error:", error)
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        error: "下载项目失败",
      })
    }
  }
})

/**
 * GET /api/projects/:projectId/files/:filename/download
 * Download a single file from a project
 */
router.get("/api/projects/:projectId/files/:filename/download", (req: Request, res: Response) => {
  try {
    const { projectId, filename } = req.params

    // Sanitize filename
    const sanitized = sanitizePath(filename)
    if (sanitized !== filename) {
      res.status(400).json({
        success: false,
        error: "文件名包含非法字符",
      })
      return
    }

    const project = projectStorage.getProject(projectId)
    if (!project) {
      res.status(404).json({
        success: false,
        error: "项目不存在",
      })
      return
    }

    const content = projectStorage.getFile(projectId, sanitized)
    if (!content) {
      res.status(404).json({
        success: false,
        error: "文件不存在",
      })
      return
    }

    // Determine content type
    const ext = filename.substring(filename.lastIndexOf(".")).toLowerCase()
    const contentTypes: Record<string, string> = {
      ".tex": "text/plain",
      ".bib": "text/plain",
      ".sty": "text/plain",
      ".cls": "text/plain",
      ".txt": "text/plain",
      ".md": "text/markdown",
      ".json": "application/json",
      ".pdf": "application/pdf",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".gif": "image/gif",
      ".svg": "image/svg+xml",
    }

    const contentType = contentTypes[ext] || "application/octet-stream"

    // Set headers for download
    res.set({
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${encodeURIComponent(filename)}"`,
      "Content-Length": content.length.toString(),
    })

    res.send(content)
  } catch (error) {
    console.error("[Project] Download file error:", error)
    res.status(500).json({
      success: false,
      error: "下载文件失败",
    })
  }
})

/**
 * PUT /api/projects/:projectId/files/:filename/rename
 * Rename a file in a project
 */
router.put("/api/projects/:projectId/files/:filename/rename", (req: Request, res: Response) => {
  try {
    const { projectId, filename } = req.params
    const { newFilename } = req.body

    if (!newFilename || typeof newFilename !== "string") {
      res.status(400).json({
        success: false,
        error: "请求体必须包含 newFilename 字符串",
      })
      return
    }

    // Sanitize both filenames
    const sanitized = sanitizePath(filename)
    const sanitizedNew = sanitizePath(newFilename)

    if (sanitized !== filename) {
      res.status(400).json({
        success: false,
        error: "原文件名包含非法字符",
      })
      return
    }

    if (sanitizedNew !== newFilename) {
      res.status(400).json({
        success: false,
        error: "新文件名包含非法字符",
      })
      return
    }

    const result = projectStorage.renameFile(projectId, sanitized, sanitizedNew)
    if (!result.success) {
      res.status(400).json({
        success: false,
        error: result.error,
      })
      return
    }

    // Refresh project
    const updatedProject = projectStorage.getProject(projectId)

    res.json({
      success: true,
      project: updatedProject,
    })
  } catch (error) {
    console.error("[Project] Rename file error:", error)
    res.status(500).json({
      success: false,
      error: "重命名文件失败",
    })
  }
})

/**
 * POST /api/projects/:projectId/files
 * Create a new file in a project
 */
router.post("/api/projects/:projectId/files/create", (req: Request, res: Response) => {
  try {
    const { projectId } = req.params
    const { filename, content } = req.body

    if (!filename || typeof filename !== "string") {
      res.status(400).json({
        success: false,
        error: "请求体必须包含 filename 字符串",
      })
      return
    }

    // Sanitize filename
    const sanitized = sanitizePath(filename)
    if (sanitized !== filename) {
      res.status(400).json({
        success: false,
        error: "文件名包含非法字符",
      })
      return
    }

    const result = projectStorage.createFile(projectId, sanitized, content || "")
    if (!result.success) {
      res.status(400).json({
        success: false,
        error: result.error,
      })
      return
    }

    // Refresh project
    const updatedProject = projectStorage.getProject(projectId)

    res.json({
      success: true,
      project: updatedProject,
      file: result.file,
    })
  } catch (error) {
    console.error("[Project] Create file error:", error)
    res.status(500).json({
      success: false,
      error: "创建文件失败",
    })
  }
})

/**
 * POST /api/projects/:projectId/directories
 * Create a new directory in a project
 */
router.post("/api/projects/:projectId/directories", (req: Request, res: Response) => {
  try {
    const { projectId } = req.params
    const { path: dirPath } = req.body

    if (!dirPath || typeof dirPath !== "string") {
      res.status(400).json({
        success: false,
        error: "请求体必须包含 path 字符串",
      })
      return
    }

    // Sanitize path
    const sanitized = sanitizePath(dirPath)
    if (sanitized !== dirPath) {
      res.status(400).json({
        success: false,
        error: "目录路径包含非法字符",
      })
      return
    }

    const result = projectStorage.createDirectory(projectId, sanitized)
    if (!result.success) {
      res.status(400).json({
        success: false,
        error: result.error,
      })
      return
    }

    // Refresh project
    const updatedProject = projectStorage.getProject(projectId)

    res.json({
      success: true,
      project: updatedProject,
    })
  } catch (error) {
    console.error("[Project] Create directory error:", error)
    res.status(500).json({
      success: false,
      error: "创建目录失败",
    })
  }
})

/**
 * GET /api/projects/:projectId/stats
 * Get project statistics
 */
router.get("/api/projects/:projectId/stats", (req: Request, res: Response) => {
  try {
    const { projectId } = req.params

    const stats = projectStorage.getProjectStats(projectId)
    if (!stats) {
      res.status(404).json({
        success: false,
        error: "项目不存在",
      })
      return
    }

    res.json({
      success: true,
      stats,
    })
  } catch (error) {
    console.error("[Project] Get stats error:", error)
    res.status(500).json({
      success: false,
      error: "获取统计信息失败",
    })
  }
})

/**
 * GET /api/projects/:projectId/events
 * Server-Sent Events endpoint for real-time project updates
 */
router.get("/api/projects/:projectId/events", (req: Request, res: Response) => {
  const { projectId } = req.params

  // Set headers for SSE
  res.setHeader("Content-Type", "text/event-stream")
  res.setHeader("Cache-Control", "no-cache")
  res.setHeader("Connection", "keep-alive")
  res.setHeader("X-Accel-Buffering", "no") // Disable nginx buffering

  // Send initial connection message
  res.write(`data: ${JSON.stringify({ type: "connected", projectId })}\n\n`)

  // Subscribe to project changes
  const unsubscribe = projectStorage.subscribe(projectId, (project) => {
    try {
      res.write(`data: ${JSON.stringify({ type: "update", project })}\n\n`)
    } catch (error) {
      // Client disconnected
      unsubscribe()
    }
  })

  // Send initial project state
  const project = projectStorage.getProject(projectId)
  if (project) {
    try {
      res.write(`data: ${JSON.stringify({ type: "init", project })}\n\n`)
    } catch (error) {
      // Client disconnected
      unsubscribe()
    }
  }

  // Cleanup on connection close
  req.on("close", () => {
    unsubscribe()
  })
})

/**
 * POST /api/projects/:projectId/sync
 * Manual sync endpoint (fallback for clients without SSE support)
 */
router.post("/api/projects/:projectId/sync", (req: Request, res: Response) => {
  try {
    const { projectId } = req.params
    const { lastAccessedAt } = req.body

    const project = projectStorage.getProject(projectId)
    if (!project) {
      res.status(404).json({
        success: false,
        error: "项目不存在",
      })
      return
    }

    // Check if project was modified since last check
    const hasChanges = !lastAccessedAt || project.accessedAt > lastAccessedAt

    res.json({
      success: true,
      hasChanges,
      project: hasChanges ? project : undefined,
    })
  } catch (error) {
    console.error("[Project] Sync error:", error)
    res.status(500).json({
      success: false,
      error: "同步失败",
    })
  }
})

export default router
