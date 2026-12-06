# Step 1: Landing page

The first screen a new visitor sees. It explains Rooted in 10 seconds and gets them talking.
Reference: `landing()` in `prototype/index.html`.

## Section 1: Hero
- A small kicker: "Rooted · 家史 · an AI family historian"
- Big title: "Before the stories are gone."
- One line: "Just talk. Rooted chats with your family in the language they're comfortable with, listens like a friend, and turns every memory into a chapter of a film the whole family can watch."
- Language chips (display only): Hokkien, 广东话, 华语, Bahasa Melayu, தமிழ், English, "Manglish also can".
- Buttons:
  - **Start your family →** (primary): opens the family chat (step 3).
  - **See a sample family** (secondary): loads the sample family and opens home.
- Background: the life-path road drawn in SVG, from dawn on the left to night on the right, with 4 small scenes along it: kampung house, market stall, bus, today. The later 2 have their lights on.

## Section 2: How it works ("Three steps, no typing needed")
Three cards, each with a big number, a title, a short text and one example line in quotes:
1. **Talk**: "Tap the mic. Rooted greets you first, finds out which language you're comfortable with, then chats with you like a Malaysian kawan: one question at a time."
   Example: "Wah, selling kuih at 5am? So hardworking leh. Which market was this ah?"
2. **Rooted writes it**: "When it has enough, it says goodbye and writes the chapter: the year, the place, their own words, and English and BM translations."
   Example: c. 1961 · Pasar Besar Ipoh · "天还没亮就去卖kuih"
3. **The family keeps it**: "Every person has their own page and life path. Open Ah Ma's page and pass her the phone: Rooted chats with her directly."
   Example: Ah Ma's page · 6 chapters, told by Ah Ma herself

## Section 3: Why ("Most of us never asked")
"Grandparents tell their stories in Hokkien or Cantonese; grandchildren reply in English. Voice notes sit in WhatsApp and nobody replays them. Rooted keeps their real words and makes them understandable to every generation."
Then a second **Start your family →** button.

## Footer
"Built for ILMUcode: Jom Bina. Please leave out IC numbers, bank and health details."

## Done when
- [ ] Both Start buttons open the family chat, and "See a sample family" opens home with the sample.
- [ ] Someone who already has a family skips landing and goes to home. A "What is Rooted?" link on home brings landing back.
- [ ] It reads well at 390px. The hero title wraps nicely and the 3 cards stack.
- [ ] No en or em dashes anywhere.
