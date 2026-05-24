# 💻 KenoCode — Browser-Based IDE & Coding Playground

> A premium, fully browser-based coding workspace inspired by Visual Studio Code, powered by Monaco Editor, featuring a virtual file system, a simulated terminal, live HTML/CSS/JS preview, GitHub repository cloning, and an integrated Gemini AI Coding Assistant.

🔗 **Live Demo:** [kenocode-beta.vercel.app](https://kenocode-beta.vercel.app/)

---

## 🚀 Overview

**KenoCode** is a lightweight, browser-only development environment that gives you the familiar feel of VS Code without needing to install Node.js, npm, git, or desktop applications. It runs entirely inside your client browser, virtualizes files and folders using `localStorage`, and provides real-time live previewing and AI-assisted pair programming.

Whether you're practicing web development, experimenting with code snippets, importing open-source repositories to study, or building small web applications, KenoCode provides a seamless and responsive environment.

---

## ✨ Features

### 📁 Virtual Workspace & File Explorer
- **Local Persistence:** All your files, folders, and workspace states are saved automatically in `localStorage`.
- **Dynamic File Tree:** Create, rename, delete, and organize files and folders using the sidebar explorer.
- **Tabbed Editor Interface:** Open multiple files in tabs, switch between them quickly, and see unsaved "dirty" status indicators.
- **Breadcrumbs Navigation:** Easily track folder hierarchy and launch scripts directly from the editor headers.

### 📝 Monaco Editor Integration
- Powered by the same editor engine as **VS Code**.
- Includes rich features such as:
  - **Syntax Highlighting** for HTML, CSS, JavaScript, JSON, and Markdown.
  - **Autocompletion & IntelliSense** for standard web languages.
  - **Command Palette** (`Ctrl + Shift + P`) to search and trigger workspace commands.
  - **Find and Replace** (`Ctrl + F` / `Ctrl + H`).
  - **Keyboard Shortcuts** (e.g., `Ctrl + S` to save, `Ctrl + Enter` to run, `Ctrl + /` to comment, and `Alt + Up/Down` to move lines).

### 👁️ Live HTML/CSS/JS Preview
- **Real-Time Injection:** Parses HTML, extracts linked local stylesheet files (`<link rel="stylesheet">`) and script files (`<script src="...">`), and injects them as inline `<style>` and `<script>` elements.
- **Sandboxed Execution:** Renders the parsed page inside an iframe preview panel dynamically without needing an actual backend server or hot-reloading pipeline.
- **Auto-Sync:** Modifying and saving linked CSS/JS files automatically refreshes the active preview frame.

### 🐚 Simulated Terminal
- A fully functional terminal simulation allowing you to navigate the virtual filesystem, interact with files, and invoke actions.
- Supported operations include:
  - File management (`pwd`, `ls`, `cd`, `mkdir`, `touch`, `cat`)
  - Running scripts (`run <filename>`)
  - GitHub repository importing (`git clone <url>`)

### 🤖 Gemini AI Coding Assistant
- **Context-Aware Chat:** Connects directly to the Google Gemini API (using your secure API key stored in the client).
- **File Attachment:** Attach active files to provide context to the AI.
- **Secure Code Modification:** The AI can propose full file changes. Changes are shown in a **Proposed Edits** list where you can review them first and choose to **Keep** or **Reject** them.

---

## 🛠️ Simulated Terminal Command Guide

KenoCode features a terminal to navigate and control the virtual filesystem. Try running these commands:

| Command | Arguments | Description | Example |
| :--- | :--- | :--- | :--- |
| `help` | None | Displays the terminal help guide and command cheat sheet. | `help` |
| `pwd` | None | Prints the current virtual working directory. | `pwd` |
| `ls` | `[path]` | Lists files and folders in the current or targeted folder. | `ls /assets` |
| `cd` | `<path>` | Changes the current working directory. | `cd ..` or `cd styles` |
| `mkdir` | `<folder>` | Creates a new virtual directory. | `mkdir components` |
| `touch` | `<file>` | Creates a new empty virtual file. | `touch index.html` |
| `cat` | `<file>` | Prints the content of a virtual file to the terminal output. | `cat index.html` |
| `run` | `[file]` | Executes a `.js` (in console) or `.html` file (in Preview panel). | `run index.html` |
| `git clone` | `<repo_url>`| Clones a public GitHub repository into your workspace. | `git clone https://github.com/octocat/Spoon-Knife` |
| `clear` | None | Clears the terminal screen. | `clear` |

---

## 🔌 How the Live Preview Assets Resolver Works

One of KenoCode's most advanced features is its browser-only asset resolution mechanism. When you link a CSS or JS file:
```html
<link rel="stylesheet" href="./assets/styles/styles.css">
<script src="app.js"></script>
```

Since the browser doesn't have a physical server to request `./assets/styles/styles.css` from, KenoCode's compiler automatically:
1. Detects `<link>` and `<script>` elements in the HTML code.
2. Resolves their paths relative to the folder containing the `index.html` file.
3. Retrieves the virtual file content from the local workspace.
4. Compiles and replaces the tags with inline tags:
   - `<link>` tag becomes `<style data-kenocode-file="...">/* CSS content */</style>`
   - `<script>` tag becomes `<script data-kenocode-file="...">/* JS content */</script>`
5. Renders the complete HTML in a sandboxed `iframe` via `srcdoc`.

---

## 🎨 Theme & Customization

KenoCode offers clean, premium, and fully responsive layouts that adapt beautifully to desktops:
- **Dark & Light Modes:** Easily toggle between sleek VS-Code dark mode and high-contrast light mode.
- **Resizable Bottom Panel:** Drag the top border of the bottom panel to resize the Terminal/Output/Preview sections.
- **Toggleable Panels:** Toggle the Sidebar (Explorer), Bottom Panel (Terminal/Preview), and AI Assistant sidebars using top bar menus or activity bar icons to create your perfect distraction-free workspace.

---

## 🚀 How to Run Locally

Since KenoCode is a completely client-side application containing static assets (`index.html`, `scripts/app.js`, and styling in `assets/styles/styles.css`), running it locally is incredibly simple:

### Option 1: Open Directly
Simply open `index.html` in any browser:
```bash
# On Windows (PowerShell)
Start-Process "index.html"
```

### Option 2: Live Server (Recommended)
To prevent CORS or origin limits in certain browsers, run a simple static server:
```bash
# Using Python
python -m http.server 8000

# Using Node.js (npx)
npx serve .
```
Then open `http://localhost:8000` (Python) or `http://localhost:3000` (Node) in your browser.

---

## 📁 Project Structure

```text
VisualClone/
├── assets/
│   └── styles/
│       └── styles.css   # Main stylesheet containing KenoCode's beautiful dark/light styling
├── scripts/
│   └── app.js           # Core state machine, simulated terminal, Monaco wrapper, and AI layer
├── index.html           # Main entry point and workspace shell layout
└── README.md            # Project documentation
```

---

## ⚡ Recent Improvements

- **Fixed CSS Linking Bug:** Corrected a regex parsing issue inside the `getHtmlAttr` helper function where unescaped string patterns (`\s` and `\1`) prevented `<link rel="stylesheet" href="...">` elements from resolving correctly in the Live Preview. Relative stylesheets now load seamlessly!

---

## 📝 License

Distributed under the MIT License. Feel free to clone, modify, and build upon this playground.
