# Step 3: Start your family (family chat + tree check)

A new user builds their family tree just by talking. Then they check it, fix it, and land on the family home.
Reference: `familyPrompt`, `buildFamily`, `familyConfirm` in `prototype/index.html`.

## Page 1: The family chat (talk orb, mode `family`)
- Opened by "Start your family" on landing, or "Start my own family" on the sample home.
- Kicker: "Start your family".
- The AI is a warm Malaysian kawan. It finds out, one easy question at a time:
  1. their name, and what the family calls them
  2. the family name
  3. grandparents on **both sides**: what they call each one (Ah Ma, Ah Kong, Por Por, Gong Gong, Atuk, Nenek, Paati, Thatha...), real names if known, roughly when born, which side
  4. parents, then aunties and uncles
  5. brothers and sisters, plus anyone else they want in the tree (spouse, children, close cousins)
- Birth years are optional: "roughly also can". If they don't know something: "no problem" and move on.
- It stops once it knows at least them, their parents and their grandparents, or when they say that's all. The goodbye says it will draw the family tree now so they can check it.
- Scripted fallback questions (no AI):
  1. "Hello! Jom build your family tree together. First ah, what is your name, and what does the family call you?"
  2. "Nice to meet you! What is the family name ah?"
  3. "Okay okay. Now your grandparents: what do you call them, both sides? Can tell me their names also if you know."
  4. "Then your parents? And any aunties or uncles?"
  5. "Got brothers or sisters? Anyone else you want in the tree?"

## The AI step: build the tree
`POST /api/ai {task:'build-family', transcript}` returns:
```json
{"family":"The Yap family","me":{"name":"Yap Qiao Yan","call":"Tess"},
 "people":[{"call":"Ah Ma","name":"Lee Ah Moi","zh":"李亚妹","born":1948,"rel":"Grandmother","side":"father's side"}]}
```
- Use only what they said. Never invent people. Leave the user out of `people`.
- If the AI fails, guess from the words: Ah Ma, Ah Kong, Por Por, Papa, Mama, Uncle..., Auntie..., Kor Kor, Jie Jie.

## Page 2: Check your family tree (bottom sheet)
- Kicker: "Here's your family tree". Title: "Got anything wrong?"
- Line: "Fix names, change who's who, remove or add people. You can still change all this later."
- A **Family name** field.
- People grouped by generation, oldest first: Great-grandparents, Grandparents, "Parents, aunts and uncles", Your generation, Children, Grandchildren.
- **Your generation** always starts with a "This is you · your own page" row: your name and what the family calls you.
- Each person is an editable card with:
  - what you call them
  - real name
  - relation (a dropdown; changing it moves the card to its new generation)
  - other-script name (Chinese or Tamil)
  - born
  - side (shown as text)
  - a **Remove** button
- **+ Add someone** adds an empty card.
- Buttons:
  - **OK, create our family** (primary): saves everything and opens home.
  - **Talk more**: goes back to the call with the chat so far.

## Done when
- [ ] From landing, the whole flow can be done by voice alone, with no typing, until the check page.
- [ ] After "OK, create our family", home shows every person in the right generation, and "You" is marked "Your page".
- [ ] Changing a relation on the check page moves the card to the right generation.
- [ ] With no AI key, the scripted questions and the word guesses still produce a tree.
- [ ] Works at 390px: cards stack, and the inputs are big enough to tap.
