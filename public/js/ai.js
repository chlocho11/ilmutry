// Talks to our own /api (which holds the AI key). Falls back to simple rules when AI is unavailable,
// so the app keeps working offline or before the key is set.
import { S } from './state.js';
import { asrLang, langOf } from './util.js';

async function headers(extra = {}) {
  const t = await S.store.token?.();
  return { ...(t ? { Authorization: 'Bearer ' + t } : {}), ...extra };
}
export const aiOn = () => !!S.cfg?.ai?.chat;
export const asrOn = () => !!S.cfg?.ai?.asr;
export const ttsOn = () => !!S.cfg?.ai?.tts;

async function post(task, body) {
  const r = await fetch('/api/ai', { method: 'POST', headers: await headers({ 'Content-Type': 'application/json' }), body: JSON.stringify({ task, ...body }) });
  if (!r.ok) { const e = new Error((await r.json().catch(() => ({}))).error || 'ai_failed'); e.status = r.status; throw e; }
  return r.json();
}

export function tellerInfo(p) { return p ? { name: p.name, call: p.call_name || p.name, born: p.born_year, place: p.birthplace, lang: p.language, gender: p.gender } : {}; }

export function answerToConsent(text, asked) {
  if (!asked) return null;
  const answer=String(text).toLowerCase().trim().replace(/[.!?。，！？]+$/,'');
  if (/^(yes|yes please|yes,? save it|save|save it|save now|ok|okay|ya|boleh|simpan|好|好啊|可以|存起来|保存|ஆம்)$/i.test(answer)) return 'save';
  if (/^(no|not yet|later|keep for later|another day|nanti|belum|jangan dulu|不要|等下|迟点|下次|还不要|இல்லை)$/i.test(answer)) return 'later';
  return null;
}
export function changesSubject(text) {
  return /(?:talk about|tell you|share|start) (?:something (?:different|else)|a (?:new|different|another) story)|change (?:the )?subject|tukar (?:topik|cerita)|换个?话题|讲别的|另一个故事/i.test(text);
}
const shortDetail=text=>String(text || '').split(/[。！？.!?]\s*/).map(s=>s.trim()).filter(Boolean).at(-1)?.slice(-85) || '';
export function companionFallback(ctx) {
  const answers=ctx.conversation_so_far.filter(t=>t.role==='user'), latest=answers.at(-1)?.text;
  const earlier=ctx.continue_conversation?.turns || [];
  const previous=earlier.filter(t=>t.role==='user').at(-1)?.text || ctx.continue_conversation?.summary;
  const lang=latest ? langOf(latest) : previous ? langOf(previous) : asrLang(ctx.storyteller.language || '');
  const name=ctx.storyteller.call || ctx.storyteller.name || '', detail=shortDetail(latest || previous);
  const inLang=(en,zh,ms)=>lang==='zh' ? zh : lang==='ms' ? ms : en;
  let reply;
  const stop=!!latest && /^(?:i(?:'m| am) tired|i want to stop|let.?s stop|that.?s all|enough for today|今天到这里|累了|saya penat|cukup dulu)[.!。！]?$/i.test(latest.trim());
  if (!latest && ctx.session_mode!=='continue' && ctx.focus?.gap) {
    const [a,b]=ctx.focus.gap;
    reply=inLang(`What do you remember from between ${a} and ${b}, ${name}?`,`${name}，${a}到${b}年之间，你还记得什么？`,`${name}, apa yang masih diingat antara ${a} dan ${b}?`);
  } else if (!latest && ctx.focus?.today) reply=inLang('What would you like the younger ones to remember?','你最想让孩子们记得什么？','Apa yang mahu dipesan kepada anak cucu?');
  else if (!latest && ctx.session_mode==='continue') reply=inLang(`${name}, last time you mentioned “${detail}”. What happened next?`,`${name}，上次你讲到「${detail}」，后来怎样了？`,`${name}, dulu ada cerita “${detail}”. Lepas itu apa jadi?`);
  else if (!latest && ctx.session_mode==='first' && !ctx.storyteller.language) reply=`Hello ${name}, I'm Rooted. Which language feels comfortable for you? You can mix lah.`;
  else if (!latest) reply=inLang(`Hello ${name}. What memory is on your mind today?`,`${name}，今天想跟我讲什么回忆？`,`Hai ${name}. Kenangan apa yang terlintas hari ini?`);
  else if (stop) reply=inLang('Of course. Is there anything you want to add or correct?','好啊。还有什么要补充或改的吗？','Baik. Ada apa-apa nak tambah atau betulkan?');
  else if (answers.length>=3) reply=inLang(`I’ll remember “${detail}”. Anything to add or correct?`,`我听到你讲「${detail}」。还有什么要补充或改的吗？`,`Saya dengar “${detail}”. Ada apa-apa nak tambah atau betulkan?`);
  else reply=inLang(`You said “${detail}”. What stands out to you about that?`,`你讲「${detail}」，那一刻你记得最清楚的是什么？`,`Tadi ada sebut “${detail}”. Apa yang paling teringat waktu itu?`);
  return {reply,lang,ready_to_wrap_up:answers.length>=3 || stop,wants_to_stop:stop,save_choice:null,unfinished_topics:ctx.unfinished_topics || []};
}
export async function companionTurn(context) {
  if (aiOn()) { try { const r=await post('story-turn',{context}); if (r.reply) return r; } catch {} }
  return companionFallback(context);
}
export async function wrapConversation(record) {
  if (aiOn()) { try { const r=await post('wrap-up',{turns:record.turns,title:record.title,unfinished_topics:record.unfinished_topics}); if (r.title) return r; } catch {} }
  const answers=record.turns.filter(t=>t.role==='user');
  return {title:record.title || (answers[0]?.text || 'Our conversation').split(/\s+/).slice(0,6).join(' ').slice(0,64),
    summary:answers.at(-1)?.text.slice(0,250) || record.summary || '',unfinished_topics:record.unfinished_topics};
}

/* ---------- follow-up chat ---------- */
const SLOTS = [
  ['when', /\b(19|20)\d{2}\b|\d{1,2}\s*(years? old|tahun|岁)|年|kecil|small|young|muda|school|sekolah/i, 'Roughly what year was that, or how old were they?'],
  ['where', /\b(in|at|di|dekat|kat)\s+[A-Z]|kampung|town|bandar|pekan|KL|Ipoh|Penang|Klang|Johor|Melaka|在|住/i, 'Where did this happen? Which town or kampung?'],
  ['who', /\b(my|your|his|her)\s+\w+|Ah\s?[A-Z]|mother|father|brother|sister|mak|ayah|abang|kakak|adik|妈|爸|哥|姐|弟|妹|wife|husband|friend|kawan/i, 'Who else was there with them?'],
  ['feeling', /happy|sad|scared|proud|tired|gembira|sedih|takut|bangga|penat|开心|难过|怕|辛苦|feel|rasa/i, 'How did they feel about it, looking back?'],
];
export function followupFallback(messages) {
  const said = messages.filter(m => m.role === 'user').map(m => m.content).join('\n');
  const asked = messages.filter(m => m.role === 'assistant').map(m => m.content).join('\n');
  const answers = messages.filter(m => m.role === 'user').length;
  if (!answers) return { reply: 'What is one memory from when they were small? A house, a game, a smell, anything.', ready: false, understood: '', missing: ['what'] };
  const missing = SLOTS.filter(([, re]) => !re.test(said)).map(s => s[0]);
  const next = SLOTS.find(([k, , q]) => missing.includes(k) && !asked.includes(q));
  const ready = answers >= 3 || !next;
  return { reply: ready ? 'Thank you, I think I understand this story now. Save it as a chapter, or tell me more.' : next[2], ready, understood: '', missing };
}
export async function followup({ teller, known, messages, mode, gap }) {
  if (aiOn()) {
    try { return { ...(await post('followup', { teller: tellerInfo(teller), known, messages, mode, gap })), source: 'ai' }; }
    catch (e) { if (e.status === 401) throw e; console.warn('followup fallback', e.message); }
  }
  return { ...followupFallback(messages), source: 'rules' };
}

/* ---------- arrange into chapters ---------- */
const KW = [['today', /\bnow\b|sekarang|现在|nowadays|these days|advice|nasihat|remember/i], ['school', /school|sekolah|学校|读书|teacher|cikgu/i], ['shophouse', /married|wedding|kahwin|结婚|met (your|my)|girlfriend|boyfriend|love|cinta/i], ['stall', /market|pasar|sell|jual|卖|stall|gerai|kedai|shop/i], ['bus', /bus|moved|pindah|搬|city|bandar|KL|Kuala Lumpur|train|kereta api/i], ['factory', /work|kerja|工作|mine|lombong|factory|kilang|estate|ladang|office|job/i], ['festival', /new year|raya|deepavali|新年|festival|perayaan|christmas|wedding dinner/i], ['kampung', /kampung|village|house|rumah|房子|kecil|child|small/i]];
export function arrangeFallback(transcript, teller, gap, previous = null) {
  const answers = transcript.split('\n').filter(l => !/^Historian:/.test(l)).map(l => l.replace(/^[^:]{1,30}:\s*/, '')).join('\n');
  const joined = [];
  let year=previous?.year || null;
  for (const line of answers.split('\n').map(s=>s.trim()).filter(Boolean)) {
    const found=Number(line.match(/\b(?:19|20)\d{2}\b/)?.[0]) || null;
    if (!joined.length || (found && year && found!==year)) joined.push(line);
    else joined[joined.length-1]+=' '+line;
    year=found || year;
  }
  const result = {
    chapters: joined.filter(Boolean).map(p => {
      const m = p.match(/\b(19[0-9]\d|20[0-2]\d)\b/), ag = p.match(/(\d{1,2})\s*(years? old|tahun|岁)/i);
      const today = KW[0][1].test(p) && !m;
      const y = m ? +m[1] : ag && teller?.born_year ? teller.born_year + +ag[1] : gap ? Math.round((gap[0] + gap[1]) / 2) : null;
      const first = (p.split(/(?<=[.!?。！？])\s*/)[0] || p).replace(/^(last time|dulu|以前)\s*/i, '');
      return { year: today ? null : y, approx: !m, today, title: first.split(/\s+/).slice(0, 6).join(' ').replace(/[.,，。]$/, '').slice(0, 48) || 'A memory', place: (p.match(/\b(?:in|at|di|to)\s+([A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+)?)/) || [, ''])[1], scene: (KW.find(k => k[1].test(p)) || ['generic'])[0], original: p.slice(0, 300), en: '', ms: '', summary: '', people: [], ask: [] };
    }), traits: [], source: 'rules',
  };
  if (previous) {
    const first=result.chapters[0];
    const same=first && (!first.year || !previous.year || first.year===previous.year);
    const old={title:previous.title,year:previous.year,approx:previous.approx,today:previous.is_today,place:previous.place || '',scene:previous.scene,
      original:previous.original || '',en:previous.en || '',ms:previous.ms || '',summary:previous.summary || '',ask:previous.ask || [],people:[]};
    if (same) {
      const added=first.original.replace(old.original,'').trim();
      result.chapters[0]={...old,original:[old.original,added].filter(Boolean).join(' ')};
    } else result.chapters.unshift(old);
  }
  return result;
}
export async function arrange({ teller, known, transcript, people, gap, previous }) {
  if (aiOn()) {
    try { const r = await post('arrange', { teller: tellerInfo(teller), known, transcript, people, gap, previous }); if (r.chapters?.length) return { ...r, source: 'ai' }; }
    catch (e) { console.warn('arrange fallback', e.message); }
  }
  return arrangeFallback(transcript, teller, gap, previous);
}
export async function portrait({ teller, stories }) { return post('portrait', { teller: tellerInfo(teller), stories }); }

/* ---------- speech ---------- */
export async function transcribe(blob, ext, language, names) {
  const r = await fetch('/api/transcribe', { method: 'POST', headers: await headers({ 'Content-Type': 'application/octet-stream', 'x-filename': 'voice.' + ext, ...(language ? { 'x-language': language } : {}), ...(names ? { 'x-prompt': encodeURIComponent(names) } : {}) }), body: blob });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'transcribe_failed');
  return (await r.json()).text;
}
const ttsCache = new Map();
export async function ttsUrl(text, language) {
  const k = language + '|' + text; if (ttsCache.has(k)) return ttsCache.get(k);
  const r = await fetch('/api/tts', { method: 'POST', headers: await headers({ 'Content-Type': 'application/json' }), body: JSON.stringify({ text, language }) });
  if (!r.ok) throw new Error('tts_failed');
  const u = URL.createObjectURL(await r.blob()); ttsCache.set(k, u); return u;
}
// Speak text aloud: ILMU voice if available, else the browser's own voice. Resolves when finished.
let current = null, speechGeneration=0, finishSpeech=null;
export function stopSpeaking() { speechGeneration++; try { current?.pause(); } catch {} current = null; finishSpeech?.(); finishSpeech=null; try { speechSynthesis.cancel(); } catch {} }
export async function say(text, language = 'auto', rate = 0.9) {
  stopSpeaking();
  const generation=speechGeneration;
  if (ttsOn()) {
    try {
      const a = new Audio(await ttsUrl(text, language)); if (generation!==speechGeneration) return; current = a;
      await new Promise((res,rej) => { finishSpeech=res; a.onended = res; a.onerror = rej; a.play().catch(rej); });
      if (generation===speechGeneration) finishSpeech=null; return;
    } catch {}
  }
  if (generation!==speechGeneration) return;
  await new Promise(res => {
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = language === 'zh' ? 'zh-CN' : language === 'ms' ? 'ms-MY' : language === 'yue' ? 'zh-HK' : 'en-GB'; u.rate = rate;
      finishSpeech=res; u.onend = res; u.onerror = res; speechSynthesis.speak(u); setTimeout(res, Math.min(30000, 1500 + text.length * 120));
    } catch { res(); }
  }); if (generation===speechGeneration) finishSpeech=null;
}
