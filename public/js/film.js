// The film: each chapter is a full-screen old-photo scene with their words as subtitles.
// Plays their real recorded voice when there is one, otherwise reads the words aloud.
import { $, $$, esc, sleep, ylab, era, open, close, toast, langOf, pronoun } from './util.js';
import { svgScene, SCENES, SCENE_LBL } from './scenes.js';
import { S, teller, storiesOf, mentionsIn, ageAt, displayName, refresh, emit } from './state.js';
import { relationTo } from './kin.js';
import { say, stopSpeaking } from './ai.js';

const N = 64;
let playing = false, film = false, prog = 0, dur = 8, tick = null, audio = null;
const L = () => (teller() ? storiesOf(teller().id) : []);
const stage = $('#stage');

export function renderFilm(i = S.cur) {
  const list = L(); if (!list.length) { $('#head').innerHTML = ''; $('#subs').innerHTML = ''; $('#track').innerHTML = ''; return; }
  S.cur = (i + list.length) % list.length; const c = list[S.cur], p = teller();
  const old = $$('.scene', stage), s = document.createElement('div'); s.className = 'scene';
  s.innerHTML = c.photo_path ? '<img alt="">' : svgScene(c.scene); stage.prepend(s);
  if (c.photo_path) S.store.mediaUrl(c.photo_path).then(u => { if (u) s.querySelector('img').src = u; else s.innerHTML = svgScene(c.scene); });
  requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('on')));
  old.forEach(o => { o.classList.remove('on'); setTimeout(() => o.remove(), 1300); });
  const e = era(ageAt(p, c));
  $('#head').innerHTML = `<div class="fade"><div class="kick">Chapter ${S.cur + 1} · ${esc(ylab(c))}${e ? ' · ' + esc(e) : ''}${c.status === 'draft' ? ' · to check' : ''}</div><h1 class="title">${esc(c.title)}</h1><div class="place">${esc(c.place || '')}</div></div>`;
  subs();
  $('#track').innerHTML = list.map((x, k) => `<button class="yr ${k === S.cur ? 'on' : ''}" data-k="${k}">${esc(ylab(x))}</button>`).join('');
  $$('#track .yr').forEach(b => b.onclick = () => { stop(); renderFilm(+b.dataset.k); });
  $('#track .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  wave(c); stopVoice();
  $('#note').textContent = c.audio_path ? `Playing ${pronoun(p)[1]} own recorded voice` : 'No recording for this chapter yet, so the words are read aloud.';
}
export function subs() {
  const c = L()[S.cur], p = teller(); if (!c) return;
  const tr = S.lang === 'en' ? c.en : S.lang === 'ms' ? c.ms : '';
  $('#subs').innerHTML = `<div class="fade"><div class="speaker">${esc(displayName(p))}${p.language ? ' · in ' + esc(p.language) : ''}</div><div class="orig">“${esc(c.original || c.summary || c.title)}”</div>${tr && tr !== c.original ? `<div class="tr">${esc(tr)}</div>` : ''}</div>`;
}
function wave(c) {
  const text = c.original || c.title; let h = 0; for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  $('#wave').innerHTML = Array.from({ length: N }, (_, k) => { h = (h * 1103515245 + 12345) >>> 0; const v = .25 + ((h >>> 8) % 100) / 100 * .75 * Math.sin(Math.PI * k / N + .3); return `<i style="height:${Math.max(10, Math.round(v * 100))}%"></i>`; }).join('');
  const cjk = /[一-鿿]/.test(text); dur = Math.max(5, Math.min(60, Math.round(cjk ? [...text].length * .32 : text.split(/\s+/).length * .42))); prog = 0; paint();
}
function paint() {
  const bars = $('#wave').children, n = Math.round(prog * N);
  for (let k = 0; k < bars.length; k++) bars[k].classList.toggle('p', k < n);
  const t = Math.round(prog * dur), f = x => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`;
  $('#time').textContent = `${f(t)} / ${f(Math.round(dur))}`;
}
function stopVoice() { clearInterval(tick); tick = null; playing = false; $('#play').textContent = '▶'; $('#play').setAttribute('aria-label', 'Play'); try { audio?.pause(); } catch {} audio = null; stopSpeaking(); }
export function stop() { film = false; stopVoice(); }

async function voice() {
  stopVoice(); playing = true; $('#play').textContent = '❚❚'; $('#play').setAttribute('aria-label', 'Pause');
  const c = L()[S.cur]; const t0 = performance.now();
  const url = c.audio_path ? await S.store.mediaUrl(c.audio_path) : null;
  if (!playing) return false;
  if (url) {
    audio = new Audio(url);
    return new Promise(res => {
      audio.onloadedmetadata = () => { if (isFinite(audio.duration)) dur = audio.duration; };
      audio.ontimeupdate = () => { if (audio) { prog = Math.min(1, audio.currentTime / (audio.duration || dur)); paint(); } };
      audio.onended = () => { prog = 1; paint(); stopVoice(); res(true); };
      audio.onerror = () => { stopVoice(); res(true); };
      audio.play().catch(() => { stopVoice(); res(false); });
    });
  }
  tick = setInterval(() => { prog = Math.min(1, (performance.now() - t0) / (dur * 1000)); paint(); }, 100);
  const text = c.original || c.summary || c.title;
  await say(text, langOf(text));
  if (!playing) return false;
  while (playing && prog < 1) await sleep(100);
  prog = 1; paint(); stopVoice(); return true;
}
export async function playFilm() {
  if (!L().length) return;
  if (playing) { stop(); return; }
  film = true;
  while (film) {
    const ok = await voice(); if (!ok || !film) break;
    await sleep(1400); if (!film) break;
    if (S.cur === L().length - 1) { film = false; credits(); break; }
    renderFilm(S.cur + 1);
  }
}
export function initFilmControls(onAdd) {
  $('#play').onclick = playFilm;
  $('#wave').onclick = () => { if (!playing) playFilm(); };
  $('#prev').onclick = () => { stop(); renderFilm(S.cur - 1); };
  $('#next').onclick = () => { stop(); if (S.cur === L().length - 1) return credits(); renderFilm(S.cur + 1); };
  $$('#lang button').forEach(b => b.onclick = () => { S.lang = b.dataset.l; $$('#lang button').forEach(x => x.classList.toggle('on', x === b)); subs(); });
  $('#bMore').onclick = () => chapterPanel(L()[S.cur], onAdd);
}

/* ---------- chapter details / edit ---------- */
export function chapterPanel(c, onAdd) {
  if (!c) return; stop(); const p = teller();
  const ppl = mentionsIn(c.id);
  const pane = open(`<div class="kick">Chapter · ${esc(ylab(c))}</div><h2>${esc(c.title)}</h2><div class="lead">${esc(c.place || '')}</div>
    ${c.status === 'draft' ? `<div class="ready" style="margin-top:14px"><span>Recorded in elder mode. Check the details, then mark it as checked.</span><button class="btn sm amb" id="pub">Mark as checked</button></div>` : ''}
    ${c.summary ? `<p class="q" style="font-size:22px">${esc(c.summary)}</p>` : ''}
    <h3>People in this chapter</h3><div class="chips">${ppl.map(l => `<span>${esc(displayName(l.person))}${relationTo(S.g, p.id, l.person.id) ? ' · ' + esc(relationTo(S.g, p.id, l.person.id)) : ''}</span>`).join('') || '<span>None linked yet</span>'}</div>
    <h3>Ask ${esc(displayName(p))} next time</h3>${(c.ask || []).map(q => `<div class="q" style="font-size:22px;margin:10px 0">${esc(q)}</div>`).join('') || '<p class="lead">No questions yet.</p>'}
    <div class="row"><button class="btn" id="more">Continue this story</button></div>
    <h3>Edit</h3>
    <div class="g2"><input type="text" id="ey" value="${esc(c.is_today ? 'Today' : c.year ?? '')}" placeholder="Year" aria-label="Year"><input type="text" id="et" value="${esc(c.title)}" aria-label="Title"></div>
    <div class="g2" style="margin-top:8px"><select id="es" aria-label="Scene">${SCENES.map(s => `<option value="${s}" ${s === c.scene ? 'selected' : ''}>${SCENE_LBL[s]}</option>`).join('')}</select><input type="text" id="ep" value="${esc(c.place || '')}" placeholder="Place" aria-label="Place"></div>
    <div class="fld"><label>In ${esc(displayName(p))}'s words</label><textarea id="eo">${esc(c.original || '')}</textarea><label>English</label><textarea id="ee">${esc(c.en || '')}</textarea><label>Bahasa Malaysia</label><textarea id="em">${esc(c.ms || '')}</textarea></div>
    <div class="row"><button class="btn amb" id="save">Save changes</button></div>
    <h3>Photo and voice</h3><div class="lead">Replace the drawn scene with a real photo, or attach ${esc(pronoun(p)[1])} voice recording.</div>
    <div class="row"><label class="btn ghost" style="cursor:pointer">Choose photo<input type="file" accept="image/*" id="ph" hidden></label>${c.photo_path ? '<button class="btn ghost" id="rmph">Remove photo</button>' : ''}
    <label class="btn ghost" style="cursor:pointer">Attach voice file<input type="file" accept="audio/*" id="au" hidden></label></div>
    <div class="row" style="margin-top:30px"><button class="btn danger" id="del">Delete chapter</button></div>`);
  const pub = $('#pub', pane); if (pub) pub.onclick = async () => { await S.store.update('stories', c.id, { status: 'published' }); await refresh(); toast('Marked as checked'); close(); };
  $('#more', pane).onclick = () => onAdd?.({ story: c });
  $('#save', pane).onclick = async () => {
    const v = $('#ey', pane).value.trim(), today = /today|now|kini|现在/i.test(v), m = v.match(/\d{4}/);
    await S.store.update('stories', c.id, { is_today: today, year: today ? null : m ? +m[0] : null, approx: /c\.|~|about|sekitar/i.test(v), title: $('#et', pane).value.trim() || c.title, scene: $('#es', pane).value, place: $('#ep', pane).value.trim(), original: $('#eo', pane).value.trim(), en: $('#ee', pane).value.trim(), ms: $('#em', pane).value.trim() });
    await refresh(); toast('Saved'); close();
  };
  $('#ph', pane).onchange = async e => {
    const f = e.target.files[0]; if (!f) return; toast('Uploading photo...');
    const blob = await shrink(f); const path = await S.store.upload(S.family.id, blob, 'jpg');
    await S.store.update('stories', c.id, { photo_path: path }); await refresh(); toast('Photo added'); close();
  };
  const rmph = $('#rmph', pane); if (rmph) rmph.onclick = async () => { await S.store.update('stories', c.id, { photo_path: null }); await refresh(); close(); };
  $('#au', pane).onchange = async e => {
    const f = e.target.files[0]; if (!f) return; if (f.size > 24e6) return toast('That file is too big (max 24 MB)');
    toast('Uploading voice...'); const ext = (f.name.split('.').pop() || 'm4a').toLowerCase().replace(/[^a-z0-9]/g, '');
    const path = await S.store.upload(S.family.id, f, ext); await S.store.update('stories', c.id, { audio_path: path }); await refresh(); toast('Voice attached'); close();
  };
  let sure = false;
  $('#del', pane).onclick = async e => { if (!sure) { sure = true; e.target.textContent = 'Tap again to delete'; return; } await S.store.remove('stories', c.id); await refresh(); toast('Chapter deleted'); close(); emit('go', 'path'); };
}
export function shrink(file, max = 1600) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)), cv = document.createElement('canvas'); cv.width = img.width * k; cv.height = img.height * k; cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); cv.toBlob(b => b ? res(b) : rej(new Error('image')), 'image/jpeg', .82); };
    img.onerror = rej; img.src = URL.createObjectURL(file);
  });
}

/* ---------- end credits ---------- */
export function credits() {
  stop(); const p = teller(), list = L(), last = list.at(-1), [, , self] = pronoun(p);
  const mems = (S.snap.memories || []).filter(m => m.person_id === p.id);
  const interviewers = [...new Set((S.snap.members || []).map(m => m.display_name).filter(Boolean))];
  const pane = open(`<div class="credits roll"><div class="kick">A Rooted family film</div><h2 style="font-size:56px">The Life of ${esc(p.name)}</h2>${p.other_name ? `<p class="zh">${esc(p.other_name)}</p>` : ''}
    <h3>Starring</h3><p>${esc(p.name)}, as ${self}</p>${p.language ? `<h3>Told in</h3><p>${esc(p.language)}, with love</p>` : ''}
    <h3>Interviewed by</h3><p>${interviewers.map(esc).join(', ') || 'The family'}</p>
    ${mems.length ? `<h3>With memories from</h3>${[...new Set(mems.map(m => m.author_name || 'Family'))].map(n => `<p>${esc(n)}</p>`).join('')}` : ''}
    <h3>Chapters</h3>${list.map(c => `<p>${esc(ylab(c))} · ${esc(c.title)}</p>`).join('')}
    <h3>Made with</h3><p>Rooted · built with ILMUcode</p>${last ? `<p class="zh" style="margin-top:60px">${esc(last.original || '')}</p>` : ''}
    <div class="row" style="justify-content:center;margin-top:40px"><button class="btn" id="again">Watch again</button><button class="btn ghost" id="topath">Back to the path</button></div></div>`);
  $('#again', pane).onclick = () => { close(); renderFilm(0); playFilm(); };
  $('#topath', pane).onclick = () => { close(); emit('go', 'path'); };
}
