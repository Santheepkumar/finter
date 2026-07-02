const { app, BrowserWindow, globalShortcut, ipcMain, dialog, screen, Tray, Menu, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

let win = null;
let tray = null;
const configPath = path.join(app.getPath('userData'), 'config.json');

// Keep dock icon visible on macOS

function loadConfig() {
  try {
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf8'));
    }
  } catch (e) {
    console.error('Failed to load config', e);
  }
  return null;
}

function saveConfig(config) {
  try {
    const dir = path.dirname(configPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    
    if (config === null) {
      if (fs.existsSync(configPath)) {
        fs.unlinkSync(configPath);
      }
      globalShortcut.unregisterAll();
      registerShortcut('Alt+Space');
    } else {
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
      if (config.shortcut) {
        registerShortcut(config.shortcut);
      }
    }
    return { success: true };
  } catch (e) {
    console.error('Failed to save config', e);
    return { success: false, error: e.message };
  }
}

function registerShortcut(shortcutStr) {
  globalShortcut.unregisterAll();
  if (!shortcutStr) return false;
  
  try {
    const ret = globalShortcut.register(shortcutStr, () => {
      toggleWindow();
    });
    if (!ret) {
      console.error(`Shortcut registration failed for: ${shortcutStr}`);
      if (shortcutStr !== 'Alt+Space') {
        console.log('Falling back to default shortcut: Alt+Space');
        return registerShortcut('Alt+Space');
      }
      return false;
    }
    return true;
  } catch (e) {
    console.error(`Error registering shortcut: ${shortcutStr}`, e);
    if (shortcutStr !== 'Alt+Space') {
      console.log('Falling back to default shortcut: Alt+Space due to error');
      return registerShortcut('Alt+Space');
    }
    return false;
  }
}

function toggleWindow() {
  if (!win) return;
  
  if (win.isVisible()) {
    win.hide();
  } else {
    // Position window on the display containing the cursor
    const mousePoint = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(mousePoint);
    const bounds = display.bounds;
    
    const winWidth = win.getSize()[0];
    const winHeight = win.getSize()[1];
    
    const x = Math.round(bounds.x + (bounds.width - winWidth) / 2);
    // Align window slightly above vertical center for premium UI look
    const y = Math.round(bounds.y + (bounds.height - winHeight) / 3.5);
    
    win.setPosition(x, y);
    win.show();
    win.focus();
    win.webContents.send('window-shown');
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 680,
    height: 480,
    frame: false,
    transparent: true,
    show: false,
    skipTaskbar: false,
    resizable: false,
    hasShadow: true,
    icon: path.join(__dirname, 'icon.png'),
    visualEffectState: 'active',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.loadFile('index.html');

  // Hide the window when it loses focus
  win.on('blur', () => {
    if (win) win.hide();
  });

  win.on('closed', () => {
    win = null;
  });

  // Set window level to main-menu / floating to sit above fullscreen apps
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setAlwaysOnTop(true, 'screen-saver');

  win.once('ready-to-show', () => {
    toggleWindow();
  });
}

// App lifecycle
app.whenReady().then(() => {
  if (process.platform === 'darwin') {
    try {
      app.dock.setIcon(path.join(__dirname, 'icon.png'));
    } catch (e) {
      console.error('Failed to set dock icon', e);
    }
  }

  createWindow();
  createTray();

  // Load existing config and register shortcut
  const config = loadConfig();
  if (config && config.shortcut) {
    registerShortcut(config.shortcut);
  } else {
    // Register fallback shortcut for onboarding if no config exists
    registerShortcut('Alt+Space');
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// IPC handlers
ipcMain.handle('get-config', () => {
  return loadConfig();
});

ipcMain.handle('save-config', (event, config) => {
  return saveConfig(config);
});

ipcMain.handle('select-directories', async () => {
  if (!win) return [];
  const result = await dialog.showOpenDialog(win, {
    properties: ['openDirectory', 'multiSelections', 'createDirectory']
  });
  return result.canceled ? [] : result.filePaths;
});

ipcMain.handle('execute-action', async (event, command, folderPath) => {
  // Shell escape: escape double quotes and backslashes
  const escapedPath = folderPath.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const formattedCommand = command.replace(/{path}/g, escapedPath);
  
  return new Promise((resolve) => {
    exec(formattedCommand, (error, stdout, stderr) => {
      if (error) {
        console.error(`Execution error: ${error.message}`);
        resolve({ success: false, error: error.message });
      } else {
        resolve({ success: true, stdout, stderr });
      }
    });
  });
});

ipcMain.handle('hide-window', () => {
  if (win) win.hide();
});

async function runCrawl(searchPaths, maxDepth, ignoredFolders) {
  const results = [];
  const ignoredSet = new Set(ignoredFolders || []);
  const queue = [];
  
  for (const rootPath of searchPaths) {
    try {
      if (fs.existsSync(rootPath)) {
        queue.push({ path: rootPath, depth: 1 });
      }
    } catch (e) {
      console.error(`Error checking path: ${rootPath}`, e);
    }
  }
  
  if (queue.length === 0) return results;
  
  let activeWorkers = 0;
  const CONCURRENCY = 50;
  
  return new Promise((resolve) => {
    function processNext() {
      if (queue.length === 0 && activeWorkers === 0) {
        resolve(results);
        return;
      }
      
      while (queue.length > 0 && activeWorkers < CONCURRENCY) {
        const task = queue.shift();
        if (!task || task.depth > maxDepth) continue;
        
        activeWorkers++;
        fs.promises.readdir(task.path, { withFileTypes: true })
          .then((entries) => {
            for (const entry of entries) {
              if (entry.isDirectory()) {
                if (ignoredSet.has(entry.name) || entry.name.startsWith('.')) continue;
                
                const fullPath = path.join(task.path, entry.name);
                results.push({ name: entry.name, path: fullPath });
                
                if (task.depth < maxDepth) {
                  queue.push({ path: fullPath, depth: task.depth + 1 });
                }
              }
            }
          })
          .catch((err) => {
            // Ignore read errors (locked, permissions, etc.)
          })
          .finally(() => {
            activeWorkers--;
            processNext();
          });
      }
    }
    
    processNext();
  });
}

ipcMain.handle('crawl-directories', async (event, searchPaths, maxDepth, ignoredFolders) => {
  return await runCrawl(searchPaths, maxDepth, ignoredFolders);
});

function createTray() {
  const trayIconPath = path.join(__dirname, 'trayTemplate.png');
  if (!fs.existsSync(trayIconPath)) {
    console.log('Tray icon not generated yet, waiting...');
    return;
  }
  
  // Force Electron to reload the image from disk to prevent caching issues
  const image = nativeImage.createFromPath(trayIconPath);
  
  if (tray) {
    tray.setImage(image);
    tray.setPressedImage(image);
    return;
  }
  
  tray = new Tray(image);
  tray.setPressedImage(image);
  
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Toggle Finter', click: () => { toggleWindow(); } },
    { label: 'Settings', click: () => {
      if (!win) return;
      if (!win.isVisible()) {
        toggleWindow();
      }
      setTimeout(() => {
        if (win) win.webContents.send('open-settings');
      }, 100);
    } },
    { type: 'separator' },
    { label: 'Quit Finter', click: () => { app.quit(); } }
  ]);
  
  tray.setToolTip('Finter Folder Finder');
  tray.setContextMenu(contextMenu);
  
  tray.on('click', () => {
    toggleWindow();
  });
}

ipcMain.handle('save-tray-icon', async (event, dataUrl) => {
  try {
    const base64Data = dataUrl.replace(/^data:image\/png;base64,/, "");
    const iconPath = path.join(__dirname, 'trayTemplate.png');
    fs.writeFileSync(iconPath, base64Data, 'base64');
    
    // Initialize tray
    createTray();
    return { success: true };
  } catch (err) {
    console.error('Failed to save tray icon', err);
    return { success: false, error: err.message };
  }
});

const KNOWN_APPS = [
  { id: 'finder', name: 'Finder', path: '/System/Library/CoreServices/Finder.app', command: 'open "{path}"', default: true },
  { id: 'terminal', name: 'Terminal', path: '/System/Applications/Utilities/Terminal.app', command: 'open -a Terminal "{path}"', default: false },
  { id: 'iterm', name: 'iTerm 2', path: '/Applications/iTerm.app', command: 'open -a iTerm "{path}"', default: false },
  { id: 'vscode', name: 'VS Code', path: '/Applications/Visual Studio Code.app', command: 'open -a "Visual Studio Code" "{path}"', default: false },
  { id: 'cursor', name: 'Cursor', path: '/Applications/Cursor.app', command: 'open -a Cursor "{path}"', default: false },
  { id: 'sublime', name: 'Sublime Text', path: '/Applications/Sublime Text.app', command: 'open -a "Sublime Text" "{path}"', default: false },
  { id: 'webstorm', name: 'WebStorm', path: '/Applications/WebStorm.app', command: 'open -a WebStorm "{path}"', default: false },
  { id: 'intellij', name: 'IntelliJ IDEA', path: '/Applications/IntelliJ IDEA.app', command: 'open -a "IntelliJ IDEA" "{path}"', default: false }
];

function detectInstalledApps() {
  const installed = [];
  const homeDir = app.getPath('home');
  for (const appInfo of KNOWN_APPS) {
    if (appInfo.id === 'finder' || appInfo.id === 'terminal') {
      installed.push({ id: appInfo.id, name: appInfo.name, command: appInfo.command, default: appInfo.default });
      continue;
    }
    
    const systemPath = appInfo.path;
    const userPath = path.join(homeDir, 'Applications', path.basename(appInfo.path));
    
    if (fs.existsSync(systemPath) || fs.existsSync(userPath)) {
      installed.push({ id: appInfo.id, name: appInfo.name, command: appInfo.command, default: appInfo.default });
    }
  }
  return installed;
}

ipcMain.handle('detect-apps', () => {
  return detectInstalledApps();
});
