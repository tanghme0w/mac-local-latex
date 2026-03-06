import { useEffect, useRef } from "react"
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter } from "@codemirror/view"
import { EditorState } from "@codemirror/state"
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands"
import { bracketMatching, indentOnInput, StreamLanguage } from "@codemirror/language"
import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete"
import { searchKeymap, highlightSelectionMatches } from "@codemirror/search"
import { stex } from "@codemirror/legacy-modes/mode/stex"
import { oneDark } from "@codemirror/theme-one-dark"

interface EditorProps {
  value: string
  onChange: (value: string) => void
  filename?: string | null
  projectId?: string | null
}

const IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".gif", ".svg", ".eps"]
const BINARY_EXTENSIONS = [".png", ".jpg", ".jpeg", ".gif", ".eps", ".pdf"]

function isImageFile(filename: string): boolean {
  const ext = filename.substring(filename.lastIndexOf(".")).toLowerCase()
  return IMAGE_EXTENSIONS.includes(ext)
}

function isPdfFile(filename: string): boolean {
  return filename.toLowerCase().endsWith(".pdf")
}

function isBinaryFile(filename: string): boolean {
  const ext = filename.substring(filename.lastIndexOf(".")).toLowerCase()
  return BINARY_EXTENSIONS.includes(ext)
}

function getFileUrl(projectId: string, filename: string): string {
  return `/api/projects/${projectId}/files/${encodeURIComponent(filename)}`
}

export default function Editor({ value, onChange, filename, projectId }: EditorProps) {
  const editorRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const isExternalUpdate = useRef(false)

  // Keep onChange ref always up-to-date so the EditorView closure never goes stale
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  // Check if the selected file is a previewable type
  const showImagePreview = filename && projectId && isImageFile(filename)
  const showPdfPreview = filename && projectId && isPdfFile(filename)
  const showBinaryNotice = filename && isBinaryFile(filename) && !showImagePreview && !showPdfPreview
  const showEditor = !showImagePreview && !showPdfPreview && !showBinaryNotice

  useEffect(() => {
    if (!showEditor || !editorRef.current) return

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged && !isExternalUpdate.current) {
        onChangeRef.current(update.state.doc.toString())
      }
    })

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        history(),
        bracketMatching(),
        closeBrackets(),
        indentOnInput(),
        highlightSelectionMatches(),
        StreamLanguage.define(stex),
        oneDark,
        keymap.of([
          ...defaultKeymap,
          ...historyKeymap,
          ...closeBracketsKeymap,
          ...searchKeymap,
          indentWithTab,
        ]),
        updateListener,
        EditorView.theme({
          "&": {
            backgroundColor: "#0D1117",
            height: "100%",
          },
          ".cm-content": {
            caretColor: "#3B82F6",
            padding: "8px 0",
          },
          ".cm-gutters": {
            backgroundColor: "#161B22",
            color: "#484f58",
            border: "none",
            borderRight: "1px solid #21262D",
          },
        }),
        EditorView.lineWrapping,
      ],
    })

    const view = new EditorView({
      state,
      parent: editorRef.current,
    })

    viewRef.current = view

    return () => {
      view.destroy()
      viewRef.current = null
    }
  }, [showEditor]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const view = viewRef.current
    if (!view) return

    const currentContent = view.state.doc.toString()
    if (currentContent !== value) {
      isExternalUpdate.current = true
      view.dispatch({
        changes: {
          from: 0,
          to: currentContent.length,
          insert: value,
        },
      })
      isExternalUpdate.current = false
    }
  }, [value])

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center h-9 px-4 bg-[#161B22] border-b border-[#21262D]">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-[#3B82F6]/60" />
          <span className="text-xs text-[#8B949E] font-mono">
            {filename || "未选择文件"}
          </span>
        </div>
      </div>

      {showImagePreview && projectId && filename ? (
        <div className="flex-1 overflow-auto flex items-center justify-center bg-[#0D1117] p-4">
          <div className="flex flex-col items-center gap-4 max-w-full max-h-full">
            <img
              src={getFileUrl(projectId, filename)}
              alt={filename}
              className="max-w-full max-h-[calc(100vh-200px)] object-contain rounded border border-[#21262D]"
            />
            <span className="text-xs text-[#8B949E]">{filename}</span>
          </div>
        </div>
      ) : showPdfPreview && projectId && filename ? (
        <div className="flex-1 overflow-hidden bg-[#0D1117]">
          <iframe
            src={getFileUrl(projectId, filename)}
            className="w-full h-full border-0"
            title={filename}
          />
        </div>
      ) : showBinaryNotice ? (
        <div className="flex-1 flex items-center justify-center bg-[#0D1117]">
          <div className="text-center">
            <p className="text-sm text-[#8B949E]">无法预览此二进制文件</p>
            <p className="text-xs text-[#484f58] mt-1">{filename}</p>
          </div>
        </div>
      ) : (
        <div ref={editorRef} className="flex-1 overflow-hidden" />
      )}
    </div>
  )
}
