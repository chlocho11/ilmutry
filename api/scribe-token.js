import { allow, send } from '../lib/http.js';
import { guard } from '../lib/guard.js';
import { issueToken, scribeReady } from '../lib/scribe.js';

export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  if (!scribeReady()) return send(res, 503, { error: 'scribe_not_configured' });
  if (!(await guard(req, res))) return;
  try {
    send(res, 200, { token: await issueToken() });
  } catch (error) {
    send(res, error.status || 502, { error: 'scribe_session_unavailable' });
  }
}
