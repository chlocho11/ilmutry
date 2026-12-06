// Family: one shared tree. Each person exists once; relations connect them; duplicates can be merged.
// Also: "Who they are" (character traits) and choosing whose life film to open.
import { $, $$, esc, open, close, toast, pronoun, ylab } from './util.js';
import { S, teller, tellers, person, storiesOf, storiesMentioning, displayName, refresh, setTeller, emit } from './state.js';
import { generations, relationTo, implied, graph } from './kin.js';
import { RELATIONS } from './family-draft.js';
import { uid } from './util.js';
import { portrait, aiOn } from './ai.js';

const KINDS = [['parent', 'is the father / mother of'], ['child', 'is the son / daughter of'], ['spouse', 'is the husband / wife of'], ['sibling', 'is the brother / sister of']];
const edge = (x, y, k) => k === 'parent' ? { a: x, b: y, kind: 'parent' } : k === 'child' ? { a: y, b: x, kind: 'parent' } : { a: x, b: y, kind: k };
const opt = (list, sel, skip) => list.filter(p => p.id !== skip).map(p => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(displayName(p))}${p.call_name && p.call_name !== p.name ? ' · ' + esc(p.name) : ''}</option>`).join('');
const card = (p, root) => {
  const r = root && p.id !== root.id ? relationTo(S.g, root.id, p.id) : null;
  return `<button class="per ${root && p.id === root.id ? 'her' : ''} ${p.is_storyteller ? 'st' : ''}" data-p="${esc(p.id)}"><b>${esc(displayName(p))}</b>${p.other_name ? `<span>${esc(p.other_name)}</span>` : ''}<small>${p.call_name && p.call_name !== p.name ? esc(p.name) + ' · ' : ''}${r ? esc(displayName(root)) + "'s " + esc(r) : p.born_year ? 'b. ' + p.born_year : ''}</small></button>`;
};

export function familyPanel() { close(); emit('family',S.family.id); }

/* ---------- family connections and shared memories ---------- */
function familyConnections() {
  const root = teller(); const all = S.snap.people;
  const lv = root ? generations(S.g, root.id) : new Map();
  const levels = [...new Set([...lv.values()])].sort((a, b) => a - b);
  const name = l => ({ '-3': 'Great-grandparents', '-2': 'Grandparents', '-1': 'Parents', '0': 'Their generation', '1': 'Children', '2': 'Grandchildren', '3': 'Great-grandchildren' })[l] || (l < 0 ? 'Ancestors' : 'Descendants');
  const loose = all.filter(p => !lv.has(p.id));
  const mems = root ? S.snap.memories.filter(m => m.person_id === root.id) : [];
  const pane = open(`<div class="kick">${esc(S.family.name)}</div><h2>The family tree</h2>
    <div class="lead">Everyone appears once. Stories link to people, and connections are shared by every film in the family. Tap a person to edit, connect or merge.</div>
    ${root ? levels.map(l => `<div class="gen-l">${name(l)}${l === 0 ? ' · ' + esc(displayName(root)) : ''}</div><div class="gen">${all.filter(p => lv.get(p.id) === l).sort((a, b) => (a.born_year || 3000) - (b.born_year || 3000)).map(p => card(p, root)).join('')}</div>`).join('') : ''}
    ${loose.length ? `<div class="gen-l" style="margin-top:28px">Not connected to ${esc(displayName(root) || 'the tree')} yet</div><div class="gen">${loose.map(p => card(p, null)).join('')}</div>` : ''}
    <div class="row" style="justify-content:center"><button class="btn" id="addp">+ Add a person</button></div>
    ${root ? `<h3>Memories of ${esc(displayName(root))} from the family</h3>
      ${mems.map(m => `<div class="mem"><q>${esc(m.body)}</q><small>${esc(m.author_name || 'Family')}</small></div>`).join('') || '<p class="lead">Ask aunties, uncles and cousins to add theirs.</p>'}
      <div class="fld"><input type="text" id="mn" placeholder="Your name (e.g. Uncle Wei)" value="${esc(S.snap.members.find(m => m.user_id === S.user?.id)?.display_name || '')}"><textarea id="mt" placeholder="Add your own memory of ${esc(displayName(root))}..."></textarea></div>
      <div class="row"><button class="btn" id="madd">Add memory</button></div>` : ''}`);
  $$('[data-p]', pane).forEach(b => b.onclick = () => personPanel(b.dataset.p));
  $('#addp', pane).onclick = () => addPersonPanel();
  const madd = $('#madd', pane);
  if (madd) madd.onclick = async () => { const t = $('#mt', pane).value.trim(); if (!t) return $('#mt', pane).focus(); await S.store.insert('memories', { family_id: S.family.id, person_id: root.id, author_name: $('#mn', pane).value.trim() || 'Family', body: t }); await refresh(); familyPanel(); toast('Memory added'); };
}

/* ---------- connect with implied links ---------- */
async function connect(x, y, kind) {
  const e = edge(x,y,kind);
  if(e.a===e.b)return [];
  if(e.kind==='sibling'){
    await S.store.insert('relations',{family_id:S.family.id,...e});
  } else {
    const id=e.kind==='parent'?e.b:e.a, p=person(id);
    const existingParent=[...S.g.parents.get(id)][0], existingSpouse=[...S.g.spouses.get(id)][0];
    await S.store.saveTreePerson(S.family.id,p,{
      parentId:e.kind==='parent'?e.a:existingParent || null,
      spouseId:e.kind==='spouse'?e.b:existingSpouse || null
    });
  }
  await refresh();return [];
}
function previewImplied(x,y,kind){
  if(!x||!y||x===y)return [];
  return implied(S.g,edge(x,y,kind));
}

/* ---------- one person ---------- */
export function personPanel(id) {
  const p = person(id); if (!p) return familyPanel();
  const root = teller(), others = S.snap.people.filter(o => o.id !== id);
  const rels = S.snap.relations.filter(r => r.a === id || r.b === id).map(r => {
    const o = person(r.a === id ? r.b : r.a); if (!o) return null;
    const t = r.kind === 'parent' ? (r.a === id ? 'parent of' : 'child of') : r.kind === 'spouse' ? 'married to' : 'sibling of';
    return { r, o, t };
  }).filter(Boolean);
  const told = storiesMentioning(id), own = storiesOf(id);
  const pane = open(`<div class="kick">${root && root.id !== id && relationTo(S.g, root.id, id) ? esc(displayName(root)) + "'s " + esc(relationTo(S.g, root.id, id)) : 'Person'}</div><h2>${esc(displayName(p))}</h2>
    ${p.aliases?.length ? `<div class="lead">Also known as ${p.aliases.map(esc).join(', ')}</div>` : ''}
    <div class="row">${p.is_storyteller ? `<button class="btn amb" id="film">Open ${esc(pronoun(p)[1])} life film (${own.length})</button>` : `<button class="btn amb" id="film">Start ${esc(pronoun(p)[1])} life film</button>`}<button class="btn ghost" id="back">← Family tree</button></div>
    <h3>Details</h3>
    <div class="fld"><label>Full name</label><input type="text" id="n" value="${esc(p.name)}"></div>
    <div class="g2" style="margin-top:8px"><div class="fld"><label>Family calls them</label><input type="text" id="c" value="${esc(p.call_name || '')}" placeholder="Ah Ma, Atuk..."></div><div class="fld"><label>Other script</label><input type="text" id="o" value="${esc(p.other_name || '')}" placeholder="陈秀兰"></div></div>
    <div class="g2" style="margin-top:8px"><div class="fld"><label>Born</label><input type="number" id="b" value="${esc(p.born_year || '')}" inputmode="numeric"></div><div class="fld"><label>Grew up in</label><input type="text" id="bp" value="${esc(p.birthplace || '')}"></div></div>
    <div class="g2" style="margin-top:8px"><div class="fld"><label>Gender</label><select id="gd"><option value="u">-</option><option value="f" ${p.gender === 'f' ? 'selected' : ''}>female</option><option value="m" ${p.gender === 'm' ? 'selected' : ''}>male</option></select></div><div class="fld"><label>Speaks</label><input type="text" id="lg" value="${esc(p.language || '')}" placeholder="Hokkien, Malay..."></div></div>
    <div class="row"><button class="btn" id="save">Save details</button></div>
    <h3>Connections</h3>
    <div class="list">${rels.map(x => `<div class="li"><div style="flex:1"><b>${esc(x.t)} ${esc(displayName(x.o))}</b></div><button class="btn ghost sm" data-rm="${esc(x.r.id)}">Remove</button></div>`).join('') || '<p class="lead">Not connected to anyone yet.</p>'}</div>
    <div class="fld"><label>Add a connection</label><div class="g2" style="grid-template-columns:1fr 1fr"><select id="k">${KINDS.map(([k, t]) => `<option value="${k}">${esc(displayName(p))} ${t}</option>`).join('')}</select><select id="w">${opt(others, root && root.id !== id ? root.id : others[0]?.id, id)}</select></div></div>
    <div id="imp" class="meta" style="margin-top:8px"></div>
    <div class="row"><button class="btn" id="con" ${others.length ? '' : 'disabled'}>Connect</button></div>
    <h3>Same person twice?</h3><div class="lead">If "${esc(displayName(p))}" is the same as someone else in the tree, merge them. Stories, mentions and connections all move onto one person.</div>
    <div class="g2" style="grid-template-columns:1fr auto;margin-top:8px"><select id="mg"><option value="">Choose who to merge with...</option>${opt(others, null, id)}</select><button class="btn ghost" id="merge">Merge</button></div>
    ${told.length ? `<h3>Mentioned in</h3><div class="list">${told.map(s => `<div class="li"><div><b>${esc(s.title)}</b><small>${esc(ylab(s))} · ${esc(displayName(person(s.person_id)))}'s film</small></div></div>`).join('')}</div>` : ''}
    <div class="row" style="margin-top:30px"><button class="btn danger" id="del">Remove ${esc(displayName(p))} from the family</button></div>`);
  $('#back', pane).onclick = familyPanel;
  $('#film', pane).onclick = async () => { if (!p.is_storyteller) await S.store.update('people', id, { is_storyteller: true }); await refresh(); setTeller(id); close(); emit('go', 'path'); };
  $('#save', pane).onclick = async () => {
    const v = s => $(s, pane).value.trim();
    await S.store.update('people', id, { name: v('#n') || p.name, call_name: v('#c') || null, other_name: v('#o') || null, born_year: parseInt(v('#b')) || null, birthplace: v('#bp') || null, gender: $('#gd', pane).value, language: v('#lg') || null });
    await refresh(); toast('Saved'); personPanel(id);
  };
  $$('[data-rm]', pane).forEach(b => b.onclick = async () => { await S.store.remove('relations', b.dataset.rm); await refresh(); personPanel(id); });
  const showImp = () => { const imp = previewImplied(id, $('#w', pane).value, $('#k', pane).value); $('#imp', pane).innerHTML = imp.length ? 'In the family tree, this means: ' + imp.map(i => esc(i.why)).join('; ') + '.' : ''; };
  $('#k', pane).onchange = $('#w', pane).onchange = showImp; showImp();
  $('#con',pane).onclick=async e=>{
    const button=e.currentTarget;button.disabled=true;
    try{await connect(id,$('#w',pane).value,$('#k',pane).value);toast('Connected');personPanel(id);}
    catch(error){toast(error.message);button.disabled=false;}
  };
  let sureM = false;
  $('#merge', pane).onclick = async e => {
    const other = $('#mg', pane).value; if (!other) return toast('Choose who to merge with');
    if (S.snap.members.some(m=>m.person_id===id) && S.snap.members.some(m=>m.person_id===other)) return toast('Each person is linked to a different account. Choose which page to unlink in Settings first.');
    if (!sureM) { sureM = true; e.target.textContent = `Yes, they are the same person`; return; }
    // keep whichever record holds more (film, stories, connections, details), so nothing useful is lost
    const score = x => (x.is_storyteller ? 100 : 0) + storiesOf(x.id).length * 10 + S.snap.relations.filter(r => r.a === x.id || r.b === x.id).length * 3 + ['born_year', 'other_name', 'call_name', 'birthplace', 'language'].filter(f => x[f]).length + (x.gender !== 'u' ? 1 : 0);
    const [keep, drop] = score(person(other)) > score(p) ? [other, id] : [id, other];
    await S.store.merge(keep, drop); await refresh(); toast(`Merged into ${displayName(person(keep))}`); personPanel(keep);
  };
  let sureD = false;
  $('#del', pane).onclick = async e => {
    if (!sureD) { sureD = true; e.target.textContent = own.length ? `Tap again: this also deletes ${own.length} chapters of their film` : 'Tap again to remove'; return; }
    await S.store.remove('people', id); await refresh(); toast('Removed'); familyPanel();
  };
}

/* ---------- add a person ---------- */
export function addPersonPanel({ film = false } = {}) {
  if(!film)return editTreePerson();
  const root = teller(), all = S.snap.people;
  const pane = open(`<div class="kick">${film ? 'New life film' : 'Family tree'}</div><h2>${film ? 'Whose life are we recording?' : 'Add a person'}</h2>
    ${film && all.some(p => !p.is_storyteller) ? `<div class="lead">Already in the tree? Pick them, so their film shares the same family.</div>
      <div class="list">${all.filter(p => !p.is_storyteller).map(p => `<div class="li"><div style="flex:1"><b>${esc(displayName(p))}</b><small>${esc(p.name)}${root && relationTo(S.g, root.id, p.id) ? ' · ' + esc(displayName(root)) + "'s " + esc(relationTo(S.g, root.id, p.id)) : ''}</small></div><button class="btn ghost sm" data-pick="${esc(p.id)}">Choose</button></div>`).join('')}</div><h3>Or someone new</h3>` : ''}
    <div class="fld"><label>What does the family call them?</label><input type="text" id="c" placeholder="Ah Ma, Atuk, Paati, Grandpa, Lola..." autofocus></div>
    <div class="fld"><label>Full name</label><input type="text" id="n" placeholder="e.g. Lim Ah Chai"></div>
    <div class="g2" style="margin-top:8px"><div class="fld"><label>Other script (optional)</label><input type="text" id="o" placeholder="林亚才"></div><div class="fld"><label>Born</label><input type="number" id="b" placeholder="1947" inputmode="numeric"></div></div>
    <div class="g2" style="margin-top:8px"><div class="fld"><label>Gender</label><select id="gd"><option value="u">-</option><option value="f">female</option><option value="m">male</option></select></div><div class="fld"><label>Speaks</label><input type="text" id="lg" placeholder="Hokkien, Cantonese, Tamil, Malay..."></div></div>
    <div class="fld"><label>Grew up in</label><input type="text" id="bp" placeholder="Kampar, Perak"></div>
    ${all.length ? `<div class="fld"><label>Connect to the family</label><div class="g2" style="grid-template-columns:1fr 1fr"><select id="k"><option value="">Not now</option>${KINDS.map(([k, t]) => `<option value="${k}">They ${t}</option>`).join('')}</select><select id="w">${opt(all, root?.id)}</select></div></div>` : ''}
    <div class="row"><button class="btn amb" id="mk">${film ? 'Start the life path →' : 'Add to the family'}</button></div>`);
  $$('[data-pick]', pane).forEach(b => b.onclick = async () => { await S.store.update('people', b.dataset.pick, { is_storyteller: true }); await refresh(); setTeller(b.dataset.pick); close(); emit('go', 'path'); emit('add-story'); });
  $('#mk', pane).onclick = async () => {
    const v = s => ($(s, pane)?.value || '').trim();
    const call = v('#c'), name = v('#n') || call; if (!name) return $('#c', pane).focus();
    const row = await S.store.insert('people', { family_id: S.family.id, name, call_name: call || null, other_name: v('#o') || null, born_year: parseInt(v('#b')) || null, gender: v('#gd') || 'u', language: v('#lg') || null, birthplace: v('#bp') || null, is_storyteller: film, aliases: [] });
    await refresh();
    const k = v('#k'); if (k) await connect(row.id, v('#w'), k);
    if (film) { setTeller(row.id); close(); emit('go', 'path'); emit('add-story'); } else { toast('Added'); personPanel(row.id); }
  };
}

/* ---------- choose whose film ---------- */
export function filmsPanel() {
  const list = tellers();
  const pane = open(`<div class="kick">${esc(S.family.name)}</div><h2>Whose life?</h2><div class="lead">One film per person, all in one family tree.</div>
    <div class="list">${list.map(p => `<div class="li ${p.id === S.tellerId ? 'on' : ''}"><div style="flex:1"><b>${esc(displayName(p))} · ${esc(p.name)}</b><small>${storiesOf(p.id).length} chapters${p.born_year ? ' · born ' + p.born_year : ''}</small></div><button class="btn ghost sm" data-open="${esc(p.id)}">${p.id === S.tellerId ? 'Open' : 'Switch'}</button></div>`).join('') || '<p class="lead">No films yet.</p>'}</div>
    <div class="row"><button class="btn amb" id="nf">+ Start a film for someone</button></div>`);
  $$('[data-open]', pane).forEach(b => b.onclick = () => { setTeller(b.dataset.open); close(); emit('go', 'path'); });
  $('#nf', pane).onclick = () => addPersonPanel({ film: true });
}

/* ---------- who they are ---------- */
export function whoPanel() {
  const p = teller(); if (!p) return;
  const [p1, p2] = pronoun(p), list = storiesOf(p.id), tr = S.snap.traits.filter(t => t.person_id === p.id);
  const pane = open(`<div class="kick">Who ${p1} ${p1 === 'they' ? 'are' : 'is'}</div><h2>${esc(p.name)}${p.other_name ? ' · ' + esc(p.other_name) : ''}</h2>${p.portrait_line ? `<p class="q" style="font-size:24px">${esc(p.portrait_line)}</p>` : ''}
    <div class="lead">Not dates, but character. Each trait comes from ${p2} own stories, so you can see where it came from.</div>
    ${tr.map(t => { const s = list.find(x => x.id === t.story_id); return `<div class="trait"><div><div class="zh">${esc(t.zh || '')}</div><div class="en">${esc(t.en)}</div></div><div><p>${esc(t.why || '')}</p>${s ? `<small>Heard in <span class="src" data-s="${esc(s.id)}">${esc(ylab(s))} · ${esc(s.title)}</span></small>` : ''}</div></div>`; }).join('') || '<p class="lead" style="margin-top:20px">No traits yet. They appear as stories are added.</p>'}
    <div class="row">${aiOn() && list.length ? `<button class="btn" id="re">Read all ${p2} stories again</button>` : ''}<span class="lead" id="rs"></span></div>`);
  $$('.src', pane).forEach(s => s.onclick = () => { S.cur = list.findIndex(x => x.id === s.dataset.s); close(); emit('go', 'film'); });
  const re = $('#re', pane);
  if (re) re.onclick = async () => {
    re.disabled = true; $('#rs', pane).textContent = 'The historian is reading every chapter...';
    try {
      const r = await portrait({ teller: p, stories: list.map(s => ({ id: s.id, year: s.year, today: s.is_today, title: s.title, summary: s.summary, en: s.en || s.original })) });
      if (!r.traits?.length) throw new Error('none');
      for (const t of tr) await S.store.remove('traits', t.id);
      for (const t of r.traits) await S.store.insert('traits', { family_id: S.family.id, person_id: p.id, zh: t.zh || '', en: t.en, why: t.why || '', story_id: list.some(s => s.id === t.story_id) ? t.story_id : null });
      if (r.line) await S.store.update('people', p.id, { portrait_line: r.line });
      await refresh(); whoPanel();
    } catch { $('#rs', pane).textContent = 'Could not reach the historian just now.'; re.disabled = false; }
  };
}

// Canonical parent and spouse choices place a person in the branching tree.
export function editTreePerson(id) {
  const p=person(id) || {}, self=S.snap.members.find(m=>m.user_id===S.user?.id)?.person_id;
  const parent=S.snap.relations.find(r=>r.kind==='parent' && r.b===id)?.a;
  const spouse=S.snap.relations.find(r=>r.kind==='spouse' && (r.a===id || r.b===id));
  const partner=spouse && (spouse.a===id ? spouse.b : spouse.a);
  const current=p.relation_label || (self && id && relationTo(S.g,self,id)) || '';
  const kinds=[...Object.keys(RELATIONS)];
  if(current && !kinds.includes(current))kinds.push(current);
  const pane=open(`<div class="kick">${esc(S.family.name)}</div><h2>${id ? 'Edit '+(self===id?'your details':esc(displayName(p))) : 'Add a family member'}</h2>
    <form id="kinForm"><div class="fld"><label for="c">What the family calls ${self===id?'you':'them'}</label><input id="c" type="text" value="${esc(p.call_name)}" placeholder="Ah Ma, Atuk, Paati..."></div>
    <div class="fld"><label for="n">Full name</label><input id="n" type="text" value="${esc(p.name)}"></div>
    <div class="g2 kin-fields"><div class="fld"><label for="o">Chinese or other-script name</label><input id="o" type="text" value="${esc(p.other_name)}"></div><div class="fld"><label for="b">Birth year</label><input id="b" type="number" min="1000" max="${new Date().getFullYear()}" value="${esc(p.born_year)}"></div></div>
    ${id && self===id?'':`<div class="fld"><label for="relLabel">They are your</label><select id="relLabel"><option value="">Choose a relation</option>${kinds.map(k=>`<option ${k===current?'selected':''}>${esc(k)}</option>`).join('')}</select></div>`}
    <div class="g2 kin-fields"><div class="fld"><label for="childOf">Child of</label><select id="childOf"><option value="">No parent chosen</option>${opt(S.snap.people,parent,id)}</select></div>
    <div class="fld"><label for="marriedTo">Married to</label><select id="marriedTo"><option value="">No spouse chosen</option>${opt(S.snap.people,partner,id)}</select></div></div>
    <div class="fld"><label for="bp">Grew up in</label><input id="bp" type="text" value="${esc(p.birthplace)}"></div>
    <div class="fld"><label for="lg">Speaks</label><input id="lg" type="text" value="${esc(p.language)}"></div>
    <div class="row"><button class="btn amb" id="save">${id?'Save':'Add to the family'}</button><button class="btn ghost" type="button" id="cancelKin">Cancel</button></div>
    <p id="kinError" role="alert"></p></form>
    ${id ? `<div class="row"><button class="btn ghost" id="advancedKin">Other connections and merging</button><button class="btn ghost" id="familyMemories">Family memories</button><button class="btn danger" id="removeKin">Remove ${esc(displayName(p))}</button></div>`:''}`);
  const stableId=id || uid(), value=s=>$(s,pane)?.value.trim() || '';
  const relationSelect=$('#relLabel',pane);
  if(self && relationSelect)relationSelect.onchange=()=>{
    const rel=relationSelect.value.toLowerCase(), childOf=$('#childOf',pane), married=$('#marriedTo',pane);
    if(rel==='child') childOf.value=self;
    else if(rel==='sibling') childOf.value=[...S.g.parents.get(self)][0] || '';
    else if(childOf.value===self)childOf.value='';
    if(rel==='spouse')married.value=self;
    else if(married.value===self)married.value='';
  };

  $('#cancelKin',pane).onclick=close;
  $('#kinForm',pane).onsubmit=async event=>{
    event.preventDefault();
    const call=value('#c'),name=value('#n')||call;
    if(!name){$('#kinError',pane).textContent='Please enter a name or what the family calls them.';$('#c',pane).focus();return;}
    const submit=$('#save',pane);submit.disabled=true;
    try{
      const parentId=value('#childOf'), spouseId=value('#marriedTo');
      const parentMap=new Map(S.snap.relations.filter(r=>r.kind==='parent' && r.b!==stableId).map(r=>[r.b,r.a]));
      if(parentId)parentMap.set(stableId,parentId);
      function hasAncestor(child,ancestor){
        const seen=new Set();
        for(let id=parentMap.get(child);id && !seen.has(id);id=parentMap.get(id)){
          if(id===ancestor)return true;seen.add(id);
        }
        return false;
      }
      if(hasAncestor(stableId,stableId))throw new Error('A parent cannot be their own descendant.');
      if(spouseId && (hasAncestor(stableId,spouseId)||hasAncestor(spouseId,stableId)))throw new Error('A person cannot be both a spouse and an ancestor.');
      if(self && id!==self){
        const rel=value('#relLabel').toLowerCase();
        if(rel && ((spouseId===self && !['spouse','husband','wife','relative'].includes(rel)) ||
          (parentId===self && !['child','son','daughter','relative'].includes(rel))))
          throw new Error('Please check the relation and the parent or spouse you chose.');
      }
      await S.store.saveTreePerson(S.family.id,{id:stableId,name,call_name:call||null,other_name:value('#o')||null,born_year:Number(value('#b'))||null,birthplace:value('#bp')||null,language:value('#lg')||null,gender:p.gender||'u',relation_label:value('#relLabel')||p.relation_label||null,is_storyteller:true},{parentId:value('#childOf')||null,spouseId:value('#marriedTo')||null});
      await refresh();close();toast(id?'Details saved':'Added to the family');
    }catch(e){$('#kinError',pane).textContent=e.message;submit.disabled=false;}
  };
  if(!id)return;
  $('#advancedKin',pane).onclick=()=>personPanel(id);
  $('#familyMemories',pane).onclick=()=>{setTeller(id);familyConnections();};
  const remove=$('#removeKin',pane);
  remove.onclick=async()=>{
    if(!remove.dataset.confirm){remove.dataset.confirm='1';const n=storiesOf(id).length;remove.textContent=n?'Tap again: deletes '+n+(n===1?' story':' stories')+' too':'Tap again to remove';return;}
    remove.disabled=true;
    try{await S.store.remove('people',id);await refresh();close();toast('Removed');}catch(e){$('#kinError',pane).textContent=e.message;remove.disabled=false;}
  };
}

