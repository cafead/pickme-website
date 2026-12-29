# Pick Me Cafe app: design rules

The numbers live in `src/theme.js` (`C`, `S`, `R`, `T`, `NUM`), the shared pieces in `src/ui.js`, the icons in `src/icons.js`. Use those; do not type new sizes into a screen.

## Colour
- Ivory page (`bg`), slightly lighter cards (`card`), brown titles, dark ink for text, `muted` for the second line.
- Dark gold (`goldDark`) means "press this" or "chosen": one main button a screen. Pale gold (`goldSoft`) is for tags and pressed rows.
- Green is done or open, red is a problem or closed. A colour never stands alone: there is always a word or an icon with it.

## Spacing
- Only 4, 8, 12, 16, 24, 32, 48 (`S.xs` to `S.huge`). Page edge 16, sheet edge 20.
- Things that belong together sit closer (4 to 8) than two groups (24). Text never touches the edge of its card (12 at least).
- A row that slides sideways runs to the edge of the screen.

## Corners
- By size: inputs, buttons and choices 8, photos in cards 12, cards 14, sheets 20 (top only).
- Something inside a card: the card's corner minus the space between them.
- Full pills only for the menu's filter chips and for status tags. Round only for photos of food and people, badges and switches.

## Type
- `T.page` 28 serif, once a screen. `T.section` 22 serif. `T.head` 16 for the name of a card or row. `T.body` 15. `T.small` 13. `T.label` 13 above a group of choices. 12 is the smallest, for tags and ids.
- One thing in each section is the loudest. If the name is bold, the line under it is not.
- Prices, totals, times and counts use `NUM` so the digits line up.

## Cards, lines and shadows
- A card holds one thing. No card inside a card: use a thin line or space.
- A border or a shadow, not both. Shadows are soft and only for things that float (order bar, sheets).

## Icons
- Lucide, one line weight, 20 (14 only for a tick inside a tag). `<Icon name="…" />`; no emoji as icons.
- To add one: put it in the font `assets/icons.ttf` and in the map in `src/icons.js`, with an emoji for the moment before the font is there.

## Touch and reading aloud
- Everything that can be pressed is at least 44 by 44, has `accessibilityRole` and a label that says what it does.
- Labels and `testID`s are used by the test flows in `tests/customer/flows`: change both together.
- Check every change at 360 and 412 wide.

## Words
- Short and plain: say what happens ("Book a table", "Add to order"), "rider" not "driver", the wheel is "Pick Me wheel" and only "Santa's magical wheel" while the Christmas look is on.
