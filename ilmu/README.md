# Building Rooted with ILMUcode, page by page

ILMUcode does best with one page per task. `AGENTS.md` (in the repo root) gives it the big picture every time. Each file below is one task.

## How to run each step
1. Open the repo in ILMUcode. It reads `AGENTS.md` by itself.
2. Turn on **plan mode**. Paste the prompt from the table below.
3. Read its plan. If it touches pages that aren't in this step, tell it to stop and only do this page.
4. Let it build, then run `npm start` and test on desktop **and** at phone width (390px).
5. Check every box in that file's "Done when". If one fails, paste the failing line back: "This is not done yet: ...".
6. Commit, then go to the next step.

For a long step, you can use **Goal mode**: `/goal` plus the prompt. It keeps working until "Done when" is met.
Use `ilmu-glm-5.3` for building. Switch to `ilmu-glm-5.3-flash` only when you attach a screenshot. For example: "make it look like this screenshot of the prototype".

## Order and prompts

| Step | File | Prompt to paste |
|---|---|---|
| 0 | `00-foundation.md` | Read AGENTS.md and ilmu/00-foundation.md. Build only what 00-foundation.md asks. Plan first. |
| 1 | `01-landing.md` | Read AGENTS.md and ilmu/01-landing.md. Build only the landing page. Plan first. |
| 2 | `02-talk-orb.md` | Read AGENTS.md and ilmu/02-talk-orb.md. Build only the shared talk orb. Plan first. |
| 3 | `03-start-your-family.md` | Read AGENTS.md and ilmu/03-start-your-family.md. Build only the family chat and the tree check page, using the orb from step 2. Plan first. |
| 4 | `04-family-home.md` | Read AGENTS.md and ilmu/04-family-home.md. Build only the family home tree and the edit-person sheet. Plan first. |
| 5 | `05-life-path.md` | Read AGENTS.md and ilmu/05-life-path.md. Build only a person's life path page and the chapter sheet. Plan first. |
| 6 | `06-add-a-story.md` | Read AGENTS.md and ilmu/06-add-a-story.md. Build only Add a story: the call and the summary check, using the orb from step 2. Plan first. |
| 7 | `07-film.md` | Read AGENTS.md and ilmu/07-film.md. Build only the film player. Plan first. |
| 8 | `08-voice.md` | Read AGENTS.md and ilmu/08-voice.md. Swap the voice to ILMU ASR and TTS, with barge-in and a cloned voice. Plan first. |
| 9 | `design.md` | Read AGENTS.md and ilmu/design.md. Restyle to match it. Change ONLY the visual design. Check every page after. |

Steps 1, 4, 5 and 7 don't depend on each other, so different people can build them at the same time. Steps 3 and 6 need step 2. Step 8 is the voice teammate's.

## If ILMUcode goes off track
- "Only change files for this page. Undo changes to other files."
- "Open prototype/index.html, find function `<name>`, and copy how it behaves."
- "Run npm start and test it at 390px wide. Tell me what's broken before fixing."
