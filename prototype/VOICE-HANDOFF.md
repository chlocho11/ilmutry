# Voice handoff - Rooted

This is for whoever builds the real voice part. `prototype/index.html` is the finished UX: open it in a browser, or use Tess's Claude artifact.
Everything about how it looks and flows is decided. What's left is swapping the browser voice for real speech.

## What the prototype already does (keep this behaviour)

- **Start your family**: landing -> orb call. The AI greets first, asks the language, then asks one question at a time:
  your name, grandparents on both sides, parents, aunts and uncles, siblings.
  It then says "Analysing..." -> editable family tree -> **OK, create our family** -> home tree.
- **Add a story**: the same orb call, but in first person with the page owner (e.g. Ah Ma).
  It ends with a goodbye -> "Analysing..." -> editable summary -> manual **OK** -> saved as a chapter.
- **Open mic, no tapping**:
  - Dictation stays on.
  - End of turn = 1.4 s of silence.
  - The user can cut in by voice (with earphones) or by tapping the orb.
- **Echo guard** (no earphones):
  - Ignore the mic while the AI speaks and for 450 ms after.
  - Drop anything that matches what the AI just said (`isEcho`).
  - The 🎧 toggle (localStorage `rooted_ear`) turns the guard off so voice barge-in works.
- **Language**: Malaysian code-switching ("然后 after that 呢", "is OK lah"), Cantonese, Hokkien, BM, Tamil and English.
  It mirrors how the user mixes. The prompts are in `chatPrompt` / `familyPrompt`.

## Where the voice code is (prototype/index.html)

| Function | What it does now | Replace with |
|---|---|---|
| `pickVoice`, `browserSay` (~L578) | browser speechSynthesis | ILMU TTS `ilmu-tts-v2.1` via `/api/tts` |
| dictation in `startCall` (~L605) | artifact `dictation` capability | mic `getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})` -> ILMU ASR `ilmu-asr-v4.2` via `/api/transcribe` (or streaming) |
| `speakAI` (~L615) | speak + quiet window | play the TTS audio; stop playback the moment VAD hears the user (barge-in) |
| `isEcho`, `quietUntil` | text-based echo guard | keep it as a backup on top of browser echoCancellation |
| `voice()` (~L381) | film narration | TTS in the person's **cloned voice** |
| `sample` calls (`ai.json`) | artifact AI | `/api/ai` (ILMU chat `ilmu-mini-v3.3`) |

The real app already has `/api/ai`, `/api/transcribe` and `/api/tts` (see `lib/ai.js`, `api/*.js`) and `public/js/recorder.js`.
Port the prototype's `chat()` engine into `public/js/story.js` and wire it to those.

## ILMU TTS notes

- Languages: `ms`, `en`, `id`, `zh`, `yue`, `auto`. Use `auto` for mixed ms/en/zh.
- Voices are `voice_1` to `voice_5`. Pick the most Malaysian-sounding one as the default.
- **Cloning** (for the film, in grandma's voice): send `ref_audio` plus `ref_text`.
  - `ref_audio` is `data:audio/wav;base64,...`, mono PCM16 WAV, 1-30 s, max 5 MiB.
  - `ref_text` is exactly what's said in that clip.
  - Take the clip from her own story recording (chapter `audio`), trimmed to a clean 10-20 s.
- Keep replies short (1-2 sentences) so TTS latency stays low. Start playing the first sentence while the rest generates.

## Done when

1. A full call works on a phone with no tapping, speaker on, and the AI never answers itself.
2. With earphones, talking over the AI stops it within about 300 ms.
3. The voice sounds Malaysian, not Mainland Chinese, and not robotic.
4. The film plays the chapters in a cloned voice from 1 uploaded clip.
5. The API key stays server-side (`ILMU_API_KEY` in `.env`, never in the browser).

Commit one function at a time, e.g. "Voice: ILMU TTS for call replies", "Voice: mic + ASR open-mic loop", "Voice: barge-in", "Voice: cloned narration".
