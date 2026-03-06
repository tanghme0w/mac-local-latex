import express from "express"
import cors from "cors"
import path from "path"
import { fileURLToPath } from "url"
import compileRouter from "./routes/compile.js"
import projectRouter from "./routes/project.js"
import { detectXelatex, detectPdflatex, detectLualatex, detectBibtex, detectBiber } from "./utils/texDetect.js"
import { setXelatexPath, setPdflatexPath, setLualatexPath, setBibtexPath, setBiberPath } from "./services/compiler.js"
import { startCleanupInterval, cleanupStaleTempDirs, cleanupStaleProjectDirs } from "./utils/cleanup.js"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
const PORT = process.env.PORT || 3001

// Middleware
app.use(cors())
app.use(express.json({ limit: "5mb" }))

// Detect TeX engines
const xelatexInfo = detectXelatex()
if (xelatexInfo.available) {
  console.log(`[Server] XeLaTeX detected: ${xelatexInfo.path}`)
  console.log(`[Server] Version: ${xelatexInfo.version}`)
  setXelatexPath(xelatexInfo.path)
} else {
  console.error("[Server] WARNING: XeLaTeX not found!")
  console.error("[Server] Please install TeX Live or set XELATEX_PATH environment variable")
}

const pdflatexInfo = detectPdflatex()
if (pdflatexInfo.available) {
  console.log(`[Server] pdfLaTeX detected: ${pdflatexInfo.path}`)
  setPdflatexPath(pdflatexInfo.path)
} else {
  console.warn("[Server] pdfLaTeX not found (optional)")
}

const lualatexInfo = detectLualatex()
if (lualatexInfo.available) {
  console.log(`[Server] LuaLaTeX detected: ${lualatexInfo.path}`)
  setLualatexPath(lualatexInfo.path)
} else {
  console.warn("[Server] LuaLaTeX not found (optional)")
}

// Detect bibliography tools
const bibtexInfo = detectBibtex()
if (bibtexInfo.available) {
  console.log(`[Server] BibTeX detected: ${bibtexInfo.path}`)
  setBibtexPath(bibtexInfo.path)
} else {
  console.warn("[Server] BibTeX not found — \\bibliography{} references will not work")
}

const biberInfo = detectBiber()
if (biberInfo.available) {
  console.log(`[Server] Biber detected: ${biberInfo.path}`)
  setBiberPath(biberInfo.path)
} else {
  console.warn("[Server] Biber not found — biblatex references will not work")
}

// API routes
app.use(compileRouter)
app.use(projectRouter)

// Health check
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    engines: {
      xelatex: xelatexInfo.available,
      pdflatex: pdflatexInfo.available,
      lualatex: lualatexInfo.available,
    },
    bibTools: {
      bibtex: bibtexInfo.available,
      biber: biberInfo.available,
    },
    xelatexVersion: xelatexInfo.version,
  })
})

// Serve static files in production
const clientDist = path.resolve(__dirname, "../../client/dist")
app.use(express.static(clientDist))
app.get("*", (_req, res) => {
  res.sendFile(path.join(clientDist, "index.html"))
})

// Start cleanup interval
startCleanupInterval()
cleanupStaleTempDirs()
cleanupStaleProjectDirs()

app.listen(PORT, () => {
  console.log(`[Server] LaTeX Studio server running on http://localhost:${PORT}`)
})
