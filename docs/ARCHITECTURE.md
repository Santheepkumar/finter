# Finter - Technical Architecture

This document describes the internal modules, file dependencies, concurrency controls, and layout systems of the Finter folder finder utility.

---

## 🏗️ System Architecture Overview

Finter is designed as a lightweight background daemon process implementing a secure, isolated IPC (Inter-Process Communication) bridge between the Electron main thread and a sandboxed browser layout page.

```mermaid
graph TD
    subgraph main_process ["Main Process (Node.js runtime)"]
        M[main.js] -->|Window Manager| W[BrowserWindow]
        M -->|Tray Manager| T[Menu Bar Status Tray]
        M -->|Global Hotkeys| G[globalShortcut]
        M -->|Folder Crawler| C[runCrawl]
    end
    
    subgraph preload_bridge ["Context Bridge"]
        P[preload.js]
    end
    
    subgraph renderer_process ["Renderer Process (HTML5 runtime)"]
        R[renderer.js] -->|Fuzzy Filter| F[Search Index]
        R -->|Canvas Generator| TR[trayTemplate.png]
        R -->|Layout rendering| DOM[index.html & styles.css]
    end

    W -.->|Secure Bridge API| P
    P -.->|Exposes finter Object| R
    R -->|Crawl request| P -->|IPC Invoke| M
    M -->|Crawl results| P -->|IPC Resolve| R
    R -->|Save config| P -->|IPC Invoke| M
```

---

## 📁 Module Split & Responsibilities

### 1. Main Process (`main.js`)
* **Window Lifecycle**: Constructs a borderless, transparent `BrowserWindow` with rounded corners. Listens to the `blur` event to hide the search window automatically when users click away.
* **Cursor-relative Centering**: Grabs the active mouse coordinates on toggle, resolves the display containing the cursor, and centers the search window relative to that monitor.
* **Global Shortcut Register**: Connects key accelerator combinations with window toggle hooks. Includes try/catch blocks that gracefully fall back to the default `Alt+Space` if custom configs contain invalid character strings.
* **Menu Bar Status Tray**: Leverages the Electron `Tray` API to mount a status item in the macOS Menu bar. Updates the icon dynamically using `nativeImage` to bypass system-level path caching.
* **Shell Executor**: Runs customized terminal triggers (e.g. `open -a Terminal "/path"`) by sanitizing quotes and slashes inside `child_process.exec`.

### 2. Preload Security Bridge (`preload.js`)
* Implements `contextBridge` to expose a restricted, safe set of native bindings (`window.finter`) to the renderer process.
* **Bypasses Full Node Exposure**: Keeps `nodeIntegration: false` and `contextIsolation: true` to prevent shell injection vectors inside the browser DOM.

### 3. Front-End Layout & Styles (`index.html` & `styles.css`)
* **Raycast styling**: Avoids heavy utility frameworks (like Tailwind) to minimize startup render frames. Uses custom CSS properties to handle dark and light palettes.
* **Glassmorphism**: Leverages `-webkit-backdrop-filter: blur(28px) saturate(210%)` on the base window container to render a premium frosted glass background.
* **Layout Grid**: Splits item columns into left segments (Icon, Title, truncated subpath) and right segments (Category label) to match classic search overlays.

### 4. Fuzzy Matcher & Control Logic (`renderer.js`)
* **Proximity-Based Scoring Matcher**: Sorts search queries in linear time ($O(N)$) against the cached folder database by calculating item weights:
  1. **Exact string matches**: Score = 100
  2. **Prefix starts-with matches**: Score = 80 - index offset
  3. **Substring matches**: Score = 50 - index offset
  4. **Path-level matches**: Score = 20
* **Vector Canvas Generator**: Renders a custom 22x22 monochrome search-folder tray icon using the HTML5 Canvas API and exports it as a base64 PNG data URL. This generates the template status icon without adding extra local folder dependencies.

---

## ⚡ Concurrency-Controlled Crawler Indexer

To prevent Finter from exhausting system file descriptors (EMFILE errors) or choking the CPU when scanning large user workspaces, directory indexing is handled by a worker pool queue processor:

```javascript
async function runCrawl(searchPaths, maxDepth, ignoredFolders) {
  // ... Queue initialization ...
  let activeWorkers = 0;
  const CONCURRENCY = 50; // Active file descriptor limit
  
  return new Promise((resolve) => {
    function processNext() {
      // 1. Drains the search queue only when all active reads finish
      if (queue.length === 0 && activeWorkers === 0) {
        resolve(results);
        return;
      }
      
      // 2. Throttle concurrent readdir operations
      while (queue.length > 0 && activeWorkers < CONCURRENCY) {
        const task = queue.shift();
        activeWorkers++;
        
        fs.promises.readdir(task.path, { withFileTypes: true })
          .then((entries) => {
             // ... Traverse subfolders and push back to queue if depth < maxDepth ...
          })
          .finally(() => {
            activeWorkers--;
            processNext(); // 3. Recurse worker trigger
          });
      }
    }
    processNext();
  });
}
```

---

## 🎨 Theme Architecture (CSS Variables)

The theme switcher uses CSS Custom Properties to toggle modes without modifying the HTML structure. Adding the class `.light-theme` to `document.body` overrides colors dynamically:

| CSS Variable | Dark Mode (Default) | Light Mode |
| :--- | :--- | :--- |
| `--bg-app` | Warm radial charcoal `#1e1b1a` | Off-white radial gray `#f7f7f7` |
| `--bg-item-selected` | Transparent alpha white `0.075` | Transparent alpha black `0.07` |
| `--text-main` | Light gray `#f3f4f6` | Dark gray `#1c1c1e` |
| `--shadow-lg` | Inset border `rgba(255,255,255,0.08)` | Inset border `rgba(255,255,255,0.6)` |
| `--accent-color` | White `#ffffff` | Black `#000000` |
