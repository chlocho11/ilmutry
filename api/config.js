// Public settings the browser needs. Never returns secret keys.
import { env } from '../lib/env.js';
import { send } from '../lib/http.js';

import { scribeReady } from '../lib/scribe.js';
import { aiReady, speechReady } from '../lib/ai.js';

export default function handler(req, res) {
  const ai = !!env('AI_API_KEY');
  send(res, 200, {
    supabaseUrl: env('SUPABASE_URL'),
    supabaseAnonKey: env('SUPABASE_ANON_KEY'),
    ai: { chat: aiReady(), realtime: !!env('OPENAI_API_KEY'), scribe: scribeReady(), asr: scribeReady() || speechReady(), tts: speechReady() },
    provider: ai ? new URL(env('AI_BASE_URL', 'https://api.ilmu.ai/v1')).hostname : aiReady() ? 'api.openai.com' : null,
  });
}
