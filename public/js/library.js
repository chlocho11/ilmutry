import { $, $$, esc, ylab, sortKey } from './util.js';
import { S, emit, displayName } from './state.js';
import { svgScene } from './scenes.js';
import { buildTree } from './family-tree.js';

const branchColours = ['#d9a35b','#7fb8a6','#d08a9c','#97a6e0','#b8c46a','#e39a6f'];
export const isSample = () => S.store?.mode === 'local' && localStorage.getItem('rooted_library') === 'sample';
const storyCount = n => n + (n === 1 ? ' story' : ' stories');
const newest = (a,b) => String(b.created_at || '').localeCompare(String(a.created_at || '')) || sortKey(b)-sortKey(a);
const ownMember = snap => snap.members.find(m=>m.user_id === S.user?.id);
const selfName = snap => {
  const m = ownMember(snap);
  return displayName(snap.people.find(p=>p.id === m?.person_id)) || m?.display_name || '';
};
function header(back, username) {
  return `<header class="library-bar"><button class="library-brand" data-about>Rooted <span lang="zh">家史</span></button>
  ${back ? '<button class="tb" data-books>← Books</button>' : ''}<span class="library-space"></span>
  ${back ? '<button class="tb" data-elder>Elder mode</button>' : ''}
  <button class="tb" data-account aria-label="Account and family settings">${esc(username || 'Account')}</button></header>`;
}
function wireHeader(el) {
  $('[data-about]',el).onclick = () => emit('landing');
  const back=$('[data-books]',el); if (back) back.onclick=()=>emit('books');
  const signIn=$('[data-sample-voice]',el);if(signIn)signIn.onclick=()=>emit('sample-voice-sign-in');
  $('[data-account]',el).onclick=()=>emit('account');
  const elder=$('[data-elder]',el); if (elder) elder.onclick=()=>emit('family-elder');
}
export function wireLanding() {
  $('#lStart').onclick = () => emit('start-family',{chat:true});
  $('#lType').onclick = () => emit('start-family',{chat:true,typed:true});
  $('#lBooks').onclick = () => emit('personal-library');
  $('#lSample').onclick = () => emit('sample-library');
}
export function drawShelf(snapshots) {
  const el=$('#books');
  const username = snapshots.map(selfName).find(Boolean) || S.user?.user_metadata?.name || '';
  el.innerHTML=header(false,username)+`<div class="library-content"><div class="kick">${isSample() ? 'Sample · made up for the demo' : 'Rooted · 家史'}</div>
    <h1>${username ? esc(username) + "'s family books" : 'Your family books'}</h1>
    <p class="library-lead">Every family you belong to has its own book. Tap a book to open its family tree.</p>
    <div class="book-grid">${snapshots.map(snap=>{
      const f=snap.family, mine=selfName(snap), eldest=[...snap.people].sort((a,b)=>(a.born_year ?? Infinity)-(b.born_year ?? Infinity))[0];
      const first=snap.stories.filter(s=>s.person_id===eldest?.id).sort((a,b)=>sortKey(a)-sortKey(b))[0];
      const colour=/^#[0-9a-f]{6}$/i.test(f.cover_colour || '') ? f.cover_colour : '#5e2c26';
      return `<div class="book-tile"><button class="book-cover" style="--cover:${colour}" data-book="${esc(f.id)}">
        <span class="cover-scene" aria-hidden="true">${svgScene(first?.scene || 'generic')}</span><span class="cover-text">
        ${f.zh ? `<span class="book-zh" lang="zh">${esc(f.zh)}</span>` : ''}<strong>${esc(f.name)}</strong>
        <small>${snap.people.length + (snap.people.length===1?' person':' people')} · ${storyCount(snap.stories.length)}</small></span></button>
        <p>${mine ? `You are <b>${esc(mine)}</b> in this book` : 'Your family book'}</p></div>`;
    }).join('')}<button class="new-book" id="newBook"><strong>+ New family book</strong><span>Just talk. Rooted draws the tree.</span></button></div>
    <footer class="library-actions"><button class="btn ghost" data-sample-voice>Sign in for live voice</button><button class="btn ghost" data-what>What is Rooted?</button>${isSample()?'<button class="btn ghost" data-reset>Reset the sample</button>':''}</footer></div>`;
  wireHeader(el);
  $$('[data-book]',el).forEach(b=>b.onclick=()=>emit('family',b.dataset.book));
  $('#newBook',el).onclick=()=>emit('new-family');
  $('[data-what]',el).onclick=()=>emit('landing');
  const reset=$('[data-reset]',el); if(reset) reset.onclick=()=>{if(reset.dataset.sure) emit('reset-sample'); else {reset.dataset.sure='1';reset.textContent='Reset sample changes? Tap again';}};
}
export function drawHome(edit, add, openPerson) {
  const el=$('#home'), snap=S.snap;
  const {roots,loose}=buildTree(snap.people,snap.relations);
  const mine=ownMember(snap)?.person_id, linked=new Set(snap.members.map(m=>m.person_id));
  const recent=[...snap.stories].sort(newest);
  const previousScroll=$('.tree-scroll',el)?.scrollLeft;
  const sameBook=el.dataset.book === S.family.id;
  el.dataset.book=S.family.id;
  function card(p) {
    const chapters=recent.filter(s=>s.person_id===p.id), name=displayName(p);
    const you = mine===p.id;
    return `<div class="tree-card ${you?'own-card':''}">
      ${you?'<span class="your-tab">Your page</span>':''}${linked.has(p.id)?'<span class="link-mark" aria-label="Linked account">🔗</span>':''}
      <button class="edit-kin" data-edit="${esc(p.id)}" aria-label="Edit ${esc(name)}">✎</button>
      <button class="tree-person" data-p="${esc(p.id)}" aria-label="Open ${esc(name)}’s life path"><span class="kin-face" aria-hidden="true">${chapters[0]?svgScene(chapters[0].scene):esc([...name][0])}</span>
      <strong>${esc(name)}</strong>${p.other_name?`<span class="kin-zh">${esc(p.other_name)}</span>`:''}
      <small>${esc(p.name)}${p.born_year?' · b. '+esc(p.born_year):''}</small>
      <span class="story-count">${storyCount(chapters.length)}</span></button></div>`;
  }
  function node(n,colour,root=false) {
    return `<li${colour ? ` style="--br:${colour}"`:''}><div class="kin-couple">${card(n.person)}${n.partner ? '<span class="kin-knot"></span>'+card(n.partner):''}</div>
      ${n.marriedTo ? `<em>married to ${esc(displayName(n.marriedTo))}</em>`:''}
      ${n.children.length?`<ul>${n.children.map((child,i)=>node(child,root?branchColours[i%branchColours.length]:null)).join('')}</ul>`:''}</li>`;
  }
  el.innerHTML=header(true,selfName(snap))+`<div class="library-content tree-heading">
    <div class="kick">${isSample() && S.family.id==='b_lim' ? 'Sample family · made up for the demo' : 'Your family'}</div><h1>${esc(S.family.name)}</h1>
    <p class="library-lead">Everyone has their own page and life path. Tap a person to explore their stories or pass them the phone to tell one.</p></div>
    <p class="swipe-hint">Swipe sideways to see the whole tree</p>
    <div class="tree-scroll" tabindex="0" aria-label="Family tree, scroll sideways"><div class="tree">${roots.map(r=>'<ul>'+node(r,null,true)+'</ul>').join('')}</div></div>
    <div class="library-content tree-bottom">${loose.length?`<h2>Not on a branch yet</h2><p class="library-lead">Tap ✎ and choose whose child they are.</p><div class="loose-people">${loose.map(card).join('')}</div>`:''}
    <button class="btn ghost" id="addp">+ Add a family member</button><section class="latest-list"><h2>Latest stories</h2>
    ${recent.slice(0,6).map(s=>{const p=snap.people.find(p=>p.id===s.person_id);return p ? `<button class="latest-item" data-story="${esc(s.id)}"><span class="kin-face" aria-hidden="true">${svgScene(s.scene)}</span><span><strong>${esc(s.title)}</strong><small>${esc(displayName(p))}'s page · ${esc(ylab(s))} · told by ${esc(s.told_by || s.author_name || s.by_name || displayName(p))}</small></span><span aria-hidden="true">›</span></button>`:'';}).join('')||'<p class="library-lead">Open a family member’s page to add the first story.</p>'}</section>
    <footer class="library-actions"><button class="btn ghost" data-sample-voice>Sign in for live voice</button><button class="btn ghost" data-what>What is Rooted?</button>${isSample()?'<button class="btn ghost" data-start>Start my own family</button>':''}</footer></div>`;
  wireHeader(el);
  $$('[data-p]',el).forEach(b=>b.onclick=()=>openPerson(b.dataset.p));
  $$('[data-edit]',el).forEach(b=>b.onclick=()=>edit(b.dataset.edit));
  $('#addp',el).onclick=add;
  $$('[data-story]',el).forEach(b=>b.onclick=()=>{const s=snap.stories.find(s=>s.id===b.dataset.story);if(s)openPerson(s.person_id,s);});
  $('[data-what]',el).onclick=()=>emit('landing');
  const start=$('[data-start]',el);if(start)start.onclick=()=>emit('start-family');
  const scroller=$('.tree-scroll',el);
  requestAnimationFrame(()=>{scroller.scrollLeft=sameBook && previousScroll!=null?previousScroll:(scroller.scrollWidth-scroller.clientWidth)/2;});
}

