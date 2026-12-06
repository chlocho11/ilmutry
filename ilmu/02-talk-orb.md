# Step 2: The talk orb (shared call engine)

One reusable component, `public/js/orb.js`, used by "Start your family" (step 3) and "Add a story" (step 6). It should feel like a real voice call, not a walkie-talkie.
Reference: `chat()`, `startCall`, `speakAI`, `isEcho`, `cutIn`, `turn`, `finish` in `prototype/index.html`.

## What the user sees (inside the bottom sheet, full height on phone)
- A small kicker at the top: "Start your family", or "Ah Ma's page · add a story".
- **One big glowing orb** in the middle. It is the only main control. Its states:
  - `greeting` and `speaking`: the orb pulses in time with the AI voice. The caption shows what the AI is saying.
  - `listening`: a soft breathing glow. The label reads "Listening... just talk". The live words appear under it as they're heard.
  - `thinking`: a slow swirl. The label reads "Hmm...".
  - `analysing`: after the call ends. The label reads "Analysing... wait a minute ah".
- A small row of tools under the orb:
  - 🌐 language: shows the short name, e.g. "Mix lah". Tap it to pick again.
  - 🎧 earphones toggle: remembered on the device.
  - ⌨ type instead / 🎙 talk: switches between a text box and voice.
  - "Wrap up": ends now and writes what it has so far.
  - "See chat": shows the whole conversation as bubbles.
- ✕ close: asks "Leave? What you said so far won't be saved", then confirms.

## How a call runs
1. **The AI greets first.** It says hello in several languages, then asks: "Which language you most comfortable with ah? Just talk, or tap one below."
   It shows chips: English, Bahasa Melayu, 华语, 广东话, 福建话, 客家话, தமிழ், Mix lah. If they just start talking, detect the language from their words.
2. **The mic stays open the whole call.** The user never taps to talk.
3. **End of turn**: 1.4 seconds of silence after they spoke. Then send what they said.
4. The AI replies (`/api/ai` returns `{reply, done, understood, lang}`) and speaks it. When it finishes speaking, go back to listening.
5. **Cut in**: tap the orb while the AI is talking, and it stops at once and listens. With earphones on, just talking over it also stops it.
6. **Do not hear itself** (no earphones):
   - Ignore the mic while the AI is speaking and for 450 ms after.
   - Drop any heard text that mostly matches what the AI just said (`isEcho`).
   - Also request the mic with `echoCancellation: true`.
7. When the AI returns `done: true`, it speaks its goodbye. Then the orb shows "Analysing... wait a minute ah" and the component calls `onFinish(transcript, messages)`.

## API of the component
```js
openOrb({
  mode: 'family' | 'story',
  person,            // who Rooted is talking to (story mode); null in family mode
  kicker,            // text at the top
  seed,              // optional earlier messages, to continue a chat
  onFinish(transcript, messages) {}   // called after "Analysing..."
})
```
The prompt is built on the server: `POST /api/ai {task:'family-turn'|'story-turn', person, messages, talkLang}`. Both prompt texts come from the prototype (`familyPrompt`, `chatPrompt`). Keep the Malaysian code-switching rules word for word.

## Fallback
With no mic permission, or a browser without speech, open in type mode with the same chat. With no AI, use the scripted questions (`FAMQ` for family, and the slot questions in `offlineTurn` for stories).

## For now (before step 8)
Use the browser's SpeechRecognition and speechSynthesis. Pick an en-MY, en-SG or zh-SG voice when there is one (`pickVoice`). Step 8 swaps in ILMU.

## Done when
- [ ] Open the orb: the AI speaks first, and after the language pick the call carries on with no tapping.
- [ ] Silence of about 1.4 seconds sends the turn. The AI answers in the chosen language and mix.
- [ ] Tapping the orb while it talks stops it at once and it listens.
- [ ] On a phone speaker with no earphones, it never answers its own voice in a 3-minute test.
- [ ] Type mode works the same way. "See chat" shows the full conversation.
- [ ] `onFinish` fires once, after the goodbye and "Analysing...".
