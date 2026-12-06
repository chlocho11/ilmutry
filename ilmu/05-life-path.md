# Step 5: A person's page (life path + chapter sheet)

Each person's life, drawn as a road from childhood (dawn) to today (night). Every chapter is a stop.
Reference: `drawPath()`, `more()`, `render()` in `prototype/index.html`. This page is already right in the prototype, so match it closely.

## Top bar (fixed)
- **← Family**: back to home.
- A **Life path | Film** switch.
- **+ Add a story** (amber, primary): opens step 6.
- **Who**: their traits.
- **Tree**: opens home.

## Header
- Kicker: "Your page · 6 chapters", or "Ah Ma's page · 6 chapters".
- Title: "The Life of Ah Ma". Under it, in italics: "Lee Ah Moi · born 1948".

## The path
- A curved road (SVG, catmull-rom through the stops) with dashed lane lines. It scrolls sideways on a phone.
- The sky changes along the road: dawn purple, morning gold, afternoon amber, evening rose, night. A sun or moon sits at the right time of day. There are stars at night.
- **Chapter stop**: a round scene picture, the year ("c. 1961" when estimated), the title, the place. Tap it to open the chapter sheet.
- **Untold years**: any gap of 10 or more years between chapters becomes a dashed empty stop. It shows "1968 - 1979", "Untold years" and a link "Ask about these years", which opens Add a story about those years.
- **Start here** stop when there are no chapters: a big + with "Add the first story" and "Type, paste or speak it".
- **Today** stop at the end: "What they want us to remember" and "Add this chapter", which opens Add a story about today and advice.
- A small glowing walker dot moves to the stop you open. New chapters light up for 2 seconds after saving.
- Bottom line: "Every story you add becomes a stop on this path".

## Chapter sheet (tap a stop)
- "Chapter 3 · c. 1961", the title, the place, the summary.
- **People in this chapter**: chips, or "None yet".
- **Ask Ah Ma next time**: up to 3 follow-up questions from the AI.
- **Add more to this story**: opens the orb with this chapter as context.
- **Edit this chapter**: fields for year (accepts "1961", "c. 1961" or "today"), title, place, summary and their own words. **Save changes** updates the stop and re-sorts the path.
- **Ah Ma's real voice**: attach a voice note (audio file, max 20 MB, e.g. from WhatsApp). The film will play it instead of the AI voice. You can also replace or remove it.
- **A real photo**: replaces the drawn scene with a family photo. You can also remove it.
- **Remove chapter**: needs 2 taps.

## Who (traits)
Character traits drawn from their stories. Each one has Chinese and English and a short "why", and links to the chapter it came from.

## Done when
- [ ] The path shows every chapter in year order, with untold-years stops for gaps of 10+ years and a Today stop.
- [ ] Every stop opens the right chapter sheet, and editing the year moves the stop.
- [ ] Attached audio and photos are saved (Supabase storage, or IndexedDB in demo mode) and survive a refresh.
- [ ] The Life path / Film switch works.
- [ ] Scrolls smoothly sideways at 390px.
