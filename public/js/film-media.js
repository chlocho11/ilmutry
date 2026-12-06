import { langOf } from './util.js';

export function recordingPaths(story) {
  if (story.recording_paths?.length) return story.recording_paths.filter(Boolean);
  const first = story.audio_path || story.voice_file;
  return first ? [first] : [];
}

// Older static hosts can serve the HTML shell with a 200 for an absent file.
// Only an audio response (or an untyped binary file) counts as a sample recording.
export async function recordingUrls(story, store, probe = fetch) {
  const urls = await Promise.all(recordingPaths(story).map(async path => {
    if (!path.startsWith('sample-voices/')) return store.mediaUrl(path);
    if (store.mode !== 'local' || !/^sample-voices\/am[1-9]\.mp3$/.test(path)) return null;
    try {
      const url = '/' + path;
      const response = await probe(url, { method: 'HEAD', cache: 'no-store' });
      const type = response.headers.get('Content-Type') || '';
      return response.ok && /^(audio\/|application\/octet-stream)/i.test(type) ? url : null;
    } catch { return null; }
  }));
  return urls.filter(Boolean);
}

export function narration(story, mode) {
  const translation = (mode === 'en' || mode === 'ms') && story[mode]?.trim();
  if (translation) return { text: translation, language: mode, translated: true };
  const text = story.original || story.summary || story.title || '';
  return { text, language: langOf(text), translated: false };
}

export function locateClip(lengths, seconds) {
  let offset = Math.max(0, seconds);
  for (let index = 0; index < lengths.length; index++) {
    if (offset < lengths[index] || index === lengths.length - 1) {
      return { index, offset: Math.min(offset, lengths[index]) };
    }
    offset -= lengths[index];
  }
}
