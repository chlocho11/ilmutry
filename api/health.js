import { send } from '../lib/http.js';
import { aiReady, speechReady } from '../lib/ai.js';
import { env } from '../lib/env.js';
import { scribeReady } from '../lib/scribe.js';

export default function handler(req, res) {
  send(res, 200, { ok: true, ai: aiReady(), realtime: !!env('OPENAI_API_KEY'), speech: speechReady() || scribeReady(), database: !!env('SUPABASE_URL') });
}
