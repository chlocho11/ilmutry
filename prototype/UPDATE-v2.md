# Rooted · 家史 — v2 update

**This file adds to `README.md`. It does not replace it.** Build everything in the README first, then apply this update on top. Where this file and the README disagree, this file wins.

**Hackathon focus: one complete pathway.** Build this path end to end first and make it polished. Everything else can stay simpler:

> **See a sample family → The Lim family book → family tree → Ah Ma's life path (1945 to today) → her film, in her real voice → "+ Add a story" → continue her unfinished conversation, or start a new one.**

What v2 adds:

1. **Family books.** "See a sample family" opens a bookshelf of the family books the user belongs to. The sample has **one book, the Lim family**. Tapping it opens the family.
2. **A structured family tree.** Inside a book, the family is drawn as a real branching tree: couples side by side, children branching down from each couple.
3. **Original voice (原文).** In the film, choosing 原文 plays the person's **real recorded voice**. In the sample, **Ah Ma's 9 chapters** play her recorded voice.
4. **Ah Ma's life in Malaysian history.** Her life path runs from her birth in 1945, as the Japanese occupation ended, through the Emergency, Merdeka, market life, marriage, moving to KL, the 1997 crisis and the MCO, to her advice today.
5. **Conversation memory: continue or start new.** Every call either **continues the last unfinished conversation** or **starts a new one**. Rooted remembers earlier conversations and saved stories, never asks the same thing twice, and its questions always grow out of what the person is saying. Uses the new companion prompt in `prompts/rooted-companion.md`.

Files in this update pack:

| File | What it is |
|---|---|
| `UPDATE-v2.md` | This document |
| `sample-family.json` | The exact sample data: one book (the Lim family), 15 people, 23 stories with English and BM translations (9 of them Ah Ma's), and Ah Ma's unfinished conversation |
| `prompts/rooted-companion.md` | The new system prompt for every story call (replaces the story-chat follow-up prompt) |
| `images/` | Screenshots of the reference prototype, showing how each screen should look |

Keep the existing look: near-black background `#0e0c0a`, warm ivory text `#efe6d6`, muted text `#a89a86`, amber accent `#d9a35b`, thin lines `rgba(239,230,214,.18)`. Fonts: Cormorant Garamond for titles, Noto Serif SC for people's own words and Chinese names, and Inter for the interface. The screenshots were taken without web fonts loaded, so their titles show a fallback serif. Use the real fonts.

---

## 1. Family books (bookshelf)

![Landing page](images/01-landing.jpg)

### Flow

```
Landing ──"See a sample family"──▶ Bookshelf ──tap a book──▶ Family tree (that book)
        ──"Start your family"───▶ (sign in / set up) ──▶ Bookshelf
Family tree ──"← Books"──▶ Bookshelf
Person page ──"← Family"──▶ Family tree
```

- A **book** is a family, the same thing as a family in the README with its own invite code and members. One user can belong to **several books**, for example Papa's side and Mama's side, and each appears as its own book.
- The **bookshelf** lists every book the signed-in user belongs to. In demo mode it shows **one** sample book, **the Lim family**, for the sample user Jia Hui, next to the "+ New family book" tile.

### Bookshelf screen

![Bookshelf](images/02-bookshelf.png)

- Title: **"{user name}'s family books"**. Above it, a small amber label: "Sample · made up for the demo" in demo mode, otherwise "Rooted · 家史".
- One line of help: *Every family you belong to has its own book. Tap a book to open its family tree.*
- Each book is drawn as a **book cover**, portrait 3:4, about 220 px wide (two per row on phones):
  - A cover colour per book, as a gradient from that colour to near-black. A darker strip on the left edge with a thin amber line suggests the spine. Corners are 5 px on the spine side and 14 px on the other.
  - In the top half, a faded sepia scene from the eldest person's first story.
  - At the bottom: the Chinese surname title in Noto Serif SC (amber, e.g. 林家), the book title in Cormorant (e.g. "The Lim family"), a thin amber rule, then "15 people · 20 stories".
  - Hover or focus lifts the book slightly and tilts it by 1°.
  - Under the cover: "You are **Jia Hui** in this book".
- The last tile is a dashed empty cover, **"+ New family book"**. It starts the existing family setup chat and makes a new book.
- At the bottom: "What is Rooted?" (back to landing) and, in demo mode, "Reset the sample".

### Data

- Add a book title in Chinese (`zh`, optional) and a cover colour (`cover_colour`) to each family.
- The sample uses `#5e2c26` (Lim). New books cycle through `#5e2c26, #1f3a4a, #3d3a1e, #3a2448, #24402f`.
- In each book, the signed-in user is linked to **one** person: their own card in that tree.

---

## 2. Structured family tree

The family tree screen draws the book's people as a **branching tree**, not rows by generation.

**The Lim family**, the sample book:

![Lim family tree](images/03-tree-lim.png)

What the tree shows:
- **Top:** Ah Ma and Ah Kong, the root couple.
- **Middle:** their four children as couples, each in its own branch colour: Papa and Mama, Auntie Mei and Uncle Chong, Uncle Wei and Auntie Hui Min, Auntie Lin and Uncle Tan.
- **Bottom:** the grandchildren, each under their parents: Jia Hui and Xin Yi, Cousin Jia Yi, Cousin Kai Xuan, Cousin Ethan.

### How the tree is built

Every person in a book has at most **one parent link** (`childOf`, pointing to one parent) and at most **one spouse link** (`marriedTo`). Using the kinship logic from the README, a child of Ah Ma is also Ah Kong's child, so one parent link is enough to place someone.

1. **Couples are one node.** A person and their spouse sit side by side, joined by a short 16 px horizontal line in the branch colour.
2. **Children hang from the couple.** A child is drawn under the couple whether their parent link points to the husband or the wife. Children are sorted by birth year, oldest on the left.
3. **Married-in spouses** have no parent of their own in this book, like Mama in the Lim book. They appear only beside their partner, never as a separate root.
   - If both spouses have parents in the same book, show the person on their own branch, with a small italic line under the card: "married to {name}".
4. **Roots** are people with no parent in the book who are not married in, and who are either the eldest generation or have children. Several roots, such as both sets of grandparents, sit side by side.
5. **Branch colours.** Each child of a root couple starts a branch in its own colour, and everything below it keeps that colour: lines, knots and the ring around the card's picture. Colours in order: `#d9a35b, #7fb8a6, #d08a9c, #97a6e0, #b8c46a, #e39a6f`.
6. **"Not on a branch yet."** Anyone who can't be placed, such as a cousin whose parent isn't known yet, goes in a separate row under the tree. A note says to tap ✎ and choose whose child they are.
7. **Guard against loops.** Track which people are already drawn and skip them, so bad data can't loop forever.

```
function node(person):
    mark person as drawn
    spouse = person.marriedTo
    showSpouseBeside = spouse exists AND not drawn AND spouse has no parent in this book
    kids = people whose childOf is person or spouse, not drawn, sorted by birth year
    return <li> [card(person)] [knot + card(spouse) if showSpouseBeside]
                 [ "married to X" if spouse exists and not beside ]
                 <ul> node(kid) for each kid </ul>   (each kid of a root gets the next branch colour)
           </li>

roots  = people with no parent in book, not married-in, and (eldest generation OR has children)
tree   = for each root not yet drawn: <ul> node(root) </ul>
loose  = everyone not drawn  →  "Not on a branch yet" row
```

### Drawing the lines (pure CSS, no library)

Use nested `<ul><li>` with pseudo-element connectors. The tree inside a horizontal scroller is centred when the screen opens.

```css
.tree{display:flex;gap:48px;justify-content:center;width:max-content;min-width:100%}
.tree ul{position:relative;display:flex;justify-content:center;padding:26px 0 0;margin:0}
.tree>ul{padding-top:0}
.tree li{list-style:none;position:relative;padding:26px 7px 0;display:flex;flex-direction:column;align-items:center}
.tree>ul>li{padding-top:0}
.tree li::before,.tree li::after{content:"";position:absolute;top:0;right:50%;width:50%;height:26px;
  border-top:2px solid var(--br,rgba(239,230,214,.3))}
.tree li::after{right:auto;left:50%;border-left:2px solid var(--br,rgba(239,230,214,.3))}
.tree li:only-child::before,.tree li:only-child::after{display:none}
.tree li:only-child{padding-top:0}
.tree li:first-child::before,.tree li:last-child::after{border:0}
.tree li:last-child::before{border-right:2px solid var(--br,rgba(239,230,214,.3));border-radius:0 12px 0 0}
.tree li:first-child::after{border-radius:12px 0 0 0}
.tree ul ul::before{content:"";position:absolute;top:0;left:50%;height:26px;
  border-left:2px solid var(--br,rgba(239,230,214,.3))}
.tree>ul>li::before,.tree>ul>li::after{display:none}
```

Set `style="--br:<branch colour>"` on each child `<li>` of a root couple. Everything under it inherits the colour.

### Person cards in the tree

- Width 130 px (120 px on phones), rounded 18 px, thin border, almost-transparent fill.
- Contents, top to bottom:
  - a round picture: the scene of their latest story, or their first initial
  - the name they're called by (Cormorant, 19 px)
  - their Chinese name in amber
  - full name and birth year in small muted text
  - a pill showing "1 story" or "6 stories"
- A small ✎ button in the top-right corner edits the person. The edit screen also has **"Child of"** and **"Married to"** dropdowns.
- The signed-in user's own card has an amber border, a soft glow and an amber "Your page" tab on top.
- A small 🔗 in the top-left means the person has their own account in this family.
- Tapping a card opens that person's life path.

### Under the tree

- **"+ Add a family member"**: name, Chinese name, birth year, relation, **Child of** and **Married to**.
- **Latest stories**: the six most recent stories across the book, newest first. Each row shows a small round scene, the title, and "{name}'s page · {year} · told by {who}".
- On phones the tree is wider than the screen. It scrolls sideways, starts centred, and shows a hint: "Swipe sideways to see the whole tree".

### Sample data

`sample-family.json` holds the Lim family book exactly as in the screenshots. Load it into the demo store from the README.

- Each person carries `childOf`, `marriedTo` and `user`. `relationToJiaHui` is the relation as seen from the sample user.
- Every person has at least one story, with `original`, `en`, `ms`, `summary`, `people`, `followUps`, `toldBy` and `scene`.
- Story ids are unique.
- `scene` is one of the README's scenes: `kampung, school, stall, shophouse, bus, factory, festival, today, generic`.

---

## 3. Ah Ma's life path: the demo story

Ah Ma (Tan Siew Lan 陈秀兰, born 1945 in Ipoh) is the heart of the demo. Her 9 chapters mix **everyday life** with the **big events Malaysians lived through**, told in her own words in Malaysian Mandarin, with English and BM translations:

| # | Year | Chapter | What happens |
|---|---|---|---|
| 1 | 1945 | Born as the Japanese left | Born just as the Japanese occupation ends; the family lives on ubi kayu |
| 2 | 1951 | Barbed wire around the new village | The Emergency: resettled into a fenced New Village, police checks, rice controlled |
| 3 | 1957 | Shouting Merdeka at the coffee shop | Merdeka: hearing Tunku shout "Merdeka!" seven times on a kopitiam radio |
| 4 | 1962 | Kuih at the morning market | Daily life: up before dawn to sell kuih at five cents each |
| 5 | 1968 | Meeting Ah Kong | Ah Kong buys kuih for thirty days before daring to speak |
| 6 | 1980 | Two bags and three children | Moving to Kuala Lumpur by bus; one shared room in Pudu |
| 7 | 1997 | Back to the market | The 1997 crisis: Ah Kong's business nearly closes, she sells kuih again |
| 8 | 2020 | Seeing their faces again | The MCO: Jia Hui teaches her to video call; she cries seeing her grandchildren |
| 9 | Today | What she wants us to remember | Her advice: work hard, and be grateful |

![Ah Ma's life path](images/05-life-path.jpg)

- The road's sky goes from dawn (her childhood) to night (her later years).
- Gaps of 10 years or more become **"Untold years"** stops (1968 to 1980, 1980 to 1997, 1997 to 2020). Tapping one starts a new conversation about those years. That's a good live-demo moment.

![Later on Ah Ma's path, with untold years](images/05b-life-path-later.jpg)

Her chapters are in `sample-family.json` under the person with id `sample`. They link to the rest of the family: Ah Kong's own chapter tells the thirty-days story from his side, and Jia Hui's MCO chapter matches Ah Ma's video-call chapter.

---

## 4. Original voice (原文)

![Film with 原文 selected](images/06-film-original.jpg)

The film already has a language switch: **EN · BM · 原文**. In v2 the switch also chooses **what you hear**, not just the subtitles:

| Switch | Subtitles | Sound |
|---|---|---|
| **原文** (original) | Their own words only, in their language | **Their real recorded voice** for that chapter. If there is no recording yet, ILMU TTS reads the original words, and the note under the player says "No recording yet · AI voice reading {name}'s words". |
| **EN** | Their own words with the English translation under them | ILMU TTS reads the **English** translation |
| **BM** | Their own words with the BM translation under them | ILMU TTS reads the **BM** translation |

- **原文 is the default** when a chapter has a real recording. Otherwise EN is the default.
- When a real recording plays:
  - The waveform follows the audio's real progress, and the timer shows its real length.
  - The note under the player says **"Playing {name}'s real voice"**.
  - Play continues chapter after chapter, then the credits, as before.
- Switching language in the middle of a chapter stops the sound and restarts the chapter in the new mode.

### Where real recordings come from (in priority order)

1. **Kept from the story chat.** The README's story chat and elder mode already keep the microphone recording. Save the person's turns as the chapter's recording when the chapter is saved. Store it in the private `media` bucket.
2. **Attached later.** On the chapter's "More ⋯" panel, add **"Attach their real voice"**, which accepts any audio file, such as a WhatsApp voice note. It replaces the current recording, and "Remove recording" goes back to AI voice. The review screen after a story chat also offers "Attach a voice note" on each new chapter.
3. **Sample voices for the demo**: Ah Ma's 9 recordings, added as files (below).

### Sample voices: adding your own recordings

The sample family plays **real voices** that the owner records.

- **Folder:** `public/sample-voices/`
- **File name:** the story id plus `.mp3`, e.g. `public/sample-voices/am4.mp3`. In `sample-family.json`, each story that has a real voice gives its `voiceFile` as `sample-voices/{id}.mp3`.
- **Rule:** if the file exists, the demo store sets that story's recording to it, and 原文 plays it. If it doesn't exist, fall back to AI voice. A missing file must never show an error.
- **Formats:**
  - Store as MP3, mono, 64 to 96 kbps, under 1 MB each.
  - If the owner sends M4A, OPUS (WhatsApp) or WAV, convert it first, e.g. `ffmpeg -i in.opus -ac 1 -b:a 80k am4.mp3`.
  - Trim silence at both ends.
- **For the AI builder:** when the owner sends you voice files, ask which story id each one is if the name doesn't say. Convert them to MP3, put them in `public/sample-voices/` with the right names, and check that 原文 plays them in the film.

**Only Ah Ma has real voices.** One person (whoever voices Ah Ma) records all 9 of her chapters. Everyone else in the Lim family keeps the AI voice. In `sample-family.json` only Ah Ma's stories have a `voiceFile`; for everyone else it is `null`, so don't look for a file.

- **1 voice, 9 recordings,** named `am1` to `am9`. If time is short, record `am2`, `am3`, `am4` and `am9` first.
- Read slowly and warmly, like an elderly auntie telling a story, in Malaysian Mandarin. About 10 to 20 seconds each.

| File | Year | Chapter | Read this aloud | Meaning |
|---|---|---|---|---|
| `am1` | 1945 | Born as the Japanese left | 我妈妈讲，我出世那年，日本兵刚刚走。家里没有米，天天吃 ubi kayu，吃到怕。可是她讲，至少不用再躲了。 | My mother said that the year I was born, the Japanese soldiers had just left. There was no rice, so we ate tapioca every day until we were sick of it. But she said at least we didn't have to hide anymore. |
| `am2` | 1951 | Barbed wire around the new village | 打 Emergency 的时候，政府把我们全部搬进新村，四周围都是铁线网。早上出门，马打要检查，连米都不可以多带，怕拿去给山里的人。 | During the Emergency, the government moved all of us into a new village with barbed wire all around. Every morning the police checked us at the gate. We couldn't even carry extra rice, in case it went to the people in the jungle. |
| `am3` | 1957 | Shouting Merdeka at the coffee shop | 独立那天，大家挤在咖啡店听收音机。东姑喊 "Merdeka!" 七次，我们也跟着喊，喊到喉咙都哑了。 | On Independence Day, everyone crowded into the coffee shop to listen to the radio. Tunku shouted "Merdeka!" seven times, and we shouted along until our throats went hoarse. |
| `am4` | 1962 | Kuih at the morning market | 天还没亮就起身做 kuih，一块卖五分钱。全部卖完，才可以回家。 | I got up before dawn to make kuih, five cents a piece. Only when everything was sold could I go home. |
| `am5` | 1968 | Meeting Ah Kong | 你阿公每天来买 kuih，买到第三十天，才敢跟我讲话。 | Your Ah Kong came to buy kuih every day. Only on the thirtieth day did he dare to speak to me. |
| `am6` | 1980 | Two bags and three children | 我们坐巴士来吉隆坡，只带了两个箱子，还有三个孩子。第一间屋子在 Pudu，跟别人分租一个房间。 | We came to Kuala Lumpur by bus with only two bags and three children. Our first home was in Pudu: one room, shared with another family. |
| `am7` | 1997 | Back to the market | 九七年经济很坏，钱一下子不值钱。你阿公的生意差点关门，我又回去巴刹卖 kuih，一样天还没亮就起身。 | In 1997 the economy was very bad and money suddenly lost its value. Your Ah Kong's business nearly closed, so I went back to the market to sell kuih, up before dawn just like before. |
| `am8` | 2020 | Seeing their faces again | MCO 的时候，不可以去看孙子。佳慧教我用手机 video call，我看到他们的脸，就哭了。 | During the MCO I couldn't visit my grandchildren. Jia Hui taught me to video call on my phone. When I saw their faces, I cried. |
| `am9` | Today | What she wants us to remember | 我这一世没读多少书，但是我的孩子个个都比我好。做人要勤劳，也要懂得感恩。 | I didn't get much schooling in my life, but every one of my children turned out better than me. Work hard, and never forget to be grateful. |

---

## 5. Conversation memory: continue or start new

Every story call (Story Chat and Elder Mode) now belongs to a **conversation** that Rooted remembers. When someone starts a call for a person, they choose:

- **Continue** the last conversation that isn't finished yet, picking up exactly where it stopped, or
- **Start a new conversation** about something else.

Everything else about the call stays the same: voice like a phone call (or typing), live captions, pause detection, ILMU replies spoken aloud, the recording kept for the film. Rooted's questions still come from **what the person is saying**, never from a fixed list.

### The choice before the call

![Continue or start new](images/07-continue-or-new.png)

"+ Add a story" on a person's page opens a short sheet titled **"Carry on, or something new?"**:

1. **Continue "{title or topic}"**: the most recent **unfinished** conversation for this person, as a highlighted amber card. Below the title: when it was ("last talked 3 days ago").
   - If none is unfinished, offer the most recently saved story instead ("add more to it").
   - If the person has never talked with Rooted, skip the sheet and start the first conversation.
2. **Start a new story**: a plain card.
3. **Or continue another one**: up to 3 older unfinished conversations. Hidden in Elder Mode, which shows only the two big buttons.

The call starts straight from that tap, so the microphone can open at once.

### A continued call

![A continued call](images/08-continued-call.png)

- The earlier turns appear first, dimmed, under a **"Last time"** divider. A **"Today"** divider follows.
- Rooted speaks first. In one short line it recalls a **specific detail** from where they stopped, then asks one natural next question.
- Nothing already said in that conversation, or in saved stories, is asked again.
- If the person says they'd rather talk about something else, Rooted follows: the call simply becomes a new conversation.
- When saved, a continued conversation **updates its chapter** (rewritten with everything said, earlier and today) instead of creating a duplicate.
  - The new recording is **added to** the chapter's recordings, and 原文 plays the clips in order.
  - If the talk clearly moves to a different time or event, that part becomes a new chapter.

### What "unfinished" means

Store each call as a conversation:

```
conversations: id, family_id, person_id, chapter_id (null until saved),
               status ('open' | 'saved'), title, summary,
               turns jsonb [{role, text, at}], unfinished_topics text[],
               recording_paths text[], started_at, updated_at
```

It uses the same row-level security as the other tables: only family members can read or write it.

- A conversation is **open** (unfinished) when the call ended before saving:
  - they hung up
  - they chose "keep it for later"
  - the connection dropped
  - Rooted noted topics they opened but didn't tell (`unfinished_topics`)
- It becomes **saved** once its chapter is saved. A saved conversation can still be continued, and saving it again updates the same chapter.
- After every call, run one short **wrap-up** AI request on the transcript. It returns a 6-word `title`, a one-line `summary` and the `unfinished_topics`. These feed the sheet above and the next call's context.

### Ending and saving

Rooted wraps up as the prompt says: it reflects on one detail, asks if anything should be added or corrected, then asks **save now or keep for later**.

- **Save** → the existing review screen (chapters, translations, attach voice note) → saved.
- **Keep for later** → the conversation stays open and shows first under "Continue" next time.
- **Elder Mode** keeps it to one question spoken aloud: "Shall I save this for the family?" A yes saves it, marked "to check". "Not yet" keeps it open.
- Never say "saved" until the save has actually succeeded.

### What the AI receives each turn

Use `prompts/rooted-companion.md` as the system prompt. Before each request, fill in its **Session context** block:

| Field | What to put in |
|---|---|
| `session_mode` | `first` if this storyteller has no conversations yet, otherwise `continue` or `new`, from the button tapped |
| `storyteller` | preferred name, family call name, approximate age, hometown, preferred language |
| `speaking_with_elder_mode` | true when Elder Mode is on |
| `continue_conversation` | when continuing: its title, summary and earlier turns, each marked `(earlier)` |
| `previous_conversations` | the last 3 conversations with this storyteller: date, summary, saved or not |
| `unfinished_topics` | open topics, newest first |
| `saved_memories` | saved chapters for this storyteller: year, title, one-line summary (at most 20) |
| `family_people` | names and relations from this family book |
| `conversation_so_far` | this call's turns |

Keep it short: summaries, not whole transcripts, except for `continue_conversation`. The AI returns JSON with `reply`, `ready_to_wrap_up`, `wants_to_stop`, `save_choice` and `unfinished_topics`. Speak `reply` and use the flags to drive the wrap-up and saving above.

### Sample data

So the demo can show "Continue" straight away, `sample-family.json` includes **one open conversation for Ah Ma** (`conversations[0]`): "Back to the market" (1997), last talked 3 days ago. She was in the middle of a story about a rainy day at the market and stopped: 「卖 kuih lapis 和 seri muka。有一天下大雨，我……」. Its `unfinishedTopics` are the rainy day and which kuih sold best.

Continuing it should open with something like: "Ah Ma，上次你讲到「有一天下大雨，我……」，后来怎样了？" (Ah Ma, last time you got to "one day it rained heavily, I…". What happened next?)

---

## 6. Optional extras seen in the reference prototype

These are in the reference prototype but not required for v2. Build them only if time allows:

- **Accounts for elders.** On a person's page without an account: "Create a user for Ah Ma" or "Link an existing user". With an account: "Switch to Ah Ma" to pass the phone over, which switches elder mode on by itself.
- **Malaysian expressions glossary.** The companion prompt's language section already covers this. Optionally, also give the arranging and translation prompts a longer glossary, so translations keep the meaning of Manglish, Malay and Malaysian Chinese words, not the literal words.

---

## Done when

- [ ] "See a sample family" opens the bookshelf with **one book**, the Lim family, saying "You are Jia Hui in this book", next to "+ New family book".
- [ ] Tapping a book opens its tree, which matches the screenshots:
  - Ah Ma and Ah Kong as the root couple, with four coloured branches
  - each child beside their spouse
  - the grandchildren under the right couple
- [ ] Mama, Uncle Chong, Auntie Hui Min and Uncle Tan are married-in: each appears only beside their spouse, never as a separate root.
- [ ] "+ Add a family member" with Child of and Married to puts the new person on the right branch straight away. Anyone without a parent appears under "Not on a branch yet".
- [ ] The tree scrolls sideways on a 390 px phone, starts centred, and nothing overlaps.
- [ ] In the film, 原文 plays the real recording when there is one, and EN or BM read the translations aloud. A story with no recording falls back to AI voice with no error.
- [ ] Ah Ma's life path shows 9 stops from 1945 to Today, with "Untold years" stops at 1968–1980, 1980–1997 and 1997–2020.
- [ ] Dropping `am4.mp3` into `public/sample-voices/` makes Ah Ma's "Kuih at the morning market" play that voice under 原文. Stories of anyone other than Ah Ma never look for a file and use the AI voice.
- [ ] Pressing play on Ah Ma's film with 原文 plays all 9 recordings in order, 1945 to Today, then the credits.
- [ ] A voice note attached in "More ⋯" plays under 原文 after reloading the page, and other family members hear it too, through the private bucket.
- [ ] "+ Add a story" on Ah Ma's page shows **Continue "Back to the market"** (last talked 3 days ago) and **Start a new story**. Elder Mode shows only those two big buttons.
- [ ] Continuing shows the earlier turns under "Last time". Rooted opens by picking up the rainy-day moment where Ah Ma stopped, and asks one question that follows from it, never a question already answered.
- [ ] Starting new never repeats a saved story. If the person mentions something linked to a saved story, Rooted connects it naturally.
- [ ] Hanging up before saving leaves the conversation **open**, and it is the first "Continue" option next time.
- [ ] Saving a continued conversation updates the same chapter, with no duplicate, and 原文 plays the old and new recordings in order.
- [ ] Rooted never says "saved" before the save succeeds. In Elder Mode it asks "Shall I save this for the family?" out loud.
