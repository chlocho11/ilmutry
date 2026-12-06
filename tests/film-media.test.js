import test from 'node:test';
import assert from 'node:assert/strict';
import * as media from '../public/js/film-media.js';

test('a continued chapter keeps its microphone turns in order, including a legacy first clip', () => {
  assert.deepEqual(media.recordingPaths({ audio_path: 'old.wav' }), ['old.wav']);
  assert.deepEqual(media.recordingPaths({ audio_path: 'old.wav', recording_paths: ['old.wav', 'later.wav'] }), ['old.wav', 'later.wav']);
  assert.deepEqual(media.recordingPaths({ voice_file: 'sample-voices/am7.mp3' }), ['sample-voices/am7.mp3']);
  assert.deepEqual(media.recordingPaths({ voice_file: 'sample-voices/am7.mp3', recording_paths: ['new.wav'] }), ['new.wav']);
});

test('sample voice lookup skips a missing optional file and preserves the other turn', async () => {
  const requests = [];
  const store = { mode: 'local', mediaUrl: async path => 'blob:' + path };
  const story = { recording_paths: ['sample-voices/am7.mp3', 'later.wav'] };
  const probe = async (url, options) => {
    requests.push([url, options.method]);
    return new Response(null, { headers: { 'Content-Type': 'text/html' } });
  };
  assert.deepEqual(await media.recordingUrls(story, store, probe), ['blob:later.wav']);
  assert.deepEqual(requests, [['/sample-voices/am7.mp3', 'HEAD']]);
  assert.deepEqual(await media.recordingUrls({ voice_file: null }, store, probe), []);
  assert.equal(requests.length, 1);
  const present = () => new Response(null, { headers: { 'Content-Type': 'audio/mpeg' } });
  assert.deepEqual(await media.recordingUrls(story, store, present), ['/sample-voices/am7.mp3', 'blob:later.wav']);
});

test('each language chooses the matching spoken words even when a recording exists', () => {
  const c = { original: '我做糕。', en: 'I made kuih.', ms: 'Saya buat kuih.' };
  assert.deepEqual(media.narration(c, 'none'), { text: c.original, language: 'zh', translated: false });
  assert.deepEqual(media.narration(c, 'en'), { text: c.en, language: 'en', translated: true });
  assert.deepEqual(media.narration(c, 'ms'), { text: c.ms, language: 'ms', translated: true });
  assert.deepEqual(media.narration({ ...c, ms: '' }, 'ms'), { text: c.original, language: 'zh', translated: false });
});

test('seeking at a clip boundary moves to the following turn, up to the exact chapter end', () => {
  assert.deepEqual(media.locateClip([2, 5, 3], 2), { index: 1, offset: 0 });
  assert.deepEqual(media.locateClip([2, 5, 3], 4.5), { index: 1, offset: 2.5 });
  assert.deepEqual(media.locateClip([2, 5, 3], 10), { index: 2, offset: 3 });
});
