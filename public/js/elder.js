// Elder mode: one big button does everything. The elder taps, talks, taps again.
// Rooted transcribes, asks a gentle follow-up out loud, and when the story is clear it arranges,
// links the people and saves the chapter by itself (marked "to check" for the family).
import { $, esc, toast, asrLang, sleep, ylab } from './util.js';
import { S, teller, storiesOf, displayName, emit } from './state.js';
import { followup, arrange, transcribe, say, stopSpeaking, asrOn } from './ai.js';
import { canRecord, startRecording } from './recorder.js';
import { commit, autoPeople } from './story.js';
import { relationTo } from './kin.js';

let msgs = [], clips = [], state = 'idle', rec = null, sr = null, srText = '', question = '', heard = '', savedMsg = '';
const el = () => $('#elder');
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

export function isElder() { return document.body.classList.contains('elder'); }
export function enterElder() {
  document.body.classList.add('elder'); S.elder = true; try { localStorage.setItem('rooted_elder', '1'); } catch {}
  msgs = []; clips = []; state = 'idle'; heard = ''; savedMsg = '';
  el().hidden = false; draw(); nextQuestion();
}
export function exitElder() {
  stopSpeaking(); rec?.cancel(); rec = null; try { sr?.abort(); } catch {}
  document.body.classList.remove('elder'); S.elder = false; try { localStorage.removeItem('rooted_elder'); } catch {}
  el().hidden = true; $('#elderBack')?.remove(); emit('go', 'path');
}
export function showElderHome() { el().hidden = false; $('#elderBack')?.remove(); draw(); }

function draw() {
  const p = teller(); if (!p) return;
  const label = { idle: ['🎙', 'Tap to talk'], rec: ['■', 'Tap when finished'], busy: ['…', 'Listening'], speak: ['🔊', 'Speaking'] }[state];
  el().innerHTML = `<div class="etop"><b style="font:600 24px 'Cormorant Garamond',serif">Rooted · ${esc(displayName(p))}</b>
      <button class="ebtn hold" id="eExit" aria-label="Hold to leave elder mode"><i></i>Hold to exit</button></div>
    <div class="hello">${esc(displayName(p))}, tell us a story</div>
    <div class="eq" id="eq">${esc(question || '...')}</div>
    <div class="heard">${heard ? '“' + esc(heard) + '”' : ''}</div>
    <button class="big ${state === 'rec' ? 'rec' : state === 'busy' || state === 'speak' ? 'busy' : ''}" id="eBig" aria-label="${label[1]}"><span class="ic">${label[0]}</span>${label[1]}</button>
    <div class="saved" id="eSaved">${esc(savedMsg)}</div>
    <div class="erow">
      <button class="ebtn" id="eAgain">🔊 Hear the question again</button>
      <button class="ebtn" id="eNew">↻ Ask something else</button>
      <button class="ebtn" id="eDone">✓ Finished for today</button>
      <button class="ebtn" id="eFilm">▶ Watch my film (${storiesOf(p.id).length})</button>
    </div>
    ${!canRecord() && !SR ? '<p class="lead">This browser cannot record. Please open Rooted in Chrome or Safari.</p>' : ''}`;
  $('#eBig').onclick = big;
  $('#eAgain').onclick = () => question && speak(question);
  $('#eNew').onclick = () => { if (state === 'idle') { msgs = []; nextQuestion(true); } };
  $('#eDone').onclick = finishToday;
  $('#eFilm').onclick = () => {
    stopSpeaking(); el().hidden = true;
    if (!$('#elderBack')) { const b = document.createElement('button'); b.id = 'elderBack'; b.className = 'tb pri'; b.textContent = '⟵ Back to talking'; b.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:calc(70px + var(--safe-t));z-index:9;font-size:18px;min-height:52px'; b.onclick = showElderHome; document.body.appendChild(b); }
    emit('go', 'film'); emit('play');
  };
  const ex = $('#eExit'); let t;
  const down = () => { ex.classList.add('down'); t = setTimeout(exitElder, 1400); }, up = () => { ex.classList.remove('down'); clearTimeout(t); };
  ex.onpointerdown = down; ex.onpointerup = ex.onpointerleave = ex.onpointercancel = up;
  ex.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') exitElder(); };
}
const lang = () => asrLang(teller()?.language) || 'auto';
async function speak(text) { const prev = state; state = 'speak'; draw(); await say(text, lang(), .85); if (state === 'speak') state = prev === 'speak' ? 'idle' : prev; draw(); }

async function nextQuestion(fresh) {
  const p = teller(); state = 'busy'; heard = ''; draw();
  const known = storiesOf(p.id).map(s => `${ylab(s)} ${s.title}`);
  // On a fresh start, lean on the next "ask next time" question the family already has.
  const pending = storiesOf(p.id).flatMap(s => s.ask || []).filter(Boolean);
  let q;
  if (!msgs.length && pending.length && !fresh) q = pending[Math.floor(Math.random() * pending.length)];
  else { try { q = (await followup({ teller: p, known, messages: msgs.map(({ role, content }) => ({ role, content })), mode: 'elder' })).reply; } catch { q = 'What is one happy memory from when you were small?'; } }
  question = q; msgs.push({ role: 'assistant', content: q }); state = 'idle'; draw(); speak(q);
}

async function big() {
  if (state === 'busy') return;
  if (state === 'speak') { stopSpeaking(); state = 'idle'; draw(); }
  if (state === 'idle') {
    stopSpeaking(); srText = '';
    try {
      state = 'busy'; draw();
      if (canRecord()) {
        const button = $('#eBig');
        const recording = await startRecording(l => $('#eBig')?.style.setProperty('--lv', Math.round(l * 30) + 'px'),
          text => { const caption = $('.heard', el()); if (caption) caption.textContent = text; });
        if (!isElder() || el().hidden || !button.isConnected) { recording.cancel(); return; }
        rec = recording;
      }
      if (!asrOn() && SR) { sr = new SR(); sr.lang = { zh: 'zh-CN', ms: 'ms-MY', en: 'en-GB' }[asrLang(teller()?.language)] || 'en-GB'; sr.continuous = true; sr.interimResults = false; sr.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) srText += e.results[i][0].transcript + ' '; }; try { sr.start(); } catch {} }
      if (!rec && !sr) { state = 'idle'; draw(); return toast('This browser cannot use the microphone'); }
      state = 'rec'; draw();
    } catch { toast('Please allow the microphone, then tap again'); state = 'idle'; draw(); }
    return;
  }
  if (state === 'rec') {
    state = 'busy'; draw();
    const out = rec ? await rec.stop() : null; rec = null;
    if (sr) { try { sr.stop(); } catch {} await sleep(600); sr = null; }
    let text = out?.transcript || srText.trim();
    if (!text && out && out.ms > 700 && asrOn()) { try { text = await transcribe(out.blob, out.ext, asrLang(teller()?.language), [teller().name, teller().call_name].filter(Boolean).join(', ')); } catch { /* keep srText */ } }
    if (!text) { state = 'idle'; heard = ''; draw(); return speak('Sorry, I did not catch that. Please tap and try again.'); }
    if (out) clips.push({ ...out, transcript: text });
    heard = text; msgs.push({ role: 'user', content: text }); draw();
    let r; try { r = await followup({ teller: teller(), known: storiesOf(teller().id).map(s => `${ylab(s)} ${s.title}`), messages: msgs.map(({ role, content }) => ({ role, content })), mode: 'elder' }); } catch { r = { reply: 'Thank you. Tell me more?', ready: false }; }
    const answers = msgs.filter(m => m.role === 'user').length;
    if ((r.ready && answers >= 2) || answers >= 5) { await save(); return; }
    question = r.reply; msgs.push({ role: 'assistant', content: r.reply }); state = 'idle'; draw(); speak(r.reply);
  }
}

async function save(next = true) {
  const p = teller(); if (!msgs.some(m => m.role === 'user')) return;
  state = 'busy'; question = 'Thank you. I am writing this down...'; draw();
  try {
    const transcript = msgs.map(m => (m.role === 'assistant' ? 'Historian: ' : displayName(p) + ': ') + m.content).join('\n');
    const people = S.snap.people.filter(x => x.id !== p.id).map(x => ({ id: x.id, name: x.name, call: x.call_name, aliases: x.aliases, relation: relationTo(S.g, p.id, x.id) }));
    const res = await arrange({ teller: p, known: storiesOf(p.id).map(s => `${ylab(s)} ${s.title}`), transcript, people });
    const chapters = res.chapters.map((c, k) => ({ ...c, _k: k }));
    await commit({ items: chapters, ppl: autoPeople(chapters), traits: (res.traits || []).filter(t => chapters[t.chapter]).map(t => ({ ...t, chapterRef: chapters[t.chapter] })), ctx: { msgs, clips }, status: 'draft' });
    savedMsg = '✓ Saved: ' + chapters.map(c => c.title).join(', ');
  } catch (e) { console.error(e); savedMsg = 'Could not save just now. The family can try again later.'; }
  msgs = []; clips = []; heard = ''; state = 'idle'; draw();
  await speak('Thank you. That story is saved.');
  if (next) nextQuestion(true);
}
async function finishToday() {
  if (state === 'rec') { rec?.cancel(); rec = null; try { sr?.abort(); } catch {} }
  if (msgs.some(m => m.role === 'user')) await save(false);
  state = 'idle'; question = 'Thank you for sharing today. See you next time!'; draw(); speak(question);
}
