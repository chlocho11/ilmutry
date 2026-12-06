// Browser navigation and editable family trees. Uses the same Playwright options as film-browser.mjs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE || undefined});
const publicDir=new URL('../public/',import.meta.url);
try{
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:860}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='http://rooted.test')return route.abort();
   if(url.pathname==='/api/config')return route.fulfill({json:{ai:{}}});
   const path=url.pathname==='/'?'index.html':url.pathname.slice(1);
   const types={js:'text/javascript',html:'text/html',json:'application/json',css:'text/css',svg:'image/svg+xml'};
   try{return await route.fulfill({contentType:types[path.split('.').at(-1)] || 'application/octet-stream',body:await readFile(new URL(path,publicDir))});}
   catch{return route.fulfill({status:404,body:''});}
  });
  await page.goto('http://rooted.test/');
  await page.getByRole('button',{name:'See a sample family',exact:true}).click();
  await page.getByRole('heading',{name:"Jia Hui's family books"}).waitFor();
  assert.equal(await page.locator('.book-cover').count(),1);
  assert.match(await page.locator('.book-cover').innerText(),/15 people · 23 stories/);
  await page.locator('.book-cover').click();
  await page.locator('.tree-person').first().waitFor();
  assert.equal(await page.locator('.tree-person').count(),15);
  assert.equal(await page.locator('.tree>ul>li>ul>li').count(),4);
  assert.equal(await page.locator('.own-card .tree-person strong').innerText(),'Jia Hui');
  if(width===390){
    assert.ok(await page.locator('.tree-scroll').evaluate(s=>Math.abs(s.scrollLeft-(s.scrollWidth-s.clientWidth)/2)<2));
    assert.ok(await page.locator('#library').evaluate(s=>s.scrollWidth<=s.clientWidth));
  }
  await page.locator('[data-p=sample]').click();
  await page.locator('#phead h1').waitFor();
  await page.locator('#bFam').click();
  await page.locator('#addp').click();
  await page.locator('#c').fill('June');
  await page.locator('#childOf').selectOption('sample');
  await page.locator('#save').click();
  await page.getByRole('button',{name:'Edit June',exact:true}).click();
  assert.equal(await page.locator('#childOf').inputValue(),'sample');
  await page.locator('#childOf').selectOption('');
  await page.locator('#save').click();
  await page.locator('.loose-people').getByRole('button',{name:'Edit June',exact:true}).waitFor();
  await page.locator('[data-books]').click();await page.locator('#newBook').click();
  await page.locator('[data-lang="English"]').click();
  if(!await page.locator('#familyText').isVisible())await page.locator('#familyMode').click();
  await page.locator('#familyText').fill('My name is June, call me Jun.');await page.locator('#familySend').click();
  await page.locator('#familyMessages .msg.ai').filter({hasText:'family name'}).waitFor();
  await page.locator('#familyText').fill('June');await page.locator('#familySend').click();
  await page.locator('#familyMessages .msg.ai').filter({hasText:'grandparents'}).waitFor();
  await page.locator('#familyWrap').click();
  await page.locator('#ff').fill('The June family');
  assert.equal(await page.getByLabel('Your name',{exact:true}).inputValue(),'June');
  await page.getByLabel('What the family calls you',{exact:true}).fill('June');
  await page.locator('#anotherKin').click();
  await page.getByLabel('What you call them',{exact:true}).fill('Papa');
  await page.getByLabel('Relation',{exact:true}).selectOption('Father');
  await page.locator('#createFamily').click();
  await page.getByRole('button',{name:/The June family/}).waitFor();
  await page.getByRole('button',{name:/The June family/}).click();
  assert.equal(await page.locator('.tree > ul > li > .kin-couple .tree-person strong').innerText(),'Papa');
  assert.equal(await page.locator('.own-card .tree-person strong').innerText(),'June');
  await page.reload();await page.locator('.own-card .tree-person strong').waitFor();
  assert.equal(await page.locator('.tree-person').count(),2);
  await page.locator('[data-about]').click();
  await page.click('#lType');
  // Books created while browsing the sample stay in its separate library.
  await page.locator('#familyText').waitFor();
  await page.click('#familyWrap');
  await page.locator('#ff').fill('Our personal book');
  await page.getByLabel('Your name',{exact:true}).fill('Siti');
  await page.getByLabel('What the family calls you',{exact:true}).fill('Siti');
  await page.click('#createFamily');
  await page.getByRole('button',{name:/Our personal book/}).waitFor();
  await page.locator('#books [data-about]').click();await page.click('#lType');
  await page.locator('#txt').waitFor();
  assert.match(await page.locator('.room-bar').innerText(),/Siti/);
  assert.deepEqual(errors,[]);
  console.log('Library, tree editing, setup and reload passed at '+width+'px');
  await page.close();
 }
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const liveCalls=[];
 await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='http://rooted.test')return route.abort();
   if(url.pathname==='/api/config')return route.fulfill({json:{supabaseUrl:'https://auth.example',supabaseAnonKey:'test',ai:{chat:true,asr:true,tts:true,realtime:true}}});
   if(url.pathname==='/vendor/supabase.js')return route.fulfill({contentType:'text/javascript',body:`
      window.supabase={createClient(){let session=null,listener;
        return {auth:{getSession:async()=>({data:{session}}),onAuthStateChange(fn){listener=fn;},
        async signInWithPassword(){session={user:{id:'signed-in'},access_token:'test-token'};listener?.('SIGNED_IN',session);return {data:{user:session.user}};}}};}};`});
   if(url.pathname==='/api/tts'){liveCalls.push(route.request().headers().authorization);return route.fulfill({body:'test'});}
   const path=url.pathname==='/'?'index.html':url.pathname.slice(1);
   try{return route.fulfill({contentType:({js:'text/javascript',css:'text/css',html:'text/html',json:'application/json'})[path.split('.').at(-1)] || 'application/octet-stream',body:await readFile(new URL(path,publicDir))});}
   catch{return route.fulfill({status:404,body:''});}
 });
 await page.goto('http://rooted.test/');
 await page.locator('#lSample').click();await page.locator('.book-cover').waitFor();
 assert.equal(await page.locator('#ae').isVisible(),false);
 assert.equal(await page.evaluate(async()=>(await import('/js/state.js')).S.cfg.ai.realtime),false);
 await page.getByRole('button',{name:'Sign in for live voice',exact:true}).click();
 await page.locator('#ae').fill('sample@example.test');await page.locator('#ap').fill('test');
 await page.locator('#go').click();
 await page.waitForFunction(async()=>(await import('/js/state.js')).S.cfg.ai.realtime === true);
 assert.equal(await page.evaluate(async()=>(await import('/js/state.js')).S.user.id),'local-user');
 assert.equal(await page.locator('.book-cover').count(),1);
 await page.evaluate(async()=>{await(await import('/js/ai.js')).ttsUrl('Hello','en');});
 assert.deepEqual(liveCalls,['Bearer test-token']);
 console.log('Hosted sample remains local and uses signed-in credentials for voice.');
 await page.close();
}finally{await browser.close();}

