# Step 7: The film

The same chapters as the life path, played as a film you can watch together. Ideally it plays in the person's own voice, with their photos.
Reference: `render()`, `voice()`, `subs()`, `credits()` in `prototype/index.html`.

## What it looks like
- Full screen, dark. Each chapter is one scene: the family photo if there is one, otherwise the drawn scene. It has an old-photo look (sepia, grain, soft vignette) and a slow Ken Burns zoom.
- Top left: "Chapter 3 of 6 · c. 1961 · Pasar Besar Ipoh". The title is large, in serif.
- **Subtitles** at the bottom, in their own words. A switch chooses between Original, EN and BM.
- **Player bar**:
  - ◀ previous, ▶/❚❚ play or pause, ▶ next
  - a waveform you can tap to jump
  - the time
  - a language switch
- The waveform shows "Told by Ah Ma" when it plays the real recording.

## How it plays
1. Press play. It plays every chapter in year order, then the credits.
2. For each chapter:
   - If the chapter has a **real recording** (`audioUrl`), play that.
   - Otherwise, read `original` aloud with TTS. After step 8, this is ILMU TTS in their **cloned voice** if a voice sample exists, otherwise a Malaysian default voice.
3. Subtitles follow the voice, line by line.
4. When a chapter ends, move to the next one with a 1-second cross-fade.
5. **Credits** roll at the end: "The Life of Ah Ma", then every chapter title with its year, then "Told by Ah Ma, kept by the Yap family".

## Done when
- [ ] Play runs through every chapter, then the credits, with no clicks needed.
- [ ] Real recordings play when attached. Otherwise TTS reads `original` in the right language.
- [ ] The Original, EN and BM subtitle switch works while playing.
- [ ] Pause, next, previous and tap-to-seek all work. Leaving the film stops all sound.
- [ ] Works full screen on a phone, in portrait and landscape.
