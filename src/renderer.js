const $ = id => document.getElementById(id);
let games = [];
let activeView = 'home';
const icons = ['✦','◈','✧','⬡','❖','✺'];
function toast(message) { const el=$('toast'); el.textContent=message; el.classList.add('show'); clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove('show'),2600); }
function safeName(name) { return String(name || 'Untitled game').replace(/[<>]/g,''); }
function card(game) {
  const index = Math.abs([...game.name].reduce((a,c)=>a+c.charCodeAt(0),0)) % icons.length;
  return `<article class="game-card"><div class="game-top"><span class="game-tag">PC GAME</span><span class="game-mark">${icons[index]}</span></div><div><h3>${safeName(game.name)}</h3><p title="${safeName(game.path)}">${safeName(game.path)}</p><div class="game-actions"><button class="play-btn" data-play="${game.id}">▶ &nbsp; PLAY NOW</button><button class="remove-btn" data-remove="${game.id}">Remove</button></div></div></article>`;
}
function render() {
  const recent = [...games].reverse().slice(0,3);
  $('recentGames').innerHTML = recent.length ? recent.map(card).join('') : '<div class="panel empty-state" style="grid-column:1/-1;padding:25px"><div class="empty-icon" style="margin:0 auto 9px">＋</div><b style="font-size:11px">Your next favorite starts here</b><p style="font-size:9px;color:#d3a0a7">Add a game to see it in your launcher.</p></div>';
  $('allGames').innerHTML = games.length ? games.map(card).join('') : '<div class="panel empty-state" style="grid-column:1/-1"><div class="empty-icon large">▣</div><h3>Your library is waiting</h3><p>Add a game using its Windows .exe file to get started.</p><button class="primary" id="emptyAdd">＋ Add a game</button></div>';
  const count=games.length;
  ['gameCount','statLibrary','statReady','bigGameCount','bigReady','libraryCount'].forEach(id=>{if($(id)) $(id).textContent=id==='libraryCount'?count+' GAMES':count;});
  $('libraryCount').textContent=count+' GAMES';
  bindCards();
  const emptyAdd=$('emptyAdd'); if(emptyAdd) emptyAdd.addEventListener('click',addGame);
}
function bindCards() {
  document.querySelectorAll('[data-play]').forEach(btn=>btn.addEventListener('click',async()=>{const result=await window.nexora.launchGame(btn.dataset.play);toast(result.ok?'Launching '+(games.find(g=>g.id===btn.dataset.play)?.name||'game')+'…':result.error);}));
  document.querySelectorAll('[data-remove]').forEach(btn=>btn.addEventListener('click',async()=>{await window.nexora.removeGame(btn.dataset.remove);games=games.filter(g=>g.id!==btn.dataset.remove);render();toast('Game removed from your library.');}));
}
async function addGame(){const game=await window.nexora.addGame();if(game){if(!games.some(g=>g.id===game.id))games.push(game);render();toast(game.name+' added to Nexora.');}}
function showView(view) {
  activeView=view;
  ['home','library','downloads','stats'].forEach(name=>$(name+'View').classList.toggle('hidden',name!==view));
  document.querySelectorAll('.nav[data-view]').forEach(btn=>btn.classList.toggle('active',btn.dataset.view===view));
  $('pageTitle').innerHTML=({home:'Good evening, <b>Player</b>',library:'Your <b>game library</b>',downloads:'Your <b>downloads</b>',stats:'Your <b>statistics</b>'})[view];
}
document.querySelectorAll('[data-view]').forEach(btn=>btn.addEventListener('click',()=>showView(btn.dataset.view)));
$('railAdd').addEventListener('click',addGame);$('heroAdd').addEventListener('click',addGame);$('libraryAdd').addEventListener('click',addGame);
$('settingsBtn').addEventListener('click',()=>{window.nexora.openDataFolder();toast('Opening Nexora data folder…');});
$('searchInput').addEventListener('input',event=>{const q=event.target.value.toLowerCase();const filtered=games.filter(g=>g.name.toLowerCase().includes(q));if(activeView==='library')$('allGames').innerHTML=filtered.length?filtered.map(card).join(''):'<div class="panel empty-state" style="grid-column:1/-1">No games match your search.</div>';else $('recentGames').innerHTML=(q?filtered.slice(0,3):[...games].reverse().slice(0,3)).map(card).join('')||'<div class="panel empty-state" style="grid-column:1/-1">No games found.</div>';bindCards();});
(async()=>{const data=await window.nexora.getLibrary();games=data.games||[];render();const hour=new Date().getHours();$('pageTitle').innerHTML=(hour<12?'Good morning, ':hour<18?'Good afternoon, ':'Good evening, ')+'<b>Player</b>';})();


// Keep the launcher informed while updates are checked and installed in the background.
if (window.nexora.onUpdateStatus) {
  window.nexora.onUpdateStatus(status => {
    if (status.type === 'available') toast('Nexora update found — downloading in background…');
    if (status.type === 'downloaded') toast('Nexora updated to v' + status.version + ' — restarting…');
    if (status.type === 'error') toast('Could not check for updates. Will retry later.');
  });
}

document.querySelectorAll('[data-store]').forEach(button => {
  button.addEventListener('click', () => window.nexora.openExternal(button.dataset.store));
});
