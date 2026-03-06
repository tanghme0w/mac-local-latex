import { useState, useRef, useCallback, useEffect } from "react"
import { compileTeX, compileProject, getPdfUrl, type CompileResponse, type TexEngine } from "../services/api"
import type { CompileStatus } from "../components/Toolbar"

export interface CompileState {
  status: CompileStatus
  pdfUrl: string | null
  log: string
  errors: string[]
  duration: number | null
}

export interface UseCompilerReturn {
  state: CompileState
  compile: (texContent: string, projectId?: string, mainFile?: string) => Promise<void>
  autoCompileEnabled: boolean
  setAutoCompileEnabled: (enabled: boolean) => void
  engine: TexEngine
  setEngine: (engine: TexEngine) => void
  // New: for tracking typing state
  notifyTyping: () => void
}

const AUTO_COMPILE_STORAGE_KEY = "latex-studio-auto-compile"
const ENGINE_STORAGE_KEY = "latex-studio-engine"
const STABILIZE_DELAY_MS = 2000 // Wait 2s after typing stops before showing results

export function useCompiler(): UseCompilerReturn {
  const [state, setState] = useState<CompileState>({
    status: "idle",
    pdfUrl: null,
    log: "",
    errors: [],
    duration: null,
  })

  const [autoCompileEnabled, setAutoCompileEnabledState] = useState(() => {
    const stored = localStorage.getItem(AUTO_COMPILE_STORAGE_KEY)
    return stored ? stored === "true" : true
  })

  const [engine, setEngineState] = useState<TexEngine>(() => {
    const stored = localStorage.getItem(ENGINE_STORAGE_KEY)
    return (stored === "pdflatex" || stored === "lualatex") ? stored : "xelatex"
  })

  const engineRef = useRef(engine)
  const abortControllerRef = useRef<AbortController | null>(null)
  const compilationIdRef = useRef(0)
  const lastSuccessfulPdfUrlRef = useRef<string | null>(null)

  // Track typing state to prevent status flickering
  const lastTypingTimeRef = useRef(0)
  const stabilizedStateRef = useState<CompileState>({
    status: "idle",
    pdfUrl: null,
    log: "",
    errors: [],
    duration: null,
  })
  const stabilizedState = stabilizedStateRef[0]
  const setStabilizedState = stabilizedStateRef[1]

  // Wrapper to persist to localStorage
  const setAutoCompileEnabled = useCallback((enabled: boolean) => {
    setAutoCompileEnabledState(enabled)
    localStorage.setItem(AUTO_COMPILE_STORAGE_KEY, String(enabled))
  }, [])

  const setEngine = useCallback((newEngine: TexEngine) => {
    setEngineState(newEngine)
    engineRef.current = newEngine
    localStorage.setItem(ENGINE_STORAGE_KEY, newEngine)
  }, [])

  // Notify compiler that user is typing
  const notifyTyping = useCallback(() => {
    lastTypingTimeRef.current = Date.now()
  }, [])

  const compile = useCallback(async (
    texContent: string,
    projectId?: string,
    mainFile?: string
  ) => {
    // Cancel any in-flight request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }

    const controller = new AbortController()
    abortControllerRef.current = controller
    const currentId = ++compilationIdRef.current

    // Don't update visual state if actively typing - update internal state only
    const isActivelyTyping = Date.now() - lastTypingTimeRef.current < STABILIZE_DELAY_MS

    if (!isActivelyTyping) {
      setState((prev) => ({
        ...prev,
        status: "compiling",
      }))
    }

    let result: CompileResponse | null = null
    if (projectId && mainFile) {
      result = await compileProject(projectId, mainFile, controller.signal, engineRef.current).catch((err) => {
        if (err.name === "AbortError") return null
        console.error("Compile project error:", err)
        return {
          success: false,
          log: `请求失败: ${err.message}`,
          errors: [`请求失败: ${err.message}`],
          duration: 0,
        }
      })
    } else {
      result = await compileTeX(texContent, controller.signal, engineRef.current).catch((err) => {
        if (err.name === "AbortError") return null
        console.error("Compile error:", err)
        return {
          success: false,
          log: `请求失败: ${err.message}`,
          errors: [`请求失败: ${err.message}`],
          duration: 0,
        }
      })
    }

    // Ignore stale results
    if (currentId !== compilationIdRef.current || !result) return

    // Store result in stabilized state
    const newState = result.success && result.pdfId
      ? {
          status: "success" as CompileStatus,
          pdfUrl: getPdfUrl(result.pdfId),
          log: result.log,
          errors: [],
          duration: result.duration,
        }
      : {
          status: "error" as CompileStatus,
          pdfUrl: lastSuccessfulPdfUrlRef.current,
          log: result.log,
          errors: result.errors,
          duration: result.duration,
        }

    // Track last successful PDF URL
    if (result.success && result.pdfId) {
      lastSuccessfulPdfUrlRef.current = getPdfUrl(result.pdfId)
    }

    setStabilizedState(newState)

    // Only update visual state if not actively typing
    if (!isActivelyTyping) {
      setState(newState)
    }
  }, [])

  // Stabilize status - update visual state after typing stops
  useEffect(() => {
    if (lastTypingTimeRef.current === 0) return

    const timer = setTimeout(() => {
      // If enough time has passed since last typing, show the stabilized state
      if (Date.now() - lastTypingTimeRef.current >= STABILIZE_DELAY_MS) {
        setState(stabilizedState)
      }
    }, STABILIZE_DELAY_MS)

    return () => clearTimeout(timer)
  }, [stabilizedState])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }
  }, [])

  return {
    state,
    compile,
    autoCompileEnabled,
    setAutoCompileEnabled,
    engine,
    setEngine,
    notifyTyping,
  }
}
