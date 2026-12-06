# Design: Rooted's look

Restyle any page to match the prototype. Change ONLY the visual design. Keep every feature, piece of text and interaction.

## Feel
A warm, cinematic family archive at night: dark, quiet, golden light, old photos. It should feel like opening a family album by lamplight, not like a dashboard. One glowing thing at a time draws the eye: the orb, the walker or the play button.

## Colour (strict)
- Background `#0e0c0a` (near-black, warm)
- Text `#efe6d6` (warm ivory)
- Secondary text `#a89a86`
- Accent amber `#d9a35b`: primary buttons, kickers, your own card, the walker, other-script names. Use it for nothing else.
- Lines and borders `rgba(239,230,214,.18)`
- Card fill `rgba(255,255,255,.025)`. Inputs `#1a1613`.
- Sky colours on the life path: dawn `#2b2a44`, morning `#9a6a5e`, noon `#b39a76`, afternoon `#c08446`, dusk `#5b3242`, night `#141220`.

## Type (Google Fonts)
- Titles and names: **Cormorant Garamond**, 600 (e.g. "The Life of Ah Ma", "Before the stories are gone.").
- Their own words, and Chinese text: **Noto Serif SC**.
- UI and body: **Inter**, 16px, line height 1.55.
- Kickers: 13px Inter, UPPERCASE, letter spacing .16em, amber (e.g. "YOUR FAMILY", "HERE'S YOUR FAMILY TREE").

## Components
- **Buttons**: pills (fully rounded).
  - Primary: amber fill with dark text, bold.
  - Secondary: a thin line border with ivory text. On hover the border turns amber.
- **Top bar**: floating pills on a blurred dark glass background, fixed at the top, with safe-area padding.
- **Cards**: 22px corner radius, thin border, faint fill, 16px padding. On hover they lift 2px and the border goes amber.
- **Bottom sheet**: slides up from the bottom. It is full height on a phone, and a centred 720px panel on desktop. The background is dimmed and blurred.
- **Orb**: a 180px circle with a radial amber glow.
  - listening: slow breathing glow
  - speaking: pulses with the audio level
  - thinking: a slow swirl
  - analysing: three dots
- **Scenes**: small SVG pictures (kampung, school, stall, shophouse, bus, factory, festival, today) in a sepia, dim style. A photo replaces the picture when there is one.
- **Chips**: small pills with a thin border. The selected one is filled ivory with dark text.

## Motion
- Ease-out over 200-300ms for hover and sheets. The orb and walker animate slowly and calmly.
- Respect `prefers-reduced-motion`: turn off the Ken Burns zoom and the orb pulse.

## Accessibility
- Real buttons, visible focus (amber outline), contrast at least 4.5:1 for text.
- Tap targets at least 44px.
- The orb has an aria-live label that reads its state ("Listening", "Rooted is speaking").

## Keep consistent
- Plain hyphens only, never en or em dashes.
- After restyling, check landing, the family chat, the tree check, home, edit person, life path, chapter sheet, add a story, the summary check and the film, on a 390px phone and on desktop.
