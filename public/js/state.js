// App state: who is signed in, which family is open, whose life we are looking at, plus a tiny event bus.
import { graph } from './kin.js';
import { sortKey } from './util.js';

export const S = { store: null, cfg: {}, user: null, families: [], family: null, snap: null, g: null, tellerId: null, view: 'path', cur: 0, elder: false, lang: 'en' };
const subs = {};
export const on = (e, f) => (subs[e] = subs[e] || []).push(f);
export const emit = (e, d) => (subs[e] || []).forEach(f => f(d));

export async function refresh() {
  if (!S.family) return;
  S.snap = await S.store.load(S.family.id);
  S.family = S.snap.family || S.family;
  S.g = graph(S.snap.people, S.snap.relations);
  if (!S.snap.people.some(p => p.id === S.tellerId)) S.tellerId = (tellers()[0] || {}).id || null;
  try { localStorage.setItem('rooted_last', JSON.stringify({ family: S.family.id, teller: S.tellerId })); } catch {}
  emit('change');
}
export const person = id => S.snap?.people.find(p => p.id === id) || null;
export const teller = () => person(S.tellerId);
export const tellers = () => (S.snap?.people || []).filter(p => p.is_storyteller).sort((a, b) => (a.born_year || 3000) - (b.born_year || 3000));
export const storiesOf = pid => (S.snap?.stories || []).filter(s => s.person_id === pid).sort((a, b) => sortKey(a) - sortKey(b) || String(a.created_at).localeCompare(String(b.created_at)));
export const mentionsIn = sid => (S.snap?.links || []).filter(l => l.story_id === sid).map(l => ({ ...l, person: person(l.person_id) })).filter(l => l.person);
export const storiesMentioning = pid => (S.snap?.links || []).filter(l => l.person_id === pid).map(l => S.snap.stories.find(s => s.id === l.story_id)).filter(Boolean);
export const me = () => S.snap?.members.find(m => m.user_id === S.user?.id) || null;
export const displayName = p => p ? (p.call_name || p.name) : '';
export const ageAt = (p, s) => !p?.born_year ? null : s.is_today ? new Date().getFullYear() - p.born_year : s.year ? s.year - p.born_year : null;
export function setTeller(id) { S.tellerId = id; S.cur = 0; try { localStorage.setItem('rooted_last', JSON.stringify({ family: S.family?.id, teller: id })); } catch {} emit('change'); }
