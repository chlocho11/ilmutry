// Pluggable AI provider. Any OpenAI-compatible API works; defaults are ILMU (api.ilmu.ai).
import { env } from './env.js';

const base = () => env('AI_BASE_URL', 'https://api.ilmu.ai/v1').replace(/\/+$/, '');
const key = () => env('AI_API_KEY');
export const aiReady = () => !!(key() || env('OPENAI_API_KEY'));
export const speechReady = () => !!key() && env('SPEECH_ENABLED', '1') !== '0';

class AIError extends Error { constructor(msg, status) { super(msg); this.status = status; } }

async function call(path, init, timeoutMs = 115000) {
  const openAIChat = path==='/chat/completions' && !key();
  const apiKey = openAIChat ? env('OPENAI_API_KEY') : key();
  if (!apiKey) throw new AIError('ai_not_configured', 503);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const endpoint = openAIChat ? 'https://api.openai.com/v1' : base();
    const r = await fetch(endpoint + path, { ...init, signal: ctrl.signal, headers: { Authorization: `Bearer ${apiKey}`, ...(init.headers || {}) } });
    if (!r.ok) {
      const body = await r.text().catch(() => '');
      throw new AIError(`provider_${r.status}: ${body.slice(0, 300)}`, r.status === 429 ? 429 : r.status === 402 ? 402 : 502);
    }
    return r;
  } catch (e) {
    if (e.name === 'AbortError') throw new AIError('provider_timeout', 504);
    throw e;
  } finally { clearTimeout(t); }
}

// Pulls the first JSON object out of a model reply (handles ```json fences and stray text).
export function parseJSON(text) {
  if (!text) throw new AIError('empty_reply', 502);
  const s = String(text).replace(/```(?:json)?/gi, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new AIError('reply_not_json', 502);
  return JSON.parse(s.slice(a, b + 1));
}

export async function chat(messages, { json = false, maxTokens = 1800, temperature = 0.4 } = {}) {
  const model = key() ? env('AI_MODEL','ilmu-mini-v3.3') : env('OPENAI_TEXT_MODEL','gpt-4.1-mini');
  const body = { model, messages, max_tokens: maxTokens, temperature };
  if (json) body.response_format = { type: 'json_object' };
  let r;
  try {
    r = await call('/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch (e) {
    // Some providers reject response_format; retry once without it.
    if (json && e.status === 502 && /response_format/i.test(e.message)) {
      delete body.response_format;
      r = await call('/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    } else throw e;
  }
  const data = await r.json();
  const text = data?.choices?.[0]?.message?.content ?? '';
  return json ? parseJSON(text) : text;
}

export async function transcribe(buf, filename, language, prompt) {
  const fd = new FormData();
  fd.append('file', new Blob([buf]), filename);
  fd.append('model', env('ASR_MODEL', 'ilmu-asr-v4.2'));
  if (language) fd.append('language', language);
  if (prompt) fd.append('prompt', prompt.slice(0, 400));
  fd.append('response_format', 'json');
  const r = await call('/audio/transcriptions', { method: 'POST', body: fd }, 170000);
  const data = await r.json();
  return (data.text || '').trim();
}

export async function speak(text, language = 'auto', voice = 'voice_1') {
  const r = await call('/audio/speech', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: env('TTS_MODEL', 'ilmu-tts-v2.1'), input: text.slice(0, 2000), voice, language, response_format: 'mp3', speed: 0.9 }),
  });
  return Buffer.from(await r.arrayBuffer());
}
