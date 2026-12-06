// Adding a story: a chat where the AI historian asks follow-up questions until the story is clear,
// then arranges it into chapters, links everyone mentioned to the shared family tree, and saves it.
import { $, $$, esc, ylab, open, close, isOpen, toast, uid } from './util.js';
import { svgScene, SCENES, SCENE_LBL } from './scenes.js';
import { S, teller, storiesOf, displayName, refresh, person, emit } from './state.js';
import { arrange, say } from './ai.js';
import { openStoryCall } from './story-call.js';
import { recordingPaths } from './film-media.js';
import { chapterRecordings } from './conversation.js';
import { graph, edgeFor, implied, matchPerson, relationTo } from './kin.js';

const REL_LBL = { spouse: 'husband / wife', parent: 'father / mother', child: 'son / daughter', sibling: 'brother / sister', grandchild: 'grandchild', grandparent: 'grandparent', other: 'other / friend' };
const known = p => storiesOf(p.id).map(s => `${ylab(s)} ${s.title}`);
const peopleList = p => S.snap.people.filter(x => x.id !== p.id).map(x => ({ id: x.id, name: x.name, call: x.call_name, aliases: x.aliases, relation: relationTo(S.g, p.id, x.id) }));

/* ===================== call and review ===================== */
export function storyChat(opts = {}) {
  const p=teller(); if (!p) return;
  openStoryCall(opts,async ({session,journal,drafts,elder,back})=>{
    const record=session.record;
    const transcript=record.turns.filter(t=>!t.topic_transition).map(t=>(t.role==='assistant'?'Historian':displayName(p))+': '+t.text).join('\n');
    const pane=open(`<div class="kick">Arranging</div><h2>Writing ${esc(displayName(p))}'s chapter</h2><div class="load">Keeping your own words...</div>`);
    const marker=pane.firstElementChild;
    const res=await arrange({teller:p, known:known(p), transcript, people:peopleList(p), gap:opts.gap, previous:session.story});
    if (!marker.isConnected || !isOpen()) return;
    const ctx={session,journal,drafts,story:session.story,back};
    if (!elder) return review(res,ctx);
    const chapters=res.chapters.map((c,k)=>({...c,_k:k}));
    const request={items:chapters,ppl:autoPeople(chapters),traits:(res.traits || []).map(t=>({...t,chapterRef:chapters[t.chapter]})),ctx,status:'draft',updateStory:ctx.story};
    async function save() {
      try {
        const ids=await commit(request);close(); emit('saved',ids);toast('Saved for the family to check.');
        void say('Thank you. Your story is saved for the family to check.','en',.84);
      } catch (err) {
        const conflict=/another device|conflict/i.test(err.message);
        const note=ctx.savedRows?'Your chapter is saved. Some family links still need checking.':conflict?'Someone else continued this story. Keep your telling as a separate chapter?':'Your conversation is open. Saving the chapter did not finish.';
        const panel=open(`<h2>${esc(note)}</h2><div class="row"><button class="btn amb" id="retryChapter">${conflict?'Save separately':'Try again'}</button><button class="btn ghost" id="elderLater">Close</button></div>`);
        $('#retryChapter',panel).onclick=async e=>{e.currentTarget.disabled=true;if(conflict){await forkForSave(ctx,chapters);request.updateStory=null;}void save();};$('#elderLater',panel).onclick=close;
      }
    }
    await save();
  });
}

/* ===================== people decisions ===================== */
function collectMentions(chapters, p) {
  const map = new Map();
  chapters.forEach((c, ci) => (c.people || []).forEach(m => {
    const key = (m.match_id && person(m.match_id) ? 'id:' + m.match_id : 'n:' + (m.name || m.mention).toLowerCase().replace(/^(your|my|his|her|our)\s+/, ''));
    if (key === 'id:' + p.id || (m.name || '').toLowerCase() === (p.call_name || '').toLowerCase()) return;
    const e = map.get(key) || { key, mention: m.mention || m.name, name: m.name || m.mention, relation: m.relation, chapters: new Set(), match: m.match_id && person(m.match_id) ? person(m.match_id) : matchPerson(S.snap.people, m.name || m.mention, p.id) || matchPerson(S.snap.people, m.mention, p.id) };
    e.chapters.add(ci); if (!e.relation && m.relation) e.relation = m.relation;
    // No name match, but the storyteller already has exactly one husband/wife (or one parent of that gender): it is them.
    if (!e.match && e.relation) {
      const g = S.g, kids = k => [...(g[k].get(p.id) || [])].map(person).filter(Boolean);
      const sex = /mother|mak|ibu|ma\b|妈|母/i.test(e.mention + e.name) ? 'f' : /father|ayah|bapa|pa\b|爸|父/i.test(e.mention + e.name) ? 'm' : null;
      const pool = e.relation === 'spouse' ? kids('spouses') : e.relation === 'parent' ? kids('parents').filter(x => !sex || x.gender === sex) : [];
      if (pool.length === 1) e.match = pool[0];
    }
    map.set(key, e);
  }));
  return [...map.values()].map(e => ({ ...e, action: e.match ? 'link' : 'new', personId: e.match?.id || null, gender: /mother|mak|grandma|wife|sister|aunt|daughter|ma\b|婆|妈|姐|妹/i.test(e.mention + ' ' + e.name) ? 'f' : /father|ayah|grandpa|husband|brother|uncle|son|kong|公|爸|哥|弟/i.test(e.mention + ' ' + e.name) ? 'm' : 'u' }));
}

/* ===================== review ===================== */
function review(res, ctx) {
  const p = teller();
  const items = res.chapters.map((c, k) => ({ keep: true, ...c, _k: k }));
  const traits = (res.traits || []).filter(t => items[t.chapter]);
  const ppl = collectMentions(items, p);
  const others = S.snap.people.filter(x => x.id !== p.id);
  const draw = () => {
    const pane = open(`<div class="kick">Check before saving</div><h2>${items.length} ${items.length === 1 ? 'chapter' : 'chapters'} found</h2>
      <div class="lead">${res.source === 'ai' ? 'The historian dated, placed and translated the story. Fix anything it got wrong.' : 'Offline guess: years and places were picked with simple rules. With the AI key set, this is done properly.'} <span class="tag ${res.source === 'ai' ? 'ai' : ''}">${res.source === 'ai' ? 'Arranged by AI' : 'Simple guess'}</span></div>
      ${ctx.story ? `<p class="ready">Updating “${esc(ctx.story.title)}” on the life path.</p>` : ''}
      ${items.map((c, k) => `<div class="card ${c.keep ? '' : 'off'}" data-k="${k}"><div><div class="vig">${svgScene(c.scene)}</div><label class="meta" style="display:flex;gap:6px;margin-top:10px;align-items:center"><input type="checkbox" data-f="keep" ${c.keep ? 'checked' : ''} ${k===0 && ctx.story?'disabled':''}> Keep</label></div>
        <div class="fld" style="margin:0">
          <div class="g2"><input type="text" data-f="yl" value="${esc(c.today ? 'Today' : c.year ?? '')}" placeholder="Year" aria-label="Year"><input type="text" data-f="title" value="${esc(c.title)}" aria-label="Title"></div>
          <div class="g2"><select data-f="scene" aria-label="Scene">${SCENES.map(s => `<option value="${s}" ${s === c.scene ? 'selected' : ''}>${SCENE_LBL[s]}</option>`).join('')}</select><input type="text" data-f="place" value="${esc(c.place)}" placeholder="Place" aria-label="Place"></div>
          ${c.summary ? `<div class="sum">${esc(c.summary)}</div>` : ''}
          <label>In ${esc(displayName(p))}'s words</label><textarea data-f="original" style="font-family:'Noto Serif SC',serif">${esc(c.original)}</textarea>
          <label>English</label><textarea data-f="en" placeholder="Translation">${esc(c.en)}</textarea>
          <label>Bahasa Malaysia</label><textarea data-f="ms" placeholder="Terjemahan">${esc(c.ms)}</textarea>
          <label>Attach a voice note <input type="file" data-f="voice" accept="audio/*"></label>${c.attachment ? '<small>'+esc(c.attachment.name)+'</small>':''}
          <div class="meta">${c.approx && !c.today ? 'Year estimated · ' : ''}${c.ask?.length ? 'Ask next time: ' + esc(c.ask.join(' · ')) : ''}</div></div></div>`).join('')}
      ${ppl.length ? `<h3>People mentioned · connect them to the family</h3><div class="lead">Each person exists once in the family tree. Link to someone already there, or add them.</div>
        ${ppl.map((m, i) => `<div class="who-row" data-i="${i}"><div><b>${esc(m.mention)}</b><small>in ${[...m.chapters].map(ci => esc(items[ci].title)).join(', ')}</small></div><div class="opts">
          <select data-w="pick" aria-label="Who is ${esc(m.mention)}">
            ${others.map(o => `<option value="${esc(o.id)}" ${m.action === 'link' && m.personId === o.id ? 'selected' : ''}>Same as ${esc(displayName(o))}${o.call_name && o.call_name !== o.name ? ' (' + esc(o.name) + ')' : ''}</option>`).join('')}
            <option value="__new" ${m.action === 'new' ? 'selected' : ''}>+ New person</option><option value="__skip" ${m.action === 'skip' ? 'selected' : ''}>Don't link</option></select>
          ${m.action === 'new' ? `<input type="text" data-w="name" value="${esc(m.name)}" aria-label="Name">
          <div class="g2"><select data-w="rel" aria-label="Relation">${Object.entries(REL_LBL).map(([k, v]) => `<option value="${k}" ${m.relation === k ? 'selected' : ''}>${esc(displayName(p))}'s ${v}</option>`).join('')}<option value="" ${!m.relation ? 'selected' : ''}>Not sure yet</option></select>
          <select data-w="gender" aria-label="Gender"><option value="u">-</option><option value="f" ${m.gender === 'f' ? 'selected' : ''}>female</option><option value="m" ${m.gender === 'm' ? 'selected' : ''}>male</option></select></div>` : m.action === 'link' && !relationTo(S.g, p.id, m.personId) ? `<select data-w="rel" aria-label="Relation"><option value="">Not connected yet: how are they related?</option>${Object.entries(REL_LBL).map(([k, v]) => `<option value="${k}" ${m.relation === k ? 'selected' : ''}>${esc(displayName(p))}'s ${v}</option>`).join('')}</select>` : m.action === 'link' ? `<small class="meta">${esc(displayName(p))}'s ${esc(relationTo(S.g, p.id, m.personId))}</small>` : ''}
          </div></div>`).join('')}` : ''}
      ${traits.length ? `<h3>Character noticed</h3><div class="chips">${traits.map(t => `<span>${esc(t.zh || '')} ${esc(t.en)}</span>`).join('')}</div><div class="lead" style="margin-top:6px">${traits.map(t => esc(t.why)).join(' ')}</div>` : ''}
      <div class="row"><button class="btn amb" id="place">Save to the life path →</button><button class="btn ghost" id="back">Back to the chat</button></div>`);
    $$('.card', pane).forEach(cd => { const c = items[+cd.dataset.k]; $$('[data-f]', cd).forEach(el => { el.oninput = el.onchange = () => {
      const k = el.dataset.f;
      if (k === 'keep') { c.keep = el.checked; cd.classList.toggle('off', !c.keep); }
      else if (k === 'yl') { const v = el.value.trim(); c.today = /today|now|kini|现在/i.test(v); const m = v.match(/\d{4}/); c.year = c.today ? null : m ? +m[0] : null; c.approx = /c\.|~|about|sekitar/i.test(v); }
      else if (k === 'scene') { c.scene = el.value; cd.querySelector('.vig').innerHTML = svgScene(c.scene); }
      else if (k === 'voice') { c.attachment=el.files[0] || null; c.attachmentPath=null; }
      else c[k] = el.value;
    }; }); });
    $$('.who-row', pane).forEach(row => { const m = ppl[+row.dataset.i]; $$('[data-w]', row).forEach(el => { el.onchange = el.oninput = () => {
      const w = el.dataset.w;
      if (w === 'pick') { m.action = el.value === '__new' ? 'new' : el.value === '__skip' ? 'skip' : 'link'; m.personId = m.action === 'link' ? el.value : null; draw(); }
      else if (w === 'name') m.name = el.value; else if (w === 'rel') m.relation = el.value || null; else if (w === 'gender') m.gender = el.value;
    }; }); });
    $('#back', pane).onclick = ctx.back;
    $('#place', pane).onclick = async e => {
      e.target.disabled = true; e.target.textContent = 'Saving...';
      try { const ids = await commit({ items: items.filter(c => c.keep), ppl, traits: traits.filter(t => items[t.chapter].keep).map(t => ({ ...t, chapterRef: items[t.chapter] })), ctx, status: 'published', updateStory: ctx.story }); close(); emit('saved', ids); }
      catch (err) {
        e.target.disabled=false;e.target.textContent=ctx.savedRows?'Retry family links':'Save to the life path →';
        if(ctx.savedRows) {
          $$('input,select,textarea,#back',pane).forEach(el=>el.disabled=true);
          toast('Your chapter is saved. Retry to finish its family links.');
        } else if(/another device|conflict/i.test(err.message)) {
          toast('Someone else continued this story. You can keep your telling as a separate chapter.');
          const save=e.target, retry=save.onclick;
          save.textContent='Save as a separate chapter';save.onclick=async event=>{
            await forkForSave(ctx,items);save.onclick=retry;await retry(event);
          };
        } else toast('Could not save: '+err.message);
      }
    };
  };
  draw();
}

/* ===================== save ===================== */

async function forkForSave(ctx,items) {
  const prior=ctx.session.record;
  const fork={...prior,id:uid(),chapter_id:null,status:'open',updated_at:new Date().toISOString()};
  await ctx.journal.write(fork).catch(()=>{});
  ctx.journal.forget(prior.id);ctx.session.record=fork;ctx.story=null;
  items.forEach(c=>{delete c._id;});
}

async function saveChapters(items,ctx,status,updateStory,p,st) {
  const record=ctx.session.record, fid=record.family_id;
  const siblings=storiesOf(p.id).filter(s=>s.chat_id===record.id && s.id!==updateStory?.id);
  const existing=items.map((c,i)=>{
    if(i===0) return updateStory;
    const byTitle=siblings.findIndex(s=>s.title===c.title && s.year===c.year);
    const matches=siblings.filter(s=>s.year!=null && s.year===c.year);
    const index=byTitle>=0 ? byTitle : matches.length===1 ? siblings.indexOf(matches[0]) : -1;
    return index<0 ? null : siblings.splice(index,1)[0];
  });
  const priorPaths=existing.map(s=>s?recordingPaths(s):[]);
  const allOld=new Set(priorPaths.flat());
  const added=chapterRecordings(items,[],record.recording_paths.filter(path=>!allOld.has(path)),ctx.session.clips);
  const rows=[];
  for (const [index,c] of items.entries()) {
    const old=existing[index];
    if (c.attachment && !c.attachmentPath) {
      const ext=c.attachment.name.match(/\.([a-z\d]{1,5})$/i)?.[1] || 'webm';
      c.attachmentPath=await st.upload(fid,c.attachment,ext);
    }
    const paths=[...new Set([...priorPaths[index],...added[index],c.attachmentPath].filter(Boolean))];
    c._id=old?.id || c._id || uid();
    rows.push({id:c._id,family_id:fid,person_id:p.id,chat_id:record.id,told_by:old?.told_by || displayName(p),
      year:c.today?null:c.year,approx:!!c.approx,is_today:!!c.today,
      title:c.title || 'A memory',place:c.place || '',scene:SCENES.includes(c.scene)?c.scene:'generic',
      original:c.original || '',en:c.en || '',ms:c.ms || '',summary:c.summary || '',ask:c.ask || [],status,
      photo_path:old?.photo_path || null,recording_paths:paths,audio_path:paths[0] || null});
  }
  await ctx.journal.flush();
  const conversation={...record,chapter_id:rows[0].id,status:'saved',updated_at:new Date().toISOString(),
    recording_paths:[...new Set([...record.recording_paths,...items.map(c=>c.attachmentPath).filter(Boolean)])]};
  const created=await st.saveConversationChapters({conversation,chapters:rows});
  ctx.journal.forget(record.id);
  await ctx.drafts?.clear().catch(()=>{});
  return created;
}
async function saveFamilyLinks({items,ppl,traits,ctx},created,p,st) {
  const fid=ctx.session.record.family_id;
  const snap=await st.load(fid);
  const people=[...snap.people], rels=[...snap.relations];
  const g = () => graph(people, rels);
  const addEdge = async e => {
    if (!e || e.a === e.b) return;
    const row = await st.insert('relations', { family_id: fid, ...e }); rels.push(row);
    for (const x of implied(g(), e)) { const r2 = await st.insert('relations', { family_id: fid, a: x.a, b: x.b, kind: x.kind }); rels.push(r2); }
  };
  // 1. people: create new ones, connect them (and anything that connection implies)
  const idFor = new Map();
  for (const m of ppl) {
    if (m.action === 'skip' || !items.some((c,i)=>m.chapters.has(c._k ?? i))) continue;
    let pid = m.personId;
    if (m.action === 'new') {
      const name = (m.name || m.mention || '').trim(); if (!name) continue;
      const again = matchPerson(people, name, p.id);
      if (again && again.name.toLowerCase() === name.toLowerCase()) pid = again.id;
      else {
        const kinish = /^(ah|mak|pak|tok|atuk|nenek|uncle|auntie|aunty|paati|thatha|amma|appa)\b/i.test(name) || /[公婆妈爸哥姐弟妹叔姨舅]/.test(name);
        m.newId ||= uid();
        const row = await st.insert('people', { id:m.newId, family_id: fid, name, call_name: kinish ? name : null, gender: m.gender || 'u', aliases: m.mention && m.mention !== name ? [m.mention] : [] });
        people.push(row); pid = row.id;
      }
    }
    if (!pid) continue;
    idFor.set(m.key, pid);
    if (m.relation && !relationTo(g(), p.id, pid)) await addEdge(edgeFor(p.id, pid, m.relation));
  }

  for (const [i,story] of created.entries()) for (const m of ppl) {
    const pid=idFor.get(m.key);
    if(pid && m.chapters.has(items[i]._k ?? i)) await st.link(story.id,pid,m.mention);
  }
  const existing=new Set(snap.traits.filter(t=>t.person_id===p.id).map(t=>t.en.toLowerCase()));
  for (const t of traits) if (!existing.has(t.en.toLowerCase()) && t.chapterRef?._id) {
    await st.insert('traits',{family_id:fid,person_id:p.id,zh:t.zh || '',en:t.en,why:t.why || '',story_id:t.chapterRef._id});
    existing.add(t.en.toLowerCase());
  }
}
export async function commit({items,ppl,traits=[],ctx,status='published',updateStory=null}) {
  if (!items.length) throw new Error('Choose a chapter to keep.');
  const p=person(ctx.session.record.person_id), st=S.store;
  ctx.savedRows ||= await saveChapters(items,ctx,status,updateStory,p,st);
  if(ppl.length || traits.length) await saveFamilyLinks({items,ppl,traits,ctx},ctx.savedRows,p,st);
  await refresh().catch(()=>toast('Your chapter is saved. Reopen the book to refresh the path.'));
  return ctx.savedRows.map(s=>s.id);
}

// Elder mode: link people automatically (no review screen); stories are saved as "to check".
export function autoPeople(chapters) {
  return collectMentions(chapters.map((c, k) => ({ ...c, _k: k })), teller());
}
