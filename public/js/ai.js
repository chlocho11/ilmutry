// Talks to our own /api (which holds the AI key). Falls back to simple rules when AI is unavailable,
// so the app keeps working offline or before the key is set.
import { S } from './state.js';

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
export function arrangeFallback(transcript, teller, gap) {
  const answers = transcript.split('\n').filter(l => !/^Historian:/.test(l)).map(l => l.replace(/^[^:]{1,30}:\s*/, '')).join('\n');
  const parts = answers.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
  const joined = parts.length > 3 ? [answers.trim()] : parts.length ? parts : [answers.trim()];
  return {
    chapters: joined.filter(Boolean).map(p => {
      const m = p.match(/\b(19[0-9]\d|20[0-2]\d)\b/), ag = p.match(/(\d{1,2})\s*(years? old|tahun|岁)/i);
      const today = KW[0][1].test(p) && !m;
      const y = m ? +m[1] : ag && teller?.born_year ? teller.born_year + +ag[1] : gap ? Math.round((gap[0] + gap[1]) / 2) : null;
      const first = (p.split(/(?<=[.!?。！？])\s*/)[0] || p).replace(/^(last time|dulu|以前)\s*/i, '');
      return { year: today ? null : y, approx: !m, today, title: first.split(/\s+/).slice(0, 6).join(' ').replace(/[.,，。]$/, '').slice(0, 48) || 'A memory', place: (p.match(/\b(?:in|at|di|to)\s+([A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+)?)/) || [, ''])[1], scene: (KW.find(k => k[1].test(p)) || ['generic'])[0], original: p.slice(0, 300), en: '', ms: '', summary: '', people: [], ask: [] };
    }), traits: [], source: 'rules',
  };
}
export async function arrange({ teller, known, transcript, people, gap }) {
  if (aiOn()) {
    try { const r = await post('arrange', { teller: tellerInfo(teller), known, transcript, people, gap }); if (r.chapters?.length) return { ...r, source: 'ai' }; }
    catch (e) { console.warn('arrange fallback', e.message); }
  }
  return arrangeFallback(transcript, teller, gap);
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
let current = null;
export function stopSpeaking() { try { current?.pause(); } catch {} current = null; try { speechSynthesis.cancel(); } catch {} }
export async function say(text, language = 'auto', rate = 0.9) {
  stopSpeaking();
  if (ttsOn()) {
    try {
      const a = new Audio(await ttsUrl(text, language)); current = a;
      await new Promise((res) => { a.onended = res; a.onerror = res; a.play().catch(res); });
      return;
    } catch {}
  }
  await new Promise(res => {
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = language === 'zh' ? 'zh-CN' : language === 'ms' ? 'ms-MY' : language === 'yue' ? 'zh-HK' : 'en-GB'; u.rate = rate;
      u.onend = res; u.onerror = res; speechSynthesis.speak(u); setTimeout(res, Math.min(30000, 1500 + text.length * 120));
    } catch { res(); }
  });
}
