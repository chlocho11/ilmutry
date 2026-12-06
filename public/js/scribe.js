// The caller owns the microphone stream. Only a single-use credential reaches the page.
export async function openScribe(stream, { accessToken, continuous = false, onPartial, onFinal, onError }) {
  const ctx = new AudioContext({ sampleRate: 16000 });
  let socket, source, processor, closed = false, finishTurn, ready, timer;
  const committed = [];

  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    source?.disconnect();
    processor?.disconnect();
    if (processor) processor.port.onmessage = null;
    socket?.close();
    void ctx.close().catch(() => {});
    finishTurn?.('');
  }
  function fail() {
    if (closed) return;
    close();
    ready?.(new Error('Live transcription unavailable'));
    onError?.();
  }
  function send(samples, commit = false) {
    const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
    socket.send(JSON.stringify({ message_type: 'input_audio_chunk', sample_rate: 16000,
      audio_base_64: btoa(String.fromCharCode(...bytes)), commit }));
  }
  try {
    await ctx.resume();
    await ctx.audioWorklet.addModule('/js/scribe-pcm.js');
    const response = await fetch('/api/scribe-token', { method: 'POST',
      headers: accessToken ? { Authorization: 'Bearer ' + accessToken } : {}, signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error(response.status === 401 ? 'Sign in to Rooted to use transcription.' : 'Transcription unavailable.');
    const { token } = await response.json();
    const query = new URLSearchParams({ token, model_id: 'scribe_v3_live', multilang_mode: 'true',
      audio_format: 'pcm_16000', commit_strategy: continuous ? 'vad' : 'manual' });
    socket = new WebSocket('wss://api.elevenlabs.io/v1/speech-to-text/realtime?' + query);
    await new Promise((resolve, reject) => {
      ready = reject;
      timer = setTimeout(fail, 10000);
      socket.onclose = socket.onerror = fail;
      socket.onmessage = ({ data }) => {
        if (closed) return;
        let event;
        try { event = JSON.parse(data); } catch { return fail(); }
        if (event.message_type === 'session_started') {
          clearTimeout(timer);
          ready = null;
          resolve();
        } else if (event.message_type === 'partial_transcript') {
          onPartial?.(event.text);
        } else if (event.message_type === 'committed_transcript') {
          if (event.text) {
            if (!continuous) committed.push(event.text);
            onFinal?.(event.text);
          }
          finishTurn?.(committed.join(' '));
        } else if (event.error) fail();
      };
    });
    source = ctx.createMediaStreamSource(stream);
    processor = new AudioWorkletNode(ctx, 'scribe-pcm');
    processor.port.onmessage = ({ data }) => {
      if (closed) return;
      if (socket.readyState !== WebSocket.OPEN || socket.bufferedAmount > 256000) return fail();
      // Commit with a short silent packet after the worklet has drained its tail.
      if (data === 'flushed') send(new Int16Array(1600), true);
      else send(data);
    };
    source.connect(processor);
    processor.connect(ctx.destination); // Worklet output is silent.
    return {
      close,
      async finish() {
        if (closed) return '';
        const final = new Promise(resolve => { finishTurn = resolve; });
        source.disconnect();
        processor.port.postMessage('flush');
        timer = setTimeout(close, 4000);
        try { return await final; } finally { close(); }
      },
    };
  } catch (error) {
    close();
    throw error;
  }
}
