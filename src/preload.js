const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nexora', {
  getLibrary: () => ipcRenderer.invoke('library:get'),
  addGame: () => ipcRenderer.invoke('game:add'),
  removeGame: id => ipcRenderer.invoke('game:remove', id),
  launchGame: id => ipcRenderer.invoke('game:launch', id),
  openDataFolder: () => ipcRenderer.invoke('app:open-folder'),
  openExternal: url => ipcRenderer.invoke('app:open-external', url)
});
