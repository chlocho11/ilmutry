import { uid } from './util.js';

const newest = (a,b) => String(b.updated_at || b.created_at || '').localeCompare(a.updated_at || a.created_at || '');
const normalizeTurns = (turns = []) => turns.filter(t => t?.text).map(t => ({
  role: ['user','me'].includes(t.role) ? 'user' : 'assistant', text: t.text, at: t.at || null
}));
export function conversationOptions(personId, conversations, stories) {
  const own = conversations.filter(c => c.person_id === personId).sort(newest);
  const chapters = stories.filter(s => s.person_id === personId).sort(newest);
  const unfinished = own.filter(c => c.status === 'open').map(c => ({
    conversation:c, story:chapters.find(s => s.id === c.chapter_id)
  }));
  const latest = chapters[0];
  return { primary:unfinished[0] || (latest && { story:latest, conversation:own.find(c => c.chapter_id === latest.id) }),
    others:unfinished.slice(1,4) };
}

export function makeSession({familyId, person, choice, mode = 'first', focus = null}) {
  const at = new Date().toISOString(), prior = choice?.conversation, story = choice?.story;
  const earlier = normalizeTurns(prior?.turns);
  if (!earlier.length && story?.original) earlier.push({role:'user',text:story.original,at:story.created_at || null});
  const record = { id:prior?.id || uid(), family_id:familyId, person_id:person.id, chapter_id:story?.id || prior?.chapter_id || null,
    title:prior?.title || story?.title || '', summary:prior?.summary || story?.summary || '',
    turns:[...earlier], status:'open', unfinished_topics:[...(prior?.unfinished_topics || [])],
    recording_paths:[...(prior?.recording_paths || [])], started_at:prior?.started_at || at, updated_at:at };
  return {mode:choice ? 'continue' : mode, record, earlier, turns:[], story, focus, clips:[]};
}

export function callContext({session,person,conversations,stories,familyPeople,elder}) {
  const own = conversations.filter(c=>c.person_id === person.id).sort(newest);
  return { session_mode:session.mode,
    storyteller:{name:person.name,call:person.call_name || person.name,age:person.born_year ? new Date().getFullYear()-person.born_year : null,
      hometown:person.birthplace || null,language:person.language || null},
    speaking_with_elder_mode:!!elder, continue_conversation:session.mode === 'continue' ?
      {title:session.record.title,summary:session.record.summary,turns:session.earlier} : null,
    previous_conversations:own.filter(c=>c.id!==session.record.id).slice(0,3).map(c=>({date:c.updated_at,summary:c.summary || c.title,status:c.status})),
    unfinished_topics:[...new Set([...(session.record.unfinished_topics || []),...own.filter(c=>c.status==='open').flatMap(c=>c.unfinished_topics || [])])],
    saved_memories:stories.filter(s=>s.person_id===person.id).sort(newest).slice(0,20).map(s=>({year:s.is_today?'Today':s.year,title:s.title,summary:s.summary || s.original})),
    family_people:familyPeople, conversation_so_far:session.turns, focus:session.focus };
}

export function chapterRecordings(chapters, existing, allPaths, clips) {
  const groups = chapters.map(()=>[]);
  if (!groups.length) return groups;
  groups[0].push(...existing);
  for (const path of new Set(allPaths)) {
    if (existing.includes(path)) continue;
    const words = (clips.find(c=>c.path === path)?.transcript || '').toLowerCase().match(/[\p{Script=Han}]|[\p{L}\p{N}]+/gu) || [];
    let best=0, bestScore=0;
    chapters.forEach((c,i)=>{
      const text=(c.original+' '+(c.summary || '')).toLowerCase();
      const score=words.reduce((sum,w)=>sum+(text.includes(w)?1:0),0);
      if (score>bestScore) { best=i; bestScore=score; }
    });
    groups[best].push(path);
  }
  return groups.map(paths=>[...new Set(paths)]);
}

// A synchronous, account-scoped draft survives a tab closing before an in-flight cloud write.
const drafts = new Map();
const keyFor = (userId, familyId) => 'rooted_call_drafts:'+userId+':'+familyId;
export function conversationJournal(store,userId,familyId,getSnapshot) {
  const key=keyFor(userId,familyId);
  let pending=drafts.get(key);
  if (!pending) {
    let cached={}; try { cached=JSON.parse(localStorage.getItem(key) || '{}'); } catch {}
    pending={rows:cached,queue:Promise.resolve()}; drafts.set(key,pending);
  }
  function sync() { try { if (Object.keys(pending.rows).length) localStorage.setItem(key,JSON.stringify(pending.rows)); else localStorage.removeItem(key); } catch {} }
  function forget(id) { delete pending.rows[id]; sync(); }
  function rows() {
    const own=getSnapshot() || [];
    const byId=new Map(own.map(c=>[c.id,c]));
    for (const c of Object.values(pending.rows)) {
      const remote=byId.get(c.id);
      if (remote && remote.updated_at > c.updated_at) { forget(c.id); continue; }
      byId.set(c.id,c);
    }
    return [...byId.values()];
  }
  function write(record) {
    const snap=structuredClone(record);
    pending.rows[snap.id]=snap; sync();
    const task=pending.queue.catch(()=>{}).then(async()=>{
      if (pending.rows[snap.id] !== snap) return;
      await store.saveConversation(snap);
      const list=getSnapshot();
      if (list) {
        const i=list.findIndex(c=>c.id===snap.id);
        if (i<0) list.push(snap); else list[i]=snap;
      }
      if (pending.rows[snap.id] === snap) forget(snap.id);
    });
    pending.queue=task;
    return task;
  }
  return {rows,write,forget,flush:()=>pending.queue};
}
