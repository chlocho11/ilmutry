// Convert the supplied family book into the rows consumed by both views and kinship logic.
export async function sampleFamily(userId) {
  const response = await fetch('/sample-family.json');
  if (!response.ok) throw new Error('The sample book could not be loaded.');
  const {books: [book], users, conversations} = await response.json();
  const time = new Date().toISOString();
  const family = {id: book.id, name: book.title, zh: book.zh, cover_colour: book.coverColour, sample: true, created_at: time, created_by: userId, invite_code: 'SAMPLE'};
  const rows = {families: [family], people: [], relations: [], stories: [], story_people: [], traits: [], conversations: [], family_members: []};
  const byName = new Map(book.people.flatMap(p => [p.name,p.call,p.zh].filter(Boolean).map(n => [n.toLowerCase(),p.id])));
  const spousePairs = new Set();
  for (const p of book.people) {
    const common = {family_id: book.id, created_at: time};
    const rel = p.relationToJiaHui;
    const gender = /^(Grandmother|Mother|Aunt)$/.test(rel) ? 'f' : /^(Grandfather|Father|Uncle)$/.test(rel) ? 'm' : 'u';
    rows.people.push({...common, id:p.id, name:p.name, call_name:p.call, other_name:p.zh, born_year:p.born, birthplace:p.place, language:p.lang, aliases:[], relation_label:rel, gender, is_storyteller:true});
    if (p.childOf) rows.relations.push({...common, id:'parent-'+p.id, a:p.childOf, b:p.id, kind:'parent'});
    if (p.marriedTo) {
      const [a,b] = [p.id,p.marriedTo].sort();
      if (!spousePairs.has(a)) rows.relations.push({...common,id:'spouse-'+a,a,b,kind:'spouse'});
      spousePairs.add(a);
    }
    if (p.user) {
      const member = users.find(u=>u.id===p.user);
      rows.family_members.push({family_id:book.id,user_id:rel==='You'?userId:p.user,person_id:p.id,display_name:member.name,role:rel==='You'?'owner':'member',joined_at:time});
    }
    for (const s of p.stories) {
      rows.stories.push({...common,id:s.id, person_id:p.id, year:s.year, is_today:!!s.today, approx:!!s.approx, title:s.title,
        place:s.place,scene:s.scene,original:s.original,en:s.en,ms:s.ms,summary:s.summary,ask:s.followUps||[],told_by:s.toldBy,
        voice_file:s.voiceFile||null,audio_path:null,recording_paths:[],photo_path:null,status:'published',updated_at:time});
      for (const mention of s.people || []) {
        const id=byName.get(mention.toLowerCase());
        if (id) rows.story_people.push({story_id:s.id,person_id:id,mention});
      }
    }
    for (const [i,t] of (p.traits||[]).entries()) rows.traits.push({...common,id:p.id+'-trait-'+i,person_id:p.id,story_id:t.cid,zh:t.zh,en:t.en,why:t.why});
  }
  for (const c of conversations) {
    const at = new Date(Date.now()-c.updatedDaysAgo*86400000).toISOString();
    rows.conversations.push({id:c.id,family_id:book.id,person_id:c.personId,chapter_id:c.chapterId,status:c.status,title:c.title,summary:c.summary,
      turns:c.turns.map(t=>({role:t.role==='me'?'user':'assistant',text:t.text,at})),unfinished_topics:c.unfinishedTopics,recording_paths:[],started_at:at,updated_at:at});
  }
  return rows;
}
