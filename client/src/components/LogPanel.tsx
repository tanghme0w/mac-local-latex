import { useEffect, useRef, useState } from "react"
import { ChevronDown, ChevronRight, Terminal, Check, X, AlertTriangle } from "lucide-react"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { CompileStatus } from "./Toolbar"

interface LogPanelProps {
  log: string
  errors: string[]
  status: CompileStatus
  duration: number | null
  height?: number
}

export default function LogPanel({ log, errors, status, duration, height = 160 }: LogPanelProps) {
  const [collapsed, setCollapsed] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [log])

  // Auto-expand on error
  useEffect(() => {
    if (status === "error") {
      setCollapsed(false)
    }
  }, [status])

  const getStatusIndicator = () => {
    switch (status) {
      case "compiling":
        return (
          <div className="flex items-center gap-1.5 text-orange-400">
            <div className="w-2 h-2 rounded-full bg-orange-400 animate-pulse" />
            <span className="text-xs">编译中...</span>
          </div>
        )
      case "success":
        return (
          <div className="flex items-center gap-1.5 text-green-400">
            <Check className="w-3.5 h-3.5" />
            <span className="text-xs">
              编译成功{duration ? ` (${(duration / 1000).toFixed(1)}s)` : ""}
            </span>
          </div>
        )
      case "error":
        return (
          <div className="flex items-center gap-1.5 text-red-400">
            <X className="w-3.5 h-3.5" />
            <span className="text-xs">
              编译失败{errors.length > 0 ? ` (${errors.length} 个错误)` : ""}
            </span>
          </div>
        )
      default:
        return (
          <span className="text-xs text-[#484f58]">等待编译</span>
        )
    }
  }

  const renderLogLine = (line: string, index: number) => {
    const isError = line.startsWith("!") || /error/i.test(line)
    const isWarning = /warning/i.test(line) || /^LaTeX Warning/i.test(line)
    
    let className = "text-[#8B949E]"
    let icon = null

    if (isError) {
      className = "text-red-400 font-medium"
      icon = <X className="w-3 h-3 shrink-0 mt-0.5" />
    } else if (isWarning) {
      className = "text-yellow-400"
      icon = <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
    }

    return (
      <div key={index} className={`flex items-start gap-1.5 px-3 py-0.5 font-mono text-xs leading-5 ${className} hover:bg-[#161B22]`}>
        {icon}
        <span className="whitespace-pre-wrap break-all">{line}</span>
      </div>
    )
  }

  return (
    <div className="flex flex-col bg-[#0D1117] shrink-0" style={{ height: collapsed ? undefined : `${height}px` }}>
      {/* Header */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="flex items-center justify-between h-8 px-3 bg-[#161B22] hover:bg-[#1C2333] transition-colors cursor-pointer shrink-0"
      >
        <div className="flex items-center gap-2">
          {collapsed ? (
            <ChevronRight className="w-3.5 h-3.5 text-[#484f58]" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-[#484f58]" />
          )}
          <Terminal className="w-3.5 h-3.5 text-[#484f58]" />
          <span className="text-xs text-[#8B949E] font-medium">编译日志</span>
        </div>
        {getStatusIndicator()}
      </button>

      {/* Content */}
      {!collapsed && (
        <ScrollArea className="flex-1">
          <div ref={scrollRef} className="py-1">
            {log ? (
              log.split("\n").map((line, i) => renderLogLine(line, i))
            ) : (
              <div className="flex items-center justify-center h-20 text-xs text-[#484f58]">
                编译日志将在此显示
              </div>
            )}
          </div>
        </ScrollArea>
      )}
    </div>
  )
}
