import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: ReturnType<typeof setTimeout> | null = null
  return (...args: Parameters<T>) => {
    if (timeout) clearTimeout(timeout)
    timeout = setTimeout(() => func(...args), wait)
  }
}

export const DEFAULT_LATEX_TEMPLATE = `\\documentclass[UTF8]{ctexart}

\\usepackage{geometry}
\\geometry{a4paper, margin=2.5cm}

\\usepackage{amsmath}
\\usepackage{amssymb}
\\usepackage{graphicx}
\\usepackage{hyperref}
\\usepackage{xcolor}

\\title{\\textbf{LaTeX Studio 示例文档}}
\\author{LaTeX Studio 用户}
\\date{\\today}

\\begin{document}

\\maketitle

\\begin{abstract}
这是一个使用 \\textbf{LaTeX Studio} 创建的示例文档，展示了中文排版、数学公式、列表等常用功能。本项目使用 XeLaTeX 编译引擎，通过 ctex 宏包提供完美的中文支持。
\\end{abstract}

\\tableofcontents

\\section{中文排版示例}

LaTeX Studio 是一个本地运行的 LaTeX 编辑与实时预览工具。它使用 XeLaTeX 编译引擎，能够完美处理中文字体排版。

\\subsection{字体展示}

这是一段普通的中文文本，使用系统默认的中文字体。你可以自由地混排中文和English文本，LaTeX 会自动处理中英文之间的间距。

\\textbf{加粗文本}、\\textit{斜体文本}、\\underline{下划线文本}都可以正常使用。

\\section{数学公式}

\\subsection{行内公式}

著名的欧拉公式 $e^{i\\pi} + 1 = 0$ 被誉为数学中最优美的等式。质能方程 $E = mc^2$ 揭示了质量与能量的关系。

\\subsection{行间公式}

高斯积分公式：
\\[
\\int_{-\\infty}^{+\\infty} e^{-x^2} dx = \\sqrt{\\pi}
\\]

麦克斯韦方程组：
\\begin{align}
\\nabla \\cdot \\mathbf{E} &= \\frac{\\rho}{\\varepsilon_0} \\\\
\\nabla \\cdot \\mathbf{B} &= 0 \\\\
\\nabla \\times \\mathbf{E} &= -\\frac{\\partial \\mathbf{B}}{\\partial t} \\\\
\\nabla \\times \\mathbf{B} &= \\mu_0 \\mathbf{J} + \\mu_0 \\varepsilon_0 \\frac{\\partial \\mathbf{E}}{\\partial t}
\\end{align}

\\section{列表与表格}

\\subsection{项目列表}

\\begin{itemize}
  \\item 支持 XeLaTeX 编译引擎
  \\item 完美的中文字体支持
  \\item 实时预览 PDF 输出
  \\item 语法高亮代码编辑器
\\end{itemize}

\\subsection{表格示例}

\\begin{table}[h]
\\centering
\\begin{tabular}{|l|c|r|}
\\hline
\\textbf{功能} & \\textbf{状态} & \\textbf{说明} \\\\
\\hline
代码编辑 & \\checkmark & CodeMirror 6 \\\\
PDF 预览 & \\checkmark & react-pdf \\\\
中文支持 & \\checkmark & XeLaTeX + ctex \\\\
实时编译 & \\checkmark & 自动 / 手动 \\\\
\\hline
\\end{tabular}
\\caption{LaTeX Studio 功能列表}
\\end{table}

\\section{总结}

感谢使用 LaTeX Studio！你可以修改本文档来测试各种 LaTeX 功能。如有问题，请查看编译日志面板获取详细的错误信息。

\\end{document}
`
