import { useState, useCallback, useEffect, useRef } from "react"
import Editor from "./components/Editor"
import PdfViewer from "./components/PdfViewer"
import LogPanel from "./components/LogPanel"
import Toolbar from "./components/Toolbar"
import FileBrowser from "./components/FileBrowser"
import NewProjectDialog from "./components/NewProjectDialog"
import { useCompiler } from "./hooks/useCompiler"
import { useProject } from "./hooks/useProject"
import { DEFAULT_LATEX_TEMPLATE } from "./lib/utils"

export default function App() {
  const project = useProject()
  const { state, compile, autoCompileEnabled, setAutoCompileEnabled, engine, setEngine, notifyTyping } = useCompiler()

  // Draggable splitter state
  const [splitRatio, setSplitRatio] = useState(0.5)
  const [sidebarWidth, setSidebarWidth] = useState(224) // 14rem = 224px
  const [logPanelHeight, setLogPanelHeight] = useState(160)
  const isDragging = useRef<"editor" | "sidebar" | "log" | false>(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const appRef = useRef<HTMLDivElement>(null)

  // New project dialog state
  const [isNewProjectDialogOpen, setIsNewProjectDialogOpen] = useState(false)

  // Single unified debounce timer for save (+ optional compile)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Refs for stable access inside timers (avoids stale closures)
  const projectRef = useRef(project)
  projectRef.current = project
  const autoCompileRef = useRef(autoCompileEnabled)
  autoCompileRef.current = autoCompileEnabled
  const compileRef = useRef(compile)
  compileRef.current = compile

  // Track whether user has actually edited since last save
  const dirtyRef = useRef(false)

  // Get current editor content
  const currentContent = project.selectedFile
    ? project.getFileContent(project.selectedFile) || ""
    : DEFAULT_LATEX_TEMPLATE

  // Flush: save current file to server, then optionally compile
  const flushAndCompile = useCallback(async (shouldCompile: boolean) => {
    dirtyRef.current = false
    const p = projectRef.current
    if (p.project && p.selectedFile) {
      const content = p.getFileContent(p.selectedFile) || ""
      // Always save first
      try {
        await p.updateFile(p.selectedFile, content)
      } catch {
        // error handled inside updateFile
      }
      // Then compile (only after save completes)
      if (shouldCompile) {
        compileRef.current(content, p.project.id, p.project.mainFile || undefined)
      }
    } else if (shouldCompile) {
      const content = projectRef.current.selectedFile
        ? projectRef.current.getFileContent(projectRef.current.selectedFile) || ""
        : DEFAULT_LATEX_TEMPLATE
      compileRef.current(content)
    }
  }, [])

  const clearPendingDebounce = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current)
      debounceRef.current = null
    }
  }, [])

  const handleChange = useCallback((value: string) => {
    const p = projectRef.current
    if (p.selectedFile) {
      p.setFileContent(p.selectedFile, value)
      dirtyRef.current = true

      // Notify compiler that user is typing (prevents status flickering)
      notifyTyping()

      // Reset debounce timer: save after 1.5s idle
      clearPendingDebounce()
      debounceRef.current = setTimeout(() => {
        flushAndCompile(autoCompileRef.current)
      }, 1500)
    }
  }, [notifyTyping, clearPendingDebounce, flushAndCompile])

  const handleManualCompile = useCallback(async () => {
    clearPendingDebounce()
    await flushAndCompile(true)
  }, [clearPendingDebounce, flushAndCompile])

  const handleDownload = useCallback(() => {
    if (state.pdfUrl) {
      const a = document.createElement("a")
      a.href = state.pdfUrl
      a.download = project.project?.name || "document.pdf"
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    }
  }, [state.pdfUrl, project.project?.name])

  const handleNewProject = useCallback(() => {
    setIsNewProjectDialogOpen(true)
  }, [])

  // Keyboard shortcut: Ctrl+S / Cmd+S to compile
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault()
        handleManualCompile()
      }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [handleManualCompile])

  // Save dirty file before unloading page
  useEffect(() => {
    const handler = () => {
      if (dirtyRef.current) {
        // Use sendBeacon for reliable save on page unload
        const p = projectRef.current
        if (p.project && p.selectedFile) {
          const content = p.getFileContent(p.selectedFile) || ""
          const url = `/api/projects/${p.project.id}/files/${encodeURIComponent(p.selectedFile)}/save`
          navigator.sendBeacon(url, new Blob([JSON.stringify({ content })], { type: "application/json" }))
        }
      }
    }
    window.addEventListener("beforeunload", handler)
    return () => window.removeEventListener("beforeunload", handler)
  }, [])

  // Splitter drag handlers
  const handleMouseDown = useCallback(() => {
    isDragging.current = "editor"
    document.body.style.cursor = "col-resize"
    document.body.style.userSelect = "none"
  }, [])

  const handleSidebarMouseDown = useCallback(() => {
    isDragging.current = "sidebar"
    document.body.style.cursor = "col-resize"
    document.body.style.userSelect = "none"
  }, [])

  const handleLogMouseDown = useCallback(() => {
    isDragging.current = "log"
    document.body.style.cursor = "row-resize"
    document.body.style.userSelect = "none"
  }, [])

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging.current) return

      if (isDragging.current === "log") {
        if (!appRef.current) return
        const appRect = appRef.current.getBoundingClientRect()
        const newHeight = appRect.bottom - e.clientY
        setLogPanelHeight(Math.max(32, Math.min(500, newHeight)))
      } else if (isDragging.current === "sidebar") {
        if (!containerRef.current) return
        const rect = containerRef.current.getBoundingClientRect()
        const newWidth = e.clientX - rect.left
        setSidebarWidth(Math.max(140, Math.min(400, newWidth)))
      } else if (isDragging.current === "editor") {
        if (!containerRef.current) return
        const rect = containerRef.current.getBoundingClientRect()
        const remainingLeft = rect.left + sidebarWidth + 4
        const remainingWidth = rect.right - remainingLeft - 4
        const ratio = (e.clientX - remainingLeft) / remainingWidth
        setSplitRatio(Math.max(0.15, Math.min(0.85, ratio)))
      }
    }

    const handleMouseUp = () => {
      if (isDragging.current) {
        isDragging.current = false
        document.body.style.cursor = ""
        document.body.style.userSelect = ""
      }
    }

    window.addEventListener("mousemove", handleMouseMove)
    window.addEventListener("mouseup", handleMouseUp)
    return () => {
      window.removeEventListener("mousemove", handleMouseMove)
      window.removeEventListener("mouseup", handleMouseUp)
    }
  }, [sidebarWidth])

  return (
    <div ref={appRef} className="flex flex-col h-screen bg-[#0D1117]">
      {/* Toolbar */}
      <Toolbar
        status={state.status}
        duration={state.duration}
        onCompile={handleManualCompile}
        onDownload={handleDownload}
        autoCompile={autoCompileEnabled}
        onAutoCompileChange={setAutoCompileEnabled}
        canDownload={!!state.pdfUrl}
        projectName={project.project?.name || null}
        fileCount={project.project?.files.length}
        onNewProject={handleNewProject}
        engine={engine}
        onEngineChange={setEngine}
      />

      {/* Main content: FileBrowser | Splitter | Editor | Splitter | Preview */}
      <div ref={containerRef} className="flex flex-1 overflow-hidden">
        {/* File Browser Sidebar */}
        <div style={{ width: `${sidebarWidth}px` }} className="shrink-0 h-full overflow-hidden">
          <FileBrowser
            files={project.project?.files || []}
            mainFile={project.project?.mainFile || null}
            selectedFile={project.selectedFile}
            onFileSelect={project.selectFile}
            onDeleteFile={project.deleteFile}
            onSetMainFile={project.setMainFile}
            onUploadFiles={project.uploadFiles}
            onUploadZip={project.uploadZip}
            loading={project.loading}
            uploadDisabled={!project.project}
            onRenameFile={project.renameFile}
            onDownloadFile={project.downloadFile}
            onCreateFile={project.createFile}
            onCreateDirectory={project.createDirectory}
            onDownloadProject={project.downloadProject}
            onRenameProject={project.renameProject}
            projectName={project.project?.name || null}
          />
        </div>

        {/* Sidebar Splitter */}
        <div
          onMouseDown={handleSidebarMouseDown}
          className="w-1 bg-[#21262D] hover:bg-[#3B82F6] active:bg-[#3B82F6] cursor-col-resize transition-colors duration-150 shrink-0"
        />

        {/* Editor Panel */}
        <div style={{ flex: splitRatio }} className="h-full overflow-hidden min-w-0">
          <Editor
            value={currentContent}
            onChange={handleChange}
            filename={project.selectedFile}
            projectId={project.project?.id || null}
          />
        </div>

        {/* Editor/Preview Splitter */}
        <div
          onMouseDown={handleMouseDown}
          className="w-1 bg-[#21262D] hover:bg-[#3B82F6] active:bg-[#3B82F6] cursor-col-resize transition-colors duration-150 shrink-0"
        />

        {/* Preview Panel */}
        <div style={{ flex: 1 - splitRatio }} className="h-full overflow-hidden min-w-0">
          <PdfViewer
            pdfUrl={state.pdfUrl}
            isCompiling={state.status === "compiling"}
          />
        </div>
      </div>

      {/* Log Splitter */}
      <div
        onMouseDown={handleLogMouseDown}
        className="h-1 bg-[#21262D] hover:bg-[#3B82F6] active:bg-[#3B82F6] cursor-row-resize transition-colors duration-150 shrink-0"
      />

      {/* Log Panel */}
      <LogPanel
        log={state.log}
        errors={state.errors}
        status={state.status}
        duration={state.duration}
        height={logPanelHeight}
      />

      {/* New Project Dialog */}
      <NewProjectDialog
        isOpen={isNewProjectDialogOpen}
        onClose={() => setIsNewProjectDialogOpen(false)}
        onCreateFromTemplate={project.createProjectFromTemplate}
        onUploadZip={project.uploadZip}
        onUploadZipToProject={project.uploadZipToProject}
        onCreateEmpty={project.createNewProject}
        recentProjects={project.recentProjects}
        onSwitchProject={project.switchProject}
        onCreateProjectWithName={project.createNewProject}
      />
    </div>
  )
}
