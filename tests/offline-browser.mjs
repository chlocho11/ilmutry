// Starts the actual Node server from an isolated copy with no provider settings.
// Requires Playwright and OpenSSL (OPENSSL_PATH can point at an existing binary).
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const repo = fileURLToPath(new URL('../', import.meta.url));
const temp = await mkdtemp(path.join(os.tmpdir(), 'rooted-offline-'));
let app, proxy, browser;

try {
  // Keep the sample audio fixture and the one-day TLS key outside the user's app.
  for (const name of ['server.js', 'package.json', 'lib', 'api', 'public']) {
    await cp(path.join(repo, name), path.join(temp, name), { recursive: true });
  }
  const clips = path.join(temp, 'public', 'sample-voices');
  await mkdir(clips, {recursive:true});
  const bytes = Buffer.from(Array.from({ length: 256 }, (_,i) => i));
  await writeFile(path.join(clips, 'http-test.mp3'), bytes);
  const key = path.join(temp,'fixture.key'), cert = path.join(temp,'fixture.crt');
  execFileSync(process.env.OPENSSL_PATH || 'openssl', ['req','-new','-x509','-newkey','rsa:2048','-nodes',
    '-batch','-subj','/CN=localhost','-days','1','-keyout',key,'-out',cert], {stdio:'ignore'});

  const available = net.createServer();
  available.listen(0,'127.0.0.1');
  await once(available,'listening');
  const port=available.address().port;
  await new Promise(resolve=>available.close(resolve));
  const origin='http://127.0.0.1:'+port;
  app=spawn(process.execPath,['server.js'],{cwd:temp,env:{...process.env,PORT:String(port),
    OPENAI_API_KEY:'',AI_API_KEY:'',ELEVENLABS_API_KEY:'',SPEECH_ENABLED:'0',SUPABASE_URL:'',SUPABASE_ANON_KEY:''},stdio:['ignore','pipe','pipe']});
  await Promise.race([once(app.stdout,'data'),once(app,'exit').then(([code])=>{throw Error('Node server exited: '+code);})]);
  const cfg=await (await fetch(origin+'/api/config')).json();
  assert(Object.values(cfg.ai).every(v=>v===false) && !cfg.supabaseUrl);
  const audio=origin+'/sample-voices/http-test.mp3';
  const head=await fetch(audio,{method:'HEAD'});
  assert.equal(head.status,200); assert.equal(head.headers.get('Content-Type'),'audio/mpeg');
  assert.equal(head.headers.get('Accept-Ranges'),'bytes'); assert.equal(head.headers.get('Content-Length'),'256');
  assert.equal((await head.arrayBuffer()).byteLength,0);
  for(const [range,start,end] of [['bytes=10-18',10,18],['bytes=253-',253,255],['bytes=-4',252,255]]) {
    const response=await fetch(audio,{headers:{Range:range}});
    assert.equal(response.status,206); assert.equal(response.headers.get('Content-Range'),'bytes '+start+'-'+end+'/256');
    assert.equal(response.headers.get('Content-Length'),String(end-start+1));
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes.subarray(start,end+1));
  }
  const invalid=await fetch(audio,{headers:{Range:'bytes=256-300'}});
  assert.equal(invalid.status,416);assert.equal(invalid.headers.get('Content-Range'),'bytes */256');
  for(const method of ['HEAD','GET']) assert.equal((await fetch(origin+'/sample-voices/absent-test.mp3',{method})).status,404);
  console.log('PASS: Node served MP3 HEAD, bounded/open/suffix ranges, rejected out-of-bounds ranges and returned 404 for absent sample audio.');

  proxy=https.createServer({key:await readFile(key),cert:await readFile(cert)},(req,res)=>{
    const upstream=http.request(origin+req.url,{method:req.method,headers:req.headers},reply=>{
      res.writeHead(reply.statusCode,reply.headers); reply.pipe(res);
    });
    upstream.on('error',()=>{res.statusCode=503;res.end();});
    req.pipe(upstream);
  });
  proxy.listen(0,'127.0.0.1'); await once(proxy,'listening');
  const secure='https://127.0.0.1:'+proxy.address().port;
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--ignore-certificate-errors']});
  const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:390,height:844}});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('https://fonts.**',route=>route.abort());
  await page.goto(secure,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:25000});
  const cacheAudit=await page.evaluate(async()=>{
    const cacheName=(await caches.keys()).find(key=>key.startsWith('rooted-'));
    const cache=await caches.open(cacheName);
    const all=new Set((await cache.keys()).map(r=>new URL(r.url).pathname));
    const manifest=await(await cache.match('/manifest.webmanifest')).json();
    const needed=new Set(['/', '/sample-family.json', ...manifest.icons.map(icon=>icon.src)]);
    for(const el of document.querySelectorAll('link[href],script[src]')){
      const url=new URL(el.href||el.src);if(url.origin===location.origin)needed.add(url.pathname);
    }
    // Walk module imports in the actual freshly installed shell.
    for(const file of needed){
      if(!file.endsWith('.js'))continue;
      const response=await cache.match(file);if(!response)continue;
      for(const match of (await response.text()).matchAll(/(?:from\s+|import\s*\()\s*['"](\.[^'"]+\.js)['"]/g))
        needed.add(new URL(match[1],new URL(file,location.origin)).pathname);
    }
    const missing=[...needed].filter(file=>!all.has(file));
    return {total:all.size,missing};
  });
  // Kill the backing app as well as disabling the browser network so cached
  // navigation succeeds only if the service worker supplies the resources.
  app.kill(); await once(app,'exit'); app=null;
  await context.setOffline(true);
  const fromCache=await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(fromCache.fromServiceWorker(),true);
  await page.click('#lSample');
  await page.waitForSelector('#books .book-cover[data-book=b_lim]');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.click('#books .book-cover[data-book=b_lim]');
  await page.waitForFunction(()=>document.querySelectorAll('#home .tree-person').length===15);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.click('#home [data-p=sample]');
  await page.waitForFunction(()=>document.querySelectorAll('.stop[data-id]').length===9);
  assert.deepEqual(errors,[]);
  console.log('PASS: after disconnecting before first opening the sample, the shelf and 15-person tree survived separate reloads and Ah Ma’s nine chapters opened. Fresh cache entries:',cacheAudit.total);
  assert.deepEqual(cacheAudit.missing,[],'Fresh install must include all reachable shell resources and app icons.');
} finally {
  if(browser) await browser.close();
  if(proxy){proxy.closeAllConnections(); await new Promise(resolve=>proxy.close(resolve));}
  if(app && app.exitCode===null){app.kill(); await once(app,'exit').catch(()=>{});}
  if(path.dirname(temp)===path.resolve(os.tmpdir()) && path.basename(temp).startsWith('rooted-offline-')) await rm(temp,{force:true,recursive:true});
}

