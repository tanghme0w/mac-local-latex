import { Router, Request, Response } from "express"
import { compile, compileProject, getPdf, cancelCurrent, type TexEngine } from "../services/compiler.js"
import { projectStorage } from "../services/projectStorage.js"

const VALID_ENGINES: TexEngine[] = ["xelatex", "pdflatex", "lualatex"]

const router = Router()

router.post("/api/compile", async (req: Request, res: Response) => {
  const { texContent, projectId, mainFile, engine: rawEngine } = req.body

  // Validate engine
  const engine: TexEngine = VALID_ENGINES.includes(rawEngine) ? rawEngine : "xelatex"

  // Support both single-file and project compilation
  if (projectId && mainFile) {
    // Project compilation
    if (typeof projectId !== "string" || typeof mainFile !== "string") {
      res.status(400).json({
        success: false,
        log: "",
        errors: ["projectId 和 mainFile 必须是字符串"],
        duration: 0,
      })
      return
    }

    const project = projectStorage.getProject(projectId)
    if (!project) {
      res.status(404).json({
        success: false,
        log: "",
        errors: ["项目不存在"],
        duration: 0,
      })
      return
    }

    const projectDir = projectStorage.getProjectDir(projectId)
    const result = await compileProject(projectId, projectDir, mainFile, engine)
    res.json(result)
  } else if (texContent) {
    // Single-file compilation
    if (typeof texContent !== "string") {
      res.status(400).json({
        success: false,
        log: "",
        errors: ["texContent 必须是字符串"],
        duration: 0,
      })
      return
    }

    if (texContent.trim().length === 0) {
      res.status(400).json({
        success: false,
        log: "",
        errors: ["LaTeX 内容不能为空"],
        duration: 0,
      })
      return
    }

    const result = await compile(texContent, engine)
    res.json(result)
  } else {
    res.status(400).json({
      success: false,
      log: "",
      errors: ["请求体必须包含 texContent 或 (projectId + mainFile)"],
      duration: 0,
    })
  }
})

router.get("/api/pdf/:id", (req: Request, res: Response) => {
  const { id } = req.params
  const pdfBuffer = getPdf(id)

  if (!pdfBuffer) {
    res.status(404).json({ error: "PDF not found or expired" })
    return
  }

  res.set({
    "Content-Type": "application/pdf",
    "Content-Length": pdfBuffer.length.toString(),
    "Content-Disposition": "inline; filename=document.pdf",
    "Cache-Control": "no-cache",
  })
  res.send(pdfBuffer)
})

router.post("/api/cancel", (_req: Request, res: Response) => {
  cancelCurrent()
  res.json({ success: true })
})

export default router
