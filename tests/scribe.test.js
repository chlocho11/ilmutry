import test from 'node:test';
import assert from 'node:assert/strict';
import tokenHandler from '../api/scribe-token.js';
import transcribeHandler from '../api/transcribe.js';
import { openScribe } from '../public/js/scribe.js';

function response() {
  return { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(text) { this.body = JSON.parse(text); } };
}

test('Scribe handlers issue single-use tokens and transcribe recorded audio without forcing a language', async t => {
  const env = { ...process.env, ELEVENLABS_API_KEY: 'server-secret', SUPABASE_URL: '', SUPABASE_ANON_KEY: '', SPEECH_ENABLED: '1' };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.headers['xi-api-key'], 'server-secret');
    if (url.endsWith('/single-use-token/realtime_scribe')) return Response.json({ token: 'once' });
    assert.equal(url, 'https://api.elevenlabs.io/v1/speech-to-text');
    assert.equal(options.body.get('model_id'), 'scribe_v3');
    assert.equal(options.body.get('file').name, 'clip.webm');
    assert.equal(options.body.has('language_code'), false);
    return Response.json({ text: '阿嫲 pergi pasar' });
  });
  const original = process.env;
  process.env = env;
  t.after(() => { process.env = original; });
  const req = { method: 'POST', headers: { 'x-filename': 'clip.webm', 'x-language': 'zh' }, body: Buffer.from('clip') };
  let res = response();
  await tokenHandler(req, res);
  assert.deepEqual(res.body, { token: 'once' });
  assert.equal(res.headers['Cache-Control'], 'no-store');
  res = response();
  await transcribeHandler(req, res);
  assert.deepEqual(res.body, { text: '阿嫲 pergi pasar' });
  process.env.SUPABASE_URL = 'https://example.invalid';
  process.env.SUPABASE_ANON_KEY = 'configured';
  res = response();
  await tokenHandler(req, res);
  assert.equal(res.statusCode, 401);
  process.env.SPEECH_ENABLED = '0';
  res = response();
  await tokenHandler(req, res);
  assert.equal(res.statusCode, 503);
});

test('live socket streams PCM, replaces interim text with the committed multilingual turn and releases resources', async t => {
  let socket, processor, ctxClosed = false;
  const captions = [];
  class Socket {
    static OPEN = 1;
    constructor(url) {
      socket = this;
      const query = new URL(url).searchParams;
      assert.equal(query.get('model_id'), 'scribe_v3_live');
      assert.equal(query.get('multilang_mode'), 'true');
      assert.equal(query.get('token'), 'once');
      this.readyState = 1;
      this.messages = [];
      queueMicrotask(() => this.event('session_started'));
    }
    event(message_type, text) { this.onmessage({ data: JSON.stringify({ message_type, text }) }); }
    send(data) {
      const msg = JSON.parse(data);
      this.messages.push(msg);
      if (msg.commit) queueMicrotask(() => this.event('committed_transcript', '阿嫲 pergi pasar'));
    }
    close() { this.readyState = 3; }
  }
  const overrides = {
    AudioContext: class {
      audioWorklet = { addModule: async () => {} };
      async resume() {}
      createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
      async close() { ctxClosed = true; }
    },
    AudioWorkletNode: class {
      constructor() { processor = this; }
      port = { postMessage: () => this.port.onmessage({ data: 'flushed' }) };
      connect() {}
      disconnect() {}
    },
    WebSocket: Socket,
  };
  for (const [name, value] of Object.entries(overrides)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => old ? Object.defineProperty(globalThis, name, old) : delete globalThis[name]);
  }
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/scribe-token');
    assert.equal(options.headers.Authorization, 'Bearer session');
    return Response.json({ token: 'once' });
  });
  const live = await openScribe({}, { accessToken: 'session', onPartial: t => captions.push(t) });
  processor.port.onmessage({ data: new Int16Array([10, 20]) });
  assert.equal(socket.messages[0].audio_base_64, 'CgAUAA==');
  socket.event('partial_transcript', '阿嫲 pergi');
  assert.deepEqual(captions, ['阿嫲 pergi']);
  assert.equal(await live.finish(), '阿嫲 pergi pasar');
  assert.equal(socket.readyState, 3);
  assert.equal(ctxClosed, true);
});
