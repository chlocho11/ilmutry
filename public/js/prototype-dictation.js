import { openScribe } from './scribe.js';

// Adapt the live socket to the call UI's existing dictation callbacks.
export function createDictation(getAccessToken) {
  let current;
  const listeners = {};
  const stop = async () => {
    const session = current;
    current = null;
    session?.live?.close();
    session?.stream?.getTracks().forEach(track => track.stop());
    listeners.state?.({ state: 'idle', reason: 'stopped' });
  };
  return {
    scribe: true,
    onPartial(fn) { listeners.partial = fn; },
    onFinal(fn) { listeners.final = fn; },
    onState(fn) { listeners.state = fn; },
    stop,
    async start() {
      if (current) return;
      const session = {};
      current = session;
      try {
        session.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        if (session !== current) { session.stream.getTracks().forEach(track => track.stop()); return; }
        session.live = await openScribe(session.stream, {
          accessToken: await getAccessToken(), continuous: true,
          onPartial: text => { if (current === session) listeners.partial?.({ text }); },
          onFinal: text => { if (current === session) listeners.final?.({ text }); },
          onError: () => {
            if (current !== session) return;
            void stop();
            listeners.state?.({ state: 'idle', reason: 'disconnected' });
          },
        });
        if (session !== current) { session.live.close(); return; }
        listeners.state?.({ state: 'listening' });
      } catch (error) {
        if (session === current) await stop();
        throw error;
      }
    },
  };
}
