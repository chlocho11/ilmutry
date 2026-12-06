// Exercise the production WebRTC transport against an answering peer in a second
// browser page. Signalling is local, and Chromium supplies its synthetic mic.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_EXECUTABLE || undefined,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
    '--autoplay-policy=no-user-gesture-required', '--allow-loopback-in-peer-connection']
});
const origin = 'http://127.0.0.1:48713';
const token = randomUUID();
const requests = [], errors = [];
try {
  const context = await browser.newContext({ permissions: ['microphone'] });
  const app = await context.newPage(), remote = await context.newPage();
  const shell = '<html><body><p>Local voice transport test</p></body></html>';
  await remote.route('**/*', route => route.fulfill({ contentType: 'text/html', body: shell }));
  await remote.goto(origin);
  await remote.evaluate(() => {
    window.remoteEvents = [];
    window.answer = async offer => {
      const pc = window.answeringPeer = new RTCPeerConnection();
      pc.ondatachannel = e => {
        window.eventsChannel = e.channel;
        e.channel.onmessage = message => remoteEvents.push(JSON.parse(message.data));
      };
      // The remote "voice" is an actual audio tone delivered as Opus over RTP.
      const context = window.toneContext = new AudioContext();
      await context.resume();
      const oscillator = context.createOscillator(), gain = context.createGain();
      const output = context.createMediaStreamDestination();
      oscillator.frequency.value = 515;
      gain.gain.value = .06;
      oscillator.connect(gain).connect(output);
      oscillator.start();
      await pc.setRemoteDescription({ type: 'offer', sdp: offer });
      pc.addTrack(output.stream.getAudioTracks()[0], output.stream);
      await pc.setLocalDescription(await pc.createAnswer());
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Loopback ICE gathering timed out')), 7000);
        const gathered = () => {
          if (pc.iceGatheringState !== 'complete') return;
          clearTimeout(timer);
          pc.removeEventListener('icegatheringstatechange', gathered);
          resolve();
        };
        pc.addEventListener('icegatheringstatechange', gathered);
        gathered();
      });
      return pc.localDescription.sdp;
    };
  });
  await app.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: shell });
    if (url.pathname.startsWith('/api/')) {
      requests.push(url.pathname);
      if (url.pathname !== '/api/realtime') return route.fulfill({ status: 404 });
      assert.equal(req.method(), 'POST');
      assert.equal(req.headers().authorization, 'Bearer ' + token);
      const { sdp, sessionType, context } = req.postDataJSON();
      assert.equal(sessionType, 'story');
      assert.equal(context.speaking_with_elder_mode, true);
      assert.match(sdp, /m=audio/);
      assert.match(sdp, /m=application/);
      const answer = await remote.evaluate(offer => window.answer(offer), sdp);
      return route.fulfill({ json: { sdp: answer } });
    }
    if (!/^\/js\/[\w-]+\.js$/.test(url.pathname)) return route.fulfill({ status: 404 });
    return route.fulfill({ contentType: 'text/javascript',
      body: await readFile(new URL('../public' + url.pathname, import.meta.url)) });
  });
  app.on('pageerror', e => errors.push(e.message));
  await app.goto(origin);
  await app.evaluate(async token => {
    const realMic = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async options => {
      const stream = await realMic(options);
      window.micTrack = stream.getAudioTracks()[0];
      return stream;
    };
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.srcObject) window.appSpeaker = this;
      return play.apply(this, arguments);
    };
    const { S } = await import('/js/state.js');
    const { startRealtimeCall } = await import('/js/realtime.js');
    S.store = { token: async () => token };
    window.seen = { captions: [], turns: [], statuses: [], clips: [], errors: [], decisions: [] };
    window.call = await startRealtimeCall({ elder: true, context: { focus: 'the family market' },
      onTurn: turn => seen.turns.push(turn),
      onCaption: caption => seen.captions.push(caption),
      onStatus: status => seen.statuses.push(status),
      onDecision: d => seen.decisions.push(d),
      onError: err => seen.errors.push(err.message),
      onRecording: async (blob, item) => {
        const ctx = new AudioContext();
        try {
          const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
          seen.clips.push({ id: item.itemId, size: blob.size, seconds: decoded.duration });
        } finally { await ctx.close(); }
      }
    });
  }, token);
  await remote.waitForFunction(() => remoteEvents.some(e => e.type === 'response.create'));
  await remote.waitForFunction(async () => {
    const stats = Array.from((await answeringPeer.getStats()).values());
    return stats.some(s => s.type === 'inbound-rtp' && s.kind === 'audio' && s.bytesReceived > 0);
  });
  await app.waitForFunction(() => window.appSpeaker?.srcObject?.active && appSpeaker.currentTime > .1);
  // Measure actual signal on the stream bound to the production audio element.
  await app.evaluate(async () => {
    window.measureContext = new AudioContext();
    await measureContext.resume();
    window.analyser = measureContext.createAnalyser();
    measureContext.createMediaStreamSource(appSpeaker.srcObject).connect(analyser);
  });
  await app.waitForFunction(() => {
    const wave = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(wave);
    return wave.some(n => Math.abs(n) > .005);
  });
  async function send(events) {
    await remote.evaluate(messages => {
      for (const message of messages) eventsChannel.send(JSON.stringify(message));
    }, events);
  }
  await send([{ type: 'input_audio_buffer.speech_started', item_id: 'mic-1' },
    { type: 'conversation.item.input_audio_transcription.delta', item_id: 'mic-1', delta: 'I sold ' }]);
  await app.waitForFunction(() => seen.captions.some(x => x.text === 'I sold '));
  // Let the fake microphone produce enough Opus data for MediaRecorder to flush.
  await app.waitForTimeout(550);
  const completed = { type: 'conversation.item.input_audio_transcription.completed',
    item_id: 'mic-1', event_id: 'input-1', transcript: 'I sold kuih.' };
  await send([{ type: 'input_audio_buffer.speech_stopped' }, completed, completed,
    { type: 'response.created' }, { type: 'output_audio_buffer.started' },
    { type: 'response.output_audio_transcript.delta', item_id: 'out-1', delta: 'Who came?' },
    { type: 'response.output_audio_transcript.done', item_id: 'out-1', transcript: 'Who came?' }]);
  await app.waitForFunction(() => seen.turns.length === 2 && seen.clips.length === 1);
  await app.evaluate(() => call.interrupt());
  await remote.waitForFunction(() => remoteEvents.some(e => e.type === 'response.cancel') &&
    remoteEvents.some(e => e.type === 'output_audio_buffer.clear'));
  await send([{ type: 'response.done' }, { type: 'output_audio_buffer.cleared' },
    { type: 'response.function_call_arguments.done', name: 'story_decision', call_id: 'decision-1',
      arguments: JSON.stringify({ save_choice: 'later', ready_to_wrap_up: true, wants_to_stop: true }) }]);
  await remote.waitForFunction(() => remoteEvents.some(e => e.item?.type === 'function_call_output'));
  assert.equal(await app.evaluate(() => { call.setMuted(true); return micTrack.enabled; }), false);
  assert.equal(await app.evaluate(() => { call.setMuted(false); return micTrack.enabled; }), true);
  await app.evaluate(() => call.sendText('Another day.'));
  await remote.waitForFunction(() => remoteEvents.some(e => e.item?.content?.[0]?.text === 'Another day.'));
  const seen = await app.evaluate(() => window.seen);
  assert.deepEqual(seen.turns.map(t => [t.role, t.text]), [
    ['user', 'I sold kuih.'], ['assistant', 'Who came?'], ['user', 'Another day.']
  ]);
  assert.deepEqual(seen.captions.map(c => c.role), ['user', 'assistant']);
  assert.equal(seen.decisions[0].save_choice, 'later');
  assert(seen.statuses.includes('speaking') && seen.statuses.includes('thinking'));
  assert.equal(seen.clips[0].id, 'mic-1');
  assert(seen.clips[0].size > 0 && seen.clips[0].seconds > .2);
  await app.evaluate(async () => { await call.stop(); await call.stop(); await measureContext.close(); });
  assert.deepEqual(await app.evaluate(() => [micTrack.readyState, appSpeaker.paused, appSpeaker.srcObject]), ['ended', true, null]);
  await remote.waitForFunction(() => eventsChannel.readyState === 'closed');
  await remote.evaluate(async () => { answeringPeer.close(); await toneContext.close(); });
  assert.deepEqual(await app.evaluate(() => window.seen.errors), []);
  assert.deepEqual(requests, ['/api/realtime']);
  assert.deepEqual(errors, []);
  console.log('PASS: bidirectional WebRTC audio, live and final captions, ordered turns, decodable microphone clip, interruption, app actions, mute and complete call teardown; only /api/realtime requested.');
} finally { await browser.close(); }

