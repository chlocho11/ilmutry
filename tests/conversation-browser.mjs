// Browser regression for the story flow with the real sample and local store.
// Realtime events are controlled here; tests/realtime.test.js exercises the transport.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE || undefined});
try {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(7000);
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  let useLive=false;
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='http://rooted.test')return route.abort();
    if(url.pathname==='/js/app.js')return route.fulfill({contentType:'text/javascript',body:''});
    if(useLive && url.pathname==='/js/realtime.js') return route.fulfill({contentType:'text/javascript',body:`
      export async function startRealtimeCall(opts){
        window.liveSession=opts;opts.onStatus('listening');opts.onTurn({role:'assistant',text:'What happened at the market?'});
        return {async stop(){},interrupt(){},setMuted(){},sendText(text){opts.onTurn({role:'user',text});},
          requestReply(text){window.requested=text;opts.onTurn({role:'assistant',text});}};
      }`});
    const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
    try {return route.fulfill({contentType:{html:'text/html',js:'text/javascript',css:'text/css',json:'application/json'}[file.split('.').at(-1)],
      body:await readFile(new URL('../public/'+file,import.meta.url))});} catch{return route.fulfill({status:404});}
  });
  async function boot(live=false){
    await page.goto('http://rooted.test');
    await page.evaluate(async live=>{
      Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class{constructor(text){this.text=text;}}});
      Object.defineProperty(window,'speechSynthesis',{value:{cancel(){},speak(u){(window.spoken ||= []).push(u.text);queueMicrotask(()=>u.onend?.());}}});
      const {S,refresh}=await import('/js/state.js'),{localStore}=await import('/js/store.js');
      S.store=localStore();S.user=S.store.user();S.family=(await S.store.myFamilies())[0];S.tellerId='sample';
      S.cfg={ai:{realtime:live}};await refresh();
      window.S=S;window.story=(await import('/js/story.js')).storyChat;
      document.querySelector('#x').onclick=(await import('/js/util.js')).close;
    },live);
  }
  await boot();await page.evaluate(async()=>{await S.store.update('stories','am7',{photo_path:'existing-photo.jpg'});S.snap=await S.store.load(S.family.id);story();});
  assert.match(await page.locator('.call-choice.primary').innerText(),/Back to the market[\s\S]*3 days ago/);
  await page.click('.call-choice.primary');await page.waitForSelector('#txt',{state:'visible'});
  await page.locator('#chat [role=log] .msg.ai').filter({hasText:'有一天下大雨'}).waitFor();
  assert.equal(await page.locator('#chat .earlier').count(),4);
  await page.fill('#txt','My neighbour covered the kuih with a red umbrella.');await page.click('#send');
  await page.click('#x');await page.evaluate(()=>story());await page.click('.call-choice.primary');
  assert.match(await page.locator('#chat').innerText(),/red umbrella/);
  await page.click('#finish');await page.click('#noChanges');await page.click('#saveChoice');
  await page.waitForSelector('#place');
  await page.setInputFiles('[data-f=voice]',{name:'new.wav',mimeType:'audio/wav',buffer:Buffer.from('fixture')});
  await page.click('#place');await page.waitForSelector('#ov.on',{state:'hidden'});
  const saved=await page.evaluate(async()=>{
    const snap=await S.store.load(S.family.id);return {chapters:snap.stories.filter(s=>s.person_id==='sample'),conv:snap.conversations.find(c=>c.id==='conv_am7')};
  });
  assert.equal(saved.chapters.length,9);
  assert.equal(saved.conv.status,'saved');assert.equal(saved.conv.chapter_id,'am7');
  assert.equal(saved.chapters.find(c=>c.id==='am7').recording_paths.length,2);
  assert.equal(saved.chapters.find(c=>c.id==='am7').photo_path,'existing-photo.jpg');
  assert.match(saved.chapters.find(c=>c.id==='am7').original,/red umbrella/);
  useLive=true;await boot(true);await page.evaluate(()=>story({elder:true}));await page.click('#newStory');
  await page.waitForFunction(()=>!!window.liveSession);
  await page.evaluate(()=>liveSession.onCaption({role:'user',text:'I sold books'}));
  await page.locator('#chat .msg.me').filter({hasText:'I sold books'}).waitFor();
  await page.evaluate(async()=>{
    S.store.upload=async()=>{throw Error('offline');};
    liveSession.onTurn({role:'assistant',text:'Were you alone?',order:3,itemId:'late-answer'});
    liveSession.onTurn({role:'user',text:'I sold books in 1964.',order:2,itemId:'test-user'});
    await liveSession.onRecording(new Blob(['a real local test blob'],{type:'audio/webm'}),{itemId:'test-user'});
  });
  const sequence=await page.locator('#chat .msg').allTextContents();
  assert.equal(sequence.filter(t=>t.includes('I sold books')).length,1);
  assert(sequence.findIndex(t=>t.includes('I sold books'))<sequence.findIndex(t=>t.includes('Were you alone')));
  await page.click('#finish');
  assert.match(await page.evaluate(()=>window.requested),/Shall I save this for the family/);
  await page.click('#laterChoice');await page.waitForSelector('#ov.on',{state:'hidden'});
  await boot(true);
  await page.evaluate(()=>story({elder:true}));assert.equal(await page.locator('.call-choice').count(),2);
  await page.click('.call-choice.primary');
  await page.evaluate(()=>liveSession.onTurn({role:'user',text:'My sister came too.'}));
  await page.click('#finish');
  await page.evaluate(()=>{window.realSave=S.store.saveConversationChapters;S.store.saveConversationChapters=async()=>{throw Error('test write failure');};});
  await page.click('#saveChoice');await page.waitForSelector('#retryChapter');
  assert(!await page.evaluate(()=>window.spoken?.some(s=>s.includes('is saved'))));
  await page.evaluate(()=>{S.store.saveConversationChapters=window.realSave;});
  await page.click('#retryChapter');await page.waitForSelector('#ov.on',{state:'hidden'});
  assert.equal(await page.evaluate(async()=>(await S.store.load(S.family.id)).stories.filter(s=>s.status==='draft').length),1);
  assert.equal(await page.evaluate(async()=>(await S.store.load(S.family.id)).stories.find(s=>s.status==='draft').recording_paths.length),1);
  const retry=await page.evaluate(async()=>{
    const {commit}=await import('/js/story.js'),{makeSession}=await import('/js/conversation.js');
    const p=S.snap.people.find(p=>p.id===S.tellerId);
    const session=makeSession({familyId:S.family.id,person:p});
    const ctx={session,journal:{flush:async()=>{},forget(){}}};
    const item={title:'The book stall',year:1964,_k:0,original:'I sold books.'};
    const relative={key:'aunt',name:'Test Book Aunt',mention:'my aunt',action:'new',chapters:new Set([0])};
    const dropped={key:'x',name:'Test Excluded Person',action:'new',chapters:new Set([1])};
    const req={ctx,items:[item],ppl:[relative,dropped],traits:[{en:'Patient',chapterRef:item}]};
    const save=S.store.saveConversationChapters,link=S.store.link;
    S.store.saveConversationChapters=async()=>{throw Error('core failed');};
    try{await commit(req);}catch{}
    const before=(await S.store.load(S.family.id)).people.filter(p=>p.name==='Test Book Aunt').length;
    let writes=0;S.store.saveConversationChapters=async body=>{writes++;return save(body);};
    S.store.link=async()=>{throw Error('link failed');};
    try{await commit(req);}catch{}
    S.store.link=link;await commit(req);
    const snap=await S.store.load(S.family.id);S.store.saveConversationChapters=save;
    return {before,writes,people:snap.people.filter(p=>p.name==='Test Book Aunt').length,
      dropped:snap.people.filter(p=>p.name==='Test Excluded Person').length,traits:snap.traits.filter(t=>t.story_id===item._id).length,
      stories:snap.stories.filter(s=>s.id===item._id).length,links:snap.links.filter(l=>l.story_id===item._id).length};
  });
  assert.deepEqual(retry,{before:0,writes:1,people:1,dropped:0,traits:1,stories:1,links:1});
  assert.deepEqual(errors,[]);console.log('PASS: sample resume, interruption, same-chapter save, appended clip, live Elder consent, failed save and retry');
} finally {await browser.close();}
