# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

LaTeX Studio is a local LaTeX compilation and real-time web preview tool with Chinese font support via XeLaTeX. It consists of a React + TypeScript frontend (Vite) and an Express + TypeScript backend that spawns XeLaTeX processes.

## Architecture

**Frontend (`client/`):**
- React 18 with TypeScript and Vite
- CodeMirror 6 for LaTeX code editing with syntax highlighting
- react-pdf for PDF preview
- Radix UI components (Switch, ScrollArea, Tooltip, etc.)
- Tailwind CSS for styling with shadcn/ui components

**Backend (`server/`):**
- Express API serving on port 3001
- Spawns XeLaTeX child processes to compile LaTeX to PDF
- In-memory PDF cache (Map) storing last 5 generated PDFs
- Temp directory cleanup with periodic stale file removal
- CORS enabled for development

**Key Flow:**
1. User edits LaTeX in CodeMirror editor
2. `useCompiler` hook manages compilation state with debounced auto-compile
3. POST `/api/compile` sends texContent to backend
4. Backend spawns `xelatex` process with `-interaction=nonstopmode` flags
5. Generated PDF cached in memory with UUID, returned as `pdfId`
6. Frontend fetches PDF via GET `/api/pdf/:id`

## Development Commands

```bash
# Install all dependencies (root + client + server)
npm run install:all

# Start both frontend and backend in parallel
npm run dev
# Frontend: http://localhost:5173
# Backend:  http://localhost:3001

# Start individually
npm run dev:client   # Vite dev server on :5173
npm run dev:server   # Express with tsx watch on :3001

# Build for production
npm run build        # Builds client to dist/
npm start            # Starts Express serving static files from dist/
```

## Environment

- **Node.js**: >= 18
- **XeLaTeX**: Required for compilation (TeX Live / MacTeX)
- Custom XeLaTeX path: Set `XELATEX_PATH` environment variable

Backend auto-detects XeLaTeX at startup via `server/src/utils/texDetect.ts`, checking:
- `XELATEX_PATH` env var
- Common macOS paths: `/Library/TeX/texbin/xelatex`, `/opt/homebrew/bin/xelatex`

## Key Files

- `client/src/App.tsx` - Main app layout with draggable splitter, auto-compile logic
- `client/src/hooks/useCompiler.ts` - Compilation state management with AbortController cancellation
- `client/src/lib/utils.ts` - Default LaTeX template (ctexart for Chinese support)
- `server/src/services/compiler.ts` - XeLaTeX process spawning, PDF caching, timeout handling (30s)
- `server/src/routes/compile.ts` - API endpoints for compile, PDF retrieval, cancellation
