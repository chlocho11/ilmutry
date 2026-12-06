// Rooted app shell: picks the data store, signs in, opens a family, and switches between
// the life path, the film, the story chat, the family tree and elder mode.
import { $, $$, esc, close, isOpen, toast } from './util.js';
import { S, on, emit, refresh, teller, tellers, storiesOf, displayName, setTeller } from './state.js';
import { localStore, cloudStore } from './store.js';
import { renderPath, initPathInput, pathKey, resetWalker } from './path.js';
import { renderFilm, initFilmControls, stop, playFilm, credits } from './film.js';
import { storyChat } from './story.js';
import { familyPanel, filmsPanel, whoPanel, addPersonPanel } from './people.js';
import { welcome, familyGate, settingsPanel } from './auth.js';
import { enterElder, exitElder, isElder } from './elder.js';

let newIds = [];
function setView(v) {
  S.view = v; document.body.classList.toggle('path', v === 'path');
  $$('#seg button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  if (v === 'path') { stop(); renderPath(pathHandlers, newIds); newIds = []; }
  else { if (!teller() || !storiesOf(teller().id).length) { setView('path'); return storyChat(); } renderFilm(S.cur); }
}
const pathHandlers = {
  onStop: c => { S.cur = storiesOf(teller().id).findIndex(x => x.id === c.id); setView('film'); },
  onGap: ([a, b]) => storyChat({ gap: [a, b], question: `What happened between ${a} and ${b}? Where did ${displayName(teller())} live, and what did a normal day look like?` }),
  onTodo: () => storyChat({ today: true }),
  onEmpty: () => storyChat(),
};
function drawAll() {
  const p = teller();
  $('#whoName').textContent = p ? displayName(p) : '';
  if (!p) { $('#pin').innerHTML = ''; $('#phead').innerHTML = `<div class="kick">${esc(S.family?.name || '')}</div><h1>Whose life shall we record first?</h1>`; return; }
  if (S.view === 'film' && storiesOf(p.id).length) renderFilm(Math.min(S.cur, storiesOf(p.id).length - 1)); else setView('path');
}
function banner() {
  const b = $('#banner');
  const parts = [];
  if (S.store.mode === 'local') parts.push('Demo · saved on this device only');
  if (!S.cfg.ai?.chat) parts.push('AI not connected · simple mode');
  b.textContent = parts.join(' · '); b.hidden = !parts.length;
}

async function openFamily(fid) {
  S.families = await S.store.myFamilies();
  const f = S.families.find(x => x.id === fid) || S.families[0];
  if (!f) return familyGate();
  S.family = f;
  let last = {}; try { last = JSON.parse(localStorage.getItem('rooted_last') || '{}'); } catch {}
  S.tellerId = last.family === f.id ? last.teller : null;
  resetWalker();
  await refresh();
  if (!tellers().length) addPersonPanel({ film: true });
  else if (localStorage.getItem('rooted_elder')) enterElder();
  else if (!sessionStorage.getItem('rooted_seen')) { sessionStorage.setItem('rooted_seen', '1'); opening(); }
}
function opening() {
  const p = teller(); if (!p) return;
  const n = storiesOf(p.id).length;
  import('./util.js').then(({ open }) => {
    const pane = open(`<div class="welcome"><div class="kick">${esc(S.family.name)} · a Rooted family film</div><h2>The Life of<br>${esc(p.name)}</h2>${p.other_name ? `<p style="font:500 26px 'Noto Serif SC',serif;color:var(--amb);margin:6px 0 0">${esc(p.other_name)}</p>` : ''}
      <p class="lead" style="max-width:540px;margin:18px auto 0">${n ? `${n} chapters${p.language ? ', told in ' + esc(p.language) : ''}, on one path from dawn to evening.` : 'No stories yet. Add the first one and watch the path grow.'}</p>
      <div class="row" style="justify-content:center;margin-top:28px">${n ? '<button class="btn" id="o1">▶ Watch the film</button>' : ''}<button class="btn ${n ? 'ghost' : 'amb'}" id="o2">${n ? 'Walk the life path' : 'Add the first story'}</button><button class="btn ghost" id="o3">👵 Elder mode</button></div></div>`);
    const o1 = $('#o1', pane); if (o1) o1.onclick = () => { close(); S.cur = 0; setView('film'); playFilm(); };
    $('#o2', pane).onclick = () => { close(); if (!n) storyChat(); };
    $('#o3', pane).onclick = () => { close(); enterElder(); };
  });
}

async function boot() {
  initPathInput(); initFilmControls(opts => storyChat(opts));
  try { S.cfg = await (await fetch('/api/config')).json(); } catch { S.cfg = {}; }
  const cloud = S.cfg.supabaseUrl && S.cfg.supabaseAnonKey && window.supabase && !localStorage.getItem('rooted_demo');
  S.store = cloud ? cloudStore(S.cfg) : localStore();
  banner();
  if (cloud) {
    S.user = await S.store.ready();
    S.store.onAuth(u => { S.user = u; if (!u) location.reload(); });
    if (!S.user) return welcome(true);
  } else S.user = S.store.user();
  const fams = await S.store.myFamilies();
  const code = new URLSearchParams(location.search).get('join');
  if (code && cloud) return familyGate();
  if (!fams.length) return familyGate();
  let last = {}; try { last = JSON.parse(localStorage.getItem('rooted_last') || '{}'); } catch {}
  await openFamily(last.family);
}

/* ---------- wiring ---------- */
on('change', drawAll);
on('go', v => setView(v));
on('play', () => setTimeout(playFilm, 300));
on('add-story', () => storyChat());
on('saved', ids => { newIds = ids; setView('path'); toast(ids.length === 1 ? 'Saved to the life path' : `${ids.length} chapters saved to the life path`); });
on('signed-in', async () => { S.user = S.store.user(); const f = await S.store.myFamilies(); if (!f.length || new URLSearchParams(location.search).get('join')) familyGate(); else openFamily(); });
on('family', id => openFamily(id));
on('reload', async () => { S.families = await S.store.myFamilies(); await refresh(); });

$$('#seg button').forEach(b => b.onclick = () => setView(b.dataset.v));
$('#bAdd').onclick = () => teller() ? storyChat() : addPersonPanel({ film: true });
$('#bWho').onclick = () => teller() && whoPanel();
$('#bFam').onclick = familyPanel;
$('#bFilms').onclick = () => S.family && filmsPanel();
$('#bMenu').onclick = () => S.family && settingsPanel();
$('#bElder').onclick = () => { if (!teller()) return toast('Start a film first'); isElder() ? exitElder() : enterElder(); };
$('#x').onclick = close;
addEventListener('keydown', e => {
  if (e.key === 'Escape' && isOpen()) return close();
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || isOpen() || !$('#elder').hidden) return;
  if (S.view === 'film') { if (e.key === 'ArrowRight') $('#next').click(); if (e.key === 'ArrowLeft') $('#prev').click(); if (e.key === ' ') { e.preventDefault(); playFilm(); } if (e.key === 'Escape') setView('path'); return; }
  pathKey(e);
});
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (S.view === 'path' && S.snap) renderPath(pathHandlers); }, 200); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
boot().catch(e => { console.error(e); toast('Something went wrong loading Rooted: ' + e.message, 6000); });
