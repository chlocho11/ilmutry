// One audio element follows the film across clips and chapters. Its clock is the
// source of truth, including when buffering, pausing or changing languages.
import { locateClip, narration, recordingUrls } from './film-media.js';
import { ttsOn, ttsUrl } from './ai.js';

function durationOf(url, signal) {
  return new Promise(resolve => {
    const probe = new Audio();
    const finish = length => {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      probe.onloadedmetadata = probe.ondurationchange = probe.onseeked = probe.onerror = null;
      probe.removeAttribute('src');
      probe.load();
      resolve(length);
    };
    const cancel = () => finish(null);
    const timer = setTimeout(cancel, 8000);
    signal.addEventListener('abort', cancel, { once: true });
    const read = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) finish(probe.duration);
    };
    probe.onloadedmetadata = () => {
      // Browsers can omit a duration in microphone WebM files. Seeking the
      // metadata probe to the end discovers their final timestamp.
      if (Number.isFinite(probe.duration)) read();
      else try { probe.currentTime = 1e10; } catch { cancel(); }
    };
    probe.ondurationchange = read;
    probe.onseeked = () => finish(Number.isFinite(probe.duration) ? probe.duration : probe.currentTime);
    probe.onerror = cancel;
    probe.preload = 'metadata';
    probe.src = url;
  });
}

export class FilmPlayer {
  constructor(onUpdate, onEnd) {
    this.audio = new Audio();
    this.onUpdate = onUpdate;
    this.onEnd = onEnd;
    this.chapter = null;
  }

  load(story, store, preference = null) {
    this.stop();
    this.chapter?.controller.abort();
    const c = this.chapter = { story, preference, mode: preference || 'en', recording: [], clips: [],
      index: 0, offset: 0, playing: false, version: 0, controller: new AbortController() };
    c.ready = recordingUrls(story, store).catch(() => []).then(urls => {
      if (c !== this.chapter) return;
      c.recording = urls.map(url => ({ url, length: null }));
      c.mode = c.preference || (urls.length ? 'none' : 'en');
      if (c.mode === 'none') c.clips = c.recording;
      this.measure(c, c.recording);
      this.notify();
    });
    this.notify();
  }

  measure(c, clips) {
    for (const clip of clips) durationOf(clip.url, c.controller.signal).then(length => {
      if (c !== this.chapter || !length) return;
      clip.length = length;
      this.notify();
    });
  }

  notify() {
    const c = this.chapter;
    if (!c) return;
    const lengths = c.clips.map(clip => clip.length);
    const duration = lengths.length && lengths.every(n => Number.isFinite(n) && n > 0)
      ? lengths.reduce((a, b) => a + b, 0) : c.spokenDuration || 0;
    const elapsed = lengths.slice(0, c.index).reduce((a, b) => a + (b || 0), 0) + c.offset;
    this.onUpdate({ mode: c.mode, playing: c.playing, hasRecording: c.recording.length > 0,
      original: c.mode === 'none' && c.clips === c.recording && c.recording.length > 0,
      elapsed, duration, message: c.message || '' });
  }

  stop() {
    const c = this.chapter;
    if (!c) return;
    c.version++;
    c.playing = false;
    this.audio.onended = this.audio.ontimeupdate = this.audio.onerror = this.audio.onloadedmetadata = null;
    this.audio.pause();
    clearInterval(c.clock);
    if (c.utterance) {
      c.utterance.onend = c.utterance.onerror = null;
      globalThis.speechSynthesis?.cancel();
      c.utterance = null;
    }
    this.notify();
  }

  select(mode) {
    const c = this.chapter;
    if (!c) return;
    const resume = c.playing;
    this.stop();
    Object.assign(c, { preference: mode, mode, clips: mode === 'none' ? c.recording : [],
      index: 0, offset: 0, message: '', spokenDuration: 0 });
    this.notify();
    if (resume) this.play();
  }

  seek(seconds) {
    const c = this.chapter;
    if (!c) return;
    const lengths = c.clips.map(clip => clip.length);
    if (!c.spokenDuration && (!lengths.length || lengths.some(n => !n))) return;
    const resume = c.playing;
    this.stop();
    Object.assign(c, lengths.length ? locateClip(lengths, seconds)
      : { offset: Math.max(0, Math.min(seconds, c.spokenDuration)) });
    this.notify();
    if (resume) this.play();
  }

  async play() {
    const c = this.chapter;
    if (!c || c.playing) return;
    c.playing = true;
    const version = ++c.version;
    const active = () => this.chapter === c && c.version === version && c.playing;
    this.notify();
    await c.ready;
    if (!active()) return;
    const words = narration(c.story, c.mode);
    if (!c.clips.length && !c.spokenDuration && ttsOn()) {
      try {
        const url = await ttsUrl(words.text, words.language);
        if (!active()) return;
        c.clips = [{ url, length: null }];
      } catch { if (!active()) return; }
    }
    if (c.clips.length) this.playClip(c, active, words);
    else this.readOnDevice(c, active, words);
  }

  playClip(c, active, words) {
    const clip = c.clips[c.index];
    const audio = this.audio;
    const offset = c.offset;
    audio.ontimeupdate = () => {
      if (!active()) return;
      c.offset = audio.currentTime;
      this.notify();
    };
    audio.onloadedmetadata = () => {
      if (!active()) return;
      if (Number.isFinite(audio.duration)) clip.length = audio.duration;
      if (offset) audio.currentTime = offset;
      this.notify();
    };
    audio.onended = () => {
      if (!active()) return;
      if (!clip.length) clip.length = audio.currentTime;
      if (c.index + 1 < c.clips.length) {
        c.index++;
        c.offset = 0;
        this.playClip(c, active, words);
      } else this.onEnd(c.preference);
    };
    audio.onerror = () => {
      if (!active()) return;
      const wasRecording = c.clips === c.recording;
      c.clips = []; c.index = 0; c.offset = 0;
      if (wasRecording) {
        c.recording = [];
        c.message = 'Recording unavailable';
        this.stop();
        this.play(); // Try ILMU for the original words.
      } else this.readOnDevice(c, active, words);
    };
    audio.src = clip.url;
    audio.play().catch(error => {
      if (!active() || error.name === 'AbortError' || error.name === 'NotSupportedError') return;
      c.message = 'Tap play to hear this chapter';
      this.stop();
    });
  }

  readOnDevice(c, active, words) {
    // Browser speech doesn't expose audio duration. The estimate is labelled in
    // the player and is used only for the browser voice or silent reading.
    const chars = /[\u3400-\u9fff]/u.test(words.text);
    c.spokenDuration ||= Math.max(3, chars ? [...words.text].length * .32 : words.text.split(/\s+/).length * .42);
    const offset = c.offset;
    const started = performance.now();
    const synth = globalThis.speechSynthesis;
    const finish = () => { if (active()) this.onEnd(c.preference); };
    let silent = !synth || !globalThis.SpeechSynthesisUtterance;
    const silentNote = () => { c.message = 'Read along · spoken audio is unavailable on this device'; };
    if (silent) silentNote();
    else {
      const start = Math.floor(words.text.length * offset / c.spokenDuration);
      const utterance = c.utterance = new SpeechSynthesisUtterance(words.text.slice(start));
      utterance.lang = ({ zh: 'zh-CN', ms: 'ms-MY', en: 'en-GB', yue: 'zh-HK' })[words.language] || words.language;
      utterance.rate = .9;
      utterance.onend = finish;
      utterance.onerror = () => { if (active()) { silent = true; silentNote(); } };
      synth.speak(utterance);
    }
    clearInterval(c.clock);
    c.clock = setInterval(() => {
      if (!active()) return;
      c.offset = Math.min(c.spokenDuration, offset + (performance.now() - started) / 1000);
      this.notify();
      if (silent && c.offset >= c.spokenDuration) finish();
    }, 150);
    this.notify();
  }
}

