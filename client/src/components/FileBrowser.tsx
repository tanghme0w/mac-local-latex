import { useState } from "react"
import {
  File,
  FileText,
  Image,
  BookOpen,
  Code,
  FileJson,
  Trash2,
  Star,
  ChevronRight,
  ChevronDown,
  MoreVertical,
  Check,
  Upload,
  Plus,
  Download,
  Edit3,
  FolderPlus,
  FilePlus,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import type { ProjectFile } from "@/services/projectApi"

interface FileBrowserProps {
  files: ProjectFile[]
  mainFile: string | null
  selectedFile: string | null
  onFileSelect: (filename: string | null) => void
  onDeleteFile: (filename: string) => void
  onSetMainFile: (filename: string) => void
  onUploadFiles?: (files: File[]) => Promise<void>
  onUploadZip?: (zipFile: File) => Promise<void>
  loading?: boolean
  uploadDisabled?: boolean
  onRenameFile?: (oldFilename: string, newFilename: string) => Promise<void>
  onDownloadFile?: (filename: string) => Promise<void>
  onCreateFile?: (filename: string) => Promise<void>
  onCreateDirectory?: (dirPath: string) => Promise<void>
  onDownloadProject?: () => Promise<void>
  onRenameProject?: (name: string) => Promise<void>
  projectName?: string | null
}

export default function FileBrowser({
  files,
  mainFile,
  selectedFile,
  onFileSelect,
  onDeleteFile,
  onSetMainFile,
  onUploadFiles,
  onUploadZip,
  loading = false,
  uploadDisabled = false,
  onRenameFile,
  onDownloadFile,
  onCreateFile,
  onCreateDirectory,
  onDownloadProject,
  onRenameProject,
  projectName,
}: FileBrowserProps) {
  const [collapsed, setCollapsed] = useState(false)
  const [contextMenu, setContextMenu] = useState<{ file: string; x: number; y: number } | null>(null)
  const [showUploadMenu, setShowUploadMenu] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [showNewFileDialog, setShowNewFileDialog] = useState(false)
  const [showNewDirDialog, setShowNewDirDialog] = useState(false)
  const [showRenameDialog, setShowRenameDialog] = useState(false)
  const [showRenameProjectDialog, setShowRenameProjectDialog] = useState(false)
  const [newFileName, setNewFileName] = useState("")
  const [newDirName, setNewDirName] = useState("")
  const [renameFileName, setRenameFileName] = useState("")
  const [renameProjectName, setRenameProjectName] = useState(projectName || "")

  const getFileIcon = (filename: string) => {
    const ext = filename.substring(filename.lastIndexOf(".")).toLowerCase()

    if (ext === ".tex") return <FileText className="w-4 h-4" />
    if (ext === ".bib") return <BookOpen className="w-4 h-4" />
    if ([".png", ".jpg", ".jpeg", ".gif", ".svg", ".eps", ".pdf"].includes(ext)) return <Image className="w-4 h-4" />
    if ([".sty", ".cls"].includes(ext)) return <Code className="w-4 h-4" />
    if (ext === ".json") return <FileJson className="w-4 h-4" />

    return <File className="w-4 h-4" />
  }

  const handleFileClick = (filename: string) => {
    onFileSelect(filename)
    setContextMenu(null)
  }

  const handleContextMenu = (e: React.MouseEvent, filename: string) => {
    e.preventDefault()
    e.stopPropagation()
    setContextMenu({ file: filename, x: e.clientX, y: e.clientY })
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files
    if (!fileList || fileList.length === 0 || !onUploadFiles) return

    setIsUploading(true)
    try {
      const files = Array.from(fileList)
      // Separate ZIP and regular files
      const zipFiles = files.filter((f) => f.name.endsWith(".zip"))
      const otherFiles = files.filter((f) => !f.name.endsWith(".zip"))

      // Handle ZIP files first
      for (const zipFile of zipFiles) {
        if (onUploadZip) await onUploadZip(zipFile)
      }
      // Handle other files
      if (otherFiles.length > 0) {
        await onUploadFiles(otherFiles)
      }
    } catch (err) {
      console.error("Upload error:", err)
    } finally {
      setIsUploading(false)
      setShowUploadMenu(false)
      e.target.value = ""
    }
  }

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  }

  const handleCreateFile = async () => {
    if (!newFileName.trim() || !onCreateFile) return

    try {
      await onCreateFile(newFileName.trim())
      setNewFileName("")
      setShowNewFileDialog(false)
    } catch (err) {
      console.error("Create file error:", err)
    }
  }

  const handleCreateDirectory = async () => {
    if (!newDirName.trim() || !onCreateDirectory) return

    try {
      await onCreateDirectory(newDirName.trim())
      setNewDirName("")
      setShowNewDirDialog(false)
    } catch (err) {
      console.error("Create directory error:", err)
    }
  }

  const handleRenameFile = async () => {
    if (!contextMenu || !renameFileName.trim() || !onRenameFile) return

    try {
      await onRenameFile(contextMenu.file, renameFileName.trim())
      setRenameFileName("")
      setShowRenameDialog(false)
      setContextMenu(null)
    } catch (err) {
      console.error("Rename file error:", err)
    }
  }

  const handleRenameProject = async () => {
    if (!renameProjectName.trim() || !onRenameProject) return

    try {
      await onRenameProject(renameProjectName.trim())
      setShowRenameProjectDialog(false)
    } catch (err) {
      console.error("Rename project error:", err)
    }
  }

  const handleDownloadFile = async () => {
    if (!contextMenu || !onDownloadFile) return

    try {
      await onDownloadFile(contextMenu.file)
      setContextMenu(null)
    } catch (err) {
      console.error("Download file error:", err)
    }
  }

  // Group files by directory
  const groupedFiles = files.reduce((acc, file) => {
    const parts = file.filename.split("/")
    if (parts.length === 1) {
      // Root level file
      if (!acc[""]) acc[""] = []
      acc[""].push(file)
    } else {
      // File in subdirectory
      const dir = parts.slice(0, -1).join("/")
      if (!acc[dir]) acc[dir] = []
      acc[dir].push(file)
    }
    return acc
  }, {} as Record<string, ProjectFile[]>)

  const canUpload = onUploadFiles || onUploadZip

  return (
    <>
      <div className="flex flex-col h-full bg-[#161B22] border-r border-[#21262D]">
        {/* Header */}
        <div className="flex items-center justify-between h-10 px-3 border-b border-[#21262D]">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <button
              onClick={() => setCollapsed(!collapsed)}
              className="text-[#8B949E] hover:text-[#E6EDF3] transition-colors flex-shrink-0"
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            <span className="text-xs font-medium text-[#E6EDF3] truncate">
              {projectName || "文件"} ({files.length})
            </span>
          </div>
          <div className="flex items-center gap-1">
            {!collapsed && onDownloadProject && (
              <TooltipProvider delayDuration={300}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={() => onDownloadProject()}
                      className="text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#21262D] p-1 rounded transition-colors"
                      title="下载项目 (ZIP)"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>下载项目 (ZIP)</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            {!collapsed && onRenameProject && (
              <TooltipProvider delayDuration={300}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={() => {
                        setRenameProjectName(projectName || "")
                        setShowRenameProjectDialog(true)
                      }}
                      className="text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#21262D] p-1 rounded transition-colors"
                      title="重命名项目"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>重命名项目</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            {canUpload && (
              <div className="relative">
                <input
                  type="file"
                  multiple
                  accept=".tex,.bib,.sty,.cls,.png,.jpg,.jpeg,.gif,.svg,.eps,.pdf,.zip"
                  onChange={handleFileUpload}
                  className="hidden"
                  id="file-upload-input"
                  disabled={uploadDisabled || isUploading}
                />
                <TooltipProvider delayDuration={300}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        onClick={() => document.getElementById("file-upload-input")?.click()}
                        disabled={uploadDisabled || isUploading}
                        className="text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#21262D] p-1 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        title="上传文件"
                      >
                        {collapsed ? <Upload className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>上传文件 (支持 ZIP)</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
            )}
            {loading && (
              <div className="w-4 h-4 border-2 border-[#3B82F6] border-t-transparent rounded-full animate-spin" />
            )}
          </div>
        </div>

        {/* File List */}
        {!collapsed && (
          <div className="flex-1 overflow-y-auto py-2">
            {Object.keys(groupedFiles).length === 0 ? (
              <div className="px-3 py-8 text-center">
                <File className="w-8 h-8 mx-auto text-[#484f58] mb-2" />
                <p className="text-xs text-[#8B949E]">暂无文件</p>
                {canUpload && (
                  <button
                    onClick={() => document.getElementById("file-upload-input")?.click()}
                    className="text-xs text-[#3B82F6] hover:text-[#58A6FF] mt-1"
                  >
                    点击上传文件
                  </button>
                )}
              </div>
            ) : (
              <>
                {Object.entries(groupedFiles).map(([dir, dirFiles]) => (
                  <div key={dir || "root"}>
                    {dir && (
                      <div className="px-3 py-1.5 text-xs text-[#8B949E] font-medium flex items-center gap-1">
                        <ChevronRight className="w-3 h-3" />
                        {dir}
                      </div>
                    )}
                    {dirFiles.map((file) => {
                      const isSelected = selectedFile === file.filename
                      const isMain = mainFile === file.filename

                      return (
                        <div
                          key={file.filename}
                          onContextMenu={(e) => handleContextMenu(e, file.filename)}
                          className={`group flex items-center gap-2 px-3 py-1.5 cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-[#1F6FEB]/20 text-[#58A6FF] border-r-2 border-[#58A6FF]"
                              : "text-[#8B949E] hover:bg-[#21262D] hover:text-[#E6EDF3]"
                          }`}
                          onClick={() => handleFileClick(file.filename)}
                        >
                          <div className="flex-shrink-0 opacity-70">
                            {getFileIcon(file.filename)}
                          </div>
                          <span className="flex-1 text-xs truncate">{dir ? file.filename.split("/").pop() : file.filename}</span>
                          <span className="text-[10px] text-[#484f58] flex-shrink-0">
                            {formatFileSize(file.size)}
                          </span>
                          {isMain && (
                            <TooltipProvider delayDuration={300}>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <div className="flex-shrink-0">
                                    <Star className="w-3 h-3 text-[#F0883E] fill-[#F0883E]" />
                                  </div>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>主文件</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              handleContextMenu(e, file.filename)
                            }}
                            className={`flex-shrink-0 p-0.5 hover:bg-[#30363D] rounded transition-opacity ${
                              isSelected ? "opacity-70 hover:opacity-100" : "opacity-0 group-hover:opacity-100"
                            }`}
                          >
                            <MoreVertical className="w-3 h-3" />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {/* Footer hint */}
        {!collapsed && (
          <div className="px-3 py-2 border-t border-[#21262D] flex items-center justify-between gap-2">
            <p className="text-[10px] text-[#484f58] flex-1 truncate">
              支持 .tex, .bib, .sty, .png, .jpg, .pdf 等文件
            </p>
            <div className="flex items-center gap-1">
              {onCreateFile && (
                <TooltipProvider delayDuration={300}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        onClick={() => {
                          setNewFileName("")
                          setShowNewFileDialog(true)
                        }}
                        disabled={uploadDisabled}
                        className="text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#21262D] p-1 rounded transition-colors disabled:opacity-50"
                        title="新建文件"
                      >
                        <FilePlus className="w-3.5 h-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>新建文件</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
              {onCreateDirectory && (
                <TooltipProvider delayDuration={300}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        onClick={() => {
                          setNewDirName("")
                          setShowNewDirDialog(true)
                        }}
                        disabled={uploadDisabled}
                        className="text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#21262D] p-1 rounded transition-colors disabled:opacity-50"
                        title="新建目录"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>新建目录</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setContextMenu(null)}
          />
          <div
            className="fixed z-50 min-w-[180px] bg-[#21262D] border border-[#30363D] rounded-md shadow-lg py-1"
            style={{
              left: `${Math.min(contextMenu.x, window.innerWidth - 200)}px`,
              top: `${Math.min(contextMenu.y, window.innerHeight - 200)}px`,
            }}
          >
            <button
              onClick={() => {
                onSetMainFile(contextMenu.file)
                setContextMenu(null)
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-[#E6EDF3] hover:bg-[#30363D] flex items-center gap-2"
            >
              <Star className="w-3 h-3 text-[#F0883E]" />
              设为主文件
            </button>
            {onRenameFile && (
              <button
                onClick={() => {
                  const basename = contextMenu.file.split("/").pop() || contextMenu.file
                  setRenameFileName(basename)
                  setShowRenameDialog(true)
                }}
                className="w-full px-3 py-1.5 text-left text-xs text-[#E6EDF3] hover:bg-[#30363D] flex items-center gap-2"
              >
                <Edit3 className="w-3 h-3" />
                重命名文件
              </button>
            )}
            {onDownloadFile && (
              <button
                onClick={handleDownloadFile}
                className="w-full px-3 py-1.5 text-left text-xs text-[#E6EDF3] hover:bg-[#30363D] flex items-center gap-2"
              >
                <Download className="w-3 h-3" />
                下载文件
              </button>
            )}
            <div className="h-px bg-[#30363D] my-1" />
            <button
              onClick={() => {
                onDeleteFile(contextMenu.file)
                setContextMenu(null)
              }}
              className="w-full px-3 py-1.5 text-left text-xs text-[#FF7B72] hover:bg-[#30363D] flex items-center gap-2"
            >
              <Trash2 className="w-3 h-3" />
              删除文件
            </button>
          </div>
        </>
      )}

      {/* Rename File Dialog */}
      {showRenameDialog && (
        <>
          <div className="fixed inset-0 z-50 bg-[#0D1117]/80 backdrop-blur-sm" />
          <div className="fixed z-50 top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-[#161B22] border border-[#30363D] rounded-lg p-4 w-80 shadow-xl">
            <h3 className="text-sm font-medium text-[#E6EDF3] mb-3">重命名文件</h3>
            <input
              type="text"
              value={renameFileName}
              onChange={(e) => setRenameFileName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleRenameFile()}
              placeholder="新文件名"
              className="w-full px-3 py-2 bg-[#0D1117] border border-[#30363D] rounded-md text-sm text-[#E6EDF3] placeholder-[#484f58] focus:outline-none focus:border-[#3B82F6] mb-3"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setShowRenameDialog(false)
                  setRenameFileName("")
                }}
                className="px-3 py-1.5 text-xs text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#21262D] rounded transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleRenameFile}
                className="px-3 py-1.5 text-xs text-[#E6EDF3] bg-[#238636] hover:bg-[#2ea043] rounded transition-colors"
              >
                确定
              </button>
            </div>
          </div>
        </>
      )}

      {/* New File Dialog */}
      {showNewFileDialog && (
        <>
          <div className="fixed inset-0 z-50 bg-[#0D1117]/80 backdrop-blur-sm" />
          <div className="fixed z-50 top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-[#161B22] border border-[#30363D] rounded-lg p-4 w-80 shadow-xl">
            <h3 className="text-sm font-medium text-[#E6EDF3] mb-3">新建文件</h3>
            <input
              type="text"
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCreateFile()}
              placeholder="文件名 (例如: chapter1.tex)"
              className="w-full px-3 py-2 bg-[#0D1117] border border-[#30363D] rounded-md text-sm text-[#E6EDF3] placeholder-[#484f58] focus:outline-none focus:border-[#3B82F6] mb-3"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setShowNewFileDialog(false)
                  setNewFileName("")
                }}
                className="px-3 py-1.5 text-xs text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#21262D] rounded transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleCreateFile}
                className="px-3 py-1.5 text-xs text-[#E6EDF3] bg-[#238636] hover:bg-[#2ea043] rounded transition-colors"
              >
                创建
              </button>
            </div>
          </div>
        </>
      )}

      {/* New Directory Dialog */}
      {showNewDirDialog && (
        <>
          <div className="fixed inset-0 z-50 bg-[#0D1117]/80 backdrop-blur-sm" />
          <div className="fixed z-50 top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-[#161B22] border border-[#30363D] rounded-lg p-4 w-80 shadow-xl">
            <h3 className="text-sm font-medium text-[#E6EDF3] mb-3">新建目录</h3>
            <input
              type="text"
              value={newDirName}
              onChange={(e) => setNewDirName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCreateDirectory()}
              placeholder="目录名"
              className="w-full px-3 py-2 bg-[#0D1117] border border-[#30363D] rounded-md text-sm text-[#E6EDF3] placeholder-[#484f58] focus:outline-none focus:border-[#3B82F6] mb-3"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setShowNewDirDialog(false)
                  setNewDirName("")
                }}
                className="px-3 py-1.5 text-xs text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#21262D] rounded transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleCreateDirectory}
                className="px-3 py-1.5 text-xs text-[#E6EDF3] bg-[#238636] hover:bg-[#2ea043] rounded transition-colors"
              >
                创建
              </button>
            </div>
          </div>
        </>
      )}

      {/* Rename Project Dialog */}
      {showRenameProjectDialog && (
        <>
          <div className="fixed inset-0 z-50 bg-[#0D1117]/80 backdrop-blur-sm" />
          <div className="fixed z-50 top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-[#161B22] border border-[#30363D] rounded-lg p-4 w-80 shadow-xl">
            <h3 className="text-sm font-medium text-[#E6EDF3] mb-3">重命名项目</h3>
            <input
              type="text"
              value={renameProjectName}
              onChange={(e) => setRenameProjectName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleRenameProject()}
              placeholder="项目名称"
              className="w-full px-3 py-2 bg-[#0D1117] border border-[#30363D] rounded-md text-sm text-[#E6EDF3] placeholder-[#484f58] focus:outline-none focus:border-[#3B82F6] mb-3"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setShowRenameProjectDialog(false)
                  setRenameProjectName(projectName || "")
                }}
                className="px-3 py-1.5 text-xs text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#21262D] rounded transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleRenameProject}
                className="px-3 py-1.5 text-xs text-[#E6EDF3] bg-[#238636] hover:bg-[#2ea043] rounded transition-colors"
              >
                确定
              </button>
            </div>
          </div>
        </>
      )}
    </>
  )
}
