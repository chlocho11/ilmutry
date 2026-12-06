// Voice recording that works on Android, iPhone and desktop browsers.
import { S } from './state.js';
import { openScribe } from './scribe.js';

export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
const pick = () => ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported?.(t)) || '';
const extOf = t => /mp4|m4a|aac/.test(t) ? 'm4a' : /ogg/.test(t) ? 'ogg' : /wav/.test(t) ? 'wav' : 'webm';

export async function startRecording(onLevel, onCaption, sharedStream) {
  const stream = sharedStream?.clone() || await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
  const type = pick();
  let rec;
  try { rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 48000 } : undefined); }
  catch (err) { stream.getTracks().forEach(track=>track.stop()); throw err; }
  const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  let ctx, raf;
  if (onLevel) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const an = ctx.createAnalyser(); an.fftSize = 256; ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      const tick = () => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); onLevel(m / 128); raf = requestAnimationFrame(tick); };
      tick();
    } catch {}
  }
  let live;
  if (S.cfg.ai?.scribe) {
    try {
      live = await openScribe(stream, { accessToken: await S.store.token(), onPartial: onCaption, onFinal: onCaption });
    } catch { /* The completed recording can still use file transcription. */ }
  }
  const t0 = Date.now();
  const release = () => {
    cancelAnimationFrame(raf);
    void ctx?.close().catch(() => {});
    stream.getTracks().forEach(track => track.stop());
  };
  try { rec.start(1000); } catch (error) { live?.close(); release(); throw error; }
  return {
    stop: () => new Promise(res => {
      rec.onstop = async () => {
        const ms = Date.now() - t0;
        const final = live?.finish();
        release();
        const mime = rec.mimeType || type || 'audio/webm';
        res({ blob: new Blob(chunks, { type: mime }), ext: extOf(mime), ms, transcript: await final || '' });
      };
      rec.stop();
    }),
    cancel: () => { try { rec.stop(); } catch {} live?.close(); release(); },
  };
}
