import { env } from './env.js';

export const scribeReady = () => Boolean(env('ELEVENLABS_API_KEY')) && env('SPEECH_ENABLED', '1') !== '0';

async function request(path, body) {
  const response = await fetch('https://api.elevenlabs.io/v1/' + path, {
    method: 'POST', headers: { 'xi-api-key': env('ELEVENLABS_API_KEY') }, body,
    signal: AbortSignal.timeout(body ? 110000 : 10000),
  });
  if (!response.ok) throw Object.assign(new Error('Scribe request failed'), { status: response.status === 429 ? 429 : 502 });
  return response.json();
}

export async function issueToken() {
  const { token } = await request('single-use-token/realtime_scribe');
  if (!token) throw new Error('Missing Scribe session token');
  return token;
}

export async function transcribeFile(bytes, name) {
  const form = new FormData();
  form.append('model_id', 'scribe_v3');
  form.append('file', new Blob([bytes]), name);
  const { text } = await request('speech-to-text', form);
  if (typeof text !== 'string') throw new Error('Invalid Scribe transcript');
  return text.trim();
}
