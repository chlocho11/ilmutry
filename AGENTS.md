# AGENTS.md - Rooted

ILMUcode reads this file before every task. Read it fully, then do only the one page or step you were asked for.

## What Rooted is
Rooted is an AI family historian for Malaysian families. You **talk** to a glowing orb, in any language or mix (Hokkien, 广东话, 华语, BM, Tamil, English, Manglish). Rooted:
1. builds your family tree from a chat,
2. lets each person tell their own life stories by voice, one question at a time,
3. turns every story into a chapter on that person's life path,
4. and plays it back as a film in their own voice.

Built for ILMUcode: Jom Bina (YTL AI Labs). Submissions close 8 Dec 2026, 12pm. It needs a Real User, so everything must actually work on a phone.

## The reference design
`prototype/index.html` is the finished UX. It is one HTML file you can open in a browser.
- When a page spec says "like the prototype", open that file, find the function named in the spec, and copy the behaviour and wording.
- Do not copy its `window.claude` calls (`sample`, `dictation`, `tts`). Those only exist inside Claude. In the real app they become `/api/ai`, mic + `/api/transcribe`, and `/api/tts`.

## Stack (already in this repo, keep it)
- Frontend: plain HTML, CSS and ES modules in `public/`. No framework, no build step.
- Backend: `server.js` for local dev. On Vercel, the same handlers live in `api/*.js`.
- AI: ILMU, called only from the server through `lib/ai.js`. Prompts live in `lib/prompts.js`.
  - Chat: `ilmu-mini-v3.3`.
  - Speech to text: `ilmu-asr-v4.2`.
  - Text to speech: `ilmu-tts-v2.1`. It supports `ref_audio` voice cloning.
- Database: Supabase, schema in `supabase/schema.sql`, with row level security. Without keys, the app runs in demo mode with `LocalStore` in the browser.
- Run: `npm start`, then open http://localhost:3000.
- Tests: `npm test` for the API, and `tests/e2e.py` (Playwright) for the browser.

## Where things go
| File | Job |
|---|---|
| `public/index.html` | App shell. Every page is a `<section>` that `app.js` shows or hides. |
| `public/js/app.js` | Routing between pages: landing, home, person, film. |
| `public/js/state.js`, `store.js` | Data (people, relations, stories). The same API for local and cloud. |
| `public/js/kin.js` | Relationship maths: generations, implied links, matching names. |
| `public/js/orb.js` (new) | The talk orb call engine, shared by "Start your family" and "Add a story". |
| `public/js/family-setup.js` (new) | The family chat plus the tree check page. |
| `public/js/people.js` | Family home tree and the edit-person sheet. |
| `public/js/path.js` | A person's life path. |
| `public/js/story.js` | Add a story: the call, then the summary check. |
| `public/js/film.js`, `scenes.js` | The film. |
| `public/css/app.css` | All styles. Follow `ilmu/design.md`. |

## Rules
- **One page per task.** Build only what the current `ilmu/NN-*.md` file asks for. Do not restyle or rewrite other pages.
- **Plan first.** Use plan mode, list the files you will touch, then build.
- **Never break what works.** Before finishing, run `npm start` and click through: landing, then home, then a person, then their life path and film. Fix anything you broke.
- **Commit one function at a time.** Use a clear message, e.g. `Add family tree check page`. Never commit `.env`.
- **Secrets stay on the server.** `ILMU_API_KEY` and the Supabase service key are read only in `lib/env.js`. The browser never sees them.
- **Every AI call has a fallback.** If ILMU fails or there is no key, use the simple scripted questions and rule-based guesses, so the demo never dead-ends.
- **Mobile first.** It must work on a 390px wide phone with big tap targets. Test both phone and desktop.
- **Writing:** use plain hyphens only, never en or em dashes. Keep copy warm, short and Malaysian. No emojis in AI replies.
- **Privacy:** never ask for IC numbers, bank details or health details. Show a short note saying so.

## How Rooted talks (applies to every AI prompt)
- It talks **directly to the person, in first person** ("you"), never about them, and never as a grandchild relaying.
- It **greets first** and asks which language they're comfortable with. Then it replies in that language, and follows them if they switch.
- It **mirrors how they mix languages**, Malaysian style. For example:
  - "然后 after that 呢?"
  - "Wah, 那时候 really very susah leh"
  - "Okay okay, can lah"
- Use Malaysian wording: 讲 (not 说), 不懂, 几时, 巴刹, 酱紫. It must never sound like a Mainland or Taiwan TV host.
- **One short spoken reply at a time**: react to one detail with feeling, then ask ONE easy question. No lists.
- **The tone follows age**: a loving cheeky grandchild with elders (60+), a kawan with adults, a buddy with young people.
- **It's kind with sad memories.** It never pushes and never invents facts.
- The full wording is in `chatPrompt` and `familyPrompt` in `prototype/index.html`. Copy those into `lib/prompts.js`.

## Build order
Follow `ilmu/README.md`. It lists the page files in order and the exact prompt to give ILMUcode for each one.
