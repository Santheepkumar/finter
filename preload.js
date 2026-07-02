const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('finter', {
  getConfig: () => ipcRenderer.invoke('get-config'),
  saveConfig: (config) => ipcRenderer.invoke('save-config', config),
  selectDirectories: () => ipcRenderer.invoke('select-directories'),
  executeAction: (command, folderPath) => ipcRenderer.invoke('execute-action', command, folderPath),
  crawlDirectories: (paths, depth, ignored) => ipcRenderer.invoke('crawl-directories', paths, depth, ignored),
  hideWindow: () => ipcRenderer.invoke('hide-window'),
  onWindowShown: (callback) => ipcRenderer.on('window-shown', (_, val) => callback(val)),
  saveTrayIcon: (dataUrl) => ipcRenderer.invoke('save-tray-icon', dataUrl),
  onOpenSettings: (callback) => ipcRenderer.on('open-settings', callback),
  detectApps: () => ipcRenderer.invoke('detect-apps'),
  isMac: () => process.platform === 'darwin'
});
