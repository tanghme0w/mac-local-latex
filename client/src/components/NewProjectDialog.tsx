import { useState, useRef, useEffect } from "react"
import { X, FileArchive, FileText, Upload, ChevronRight, ChevronDown } from "lucide-react"
import type { RecentProject } from "@/hooks/useProject"
import type { ProjectTemplate } from "@/services/projectApi"
import type { ProjectMetadata } from "@/services/projectApi"
import { getTemplates } from "@/services/projectApi"

interface NewProjectDialogProps {
  isOpen: boolean
  onClose: () => void
  onCreateFromTemplate: (templateId?: string) => Promise<void>
  onUploadZip: (file: File) => Promise<void>
  onUploadZipToProject: (projectId: string, file: File) => Promise<void>
  onCreateEmpty: (name?: string) => Promise<ProjectMetadata>
  recentProjects: RecentProject[]
  onSwitchProject: (projectId: string) => Promise<void>
  onCreateProjectWithName: (name: string, templateId?: string) => Promise<ProjectMetadata>
}

export default function NewProjectDialog({
  isOpen,
  onClose,
  onCreateFromTemplate,
  onUploadZip,
  onUploadZipToProject,
  onCreateEmpty,
  recentProjects,
  onSwitchProject,
  onCreateProjectWithName,
}: NewProjectDialogProps) {
  const [isUploading, setIsUploading] = useState(false)
  const [projectName, setProjectName] = useState("")
  const [showNameInput, setShowNameInput] = useState(false)
  const [showTemplateSelection, setShowTemplateSelection] = useState(false)
  const [templates, setTemplates] = useState<ProjectTemplate[]>([])
  const [selectedTemplate, setSelectedTemplate] = useState<string>("article")
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set(["基础", "演示"]))
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isOpen) {
      // Load templates
      getTemplates().then(setTemplates).catch(console.error)
    } else {
      setShowNameInput(false)
      setShowTemplateSelection(false)
      setProjectName("")
    }
  }, [isOpen])

  const toggleCategory = (category: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev)
      if (next.has(category)) {
        next.delete(category)
      } else {
        next.add(category)
      }
      return next
    })
  }

  const handleTemplateClick = async () => {
    try {
      setIsUploading(true)
      await onCreateFromTemplate("article")
      onClose()
    } catch (err) {
      console.error("Failed to create template project:", err)
    } finally {
      setIsUploading(false)
    }
  }

  const handleCreateWithTemplate = async () => {
    const name = projectName.trim() || "未命名项目"
    try {
      setIsUploading(true)
      await onCreateProjectWithName(name, selectedTemplate)
      onClose()
    } catch (err) {
      console.error("Failed to create project:", err)
    } finally {
      setIsUploading(false)
    }
  }

  const handleZipUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      setIsUploading(true)
      const newProject = await onCreateEmpty() // Create empty project first, get the returned project
      await onUploadZipToProject(newProject.id, file) // Use explicit project ID to avoid stale closure
      onClose()
    } catch (err) {
      console.error("Failed to upload ZIP:", err)
    } finally {
      setIsUploading(false)
      e.target.value = ""
    }
  }

  const handleEmptyProject = async () => {
    setShowNameInput(true)
  }

  const handleCreateWithName = async () => {
    const name = projectName.trim() || "未命名项目"
    try {
      setIsUploading(true)
      await onCreateProjectWithName(name)
      onClose()
    } catch (err) {
      console.error("Failed to create project:", err)
    } finally {
      setIsUploading(false)
    }
  }

  const handleSwitchProject = async (projectId: string) => {
    try {
      setIsUploading(true)
      await onSwitchProject(projectId)
      onClose()
    } catch (err) {
      console.error("Failed to switch project:", err)
    } finally {
      setIsUploading(false)
    }
  }

  if (!isOpen) return null

  // Group templates by category
  const templatesByCategory = templates.reduce((acc, template) => {
    if (!acc[template.category]) {
      acc[template.category] = []
    }
    acc[template.category].push(template)
    return acc
  }, {} as Record<string, ProjectTemplate[]>)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1117]/80 backdrop-blur-sm">
      <div className="bg-[#161B22] border border-[#30363D] rounded-lg shadow-2xl w-full max-w-lg mx-4 max-h-[80vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#21262D] flex-shrink-0">
          <h2 className="text-sm font-semibold text-[#E6EDF3]">新建项目</h2>
          <button
            onClick={onClose}
            disabled={isUploading}
            className="text-[#8B949E] hover:text-[#E6EDF3] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 overflow-y-auto flex-1">
          {showNameInput ? (
            // Name input view
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-[#8B949E] mb-2">项目名称</label>
                <input
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !isUploading) {
                      handleCreateWithName()
                    } else if (e.key === "Escape") {
                      setShowNameInput(false)
                      setProjectName("")
                    }
                  }}
                  placeholder="输入项目名称..."
                  className="w-full px-3 py-2 bg-[#0D1117] border border-[#30363D] rounded-md text-sm text-[#E6EDF3] placeholder:text-[#484f58] focus:outline-none focus:border-[#3B82F6]"
                  autoFocus
                />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleCreateWithName}
                  disabled={isUploading || !projectName.trim()}
                  className="flex-1 px-4 py-2 bg-[#238636] hover:bg-[#2ea043] text-white text-sm rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isUploading ? "创建中..." : "创建"}
                </button>
                <button
                  onClick={() => {
                    setShowNameInput(false)
                    setProjectName("")
                  }}
                  disabled={isUploading}
                  className="px-4 py-2 bg-[#21262D] hover:bg-[#30363D] text-[#E6EDF3] text-sm rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                >
                  取消
                </button>
              </div>
            </div>
          ) : showTemplateSelection ? (
            // Template selection view
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-[#8B949E] mb-2">项目名称</label>
                <input
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="输入项目名称（可选）"
                  className="w-full px-3 py-2 bg-[#0D1117] border border-[#30363D] rounded-md text-sm text-[#E6EDF3] placeholder:text-[#484f58] focus:outline-none focus:border-[#3B82F6]"
                />
              </div>

              <div>
                <label className="block text-xs text-[#8B949E] mb-2">选择模板</label>
                <div className="space-y-2">
                  {Object.entries(templatesByCategory).map(([category, categoryTemplates]) => (
                    <div key={category}>
                      <button
                        onClick={() => toggleCategory(category)}
                        className="flex items-center gap-2 w-full text-left text-xs font-medium text-[#E6EDF3] py-1 hover:text-[#58A6FF]"
                      >
                        {expandedCategories.has(category) ? (
                          <ChevronDown className="w-3 h-3" />
                        ) : (
                          <ChevronRight className="w-3 h-3" />
                        )}
                        {category}
                      </button>
                      {expandedCategories.has(category) && (
                        <div className="ml-4 mt-1 space-y-1">
                          {categoryTemplates.map((template) => (
                            <label
                              key={template.id}
                              className={`flex items-start gap-2 p-2 rounded cursor-pointer transition-colors ${
                                selectedTemplate === template.id
                                  ? "bg-[#1F6FEB]/20 border border-[#3B82F6]"
                                  : "hover:bg-[#21262D] border border-transparent"
                              }`}
                            >
                              <input
                                type="radio"
                                name="template"
                                value={template.id}
                                checked={selectedTemplate === template.id}
                                onChange={(e) => setSelectedTemplate(e.target.value)}
                                className="mt-0.5"
                              />
                              <div className="flex-1">
                                <p className="text-xs text-[#E6EDF3]">{template.name}</p>
                                <p className="text-[10px] text-[#8B949E]">{template.description}</p>
                              </div>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => setShowTemplateSelection(false)}
                  disabled={isUploading}
                  className="px-4 py-2 bg-[#21262D] hover:bg-[#30363D] text-[#E6EDF3] text-sm rounded-md transition-colors"
                >
                  返回
                </button>
                <button
                  onClick={handleCreateWithTemplate}
                  disabled={isUploading}
                  className="flex-1 px-4 py-2 bg-[#238636] hover:bg-[#2ea043] text-white text-sm rounded-md transition-colors disabled:opacity-50"
                >
                  {isUploading ? "创建中..." : "创建项目"}
                </button>
              </div>
            </div>
          ) : (
            // Options view
            <div className="space-y-3">
              {/* Template option */}
              <button
                onClick={() => setShowTemplateSelection(true)}
                disabled={isUploading}
                className="w-full flex items-center gap-3 p-3 bg-[#0D1117] border border-[#30363D] rounded-md hover:border-[#3B82F6] transition-colors disabled:cursor-not-allowed disabled:opacity-50 text-left"
              >
                <div className="flex items-center justify-center w-10 h-10 rounded-md bg-[#238636]/20 text-[#3FB950]">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-[#E6EDF3]">从模板创建</p>
                  <p className="text-xs text-[#8B949E] mt-0.5">选择模板快速开始</p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#8B949E]" />
              </button>

              {/* ZIP upload option */}
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".zip"
                  onChange={handleZipUpload}
                  className="hidden"
                  id="zip-upload-input"
                  disabled={isUploading}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="w-full flex items-center gap-3 p-3 bg-[#0D1117] border border-[#30363D] rounded-md hover:border-[#3B82F6] transition-colors disabled:cursor-not-allowed disabled:opacity-50 text-left"
                >
                  <div className="flex items-center justify-center w-10 h-10 rounded-md bg-[#3B82F6]/20 text-[#58A6FF]">
                    <FileArchive className="w-5 h-5" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-[#E6EDF3]">上传 ZIP 压缩包</p>
                    <p className="text-xs text-[#8B949E] mt-0.5">从 ZIP 文件导入项目</p>
                  </div>
                </button>
              </div>

              {/* Empty project option */}
              <button
                onClick={handleEmptyProject}
                disabled={isUploading}
                className="w-full flex items-center gap-3 p-3 bg-[#0D1117] border border-[#30363D] rounded-md hover:border-[#3B82F6] transition-colors disabled:cursor-not-allowed disabled:opacity-50 text-left"
              >
                <div className="flex items-center justify-center w-10 h-10 rounded-md bg-[#A371F7]/20 text-[#A371F7]">
                  <Upload className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-[#E6EDF3]">创建空项目</p>
                  <p className="text-xs text-[#8B949E] mt-0.5">从空白文档开始</p>
                </div>
              </button>

              {/* Recent projects */}
              {recentProjects.length > 0 && (
                <div className="mt-4 pt-4 border-t border-[#21262D]">
                  <p className="text-xs text-[#8B949E] mb-2">最近项目</p>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {recentProjects.slice(0, 5).map((proj) => (
                      <button
                        key={proj.id}
                        onClick={() => handleSwitchProject(proj.id)}
                        disabled={isUploading}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-md hover:bg-[#21262D] transition-colors disabled:cursor-not-allowed disabled:opacity-50 text-left"
                      >
                        <FileText className="w-4 h-4 text-[#8B949E]" />
                        <span className="text-xs text-[#E6EDF3] truncate flex-1">{proj.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
