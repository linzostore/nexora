const $ = id => document.getElementById(id);
let games = [];
let activeView = 'home';
const icons = ['✦','◈','✧','⬡','❖','✺'];
const titles = {home:'Home',library:'My library',downloads:'Downloads',stats:'Playtime & stats',store:'Discover games',purchased:'Purchased games',friends:'Friends',payments:'Payments',notifications:'Notifications'};
function toast(message){const el=$('toast');if(!el)return;el.textContent=message;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),2800);}
function safeName(name){return String(name||'Untitled game').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replaceAll(String.fromCharCode(34),'&quot;').replace(/'/g,'&#39;');}
function card(game){
 const index=Math.abs([...game.name].reduce((a,c)=>a+c.charCodeAt(0),0))%icons.length;
 return `<article class="game-card"><div class="game-top"><span class="game-tag">PC GAME</span><span class="game-mark">${icons[index]}</span></div><div><h3>${safeName(game.name)}</h3><p title="${safeName(game.path)}">${safeName(game.path)}</p><div class="game-actions"><button class="play-btn" data-play="${game.id}">▶ PLAY NOW</button><button class="remove-btn" data-remove="${game.id}">Remove</button></div></div></article>`;
}
function render(){
 const recent=[...games].reverse().slice(0,3);
 $('recentGames').innerHTML=recent.length?recent.map(card).join(''):'<div class="empty-panel" style="grid-column:1/-1;min-height:125px"><div class="empty-symbol">＋</div><h3>Your next favorite starts here</h3><p>Add a PC game to see it in your launcher.</p></div>';
 $('allGames').innerHTML=games.length?games.map(card).join(''):'<div class="empty-panel" style="grid-column:1/-1"><div class="empty-symbol">▣</div><h3>Your library is waiting</h3><p>Add a game using its Windows .exe file to get started.</p><button class="primary" id="emptyAdd">＋ Add a game</button></div>';
 const count=games.length;
 ['gameCount','statLibrary','statReady','bigGameCount','bigReady'].forEach(id=>{if($(id))$(id).textContent=count;});
 if($('libraryCount'))$('libraryCount').textContent=count+' GAMES';
 if($('sideGameList'))$('sideGameList').innerHTML=games.length?games.slice(-5).reverse().map(g=>`<div class="side-game-row"><div class="mini-cover">${safeName(g.name).slice(0,1).toUpperCase()}</div><div><b>${safeName(g.name)}</b><small>PC GAME · ADDED TO LIBRARY</small></div></div>`).join(''):'<div class="side-empty">No games added yet. Use + to add one.</div>';
 if($('sideLibrary'))$('sideLibrary').innerHTML=games.length?games.slice(-4).reverse().map(g=>`<div class="side-game"><span class="mini-cover">${safeName(g.name).slice(0,1).toUpperCase()}</span><span>${safeName(g.name)}</span></div>`).join(''):'<span class="muted">Your games appear here</span>';
 bindCards();
 const emptyAdd=$('emptyAdd');if(emptyAdd)emptyAdd.addEventListener('click',addGame);
}
function bindCards(){
 document.querySelectorAll('[data-play]').forEach(btn=>btn.addEventListener('click',async()=>{const result=await window.nexora.launchGame(btn.dataset.play);toast(result.ok?'Launching '+(games.find(g=>g.id===btn.dataset.play)?.name||'game')+'…':result.error);}));
 document.querySelectorAll('[data-remove]').forEach(btn=>btn.addEventListener('click',async()=>{await window.nexora.removeGame(btn.dataset.remove);games=games.filter(g=>g.id!==btn.dataset.remove);render();toast('Game removed from your library.');}));
}
async function addGame(){const game=await window.nexora.addGame();if(game){if(!games.some(g=>g.id===game.id))games.push(game);render();toast(game.name+' added to Nexora.');}}
function showView(view){
 if(!titles[view])return;
 activeView=view;
 Object.keys(titles).forEach(name=>{const el=$(name+'View');if(el)el.classList.toggle('hidden',name!==view);});
 document.querySelectorAll('.nav[data-view]').forEach(btn=>btn.classList.toggle('active',btn.dataset.view===view));
 if($('pageTitle'))$('pageTitle').textContent=titles[view];
}
document.querySelectorAll('[data-view]').forEach(btn=>btn.addEventListener('click',()=>showView(btn.dataset.view)));
['railAdd','heroAdd','libraryAdd','quickAdd'].forEach(id=>{if($(id))$(id).addEventListener('click',addGame);});
['settingsBtn','settingsTop'].forEach(id=>{if($(id))$(id).addEventListener('click',async()=>{const result=await window.nexora.checkForUpdates();toast(result.ok?'Checking for Nexora updates…':(result.message||'Update check is unavailable in this build.'));});});
if($('quickFolder'))$('quickFolder').addEventListener('click',()=>{window.nexora.openDataFolder();toast('Opening Nexora data folder…');});
if($('notificationBtn'))$('notificationBtn').addEventListener('click',()=>showView('notifications'));
if($('logoutBtn'))$('logoutBtn').addEventListener('click',()=>toast('Nexora local profile is active.'));
$('searchInput').addEventListener('input',event=>{
 const q=event.target.value.toLowerCase();
 const filtered=games.filter(g=>g.name.toLowerCase().includes(q));
 if(activeView==='library')$('allGames').innerHTML=filtered.length?filtered.map(card).join(''):'<div class="empty-panel" style="grid-column:1/-1">No games match your search.</div>';
 else if(activeView==='home')$('recentGames').innerHTML=(q?filtered.slice(0,3):[...games].reverse().slice(0,3)).map(card).join('')||'<div class="empty-panel" style="grid-column:1/-1">No games found.</div>';
 bindCards();
});
document.querySelectorAll('[data-store]').forEach(button=>button.addEventListener('click',()=>window.nexora.openExternal(button.dataset.store)));
// Keyboard shortcuts for quick navigation and library search.
document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();$('searchInput')?.focus();}if((event.ctrlKey||event.metaKey)&&event.shiftKey&&event.key.toLowerCase()==='g'){event.preventDefault();showView('library');scanGamesNow();}});

/* Automatic game discovery: Steam, Epic, Xbox apps and user-selected folders. */
let detectedCandidates = [];
function updateReviewCount() {
  const selected = document.querySelectorAll('#detectedList input[type="checkbox"]:checked').length;
  if ($('reviewCount')) $('reviewCount').textContent = selected + ' selected';
}
function showDetectedGames(items) {
  detectedCandidates = items || [];
  const list = $('detectedList');
  if (!list) return;
  list.innerHTML = detectedCandidates.length ? detectedCandidates.map((game, index) =>
    '<label class="detected-row"><input type="checkbox" checked data-detected-index="' + index + '"><span class="detected-game-icon">✦</span><span class="detected-game-info"><b>' + safeName(game.name) + '</b><small>' + safeName(game.source) + ' · ' + safeName(game.path || 'Platform launch') + '</small></span><span class="detected-source">' + safeName(game.source) + '</span></label>'
  ).join('') : '<div class="empty-panel"><h3>No new games found</h3><p>Try adding a custom game folder, or check that Steam and Epic games are installed.</p></div>';
  $('reviewSummary').textContent = detectedCandidates.length + ' new game(s) found. Choose which ones to add.';
  $('reviewOverlay').classList.remove('hidden');
  updateReviewCount();
  list.querySelectorAll('input[type="checkbox"]').forEach(input => input.addEventListener('change', updateReviewCount));
}
async function refreshScannerSettings() {
  const settings = await window.nexora.getScannerSettings();
  if ($('autoAddDetected')) $('autoAddDetected').checked = settings.autoAdd;
  if ($('periodicScan')) $('periodicScan').checked = settings.periodic;
  if ($('scanFoldersLabel')) $('scanFoldersLabel').innerHTML = settings.folders.length ? 'Custom folders: ' + settings.folders.map(folder => '<span class="folder-chip">' + safeName(folder) + '<button type="button" data-remove-folder="' + safeName(folder) + '" title="Remove scan folder">×</button></span>').join(' ') : 'No custom folders selected';
  document.querySelectorAll('[data-remove-folder]').forEach(button => button.addEventListener('click', async () => {
    await window.nexora.removeScanFolder(button.dataset.removeFolder);
    await refreshScannerSettings();
    toast('Scan folder removed.');
  }));
}
async function scanGamesNow() {
  const progress = $('scanProgress');
  if (progress) progress.classList.remove('hidden');
  if ($('scanStatus')) $('scanStatus').textContent = 'SCANNING…';
  if ($('scanGames')) $('scanGames').disabled = true;
  try {
    const result = await window.nexora.scanGames();
    games = (await window.nexora.getLibrary()).games || [];
    render();
    if (result.added) {
      toast(result.added + ' game(s) automatically added.');
      if ($('scanStatus')) $('scanStatus').textContent = result.added + ' GAMES AUTO-ADDED';
    } else {
      showDetectedGames(result.detected || []);
      if ($('scanStatus')) $('scanStatus').textContent = (result.detected || []).length + ' NEW GAMES FOUND';
    }
    await refreshScannerSettings();
  } catch (error) {
    toast('Game scan failed: ' + error.message);
    if ($('scanStatus')) $('scanStatus').textContent = 'SCAN FAILED';
  } finally {
    if ($('scanGames')) $('scanGames').disabled = false;
    if (progress) setTimeout(() => progress.classList.add('hidden'), 900);
  }
}
if ($('scanGames')) $('scanGames').addEventListener('click', scanGamesNow);
if ($('addScanFolder')) $('addScanFolder').addEventListener('click', async () => {
  const folders = await window.nexora.addScanFolder();
  if (folders) { await refreshScannerSettings(); toast('Custom scan folder added.'); }
});
if ($('autoAddDetected')) $('autoAddDetected').addEventListener('change', async () => {
  await window.nexora.setScannerOptions({ autoAdd: $('autoAddDetected').checked, periodic: $('periodicScan').checked });
  toast($('autoAddDetected').checked ? 'New detections will be added automatically.' : 'Automatic adding is off.');
});
if ($('periodicScan')) $('periodicScan').addEventListener('change', async () => {
  await window.nexora.setScannerOptions({ autoAdd: $('autoAddDetected').checked, periodic: $('periodicScan').checked });
  toast($('periodicScan').checked ? 'Daily rescanning enabled.' : 'Daily rescanning disabled.');
});
function closeReview() { $('reviewOverlay').classList.add('hidden'); }
if ($('closeReview')) $('closeReview').addEventListener('click', closeReview);
if ($('cancelReview')) $('cancelReview').addEventListener('click', closeReview);
if ($('addSelectedGames')) $('addSelectedGames').addEventListener('click', async () => {
  const indexes = [...document.querySelectorAll('#detectedList input[type="checkbox"]:checked')].map(input => Number(input.dataset.detectedIndex));
  const selected = indexes.map(index => detectedCandidates[index]).filter(Boolean);
  const result = await window.nexora.addDetectedGames(selected);
  games = result.library || [];
  render(); closeReview();
  toast(result.added + ' game(s) added to your library.');
});
if (window.nexora.onScanProgress) window.nexora.onScanProgress(progress => {
  if ($('scanProgress')) $('scanProgress').classList.remove('hidden');
  if ($('scanProgressFill')) $('scanProgressFill').style.width = progress.percent + '%';
  if ($('scanProgressText')) $('scanProgressText').textContent = progress.stage;
});
if (window.nexora.onPeriodicScan) window.nexora.onPeriodicScan(() => {
  toast('Daily game scan started.');
  scanGamesNow();
});

(async()=>{const data=await window.nexora.getLibrary();games=data.games||[];render();await refreshScannerSettings();const hour=new Date().getHours();if($('greeting'))$('greeting').textContent=hour<12?'GOOD MORNING':'WELCOME BACK';})();
if(window.nexora.onUpdateStatus)window.nexora.onUpdateStatus(status=>{
 if(status.type==='available')toast('Nexora update found — downloading in background…');
 if(status.type==='downloaded')toast('Nexora updated to v'+status.version+' — restarting…');
 if(status.type==='error')toast('Could not check for updates. Will retry later.');
});

/* Custom Nexora title-bar controls */
const maximizeButton = $('windowMaximize');
const maximizeGlyph = $('maximizeGlyph');
function setWindowMaximized(maximized) {
  if (!maximizeButton || !maximizeGlyph) return;
  maximizeGlyph.classList.toggle('is-maximized', Boolean(maximized));
  maximizeButton.title = maximized ? 'Restore' : 'Maximize';
  maximizeButton.setAttribute('aria-label', maximized ? 'Restore' : 'Maximize');
}
if ($('windowMinimize')) $('windowMinimize').addEventListener('click', () => window.nexora.minimizeWindow());
if (maximizeButton) maximizeButton.addEventListener('click', async () => {
  const maximized = await window.nexora.toggleMaximizeWindow();
  setWindowMaximized(maximized);
});
if ($('windowClose')) $('windowClose').addEventListener('click', () => window.nexora.closeWindow());
if (window.nexora.onWindowStateChange) window.nexora.onWindowStateChange(state => setWindowMaximized(state.maximized));
if (window.nexora.getWindowState) window.nexora.getWindowState().then(state => setWindowMaximized(state.maximized));


/* Fullscreen and distraction-free Gaming Mode */
const gamingModeBtn = $('gamingModeBtn');
const fullscreenBtn = $('fullscreenBtn');
let gamingMode = false;
function setGamingMode(enabled) {
  gamingMode = Boolean(enabled);
  document.body.classList.toggle('gaming-mode', gamingMode);
  if (gamingModeBtn) {
    gamingModeBtn.classList.toggle('active', gamingMode);
    gamingModeBtn.textContent = gamingMode ? '✦ Gaming Mode ON' : '⚡ Gaming Mode';
    gamingModeBtn.setAttribute('aria-pressed', String(gamingMode));
  }
  toast(gamingMode ? 'Gaming Mode enabled — distraction-free view.' : 'Gaming Mode disabled.');
}
if (gamingModeBtn) gamingModeBtn.addEventListener('click', () => setGamingMode(!gamingMode));
if (fullscreenBtn) fullscreenBtn.addEventListener('click', async () => {
  const state = await window.nexora.toggleFullscreen();
  fullscreenBtn.classList.toggle('active', state.fullscreen);
  fullscreenBtn.title = state.fullscreen ? 'Exit fullscreen (F11)' : 'Enter fullscreen (F11)';
  toast(state.fullscreen ? 'Fullscreen enabled.' : 'Fullscreen disabled.');
});
document.addEventListener('keydown', async event => {
  if (event.key === 'F11') {
    event.preventDefault();
    const state = await window.nexora.toggleFullscreen();
    if (fullscreenBtn) fullscreenBtn.classList.toggle('active', state.fullscreen);
  }
  if (event.key === 'Escape' && gamingMode) setGamingMode(false);
});
if (window.nexora.getWindowState) window.nexora.getWindowState().then(state => {
  if (fullscreenBtn) fullscreenBtn.classList.toggle('active', state.fullscreen);
});
