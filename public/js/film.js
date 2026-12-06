// Film presentation, playback controls and chapter editing.
import { $, $$, esc, ylab, era, open, close, toast, pronoun } from './util.js';
import { svgScene, SCENES, SCENE_LBL } from './scenes.js';
import { S, teller, storiesOf, mentionsIn, ageAt, displayName, refresh, emit } from './state.js';
import { relationTo } from './kin.js';
import { FilmPlayer } from './film-player.js';
import { narration, recordingPaths } from './film-media.js';

const L = () => teller() ? storiesOf(teller().id) : [];
let lastMode, duration = 0;
const player = new FilmPlayer(paint, preference => {
  if (S.cur === L().length - 1) return credits();
  renderFilm(S.cur + 1, preference);
  player.play();
});

export function renderFilm(i = S.cur, preference = null) {
  const list = L();
  if (!list.length) {
    stop();
    for (const id of ['head', 'subs', 'track']) document.getElementById(id).replaceChildren();
    return;
  }
  S.cur = (i + list.length) % list.length;
  const c = list[S.cur], p = teller(), stage = $('#stage');
  const old = $$('.scene', stage), s = document.createElement('div');
  s.className = 'scene';
  s.innerHTML = svgScene(c.scene);
  stage.prepend(s);
  if (c.photo_path) S.store.mediaUrl(c.photo_path).then(url => {
    if (!url || !s.isConnected) return;
    const img = new Image();
    img.alt = '';
    img.onload = () => s.replaceChildren(img);
    img.src = url;
  }).catch(() => {});
  requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('on')));
  old.forEach(o => { o.classList.remove('on'); setTimeout(() => o.remove(), 1200); });
  const e = era(ageAt(p, c));
  $('#head').innerHTML = '<div class="fade"><div class="kick">Chapter ' + (S.cur + 1) + ' of ' + list.length + ' · ' + esc(ylab(c)) + (e ? ' · ' + esc(e) : '') + (c.status === 'draft' ? ' · to check' : '') + '</div><h1 class="title">' + esc(c.title) + '</h1><div class="place">' + esc(c.place) + '</div></div>';
  $('#track').innerHTML = list.map((x, k) => '<button class="yr ' + (k === S.cur ? 'on' : '') + '" data-k="' + k + '" aria-label="' + esc(ylab(x) + ', ' + x.title) + '"' + (k === S.cur ? ' aria-current="step"' : '') + '>' + esc(ylab(x)) + '</button>').join('');
  $$('#track .yr').forEach(b => b.onclick = () => renderFilm(+b.dataset.k));
  $('#track .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  let seed = 5381;
  for (const ch of c.original || c.title) seed = Math.imul(seed, 33) ^ ch.codePointAt(0);
  $('#wave').innerHTML = Array.from({ length: 64 }, (_, k) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const h = 16 + Math.round(80 * (seed / 4294967296) * Math.sin(Math.PI * (k + 8) / 80));
    return '<i style="height:' + h + '%"></i>';
  }).join('');
  lastMode = null;
  player.load(c, S.store, preference);
  // load() stops the previous chapter before setting the new one.
  subs();
}

export function subs() {
  const c = L()[S.cur], p = teller();
  if (!c || !p) return;
  const tr = S.lang === 'none' ? '' : c[S.lang];
  $('#subs').innerHTML = '<div class="fade"><div class="speaker">' + esc(displayName(p)) + (p.language ? ' · in ' + esc(p.language) : '') + '</div><div class="orig">“' + esc(c.original || c.summary || c.title) + '”</div>' + (tr ? '<div class="tr" lang="' + S.lang + '">' + esc(tr) + '</div>' : '') + '</div>';
}

function clock(seconds) {
  const n = Math.max(0, Math.floor(seconds + .001));
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
}

function paint(state) {
  const c = L()[S.cur], p = teller();
  if (!c || !p) return;
  S.lang = state.mode;
  if (lastMode !== S.lang) {
    lastMode = S.lang;
    $$('#lang button').forEach(b => {
      const selected = b.dataset.l === S.lang;
      b.classList.toggle('on', selected);
      b.setAttribute('aria-pressed', String(selected));
    });
    subs();
  }
  $('#play').textContent = state.playing ? '❚❚' : '▶';
  $('#play').setAttribute('aria-label', state.playing ? 'Pause' : 'Play');
  const name = displayName(p), words = narration(c, S.lang);
  const lang = S.lang === 'ms' ? 'Bahasa Malaysia' : 'English';
  let note;
  if (state.original) note = (state.playing ? 'Playing ' : 'Listen to ') + name + "'s real voice";
  else if (S.lang === 'none') note = "No recording yet · AI voice reading " + name + "'s words";
  else if (words.translated) note = 'AI voice reading the ' + lang + ' translation';
  else note = lang + " translation unavailable · reading " + name + "'s own words";
  $('#note').textContent = state.message || note;
  duration = state.duration;
  const wave = $('#wave'), ratio = duration ? Math.min(1, state.elapsed / duration) : 0;
  const bars = wave.children;
  const activeBars = Math.round(ratio * bars.length);
  for (let k = 0; k < bars.length; k++) bars[k].classList.toggle('p', k < activeBars);
  wave.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
  const estimated = player.chapter?.spokenDuration > 0;
  const time = clock(state.elapsed) + ' / ' + (duration ? (estimated ? '~' : '') + clock(duration) : '--:--');
  wave.setAttribute('aria-valuetext', time);
  $('#time').textContent = time;
}

export function stop() { player.stop(); }
export function playFilm() {
  if (!L().length) return;
  if (player.chapter?.playing) return stop();
  if (player.chapter?.story.id !== L()[S.cur].id) renderFilm(S.cur);
  return player.play();
}

export function initFilmControls(onAdd) {
  $('#play').onclick = playFilm;
  const wave = $('#wave');
  wave.tabIndex = 0;
  wave.setAttribute('role', 'slider');
  wave.setAttribute('aria-label', 'Seek within this chapter');
  wave.setAttribute('aria-valuemin', '0');
  wave.setAttribute('aria-valuemax', '100');
  wave.onclick = e => {
    if (!duration) return player.play();
    const box = wave.getBoundingClientRect();
    player.seek(duration * Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)));
  };
  wave.onkeydown = e => {
    if (!['Home', 'End', 'ArrowRight', 'ArrowLeft'].includes(e.key)) return;
    e.stopPropagation(); e.preventDefault();
    const seconds = Number(wave.getAttribute('aria-valuenow')) * duration / 100;
    player.seek(e.key === 'Home' ? 0 : e.key === 'End' ? duration : seconds + (e.key === 'ArrowRight' ? 5 : -5));
  };
  $('#prev').onclick = () => renderFilm(Math.max(0, S.cur - 1));
  $('#next').onclick = () => S.cur === L().length - 1 ? credits() : renderFilm(S.cur + 1);
  $$('#lang button').forEach(b => b.onclick = () => player.select(b.dataset.l));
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
    <p>Told by ${esc(displayName(p))}, kept by ${esc(S.family.name)}.</p></div>
    <div class="row credit-controls"><button class="btn" id="again">Watch again</button><button class="btn ghost" id="topath">Back to the path</button></div>`);
  $('#again', pane).onclick = () => { close(); renderFilm(0); playFilm(); };
  $('#topath', pane).onclick = () => { close(); emit('go', 'path'); };
}
