// Run with Playwright installed, or point PLAYWRIGHT_MODULE at its index.mjs.
// Uses only an isolated browser context, local app files and short synthetic tones.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined });
const publicDir = new URL('../public/', import.meta.url);
const origin = 'http://rooted.test';
const formats = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json' };

function wav(seconds) {
  const samples = Math.round(8000 * seconds);
  const bytes = Buffer.alloc(44 + samples * 2);
  bytes.write('RIFF'); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(8000, 24); bytes.writeUInt32LE(16000, 28);
  bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36); bytes.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) bytes.writeInt16LE(Math.round(250 * Math.sin(i * .15)), 44 + i * 2);
  return bytes;
}

try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [], spoken = [], played = [];
  let useApp = false, sampleClips = false;
  page.on('pageerror', e => errors.push(e.message));
  await page.exposeFunction('trackPlayback', url => played.push(url));
  await page.addInitScript(() => {
    document.addEventListener('playing', e => window.trackPlayback(e.target.currentSrc), true);
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      window.playingElement = this;
      this.onplaying ||= () => window.trackPlayback(this.currentSrc);
      return play.apply(this, arguments);
    };
  });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/config') return route.fulfill({ json: { ai: { tts: true } } });
    if (url.pathname === '/api/tts') {
      spoken.push(route.request().postDataJSON());
      return route.fulfill({ contentType: 'audio/wav', body: wav(1) });
    }
    if (url.pathname.startsWith('/sample-voices/') || url.pathname.startsWith('/clips/')) {
      if (useApp && !sampleClips) return route.fulfill({ status: 404 });
      return route.fulfill({ contentType: 'audio/wav', body: wav(.65) });
    }
    if (!useApp && url.pathname === '/js/app.js') return route.fulfill({ contentType: 'text/javascript', body: '' });
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    try {
      return await route.fulfill({ contentType: formats[file.split('.').at(-1)], body: await readFile(fileURLToPath(new URL(file, publicDir))) });
    } catch { return route.fulfill({ status: 404 }); }
  });
  await page.goto(origin);
  await page.evaluate(async () => {
    const { S } = await import('/js/state.js');
    const { renderFilm, initFilmControls } = await import('/js/film.js');
    const person = { id: 'p', name: 'Tan Siew Lan', call_name: 'Ah Ma', born_year: 1945 };
    const c = { person_id: 'p', title: 'At the market', scene: 'stall', original: '我做糕。', en: 'I made kuih.', ms: 'Saya buat kuih.' };
    Object.assign(S, { family: { name: 'The Lim family' }, view: 'film', cfg: { ai: { tts: true } }, tellerId: 'p',
      snap: { stories: [{ ...c, id: 'a', year: 1957, recording_paths: ['sample-voices/am3.mp3', 'clips/second.wav'] },
        { ...c, id: 'b', year: 1962, voice_file: 'sample-voices/am4.mp3' }], people: [person], members: [] },
      store: { mode: 'local', mediaUrl: async path => '/' + path, token: async () => null } });
    document.body.classList.remove('path', 'library-page');
    if (document.querySelector('#library')) document.querySelector('#library').hidden = true;
    initFilmControls(); renderFilm(0);
  });
  await page.waitForFunction(() => document.querySelector('#lang .on')?.dataset.l === 'none', { timeout: 4000 });
  await page.click('#play');
  await page.waitForFunction(() => document.querySelector('#note').textContent.includes("Playing Ah Ma's real voice"));
  await page.waitForFunction(() => document.querySelector('#time').textContent.includes('0:01'));
  assert(await page.locator('#time').isVisible(), 'timer visible at phone width');
  await page.waitForSelector('#again');
  assert.deepEqual(played.filter(url => url.startsWith(origin)), ['/sample-voices/am3.mp3', '/clips/second.wav', '/sample-voices/am4.mp3'].map(path => origin + path));
  await page.click('#again');
  await page.click('[data-l=en]');
  await page.waitForFunction(() => document.querySelector('#subs .tr')?.textContent === 'I made kuih.');
  await page.click('[data-l=ms]');
  await page.waitForFunction(() => document.querySelector('#subs .tr')?.textContent === 'Saya buat kuih.');
  await page.waitForTimeout(250);
  assert.deepEqual(spoken.map(({ text, language }) => [text, language]), [['I made kuih.', 'en'], ['Saya buat kuih.', 'ms']]);
  await page.click('#bMore');
  assert(await page.getByRole('button', {name:'Attach their real voice'}).isVisible(), 'accessible voice attachment control');
  useApp = true;
  await page.reload();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(7000);
  await page.click('#lSample');
  await page.click('[data-book="b_lim"].book-cover');
  await page.click('[data-p=sample].tree-person');
  assert.equal(await page.locator('.stop[data-id]').count(), 9);
  assert.deepEqual(await page.locator('.stop[data-gap]').evaluateAll(stops => stops.map(s => s.dataset.gap)),
    ['1968-1980', '1980-1997', '1997-2020']);
  await page.click('.stop[data-id=am4]');
  await page.click('#watchChapter');
  assert(await page.locator('#head').textContent().then(t=>t.includes('Kuih at the morning market')));
  assert.equal(await page.locator('#lang .on').getAttribute('data-l'), 'en');
  await page.click('[data-l=none]');
  await page.click('#play');
  await page.waitForFunction(() => document.querySelector('#note').textContent.includes("No recording yet · AI voice reading Ah Ma's words"));
  await page.waitForFunction(() => window.playingElement?.currentTime > 0);
  assert.deepEqual(spoken.at(-1), {text:'天还没亮就起身做 kuih，一块卖五分钱。全部卖完，才可以回家。',language:'zh'});
  await page.click('#bMore');
  await page.setInputFiles('#au', {name:'family-note.wav', mimeType:'audio/wav', buffer:wav(2.2)});
  await page.waitForSelector('#ov.on', {state:'hidden'});
  await page.reload();
  await page.click('.stop[data-id=am4]');
  await page.click('#watchChapter');
  await page.waitForFunction(() => document.querySelector('#lang .on')?.dataset.l === 'none');
  await page.click('#play');
  await page.waitForFunction(() => document.querySelector('#time').textContent.includes('0:02'));
  await page.click('#play');
  const wave = page.locator('#wave');
  const box = await wave.boundingBox();
  await wave.click({position:{x:Math.round(box.width*.55),y:Math.round(box.height/2)}});
  const progress = Number(await wave.getAttribute('aria-valuenow'));
  assert(progress>=53 && progress<=57);
  await page.waitForTimeout(300);
  assert.equal(Number(await wave.getAttribute('aria-valuenow')),progress,'paused progress stays put');
  await page.click('#play');
  await page.waitForFunction(()=>window.playingElement.currentTime>1.2);
  await page.click('#seg [data-v=path]');
  assert.equal(await page.evaluate(()=>window.playingElement.paused),true,'leaving film stops its sound');
  await page.click('.stop[data-id=am4]');
  await page.click('#watchChapter');
  await page.click('#bMore');
  await page.setInputFiles('#ph',{name:'photo.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a25kAAAAASUVORK5CYII=','base64')});
  await page.waitForSelector('#ov.on', {state:'hidden'});
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('[data-id=am4] img')?.naturalWidth>0);
  assert(await page.locator('[data-id=am4] img').getAttribute('src').then(u=>u.startsWith('blob:')));
  await page.click('.stop[data-id=am4]');
  await page.click('#rmau');
  await page.waitForSelector('#ov.on', {state:'hidden'});
  await page.click('.stop[data-id=am4]');
  await page.click('#rmph');
  await page.waitForSelector('#ov.on', {state:'hidden'});
  await page.click('.stop[data-id=am4]');
  await page.fill('#ey','c. 1995');
  await page.fill('#summary','Moved the chapter to an approximate year.');
  await page.click('#save');
  await page.waitForSelector('#ov.on', {state:'hidden'});
  assert.equal(await page.locator('.stop[data-id]').nth(5).getAttribute('data-id'), 'am4');
  await page.click('.stop[data-id=am4]');
  assert.equal(await page.inputValue('#summary'), 'Moved the chapter to an approximate year.');
  await page.click('#watchChapter');
  assert.equal(await page.locator('#lang .on').getAttribute('data-l'), 'en');
  assert.equal(await page.locator('#stage .scene.on img').count(), 0);
  await page.setViewportSize({width:844,height:390});
  assert(await page.locator('#time').isVisible());
  // Reset the isolated sample; serve an actual tone for each of the nine optional files.
  await page.evaluate(()=>localStorage.clear());
  sampleClips=true;
  await page.goto(origin);
  await page.click('#lSample');
  await page.click('[data-book="b_lim"].book-cover');
  await page.click('[data-p=sample].tree-person');
  await page.click('#seg [data-v=film]');
  await page.waitForFunction(() => document.querySelector('#lang .on')?.dataset.l === 'none');
  played.length=0;
  await page.click('#play');
  await page.waitForSelector('#again', {timeout:25000});
  assert.deepEqual(played.filter(u=>u.startsWith(origin+'/sample-voices/')),Array.from({length:9},(_,i)=>origin+'/sample-voices/am'+(i+1)+'.mp3'));
  assert.deepEqual(errors, []);
  console.log('Film: mobile original default, real timer, ordered clips, translated sound, path, media attach/remove after reload, chapter edits and all nine sample chapters through credits passed.');
} finally { await browser.close(); }
