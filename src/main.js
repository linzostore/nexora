const { app, BrowserWindow, ipcMain, dialog, shell, Notification } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const fs = require('fs');
const { spawn, execFile } = require('child_process');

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


function canonicalPath(value) { return String(value || '').replace(/[\\/]+$/, '').toLowerCase(); }
function gameKey(game) { return game.launcherId ? String(game.launcherId).toLowerCase() : canonicalPath(game.path || game.launchTarget || game.name); }
function parseSteamLibraries() {
  const roots = [];
  const base = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
  const vdf = path.join(base, 'Steam', 'steamapps', 'libraryfolders.vdf');
  roots.push(path.join(base, 'Steam'));
  try {
    const text = fs.readFileSync(vdf, 'utf8');
    for (const match of text.matchAll(/"path"\s*"([^"]+)"/g)) roots.push(match[1].replace(/\\\\/g, '\\'));
    for (const match of text.matchAll(/"\d+"\s*"([A-Z]:\\\\[^\"]+)"/g)) roots.push(match[1].replace(/\\\\/g, '\\'));
  } catch {}
  return [...new Set(roots)];
}
function scanSteam(found) {
  for (const library of parseSteamLibraries()) {
    const apps = path.join(library, 'steamapps');
    let files = [];
    try { files = fs.readdirSync(apps).filter(name => /^appmanifest_\d+\.acf$/i.test(name)); } catch { continue; }
    for (const file of files) {
      try {
        const text = fs.readFileSync(path.join(apps, file), 'utf8');
        const id = (text.match(/"appid"\s*"(\d+)"/i) || [])[1];
        const name = (text.match(/"name"\s*"([^"]+)"/i) || [])[1];
        const folder = (text.match(/"installdir"\s*"([^"]+)"/i) || [])[1];
        if (!id || !name || !folder) continue;
        const installPath = path.join(apps, 'common', folder);
        if (!fs.existsSync(installPath)) continue;
        found.push({ name, source: 'Steam', launcherId: 'steam:' + id, launchTarget: 'steam://rungameid/' + id, path: installPath });
      } catch {}
    }
  }
}
function scanEpic(found) {
  const root = path.join(process.env.PROGRAMDATA || 'C:\\ProgramData', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests');
  let files = [];
  try { files = fs.readdirSync(root).filter(name => name.toLowerCase().endsWith('.item')); } catch { return; }
  for (const file of files) {
    try {
      const item = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
      if (!item.InstallLocation || !fs.existsSync(item.InstallLocation)) continue;
      const exe = item.LaunchExecutable ? path.resolve(item.InstallLocation, item.LaunchExecutable) : '';
      found.push({ name: item.DisplayName || item.AppName || path.basename(item.InstallLocation), source: 'Epic Games', launcherId: 'epic:' + (item.AppName || file), path: exe && fs.existsSync(exe) ? exe : item.InstallLocation, launchTarget: item.AppName ? 'com.epicgames.launcher://apps/' + encodeURIComponent(item.AppName) + '?action=launch&silent=true' : '' });
    } catch {}
  }
}
function scanXbox(found) {
  if (process.platform !== 'win32') return;
  try {
    const { execFileSync } = require('child_process');
    const raw = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Get-StartApps | Select-Object Name,AppID | ConvertTo-Json -Compress'], { windowsHide: true, timeout: 12000, maxBuffer: 2 * 1024 * 1024 }).toString();
    const apps = JSON.parse(raw || '[]');
    for (const appEntry of (Array.isArray(apps) ? apps : [apps])) {
      const name = String(appEntry.Name || '');
      const appId = String(appEntry.AppID || '');
      if (!appId || !/(xbox|game pass|minecraft|forza|halo|gaming)/i.test(name)) continue;
      found.push({ name, source: 'Xbox / Microsoft', launcherId: 'xbox:' + appId, path: '', launchTarget: 'shell:AppsFolder\\' + appId });
    }
  } catch (error) { console.warn('[Nexora] Xbox app discovery unavailable:', error.message); }
}
function scanCustomFolders(folders, found) {
  const visited = new Set();
  const walk = (dir, depth) => {
    const key = canonicalPath(dir);
    if (visited.has(key) || depth > 3) return;
    visited.add(key);
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isFile() && /\.exe$/i.test(entry.name)) {
        found.push({ name: path.basename(entry.name, '.exe').replace(/[._-]/g, ' '), source: 'Custom folder', launcherId: '', path: full, launchTarget: full });
      } else if (entry.isDirectory() && !/^(redist|redistributable|easyanticheat|battleye|crashreport|support|__redist)$/i.test(entry.name)) walk(full, depth + 1);
    }
  };
  for (const folder of folders) walk(folder, 0);
}
function uniqueCandidates(candidates, library) {
  const known = new Set((library.games || []).map(gameKey));
  const output = new Map();
  for (const candidate of candidates) {
    const key = gameKey(candidate);
    if (!key || known.has(key) || output.has(key)) continue;
    output.set(key, { ...candidate, id: 'detected-' + Buffer.from(key).toString('hex').slice(0, 24) });
  }
  return [...output.values()];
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

  ipcMain.handle('playstore:emulator-status', () => {
    if (process.platform !== 'win32') return { supported: false, found: [] };
    const roots = [
      process.env['PROGRAMFILES'] || 'C:\\Program Files',
      process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)',
      process.env.LOCALAPPDATA || ''
    ].filter(Boolean);
    const candidates = [
      { name: 'BlueStacks 5', paths: roots.flatMap(root => [path.join(root, 'BlueStacks_nxt', 'HD-Player.exe'), path.join(root, 'BlueStacks', 'HD-Player.exe')]), args: ['--instance', 'Pie64'] },
      { name: 'LDPlayer', paths: roots.flatMap(root => [path.join(root, 'LDPlayer9', 'dnplayer.exe'), path.join(root, 'LDPlayer', 'dnplayer.exe')]), args: [] },
      { name: 'MEmu', paths: roots.map(root => path.join(root, 'Microvirt', 'MEmu', 'MEmu.exe')), args: [] },
      { name: 'NoxPlayer', paths: roots.map(root => path.join(root, 'Nox', 'bin', 'Nox.exe')), args: [] }
    ];
    const found = candidates.map(item => ({ name: item.name, executable: item.paths.find(file => fs.existsSync(file)), args: item.args })).filter(item => item.executable);
    return { supported: true, found: found.map(({ name }) => ({ name })) };
  });

  ipcMain.handle('playstore:search-games', async (_, rawQuery) => {
    const query = String(rawQuery || '').trim().slice(0, 100);
    if (!query) return { ok: false, error: 'Enter a game name to search.' };
    if (process.platform !== 'win32') return { ok: false, error: 'Play Store emulator search is supported on Windows.' };
    const roots = [process.env['PROGRAMFILES'] || 'C:\\Program Files', process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', process.env.LOCALAPPDATA || ''].filter(Boolean);
    const adbCandidates = roots.flatMap(root => [
      path.join(root, 'BlueStacks_nxt', 'HD-Adb.exe'),
      path.join(root, 'BlueStacks', 'HD-Adb.exe'),
      path.join(root, 'LDPlayer9', 'adb.exe'),
      path.join(root, 'LDPlayer', 'adb.exe'),
      path.join(root, 'Microvirt', 'MEmu', 'adb.exe'),
      path.join(root, 'Nox', 'bin', 'adb.exe')
    ]);
    const adb = adbCandidates.find(file => fs.existsSync(file));
    if (!adb) return { ok: false, error: 'Could not find emulator ADB. Install or repair your Android emulator, then restart Nexora.' };
    const run = (args) => new Promise((resolve, reject) => execFile(adb, args, { windowsHide: true, timeout: 12000 }, (error, stdout) => error ? reject(error) : resolve(stdout)));
    try {
      const devices = await run(['devices']);
      const device = devices.split(/\r?\n/).find(line => /^emulator-\d+\s+device$/.test(line.trim()) || /^127\.0\.0\.1:\d+\s+device$/.test(line.trim()));
      if (!device) return { ok: false, error: 'No running Android emulator found. Launch your emulator first, then search again.' };
      const serial = device.trim().split(/\s+/)[0];
      const uri = 'market://search?q=' + encodeURIComponent(query);
      await run(['-s', serial, 'shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', uri]);
      return { ok: true, query };
    } catch (error) { return { ok: false, error: 'Could not open Play Store search. Make sure the emulator is running and Google Play is available.' }; }
  });

  ipcMain.handle('playstore:launch-emulator', async (_, requestedName) => {
    if (process.platform !== 'win32') return { ok: false, error: 'Android emulators are supported from Nexora on Windows.' };
    const roots = [process.env['PROGRAMFILES'] || 'C:\\Program Files', process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', process.env.LOCALAPPDATA || ''].filter(Boolean);
    const candidates = [
      { name: 'BlueStacks 5', paths: roots.flatMap(root => [path.join(root, 'BlueStacks_nxt', 'HD-Player.exe'), path.join(root, 'BlueStacks', 'HD-Player.exe')]), args: [] },
      { name: 'LDPlayer', paths: roots.flatMap(root => [path.join(root, 'LDPlayer9', 'dnplayer.exe'), path.join(root, 'LDPlayer', 'dnplayer.exe')]), args: [] },
      { name: 'MEmu', paths: roots.map(root => path.join(root, 'Microvirt', 'MEmu', 'MEmu.exe')), args: [] },
      { name: 'NoxPlayer', paths: roots.map(root => path.join(root, 'Nox', 'bin', 'Nox.exe')), args: [] }
    ];
    const selected = candidates.find(item => item.name === requestedName);
    const executable = selected && selected.paths.find(file => fs.existsSync(file));
    if (!executable) return { ok: false, error: 'That emulator is not installed in its standard Windows location.' };
    try {
      const child = spawn(executable, selected.args, { detached: true, stdio: 'ignore', windowsHide: false });
      child.unref();
      return { ok: true, name: selected.name };
    } catch (error) { return { ok: false, error: error.message }; }
  });

  ipcMain.handle('library:get', () => readLibrary());
  ipcMain.handle('scanner:get-settings', () => {
    const data = readLibrary();
    return { folders: data.scanFolders || [], autoAdd: Boolean(data.autoAddDetected), periodic: Boolean(data.periodicScan) };
  });
  ipcMain.handle('scanner:add-folder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, { title: 'Choose a game folder to scan', properties: ['openDirectory', 'createDirectory'] });
    if (result.canceled || !result.filePaths[0]) return null;
    const data = readLibrary(); data.scanFolders = [...new Set([...(data.scanFolders || []), result.filePaths[0]])]; writeLibrary(data);
    return data.scanFolders;
  });
  ipcMain.handle('scanner:remove-folder', (_, folder) => {
    const data = readLibrary(); data.scanFolders = (data.scanFolders || []).filter(item => canonicalPath(item) !== canonicalPath(folder)); writeLibrary(data); return data.scanFolders;
  });
  ipcMain.handle('scanner:set-options', (_, options) => {
    const data = readLibrary(); data.autoAddDetected = Boolean(options.autoAdd); data.periodicScan = Boolean(options.periodic); writeLibrary(data);
    return { autoAdd: data.autoAddDetected, periodic: data.periodicScan };
  });
  ipcMain.handle('scanner:scan', async () => {
    const data = readLibrary(); const candidates = [];
    const progress = (stage, percent) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('scanner:progress', { stage, percent }); };
    progress('Checking Steam libraries…', 10); scanSteam(candidates);
    progress('Checking Epic Games manifests…', 38); scanEpic(candidates);
    progress('Checking Xbox and Microsoft apps…', 62); scanXbox(candidates);
    progress('Scanning selected folders…', 78); scanCustomFolders(data.scanFolders || [], candidates);
    progress('Preparing review list…', 95);
    const detected = uniqueCandidates(candidates, data);
    if (data.autoAddDetected && detected.length) {
      data.games = data.games || [];
      for (const item of detected) data.games.push({ id: Date.now().toString() + Math.random().toString(36).slice(2, 7), name: item.name, path: item.path || item.launchTarget, launchTarget: item.launchTarget, launcherId: item.launcherId, source: item.source, addedAt: new Date().toISOString(), hours: 0 });
      writeLibrary(data);
    }
    progress('Scan complete', 100);
    return { detected: data.autoAddDetected ? [] : detected, added: data.autoAddDetected ? detected.length : 0, library: data.games || [] };
  });
  ipcMain.handle('scanner:add-detected', (_, selected) => {
    const data = readLibrary(); data.games = data.games || [];
    const existing = new Set(data.games.map(gameKey)); let added = 0;
    for (const item of (Array.isArray(selected) ? selected : [])) {
      const key = gameKey(item); if (!key || existing.has(key)) continue;
      data.games.push({ id: Date.now().toString() + Math.random().toString(36).slice(2, 7), name: String(item.name || 'Game'), path: item.path || item.launchTarget || '', launchTarget: item.launchTarget || item.path || '', launcherId: item.launcherId || '', source: item.source || 'Detected', addedAt: new Date().toISOString(), hours: 0 });
      existing.add(key); added++;
    }
    writeLibrary(data); return { added, library: data.games };
  });
  ipcMain.handle('game:add', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose a game executable', properties: ['openFile'],
      filters: [{ name: 'Windows applications', extensions: ['exe'] }]
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const filePath = result.filePaths[0];
    const data = readLibrary(); data.games = data.games || [];
    const existing = data.games.find(g => canonicalPath(g.path) === canonicalPath(filePath));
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
    const target = game.launchTarget || game.path;
    if (!target) return { ok: false, error: 'No launch target is saved for this game.' };
    if (/^shell:/i.test(target) && process.platform === 'win32') {
      try { const child = spawn('explorer.exe', [target], { detached: true, stdio: 'ignore', windowsHide: true }); child.unref(); return { ok: true }; }
      catch (error) { return { ok: false, error: error.message }; }
    }
    if (/^(steam:|com\.epicgames\.launcher:)/i.test(target)) {
      try { await shell.openExternal(target); return { ok: true }; }
      catch (error) { return { ok: false, error: error.message }; }
    }
    if (!fs.existsSync(target)) return { ok: false, error: 'The game file could not be found. Remove it and add it again.' };
    try {
      const child = spawn(target, [], { cwd: path.dirname(target), detached: true, stdio: 'ignore', windowsHide: false });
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
  // Periodic discovery is opt-in and only scans sources the user selected.
  setInterval(() => {
    const settings = readLibrary();
    if (settings.periodicScan && mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('scanner:periodic-reminder');
  }, 24 * 60 * 60 * 1000);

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
