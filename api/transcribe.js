// POST /api/transcribe  raw audio body; headers x-filename (with extension), x-language (en|ms|zh, optional), x-prompt (names to bias)
import { send, readRaw, allow } from '../lib/http.js';
import { guard } from '../lib/guard.js';
import { transcribe, speechReady } from '../lib/ai.js';

import { scribeReady, transcribeFile } from '../lib/scribe.js';

export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  if (!scribeReady() && !speechReady()) return send(res, 503, { error: 'speech_not_configured' });
  if (!(await guard(req, res))) return;
  const buf = await readRaw(req);
  if (!buf.length) return send(res, 400, { error: 'no_audio' });
  if (buf.length > 24 * 1024 * 1024) return send(res, 413, { error: 'audio_too_long' });
  const name = String(req.headers['x-filename'] || 'voice.webm').replace(/[^\w.-]/g, '') || 'voice.webm';
  const lang = /^[a-z]{2,3}$/.test(req.headers['x-language'] || '') ? req.headers['x-language'] : undefined;
  const prompt = req.headers['x-prompt'] ? decodeURIComponent(String(req.headers['x-prompt'])).slice(0, 400) : undefined;
  try {
    send(res, 200, { text: scribeReady() ? await transcribeFile(buf, name) : await transcribe(buf, name, lang, prompt) });
  } catch (e) {
    console.error('asr', e.message);
    send(res, e.status || 500, { error: 'transcribe_failed' });
  }
}
