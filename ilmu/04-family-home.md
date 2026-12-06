# Step 4: Family home (the tree) + edit person

The family's main page. Everyone has a card. Tap a card to open that person's page.
Reference: `home()`, `editPerson()` in `prototype/index.html`.

## Section 1: Header
- Kicker: "Your family", or "Sample family · made up for the demo".
- Title: the family name, e.g. "The Yap family".
- Line: "Everyone has their own page and life path. Tap anyone's page to watch their story. To add one, open their page and pass them the phone: Rooted chats with them directly, in their own language."

## Section 2: The tree, by generation
- One row per generation, oldest at the top. Each row has a small label: Great-grandparents, Grandparents, "Parents, aunts and uncles", Your generation, Children.
- A thin vertical line joins the rows.
- **Person card**:
  - a round face: the scene of their latest chapter, or their first initial if they have none
  - what you call them, in large text
  - side (father's or mother's)
  - other-script name, in amber
  - real name and year born
  - a pill showing "3 stories"
- **Your own card** has an amber border and shows "Your page".
- A small **✎** button at the top right of every card opens the edit sheet. Tapping the rest of the card opens their page.
- Two cards per row on a phone. On desktop, cards are 190px wide and centred.
- **+ Add a family member** under the tree opens the edit sheet, empty.

## Section 3: Latest stories
The 6 newest chapters across the family, newest first. Each shows a small scene, the title, then "Ah Ma's page · c. 1961 · told by Ah Ma". Tap one to open that chapter on that person's life path.

## Footer
- "What is Rooted?" opens landing.
- Sample family only: **Start my own family** (opens the family chat) and **Reset the sample**.

## Edit person sheet
- Title: "Edit Ah Ma", or "Edit your details".
- Fields:
  - what you call them (for you: "Your name")
  - real name (for you: "What the family calls you")
  - born
  - other script
  - "They are your..." relation dropdown (hidden for you)
- **Save**: updates the card and moves it to the right generation.
- **Remove Ah Ma**: needs a second tap to confirm. If they have stories, the second tap warns: "Tap again: deletes 6 stories too".

## Done when
- [ ] Every person appears once, in the right generation, and your card is marked.
- [ ] ✎ edits work, including changing a relation, which moves the card.
- [ ] Remove needs 2 taps and warns about stories.
- [ ] Add a family member works and the new person appears in the right row.
- [ ] Latest stories open the right chapter.
- [ ] Looks right at 390px and on desktop.
