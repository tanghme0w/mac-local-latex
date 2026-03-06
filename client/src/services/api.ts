export type TexEngine = "xelatex" | "pdflatex" | "lualatex"

export interface CompileResponse {
  success: boolean
  pdfId?: string
  log: string
  errors: string[]
  duration: number
}

export async function compileTeX(
  texContent: string,
  signal?: AbortSignal,
  engine?: TexEngine
): Promise<CompileResponse> {
  const response = await fetch("/api/compile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ texContent, engine }),
    signal,
  })

  if (!response.ok) {
    const text = await response.text()
    console.error("Compile request failed:", response.status, text)
    return {
      success: false,
      log: `HTTP ${response.status}: ${text}`,
      errors: [`服务器错误: HTTP ${response.status}`],
      duration: 0,
    }
  }

  return response.json()
}

export async function compileProject(
  projectId: string,
  mainFile: string,
  signal?: AbortSignal,
  engine?: TexEngine
): Promise<CompileResponse> {
  const response = await fetch("/api/compile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectId, mainFile, engine }),
    signal,
  })

  if (!response.ok) {
    const text = await response.text()
    console.error("Compile project request failed:", response.status, text)
    return {
      success: false,
      log: `HTTP ${response.status}: ${text}`,
      errors: [`服务器错误: HTTP ${response.status}`],
      duration: 0,
    }
  }

  return response.json()
}

export function getPdfUrl(pdfId: string): string {
  return `/api/pdf/${pdfId}`
}

export async function cancelCompile(): Promise<void> {
  await fetch("/api/cancel", { method: "POST" })
}
