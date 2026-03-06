# LaTeX Studio

本地 LaTeX 编译 & Web 实时预览工具，支持多编译引擎（XeLaTeX / pdfLaTeX / LuaLaTeX）和中文字体。

## 功能特性

### 编辑器

- 基于 **CodeMirror 6**，支持 LaTeX 语法高亮（One Dark 主题）
- 行号、活跃行高亮、括号匹配、自动闭合括号、自动换行
- 搜索（Ctrl+F）、撤销/重做、Tab 缩进
- **图片预览**：选中 `.png` / `.jpg` / `.gif` / `.svg` / `.eps` 文件时直接在编辑器区域显示图片
- **PDF 预览**：选中 `.pdf` 文件时以 iframe 嵌入展示
- 二进制文件自动识别并显示提示，避免显示乱码

### 编译引擎

- 支持 **XeLaTeX**（默认）、**pdfLaTeX**、**LuaLaTeX** 三种引擎
- 工具栏下拉菜单一键切换，选择自动持久化到 `localStorage`
- 编译超时 30 秒自动终止，并发控制确保同一时间只有一个编译进程

### 可拖拽面板布局

- **侧边栏**：水平拖拽调整宽度（140px ~ 400px）
- **编辑器 / PDF 预览**：水平拖拽调整比例（15% ~ 85%）
- **日志面板**：垂直拖拽调整高度（32px ~ 500px），支持折叠/展开

### 文件管理

- 按目录分组显示，自动识别文件类型图标
- 右键上下文菜单：设为主文件 / 重命名 / 下载 / 删除
- 上传文件（支持多选），上传 ZIP 自动解压导入
- 新建文件、新建目录、下载整个项目为 ZIP
- 重命名项目

### PDF 预览

- 基于 **react-pdf**（pdf.js），逐页渲染
- 缩放（40% ~ 300%）、适应宽度、翻页
- 编译中显示加载动画，编译失败时保留上一次成功的 PDF

### 编译日志

- 折叠/展开，编译出错时自动展开
- 错误行标红（含 `!` 或 `error`），警告行标黄
- 自动滚动到最新日志，显示编译耗时和错误计数

### 项目管理

- 从模板创建项目（多种模板分类展示）
- 上传 ZIP 创建项目
- 创建空项目
- 最近项目列表，快速切换

### 编译优化

- 增量文件复制（仅复制修改过的文件）
- 持久化编译缓存目录，避免每次全量复制
- PDF 内存缓存（LRU，最多 10 个，上限 100MB）

## 环境配置

### 1. 安装 Node.js（≥ 18）

**macOS**（通过 Homebrew）：

```bash
brew install node
```

**Ubuntu / Debian**：

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
```

**Windows**：

从 https://nodejs.org 下载安装包，或使用 scoop：

```powershell
scoop install nodejs
```

### 2. 安装 TeX Live（含 XeLaTeX + 中文支持）

**macOS**（推荐 MacTeX，约 4GB，内含完整中文字体和宏包）：

```bash
brew install --cask mactex
# 安装完成后刷新 PATH
eval "$(/usr/libexec/path_helper)"
```

如果网络较慢，可设置代理：

```bash
export ALL_PROXY=http://your-proxy:port
brew install --cask mactex
```

**Ubuntu / Debian**：

```bash
sudo apt-get install -y texlive-xetex texlive-lang-chinese texlive-fonts-recommended texlive-fonts-extra
```

**Windows**：

1. 从 https://tug.org/texlive/ 下载 `install-tl-windows.exe`
2. 安装时选择完整方案（Full scheme），或至少勾选 XeLaTeX 和 CJK 中文支持
3. 安装完成后确保 `xelatex` 在系统 PATH 中

### 3. 验证环境

```bash
node --version   # 应 ≥ 18
xelatex --version  # 应输出 XeTeX 版本信息
```

### 4. 安装项目依赖

```bash
npm run install:all
```

## 启动

```bash
npm run dev
```

- 前端：http://localhost:5173
- 后端：http://localhost:3001

## 使用

1. 打开浏览器访问 `http://localhost:5173`
2. 左侧文件浏览器管理项目文件，编辑器编写 LaTeX 代码（默认模板已配置 `ctexart`，支持中文）
3. 点击工具栏 **编译** 按钮，或按 `Ctrl+S` / `Cmd+S` 手动编译
4. 通过工具栏下拉菜单切换编译引擎（XeLaTeX / pdfLaTeX / LuaLaTeX）
5. 开启 **自动编译** 开关后，停止输入 1.5 秒自动触发编译
6. 右侧实时预览 PDF，支持缩放和翻页
7. 拖拽面板分割条自由调整各区域大小
8. 底部日志面板查看编译输出和错误信息
9. 点击 **下载 PDF** 按钮保存编译产物

## 自定义编译引擎路径

```bash
XELATEX_PATH=/your/path/to/xelatex npm run dev
PDFLATEX_PATH=/your/path/to/pdflatex npm run dev
LUALATEX_PATH=/your/path/to/lualatex npm run dev
```
