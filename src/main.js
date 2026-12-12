const { app, BrowserWindow, ipcMain, dialog, shell, Notification } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

let mainWindow;
let updateInstallTimer;
const isDev = !app.isPackaged;
const dataFile = () => path.join(app.getPath('userData'), 'library.json');

function readLibrary() {
  try { return JSON.parse(fs.readFileSync(dataFile(), 'utf8')); }
  catch { return { games: [], downloads: [] }; }
}
function writeLibrary(data) {
  fs.mkdirSync(path.dirname(dataFile()), { recursive: true });
  fs.writeFileSync(dataFile(), JSON.stringify(data, null, 2));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480, height: 940, minWidth: 1080, minHeight: 720,
    backgroundColor: '#160d1d',
    title: 'Nexora',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });
  mainWindow.on('maximize', () => {
    if (!mainWindow.isDestroyed()) mainWindow.webContents.send('app:window-state', { maximized: true });
  });
  mainWindow.on('unmaximize', () => {
    if (!mainWindow.isDestroyed()) mainWindow.webContents.send('app:window-state', { maximized: false });
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(() => {
  ipcMain.handle('library:get', () => readLibrary());
  ipcMain.handle('game:add', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose a game executable', properties: ['openFile'],
      filters: [{ name: 'Windows applications', extensions: ['exe'] }]
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const filePath = result.filePaths[0];
    const data = readLibrary();
    const existing = data.games.find(g => g.path.toLowerCase() === filePath.toLowerCase());
    if (existing) return existing;
    const game = { id: Date.now().toString(), name: path.basename(filePath, '.exe').replace(/[._-]/g, ' '), path: filePath, addedAt: new Date().toISOString(), hours: 0 };
    data.games.push(game); writeLibrary(data); return game;
  });
  ipcMain.handle('game:remove', (_, id) => {
    const data = readLibrary(); data.games = data.games.filter(g => g.id !== id); writeLibrary(data); return data;
  });
  ipcMain.handle('game:launch', async (_, id) => {
    const game = readLibrary().games.find(g => g.id === id);
    if (!game) return { ok: false, error: 'Game not found in your library.' };
    if (!fs.existsSync(game.path)) return { ok: false, error: 'The game file could not be found. Remove it and add it again.' };
    try {
      const child = spawn(game.path, [], { cwd: path.dirname(game.path), detached: true, stdio: 'ignore' });
      child.unref(); return { ok: true };
    } catch (error) { return { ok: false, error: error.message }; }
  });
  ipcMain.handle('app:open-folder', async () => shell.openPath(app.getPath('userData')));
  ipcMain.handle('app:window-minimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
    return true;
  });
  ipcMain.handle('app:window-toggle-maximize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
    return mainWindow.isMaximized();
  });
  ipcMain.handle('app:window-toggle-fullscreen', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return { fullscreen: false };
    mainWindow.setFullScreen(!mainWindow.isFullScreen());
    return { fullscreen: mainWindow.isFullScreen() };
  });
  ipcMain.handle('app:window-close', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
    return true;
  });
  ipcMain.handle('app:window-get-state', () => ({
    maximized: Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isMaximized()),
    fullscreen: Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen())
  }));
  ipcMain.handle('app:check-updates', async () => {
    if (isDev) return { ok: false, message: 'Updates are checked in the installed Windows app.' };
    try { await autoUpdater.checkForUpdates(); return { ok: true }; }
    catch (error) { return { ok: false, message: error.message }; }
  });
  ipcMain.handle('app:open-external', (_, url) => {
    if (typeof url === 'string' && /^https:\/\//i.test(url)) return shell.openExternal(url);
  });
  createWindow();

  // Production builds are published as GitHub Releases by the Windows workflow.
  // electron-updater downloads updates in the background and installs after notifying the user.
  if (!isDev) {
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('checking-for-update', () => console.log('[Nexora] Checking for updates…'));
    autoUpdater.on('update-available', info => {
      console.log('[Nexora] Update available:', info.version);
      if (Notification.isSupported()) {
        new Notification({ title: 'Nexora update found', body: 'A new version is downloading in the background.' }).show();
      }
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('app:update-status', { type: 'available', version: info.version });
    });
    autoUpdater.on('update-not-available', info => console.log('[Nexora] Already up to date:', info.version));
    autoUpdater.on('download-progress', progress => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('app:update-status', { type: 'progress', percent: Math.round(progress.percent) });
    });
    autoUpdater.on('update-downloaded', info => {
      const version = info.version;
      if (Notification.isSupported()) {
        const notice = new Notification({ title: 'Nexora updated', body: `Version ${version} is ready. Nexora will restart to finish updating.` });
        notice.show();
      }
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('app:update-status', { type: 'downloaded', version });
      // Give the in-app and Windows notifications time to appear before restarting.
      updateInstallTimer = setTimeout(() => autoUpdater.quitAndInstall(false, true), 7000);
    });
    autoUpdater.on('error', error => {
      console.error('[Nexora] Auto-update error:', error);
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('app:update-status', { type: 'error' });
    });
    setTimeout(() => autoUpdater.checkForUpdates().catch(error => console.error('[Nexora] Update check failed:', error)), 5000);
    setInterval(() => autoUpdater.checkForUpdates().catch(error => console.error('[Nexora] Update check failed:', error)), 4 * 60 * 60 * 1000);
  }

  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
