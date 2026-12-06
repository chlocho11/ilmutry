// Adding a story: a chat where the AI historian asks follow-up questions until the story is clear,
// then arranges it into chapters, links everyone mentioned to the shared family tree, and saves it.
import { $, $$, esc, ylab, open, close, toast, asrLang, pronoun, uid } from './util.js';
import { svgScene, SCENES, SCENE_LBL } from './scenes.js';
import { S, teller, storiesOf, me, displayName, refresh, person, emit } from './state.js';
import { followup, arrange, transcribe, aiOn, asrOn } from './ai.js';
import { canRecord, startRecording } from './recorder.js';
import { graph, edgeFor, implied, matchPerson, relationTo } from './kin.js';

const REL_LBL = { spouse: 'husband / wife', parent: 'father / mother', child: 'son / daughter', sibling: 'brother / sister', grandchild: 'grandchild', grandparent: 'grandparent', other: 'other / friend' };
const known = p => storiesOf(p.id).map(s => `${ylab(s)} ${s.title}`);
const peopleList = p => S.snap.people.filter(x => x.id !== p.id).map(x => ({ id: x.id, name: x.name, call: x.call_name, aliases: x.aliases, relation: relationTo(S.g, p.id, x.id) }));
const speaker = () => me()?.display_name || 'Me';

/* ===================== chat ===================== */
export function storyChat(opts = {}) {
  const p = teller(); if (!p) return;
  const msgs = [], clips = []; let busy = false, rec = null, lastUnderstood = '', ready = false;
  const gap = opts.gap || (opts.story?.year ? [opts.story.year, opts.story.year] : null);
  if (opts.story) msgs.push({ role: 'assistant', content: `Let's add more to "${opts.story.title}" (${ylab(opts.story)}). ${(opts.story.ask || [])[0] || 'What else do you remember about it?'}` });
  else if (opts.today) msgs.push({ role: 'assistant', content: `What would ${displayName(p)} like the grandchildren to remember? Any advice, a saying, or something ${pronoun(p)[0]} ${pronoun(p)[0] === 'they' ? 'are' : 'is'} proud of.` });

  const pane = open(`<div class="kick">Add a story · ${esc(displayName(p))}</div><h2>Tell me about ${esc(displayName(p))}</h2>
    <div class="lead">Answer in any language, type or tap 🎙 to speak. The historian asks follow-up questions until the story is clear, then turns it into chapters. <span class="tag ${aiOn() ? 'ai' : ''}">${aiOn() ? 'AI historian' : 'Offline: simple questions'}</span></div>
    <div class="chat" id="chat" aria-live="polite"></div>
    <div id="readyBox"></div>
    <div class="composer"><div class="box">
      ${canRecord() ? '<button class="rec" id="rec" aria-label="Record voice">🎙</button>' : ''}
      <textarea id="txt" placeholder="What did ${esc(displayName(p))} say?" rows="2" aria-label="Your answer"></textarea>
      <button class="send" id="send" aria-label="Send">↑</button></div>
      <div class="row" style="justify-content:space-between;margin-top:8px"><span class="meta" id="hint">${canRecord() ? (asrOn() ? (S.cfg.ai?.scribe ? 'ElevenLabs transcribes your voice. The recording is kept for the film.' : 'Voice is transcribed by ILMU and kept for the film.') : 'Voice is kept for the film. Type what was said too.') : ''}</span>
      <button class="btn ghost sm" id="finish" disabled>Make it a chapter →</button></div></div>
    <p class="meta" style="margin-top:6px">Please leave out IC numbers, bank and health details.</p>`);
  const chatEl = $('#chat', pane), txt = $('#txt', pane);

  const draw = (typing) => {
    chatEl.innerHTML = msgs.map((m, i) => `<div class="msg ${m.role === 'assistant' ? 'ai' : 'me'}">${esc(m.content)}${m.clip ? `<div class="vn">🎙 voice note <audio controls preload="none" src="${m.clip.url}"></audio></div>` : ''}</div>`).join('') + (typing ? '<div class="msg ai"><span class="dots"><i></i><i></i><i></i></span></div>' : '');
    $('#readyBox', pane).innerHTML = lastUnderstood ? `<div class="understood"><b>What I understood:</b> ${esc(lastUnderstood)}</div>` : '';
    if (ready) $('#readyBox', pane).innerHTML += `<div class="ready" style="margin-top:10px"><span>I have enough for a chapter.</span><button class="btn sm amb" id="finish2">Make it a chapter →</button><span class="meta">or keep telling me more</span></div>`;
    const f2 = $('#finish2', pane); if (f2) f2.onclick = finish;
    $('#finish', pane).disabled = !msgs.some(m => m.role === 'user');
    const ov = $('#ov'); ov.scrollTop = ov.scrollHeight;
  };
  const ask = async () => {
    busy = true; draw(true);
    try {
      const r = await followup({ teller: p, known: known(p), messages: msgs.map(({ role, content }) => ({ role, content })), mode: 'family', gap });
      msgs.push({ role: 'assistant', content: r.reply }); lastUnderstood = r.understood || lastUnderstood; ready = !!r.ready;
    } catch (e) { msgs.push({ role: 'assistant', content: 'Sorry, I could not reach the historian. You can keep typing, or make it a chapter now.' }); }
    busy = false; draw(); txt.focus();
  };
  const sendText = async (text, clip) => {
    text = (text || '').trim(); if (!text && !clip) return;
    msgs.push({ role: 'user', content: text || '(voice note)', clip }); txt.value = ''; await ask();
  };
  txt.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); $('#send', pane).click(); } };
  const recBtn = $('#rec', pane);
  if (recBtn) recBtn.onclick = async () => {
    if (rec) {
      if (busy) return;
      const r = rec; rec = null; recBtn.disabled = true; recBtn.classList.remove('on'); recBtn.textContent = '🎙';
      const out = await r.stop(); recBtn.disabled = false; if (out.ms < 700) return toast('That was very short. Hold on a little longer.');
      const clip = { ...out, url: URL.createObjectURL(out.blob), transcript: '' }; clips.push(clip);
      if (asrOn()) {
        $('#hint', pane).textContent = 'Transcribing...'; busy = true; draw(true);
        try {
          clip.transcript = out.transcript || await transcribe(out.blob, out.ext, asrLang(p.language), [p.name, p.call_name, ...S.snap.people.map(x => x.call_name || x.name)].filter(Boolean).join(', '));
          busy = false; $('#hint', pane).textContent = 'Check the words, then send.'; draw();
          txt.value = (txt.value ? txt.value + ' ' : '') + clip.transcript; txt.focus();
          txt.dataset.clip = clips.length - 1;
        } catch { busy = false; draw(); $('#hint', pane).textContent = 'Could not transcribe. Type what was said; the voice is still kept.'; txt.dataset.clip = clips.length - 1; }
      } else { txt.dataset.clip = clips.length - 1; $('#hint', pane).textContent = 'Voice kept. Type what was said, then send.'; txt.focus(); }
      return;
    }
    if (busy) return;
    recBtn.disabled = true;
    const hint = $('#hint', pane);
    hint.textContent = 'Opening microphone...';
    try { rec = await startRecording(null, text => { hint.textContent = text; });
      if (!recBtn.isConnected || !$('#ov').classList.contains('on')) { rec.cancel(); rec = null; return; }
      const watch = new MutationObserver(() => {
        if (!recBtn.isConnected || !$('#ov').classList.contains('on') || !rec) {
          watch.disconnect();
          rec?.cancel();
          rec = null;
        }
      });
      watch.observe($('#ov'), { attributes: true, childList: true, subtree: true }); recBtn.classList.add('on'); recBtn.textContent = '■'; $('#hint', pane).textContent = 'Recording... tap ■ to stop'; }
    catch { toast('Could not open the microphone. Check browser permissions.'); }
    finally { recBtn.disabled = false; }
  };
  // a pending voice clip goes with the next sent message
  $('#send', pane).onclick = () => { if (busy) return; const ci = txt.dataset.clip; delete txt.dataset.clip; sendText(txt.value, ci != null ? clips[+ci] : null); };
  const finish = async () => {
    if (!msgs.some(m => m.role === 'user')) return;
    if (rec) { rec.cancel(); rec = null; }
    const transcript = msgs.map(m => (m.role === 'assistant' ? 'Historian: ' : speaker() + ': ') + m.content).join('\n');
    open(`<div class="kick">Arranging</div><h2>Writing ${esc(displayName(p))}'s chapter</h2><div class="load"><span class="dots"><i></i><i></i><i></i></span><span id="lt">Finding the years and places...</span></div>`);
    const tips = ['Finding the years and places...', 'Keeping their own words...', 'Translating to English and BM...', 'Linking the people mentioned...'];
    let k = 0; const iv = setInterval(() => { const l = $('#lt'); if (l) l.textContent = tips[++k % tips.length]; }, 1600);
    const res = await arrange({ teller: p, known: known(p), transcript, people: peopleList(p), gap });
    clearInterval(iv);
    review(res, { msgs, clips, story: opts.story, back: () => storyChat(opts) });
  };
  $('#finish', pane).onclick = finish;
  if (opts.question) { msgs.push({ role: 'assistant', content: opts.question }); draw(); }
  else if (!msgs.length) ask(); else draw();
}

/* ===================== people decisions ===================== */
function collectMentions(chapters, p) {
  const map = new Map();
  chapters.forEach((c, ci) => (c.people || []).forEach(m => {
    const key = (m.match_id && person(m.match_id) ? 'id:' + m.match_id : 'n:' + (m.name || m.mention).toLowerCase().replace(/^(your|my|his|her|our)\s+/, ''));
    if (key === 'id:' + p.id || (m.name || '').toLowerCase() === (p.call_name || '').toLowerCase()) return;
    const e = map.get(key) || { key, mention: m.mention || m.name, name: m.name || m.mention, relation: m.relation, chapters: new Set(), match: m.match_id && person(m.match_id) ? person(m.match_id) : matchPerson(S.snap.people, m.name || m.mention, p.id) || matchPerson(S.snap.people, m.mention, p.id) };
    e.chapters.add(ci); if (!e.relation && m.relation) e.relation = m.relation;
    // No name match, but the storyteller already has exactly one husband/wife (or one parent of that gender): it is them.
    if (!e.match && e.relation) {
      const g = S.g, kids = k => [...(g[k].get(p.id) || [])].map(person).filter(Boolean);
      const sex = /mother|mak|ibu|ma\b|妈|母/i.test(e.mention + e.name) ? 'f' : /father|ayah|bapa|pa\b|爸|父/i.test(e.mention + e.name) ? 'm' : null;
      const pool = e.relation === 'spouse' ? kids('spouses') : e.relation === 'parent' ? kids('parents').filter(x => !sex || x.gender === sex) : [];
      if (pool.length === 1) e.match = pool[0];
    }
    map.set(key, e);
  }));
  return [...map.values()].map(e => ({ ...e, action: e.match ? 'link' : 'new', personId: e.match?.id || null, gender: /mother|mak|grandma|wife|sister|aunt|daughter|ma\b|婆|妈|姐|妹/i.test(e.mention + ' ' + e.name) ? 'f' : /father|ayah|grandpa|husband|brother|uncle|son|kong|公|爸|哥|弟/i.test(e.mention + ' ' + e.name) ? 'm' : 'u' }));
}

/* ===================== review ===================== */
function review(res, ctx) {
  const p = teller();
  const items = res.chapters.map((c, k) => ({ keep: true, ...c, _k: k }));
  const traits = (res.traits || []).filter(t => items[t.chapter]);
  const ppl = collectMentions(items, p);
  const updateExisting = { on: !!ctx.story };
  const others = S.snap.people.filter(x => x.id !== p.id);
  const draw = () => {
    const pane = open(`<div class="kick">Check before saving</div><h2>${items.length} ${items.length === 1 ? 'chapter' : 'chapters'} found</h2>
      <div class="lead">${res.source === 'ai' ? 'The historian dated, placed and translated the story. Fix anything it got wrong.' : 'Offline guess: years and places were picked with simple rules. With the AI key set, this is done properly.'} <span class="tag ${res.source === 'ai' ? 'ai' : ''}">${res.source === 'ai' ? 'Arranged by AI' : 'Simple guess'}</span></div>
      ${ctx.story ? `<label class="ready" style="margin-top:14px"><input type="checkbox" id="upd" ${updateExisting.on ? 'checked' : ''}> Add the first chapter's details into "${esc(ctx.story.title)}" instead of making a new stop</label>` : ''}
      ${items.map((c, k) => `<div class="card ${c.keep ? '' : 'off'}" data-k="${k}"><div><div class="vig">${svgScene(c.scene)}</div><label class="meta" style="display:flex;gap:6px;margin-top:10px;align-items:center"><input type="checkbox" data-f="keep" ${c.keep ? 'checked' : ''}> Keep</label></div>
        <div class="fld" style="margin:0">
          <div class="g2"><input type="text" data-f="yl" value="${esc(c.today ? 'Today' : c.year ?? '')}" placeholder="Year" aria-label="Year"><input type="text" data-f="title" value="${esc(c.title)}" aria-label="Title"></div>
          <div class="g2"><select data-f="scene" aria-label="Scene">${SCENES.map(s => `<option value="${s}" ${s === c.scene ? 'selected' : ''}>${SCENE_LBL[s]}</option>`).join('')}</select><input type="text" data-f="place" value="${esc(c.place)}" placeholder="Place" aria-label="Place"></div>
          ${c.summary ? `<div class="sum">${esc(c.summary)}</div>` : ''}
          <label>In ${esc(displayName(p))}'s words</label><textarea data-f="original" style="font-family:'Noto Serif SC',serif">${esc(c.original)}</textarea>
          <label>English</label><textarea data-f="en" placeholder="Translation">${esc(c.en)}</textarea>
          <label>Bahasa Malaysia</label><textarea data-f="ms" placeholder="Terjemahan">${esc(c.ms)}</textarea>
          <div class="meta">${c.approx && !c.today ? 'Year estimated · ' : ''}${c.ask?.length ? 'Ask next time: ' + esc(c.ask.join(' · ')) : ''}</div></div></div>`).join('')}
      ${ppl.length ? `<h3>People mentioned · connect them to the family</h3><div class="lead">Each person exists once in the family tree. Link to someone already there, or add them.</div>
        ${ppl.map((m, i) => `<div class="who-row" data-i="${i}"><div><b>${esc(m.mention)}</b><small>in ${[...m.chapters].map(ci => esc(items[ci].title)).join(', ')}</small></div><div class="opts">
          <select data-w="pick" aria-label="Who is ${esc(m.mention)}">
            ${others.map(o => `<option value="${esc(o.id)}" ${m.action === 'link' && m.personId === o.id ? 'selected' : ''}>Same as ${esc(displayName(o))}${o.call_name && o.call_name !== o.name ? ' (' + esc(o.name) + ')' : ''}</option>`).join('')}
            <option value="__new" ${m.action === 'new' ? 'selected' : ''}>+ New person</option><option value="__skip" ${m.action === 'skip' ? 'selected' : ''}>Don't link</option></select>
          ${m.action === 'new' ? `<input type="text" data-w="name" value="${esc(m.name)}" aria-label="Name">
          <div class="g2"><select data-w="rel" aria-label="Relation">${Object.entries(REL_LBL).map(([k, v]) => `<option value="${k}" ${m.relation === k ? 'selected' : ''}>${esc(displayName(p))}'s ${v}</option>`).join('')}<option value="" ${!m.relation ? 'selected' : ''}>Not sure yet</option></select>
          <select data-w="gender" aria-label="Gender"><option value="u">-</option><option value="f" ${m.gender === 'f' ? 'selected' : ''}>female</option><option value="m" ${m.gender === 'm' ? 'selected' : ''}>male</option></select></div>` : m.action === 'link' && !relationTo(S.g, p.id, m.personId) ? `<select data-w="rel" aria-label="Relation"><option value="">Not connected yet: how are they related?</option>${Object.entries(REL_LBL).map(([k, v]) => `<option value="${k}" ${m.relation === k ? 'selected' : ''}>${esc(displayName(p))}'s ${v}</option>`).join('')}</select>` : m.action === 'link' ? `<small class="meta">${esc(displayName(p))}'s ${esc(relationTo(S.g, p.id, m.personId))}</small>` : ''}
          </div></div>`).join('')}` : ''}
      ${traits.length ? `<h3>Character noticed</h3><div class="chips">${traits.map(t => `<span>${esc(t.zh || '')} ${esc(t.en)}</span>`).join('')}</div><div class="lead" style="margin-top:6px">${traits.map(t => esc(t.why)).join(' ')}</div>` : ''}
      <div class="row"><button class="btn amb" id="place">Save to the life path →</button><button class="btn ghost" id="back">Back to the chat</button></div>`);
    $$('.card', pane).forEach(cd => { const c = items[+cd.dataset.k]; $$('[data-f]', cd).forEach(el => { el.oninput = el.onchange = () => {
      const k = el.dataset.f;
      if (k === 'keep') { c.keep = el.checked; cd.classList.toggle('off', !c.keep); }
      else if (k === 'yl') { const v = el.value.trim(); c.today = /today|now|kini|现在/i.test(v); const m = v.match(/\d{4}/); c.year = c.today ? null : m ? +m[0] : null; c.approx = /c\.|~|about|sekitar/i.test(v); }
      else if (k === 'scene') { c.scene = el.value; cd.querySelector('.vig').innerHTML = svgScene(c.scene); }
      else c[k] = el.value;
    }; }); });
    $$('.who-row', pane).forEach(row => { const m = ppl[+row.dataset.i]; $$('[data-w]', row).forEach(el => { el.onchange = el.oninput = () => {
      const w = el.dataset.w;
      if (w === 'pick') { m.action = el.value === '__new' ? 'new' : el.value === '__skip' ? 'skip' : 'link'; m.personId = m.action === 'link' ? el.value : null; draw(); }
      else if (w === 'name') m.name = el.value; else if (w === 'rel') m.relation = el.value || null; else if (w === 'gender') m.gender = el.value;
    }; }); });
    const upd = $('#upd', pane); if (upd) upd.onchange = () => updateExisting.on = upd.checked;
    $('#back', pane).onclick = ctx.back;
    $('#place', pane).onclick = async e => {
      e.target.disabled = true; e.target.textContent = 'Saving...';
      try { const ids = await commit({ items: items.filter(c => c.keep), ppl, traits: traits.filter(t => items[t.chapter].keep).map(t => ({ ...t, chapterRef: items[t.chapter] })), ctx, status: 'published', updateStory: updateExisting.on ? ctx.story : null }); close(); emit('saved', ids); }
      catch (err) { console.error(err); e.target.disabled = false; e.target.textContent = 'Save to the life path →'; toast('Could not save: ' + err.message); }
    };
  };
  draw();
}

/* ===================== save ===================== */
// Best voice clip for a chapter: the one whose transcript shares the most words with the chapter's text.
function bestClip(clips, c) {
  if (!clips.length) return null;
  const words = s => new Set(String(s || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
  const cw = words(c.original + ' ' + c.summary); let best = null, sc = -1;
  for (const k of clips) { const t = words(k.transcript); let n = 0; for (const w of t) if (cw.has(w)) n++; const s = n + (k.used ? -1000 : 0); if (s > sc) { sc = s; best = k; } }
  if (clips.length > 1 && sc <= 0) return null;
  best.used = true; return best;
}

export async function commit({ items, ppl, traits = [], ctx = {}, status = 'published', updateStory = null }) {
  const p = teller(), fid = S.family.id, st = S.store;
  let people = [...S.snap.people], rels = [...S.snap.relations];
  const g = () => graph(people, rels);
  const addEdge = async e => {
    if (!e || e.a === e.b) return;
    const row = await st.insert('relations', { family_id: fid, ...e }); rels.push(row);
    for (const x of implied(g(), e)) { const r2 = await st.insert('relations', { family_id: fid, a: x.a, b: x.b, kind: x.kind }); rels.push(r2); }
  };
  // 1. people: create new ones, connect them (and anything that connection implies)
  const idFor = new Map();
  for (const m of ppl) {
    if (m.action === 'skip') continue;
    let pid = m.personId;
    if (m.action === 'new') {
      const name = (m.name || m.mention || '').trim(); if (!name) continue;
      const again = matchPerson(people, name, p.id);
      if (again && again.name.toLowerCase() === name.toLowerCase()) pid = again.id;
      else {
        const kinish = /^(ah|mak|pak|tok|atuk|nenek|uncle|auntie|aunty|paati|thatha|amma|appa)\b/i.test(name) || /[公婆妈爸哥姐弟妹叔姨舅]/.test(name);
        const row = await st.insert('people', { family_id: fid, name, call_name: kinish ? name : null, gender: m.gender || 'u', aliases: m.mention && m.mention !== name ? [m.mention] : [] });
        people.push(row); pid = row.id;
      }
    }
    if (!pid) continue;
    idFor.set(m.key, pid);
    if (m.relation && !relationTo(g(), p.id, pid)) await addEdge(edgeFor(p.id, pid, m.relation));
  }
  // 2. stories (with the best matching voice clip), 3. mentions
  const created = [];
  for (const [ci, c] of items.entries()) {
    const clip = bestClip(ctx.clips || [], c);
    const audio_path = clip ? await st.upload(fid, clip.blob, clip.ext).catch(() => null) : null;
    const row = { family_id: fid, person_id: p.id, year: c.today ? null : c.year, approx: !!c.approx, is_today: !!c.today, title: c.title || 'A memory', place: c.place || '', scene: SCENES.includes(c.scene) ? c.scene : 'generic', original: c.original || '', en: c.en || c.original || '', ms: c.ms || c.original || '', summary: c.summary || '', ask: c.ask || [], status };
    let story;
    if (ci === 0 && updateStory) {
      const u = updateStory, join = (a, b) => [a, b].filter(Boolean).join(' ');
      story = await st.update('stories', u.id, { original: join(u.original, row.original), en: join(u.en, row.en), ms: join(u.ms, row.ms), summary: row.summary || u.summary, ask: row.ask.length ? row.ask : u.ask, place: u.place || row.place, year: u.year ?? row.year, ...(audio_path && !u.audio_path ? { audio_path } : {}) });
    } else story = await st.insert('stories', { ...row, audio_path });
    created.push(story); c._id = story.id;
    for (const m of ppl) { const pid = idFor.get(m.key); if (pid && m.chapters.has(c._k ?? ci)) await st.link(story.id, pid, m.mention); }
  }
  // 4. traits
  const existing = new Set(S.snap.traits.filter(t => t.person_id === p.id).map(t => t.en.toLowerCase()));
  for (const t of traits) if (!existing.has(t.en.toLowerCase()) && t.chapterRef?._id) await st.insert('traits', { family_id: fid, person_id: p.id, zh: t.zh || '', en: t.en, why: t.why || '', story_id: t.chapterRef._id });
  // 5. keep the conversation (text only)
  if (ctx.msgs?.length) await st.insert('chats', { family_id: fid, person_id: p.id, messages: ctx.msgs.map(({ role, content }) => ({ role, content })), status: 'done' }).catch(() => {});
  await refresh();
  return created.map(s => s.id);
}

// Elder mode: link people automatically (no review screen); stories are saved as "to check".
export function autoPeople(chapters) {
  return collectMentions(chapters.map((c, k) => ({ ...c, _k: k })), teller());
}
