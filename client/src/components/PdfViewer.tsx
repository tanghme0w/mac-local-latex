import { useState, useCallback, useRef, useEffect } from "react"
import { Document, Page, pdfjs } from "react-pdf"
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Maximize2, FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.mjs`

interface PdfViewerProps {
  pdfUrl: string | null
  isCompiling: boolean
}

export default function PdfViewer({ pdfUrl, isCompiling }: PdfViewerProps) {
  const [numPages, setNumPages] = useState<number>(0)
  const [pageNumber, setPageNumber] = useState<number>(1)
  const [scale, setScale] = useState<number>(1.2)
  const [containerWidth, setContainerWidth] = useState<number>(0)

  const onDocumentLoadSuccess = useCallback(({ numPages: total }: { numPages: number }) => {
    setNumPages(total)
    setPageNumber(1)
  }, [])

  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = containerRef.current
    if (!node) return

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width)
      }
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const goToPrev = () => setPageNumber((p) => Math.max(1, p - 1))
  const goToNext = () => setPageNumber((p) => Math.min(numPages, p + 1))
  const zoomIn = () => setScale((s) => Math.min(3, s + 0.2))
  const zoomOut = () => setScale((s) => Math.max(0.4, s - 0.2))
  const fitWidth = () => {
    if (containerWidth > 0) {
      setScale(containerWidth / 650)
    }
  }

  if (!pdfUrl) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-[#0D1117]">
        <div className="flex flex-col items-center gap-4 opacity-40">
          <div className="relative">
            <FileText className="w-16 h-16 text-[#8B949E]" />
            {isCompiling && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-20 h-20 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
              </div>
            )}
          </div>
          <div className="text-center">
            <p className="text-sm text-[#8B949E] mb-1">
              {isCompiling ? "正在编译中..." : "暂无预览"}
            </p>
            <p className="text-xs text-[#484f58]">
              {isCompiling ? "请稍候，XeLaTeX 正在处理文档" : "编写 LaTeX 代码后点击编译预览"}
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full bg-[#0D1117]">
      {/* Toolbar */}
      <div className="flex items-center justify-between h-9 px-3 bg-[#161B22] border-b border-[#21262D] shrink-0">
        <div className="flex items-center gap-1">
          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-6 w-6 text-[#8B949E] hover:text-white hover:bg-[#21262D] cursor-pointer" onClick={zoomOut}>
                  <ZoomOut className="w-3.5 h-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent><p>缩小</p></TooltipContent>
            </Tooltip>
          </TooltipProvider>

          <span className="text-xs text-[#8B949E] w-12 text-center font-mono">
            {Math.round(scale * 100)}%
          </span>

          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-6 w-6 text-[#8B949E] hover:text-white hover:bg-[#21262D] cursor-pointer" onClick={zoomIn}>
                  <ZoomIn className="w-3.5 h-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent><p>放大</p></TooltipContent>
            </Tooltip>
          </TooltipProvider>

          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-6 w-6 text-[#8B949E] hover:text-white hover:bg-[#21262D] cursor-pointer" onClick={fitWidth}>
                  <Maximize2 className="w-3.5 h-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent><p>适应宽度</p></TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>

        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="h-6 w-6 text-[#8B949E] hover:text-white hover:bg-[#21262D] cursor-pointer disabled:opacity-30" onClick={goToPrev} disabled={pageNumber <= 1}>
            <ChevronLeft className="w-3.5 h-3.5" />
          </Button>
          <span className="text-xs text-[#8B949E] font-mono">
            {pageNumber} / {numPages}
          </span>
          <Button variant="ghost" size="icon" className="h-6 w-6 text-[#8B949E] hover:text-white hover:bg-[#21262D] cursor-pointer disabled:opacity-30" onClick={goToNext} disabled={pageNumber >= numPages}>
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* PDF Content */}
      <div ref={containerRef} className="flex-1 overflow-auto flex justify-center p-4 bg-[#161B22]/50">
        <Document
          file={pdfUrl}
          onLoadSuccess={onDocumentLoadSuccess}
          loading={
            <div className="flex items-center justify-center h-64">
              <div className="w-8 h-8 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
            </div>
          }
          error={
            <div className="flex items-center justify-center h-64 text-red-400 text-sm">
              PDF 加载失败
            </div>
          }
        >
          <div className="shadow-2xl shadow-black/50 rounded-sm overflow-hidden">
            <Page
              pageNumber={pageNumber}
              scale={scale}
              renderAnnotationLayer={false}
              renderTextLayer={false}
            />
          </div>
        </Document>
      </div>
    </div>
  )
}
