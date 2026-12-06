// POST /api/tts { text, language } -> audio/mpeg. Reads questions aloud in elder mode and voices chapters without a recording.
import { send, readJSON, allow } from '../lib/http.js';
import { guard } from '../lib/guard.js';
import { speak, speechReady } from '../lib/ai.js';

const LANGS = ['ms', 'en', 'id', 'zh', 'yue', 'auto'];
export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  if (!speechReady()) return send(res, 503, { error: 'speech_not_configured' });
  if (!(await guard(req, res))) return;
  const { text = '', language = 'auto', voice } = await readJSON(req);
  if (!String(text).trim()) return send(res, 400, { error: 'no_text' });
  try {
    const audio = await speak(String(text), LANGS.includes(language) ? language : 'auto', /^voice_[1-5]$/.test(voice) ? voice : 'voice_1');
    res.statusCode = 200; res.setHeader('Content-Type', 'audio/mpeg'); res.setHeader('Cache-Control', 'private, max-age=86400'); res.end(audio);
  } catch (e) {
    console.error('tts', e.message);
    send(res, e.status || 500, { error: 'tts_failed' });
  }
}
