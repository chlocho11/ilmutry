# Step 8: Real voice (ILMU ASR + TTS, barge-in, cloned voice)

Swap the browser voice in the talk orb (step 2) and the film (step 7) for ILMU, so it sounds Malaysian and can speak in the family's own voice. The full notes are in `prototype/VOICE-HANDOFF.md`.

## 1. Speech to text (the open mic)
- Get the mic with `navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true, autoGainControl:true}})`.
- Run a simple voice-activity check in an AudioWorklet (RMS level over a threshold).
  - Speech starts: begin a chunk.
  - 1.4 s of silence: close the chunk and send it as WAV to `POST /api/transcribe`. The server calls ILMU `ilmu-asr-v4.2`.
- Show partial text while they talk, if the API supports streaming. Otherwise show "..." until the text comes back.

## 2. Text to speech (the AI's replies)
- `POST /api/tts {text, language, voice}`. The server calls ILMU `ilmu-tts-v2.1`.
- Use `language: "auto"` for mixed ms, en and zh. Use `yue` for Cantonese.
- Try `voice_1` to `voice_5` and pick the most Malaysian, least robotic one as the default. Write the choice in `lib/env.js`.
- Split the reply into sentences. Start playing the first sentence while the rest are made, so it feels instant.

## 3. Barge-in and no self-echo
- While the AI is playing, keep the voice check running.
  - **With earphones** (🎧 on): if the user speaks for more than 250 ms, stop playback at once and listen.
  - **On speaker** (🎧 off): rely on `echoCancellation`, plus the 450 ms quiet window after playback, plus `isEcho` text matching. Tapping the orb always stops it.

## 4. Cloned voice for the film
- In the chapter sheet, after a real recording is attached, offer **"Use this as Ah Ma's voice"**. Then:
  - Trim 10 to 20 clean seconds.
  - Convert it to mono PCM16 WAV (1 to 30 s, max 5 MiB).
  - Ask the user to type exactly what is said in the clip (or fill it in with ASR, then let them fix it).
  - Save it as `person.voiceRef {audioUrl, text}`.
- The film's TTS then sends `ref_audio` (`data:audio/wav;base64,...`) and `ref_text`, so it narrates in her voice.
- Ask permission first: "Only use a voice with the person's OK."

## Done when
- [ ] A full call works on a phone with no tapping, on speaker, and the AI never answers itself.
- [ ] With earphones, talking over the AI stops it within about 300 ms.
- [ ] The voice sounds Malaysian, not Mainland Chinese, and not robotic.
- [ ] The film plays chapters in a cloned voice from one uploaded clip.
- [ ] `ILMU_API_KEY` is only on the server.
