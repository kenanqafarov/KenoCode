
var STORAGE_KEY = "kenocode-v2";

var editor;
var monacoReady = false;

var dialogCallback = null;

var terminalHistory = [];
var terminalHistoryIndex = 0;

var findMatchIndex = 0;

var htmlPreviewWindow = null;
var htmlPreviewPath = null;
var attachedFiles = [];
var pendingAiChanges = [];
var terminalCounter = 1;

var defaultState = {
  theme: "dark",
  fontSize: 14,
  tabSize: 2,
  wordWrap: false,
  sidebarVisible: true,
  bottomVisible: true,
  aiVisible: true,
  cwd: "/",
  activeView: "explorer",
  activeFile: "/welcome.md",
  openTabs: ["/welcome.md"],
  bottomPanelHeight: 210, // Default height for the bottom panel

  
  folders: {
    "/": true
  },

  
  files: {
    "/welcome.md": "# Welcome to KenoCode\n\nKenoCode is a browser-based coding workspace inspired by Visual Studio Code. It runs entirely inside your browser, stores your virtual files in localStorage, and uses Monaco Editor for the editing experience.\n\n## What KenoCode can do\n\nKenoCode gives you a complete lightweight development environment without installing Node, npm, build tools, or a desktop editor. You can create files and folders, edit HTML, CSS, JavaScript, JSON, Markdown, and plain text, preview HTML with linked CSS and JavaScript, run JavaScript directly in the browser, import public GitHub repositories, and ask Gemini-powered AI to inspect or modify your project.\n\n## First steps\n\n1. Use the Explorer on the left to create a new file or folder.\n2. Create `index.html`, `styles.css`, and `app.js` if you want a web page.\n3. In `index.html`, link your files normally:\n\n```html\n<link rel=\"stylesheet\" href=\"styles.css\">\n<script src=\"app.js\"></script>\n```\n\n4. Open `index.html` and press the green Run button, or use `Ctrl+Enter`.\n5. The Preview panel opens at the bottom. When you edit the linked CSS or JavaScript files, the preview refreshes automatically.\n\n## Running JavaScript\n\nOpen a `.js` file and write regular browser JavaScript:\n\n```js\nconsole.log(\"Hello from KenoCode\");\n```\n\nPress Run. Output from `console.log` appears in the Output panel. JavaScript is evaluated in the browser, so browser APIs are available. Node-only APIs such as `fs`, `path`, or npm packages are not available unless you implement browser-compatible replacements.\n\n## HTML live preview\n\nKenoCode resolves relative assets from the HTML file's folder. For example, if `/src/index.html` contains `href=\"styles.css\"`, KenoCode loads `/src/styles.css`. If it contains `src=\"app.js\"`, KenoCode loads `/src/app.js`. The linked content is injected into the preview iframe, so your virtual files work without a real file server.\n\n## Terminal basics\n\nThe integrated terminal is simulated but useful for workspace operations. Try:\n\n```bash\nhelp\nls\nmkdir src\ntouch src/index.html\ncd src\npwd\ncat index.html\nrun index.html\n```\n\nThe terminal can also import public GitHub repositories:\n\n```bash\ngit clone https://github.com/user/repository\n```\n\nKenoCode reads the public repository structure through the GitHub API, imports supported text files, creates folders in the virtual Explorer, and opens the first runnable HTML or JavaScript file it finds.\n\n## AI assistant\n\nOpen the Chat panel on the right, paste your Gemini API key, and press Save. Use the plus button in the composer to attach the active file. The assistant can inspect all virtual files in the workspace, answer questions, and propose code changes. Proposed edits are never applied immediately. Review them first, then choose Keep to apply them or Reject to discard them.\n\n## Important limitations\n\nKenoCode is intentionally browser-only. It does not run real Git, npm, Node.js servers, Python, databases, or native binaries. JavaScript runs in the browser. HTML preview is iframe-based. GitHub import supports public repositories and text files. Large binary assets are skipped.\n\n## Recommended workflow\n\nStart with a small HTML/CSS/JS project. Use the Explorer for file management, the Run button for quick feedback, the Preview panel for live browser output, and the Chat panel when you want explanations, refactors, or code generation with reviewable changes.\n\nKenoCode is designed to feel familiar, fast, and safe: edit freely, preview instantly, and keep AI changes only when you approve them.\n"
  },

  
  saved: {},
  dirty: {}
};

var state = loadState();

function $(id) {
  return document.getElementById(id);
}

function loadState() {
  var fresh = JSON.parse(JSON.stringify(defaultState));

  
  Object.keys(fresh.files).forEach(function(path) {
    fresh.saved[path] = fresh.files[path];
  });

  var savedText = localStorage.getItem(STORAGE_KEY);
  if (!savedText) return fresh;

  try {
    var saved = JSON.parse(savedText);
    var merged = Object.assign(fresh, saved);
    merged.files   = Object.assign({}, fresh.files,   saved.files   || {});
    merged.folders = Object.assign({}, fresh.folders, saved.folders || {});
    merged.saved   = Object.assign({}, fresh.saved,   saved.saved   || {});
    merged.dirty   = Object.assign({}, fresh.dirty,   saved.dirty   || {});
    return merged;
  } catch(e) {
    return fresh; 
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function saveGeminiKey(key) {
  localStorage.setItem("kenocode-gemini-key", key);
}

function loadGeminiKey() {
  return localStorage.getItem("kenocode-gemini-key") || "";
}

function baseName(path) {
  if (path === "/") return "/";
  return path.replace(/\/$/, "").split("/").pop();
}

function dirName(path) {
  if (path === "/") return "/";
  var clean = path.replace(/\/$/, "");
  var idx = clean.lastIndexOf("/");
  if (idx <= 0) return "/";
  return clean.slice(0, idx);
}

function joinPath(folder, name) {
  name = name.replace(/^\/+|^\/+$/g, "");
  if (folder === "/") return "/" + name;
  return folder + "/" + name;
}

function extension(path) {
  var name = baseName(path);
  var parts = name.split(".");
  if (parts.length < 2) return "txt";
  return parts.pop().toLowerCase();
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"]/g, function(c) {
    return { "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c];
  });
}

function languageName(path) {
  var ext = extension(path);
  if (ext === "js")   return "JavaScript";
  if (ext === "html") return "HTML";
  if (ext === "css")  return "CSS";
  if (ext === "json") return "JSON";
  if (ext === "md")   return "Markdown";
  return "Plain Text";
}

function monacoLanguage(path) {
  var ext = extension(path);
  if (ext === "js")   return "javascript";
  if (ext === "html") return "html";
  if (ext === "css")  return "css";
  if (ext === "json") return "json";
  if (ext === "md")   return "markdown";
  return "plaintext";
}

function fileIcon(path) {
  var ext = extension(path);
  if (ext === "js")   return '<i class="file-icon js-icon fa-brands fa-js"></i>';
  if (ext === "html") return '<i class="file-icon html-icon fa-brands fa-html5"></i>';
  if (ext === "css")  return '<i class="file-icon css-icon fa-brands fa-css3-alt"></i>';
  if (ext === "json") return '<i class="file-icon json-icon fa-solid fa-brackets-curly"></i>';
  if (ext === "md")   return '<i class="file-icon md-icon fa-brands fa-markdown"></i>';
  return '<i class="file-icon fa-solid fa-file-lines"></i>';
}


function startMonaco() {
  require.config({
    paths: { vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.49.0/min/vs" }
  });

  
  window.MonacoEnvironment = {
    getWorkerUrl: function() {
      return "data:text/javascript;charset=utf-8," + encodeURIComponent(
        "self.MonacoEnvironment={baseUrl:'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.49.0/min/'};importScripts('https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.49.0/min/vs/base/worker/workerMain.min.js');"
      );
    }
  };

  
  require(["vs/editor/editor.main"], function() {
    monacoReady = true;
    initEditor();
    renderAll();
    initTerminal();
    openFile(state.activeFile);
    bindEvents();
    initResizer(); // Call the new resizer function
  });
}

function initEditor() {
  editor = monaco.editor.create($("editor"), {
    value: "",
    language: monacoLanguage(state.activeFile),
    theme: state.theme === "light" ? "vs" : "vs-dark",
    fontFamily: "Consolas, 'Courier New', monospace",
    fontSize: state.fontSize,
    tabSize: state.tabSize,
    insertSpaces: true,
    automaticLayout: true,
    lineNumbers: "on",
    minimap: { enabled: true },
    folding: true,
    wordWrap: state.wordWrap ? "on" : "off",
    scrollBeyondLastLine: false
  });

  
  editor.onDidChangeModelContent(function() {
    if (!state.activeFile) return;
    state.files[state.activeFile] = editor.getValue();
    var isDirty = state.saved[state.activeFile] !== editor.getValue();
    if (isDirty) {
      state.dirty[state.activeFile] = true;
    } else {
      delete state.dirty[state.activeFile];
    }
    renderTabs();
    saveState();
    refreshHtmlPreview();
  });

  
  editor.onDidChangeCursorPosition(updateStatus);

  
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS,            saveActiveFile);
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter,            runActiveFile);
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyP, showPalette);
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyF,             function() { showFind(false); });
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyH,             function() { showFind(true); });
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Slash,            toggleComment);
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyD,             selectNextOccurrence);
  editor.addCommand(monaco.KeyMod.Alt | monaco.KeyCode.UpArrow,              function() { moveLine(-1); });
  editor.addCommand(monaco.KeyMod.Alt | monaco.KeyCode.DownArrow,            function() { moveLine(1); });

  
  editor.getDomNode().addEventListener("contextmenu", function(e) {
    e.preventDefault();
    showContextMenu(e.clientX, e.clientY, [
      ["Command Palette",  showPalette,              "Ctrl+Shift+P"],
      ["Find",             function() { showFind(false); }, "Ctrl+F"],
      ["Find & Replace",   function() { showFind(true); },  "Ctrl+H"],
      ["sep"],
      ["Toggle Comment",   toggleComment,             "Ctrl+/"],
      ["Save",             saveActiveFile,            "Ctrl+S"],
      ["Run File",         runActiveFile,             "Ctrl+Enter"]
    ]);
  });
}

function openFile(path) {
  if (state.files[path] === undefined || !editor) return;

  state.activeFile = path;

  
  if (state.openTabs.indexOf(path) === -1) {
    state.openTabs.push(path);
  }

  
  var newModel = monaco.editor.createModel(state.files[path], monacoLanguage(path));
  var oldModel = editor.getModel();
  editor.setModel(newModel);
  if (oldModel) oldModel.dispose();

  renderTabs();
  renderTree();
  renderBreadcrumbs();
  updateStatus();
  saveState();

  
  setTimeout(function() {
    editor.layout();
    editor.focus();
  }, 20);
}

function saveActiveFile() {
  if (!state.activeFile) return;
  state.files[state.activeFile] = editor.getValue();
  state.saved[state.activeFile] = editor.getValue();
  delete state.dirty[state.activeFile];
  renderTabs();
  writeOutput("Saved: " + state.activeFile);
  saveState();
}

function renderTabs() {
  var tabsEl = $("tabs");
  tabsEl.innerHTML = "";

  
  state.openTabs = state.openTabs.filter(function(path) {
    return state.files[path] !== undefined;
  });

  state.openTabs.forEach(function(path) {
    var tab = document.createElement("div");
    tab.className = "tab" + (path === state.activeFile ? " active" : "");
    tab.innerHTML =
      fileIcon(path) +
      '<span class="tab-name">' + escapeHtml(baseName(path)) + '</span>' +
      '<span class="dirty-dot">' + (state.dirty[path] ? "●" : "") + '</span>' +
      '<button class="tab-close"><i class="fa-solid fa-xmark"></i></button>';

    
    tab.addEventListener("click", function() { openFile(path); });

    
    tab.querySelector(".tab-close").addEventListener("click", function(e) {
      e.stopPropagation(); 
      closeTab(path);
    });

    tabsEl.appendChild(tab);
  });

  $("windowTitle").textContent = baseName(state.activeFile || "Untitled") + " - KenoCode";
}

function closeTab(path) {
  var idx = state.openTabs.indexOf(path);
  state.openTabs.splice(idx, 1);

  
  if (state.activeFile === path) {
    state.activeFile = state.openTabs[idx - 1] || state.openTabs[0] || Object.keys(state.files)[0];
  }

  openFile(state.activeFile);
}

function renderBreadcrumbs() {
  var parts = state.activeFile.split("/").filter(Boolean);
  var html = "";

  parts.forEach(function(part, i) {
    if (i > 0) html += '<span style="color:var(--muted)"> / </span>';
    var cls = (i === parts.length - 1) ? "last" : "";
    html += '<span class="' + cls + '">' + escapeHtml(part) + '</span>';
  });

  html += '<span class="breadcrumb-space"></span>';
  html += '<button class="run-button" id="runButton"><i class="fa-solid fa-play"></i> Run</button>';

  $("breadcrumbs").innerHTML = html;
  $("runButton").addEventListener("click", runActiveFile);
}

function updateStatus() {
  if (!editor) return;
  var pos = editor.getPosition();
  $("lineColumn").textContent = "Ln " + pos.lineNumber + ", Col " + pos.column;
  $("languageMode").textContent = languageName(state.activeFile || "");
}

function renderTree() {
  $("fileTree").innerHTML = "";
  renderFolder("/", 0);
}

function renderFolder(folder, level) {
  var children = getChildren(folder);

  
  children.folders.forEach(function(path) {
    var row = document.createElement("div");
    row.className = "tree-row";
    row.style.paddingLeft = (8 + level * 14) + "px";

    var isOpen = state.folders[path];
    row.innerHTML =
      '<span class="arrow"><i class="fa-solid fa-chevron-' + (isOpen ? "down" : "right") + '" style="font-size:9px"></i></span>' +
      '<i class="file-icon folder-icon fa-solid ' + (isOpen ? "fa-folder-open" : "fa-folder") + '"></i>' +
      '<span>' + escapeHtml(baseName(path)) + '</span>';

    
    row.addEventListener("click", function() {
      state.folders[path] = !state.folders[path];
      renderTree();
      saveState();
    });

    row.addEventListener("contextmenu", function(e) {
      showFileMenu(e, path, true);
    });

    $("fileTree").appendChild(row);

    
    if (state.folders[path]) {
      renderFolder(path, level + 1);
    }
  });

  
  children.files.forEach(function(path) {
    var row = document.createElement("div");
    row.className = "tree-row" + (path === state.activeFile ? " active" : "");
    row.style.paddingLeft = (8 + level * 14) + "px";
    row.innerHTML =
      '<span class="arrow"></span>' +
      fileIcon(path) +
      '<span>' + escapeHtml(baseName(path)) + '</span>';

    row.addEventListener("click", function() { openFile(path); });
    row.addEventListener("contextmenu", function(e) { showFileMenu(e, path, false); });

    $("fileTree").appendChild(row);
  });
}

function getChildren(folder) {
  var folders = Object.keys(state.folders).filter(function(path) {
    return path !== "/" && dirName(path) === folder;
  }).sort();

  var files = Object.keys(state.files).filter(function(path) {
    return dirName(path) === folder;
  }).sort();

  return { folders: folders, files: files };
}

function showFileMenu(e, path, isFolder) {
  e.preventDefault();
  e.stopPropagation();
  var parent = isFolder ? path : dirName(path);

  showContextMenu(e.clientX, e.clientY, [
    ["Open",       function() { if (!isFolder) openFile(path); }],
    ["Rename",     function() { renamePath(path); }],
    ["Delete",     function() { deletePath(path); }],
    ["sep"],
    ["New File",   function() { askNewFile(parent); }],
    ["New Folder", function() { askNewFolder(parent); }]
  ]);
}

function askNewFile(parent) {
  showDialog("New File", "untitled.js", function(name) {
    var path = joinPath(parent || "/", name);
    state.files[path] = "";
    state.saved[path] = "";
    openFile(path);
    renderTree();
    saveState();
  });
}

function askNewFolder(parent) {
  showDialog("New Folder", "components", function(name) {
    var path = joinPath(parent || "/", name);
    state.folders[path] = true;
    renderTree();
    saveState();
  });
}

function renamePath(oldPath) {
  showDialog("Rename", baseName(oldPath), function(newName) {
    var newPath = joinPath(dirName(oldPath), newName);

    if (state.files[oldPath] !== undefined) {
      
      state.files[newPath]   = state.files[oldPath];
      state.saved[newPath]   = state.saved[oldPath];
      state.dirty[newPath]   = state.dirty[oldPath];
      delete state.files[oldPath];
      delete state.saved[oldPath];
      delete state.dirty[oldPath];

      
      state.openTabs = state.openTabs.map(function(p) {
        return p === oldPath ? newPath : p;
      });

      if (state.activeFile === oldPath) state.activeFile = newPath;
    } else {
      renameFolder(oldPath, newPath); 
    }

    openFile(state.activeFile);
    renderTree();
    saveState();
  });
}

function renameFolder(oldPath, newPath) {
  
  Object.keys(state.folders).forEach(function(path) {
    if (path === oldPath || path.indexOf(oldPath + "/") === 0) {
      state.folders[newPath + path.slice(oldPath.length)] = state.folders[path];
      delete state.folders[path];
    }
  });

  
  Object.keys(state.files).forEach(function(path) {
    if (path.indexOf(oldPath + "/") === 0) {
      var np = newPath + path.slice(oldPath.length);
      state.files[np]   = state.files[path];
      state.saved[np]   = state.saved[path];
      state.dirty[np]   = state.dirty[path];
      delete state.files[path];
      delete state.saved[path];
      delete state.dirty[path];
    }
  });

  
  state.openTabs = state.openTabs.map(function(path) {
    if (path.indexOf(oldPath + "/") === 0) return newPath + path.slice(oldPath.length);
    return path;
  });

  if (state.activeFile.indexOf(oldPath + "/") === 0) {
    state.activeFile = newPath + state.activeFile.slice(oldPath.length);
  }
}

function deletePath(path) {
  if (!confirm("Delete " + path + "?")) return;

  if (state.files[path] !== undefined) {
    
    delete state.files[path];
    delete state.saved[path];
    delete state.dirty[path];
    state.openTabs = state.openTabs.filter(function(p) { return p !== path; });
  } else {
    
    Object.keys(state.files).forEach(function(p) {
      if (p.indexOf(path + "/") === 0) {
        delete state.files[p];
        delete state.saved[p];
        delete state.dirty[p];
      }
    });
    Object.keys(state.folders).forEach(function(p) {
      if (p === path || p.indexOf(path + "/") === 0) delete state.folders[p];
    });
  }

  
  if (!state.files[state.activeFile]) {
    state.activeFile = state.openTabs[0] || Object.keys(state.files)[0];
  }

  renderTree();
  renderTabs();
  openFile(state.activeFile);
  saveState();
}

function switchView(view, forceOpen) {
  if (!forceOpen && state.activeView === view && state.sidebarVisible) {
    state.sidebarVisible = false;
    applyLayout();
    saveState();
    return;
  }

  state.sidebarVisible = true;
  state.activeView = view;

  
  document.querySelectorAll(".activity[data-view]").forEach(function(btn) {
    btn.classList.toggle("active", btn.dataset.view === view);
  });

  
  document.querySelectorAll(".side-view").forEach(function(panel) {
    panel.classList.remove("active");
  });

  $(view + "View").classList.add("active");
  $("sidebarTitle").textContent = view.charAt(0).toUpperCase() + view.slice(1);
  applyLayout();
  saveState();
}

function applyLayout() {
  document.body.classList.toggle("sidebar-collapsed", !state.sidebarVisible);
  document.body.classList.toggle("bottom-collapsed", !state.bottomVisible);
  document.body.classList.toggle("ai-collapsed", !state.aiVisible);

  // Set the CSS variable for bottom panel height
  document.documentElement.style.setProperty('--bottom-panel-height', state.bottomPanelHeight + 'px');

  setTimeout(function() {
    if (editor) editor.layout();
  }, 30);
}

function toggleBottomPanel() {
  state.bottomVisible = !state.bottomVisible;
  applyLayout();
  saveState();
}

function closeBottomPanel() {
  state.bottomVisible = false;
  applyLayout();
  saveState();
}

function openBottomPanel(panelId) {
  state.bottomVisible = true;
  applyLayout();
  switchBottomPanel(panelId || "terminalPanel");
}

function toggleAiPanel() {
  state.aiVisible = !state.aiVisible;
  applyLayout();
  saveState();
}

function renderSearch() {
  var query = $("searchInput").value.toLowerCase();
  var results = [];

  if (!query) {
    $("searchResults").innerHTML = "";
    return;
  }

  
  Object.keys(state.files).forEach(function(path) {
    var lines = state.files[path].split("\n");
    lines.forEach(function(line, idx) {
      if (path.toLowerCase().indexOf(query) > -1 || line.toLowerCase().indexOf(query) > -1) {
        results.push({ path: path, line: line, number: idx + 1 });
      }
    });
  });

  
  $("searchResults").innerHTML = results.slice(0, 80).map(function(item) {
    return '<div class="search-result" data-path="' + item.path + '">' +
      '<strong>' + escapeHtml(baseName(item.path)) + '</strong><br>' +
      item.number + ': ' + escapeHtml(item.line.trim()) +
      '</div>';
  }).join("");

  document.querySelectorAll(".search-result").forEach(function(row) {
    row.addEventListener("click", function() { openFile(row.dataset.path); });
  });
}

function showFind(showReplace) {
  $("findBox").classList.add("show");
  $("replaceText").style.display = showReplace ? "" : "none";

  
  var selected = editor.getModel().getValueInRange(editor.getSelection());
  if (selected) $("findText").value = selected;
  $("findText").focus();
  $("findText").select();
}

function findNext(reverse) {
  var query = $("findText").value;
  if (!query) return;

  var matches = editor.getModel().findMatches(query, false, false, false, null, true);
  if (!matches.length) return;

  if (reverse) {
    findMatchIndex = findMatchIndex <= 0 ? matches.length - 1 : findMatchIndex - 1;
  } else {
    findMatchIndex = findMatchIndex >= matches.length - 1 ? 0 : findMatchIndex + 1;
  }

  var match = matches[findMatchIndex];
  editor.setSelection(match.range);
  editor.revealRangeInCenter(match.range);
  editor.focus();
}

function replaceOne() {
  var query = $("findText").value;
  var replacement = $("replaceText").value;
  if (!query) return;

  var selected = editor.getModel().getValueInRange(editor.getSelection());
  if (selected !== query) findNext(false);

  selected = editor.getModel().getValueInRange(editor.getSelection());
  if (selected === query) {
    editor.executeEdits("replace", [{ range: editor.getSelection(), text: replacement }]);
  }
}

function replaceAll() {
  var query = $("findText").value;
  var replacement = $("replaceText").value;
  if (!query) return;

  var matches = editor.getModel().findMatches(query, false, false, false, null, true);
  var edits = matches.map(function(m) { return { range: m.range, text: replacement }; });
  editor.executeEdits("replaceAll", edits);
}

function toggleComment() {
  editor.getAction("editor.action.commentLine").run();
}

function selectNextOccurrence() {
  editor.getAction("editor.action.addSelectionToNextFindMatch").run();
}

function moveLine(dir) {
  if (dir < 0) {
    editor.getAction("editor.action.moveLinesUpAction").run();
  } else {
    editor.getAction("editor.action.moveLinesDownAction").run();
  }
}

var commands = [
  ["File: New File",          function() { askNewFile("/"); }],
  ["File: New Folder",        function() { askNewFolder("/"); }],
  ["File: Save",              saveActiveFile],
  ["Run: Run Current File",   runActiveFile],
  ["View: Toggle Theme",      toggleTheme],
  ["View: Toggle Word Wrap",  toggleWordWrap],
  ["Editor: Font Size Up",    function() { changeFontSize(1); }],
  ["Editor: Font Size Down",  function() { changeFontSize(-1); }],
  ["Terminal: Clear",         clearTerminal],
  ["Workspace: Reset",        resetWorkspace]
];

function showPalette() {
  $("palette").classList.add("show");
  $("paletteInput").value = ">";
  renderPalette();
  $("paletteInput").focus();
}

function renderPalette() {
  var query = $("paletteInput").value.replace(/^>\s*/, "").toLowerCase();
  var html = "";

  commands.forEach(function(cmd, idx) {
    if (!query || fuzzyMatch(cmd[0].toLowerCase(), query)) {
      html += '<div class="palette-row" data-index="' + idx + '">' + escapeHtml(cmd[0]) + '</div>';
    }
  });

  $("paletteList").innerHTML = html;

  
  var first = $("paletteList").querySelector(".palette-row");
  if (first) first.classList.add("active");

  document.querySelectorAll(".palette-row").forEach(function(row) {
    row.addEventListener("click", function() {
      runCommand(Number(row.dataset.index));
    });
  });
}

function fuzzyMatch(text, query) {
  var qi = 0;
  for (var i = 0; i < text.length; i++) {
    if (text[i] === query[qi]) qi++;
  }
  return qi === query.length;
}

function runCommand(idx) {
  $("palette").classList.remove("show");
  commands[idx][1]();
  editor.focus();
}

function showMainMenu(name, button) {
  var menus = {
    file: [
      ["New File",     function() { askNewFile("/"); }],
      ["New Folder",   function() { askNewFolder("/"); }],
      ["Save",         saveActiveFile,  "Ctrl+S"],
      ["sep"],
      ["Close Editor", function() { closeTab(state.activeFile); }]
    ],
    edit: [
      ["Undo",            function() { editor.trigger("kb", "undo", null); }, "Ctrl+Z"],
      ["Redo",            function() { editor.trigger("kb", "redo", null); }, "Ctrl+Y"],
      ["Find",            function() { showFind(false); },   "Ctrl+F"],
      ["Find & Replace",  function() { showFind(true); },    "Ctrl+H"],
      ["Toggle Comment",  toggleComment,                      "Ctrl+/"]
    ],
    view: [
      ["Command Palette", showPalette,    "Ctrl+Shift+P"],
      ["Toggle Sidebar",  function() { state.sidebarVisible = !state.sidebarVisible; applyLayout(); saveState(); }],
      ["Toggle Bottom Panel", toggleBottomPanel],
      ["Toggle AI Chat", toggleAiPanel],
      ["Toggle Theme",    toggleTheme],
      ["Toggle Word Wrap",toggleWordWrap],
      ["Font Size +1",    function() { changeFontSize(1); }],
      ["Font Size -1",    function() { changeFontSize(-1); }]
    ],
    run: [
      ["Run Current File", runActiveFile, "Ctrl+Enter"],
      ["Open Preview Panel", function() { openBottomPanel("previewPanel"); }],
      ["Open Output Panel", function() { openBottomPanel("outputPanel"); }]
    ],
    terminal: [
      ["Run Current File", runActiveFile, "Ctrl+Enter"],
      ["New Terminal",     newTerminal],
      ["Clear Terminal",   clearTerminal]
    ],
    help: [
      ["Welcome", function() { openFile("/welcome.md"); }],
      ["About",   function() { alert("KenoCode - browser HTML/CSS/JS workspace powered by Monaco Editor"); }]
    ]
  };

  var rect = button.getBoundingClientRect();
  showRows($("dropdown"), rect.left, rect.bottom, menus[name]);

  document.querySelectorAll(".menu button").forEach(function(btn) {
    btn.classList.toggle("open", btn === button);
  });
}

function showContextMenu(x, y, rows) {
  showRows($("contextMenu"), x, y, rows);
}

function showRows(menu, x, y, rows) {
  var normalRows = [];

  menu.innerHTML = rows.map(function(row) {
    if (row[0] === "sep") return '<div class="separator"></div>';
    normalRows.push(row);
    return '<div class="menu-row">' +
      escapeHtml(row[0]) +
      '<span class="shortcut">' + (row[2] || "") + '</span>' +
      '</div>';
  }).join("");

  menu.querySelectorAll(".menu-row").forEach(function(row, idx) {
    row.addEventListener("click", function() {
      hideMenus();
      normalRows[idx][1]();
    });
  });

  
  menu.style.left = Math.min(x, window.innerWidth - 220) + "px";
  menu.style.top  = Math.min(y, window.innerHeight - 280) + "px";
  menu.classList.add("show");
}

function hideMenus() {
  $("dropdown").classList.remove("show");
  $("contextMenu").classList.remove("show");
  document.querySelectorAll(".menu button").forEach(function(btn) {
    btn.classList.remove("open");
  });
}

function showDialog(title, value, callback) {
  dialogCallback = callback;
  $("dialogTitle").textContent = title;
  $("dialogInput").value = value || "";
  $("dialogBackdrop").classList.add("show");

  setTimeout(function() {
    $("dialogInput").focus();
    $("dialogInput").select();
  }, 30);
}

function closeDialog(ok) {
  var value = $("dialogInput").value.trim();
  $("dialogBackdrop").classList.remove("show");

  if (ok && value && dialogCallback) {
    dialogCallback(value);
  }
  dialogCallback = null;
}

function applySettings() {
  
  document.body.classList.toggle("light", state.theme === "light");

  
  document.documentElement.style.setProperty("--editor-font-size", state.fontSize + "px");

  $("tabSizeBtn").textContent = "Spaces: " + state.tabSize;
  $("wrapBtn").textContent = state.wordWrap ? "Word Wrap" : "No Wrap";

  if (editor && monacoReady) {
    monaco.editor.setTheme(state.theme === "light" ? "vs" : "vs-dark");
    editor.updateOptions({
      fontSize: state.fontSize,
      tabSize: state.tabSize,
      wordWrap: state.wordWrap ? "on" : "off"
    });
    editor.layout();
  }
}

function toggleTheme() {
  state.theme = state.theme === "dark" ? "light" : "dark";
  applySettings();
  saveState();
}

function toggleWordWrap() {
  state.wordWrap = !state.wordWrap;
  applySettings();
  saveState();
}

function changeFontSize(delta) {
  state.fontSize = Math.max(11, Math.min(24, state.fontSize + delta));
  applySettings();
  saveState();
}

function changeTabSize() {
  state.tabSize = state.tabSize === 2 ? 4 : 2;
  applySettings();
  saveState();
}

function resetWorkspace() {
  localStorage.removeItem(STORAGE_KEY);
  state = loadState();
  renderAll();
  openFile(state.activeFile);
}

function runActiveFile() {
  if (!state.activeFile) return;

  
  state.files[state.activeFile] = editor.getValue();
  saveState();

  switchBottomPanel("outputPanel");
  writeOutput("");
  writeOutput("> Running: " + state.activeFile);

  var ext = extension(state.activeFile);

  if (ext === "js")   { runJavaScript(editor.getValue()); return; }
  if (ext === "html") { runHtml(editor.getValue());       return; }

  writeOutput("Run supports only .js and .html files.");
}

function runJavaScript(code) {
  var oldLog   = console.log;
  var oldError = console.error;

  console.log = function() {
    writeOutput(formatArgs(arguments));
    oldLog.apply(console, arguments);
  };

  console.error = function() {
    writeOutput("Error: " + formatArgs(arguments));
    oldError.apply(console, arguments);
  };

  try {
    new Function(code)();
    writeOutput("Process finished.");
  } catch(e) {
    writeOutput("Error: " + e.message);
  }

  console.log   = oldLog;
  console.error = oldError;
}

function runHtml(code) {
  htmlPreviewPath = state.activeFile;
  htmlPreviewWindow = $("previewFrame");
  if (!htmlPreviewWindow) {
    writeOutput("Preview panel is not available.");
    return;
  }
  renderHtmlPreview(code, htmlPreviewPath);
  switchBottomPanel("previewPanel");
  writeOutput("HTML preview opened in the Preview panel.");
}

function refreshHtmlPreview() {
  if (!htmlPreviewWindow || htmlPreviewWindow.closed || !htmlPreviewPath) return;
  if (state.files[htmlPreviewPath] === undefined) return;

  renderHtmlPreview(state.files[htmlPreviewPath], htmlPreviewPath);
}

function renderHtmlPreview(code, htmlPath) {
  var finalHtml = buildHtmlPreview(code, htmlPath);

  htmlPreviewWindow.srcdoc = finalHtml;
}

function buildHtmlPreview(code, htmlPath) {
  var htmlFolder = dirName(htmlPath);
  var html = code;

  html = html.replace(/<link\b([^>]*?)>/gi, function(fullTag, attrs) {
    var rel = getHtmlAttr(attrs, "rel");
    var href = getHtmlAttr(attrs, "href");
    var filePath;

    if (!href || !rel || rel.toLowerCase() !== "stylesheet") return fullTag;

    filePath = resolveHtmlAssetPath(htmlFolder, href);
    if (state.files[filePath] === undefined) {
      return "";
    }

    return "<style data-kenocode-file=\"" + escapeHtml(filePath) + "\">\n" + state.files[filePath] + "\n</style>";
  });

  html = html.replace(/<script\b([^>]*?)src=["']?([^"'\s>]+)["']?([^>]*)>\s*<\/script>/gi, function(fullTag, before, src) {
    var filePath = resolveHtmlAssetPath(htmlFolder, src);
    var js;

    if (state.files[filePath] === undefined) {
      return "<script>console.warn('JS not found: " + jsString(src) + "');<\/script>";
    }

    js = state.files[filePath].replace(/<\/script>/gi, "<\\/script>");
    return "<script data-kenocode-file=\"" + escapeHtml(filePath) + "\">\n" + js + "\n<\/script>";
  });

  return html;
}

function getHtmlAttr(attrs, name) {
  var regex = new RegExp(name + "\\s*=\\s*([\"'])(.*?)\\1", "i");
  var match = attrs.match(regex);

  if (match) return match[2];

  regex = new RegExp(name + "\\s*=\\s*([^\\s\"'>]+)", "i");
  match = attrs.match(regex);

  return match ? match[1] : "";
}

function resolveHtmlAssetPath(folder, assetPath) {
  var parts;
  var stack;

  if (!assetPath) return folder;
  if (/^(https?:|data:|blob:|\/\/)/i.test(assetPath)) return assetPath;
  if (assetPath[0] === "/") return normalizePath(assetPath);

  parts = assetPath.split("#")[0].split("?")[0].split("/");
  stack = folder.split("/").filter(Boolean);

  parts.forEach(function(part) {
    if (!part || part === ".") return;
    if (part === "..") stack.pop();
    else stack.push(part);
  });

  return "/" + stack.join("/");
}

function normalizePath(path) {
  var stack = [];

  path.split("/").forEach(function(part) {
    if (!part || part === ".") return;
    if (part === "..") stack.pop();
    else stack.push(part);
  });

  return "/" + stack.join("/");
}

function jsString(text) {
  return String(text).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function formatArgs(args) {
  return Array.prototype.slice.call(args).map(function(item) {
    if (typeof item === "object") {
      try { return JSON.stringify(item); } catch(e) { return String(item); }
    }
    return String(item);
  }).join(" ");
}


function initTerminal() {
  $("terminalPanel").innerHTML = "";
  terminalLine("KenoCode terminal #" + terminalCounter + ". Type help for a full command guide.");
  addPrompt();
}

function newTerminal() {
  terminalCounter++;
  initTerminal();
  openBottomPanel("terminalPanel");
}

function clearTerminal() {
  $("terminalPanel").innerHTML = "";
  addPrompt();
}

function terminalLine(text) {
  var div = document.createElement("div");
  div.className = "terminal-line";
  if (text && text.isHtml) {
    div.innerHTML = text.html;
  } else {
    div.textContent = text;
  }
  $("terminalPanel").appendChild(div);
  $("terminalPanel").scrollTop = $("terminalPanel").scrollHeight;
}

function terminalHtml(html) {
  return { isHtml: true, html: html };
}

function addPrompt() {
  var row = document.createElement("div");
  row.className = "terminal-row";

  var cwd = state.cwd === "/" ? "~" : state.cwd;
  row.innerHTML = '<span class="prompt">user@kenocode:' + cwd + '$ </span>' +
                  '<input class="terminal-input" type="text">';

  $("terminalPanel").appendChild(row);

  var input = row.querySelector("input");
  input.focus();

  input.addEventListener("keydown", function(e) {
    if (e.key === "Enter") {
      runTerminalCommand(input);
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      terminalHistoryIndex = Math.max(0, terminalHistoryIndex - 1);
      input.value = terminalHistory[terminalHistoryIndex] || "";
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      terminalHistoryIndex = Math.min(terminalHistory.length, terminalHistoryIndex + 1);
      input.value = terminalHistory[terminalHistoryIndex] || "";
    }
  });
}

function runTerminalCommand(input) {
  var cmd = input.value.trim();
  var output;
  input.disabled = true;

  if (cmd) {
    terminalHistory.push(cmd);
    terminalHistoryIndex = terminalHistory.length;
  }

  output = executeCommand(cmd);

  if (output && typeof output.then === "function") {
    output.then(function(result) {
      if (result !== null && result !== "") {
        terminalLine(result);
      }
      if (cmd !== "clear") addPrompt();
    }).catch(function(error) {
      terminalLine("Error: " + error.message);
      addPrompt();
    });
    return;
  }

  if (output !== null && output !== "") {
    terminalLine(output);
  }

  if (cmd !== "clear") addPrompt();
}

function terminalHelp() {
  return terminalHtml([
    '<div class="terminal-help">',
    '<div class="terminal-help-title">KenoCode Terminal Guide</div>',
    '<div class="terminal-muted">A browser-safe terminal for navigating the virtual workspace, creating files, running browser JavaScript, previewing HTML, and importing public GitHub repositories.</div>',
    '<div class="terminal-help-section">',
    '<div class="terminal-section-title">Workspace Commands</div>',
    '<div class="terminal-help-grid">',
    '<span class="terminal-command">pwd</span><span>Show the current virtual folder.</span>',
    '<span class="terminal-command">ls</span><span>List files and folders in the current directory.</span>',
    '<span class="terminal-command">ls /src</span><span>List a specific folder by absolute or relative path.</span>',
    '<span class="terminal-command">cd src</span><span>Move into a folder.</span>',
    '<span class="terminal-command">cd ..</span><span>Move one folder up.</span>',
    '<span class="terminal-command">mkdir components</span><span>Create a folder and show it in Explorer.</span>',
    '<span class="terminal-command">touch app.js</span><span>Create an empty file in the current folder.</span>',
    '<span class="terminal-command">cat index.html</span><span>Print a file into the terminal.</span>',
    '<span class="terminal-command">clear</span><span>Clear the current terminal session.</span>',
    '</div>',
    '</div>',
    '<div class="terminal-help-section">',
    '<div class="terminal-section-title">Running Code</div>',
    '<div class="terminal-help-grid">',
    '<span class="terminal-command">run app.js</span><span>Run JavaScript in the browser and send console output to the Output panel.</span>',
    '<span class="terminal-command">run index.html</span><span>Open the HTML file in the Preview panel with linked CSS and JS injected from the virtual file system.</span>',
    '<span class="terminal-command">Ctrl+Enter</span><span>Run the active editor file without typing in the terminal.</span>',
    '</div>',
    '<div class="terminal-tip">Tip: JavaScript is browser JavaScript. Node APIs, npm packages, Python, databases, and native commands are intentionally not available.</div>',
    '</div>',
    '<div class="terminal-help-section">',
    '<div class="terminal-section-title">GitHub Import</div>',
    '<div class="terminal-help-grid">',
    '<span class="terminal-command">git clone https://github.com/user/repo</span><span>Import a public GitHub repository through the GitHub API.</span>',
    '<span class="terminal-command">git clone git@github.com:user/repo.git</span><span>SSH-style GitHub URLs are accepted for public repositories too.</span>',
    '</div>',
    '<div class="terminal-warning">KenoCode imports supported text files up to 1 MB and skips large or binary files. It creates the folder tree automatically and opens the first runnable HTML or JavaScript file it finds.</div>',
    '</div>',
    '<div class="terminal-help-section">',
    '<div class="terminal-section-title">Path Examples</div>',
    '<div class="terminal-help-grid">',
    '<span class="terminal-command">/index.html</span><span>Absolute path from the workspace root.</span>',
    '<span class="terminal-command">styles/main.css</span><span>Relative path from the current terminal folder.</span>',
    '<span class="terminal-command">../app.js</span><span>Relative path that moves up one folder first.</span>',
    '</div>',
    '</div>',
    '<div class="terminal-muted">Suggested flow: create index.html, link styles.css and app.js, run index.html, then keep the Preview panel open while editing.</div>',
    '</div>'
  ].join(""));
}

function executeCommand(text) {
  var parts = text.match(/"[^"]*"|'[^']*'|\S+/g) || [];
  var cmd  = parts[0] || "";
  var args = parts.slice(1).map(function(a) { return a.replace(/^['"]|['"]$/g, ""); });

  if (!cmd)             return "";
  if (cmd === "help")   return terminalHelp();
  if (cmd === "pwd")    return state.cwd === "/" ? "/home/user" : state.cwd;
  if (cmd === "echo")   return args.join(" ");
  if (cmd === "clear")  { clearTerminal(); return null; }
  if (cmd === "ls")     return terminalLs(args[0]);
  if (cmd === "cd")     return terminalCd(args[0]);
  if (cmd === "mkdir")  return terminalMkdir(args[0]);
  if (cmd === "touch")  return terminalTouch(args[0]);
  if (cmd === "cat")    return terminalCat(args[0]);
  if (cmd === "run")    return terminalRun(args[0]);
  if (cmd === "git" && args[0] === "clone") return terminalGitClone(args[1]);

  return cmd + ": command not found";
}

function resolveTerminalPath(path) {
  if (!path || path === "~") return "/";
  if (path === "..")         return dirName(state.cwd);
  if (path[0] === "/")       return path.replace(/\/$/, "") || "/";
  return joinPath(state.cwd, path).replace(/\/$/, "") || "/";
}

function terminalLs(path) {
  var folder = resolveTerminalPath(path || state.cwd);
  if (!state.folders[folder] && folder !== "/") return "ls: no such directory";
  var c = getChildren(folder);
  return c.folders.map(baseName).concat(c.files.map(baseName)).join("  ") || "(empty)";
}

function terminalCd(path) {
  var folder = resolveTerminalPath(path || "/");
  if (state.folders[folder] || folder === "/") {
    state.cwd = folder;
    saveState();
    return "";
  }
  return "cd: no such directory";
}

function terminalMkdir(name) {
  if (!name) return "mkdir: folder name is required";
  state.folders[resolveTerminalPath(name)] = true;
  renderTree();
  saveState();
  return "";
}

function terminalTouch(name) {
  if (!name) return "touch: file name is required";
  var path = resolveTerminalPath(name);
  if (state.files[path] === undefined) {
    state.files[path] = "";
    state.saved[path] = "";
  }
  renderTree();
  saveState();
  return "";
}

function terminalCat(name) {
  if (!name) return "cat: file name is required";
  var path = resolveTerminalPath(name);
  if (state.files[path] === undefined) return "cat: no such file";
  return state.files[path];
}

function terminalRun(name) {
  if (name) {
    var path = resolveTerminalPath(name);
    if (state.files[path] === undefined) return "run: no such file";
    openFile(path);
  }
  runActiveFile();
  return "Started: " + (name || state.activeFile) + ". Check the Output or Preview panel.";
}

async function terminalGitClone(url) {
  var repoInfo;
  var repoRes;
  var repoData;
  var treeRes;
  var treeData;
  var rootPath;
  var filesImported = 0;
  var skipped = 0;
  var openTarget;

  if (!url) return "git clone: repository URL is required. Example: git clone https://github.com/user/repo";

  repoInfo = parseGithubUrl(url);
  if (!repoInfo) return "git clone: only public github.com/user/repo URLs are supported";

  terminalLine("Cloning " + repoInfo.owner + "/" + repoInfo.repo + " ...");

  repoRes = await fetch("https://api.github.com/repos/" + repoInfo.owner + "/" + repoInfo.repo);
  if (!repoRes.ok) return "git clone: repository was not found or is not public";

  repoData = await repoRes.json();
  treeRes = await fetch("https://api.github.com/repos/" + repoInfo.owner + "/" + repoInfo.repo + "/git/trees/" + repoData.default_branch + "?recursive=1");
  if (!treeRes.ok) return "git clone: file tree could not be loaded";

  treeData = await treeRes.json();
  rootPath = "/" + repoInfo.repo;
  state.folders[rootPath] = true;

  for (var i = 0; i < treeData.tree.length; i++) {
    var item = treeData.tree[i];
    var targetPath = rootPath + "/" + item.path;

    if (item.type === "tree") {
      ensureFolder(targetPath);
    }

    if (item.type === "blob") {
      ensureFolder(dirName(targetPath));

      if (!isTextFile(targetPath) || item.size > 1000000) {
        skipped++;
        continue;
      }

      try {
        state.files[targetPath] = await fetchGithubTextFile(repoInfo.owner, repoInfo.repo, item.sha);
        state.saved[targetPath] = state.files[targetPath];
        delete state.dirty[targetPath];
        filesImported++;
      } catch (error) {
        skipped++;
      }
    }
  }

  openTarget = findRunnableFile(rootPath);
  state.cwd = rootPath;
  renderTree();
  saveState();

  if (openTarget) {
    openFile(openTarget);
  }

  return "Cloned into " + rootPath + ". Files: " + filesImported + ", skipped: " + skipped + (openTarget ? ". Opened " + openTarget : ".");
}

function parseGithubUrl(url) {
  var match = url.match(/^https?:\/\/github\.com\/([^\/\s]+)\/([^\/\s#?]+?)(?:\.git)?(?:[\/#?].*)?$/i);

  if (!match) {
    match = url.match(/^git@github\.com:([^\/\s]+)\/([^\/\s#?]+?)(?:\.git)?$/i);
  }

  if (!match) return null;

  return {
    owner: match[1],
    repo: match[2]
  };
}

async function fetchGithubTextFile(owner, repo, sha) {
  var res = await fetch("https://api.github.com/repos/" + owner + "/" + repo + "/git/blobs/" + sha);
  var data;
  var binary;
  var bytes;

  if (!res.ok) throw new Error("blob fetch failed");

  data = await res.json();
  binary = atob(String(data.content || "").replace(/\s/g, ""));
  bytes = new Uint8Array(binary.length);

  for (var i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return new TextDecoder("utf-8").decode(bytes);
}

function ensureFolder(path) {
  var parts = path.split("/").filter(Boolean);
  var current = "";

  state.folders["/"] = true;

  parts.forEach(function(part) {
    current += "/" + part;
    state.folders[current] = true;
  });
}

function isTextFile(path) {
  var ext = extension(path);
  var allowed = [
    "html", "htm", "css", "js", "mjs", "json", "md", "txt",
    "svg", "xml", "csv", "yml", "yaml", "env", "gitignore"
  ];

  if (baseName(path).indexOf(".") === -1) return false;
  return allowed.indexOf(ext) !== -1 || baseName(path) === ".gitignore";
}

function findRunnableFile(rootPath) {
  var files = Object.keys(state.files).filter(function(path) {
    return path.indexOf(rootPath + "/") === 0;
  });

  return files.find(function(path) { return baseName(path).toLowerCase() === "index.html"; }) ||
    files.find(function(path) { return path.toLowerCase().endsWith("/src/index.html"); }) ||
    files.find(function(path) { return extension(path) === "html"; }) ||
    files.find(function(path) { return baseName(path).toLowerCase() === "app.js"; }) ||
    files.find(function(path) { return extension(path) === "js"; }) ||
    files[0];
}

function addAiMessage(role, text) {
  var div = document.createElement("div");
  div.className = "ai-message " + role;
  div.textContent = text;
  $("aiMessages").appendChild(div);
  $("aiMessages").scrollTop = $("aiMessages").scrollHeight;
}

function renderAttachedFiles() {
  var html = "";

  attachedFiles.forEach(function(path) {
    html += '<span class="attached-chip"><i class="fa-solid fa-plus"></i><span>' +
      escapeHtml(baseName(path)) +
      '</span><button data-path="' + escapeHtml(path) + '">x</button></span>';
  });

  $("attachedFiles").innerHTML = html;

  $("attachedFiles").querySelectorAll("button").forEach(function(btn) {
    btn.addEventListener("click", function() {
      attachedFiles = attachedFiles.filter(function(path) { return path !== btn.dataset.path; });
      renderAttachedFiles();
    });
  });
}

function attachActiveFile() {
  if (!state.activeFile) return;

  state.files[state.activeFile] = editor.getValue();

  if (attachedFiles.indexOf(state.activeFile) === -1) {
    attachedFiles.push(state.activeFile);
  }

  renderAttachedFiles();
}

function clearAiChat() {
  $("aiMessages").innerHTML = "";
  pendingAiChanges = [];
  attachedFiles = [];
  renderAttachedFiles();
  renderAiChanges();
  addAiMessage("assistant", "New chat started. I can inspect all virtual files.");
}

async function sendAiPrompt() {
  var apiKey = $("geminiKeyInput").value.trim();
  var prompt = $("aiPromptInput").value.trim();
  var result;

  if (!apiKey) {
    addAiMessage("error", "Enter your Gemini API key and click Save.");
    return;
  }

  if (!prompt) return;

  state.files[state.activeFile] = editor.getValue();
  saveState();

  $("aiPromptInput").value = "";
  addAiMessage("user", prompt);
  addAiMessage("assistant", "Thinking...");

  try {
    result = await callGemini(apiKey, prompt);
    $("aiMessages").lastChild.remove();
    handleAiResult(result);
  } catch (error) {
    $("aiMessages").lastChild.remove();
    addAiMessage("error", error.message);
  }
}

async function callGemini(apiKey, userPrompt) {
  var response;
  var data;
  var text;
  var requestPrompt = buildAiPrompt(userPrompt);

  response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + encodeURIComponent(apiKey), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: requestPrompt }]
        }
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json"
      }
    })
  });

  if (!response.ok) {
    text = await response.text();
    throw new Error("Gemini error: " + response.status + " " + text);
  }

  data = await response.json();
  text = data.candidates &&
    data.candidates[0] &&
    data.candidates[0].content &&
    data.candidates[0].content.parts &&
    data.candidates[0].content.parts[0] &&
    data.candidates[0].content.parts[0].text;

  if (!text) throw new Error("Gemini returned an empty response.");

  return parseAiJson(text);
}

function buildAiPrompt(userPrompt) {
  return [
    "You are an integrated coding assistant inside a browser VS Code clone.",
    "You can inspect all virtual files below.",
    "If code edits are needed, return FULL updated file contents.",
    "Do not apply changes directly.",
    "Return strict JSON only with this shape:",
    "{\"answer\":\"short explanation\",\"changes\":[{\"path\":\"/src/app.js\",\"content\":\"full file content\"}]}",
    "If no edits are needed, use an empty changes array.",
    "",
    "Active file: " + state.activeFile,
    "Attached files: " + (attachedFiles.length ? attachedFiles.join(", ") : "none"),
    "",
    "User request:",
    userPrompt,
    "",
    "Project files:",
    buildProjectContext()
  ].join("\n");
}

function buildProjectContext() {
  var maxTotal = 90000;
  var used = 0;
  var chunks = [];

  Object.keys(state.files).sort().forEach(function(path) {
    var content = state.files[path];
    var chunk;

    if (path === state.activeFile && editor) {
      content = editor.getValue();
    }

    chunk = "\n--- FILE: " + path + " ---\n" + content + "\n";

    if (used + chunk.length > maxTotal) {
      return;
    }

    chunks.push(chunk);
    used += chunk.length;
  });

  return chunks.join("");
}

function parseAiJson(text) {
  var clean = text.trim();
  var first;
  var last;

  if (clean.indexOf("```") === 0) {
    clean = clean.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  }

  try {
    return JSON.parse(clean);
  } catch (error) {
    first = clean.indexOf("{");
    last = clean.lastIndexOf("}");
    if (first !== -1 && last !== -1 && last > first) {
      return JSON.parse(clean.slice(first, last + 1));
    }
    throw error;
  }
}

function handleAiResult(result) {
  var answer = result.answer || "Done.";

  addAiMessage("assistant", answer);

  pendingAiChanges = Array.isArray(result.changes) ? result.changes.filter(function(change) {
    return change && change.path && typeof change.content === "string";
  }) : [];

  renderAiChanges();
}

function renderAiChanges() {
  var html = "";

  if (!pendingAiChanges.length) {
    $("aiChanges").classList.add("hidden");
    $("aiChangeList").innerHTML = "";
    return;
  }

  pendingAiChanges.forEach(function(change) {
    html += '<div class="ai-change-file"><i class="fa-solid fa-file-code"></i> ' +
      escapeHtml(change.path) +
      '<br><span style="color:var(--muted)">' +
      lineChangeSummary(change.path, change.content) +
      '</span></div>';
  });

  $("aiChangeList").innerHTML = html;
  $("aiChanges").classList.remove("hidden");
}

function lineChangeSummary(path, nextContent) {
  var before = (state.files[path] || "").split("\n").length;
  var after = nextContent.split("\n").length;

  if (state.files[path] === undefined) {
    return "new file, " + after + " lines";
  }

  return before + " -> " + after + " lines";
}

function keepAiChanges() {
  pendingAiChanges.forEach(function(change) {
    ensureFolder(dirName(change.path));
    state.files[change.path] = change.content;
    state.saved[change.path] = change.content;
    delete state.dirty[change.path];
  });

  saveState();
  renderTree();
  renderTabs();

  if (state.activeFile && state.files[state.activeFile] !== undefined) {
    openFile(state.activeFile);
  }

  addAiMessage("assistant", "Changes kept.");
  pendingAiChanges = [];
  renderAiChanges();
  refreshHtmlPreview();
}

function rejectAiChanges() {
  pendingAiChanges = [];
  renderAiChanges();
  addAiMessage("assistant", "Changes rejected.");
}

function writeOutput(text) {
  var div = document.createElement("div");
  div.className = "terminal-line";
  div.textContent = "[" + new Date().toLocaleTimeString() + "] " + text;
  $("outputPanel").appendChild(div);
}

function switchBottomPanel(panelId) {
  state.bottomVisible = true;
  applyLayout();

  document.querySelectorAll(".panel-tabs button").forEach(function(btn) {
    btn.classList.toggle("active", btn.dataset.panel === panelId);
  });

  ["terminalPanel", "problemsPanel", "outputPanel", "previewPanel"].forEach(function(id) {
    $(id).classList.toggle("hidden", id !== panelId);
  });
}

function renderPanels() {
  $("problemsPanel").innerHTML =
    '<div class="terminal-line">No problems detected.</div>' +
    '<div class="terminal-line">Files are stored in localStorage.</div>';

  $("outputPanel").innerHTML = '<div class="terminal-line">KenoCode is ready.</div>';
}

function renderAll() {
  applySettings();
  applyLayout();
  renderTree();
  renderTabs();
  renderBreadcrumbs();
  renderPanels();
  switchView(state.activeView || "explorer", true);
  renderAttachedFiles();
}

function initResizer() {
  var resizer = $("bottomPanelResizer");
  var mainArea = document.querySelector(".main-area");
  var startY, startBottomPanelHeight;

  resizer.addEventListener("mousedown", function(e) {
    e.preventDefault();
    startY = e.clientY;
    startBottomPanelHeight = state.bottomPanelHeight;

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  });

  function onMouseMove(e) {
    var deltaY = e.clientY - startY;
    var newHeight = startBottomPanelHeight - deltaY;

    // Ensure minimum and maximum height
    var minHeight = 100; // Minimum height for the bottom panel
    var maxHeight = mainArea.offsetHeight - 100; // Max height (leaving space for editor)
    newHeight = Math.max(minHeight, Math.min(maxHeight, newHeight));

    state.bottomPanelHeight = newHeight; // Update state immediately for visual feedback
    document.documentElement.style.setProperty('--bottom-panel-height', newHeight + 'px');

    // Ensure bottom panel is visible when resizing
    if (!state.bottomVisible) {
      state.bottomVisible = true;
      document.body.classList.remove("bottom-collapsed");
    }

    if (editor) editor.layout(); // Relayout editor
  }

  function onMouseUp() {
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("mouseup", onMouseUp);
    saveState(); // Save the new height
  }
}

function bindEvents() {
  $("geminiKeyInput").value = loadGeminiKey();

  
  document.querySelectorAll(".activity[data-view]").forEach(function(btn) {
    btn.addEventListener("click", function() { switchView(btn.dataset.view); });
  });

  $("aiToggleBtn").addEventListener("click", toggleAiPanel);
  $("closeAiBtn").addEventListener("click", toggleAiPanel);
  $("newChatBtn").addEventListener("click", clearAiChat);
  $("saveGeminiKeyBtn").addEventListener("click", function() {
    saveGeminiKey($("geminiKeyInput").value.trim());
    addAiMessage("assistant", "Gemini API key saved locally.");
  });
  $("attachActiveFileBtn").addEventListener("click", attachActiveFile);
  $("sendAiBtn").addEventListener("click", sendAiPrompt);
  $("keepAiChangesBtn").addEventListener("click", keepAiChanges);
  $("rejectAiChangesBtn").addEventListener("click", rejectAiChanges);
  $("aiPromptInput").addEventListener("keydown", function(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      sendAiPrompt();
    }
  });

  
  document.querySelectorAll(".menu button[data-menu]").forEach(function(btn) {
    btn.addEventListener("click", function() { showMainMenu(btn.dataset.menu, btn); });
  });

  
  document.querySelectorAll(".panel-tabs button").forEach(function(btn) {
    if (btn.dataset.panel) {
      btn.addEventListener("click", function() { switchBottomPanel(btn.dataset.panel); });
    }
  });

  $("newTerminalBtn").addEventListener("click", newTerminal);
  $("toggleTerminalBtn").addEventListener("click", toggleBottomPanel);
  $("closePanelBtn").addEventListener("click", closeBottomPanel);

  
  $("newFileBtn").addEventListener("click",   function() { askNewFile("/"); });
  $("newFolderBtn").addEventListener("click", function() { askNewFolder("/"); });

  
  $("searchInput").addEventListener("input", renderSearch);

  
  $("themeButton").addEventListener("click", toggleTheme);

  
  $("wrapBtn").addEventListener("click",   toggleWordWrap);
  $("tabSizeBtn").addEventListener("click", changeTabSize);

  
  $("findNext").addEventListener("click",  function() { findNext(false); });
  $("findPrev").addEventListener("click",  function() { findNext(true); });
  $("replaceOne").addEventListener("click", replaceOne);
  $("replaceAll").addEventListener("click", replaceAll);
  $("closeFind").addEventListener("click", function() { $("findBox").classList.remove("show"); });

  
  $("paletteInput").addEventListener("input", renderPalette);
  $("paletteInput").addEventListener("keydown", function(e) {
    if (e.key === "Enter") {
      var first = $("paletteList").querySelector(".palette-row");
      if (first) runCommand(Number(first.dataset.index));
    }
  });

  
  $("dialogCancel").addEventListener("click", function() { closeDialog(false); });
  $("dialogOk").addEventListener("click",     function() { closeDialog(true); });
  $("dialogInput").addEventListener("keydown", function(e) {
    if (e.key === "Enter") closeDialog(true);
  });

  
  document.addEventListener("click", function(e) {
    if (!e.target.closest(".dropdown") &&
        !e.target.closest(".context-menu") &&
        !e.target.closest(".menu")) {
      hideMenus();
    }
  });

  
  document.addEventListener("keydown", function(e) {
    if (e.key === "Escape") {
      hideMenus();
      $("findBox").classList.remove("show");
      $("palette").classList.remove("show");
      $("dialogBackdrop").classList.remove("show");
    }
  });

  
  window.addEventListener("resize", function() {
    if (editor) editor.layout();
  });
}

document.addEventListener("DOMContentLoaded", startMonaco);
