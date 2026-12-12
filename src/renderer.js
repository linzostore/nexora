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
 renderPlayerDashboard();
 bindCards();
 const emptyAdd=$('emptyAdd');if(emptyAdd)emptyAdd.addEventListener('click',addGame);
}
function bindCards(){
 document.querySelectorAll('[data-play]').forEach(btn=>btn.addEventListener('click',async()=>{const result=await window.nexora.launchGame(btn.dataset.play);toast(result.ok?'Launching '+(games.find(g=>g.id===btn.dataset.play)?.name||'game')+'…':result.error);if(result.ok)logActivity('launch','Launched '+(games.find(g=>g.id===btn.dataset.play)?.name||'game'),'Started from your Nexora library');}));
 document.querySelectorAll('[data-remove]').forEach(btn=>btn.addEventListener('click',async()=>{await window.nexora.removeGame(btn.dataset.remove);const removed=games.find(g=>g.id===btn.dataset.remove);games=games.filter(g=>g.id!==btn.dataset.remove);render();if(removed)logActivity('remove','Removed '+removed.name,'Game removed from your library');toast('Game removed from your library.');}));
}
async function addGame(){const game=await window.nexora.addGame();if(game){if(!games.some(g=>g.id===game.id))games.push(game);render();logActivity('add','Added '+game.name,'Game added to your library');toast(game.name+' added to Nexora.');}}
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
      showDetectedGames(result.detected || []);if((result.detected||[]).length)logActivity('scan','Game scan complete',(result.detected||[]).length+' new game(s) ready for review');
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
  if(result.added)logActivity('add','Added detected games',result.added+' game(s) added to your library');toast(result.added + ' game(s) added to your library.');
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


/* Player profile, local quest progress, activity history and real updater progress. */
const PROFILE_KEY='nexora.player.profile.v1', ACTIVITY_KEY='nexora.player.activity.v1';
const defaultProfile={name:'Local Player',username:'player',avatar:''};
let playerProfile={...defaultProfile}, activityItems=[];
function readLocal(key,fallback){try{return JSON.parse(localStorage.getItem(key))||fallback}catch{return fallback}}
function saveLocal(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{}}
function avatarFallback(){return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g"><stop stop-color="#16885b"/><stop offset="1" stop-color="#264c40"/></linearGradient></defs><rect width="100" height="100" rx="22" fill="url(#g)"/><circle cx="50" cy="38" r="18" fill="#b7f3d1"/><path d="M15 96c3-23 17-34 35-34s32 11 35 34" fill="#b7f3d1"/></svg>')}
function renderProfile(){const name=playerProfile.name||'Local Player',user=playerProfile.username||'player';['playerName','rankPlayerName'].forEach(id=>{if($(id))$(id).textContent=name});if($('playerUsername'))$('playerUsername').textContent='@'+user;if($('playerAvatar'))$('playerAvatar').src=playerProfile.avatar||avatarFallback();if($('userMiniName'))$('userMiniName').textContent=name;if($('rankScore'))$('rankScore').textContent=(120+games.length*35)+' XP';if($('playerPoints'))$('playerPoints').textContent=120+games.length*35;if($('playerGames'))$('playerGames').textContent=games.length;if($('playerLevel'))$('playerLevel').textContent=String(1+Math.floor(games.length/3)).padStart(2,'0');if($('questLibraryFill'))$('questLibraryFill').style.width=Math.min(100,games.length/3*100)+'%';if($('questLibraryText'))$('questLibraryText').textContent=Math.min(3,games.length)+'/3';if($('questLaunchFill'))$('questLaunchFill').style.width=(activityItems.some(a=>a.type==='launch')?100:0)+'%';if($('questLaunchText'))$('questLaunchText').textContent=activityItems.some(a=>a.type==='launch')?'1/1':'0/1';}
function logActivity(type,title,detail){activityItems.unshift({type,title,detail,at:Date.now()});activityItems=activityItems.slice(0,8);saveLocal(ACTIVITY_KEY,activityItems);renderActivity();renderProfile();}
function renderActivity(){const el=$('recentActivityList');if(!el)return;const glyph={add:'＋',launch:'▶',scan:'⌕',remove:'−',profile:'✦'};el.innerHTML=activityItems.length?activityItems.slice(0,4).map(a=>'<div class="activity-row"><span class="activity-icon">'+(glyph[a.type]||'•')+'</span><div class="activity-copy"><b>'+safeName(a.title)+'</b><small>'+safeName(a.detail)+'</small></div><span class="activity-time">'+new Date(a.at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})+'</span></div>').join(''):'<div class="activity-empty">Add or launch a game to start your activity feed.</div>';}
function openProfileEditor(){if(!$('profileOverlay'))return;$('profileNameInput').value=playerProfile.name||'';$('profileUsernameInput').value=playerProfile.username||'';$('avatarPreview').src=playerProfile.avatar||avatarFallback();$('profileOverlay').classList.remove('hidden')}
function closeProfileEditor(){$('profileOverlay')?.classList.add('hidden')}
if($('editProfileBtn'))$('editProfileBtn').addEventListener('click',openProfileEditor);
if($('closeProfile'))$('closeProfile').addEventListener('click',closeProfileEditor);
if($('cancelProfile'))$('cancelProfile').addEventListener('click',closeProfileEditor);
if($('avatarFile'))$('avatarFile').addEventListener('change',event=>{const file=event.target.files?.[0];if(!file)return;if(file.size>2*1024*1024){toast('Choose an image smaller than 2 MB.');event.target.value='';return;}const reader=new FileReader();reader.onload=()=>{$('avatarPreview').src=String(reader.result)};reader.readAsDataURL(file)});
if($('saveProfile'))$('saveProfile').addEventListener('click',()=>{const name=$('profileNameInput').value.trim().slice(0,24)||'Local Player';const username=$('profileUsernameInput').value.trim().replace(/^@/,'').replace(/[^a-zA-Z0-9_.-]/g,'').slice(0,20)||'player';playerProfile={name,username,avatar:$('avatarPreview').src===avatarFallback()?'':$('avatarPreview').src};saveLocal(PROFILE_KEY,playerProfile);renderProfile();logActivity('profile','Player profile updated','Your local player card was saved');closeProfileEditor();toast('Player profile saved.')});
if($('downloadPercent'))$('downloadPercent').textContent='0%';
function renderUpdateProgress(status){const card=$('updateDownloadCard'),empty=$('noDownloadsPanel');if(!card)return;if(status.type==='progress'){card.classList.remove('hidden');empty?.classList.add('hidden');const percent=Math.max(0,Math.min(100,Math.round(status.percent||0)));$('downloadProgressFill').style.width=percent+'%';$('downloadPercent').textContent=percent+'%';$('downloadMetaRight').textContent=percent+'% complete';$('downloadStatusText').textContent=percent>=100?'Finishing update…':'Downloading Nexora update in the background';}else if(status.type==='available'){card.classList.remove('hidden');empty?.classList.add('hidden');$('downloadTitle').textContent='Downloading launcher update';$('downloadStatusText').textContent='Nexora update is available. Preparing download…';}else if(status.type==='downloaded'){$('downloadProgressFill').style.width='100%';$('downloadPercent').textContent='100%';$('downloadMetaRight').textContent='Ready to install';$('downloadStatusText').textContent='Update downloaded. Nexora will restart to finish installing.';}else if(status.type==='error'){card.classList.add('hidden');empty?.classList.remove('hidden');}}
\n(async()=>{const data=await window.nexora.getLibrary();games=data.games||[];playerProfile=readLocal(PROFILE_KEY,defaultProfile);activityItems=readLocal(ACTIVITY_KEY,[]);render();renderProfile();renderActivity();await refreshScannerSettings();const hour=new Date().getHours();if($('greeting'))$('greeting').textContent=hour<12?'GOOD MORNING':'WELCOME BACK';})();
if(window.nexora.onUpdateStatus)window.nexora.onUpdateStatus(status=>{
 if(status.type==='available')toast('Nexora update found — downloading in background…');\n renderUpdateProgress(status);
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

/* Player identity, recent activity and local quest progress. */
function getProfile(){try{return JSON.parse(localStorage.getItem('nexora-player-profile')||'{}')}catch{return {}}}
function renderProfile(){const p=getProfile();const name=p.name||'Alex Ryan';const username=(p.username||'alex.gg').replace(/^@/,'');if($('playerName'))$('playerName').textContent=name;if($('playerUsername'))$('playerUsername').textContent='@'+username;if($('playerAvatar')){const avatar=$('playerAvatar');avatar.textContent=name.slice(0,1).toUpperCase();avatar.style.backgroundImage=p.image?'url("'+p.image.replace(/["\\]/g,'')+'")':'';if(p.image)avatar.textContent='';}}
function renderPlayerDashboard(){renderProfile();const count=games.length;const xp=Math.min(990,640+count*35);if($('playerXp'))$('playerXp').textContent=xp+' / 1000 XP';if($('xpFill'))$('xpFill').style.width=(xp/10)+'%';if($('rankPoints'))$('rankPoints').textContent=xp;if($('rankFill'))$('rankFill').style.width=(xp/10)+'%';if($('rankTier'))$('rankTier').textContent=xp>=900?'Gold I':xp>=750?'Silver I':'Silver III';if($('questLibraryFill'))$('questLibraryFill').style.width=Math.min(100,count/3*100)+'%';if($('questLibraryCount'))$('questLibraryCount').textContent=Math.min(count,3)+'/3';if($('recentActivity'))$('recentActivity').innerHTML=games.length?[...games].slice(-3).reverse().map(g=>'<div class="activity-row"><span class="activity-icon">▶</span><div><b>'+safeName(g.name)+'</b><small>Added to your library · '+(g.source||'PC game')+'</small></div></div>').join(''):'<div class="activity-empty">No recent activity yet. Add a game to get started.</div>';}
if($('editProfile'))$('editProfile').addEventListener('click',()=>{const p=getProfile();$('profileNameInput').value=p.name||'Alex Ryan';$('profileUsernameInput').value=p.username||'alex.gg';$('profileImageInput').value=p.image||'';$('profileOverlay').classList.remove('hidden');});
if($('cancelProfile'))$('cancelProfile').addEventListener('click',()=>$('profileOverlay').classList.add('hidden'));
if($('profileForm'))$('profileForm').addEventListener('submit',event=>{event.preventDefault();const p={name:$('profileNameInput').value.trim()||'Player',username:$('profileUsernameInput').value.trim().replace(/^@/,'')||'player',image:$('profileImageInput').value.trim()};localStorage.setItem('nexora-player-profile',JSON.stringify(p));renderProfile();$('profileOverlay').classList.add('hidden');toast('Player profile updated.');});
if($('animateDownload'))$('animateDownload').addEventListener('click',()=>{const fill=$('downloadFill'),pct=$('downloadPercent'),status=$('downloadStatus'),remaining=$('downloadRemaining');fill.style.transition='none';fill.style.width='0%';let n=0;const step=()=>{n=Math.min(100,n+4);fill.style.transition='width .18s linear';fill.style.width=n+'%';pct.textContent=n+'%';remaining.textContent=n+'% complete';status.textContent=n===100?'Preview complete':'Download UI preview';if(n<100)setTimeout(step,90);};step();});
renderPlayerDashboard();
