# Rooted · 家史

**An AI family historian for Malaysian families.** Rooted asks a grandparent the right questions, keeps their real voice, translates their words for every generation, and turns a whole life into a family film the family can watch and add to.

> Malaysian families are losing their grandparents' life stories forever. The grandchildren who want to keep them don't know what to ask, often don't speak the grandparent's language, and end up with voice notes that nobody organises or replays.

Built for **ILMUcode: Jom Bina** (YTL AI Labs, Dec 2026). OpenAI Realtime powers live speech-to-speech family setup, story conversations and Elder Mode. ILMU supports chapter arrangement, translation and film narration when configured.

Open **See a sample family**, choose the Lim book, and tap Ah Ma. The book has 15 people and 23 chapters. Her nine chapters span 1945 to today. **Add a story** reopens her unfinished rainy-day market conversation or starts a fresh one. The original prototype, v2 reference screens and exact demo data are included. [Design brief](prototype/UPDATE-v2.md) · [Sample family](public/sample-family.json) · [Companion prompt](lib/rooted-companion.md)

## What it does

| Feature | How it works |
|---|---|
| **Story conversations** | Speak directly to Rooted or type. Continue a prior conversation, keep it for later, or review and save its chapters. Continuing a chapter keeps the earlier recording and appends new clips. |
| **Arranged into chapters** | The conversation becomes chapters with the year (estimated from ages when needed), place, a scene, their own words, and English plus BM translations. |
| **One shared family tree** | Each person exists once. Everyone mentioned in a story is linked to the tree: the same person as someone already there, a new person with their relation, or skipped. Adding a link also adds the links it implies, for example a child of Ah Ma is also Ah Kong's child. Duplicates can be merged, and stories, mentions and connections all move over. |
| **Life path** | A road from dawn (childhood) to night (later years). Every chapter is a stop, and 10+ years with no story become an "untold years" stop that asks about that time. |
| **Family film** | Full-screen old-photo scenes with subtitles in EN, BM or the original. It plays **their real recorded voice**, or reads the words aloud with ILMU TTS. It ends with rolling credits. |
| **Elder mode** | Rooted asks one short question at a time and asks for permission before saving a chapter for family review. The storyteller can keep the conversation for another day. |
| **Who they are** | Character traits drawn from their own stories, each linked to the chapter it came from. |
| **Family together** | Create a family, share a 6-letter invite code, and everyone adds stories, photos and memories. Every row is private to family members (row level security). |
| **Any device** | Responsive for phone, tablet and desktop. Installable as an app (PWA), and the app shell works offline. |

## Run it in 1 minute (no setup)

```bash
npm start            # Node 18+, no dependencies to install
# open http://localhost:3000
```

With no keys set, the sample and personal books work on this device. The app stores family data locally and media in IndexedDB. Choose **Type instead** to try a conversation without a microphone. For a hosting build, run `npm run build` to prepare the static `public/` directory, including the reference prototype.

## Live speech and recordings

1. Put `OPENAI_API_KEY` in the server's private environment and restart the server. Use an API project with Realtime access and available credit. `OPENAI_REALTIME_MODEL` defaults to `gpt-realtime-2.1`.
2. Open the app on HTTPS or localhost and allow the microphone. Rooted sends a WebRTC offer to `/api/realtime`. The server negotiates the call with OpenAI. Microphone audio travels to the model and the model's audio plays directly in the browser. The data channel supplies captions and save choices. Only the storyteller's microphone track is recorded for their chapter. [OpenAI WebRTC guide](https://developers.openai.com/api/docs/guides/realtime-webrtc)
3. For shared family books, apply the supplied schema to the intended Supabase project and sign in. A signed-in family's recordings and photos use private storage. The sample is kept on the current device. If only an OpenAI key is configured, chapter arrangement and family extraction use `OPENAI_TEXT_MODEL` (default `gpt-4.1-mini`). Film narration can use the browser voice.
4. To add Ah Ma's genuine demo voice, supply the nine owner-recorded clips as `public/sample-voices/am1.mp3` through `am9.mp3`. This repository includes the original words and translations. Missing recordings use labelled narration. Real families can attach a voice note directly to a chapter.

## Full setup

### 1. Database (Supabase, free tier)
1. Create a project at [supabase.com](https://supabase.com).
2. **SQL Editor → New query**: paste all of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**. It creates the tables, the security rules, the RPCs (create, join, merge) and a private `media` storage bucket.
3. **Authentication → Providers → Email**: for a hackathon demo, turn **Confirm email** off so relatives can sign in straight away.
4. **Project Settings → API**: copy the Project URL and the `anon` public key.

### 2. AI (ILMU)
Get an API key from ILMU. The app talks to any OpenAI-compatible API; the defaults are ILMU:

| Setting | Default |
|---|---|
| `AI_BASE_URL` | `https://api.ilmu.ai/v1` |
| `AI_MODEL` | `ilmu-mini-v3.3` (chat, follow-ups, arranging) |
| `ASR_MODEL` | `ilmu-asr-v4.2` (speech-to-text) |
| `TTS_MODEL` | `ilmu-tts-v2.1` (reads questions and chapters aloud) |

The provider key stays on the server. Supabase-enabled services check the caller's sign-in, and local demo services apply a request limit.

### 3. Environment
Copy `.env.example` to `.env` and fill it in:
```
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_ANON_KEY=eyJ...
OPENAI_API_KEY=...
AI_API_KEY=...
```

### 4. Deploy (live URL)
**Vercel:** import the GitHub repo, add the same environment variables under Project Settings → Environment Variables, and deploy. `api/*.js` become serverless functions and `public/` is served as the site.
**Any Node host** (Render, Railway, a VPS): `npm start`, with the variables set.

## ElevenLabs transcription

With OpenAI Realtime disabled, the existing voice input can use ElevenLabs Scribe or ILMU. Set `ELEVENLABS_API_KEY` to enable Scribe live captions and recorded-file transcription. When OpenAI Realtime is enabled the conversation uses the native audio connection.

The voice-first prototype is available at `/prototype` on the same host. Its family and story calls use Scribe voice activity detection. If Supabase is configured, sign in through the main app first. Microphone access requires HTTPS or localhost. The browser sends audio to ElevenLabs using a single-use session token from Rooted. The server keeps the ElevenLabs API key private. Multilingual mode supports switching languages during a turn. Check recognition on the actual speaker before relying on dialect captions.

## Tests
```bash
npm test                                     # API endpoints against a fake AI provider
python3 tests/e2e.py 390 844                 # browser test on phone size (needs Playwright)
python3 tests/e2e.py 1440 900                # desktop
python3 tests/merge_e2e.py                   # duplicate person merge
psql -f tests/db_test.sql                    # schema, merge and access rules on plain Postgres
node tests/family-browser.mjs                # family setup and relationship edits
node tests/conversation-browser.mjs          # continue, keep for later and review
node tests/film-browser.mjs                  # real media playback, attachment and reload
node tests/realtime-browser.mjs              # two local WebRTC peers exchange actual audio
```
`tests/mock-ai.mjs` is a fake ILMU you can run locally (`AI_BASE_URL=http://localhost:5611/v1 AI_API_KEY=test`).

The browser checks use Playwright with Chromium. Set `BROWSER_EXECUTABLE` to use an installed Chrome or Edge browser. The JavaScript checks also accept `PLAYWRIGHT_MODULE` pointing to an existing Playwright entry point. Run the SQL suite against a fresh disposable PostgreSQL database. The loopback check uses synthetic audio and requires no provider keys. A microphone call with the configured OpenAI account and two authenticated devices on a configured Supabase project are the remaining live-service checks.

## How it is built
```
public/            the app (plain ES modules, no build step)
  js/app.js        shell: sign in, family, views
  js/story.js      story chat, review and people linking, saving
  js/elder.js      elder mode
  js/people.js     family tree, connect, merge, who they are
  js/path.js       life path        js/film.js   film player
  js/kin.js        kinship logic (labels, generations, implied links, matching mentions)
  js/store.js      Supabase store + on-device demo store (same methods)
api/               serverless endpoints: ai (followup/arrange/portrait), transcribe, tts, config, health
lib/               AI provider, prompts, auth guard
supabase/schema.sql  database, security rules, RPCs, storage
```

## Real User checklist (30% of judging)
1. Pick one grandparent and ask the family's consent. A relative under 18 needs a parent or guardian's consent.
2. **Test speech-to-text on their voice first.** ILMU ASR supports `ms`, `en` and `zh`; dialects like Hokkien or Cantonese are transcribed as Chinese text where possible. If it struggles, the grandchild can type what was said and the real voice is still kept for the film.
3. Record one session before and after: the number of stories and details, with and without Rooted's follow-up questions.
4. Share the invite code with the family. Screenshots of relatives adding memories make good proof.
5. Never record IC numbers, bank or health details. The app reminds users of this too.

## Privacy
Every table uses row level security: only members of a family can read or write its people, stories, recordings and photos. Media sits in a private bucket and is served with short-lived signed links. The AI key never reaches the browser.
