const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nexora', {
  getLibrary: () => ipcRenderer.invoke('library:get'),
  addGame: () => ipcRenderer.invoke('game:add'),
  removeGame: id => ipcRenderer.invoke('game:remove', id),
  launchGame: id => ipcRenderer.invoke('game:launch', id),
  openDataFolder: () => ipcRenderer.invoke('app:open-folder'),
  minimizeWindow: () => ipcRenderer.invoke('app:window-minimize'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('app:window-toggle-maximize'),
  toggleFullscreen: () => ipcRenderer.invoke('app:window-toggle-fullscreen'),
  closeWindow: () => ipcRenderer.invoke('app:window-close'),
  getWindowState: () => ipcRenderer.invoke('app:window-get-state'),
  onWindowStateChange: callback => ipcRenderer.on('app:window-state', (_, state) => callback(state)),
  checkForUpdates: () => ipcRenderer.invoke('app:check-updates'),
  onUpdateStatus: callback => ipcRenderer.on('app:update-status', (_, status) => callback(status)),
  openExternal: url => ipcRenderer.invoke('app:open-external', url)
});
