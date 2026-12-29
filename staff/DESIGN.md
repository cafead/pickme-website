# Pick Me Cafe Staff: design rules

The look is the cafe's: ivory, coffee and gold. The rules below keep it calm. Tokens live in `src/theme.js`, the shared parts in `src/ui.js`. Rules follow Apple's Human Interface Guidelines and Material Design 3 for spacing, alignment and hierarchy.

## Space
- Steps: 4, 8, 12, 16, 24, 32, 48 (`SP.xs` to `SP.xxxl`). No other gaps in new styles.
- Screen edge 16. Inside a card 16. Between cards 12. Between groups 24.
- Anything that can be tapped is at least 40 high, main buttons 48.

## Corners
- `R.sm` 8: boxes to type in, notes, small parts. `R.btn` 10: buttons. `R.card` 14: cards and tiles. `R.sheet` 20: sheets and the dark header. `R.pill`: only filter chips, status tags and counts.

## Words
- Sizes: 24 screen title, 18 to 20 sheet and card title, 16 text, 14 to 15 secondary, 12 smallest.
- Weights: 700 for the screen title and the total, 600 for titles and buttons, 500 for labels, 400 for the rest. Not 800 or 900, no words in capitals.
- Secondary text is `C.muted` (readable in both looks), never lighter.
- Large text (Settings) makes sizes 12 percent bigger, so nothing may have a fixed height that cuts its words.

## Money
- `NUM` (figures of equal width), right-aligned, minus sign for what comes off. The lines of a bill add up to its total.

## Colour: one meaning each
- Red: do something now, or it cannot be undone. Gold: the cafe's own orders and the main button. Blue: online orders. Green: paid, done, on duty. Amber: waiting.
- Never colour alone: there is always a word or an icon with it.
- Night look: use `C.*`; white only on the dark header.

## Cards
- One thing to look at first. One main button; the others are quiet (`line`, `soft`, `bad`).
- An order card has a thin outline in its colour. No thick bar on the side, no card inside a card.
- Shadows are soft (`shadow`).

## Icons
- `<Icon e="🛵" />` from `src/ui.js`: Lucide line icons (ISC licence) from one small font, `assets/icons.ttf`. 20 is the normal size, 16 beside small text, 22 in the bottom bar.
- The emoji is the icon's name in the code, and what shows if the font cannot load.
- A new icon: add its glyph to the font (subset of `lucide-static`'s `lucide.ttf`, all glyphs used so far in `src/icons.js` plus the new code point; drop GSUB, GPOS and GDEF first) and one line to `GLYPH` in `src/icons.js`.
- Emoji stay where they are content: reactions, what people write, the owner's daily greeting.

## Check
- Look at real screens at 360 and 412 wide, day and night, before a build. Keep every `testID` the flows in `tests/staff` use.
