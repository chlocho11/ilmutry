// Run with Playwright installed, or point PLAYWRIGHT_MODULE at its index.mjs.
// Uses only an isolated browser context, local app files and short synthetic tones.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined });
const publicDir = new URL('../public/', import.meta.url);
const origin = 'http://rooted.test';
const formats = { html: 'text/html', js: 'text/javascript', css: 'text/css' };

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
  page.on('pageerror', e => errors.push(e.message));
  await page.exposeFunction('trackPlayback', url => played.push(url));
  await page.addInitScript(() => {
    document.addEventListener('playing', e => window.trackPlayback(e.target.currentSrc), true);
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      this.onplaying ||= () => window.trackPlayback(this.currentSrc);
      return play.apply(this, arguments);
    };
  });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/tts') {
      spoken.push(route.request().postDataJSON());
      return route.fulfill({ contentType: 'audio/wav', body: wav(1) });
    }
    if (url.pathname.startsWith('/sample-voices/') || url.pathname.startsWith('/clips/')) {
      return route.fulfill({ contentType: 'audio/wav', body: wav(.65) });
    }
    if (url.pathname === '/js/app.js') return route.fulfill({ contentType: 'text/javascript', body: '' });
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
  assert.deepEqual(errors, []);
  console.log('Film: mobile original default, actual timer, ordered clips through credits, language restart and translated sound passed.');
} finally { await browser.close(); }
