const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

let mainWindow;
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
    backgroundColor: '#f9dfe0',
    title: 'Nexora',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#571e2b', symbolColor: '#f7dce0', height: 42 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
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
  ipcMain.handle('app:open-external', (_, url) => {
    if (typeof url === 'string' && /^https:\/\//i.test(url)) return shell.openExternal(url);
  });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
