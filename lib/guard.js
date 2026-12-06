// Protects the AI endpoints. With Supabase configured, callers must be signed in.
// Without it (local demo), requests are rate limited per IP.
import { env } from './env.js';
import { send } from './http.js';

const cache = new Map();      // token -> { user, until }
const hits = new Map();       // key -> [timestamps]

function limited(k, max, windowMs) {
  const now = Date.now();
  const arr = (hits.get(k) || []).filter(t => now - t < windowMs);
  arr.push(now); hits.set(k, arr);
  return arr.length > max;
}

export async function guard(req, res) {
  const url = env('SUPABASE_URL'), anon = env('SUPABASE_ANON_KEY');
  const ip = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '?').toString().split(',')[0].trim();
  if (!url || !anon) {
    if (limited('ip:' + ip, 120, 10 * 60 * 1000)) { send(res, 429, { error: 'slow_down' }); return null; }
    return { id: 'demo:' + ip };
  }
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) { send(res, 401, { error: 'sign_in_required' }); return null; }
  let hit = cache.get(token);
  if (!hit || hit.until < Date.now()) {
    const r = await fetch(url.replace(/\/+$/, '') + '/auth/v1/user', { headers: { apikey: anon, Authorization: 'Bearer ' + token } }).catch(() => null);
    if (!r || !r.ok) { send(res, 401, { error: 'sign_in_required' }); return null; }
    hit = { user: await r.json(), until: Date.now() + 5 * 60 * 1000 };
    cache.set(token, hit);
    if (cache.size > 500) cache.delete(cache.keys().next().value);
  }
  if (limited('u:' + hit.user.id, 200, 10 * 60 * 1000)) { send(res, 429, { error: 'slow_down' }); return null; }
  return hit.user;
}
