# Step 0: Foundation (data, pages, sample family)

Set up the skeleton every page uses. No new visuals yet.

## Pages (one `<section>` each in `public/index.html`, switched by `app.js`)
- `landing` - first screen for a new visitor
- `home` - the family tree
- `person` - one person's life path, with a "Life path / Film" switch at the top
- `film` - full-screen film for one person
- A bottom sheet (`#sheet`) used for: the talk orb, the tree check, the summary check, edit person, and chapter details

Routing:
- With no saved family, open `landing`.
- With a family, open `home`.
- The browser Back button goes from film to person, from person to home, and closes any open sheet.
- Use hash routes: `#/`, `#/home`, `#/p/<personId>`, `#/p/<personId>/film`.

## Data (keep the same shape in LocalStore and CloudStore)
```
family   { id, name: "The Yap family", meId }
person   { id, call: "Ah Ma", name: "Lee Ah Moi", zh: "李亚妹", born: 1948 | null,
           rel: "Grandmother", side: "father's side" | "mother's side" | "",
           gen: -2, talkLang: "Hokkien" | "", photos: {chapterId: url} }
chapter  { id, personId, year | null, approx: bool, today: bool, title, place,
           scene, original, en, ms, summary, people: [names], ask: [questions],
           toldBy, audioUrl | null, createdAt }
```
- `gen` is the generation relative to "me": great-grandparents -3, grandparents -2, parents, aunts and uncles -1, me and siblings and cousins 0, children 1, grandchildren 2.
- Map `rel` to `gen` with one helper (`genOf` in the prototype). The relation list: Grandmother, Grandfather, Great-grandmother, Great-grandfather, Mother, Father, Aunt, Uncle, Sibling, Cousin, Spouse, Child, Niece or nephew, Grandchild.
- `scene` is one of: kampung, school, stall, shophouse, bus, factory, festival, today, generic.
- Relations between people (parent, spouse, sibling) stay in the existing `relations` table and `kin.js`. Keep merge working.

## Sample family (for "See a sample family" and demo mode)
Use `sampleFamily()` from the prototype: Ah Ma (with 6 chapters), Ah Kong, Papa, Auntie Mei and You. Mark it as `sample: true`, so the home page shows "Sample family, made up for the demo" and a "Start my own family" button.

## Done when
- [ ] `npm start` works with no keys. The app opens on landing and uses LocalStore.
- [ ] With Supabase keys set, the same flows save to the cloud.
- [ ] The routes and the Back button work as above, and a refresh keeps you on the same page.
- [ ] The sample family loads with all 5 people and Ah Ma's 6 chapters.
- [ ] Existing tests still pass (`npm test`).
