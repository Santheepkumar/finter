# Finter - User & Installation Guide

Finter is a fast, lightweight, keyboard-driven folder search utility built with Electron.js. It operates from the macOS Menu Bar and Dock, offering search and custom shell execution capabilities.

---

## 🚀 Getting Started

### Prerequisites
Make sure you have [Node.js](https://nodejs.org) (v18 or higher) installed on your system.

### Development Setup
1. Clone or navigate to the project directory:
   ```bash
   cd /Users/santheep/Desktop/sandbox/macff
   ```
2. Install npm dependencies (Electron, electron-builder):
   ```bash
   npm install
   ```
3. Boot the application in development mode:
   ```bash
   npm start
   ```

---

## 📦 Building Standalone Distribution (DMG)

Finter is configured with `electron-builder` to pack a production-ready macOS DMG disk image.

To build the standalone installer:
```bash
npm run dist
```
Once the build completes:
* The generated macOS bundle (`Finter.app`) and installer (`Finter.dmg`) will be placed in the newly created `dist/` directory in the root of the project.
* The installer automatically supports drag-and-drop registration to your `/Applications` directory.

---

## ⌨️ Operation & Shortcuts

Finter is designed for a **zero-mouse** keyboard workflow.

### 1. Global Activation
* **Toggle Search Window**: Press **`Option+Space`** (or your custom recorded shortcut) from anywhere on your Mac to show or hide the search bar.

### 2. Search Screen Navigation
* <kbd>↑</kbd> / <kbd>↓</kbd>: Scroll through the top 50 indexed folder results.
* <kbd>⏎ (Enter)</kbd>: Trigger the **Actions Overlay** for the highlighted folder.
* <kbd>Tab</kbd> / <kbd>⌘ K</kbd>: Trigger the **Actions Overlay** (alternative shortcut).
* <kbd>⌘ ,</kbd>: Toggle the slide-out **Settings Panel**.
* <kbd>Esc</kbd>: Instantly hide Finter.

### 3. Actions Drawer Selection
When you click or press Enter on a folder, you will be prompted with options on how to open it:
* <kbd>↑</kbd> / <kbd>↓</kbd>: Navigate through applications (Finder, Terminal, VS Code, etc.).
* <kbd>1</kbd> - <kbd>9</kbd>: Press the corresponding number badge to launch that application instantly.
* <kbd>⏎ (Enter)</kbd>: Open the folder using the selected application.
* <kbd>Esc</kbd>: Return back to search inputs.

---

## ⚙️ Configuration & Customization

Finter saves preferences in `~/Library/Application Support/Finter/config.json`. You can modify these properties directly in the GUI using the **Settings Sheet** (<kbd>⌘ ,</kbd>):

### 1. Global Shortcut
Click inside the hotkey input and press your key combination. Finter records physical keypresses, meaning it is compatible with layout shifts and prevents Option-modifier key overrides.

### 2. Search Paths
Add directories (e.g. `~/Projects`, `~/Desktop`) using the native macOS Folder Picker. Finter scans these root trees recursively.

### 3. Search Depth (Levels)
Sets the maximum recursion depth limit when indexing folders:
* **Shallow (1 - 2)**: Scans parent workspace directories quickly.
* **Deep (3 - 5)**: Traverses deeper directory branches (takes longer).

### 4. Ignored Folders
A comma-separated list of folder names to completely skip during crawler indexing (e.g., `node_modules, .git, Library, dist`).

### 5. App Suggestions (Actions)
Configure which apps appear in the choice list when opening a folder:
* **Set Default (⭐)**: Choose which app runs first if you want to bypass the overlay choice.
* **Custom Shell Commands**: Add any app on your system by providing its launch template. The path of the folder is substituted into the `{path}` placeholder:
  * *Cursor*: `open -a Cursor "{path}"`
  * *Sublime Text*: `open -a "Sublime Text" "{path}"`
  * *iTerm 2*: `open -a iTerm "{path}"`
