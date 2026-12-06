// Data layer. Two back ends with the same methods:
//  - cloud: Supabase (Postgres + Auth + Storage), used when /api/config returns Supabase keys
//  - local: this device only (localStorage + IndexedDB), used for the demo or when no database is set up
import { uid } from './util.js';
import { sampleFamily } from './sample.js';

const TABLES = ['families', 'family_members', 'people', 'relations', 'stories', 'story_people', 'traits', 'memories', 'chats', 'conversations'];

/* ===================== local (this device) ===================== */
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('rooted_media', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function idbPut(key, blob) { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction('files', 'readwrite'); t.objectStore('files').put(blob, key); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
async function idbGet(key) { const d = await idb(); return new Promise((res, rej) => { const q = d.transaction('files').objectStore('files').get(key); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }

function normaliseRel(r) {
  if ((r.kind === 'spouse' || r.kind === 'sibling') && r.a > r.b) [r.a, r.b] = [r.b, r.a];
  return r;
}

export function localStore({sample = true} = {}) {
  const LKEY = sample ? 'rooted_sample_v2' : 'rooted_local_db_v1';
  let db;
  const load = () => { try { db = JSON.parse(localStorage.getItem(LKEY) || 'null'); } catch { db = null; } };
  const save = () => localStorage.setItem(LKEY, JSON.stringify(db));
  load();
  let seed;
  const needsSample = sample && !db?.families?.length;
  if (!db || !db.families) {
    db = Object.fromEntries(TABLES.map(t => [t, []]));
    db.user = { id: 'local-user', email: 'this device' };
  }
  for (const table of TABLES) db[table] ||= [];
  function ready() {
    if (!needsSample || db.families.length) return;
    seed ||= sampleFamily(db.user.id).then(rows => {
      for (const t of TABLES) db[t].push(...(rows[t] || []));
      save();
    }).catch(err => { seed = null; throw err; });
    return seed;
  }
  const urls = new Map();
  const api = {
    mode: 'local',
    user: () => db.user,
    onAuth() {},
    async signUp() { return db.user; }, async signIn() { return db.user; }, async signOut() {}, async sendReset() {},
    async myFamilies() {
      await ready();
      return db.family_members.filter(m => m.user_id === db.user.id).map(m => ({ ...db.families.find(f => f.id === m.family_id), role: m.role, person_id: m.person_id, display_name: m.display_name })).filter(f => f.id);
    },
    async createFamily(name, display) {
      const f = { id: uid(), name: name || 'Our family', invite_code: Math.random().toString(36).slice(2, 8).toUpperCase(), created_by: db.user.id, created_at: new Date().toISOString() };
      db.families.push(f); db.family_members.push({ family_id: f.id, user_id: db.user.id, role: 'owner', display_name: display || null, person_id: null, joined_at: f.created_at });
      save(); return f;
    },
    async joinFamily() { throw new Error('Joining a family needs the online version. This demo keeps everything on this device.'); },
    async load(fid) {
      await ready();
      const by = t => db[t].filter(r => r.family_id === fid);
      const stories = by('stories'), ids = new Set(stories.map(s => s.id));
      return { family: db.families.find(f => f.id === fid), members: by('family_members'), people: by('people'), relations: by('relations'), stories,
        links: db.story_people.filter(l => ids.has(l.story_id)), traits: by('traits'), memories: by('memories'), chats: by('chats'), conversations: by('conversations') };
    },
    async insert(table, row) {
      const r = { id: uid(), created_at: new Date().toISOString(), ...row };
      if (table === 'relations') {
        normaliseRel(r);
        if (r.a === r.b) throw new Error('A person cannot be related to themselves');
        const dup = db.relations.find(x => x.a === r.a && x.b === r.b && x.kind === r.kind);
        if (dup) return dup;
      }
      if (table === 'people' && !r.aliases) r.aliases = [];
      db[table].push(r); save(); return r;
    },
    async update(table, id, patch) {
      const r = db[table].find(x => x.id === id); if (!r) throw new Error('not found');
      Object.assign(r, patch, table === 'stories' || table === 'chats' ? { updated_at: new Date().toISOString() } : {});
      save(); return r;
    },
    async remove(table, id) {
      db[table] = db[table].filter(x => x.id !== id);
      if (table === 'people') {
        db.relations = db.relations.filter(r => r.a !== id && r.b !== id);
        db.story_people = db.story_people.filter(l => l.person_id !== id);
        const gone = new Set(db.stories.filter(s => s.person_id === id).map(s => s.id));
        db.stories = db.stories.filter(s => !gone.has(s.id));
        db.story_people = db.story_people.filter(l => !gone.has(l.story_id));
        for (const t of ['traits', 'memories', 'chats']) db[t] = db[t].filter(x => x.person_id !== id);
      }
      if (table === 'stories') { db.story_people = db.story_people.filter(l => l.story_id !== id); db.traits.forEach(t => { if (t.story_id === id) t.story_id = null; }); }
      save();
    },
    async link(story_id, person_id, mention) {
      if (!db.story_people.some(l => l.story_id === story_id && l.person_id === person_id)) { db.story_people.push({ story_id, person_id, mention: mention || null }); save(); }
    },
    async unlinkStory(story_id) { db.story_people = db.story_people.filter(l => l.story_id !== story_id); save(); },
    async merge(keep, drop) {
      if (keep === drop) return;
      const K = db.people.find(p => p.id === keep), D = db.people.find(p => p.id === drop);
      if (!K || !D || K.family_id !== D.family_id) throw new Error('Both people must be in the same family');
      db.stories.forEach(s => { if (s.person_id === drop) s.person_id = keep; });
      for (const l of db.story_people.filter(l => l.person_id === drop)) {
        if (!db.story_people.some(x => x.story_id === l.story_id && x.person_id === keep)) db.story_people.push({ ...l, person_id: keep });
      }
      db.story_people = db.story_people.filter(l => l.person_id !== drop);
      const moved = db.relations.filter(r => r.a === drop || r.b === drop).map(r => normaliseRel({ ...r, a: r.a === drop ? keep : r.a, b: r.b === drop ? keep : r.b }));
      db.relations = db.relations.filter(r => r.a !== drop && r.b !== drop);
      for (const r of moved) if (r.a !== r.b && !db.relations.some(x => x.a === r.a && x.b === r.b && x.kind === r.kind)) db.relations.push(r);
      for (const t of ['traits', 'memories', 'chats', 'family_members']) db[t].forEach(x => { if (x.person_id === drop) x.person_id = keep; });
      K.aliases = [...new Set([...(K.aliases || []), ...(D.aliases || []), D.name, D.call_name, D.other_name].filter(x => x && x !== K.name))];
      for (const f of ['other_name', 'call_name', 'born_year', 'birthplace', 'language', 'photo_path', 'portrait_line']) if (K[f] == null || K[f] === '') K[f] = D[f];
      if (K.gender === 'u') K.gender = D.gender;
      K.is_storyteller = K.is_storyteller || D.is_storyteller;
      db.people = db.people.filter(p => p.id !== drop);
      save();
    },
    async newInvite(fid) { const f = db.families.find(x => x.id === fid); f.invite_code = Math.random().toString(36).slice(2, 8).toUpperCase(); save(); return f.invite_code; },
    async upload(fid, blob, ext) { const path = `${fid}/${uid()}.${ext}`; await idbPut(path, blob); return path; },
    async mediaUrl(path) {
      if (!path) return null;
      if (path.startsWith('data:') || path.startsWith('http')) return path;
      if (urls.has(path)) return urls.get(path);
      const b = await idbGet(path).catch(() => null); if (!b) return null;
      const u = URL.createObjectURL(b); urls.set(path, u); return u;
    },
    async token() { return null; },
    reset() { localStorage.removeItem(LKEY); },
  };
  return api;
}

/* ===================== cloud (Supabase) ===================== */
export function cloudStore(cfg) {
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
  let user = null;
  const signed = new Map();
  const ok = ({ data, error }) => { if (error) throw new Error(error.message || 'Database error'); return data; };
  const api = {
    mode: 'cloud', sb,
    user: () => user,
    async ready() { const { data } = await sb.auth.getSession(); user = data.session?.user || null; return user; },
    onAuth(cb) { sb.auth.onAuthStateChange((_e, s) => { const u = s?.user || null; if ((u && u.id) !== (user && user.id)) { user = u; cb(u); } }); },
    async signUp(email, password, name) {
      const d = ok(await sb.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: location.origin } }));
      user = d.session?.user || null; return { user, needsConfirm: !d.session };
    },
    async signIn(email, password) { const d = ok(await sb.auth.signInWithPassword({ email, password })); user = d.user; return user; },
    async signOut() { await sb.auth.signOut(); user = null; },
    async sendReset(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin })); },
    async token() { const { data } = await sb.auth.getSession(); return data.session?.access_token || null; },
    async myFamilies() {
      const rows = ok(await sb.from('family_members').select('role,person_id,display_name,families(*)').eq('user_id', user.id));
      return rows.filter(r => r.families).map(r => ({ ...r.families, role: r.role, person_id: r.person_id, display_name:r.display_name }));
    },
    async createFamily(name, display) { return ok(await sb.rpc('create_family', { p_name: name, p_display: display || null })); },
    async joinFamily(code, display) { return ok(await sb.rpc('join_family', { p_code: code, p_display: display || null })); },
    async load(fid) {
      const q = t => sb.from(t).select('*').eq('family_id', fid);
      const [family, members, people, relations, stories, traits, memories, chats] = await Promise.all([
        sb.from('families').select('*').eq('id', fid).single(), q('family_members'), q('people'), q('relations'),
        q('stories'), q('traits'), q('memories'), sb.from('chats').select('id,person_id,status,created_at,updated_at,family_id').eq('family_id', fid)].map(p => p.then(ok)));
      let links = [];
      const ids = stories.map(s => s.id);
      for (let i = 0; i < ids.length; i += 150) links = links.concat(ok(await sb.from('story_people').select('*').in('story_id', ids.slice(i, i + 150))));
      return { family, members, people, relations, stories, links, traits, memories, chats };
    },
    async insert(table, row) {
      if (table === 'relations') {
        normaliseRel(row);
        const { data, error } = await sb.from(table).insert(row).select().single();
        if (error && /duplicate|unique/i.test(error.message)) return row;
        return ok({ data, error });
      }
      return ok(await sb.from(table).insert(row).select().single());
    },
    async update(table, id, patch) { return ok(await sb.from(table).update(patch).eq('id', id).select().single()); },
    async remove(table, id) { ok(await sb.from(table).delete().eq('id', id)); },
    async link(story_id, person_id, mention) { const { error } = await sb.from('story_people').upsert({ story_id, person_id, mention: mention || null }, { onConflict: 'story_id,person_id', ignoreDuplicates: true }); if (error) throw new Error(error.message); },
    async unlinkStory(story_id) { ok(await sb.from('story_people').delete().eq('story_id', story_id)); },
    async merge(keep, drop) { ok(await sb.rpc('merge_people', { p_keep: keep, p_drop: drop })); },
    async newInvite(fid) { return ok(await sb.rpc('new_invite_code', { p_family: fid })); },
    async upload(fid, blob, ext) {
      const path = `${fid}/${uid()}.${ext}`;
      ok(await sb.storage.from('media').upload(path, blob, { contentType: blob.type || undefined, upsert: false }));
      return path;
    },
    async mediaUrl(path) {
      if (!path) return null;
      const hit = signed.get(path); if (hit && hit.until > Date.now()) return hit.url;
      const { data, error } = await sb.storage.from('media').createSignedUrl(path, 3600);
      if (error) return null;
      signed.set(path, { url: data.signedUrl, until: Date.now() + 50 * 60 * 1000 }); return data.signedUrl;
    },
  };
  return api;
}
