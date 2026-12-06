// Runs the real API handlers against a fake OpenAI-compatible provider.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';

let mock, app, seen = [];
const MOCK = 5611, APP = 5612;
before(async () => {
  mock = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks); seen.push({ url: req.url, auth: req.headers.authorization, raw });
    if (req.url === '/v1/chat/completions') {
      const body = JSON.parse(raw);
      const sys = body.messages[0].content;
      const content = sys.includes('Turn an interview')
        ? '```json\n{"chapters":[{"year":"1962","title":"Fifteen at the tin mine","scene":"factory","original":"I was 15","en":"I was 15","ms":"Saya 15","summary":"He worked at the mine.","people":[{"mention":"my mother","match_id":null,"name":"his mother","relation":"parent"},"Ah Hock"],"ask":["What did you eat?"]}],"traits":[{"zh":"勤劳","en":"Hardworking","why":"Worked at 15","chapter":0}]}\n```'
        : sys.includes('character traits the stories')
          ? '{"line":"A quiet, hardworking man.","traits":[{"zh":"勤劳","en":"Hardworking","why":"x","story_id":"s1"}]}'
          : '{"reply":"Tin mine at 15, wah. Which town was the mine in?","ready":false,"understood":"He worked at a tin mine at 15.","missing":["where"]}';
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ choices: [{ message: { content } }] }));
    }
    if (req.url === '/v1/audio/transcriptions') { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ text: ' 我十五岁在锡矿做工 ' })); }
    if (req.url === '/v1/audio/speech') { res.setHeader('Content-Type', 'audio/mpeg'); return res.end(Buffer.from('ID3fake')); }
    res.statusCode = 404; res.end();
  }).listen(MOCK);
  app = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: APP, AI_BASE_URL: `http://localhost:${MOCK}/v1`, AI_API_KEY: 'test-key', ELEVENLABS_API_KEY: '', SPEECH_ENABLED: '1', SUPABASE_URL: '', SUPABASE_ANON_KEY: '' }, stdio: 'pipe' });
  await new Promise(r => app.stdout.on('data', d => String(d).includes('running') && r()));
});
after(() => { app.kill(); mock.close(); });
const post = (p, body, headers = {}) => fetch(`http://localhost:${APP}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body) });

test('config hides the secret key', async () => {
  const j = await (await fetch(`http://localhost:${APP}/api/config`)).json();
  assert.equal(j.ai.chat, true); assert.ok(!JSON.stringify(j).includes('test-key'));
});
test('follow-up returns one question', async () => {
  const j = await (await post('/api/ai', { task: 'followup', teller: { call: 'Ah Kong', born: 1947 }, messages: [{ role: 'user', content: '1962 I work at tin mine' }] })).json();
  assert.match(j.reply, /Which town/); assert.equal(j.ready, false); assert.deepEqual(j.missing, ['where']);
  assert.equal(seen.at(-1).auth, 'Bearer test-key');
});
test('arrange cleans fenced JSON, years and people', async () => {
  const j = await (await post('/api/ai', { task: 'arrange', teller: { born: 1947 }, transcript: 'x', people: [] })).json();
  assert.equal(j.chapters[0].year, 1962); assert.equal(j.chapters[0].scene, 'factory');
  assert.equal(j.chapters[0].people.length, 2); assert.equal(j.chapters[0].people[0].relation, 'parent'); assert.equal(j.chapters[0].people[1].name, 'Ah Hock');
  assert.equal(j.traits[0].en, 'Hardworking');
});
test('portrait', async () => {
  const j = await (await post('/api/ai', { task: 'portrait', stories: [{ id: 's1', title: 't' }] })).json();
  assert.equal(j.traits[0].story_id, 's1');
});
test('unknown task is rejected', async () => {
  assert.equal((await post('/api/ai', { task: 'hack' })).status, 400);
});
test('transcribe forwards audio as multipart with the ILMU model', async () => {
  const r = await post('/api/transcribe', Buffer.from('fakeaudio'), { 'Content-Type': 'application/octet-stream', 'x-filename': 'a.webm', 'x-language': 'zh' });
  assert.equal((await r.json()).text, '我十五岁在锡矿做工');
  const raw = seen.at(-1).raw.toString();
  assert.match(raw, /ilmu-asr-v4\.2/); assert.match(raw, /filename="a\.webm"/); assert.match(raw, /fakeaudio/);
});
test('tts returns audio', async () => {
  const r = await post('/api/tts', { text: 'Ah Ma, makan sudah?', language: 'ms' });
  assert.equal(r.headers.get('content-type'), 'audio/mpeg');
});
