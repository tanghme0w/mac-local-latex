import { useCallback, useState } from "react"
import { useDropzone } from "react-dropzone"
import { Upload, FileArchive, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import JSZip from "jszip"

interface UploadButtonProps {
  onUploadFiles: (files: File[]) => Promise<void>
  onUploadZip: (zipFile: File) => Promise<void>
  disabled?: boolean
}

export default function UploadButton({
  onUploadFiles,
  onUploadZip,
  disabled = false,
}: UploadButtonProps) {
  const [isDragging, setIsDragging] = useState(false)
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const [isUploading, setIsUploading] = useState(false)

  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      if (acceptedFiles.length === 0 || isUploading) return

      setIsUploading(true)
      setPendingFiles([])

      try {
        // Check if any file is a ZIP
        const zipFiles = acceptedFiles.filter((f) => f.name.endsWith(".zip"))
        const otherFiles = acceptedFiles.filter((f) => !f.name.endsWith(".zip"))

        // Handle ZIP files first
        for (const zipFile of zipFiles) {
          await onUploadZip(zipFile)
        }

        // Handle other files
        if (otherFiles.length > 0) {
          await onUploadFiles(otherFiles)
        }
      } catch (err) {
        console.error("Upload error:", err)
      } finally {
        setIsUploading(false)
      }
    },
    [isUploading, onUploadFiles, onUploadZip]
  )

  const { getRootProps, getInputProps, open } = useDropzone({
    onDrop,
    noClick: true,
    noKeyboard: true,
    disabled: disabled || isUploading,
    onDragEnter: () => setIsDragging(true),
    onDragLeave: () => setIsDragging(false),
    onDropAccepted: () => setIsDragging(false),
    onDropRejected: () => setIsDragging(false),
  })

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (files.length > 0) {
      onDrop(files)
    }
    e.target.value = ""
  }

  return (
    <>
      <div {...getRootProps()}>
        <input {...getInputProps()} />
        <Button
          variant="ghost"
          size="sm"
          disabled={disabled || isUploading}
          onClick={open}
          className="text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#21262D] cursor-pointer disabled:cursor-not-allowed relative"
        >
          <Upload className="w-4 h-4 mr-1.5" />
          <span className="text-xs">{isUploading ? "上传中..." : "上传文件"}</span>
        </Button>
      </div>

      {/* Drag Overlay */}
      {isDragging && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1117]/80 backdrop-blur-sm">
          <div className="bg-[#161B22] border-2 border-dashed border-[#3B82F6] rounded-lg p-12 text-center">
            <FileArchive className="w-16 h-16 mx-auto text-[#3B82F6] mb-4" />
            <p className="text-lg font-medium text-[#E6EDF3] mb-2">拖放文件到这里</p>
            <p className="text-sm text-[#8B949E]">
              支持单个文件或 ZIP 压缩包
            </p>
          </div>
        </div>
      )}
    </>
  )
}
