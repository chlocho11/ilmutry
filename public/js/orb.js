import { startRecording, canRecord } from './recorder.js';
import { asrOn, transcribe } from './ai.js';

export function silenceDetector() {
  let last = null;
  return (level, now) => {
    if (level > .055) last = now;
    if (last === null || now-last < 1400) return false;
    last = null;
    return true;
  };
}
export function echoes(text, previous) {
  const clean=s=>String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const a=clean(text), b=clean(previous);
  return !!a && (a===b || (a.length>=4 && b.includes(a)));
}

// Capture only the storyteller's side. The parent owns playback and decides when to listen.
export async function openVoiceInput({onText,onRecording,onCaption,onLevel,onError,canListen=()=>true,language='',names=''}) {
  if (!canRecord()) throw new Error('This browser cannot open the microphone.');
  const Recognition=window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!asrOn() && !Recognition) throw new Error('Voice transcription is unavailable. You can type instead.');
  const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1}});
  let ctx, source, analyser;
  try {
    ctx=new (window.AudioContext || window.webkitAudioContext)();
    analyser=ctx.createAnalyser(); analyser.fftSize=512; source=ctx.createMediaStreamSource(stream); source.connect(analyser);
    await ctx.resume();
  } catch (e) { stream.getTracks().forEach(t=>t.stop()); void ctx?.close(); throw e; }
  const buf=new Uint8Array(analyser.fftSize);
  let detect=silenceDetector(), rec=null, sr=null, heard='', spoken=false, stopped=false, busy=false, raf, operation=Promise.resolve();
  function stopRecognition() { if (sr) { sr.onend=null; try { sr.stop(); } catch {} sr=null; } }
  function discard() { stopRecognition(); rec?.cancel(); rec=null; spoken=false; heard=''; detect=silenceDetector(); }
  async function begin() {
    rec=await startRecording(null,text=>{ if (!stopped && canListen()) { heard=text; onCaption?.(text); } },stream);
    if (stopped || !canListen()) return discard();
    if (Recognition && !asrOn()) {
      sr=new Recognition(); sr.lang=({ms:'ms-MY',zh:'zh-CN',yue:'zh-HK',ta:'ta-MY'})[language] || 'en-MY';
      sr.continuous=true; sr.interimResults=true;
      sr.onresult=e=>{ if (!stopped && canListen()) { heard=[...e.results].map(r=>r[0].transcript).join(' '); onCaption?.(heard); } };
      sr.onerror=e=>{ if (e.error==='not-allowed' || e.error==='service-not-allowed') onError?.(new Error('Speech permission was declined. You can type instead.')); };
      sr.onend=()=>{ if (sr && !stopped && canListen()) { try { sr.start(); } catch {} } };
      try { sr.start(); } catch {}
    }
  }
  async function finish(deliver) {
    const current=rec; rec=null; stopRecognition();
    if (!current) return;
    if (!spoken && !heard) { current.cancel(); return; }
    const out=await current.stop();
    let text=out.transcript || heard;
    if (!text && asrOn()) { try { text=await transcribe(out.blob,out.ext,language,names); } catch {} }
    await onRecording?.({...out,transcript:text || ''});
    heard=''; spoken=false; detect=silenceDetector();
    if (text && deliver && !stopped) Promise.resolve(onText?.(text)).catch(e=>onError?.(e));
    else if (!text && deliver && !stopped) onError?.(new Error('Your voice clip is kept. Type what you said to go on.'));
  }
  function run(fn) {
    busy=true;
    operation=fn().catch(e=>{ if (!stopped) onError?.(e); }).finally(()=>{busy=false;});
  }
  function tick() {
    if (stopped) return;
    analyser.getByteTimeDomainData(buf);
    let peak=0; for (const v of buf) peak=Math.max(peak,Math.abs(v-128)/128);
    onLevel?.(peak);
    if (!busy) {
      if (!canListen()) { if (rec) discard(); }
      else if (!rec) run(begin);
      else {
        if (peak>.055) spoken=true;
        if (detect(peak,performance.now())) run(()=>finish(true));
      }
    }
    raf=requestAnimationFrame(tick);
  }
  tick();
  return { async stop() {
    stopped=true; cancelAnimationFrame(raf); stream.getTracks().forEach(t=>t.stop()); source.disconnect();
    void ctx.close().catch(()=>{}); await operation; await finish(false);
  } };
}
