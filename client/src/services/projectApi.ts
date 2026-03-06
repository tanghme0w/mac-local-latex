const API_BASE = "/api"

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

export interface ProjectTemplate {
  id: string
  name: string
  description: string
  category: string
  files: Record<string, string>
}

export interface UploadFilesResult {
  success: boolean
  files: ProjectFile[]
  errors?: string[]
  project?: ProjectMetadata
}

export interface UploadZipResult {
  success: boolean
  files: ProjectFile[]
  mainFile?: string | null
  skippedFiles?: string[]
  project?: ProjectMetadata
  error?: string
}

export interface CreateProjectOptions {
  name?: string
  templateId?: string
}

/**
 * Create a new project
 */
export async function createProject(options: CreateProjectOptions = {}): Promise<ProjectMetadata> {
  const response = await fetch(`${API_BASE}/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(options),
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "创建项目失败" }))
    throw new Error(error.error || "创建项目失败")
  }

  return response.json()
}

/**
 * Get all available templates
 */
export async function getTemplates(): Promise<ProjectTemplate[]> {
  const response = await fetch(`${API_BASE}/templates`)

  if (!response.ok) {
    throw new Error("获取模板失败")
  }

  return response.json()
}

/**
 * List all projects
 */
export async function listProjects(): Promise<ProjectMetadata[]> {
  const response = await fetch(`${API_BASE}/projects`)

  if (!response.ok) {
    throw new Error("获取项目列表失败")
  }

  return response.json()
}

/**
 * Get a project by ID
 */
export async function getProject(projectId: string): Promise<ProjectMetadata | null> {
  const response = await fetch(`${API_BASE}/projects/${projectId}`)

  if (!response.ok) {
    if (response.status === 404) return null
    throw new Error("获取项目失败")
  }

  return response.json()
}

/**
 * Upload files to a project
 */
export async function uploadFiles(
  projectId: string,
  files: File[]
): Promise<UploadFilesResult> {
  const formData = new FormData()
  files.forEach((file) => {
    formData.append("files", file)
  })

  const response = await fetch(`${API_BASE}/projects/${projectId}/files`, {
    method: "POST",
    body: formData,
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "上传文件失败" }))
    throw new Error(error.error || "上传文件失败")
  }

  return response.json()
}

/**
 * Upload a ZIP archive to a project
 */
export async function uploadZip(projectId: string, zipFile: File): Promise<UploadZipResult> {
  const formData = new FormData()
  formData.append("zip", zipFile)

  const response = await fetch(`${API_BASE}/projects/${projectId}/zip`, {
    method: "POST",
    body: formData,
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "上传 ZIP 失败" }))
    throw new Error(error.error || "上传 ZIP 失败")
  }

  return response.json()
}

/**
 * Delete a file from a project
 */
export async function deleteFile(
  projectId: string,
  filename: string
): Promise<{ success: boolean; project?: ProjectMetadata; error?: string }> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/files/${encodeURIComponent(filename)}`, {
    method: "DELETE",
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "删除文件失败" }))
    throw new Error(error.error || "删除文件失败")
  }

  return response.json()
}

/**
 * Update file content
 */
export async function updateFileContent(
  projectId: string,
  filename: string,
  content: string
): Promise<{ success: boolean; project?: ProjectMetadata; error?: string }> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/files/${encodeURIComponent(filename)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content }),
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "更新文件失败" }))
    throw new Error(error.error || "更新文件失败")
  }

  return response.json()
}

/**
 * Get file content
 */
export async function getFileContent(
  projectId: string,
  filename: string
): Promise<string> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/files/${encodeURIComponent(filename)}`)

  if (!response.ok) {
    throw new Error("获取文件内容失败")
  }

  return response.text()
}

/**
 * Set the main file for a project
 */
export async function setMainFile(
  projectId: string,
  filename: string
): Promise<{ success: boolean; project?: ProjectMetadata; error?: string }> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/main-file`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename }),
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "设置主文件失败" }))
    throw new Error(error.error || "设置主文件失败")
  }

  return response.json()
}

/**
 * Delete a project
 */
export async function deleteProject(projectId: string): Promise<{ success: boolean }> {
  const response = await fetch(`${API_BASE}/projects/${projectId}`, {
    method: "DELETE",
  })

  if (!response.ok) {
    throw new Error("删除项目失败")
  }

  return response.json()
}

/**
 * Download a project as a ZIP file
 */
export async function downloadProject(projectId: string): Promise<Blob> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/download`, {
    method: "GET",
  })

  if (!response.ok) {
    throw new Error("下载项目失败")
  }

  return response.blob()
}

/**
 * Rename a project
 */
export async function renameProject(
  projectId: string,
  name: string
): Promise<{ success: boolean; project?: ProjectMetadata; error?: string }> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/name`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "重命名项目失败" }))
    throw new Error(error.error || "重命名项目失败")
  }

  return response.json()
}

/**
 * Rename a file in a project
 */
export async function renameFile(
  projectId: string,
  filename: string,
  newFilename: string
): Promise<{ success: boolean; project?: ProjectMetadata; error?: string }> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/files/${encodeURIComponent(filename)}/rename`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ newFilename }),
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "重命名文件失败" }))
    throw new Error(error.error || "重命名文件失败")
  }

  return response.json()
}

/**
 * Create a new file in a project
 */
export async function createFile(
  projectId: string,
  filename: string,
  content?: string
): Promise<{ success: boolean; project?: ProjectMetadata; file?: ProjectFile; error?: string }> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/files/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename, content }),
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "创建文件失败" }))
    throw new Error(error.error || "创建文件失败")
  }

  return response.json()
}

/**
 * Create a new directory in a project
 */
export async function createDirectory(
  projectId: string,
  dirPath: string
): Promise<{ success: boolean; project?: ProjectMetadata; error?: string }> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/directories`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: dirPath }),
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "创建目录失败" }))
    throw new Error(error.error || "创建目录失败")
  }

  return response.json()
}

/**
 * Download a single file from a project
 */
export async function downloadFile(projectId: string, filename: string): Promise<Blob> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/files/${encodeURIComponent(filename)}/download`, {
    method: "GET",
  })

  if (!response.ok) {
    throw new Error("下载文件失败")
  }

  return response.blob()
}

/**
 * Get project statistics
 */
export async function getProjectStats(
  projectId: string
): Promise<{ success: boolean; stats?: { fileCount: number; totalSize: number; texFileCount: number; imageFileCount: number }; error?: string }> {
  const response = await fetch(`${API_BASE}/projects/${projectId}/stats`, {
    method: "GET",
  })

  if (!response.ok) {
    throw new Error("获取统计信息失败")
  }

  return response.json()
}
