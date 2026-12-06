// Family-tree logic: one shared graph of people. Works out how anyone is related to anyone,
// which generation they belong to, and which extra links a new link implies.
// Edges: parent (a is parent of b), spouse, sibling. Siblings are also inferred from shared parents.

export function graph(people, relations) {
  const ids = new Set(people.map(p => p.id));
  const mk = () => new Map([...ids].map(i => [i, new Set()]));
  const g = { parents: mk(), children: mk(), spouses: mk(), siblings: mk(), people: new Map(people.map(p => [p.id, p])) };
  for (const r of relations) {
    if (!ids.has(r.a) || !ids.has(r.b)) continue;
    if (r.kind === 'parent') { g.children.get(r.a).add(r.b); g.parents.get(r.b).add(r.a); }
    if (r.kind === 'spouse') { g.spouses.get(r.a).add(r.b); g.spouses.get(r.b).add(r.a); }
    if (r.kind === 'sibling') { g.siblings.get(r.a).add(r.b); g.siblings.get(r.b).add(r.a); }
  }
  for (const [, kids] of g.children) for (const x of kids) for (const y of kids) if (x !== y) g.siblings.get(x).add(y);
  return g;
}

const MOVES = [['S', 'spouses'], ['P', 'parents'], ['C', 'children'], ['B', 'siblings']];
// Shortest chain of moves from `from` to `to`, e.g. "PB" = parent's sibling.
export function kinPath(g, from, to, max = 5) {
  if (from === to) return '';
  const seen = new Set([from]); let q = [[from, '']];
  while (q.length) {
    const nq = [];
    for (const [id, path] of q) {
      if (path.length >= max) continue;
      for (const [m, k] of MOVES) for (const n of g[k].get(id) || []) {
        if (seen.has(n)) continue;
        const p = path + m; if (n === to) return p;
        seen.add(n); nq.push([n, p]);
      }
    }
    q = nq;
  }
  return null;
}

const W = {
  S: ['husband', 'wife', 'spouse'], P: ['father', 'mother', 'parent'], C: ['son', 'daughter', 'child'], B: ['brother', 'sister', 'sibling'],
  PP: ['grandfather', 'grandmother', 'grandparent'], PPP: ['great-grandfather', 'great-grandmother', 'great-grandparent'],
  CC: ['grandson', 'granddaughter', 'grandchild'], CCC: ['great-grandson', 'great-granddaughter', 'great-grandchild'],
  PB: ['uncle', 'aunt', 'aunt or uncle'], PPB: ['grand-uncle', 'grand-aunt', 'grand-aunt or uncle'], PBC: ['cousin', 'cousin', 'cousin'],
  BC: ['nephew', 'niece', 'nephew or niece'], BCC: ['grand-nephew', 'grand-niece', 'grand-nephew or niece'],
  SP: ['father-in-law', 'mother-in-law', 'parent-in-law'], CS: ['son-in-law', 'daughter-in-law', 'child-in-law'],
  BS: ['brother-in-law', 'sister-in-law', 'sibling-in-law'], SB: ['brother-in-law', 'sister-in-law', 'sibling-in-law'],
  SC: ['stepson', 'stepdaughter', 'stepchild'], PS: ['stepfather', 'stepmother', 'step-parent'], CCS: ['grandson-in-law', 'granddaughter-in-law', 'grandchild-in-law'],
  SPP: ['grandfather-in-law', 'grandmother-in-law', 'grandparent-in-law'], PBS: ['uncle', 'aunt', 'aunt or uncle'], SBC: ['nephew', 'niece', 'nephew or niece'], SPB: ['uncle-in-law', 'aunt-in-law', 'relative by marriage'],
};
export function kinWord(path, gender) {
  if (path == null) return null;
  if (path === '') return 'self';
  const w = W[path];
  const i = gender === 'm' ? 0 : gender === 'f' ? 1 : 2;
  if (w) return w[i];
  if (/^P+$/.test(path)) return 'great-'.repeat(path.length - 2) + W.PP[i];
  if (/^C+$/.test(path)) return 'great-'.repeat(path.length - 2) + W.CC[i];
  return 'relative';
}
// "Ah Ma's husband" style text. Returns null if not connected.
export function relationTo(g, rootId, personId) {
  const p = kinPath(g, rootId, personId);
  return p == null ? null : kinWord(p, g.people.get(personId)?.gender);
}

// Generation level relative to root: parents -1, children +1. Unconnected people are left out.
export function generations(g, rootId) {
  const lvl = new Map([[rootId, 0]]); const q = [rootId];
  while (q.length) {
    const id = q.shift(), l = lvl.get(id);
    const step = (k, d) => { for (const n of g[k].get(id) || []) if (!lvl.has(n)) { lvl.set(n, l + d); q.push(n); } };
    step('spouses', 0); step('siblings', 0); step('parents', -1); step('children', 1);
  }
  return lvl;
}

// The edge that says "person is <rel> of the storyteller".
export function edgeFor(tellerId, personId, rel) {
  switch (rel) {
    case 'spouse': return { a: tellerId, b: personId, kind: 'spouse' };
    case 'parent': return { a: personId, b: tellerId, kind: 'parent' };
    case 'child': return { a: tellerId, b: personId, kind: 'parent' };
    case 'sibling': return { a: tellerId, b: personId, kind: 'sibling' };
    default: return null;
  }
}

const has = (g, e) => e.kind === 'parent' ? g.children.get(e.a)?.has(e.b) : g[e.kind === 'spouse' ? 'spouses' : 'siblings'].get(e.a)?.has(e.b);
// Links that a new link implies, so the tree stays connected ("merge the connections").
// e.g. a new child of Ah Ma is also a child of her husband; a new sibling shares her parents.
export function implied(g, e) {
  const out = [], name = id => g.people.get(id)?.call_name || g.people.get(id)?.name || 'them';
  const add = (a, b, kind, why) => { if (a !== b && g.people.has(a) && g.people.has(b) && !has(g, { a, b, kind }) && !out.some(o => o.a === a && o.b === b && o.kind === kind)) out.push({ a, b, kind, why }); };
  const S = (k, id) => [...(g[k].get(id) || [])];
  if (e.kind === 'parent') {
    for (const sp of S('spouses', e.a)) add(sp, e.b, 'parent', `${name(sp)} is ${name(e.a)}'s spouse, so also ${name(e.b)}'s parent`);
    for (const sib of S('siblings', e.b)) add(e.a, sib, 'parent', `${name(sib)} is ${name(e.b)}'s sibling, so also ${name(e.a)}'s child`);
  }
  if (e.kind === 'spouse') {
    for (const c of S('children', e.a)) add(e.b, c, 'parent', `${name(c)} is ${name(e.a)}'s child`);
    for (const c of S('children', e.b)) add(e.a, c, 'parent', `${name(c)} is ${name(e.b)}'s child`);
  }
  if (e.kind === 'sibling') {
    for (const p of S('parents', e.a)) add(p, e.b, 'parent', `${name(p)} is ${name(e.a)}'s parent`);
    for (const p of S('parents', e.b)) add(p, e.a, 'parent', `${name(p)} is ${name(e.b)}'s parent`);
    if (!S('parents', e.a).length && !S('parents', e.b).length) {
      for (const s of S('siblings', e.a)) add(s, e.b, 'sibling', `${name(s)} is ${name(e.a)}'s sibling`);
      for (const s of S('siblings', e.b)) add(s, e.a, 'sibling', `${name(s)} is ${name(e.b)}'s sibling`);
    }
  }
  return out;
}

// Find an existing person that a mention most likely refers to.
const norm = s => String(s || '').toLowerCase().replace(/^(your|my|his|her|our|the)\s+/, '').replace(/[^\p{L}\p{N} ]/gu, '').trim();
export function matchPerson(people, mention, excludeId) {
  const m = norm(mention); if (!m) return null;
  let best = null, score = 0;
  for (const p of people) {
    if (p.id === excludeId) continue;
    for (const n of [p.name, p.call_name, p.other_name, ...(p.aliases || [])]) {
      const x = norm(n); if (!x) continue;
      const s = x === m ? 3 : (x.includes(m) || m.includes(x)) && Math.min(x.length, m.length) >= 3 ? 1 : 0;
      if (s > score) { score = s; best = p; }
    }
  }
  return best;
}
