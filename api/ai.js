// POST /api/ai  { task: "followup" | "arrange" | "portrait", ... }
import { send, readJSON, allow } from '../lib/http.js';
import { guard } from '../lib/guard.js';
import { chat, aiReady } from '../lib/ai.js';
import { familyTurnMessages, cleanFamilyTurn, buildFamilyMessages, cleanBuiltFamily } from '../lib/family-prompts.js';
import { followupMessages, arrangeMessages, portraitMessages, cleanFollowup, cleanArrange, cleanPortrait, companionMessages, cleanCompanion, wrapMessages, cleanWrap } from '../lib/prompts.js';

const TASKS = {
  'family-turn': { build: familyTurnMessages, clean: cleanFamilyTurn, maxTokens: 500, temperature: 0.6 },
  'build-family': { build: buildFamilyMessages, clean: cleanBuiltFamily, maxTokens: 3500, temperature: 0.3 },
  'story-turn': { build: companionMessages, clean: cleanCompanion, maxTokens: 600, temperature: 0.6 },
  'wrap-up': { build: wrapMessages, clean: cleanWrap, maxTokens: 320, temperature: 0.3 },
  followup: { build: followupMessages, clean: cleanFollowup, maxTokens: 500, temperature: 0.6 },
  arrange: { build: arrangeMessages, clean: cleanArrange, maxTokens: 3500, temperature: 0.3 },
  portrait: { build: portraitMessages, clean: cleanPortrait, maxTokens: 900, temperature: 0.4 },
};

export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  if (!aiReady()) return send(res, 503, { error: 'ai_not_configured' });
  if (!(await guard(req, res))) return;
  const body = await readJSON(req);
  const t = Object.hasOwn(TASKS, body.task) && TASKS[body.task];
  if (!t) return send(res, 400, { error: 'unknown_task' });
  try {
    const out = await chat(t.build(body), { json: true, maxTokens: t.maxTokens, temperature: t.temperature });
    send(res, 200, t.clean(out));
  } catch (e) {
    console.error('ai', body.task, e.message);
    send(res, e.status || 500, { error: e.status === 429 ? 'slow_down' : e.status === 402 ? 'ai_credit_finished' : 'ai_failed' });
  }
}
