import { $, $$, close, open, isOpen, toast, esc } from './util.js';
import { S, on, emit, refresh, teller, storiesOf, displayName, setTeller } from './state.js';
import { localStore, cloudStore } from './store.js';
import { renderPath, initPathInput, pathKey, resetWalker } from './path.js';
import { renderFilm, initFilmControls, stop, playFilm, chapterPanel } from './film.js';
import { storyChat } from './story.js';
import { filmsPanel, whoPanel, editTreePerson } from './people.js';
import { welcome, familyGate, settingsPanel } from './auth.js';
import { enterElder, exitElder, isElder } from './elder.js';
import { wireLanding, drawShelf, drawHome, isSample } from './library.js';
import { startFamilySetup } from './family-setup.js';

let page='landing', pageRequest=0, newIds=[], cloud=null, serverConfig={};
const pathHandlers={
  onStop: c=>{S.cur=storiesOf(teller().id).findIndex(s=>s.id===c.id);chapterPanel(c,storyChat);},
  onGap: ([a,b])=>storyChat({gap:[a,b],question:`What do you remember from ${a} to ${b}?`}),
  onTodo:()=>storyChat({today:true}), onEmpty:()=>storyChat()
};
function showPage(name) {
  page=name;
  document.body.classList.toggle('library-page',name!=='person');
  $('#library').hidden=name==='person';
  for(const id of ['landing','books','home'])$('#'+id).hidden=name!==id;
  $('#library').scrollTop=0;
}
function address(path) {
  const hash='#'+path;
  if(location.hash!==hash)history.pushState(null,'',location.pathname+location.search+hash);
}
function showPerson(id, chapter) {
  if(!S.snap?.people.some(p=>p.id===id))return;
  stop();close();showPage('person');resetWalker();S.view='path';setTeller(id);
  address('person/'+encodeURIComponent(S.family.id)+'/'+encodeURIComponent(id));
  if(chapter)pathHandlers.onStop(chapter);
}
function setView(v) {
  if(v!=='film' && v!=='path')return;
  if(page!=='person'){if(!teller())return;showPerson(teller().id);}
  if(v==='film' && !storiesOf(S.tellerId).length){setView('path');return storyChat();}
  S.view=v;document.body.classList.toggle('path',v==='path');
  $$('#seg button').forEach(b=>{b.classList.toggle('on',b.dataset.v===v);b.setAttribute('aria-selected',String(b.dataset.v===v));});
  if(v==='path'){stop();renderPath(pathHandlers,newIds);newIds=[];}else renderFilm(S.cur);
}
function draw() {
  if(page==='home' && S.snap)drawHome(editTreePerson,()=>editTreePerson(),showPerson);
  if(page==='person' && teller()){
    $('#whoName').textContent=displayName(teller());
    setView(S.view === 'film' && storiesOf(teller().id).length ? 'film':'path');
  }
}
function syncServices() {
  const guestSample=isSample() && cloud && !cloud.user();
  const canOffer=!!(guestSample && Object.values(serverConfig.ai || {}).some(Boolean));
  S.cfg=guestSample ? {...serverConfig,ai:Object.fromEntries(Object.keys(serverConfig.ai || {}).map(k=>[k,false])),sampleVoiceSignIn:canOffer} : serverConfig;
  document.body.classList.toggle('sample-voice-signin',canOffer);
  statusBanner();
}
function statusBanner() {
  const notes=[];
  if(S.store?.mode==='local')notes.push('Saved on this device');
  if(!S.cfg.ai?.chat && !S.cfg.ai?.realtime)notes.push('Simple mode');
  const banner=$('#banner');
  banner.textContent=notes.join(' · ');
  if(S.cfg.sampleVoiceSignIn){
    const signIn=document.createElement('button');signIn.className='voice-signin';signIn.textContent='Sign in for live voice';signIn.onclick=()=>emit('sample-voice-sign-in');
    banner.append(' · ',signIn);
  }
  banner.hidden=!notes.length;
}
async function personalStore() {
  if(cloud){S.store=cloud;S.user=await cloud.ready();}
  else {S.store=localStore({sample:false});S.user=S.store.user();}
  localStorage.setItem('rooted_library','personal');localStorage.removeItem('rooted_demo');syncServices();
}
async function sampleStore() {
  S.store=localStore();S.user=S.store.user();S.family=S.snap=null;S.tellerId=null;
  if(cloud)S.store.token=()=>cloud.token();
  localStorage.setItem('rooted_library','sample');syncServices();
}
async function showBooks() {
  const token=++pageRequest, store=S.store;
  stop();close();
  const families=await store.myFamilies();
  const snapshots=await Promise.all(families.map(f=>store.load(f.id)));
  if(token!==pageRequest || store!==S.store)return;
  S.families=families;showPage('books');drawShelf(snapshots);address('books');
}
async function openFamily(id,personId) {
  const token=++pageRequest, store=S.store;
  const families=await store.myFamilies(), family=families.find(f=>f.id===id);
  if(token!==pageRequest || store!==S.store)return;
  if(!family)return showBooks();
  stop();close();S.families=families;S.family=family;showPage('home');
  if(S.snap?.family?.id!==id)$('#home').textContent='Opening your family book...';
  await refresh();
  if(token!==pageRequest || store!==S.store)return;
  if(personId && S.snap.people.some(p=>p.id===personId))showPerson(personId);
  else address('family/'+encodeURIComponent(id));
}
function landing() {++pageRequest;stop();close();showPage('landing');address('landing');}
function chooseChatItem(title,items,onChoose) {
  const pane=open(`<section class="voice-room"><header class="room-bar"><h2>${esc(title)}</h2></header>
    <div class="room-thread picker-choices">${items.map((item,i)=>`<button class="call-choice" data-choice="${i}"><strong>${esc(item.label)}</strong><span aria-hidden="true">›</span></button>`).join('')}</div></section>`);
  $$('[data-choice]',pane).forEach(b=>b.onclick=()=>Promise.resolve(onChoose(items[Number(b.dataset.choice)].id)).catch(fail));
}
async function startOwn(options={}) {
  landing();await personalStore();S.family=S.snap=null;S.tellerId=null;
  const enter=async()=>{
    S.user=S.store.user();
    if(options.books)return showBooks();
    const books=await S.store.myFamilies();
    if(!books.length)return startFamilySetup({typed:options.typed===true});
    if(!options.chat)return showBooks();
    const enterBook=async id=>{
      await openFamily(id);
      if(page!=='home' || S.family?.id!==id)return;
      const speakAs=personId=>{showPerson(personId);storyChat({typed:options.typed===true});};
      const ownId=S.snap.members.find(m=>m.user_id===S.user.id)?.person_id;
      if(S.snap.people.some(p=>p.id===ownId))return speakAs(ownId);
      if(!S.snap.people.length)return toast('Add a family member to start a chat.');
      chooseChatItem('Who is speaking?',S.snap.people.map(p=>({id:p.id,label:displayName(p)})),speakAs);
    };
    if(books.length===1)return enterBook(books[0].id);
    chooseChatItem('Choose a family book',books.map(b=>({id:b.id,label:b.name})),enterBook);
  };
  if(!S.user)return welcome(true,{onSuccess:()=>enter().catch(fail)});
  return enter();
}
async function readAddress() {
  if(isElder())exitElder();close();
  const [type, fid, pid]=location.hash.slice(1).split('/').map(decodeURIComponent);
  if(type==='landing')return landing();
  const chosen=localStorage.getItem('rooted_library');
  if(!chosen && !S.user)return landing();
  if(!S.user)return landing();
  if(type==='family' || type==='person')return openFamily(fid,type==='person'?pid:null);
  if(chosen || cloud && S.user)return showBooks();
  return landing();
}
async function boot() {
  wireLanding();initPathInput();initFilmControls(opts=>{stop();storyChat(opts);});
  try{S.cfg=await(await fetch('/api/config')).json();}catch{S.cfg={};}
  serverConfig=S.cfg;
  if(S.cfg.supabaseUrl && S.cfg.supabaseAnonKey && window.supabase){
    cloud=cloudStore(S.cfg);
    await cloud.ready();cloud.onAuth(u=>{if(S.store===cloud){S.user=u;if(!u)landing();} else if(isSample())syncServices();});
  }
  const chosen=localStorage.getItem('rooted_library');
  const join=new URLSearchParams(location.search).get('join');
  if(chosen==='sample' && !join)await sampleStore();
  else if(cloud){S.store=cloud;S.user=cloud.user();}
  else{S.store=localStore({sample:false});S.user=S.store.user();}
  statusBanner();
  if(join && cloud){await personalStore();return S.user?familyGate():welcome(true);}
  const returning=S.user?await S.store.myFamilies():[];
  if(!chosen && !location.hash && !returning.length)return landing();
  if(!chosen && (returning.length || S.user && cloud))localStorage.setItem('rooted_library','personal');
  return readAddress();
}

on('change',draw);on('go',setView);on('play',()=>playFilm());on('add-story',()=>{stop();storyChat();});
on('saved',ids=>{newIds=ids;setView('path');toast(ids.length===1?'Saved to the life path':ids.length+' chapters saved to the life path');});
on('family',id=>openFamily(id).catch(fail));on('books',()=>showBooks().catch(fail));on('landing',landing);
on('new-family',()=>{stop();startFamilySetup();});
on('start-family',options=>startOwn(options).catch(fail));
on('personal-library',()=>startOwn({books:true}).catch(fail));
on('sample-library',async()=>{try{await sampleStore();await showBooks();}catch(e){fail(e);}});
on('reset-sample',async()=>{try{await S.store.reset();await sampleStore();await showBooks();}catch(e){fail(e);}});
on('signed-in',async()=>{S.user=S.store.user();if(new URLSearchParams(location.search).get('join'))return familyGate();if((await S.store.myFamilies()).length)await showBooks();else startFamilySetup();});
on('joined-family',id=>openFamily(id).then(()=>settingsPanel()).catch(fail));
on('created-family',()=>showBooks().catch(fail));
on('reload',async()=>{if(page==='books')return showBooks();await refresh();});
on('sample-voice-sign-in',()=>{
  if(!cloud || !isSample())return;
  stop();welcome(true,{provider:cloud,sampleVoice:true,onSuccess:()=>{syncServices();toast('Signed in. Live voice is available in the sample book.');}});
});
on('account',()=>{
  if(page==='home')return settingsPanel();
  const pane=open(`<div class="kick">Rooted · 家史</div><h2>Your account</h2><p class="lead">${isSample()?'You are exploring the sample family.':S.store.mode==='local'?'Your books are saved on this device.':esc(S.user?.email || '')}</p>
  <div class="row">${isSample()?'<button id="own" class="btn amb">Start my own family</button>':'<button id="make" class="btn amb">New family book</button>'}${S.store.mode==='cloud'?'<button id="joinBook" class="btn ghost">Join a family</button><button id="signOut" class="btn ghost">Sign out</button>':''}</div>`);
  const own=$('#own',pane);if(own)own.onclick=()=>{close();emit('start-family');};
  const make=$('#make',pane);if(make)make.onclick=()=>startFamilySetup();
  const join=$('#joinBook',pane);if(join)join.onclick=familyGate;
  const out=$('#signOut',pane);if(out)out.onclick=async()=>{await S.store.signOut();localStorage.removeItem('rooted_library');landing();};
});
on('family-elder',()=>{
  const candidates=[...S.snap.people].sort((a,b)=>(a.born_year||Infinity)-(b.born_year||Infinity));
  if(!candidates.length)return toast('Add a family member first');
  const pane=open(`<div class="kick">Elder mode</div><h2>Who is speaking?</h2><div class="list">${candidates.map(p=>`<button class="latest-item" data-elder-id="${esc(p.id)}">${esc(displayName(p))}</button>`).join('')}</div>`);
  $$('[data-elder-id]',pane).forEach(b=>b.onclick=()=>{showPerson(b.dataset.elderId);enterElder();});
});
$$('#seg button').forEach(b=>b.onclick=()=>setView(b.dataset.v));
$('#bAdd').onclick=()=>{stop();storyChat();};
$('#bWho').onclick=()=>{stop();whoPanel();};
$('#bFam').onclick=()=>openFamily(S.family.id).catch(fail);
$('#bFilms').onclick=()=>{stop();filmsPanel();};
$('#bMenu').onclick=()=>{stop();settingsPanel();};
$('#bElder').onclick=()=>{stop();isElder()?exitElder():enterElder();};
$('#x').onclick=close;
addEventListener('popstate',()=>readAddress().catch(fail));
addEventListener('keydown',e=>{
  if(e.defaultPrevented)return;
  if(e.key==='Escape' && isOpen())return $('#x').click();
  if(page!=='person'||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||isOpen()||!$('#elder').hidden)return;
  if(S.view==='film'){
    if(e.key==='ArrowRight')$('#next').click();if(e.key==='ArrowLeft')$('#prev').click();
    if(e.key===' '){e.preventDefault();playFilm();}if(e.key==='Escape')setView('path');
  } else pathKey(e);
});
let resizeTimer;addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(page==='person'&&S.view==='path'&&S.snap)renderPath(pathHandlers);},200);});
function fail(e){console.error(e);toast(e.message || 'Could not open this book. Please try again.',5000);}
if('serviceWorker' in navigator && location.protocol==='https:')navigator.serviceWorker.register('/sw.js').catch(()=>{});
boot().catch(fail);

