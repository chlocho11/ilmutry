# Step 6: Add a story (call + summary check)

The heart of Rooted. On anyone's page, **+ Add a story** opens the talk orb straight away. Rooted talks **directly to that person**, in first person. The family passes the phone to Ah Ma, and Rooted chats with Ah Ma herself.
Reference: `chatPrompt`, `audience`, `arrange`, `prompt`, `confirmView` in `prototype/index.html`.

## Page 1: The story call (talk orb, mode `story`)
- Kicker: "Ah Ma's page · add a story" (or "Your page · add a story").
- If they chose a language before (`person.talkLang`), skip the language question and greet in that language.
- **Tone by age** (from `born`):
  - 60+: a loving, cheeky grandchild. Patient, simple sentences, uses their name often ("Ah Ma ah, ...").
  - 30-59: a friendly kawan at a family makan.
  - Under 30: a buddy, casual and fun.
- **Every reply**: react to one detail with real feeling, then ask ONE easy question. Get when, where, who, what happened and how it felt, without it feeling like a form.
- Slow down for sad memories, and never push. Never ask for IC, bank or health details.
- It stops after 4 to 7 answers, once when, where, who and what are clear. The goodbye thanks them, names one detail it loved, and says it will write their story now.
- Extra context the orb can be opened with:
  - `gap: [1968, 1979]` asks about the untold years.
  - `today: true` asks what they want the younger ones to remember.
  - `story: chapter` adds more to an existing chapter.

## The AI step: write the chapters
`POST /api/ai {task:'arrange', person, transcript, gap?, today?}` returns:
```json
{"chapters":[{"year":1961,"approx":true,"today":false,"title":"Five-cent mornings",
  "place":"Pasar Besar Ipoh","scene":"stall",
  "original":"天还没亮就去卖kuih...","en":"...","ms":"...",
  "summary":"two or three warm sentences","people":["her mother"],
  "ask":["follow-up question 1","follow-up question 2"]}],
 "traits":[{"zh":"勤劳","en":"Hardworking","why":"...","chapter":0}]}
```
- Split the story into 1 to 3 chapters, one per distinct time or event. Never invent facts.
- Estimate the year from ages and the birth year, and set `approx: true` when you do.
- `original` must stay in **their own language and words**, first person, at most 40 words. Then give `en` and `ms` translations.
- Use only their lines as facts. The AI's own questions are not facts.
- With no AI, use the rule-based `guess()` from the prototype and say "Offline mode wrote a simple version."

## Page 2: Check the story (bottom sheet)
- Kicker: "Here's what I wrote". Title: "Ah Ma's story".
- Line: "Check it. Change anything that's not right, then tap OK to save it to the life path."
- One card per chapter:
  - the scene picture
  - editable year (accepts "c. 1961" or "today"), title and place
  - summary
  - their own words in quotes
- Buttons:
  - **OK, save it** (primary): saves the chapters and traits, opens the life path, walks to the new stop and lights it up.
  - **Not yet, talk more**: back to the call with the chat so far.
  - **Discard**: needs a second tap.
- Nothing is saved until OK. Every chapter stays editable later from the chapter sheet (step 5).
- Save `toldBy` as the page owner's name, and save `person.talkLang` for next time.

## Done when
- [ ] On Ah Ma's page: tap + Add a story, and she can tell a story by voice only, until the check page.
- [ ] The AI talks to her as "you", in her language and mix, matching her age.
- [ ] The check page shows editable chapters, and OK puts them on the path in the right year.
- [ ] "Talk more" continues the same conversation.
- [ ] With no AI key, the scripted questions plus `guess()` still produce a chapter.
