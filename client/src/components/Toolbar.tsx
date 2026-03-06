import { Play, Download, Check, X, Loader2, FileText, FolderOpen, ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useState, useRef, useEffect } from "react"
import type { TexEngine } from "@/services/api"

export type CompileStatus = "idle" | "compiling" | "success" | "error"

interface ToolbarProps {
  status: CompileStatus
  duration: number | null
  onCompile: () => void
  onDownload: () => void
  autoCompile: boolean
  onAutoCompileChange: (enabled: boolean) => void
  canDownload: boolean
  projectName?: string | null
  fileCount?: number
  onNewProject?: () => void
  engine: TexEngine
  onEngineChange: (engine: TexEngine) => void
}

export default function Toolbar({
  status,
  duration,
  onCompile,
  onDownload,
  autoCompile,
  onAutoCompileChange,
  canDownload,
  projectName,
  fileCount,
  onNewProject,
  engine,
  onEngineChange,
}: ToolbarProps) {
  const [engineMenuOpen, setEngineMenuOpen] = useState(false)
  const engineMenuRef = useRef<HTMLDivElement>(null)

  // Close engine menu on outside click
  useEffect(() => {
    if (!engineMenuOpen) return
    const handler = (e: MouseEvent) => {
      if (engineMenuRef.current && !engineMenuRef.current.contains(e.target as Node)) {
        setEngineMenuOpen(false)
      }
    }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [engineMenuOpen])

  const engineLabels: Record<TexEngine, string> = {
    xelatex: "XeLaTeX",
    pdflatex: "pdfLaTeX",
    lualatex: "LuaLaTeX",
  }
  const getStatusIcon = () => {
    switch (status) {
      case "compiling":
        return <Loader2 className="w-4 h-4 animate-spin" />
      case "success":
        return <Check className="w-4 h-4" />
      case "error":
        return <X className="w-4 h-4" />
      default:
        return <Play className="w-4 h-4" />
    }
  }

  const getStatusColor = () => {
    switch (status) {
      case "compiling":
        return "bg-orange-500/20 text-orange-400 border-orange-500/30 hover:bg-orange-500/30"
      case "success":
        return "bg-green-500/20 text-green-400 border-green-500/30 hover:bg-green-500/30"
      case "error":
        return "bg-red-500/20 text-red-400 border-red-500/30 hover:bg-red-500/30"
      default:
        return "bg-blue-500/20 text-blue-400 border-blue-500/30 hover:bg-blue-500/30"
    }
  }

  const getStatusText = () => {
    switch (status) {
      case "compiling":
        return "编译中..."
      case "success":
        return duration ? `成功 (${(duration / 1000).toFixed(1)}s)` : "编译成功"
      case "error":
        return "编译失败"
      default:
        return "编译"
    }
  }

  return (
    <div className="flex items-center h-12 px-4 bg-[#1A1B2E] border-b border-[#21262D] shrink-0">
      {/* Logo */}
      <div className="flex items-center gap-3 mr-6">
        <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 shadow-lg shadow-blue-500/20">
          <FileText className="w-4 h-4 text-white" />
        </div>
        <div className="flex flex-col">
          <span className="text-sm font-semibold text-[#E6EDF3] tracking-wide">
            LaTeX Studio
          </span>
          {projectName && (
            <span className="text-[10px] text-[#8B949E] -mt-0.5">
              {projectName} {fileCount !== undefined && `(${fileCount} 文件)`}
            </span>
          )}
        </div>
      </div>

      {/* Compile Button */}
      <TooltipProvider delayDuration={300}>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={onCompile}
              disabled={status === "compiling"}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-md border text-xs font-medium transition-all duration-200 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${getStatusColor()}`}
            >
              {getStatusIcon()}
              <span>{getStatusText()}</span>
            </button>
          </TooltipTrigger>
          <TooltipContent>
            <p>手动编译 (Ctrl+S)</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      {/* Engine Selector */}
      <div className="relative ml-2" ref={engineMenuRef}>
        <TooltipProvider delayDuration={300}>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => setEngineMenuOpen(!engineMenuOpen)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#30363D] text-xs font-medium text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#21262D] transition-colors"
              >
                <span>{engineLabels[engine]}</span>
                <ChevronDown className="w-3 h-3" />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              <p>选择编译引擎</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
        {engineMenuOpen && (
          <div className="absolute top-full left-0 mt-1 z-50 min-w-[140px] bg-[#21262D] border border-[#30363D] rounded-md shadow-lg py-1">
            {(["xelatex", "pdflatex", "lualatex"] as TexEngine[]).map((eng) => (
              <button
                key={eng}
                onClick={() => {
                  onEngineChange(eng)
                  setEngineMenuOpen(false)
                }}
                className={`w-full px-3 py-1.5 text-left text-xs flex items-center gap-2 hover:bg-[#30363D] transition-colors ${
                  engine === eng ? "text-[#58A6FF]" : "text-[#E6EDF3]"
                }`}
              >
                {engine === eng && <Check className="w-3 h-3" />}
                {engine !== eng && <span className="w-3" />}
                {engineLabels[eng]}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* New Project Button */}
      {onNewProject && (
        <TooltipProvider delayDuration={300}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                onClick={onNewProject}
                className="text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#21262D] mr-2"
              >
                <FolderOpen className="w-4 h-4 mr-1.5" />
                <span className="text-xs">新建项目</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>创建新的 LaTeX 项目</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}

      {/* Spacer */}
      <div className="flex-1" />

      {/* Auto-compile toggle */}
      <div className="flex items-center gap-2 mr-4">
        <span className="text-xs text-[#8B949E]">自动编译</span>
        <Switch
          checked={autoCompile}
          onCheckedChange={onAutoCompileChange}
          className="data-[state=checked]:bg-blue-600"
        />
      </div>

      {/* Download */}
      <TooltipProvider delayDuration={300}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              onClick={onDownload}
              disabled={!canDownload}
              className="text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#21262D] cursor-pointer disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4 mr-1.5" />
              <span className="text-xs">下载 PDF</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>下载编译生成的 PDF 文件</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>
  )
}
