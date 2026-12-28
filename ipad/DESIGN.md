# Pick Me Owner: how this app is built and how it should look

An iPad app for one person, Arpana, who owns the cafe. She is not technical. Real native screens (Expo, plain JavaScript); only the two 3D cafes are the website's own pages. Read this before every screen, and look at the finished screen again with it afterwards.

## What it should feel like
A calm, expensive tool: white and gold, a serif only for a page's title and her quote, thin lines, a lot of air, one gold button per page. Apple's guide for iPad comes first (important things at the top left; groups made by space and thin lines, not boxes in boxes; few pop-ups; more details only when asked for). For figures: small grey label, big figure, small caption. A page answers its question in the first screenful, then offers more.

## Rules
1. **Never type a colour, size or space.** Use `useC()`, `S`, `R`, `T` (src/core/theme.js) and the kit (src/ui). 4-point steps only.
2. **Both looks.** Light and dark, always through `useC()`. No `#fff` anywhere (only over a photo).
3. **Three widths.** Landscape 1180 (content is about 936 wide), portrait 820 (about 748), and half a screen 590 or less. Small windows (Slide Over) go down to 320: under 560 the list becomes a bar at the bottom, and rare buttons go behind the dots. Panels never open while another one closes (`core/layer.js` waits); before printing from a panel put it away with `useAside()`. `useNav().width` or the `Columns` / `Grid` pieces decide; nothing runs off the side. Landscape list pages: list at the left, the chosen thing at the right. Portrait: the list, then a page (`push`).
4. **44 points** for everything that is pressed. Every button that is only a picture has a `label`. Text grows with the iPad's text size: no fixed heights around words.
5. **Words.** Plain English, full words, no jargon, no em-dashes, no emoji. Buttons say what they do ("Add the expense", never "OK" or "Submit"). A fault says what happened and what to do next, never blames her. Money is `rs()`, dates come from src/core/format.js (Nepal time, Nepali date where people need it). "Rider", not "driver". "Received", not "Accepted".
6. **Four states** for every list: loading (`Load` shows grey shapes), empty (`Empty`, with the next step), fault (`Load` does it), and offline (the last figures stay, `Screen live={…}` says how old they are).
7. **Colour has one meaning:** gold = cafe / chosen, green = fine / paid, red = needs action or takes something away, amber = watch, blue = online or information. Never colour alone: the word says it too. Graph colours come from `C.series`, in order.
8. **Ask before what cannot be taken back** (`ask(title, text, yes)`), and only then. Cancelling a bill, deleting, refunds, sending to customers.
9. **Motion** explains something or is not there. Only `transform` and `opacity`, under 300 ms, ease-out, nothing for tabs, sections and typing. Cards rise once when a page opens (`Rise`, not in long lists). Things she drags use springs and keep the finger's speed. `useReducedMotion` is respected.
10. **Touch:** `Press` and `Btn` give the feedback. A light tick for steps, a success buzz when money or an order is done (`core/haptic`).
11. **Icons:** Lucide, from src/ui/icons.js; another one: `import X from 'lucide-react-native/icons/<name>'` in your own folder.
12. **Forms:** a visible label on each box, the right keyboard, few boxes, the likely answer filled in, the fault under its own box, one clear button. Short jobs in a `Sheet`, long ones on a page. A half-written form is not lost by a tap beside it.

## Dipendra's design guidelines (28 Dec 2026, word for word)
They go before anything above where the two differ. Every page is checked against each one, with real screenshots, in the test rounds.

1. Corner Radius and Shapes
   1. Use different corner radii for components of different sizes
   2. Adjust inner corner radii based on the outer corner radius and spacing
   3. Don't make all buttons and tags pill-shaped
   4. Keep the corner radius consistent for components of the same type

2. Spacing and White Space
   5. Prioritize the following pixel spacings: 4, 8, 12, 16, 24, 32, 48
   6. Spacing within a group should be smaller than spacing between groups
   7. Text must not sit flush against card edges
   8. Avoid large areas of pointless white space

3. Alignment and Layout
   9. Strictly align headings, body text, icons, and buttons
   10. Standardize icon size, stroke weight, and text spacing
   11. Use indentation to distinguish menu levels
   12. Don't make all content into cards of the same size

4. Typography and Information Hierarchy
   13. Every section needs a clear visual focal point
   14. Avoid bolding all text at once
   15. Secondary text should be de-emphasized but still clearly readable
   16. Highlight key numbers and align numbers consistently

5. Color and Decoration
   17. Don't default to blue-purple gradients and glow effects
   18. Don't give every icon a colored background
   19. Reduce nested cards and redundant borders
   20. Keep shadows soft and natural; avoid heavy shadows
   21. Don't rely on color alone to distinguish different states

6. Product Identity
   22. Avoid cookie-cutter homepage design templates
   23. Choose a design style based on the product's purpose
   24. Use real content; don't make up data and features
   25. Keep the brand, typography, and interaction style consistent

Finally, before delivery, you must open a browser and take actual screenshots on a computer, tablet, and phone.

Check each item for corner radius, spacing, alignment, visual focal points, decoration, information density, color, multi-screen adaptation and product identity.

Fix any issues you find and take new screenshots to check again. Don't just check the code and tell me it's done.

(In this app the screens are: iPad Air sideways 1180 x 820, upright 820 x 1180 and half a screen 590 x 820, light and dark. Made-up figures only in the test cafe.)

## Pieces (src/ui, all from `'../../ui'`)
`Txt t="title|hero|figure|head|body|strong|small|tiny" c="ink|soft|faint|goldText|ok|bad|warn"`, `Press`, `Btn kind="main|plain|quiet|bad" small icon busy`, `IconBtn icon label`, `Card`, `Section title note action onAction right bleed`, `Line`, `Columns left right`, `Grid min even`, `Rise n`, `Pill text tone`, `Badge n`, `Row icon|image title sub value right onPress last` (an icon stands without a box; `tone` colours it only when it says something), `Pic uri size round`, `Field` (all TextInput props), `SearchBox`, `Seg` (2 to 5 choices), `Chips` (filters, `many`), `Toggle`, `Stepper`, `Sheet open onClose title action onAction typed` (it asks before typed words are lost; `typed` when something else was changed), `ask`, `toast`, `act(run, 'Saved')`, `Notice title text tone action onAction` (one line that must be read), `Dim` (white paper and designs, softer in the dark), `Empty` (`quiet` when the header already has its button), `Filters value onChange set onClear` with `FilterGroup label` (one row: search and a filter button that opens a panel; use it instead of several rows of chips), `MoreBtn items` (the iPad's small menu for what is done rarely), `PhotoButtons` (the same words under every photo), `Bone`, `Bones`, `Load of={live}`, `Screen title note back actions live scroll wide narrow` (`narrow`: one form or one list of facts; under 900 points more than two word-buttons in `actions` fold into More by themselves).
Graphs: `Count`, `SalesCurve`, `Bars`, `DayBars`, `HourBars`, `Spark`, `Split`, `Level`, `Gauge`. Read the comments above each in the code.

## Data
- `const live = useLive('/api/desk/orders', 8)`: keeps the answer on the iPad, asks again every 8 seconds only while the page is in front, shares one request between pages. `live.data | error | offline | at | reload()`.
- Changes: `await act(() => post('/api/…', body), 'Saved')`, then `refresh('/api/…')`. To show it at once: `change(path, fn)` first.
- `core/api.js` get, post, put, patch, del, upload. The server's own sentence is in `error.message`, the kind in `error.code`.
- Website content: `core/content.js` (`useContent`, `saveContent(edit, note)`). Photos: `core/photo.js`. Calls, WhatsApp, AirPrint, PDF, sharing: `core/out.js`. Tasks written offline: `core/outbox.js`.
- The server is the website's (`server/`). What staff may do is checked there, not here. The website's pages (`public/js/admin.js`, `bill.js`), the staff app (`staff/src`) and the customers' app (`app/src`) show how each route is used: same rules, nothing left out.
- Parts only this app has are in `server/owner/`.

## A new part (also how to add one later)
1. `src/modules/<id>/index.js`: `{ id, name, hint, group, icon, screens: { main, … }, useCount? }`. `useCount` gives the number beside its name (a small hook over `useLive`).
2. A screen is `function Name({ params, push, back }) { return <Screen title=… back={back} live={…}>…</Screen>; }`. `push('page', { id })` opens the part's next page; `useNav().go('orders', 'order', { id })` opens another part.
3. One line in `src/modules/index.js`. It then appears in the list and on the homepage.
Each card fetches its own data, so pages stay independent and quick. Files stay small: one page or idea per file.

## Looking at it
```
sh tests/ipad/start.sh 3111                     a made-up cafe with orders, bills, stock, chats (login: password test-pass-123)
sh tests/ipad/build.sh 4000 3111                builds the app for a browser and serves it on 4000 with that cafe behind it
node tests/ipad/look.js /tmp/shots orders orders/order?{"id":"…"} --full [--dark] [--size=820x1180] [--do=script.js]
```
`look.js` prints every console error and refused request; the goal is "no errors". A browser is not an iPad: haptics, Face ID / Touch ID, camera, AirPrint and the 3D pages are checked in the simulator and on the iPad.

## The dark version (the post Dipendra chose, 28 Dec 2026)
Black with a dark green tint; what is closer is lighter (page, card, box in a card, panel over the page); the side list darker than the page; soft green and red; words at about 90% white and one step thinner; photos a little dimmer; a thin light upper edge on cards; the colour of the day's photo behind the homepage's heading. All of it lives in `core/theme.js` and `ui/kit.js`: a part only uses `C.*`, `<Txt>` and `<Words>`.
