// AudioWorklet runs on the audio thread. Batch PCM into ~128 ms packets at 16 kHz.
class ScribePCM extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Int16Array(2048);
    this.offset = 0;
    this.port.onmessage = () => {
      if (this.offset) this.port.postMessage(this.samples.slice(0, this.offset));
      this.port.postMessage('flushed');
    };
  }
  process(inputs) {
    for (const value of inputs[0]?.[0] || []) {
      this.samples[this.offset++] = Math.round(Math.max(-1, Math.min(1, value)) * 32767);
      if (this.offset === this.samples.length) {
        this.port.postMessage(this.samples);
        this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor('scribe-pcm', ScribePCM);
