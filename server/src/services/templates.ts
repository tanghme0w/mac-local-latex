import fs from "fs"
import path from "path"

export interface ProjectTemplate {
  id: string
  name: string
  description: string
  category: string
  files: Record<string, string> // filename -> content
}

// Built-in templates
export const BUILTIN_TEMPLATES: ProjectTemplate[] = [
  {
    id: "empty",
    name: "空白项目",
    description: "创建一个空白 LaTeX 项目",
    category: "基础",
    files: {
      "main.tex": `\\documentclass[UTF8]{ctexart}

\\title{我的文档}
\\author{作者姓名}
\\date{\\today}

\\begin{document}

\\maketitle

\\end{document}
`,
    },
  },
  {
    id: "article",
    name: "文章模板",
    description: "适用于论文、报告等长文档",
    category: "基础",
    files: {
      "main.tex": `\\documentclass[UTF8]{ctexart}

\\title{文章标题}
\\author{作者姓名}
\\date{\\today}

\\begin{document}

\\maketitle

\\section{引言}

这是引言部分。

\\section{正文}

这是正文部分。

\\subsection{子节}

这是子节内容。

\\section{结论}

这是结论部分。

\\end{document}
`,
    },
  },
  {
    id: "beamer",
    name: "演示文稿",
    description: "Beamer 幻灯片模板",
    category: "演示",
    files: {
      "main.tex": `\\documentclass[UTF8]{beamer}

\\usetheme{Madrid}
\\usecolortheme{default}

\\title{演示文稿标题}
\\author{演讲者姓名}
\\date{\\today}

\\begin{document}

\\frame{\\titlepage}

\\begin{frame}
  \\frametitle{目录}
  \\tableofcontents
\\end{frame}

\\section{第一节}

\\begin{frame}
  \\frametitle{第一页标题}
  这里是第一页的内容。

  \\begin{itemize}
    \\item 要点一
    \\item 要点二
    \\item 要点三
  \\end{itemize}
\\end{frame}

\\section{第二节}

\\begin{frame}
  \\frametitle{第二页标题}
  这里是第二页的内容。

  \\begin{enumerate}
    \\item 项目一
    \\item 项目二
    \\item 项目三
  \\end{enumerate}
\\end{frame}

\\begin{frame}
  \\frametitle{结束}
  \\centering
  \\Huge 谢谢！
\\end{frame}

\\end{document}
`,
    },
  },
  {
    id: "book",
    name: "书籍模板",
    description: "适用于编写书籍",
    category: "高级",
    files: {
      "main.tex": `\\documentclass[UTF8]{ctexbook}

\\title{书籍标题}
\\author{作者姓名}

\\begin{document}

\\maketitle

\\tableofcontents

\\chapter{第一章}

这是第一章的内容。

\\section{第一节}

这是第一节的内容。

\\chapter{第二章}

这是第二章的内容。

\\end{document}
`,
    },
  },
  {
    id: "thesis",
    name: "学位论文",
    description: "适用于学位论文撰写（含 BibTeX 参考文献）",
    category: "学术",
    files: {
      "main.tex": `\\documentclass[UTF8,a4paper]{ctexart}

\\usepackage{geometry}
\\geometry{left=2.5cm,right=2.5cm,top=2.5cm,bottom=2.5cm}

\\usepackage{setspace}
\\onehalfspacing

\\usepackage{hyperref}

\\title{学位论文标题}
\\author{作者姓名}
\\date{\\today}

\\begin{document}

\\maketitle

\\begin{abstract}
这里是论文摘要。简要描述研究背景、目的、方法、结果和结论。
\\end{abstract}

\\section{引言}

介绍研究背景、意义和研究内容。如文献~\\cite{example2024} 所述。

\\section{文献综述}

回顾相关领域的研究现状~\\cite{wang2023}。

\\section{研究方法}

描述研究采用的方法和技术路线。

\\section{研究结果}

展示研究得到的结果。

\\section{结论与展望}

总结研究成果并提出未来工作展望。

\\bibliographystyle{plain}
\\bibliography{references}

\\end{document}
`,
      "references.bib": `@article{example2024,
  title   = {基于深度学习的文本分类方法研究},
  author  = {张三 and 李四},
  journal = {计算机学报},
  year    = {2024},
  volume  = {10},
  number  = {2},
  pages   = {123--145}
}

@inproceedings{wang2023,
  title     = {A Survey on Natural Language Processing},
  author    = {Wang, Wei and Liu, Ming},
  booktitle = {Proceedings of ACL},
  year      = {2023},
  pages     = {1--15}
}
`,
    },
  },
  {
    id: "poster",
    name: "学术海报",
    description: "学术会议海报模板",
    category: "演示",
    files: {
      "main.tex": `\\documentclass[UTF8,a4paper]{ctexart}

\\usepackage{geometry}
\\geometry{left=1cm,right=1cm,top=1cm,bottom=1cm}

\\usepackage{multicol}

\\begin{document}

\\begin{center}
  {\\Huge \\textbf{海报标题}}\\\\[1em]
  {\\Large 作者姓名 \\\\ 单位名称}
\\end{center}

\\begin{multicols}{2}

\\section*{引言}
这里是研究背景和目的。

\\section*{方法}
这里是研究方法。

\\section*{结果}
这里是研究结果。

\\section*{结论}
这里是结论和展望。

\\end{multicols}

\\end{document}
`,
    },
  },
]

// Get all templates
export function getAllTemplates(): ProjectTemplate[] {
  return BUILTIN_TEMPLATES
}

// Get template by ID
export function getTemplateById(id: string): ProjectTemplate | undefined {
  return BUILTIN_TEMPLATES.find((t) => t.id === id)
}

// Get templates by category
export function getTemplatesByCategory(category: string): ProjectTemplate[] {
  return BUILTIN_TEMPLATES.filter((t) => t.category === category)
}

// Get all categories
export function getCategories(): string[] {
  const categories = new Set(BUILTIN_TEMPLATES.map((t) => t.category))
  return Array.from(categories)
}
