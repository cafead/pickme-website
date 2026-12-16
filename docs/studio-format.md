# Design studio file format, version 1

The design studio (`/admin/studio`, owner only) saves every design, template and downloaded `.json`
file in this shape. The editor page (`public/js/studio.js`), the drawing code
(`public/js/studio-render.js`) and the server (`server/studio.js`) all read it. Anything that makes
these files, such as a separate editor, should write this shape so the studio can open them.

## A design

```json
{
  "v": 1,
  "kind": "photo",
  "w": 1080, "h": 1350,
  "theme": "christmas",
  "bg": "@bg",
  "fx": "none",
  "layers": [ ... ],
  "clips": [ ... ],
  "audio": null,
  "fadeOut": false
}
```

- `v`: format version, always 1 for now.
- `kind`: `photo` (one picture, PDF or PNG/JPEG/WebP) or `reel` (10-second video, 1080x1920 or 4K).
- `w`, `h`: size in pixels. The server keeps them between 64 and 8000.
- `theme`: one of `ivory`, `christmas`, `noel`, `espresso`, `blush`, `minimal`, `newyear`.
- Colours can be `#rrggbb`, `rgba(...)`, or a theme token: `@bg`, `@ink`, `@accent`, `@gold`, `@dark`, `@light`.
- `bg`: page colour (photo) or colour behind clips (reel).
- `fx`: a whole-page effect (`none`, `grain`, `vignette`, `glow`, `snow`).
- `clips`, `audio`, `fadeOut`: reels only.
- `win` (reels): a frame's window `{ x, y, w, h, r }`. When set, every shot is drawn inside that rounded window,
  filling it. `frameOld` keeps the page colour (`bg`, `bgGrad`) from before the frame, so removing the frame
  puts it back.
- `look`: a style for every text not styled by hand: `{ preset, anim }`. `preset` is one of the text looks
  (`classic`, `modern`, `elegant`, `bold`, `slab`, ...) and swaps the theme fonts; `anim` is the entrance used in reels.

## Layers

Every layer has `id`, `type`, `x`, `y`, `w`, `h` (pixels from the top left), and may have `rot`
(degrees), `opacity` (0 to 1), `locked`, `hidden`, `name`, `group` (`header` or `footer`) and `link`.

- `link`: where a tap goes in the PDF (`https://...`, `mailto:` or `tel:` only; the server refuses
  anything else). Footers set it for the QR, Instagram and TikTok.
- In reels, `t0` and `t1` (seconds) say when a layer shows. No `t0` means from the start of the reel; no `t1`
  means to the end of the reel, however long the clips make it. A header or footer has neither, so it stays for the
  whole reel. `anim` says how it comes in: `fade`, `rise`, `drop`, `slide`, `pop`, `zoom`, `type`, `glide` (slowly in from the lower left) or `none`. It
  goes out the same way, except at the very start and end of the reel, where it is already there or stays.
- A layer without an `id` is given one when the design opens.
- `clip` (reels): the id of the shot the item belongs to. Its `t0` and `t1` are then seconds from that shot's start
  (no `t0` = the shot's start, no `t1` = the shot's end), and it leaves before the change into the next shot. If the
  shot is removed, `clip`, `t0` and `t1` are dropped and the item shows for the whole reel.
- `gid`: items with the same `gid` move and resize together as one block (a header or footer gets one when it opens).
- `own: true`: the text was styled by hand, so `look` leaves it alone. `lookBase` remembers the font before a look
  swapped it.
- `part`: `frame` for items that came with a frame; `logo` or `photo` for pieces of a template made from a picture.
  `cut` on such a piece is the box `{ x, y, w, h }` (0 to 1 of the picture) that is cut out of the picture and
  uploaded as the piece's photo.

| type | extra fields |
| --- | --- |
| `image` | `src` (a studio file `/api/admin/studio/file/...`, a website photo `/uploads/...`, or a slot `@1` to `@6` that a template fills with the newest photos), `adj` (sliders, see below), `look`, `crop` { zoom, x, y }, `mask` (`rect`, `circle`, `arch`, `pill`), `radius` (rounded corners, `rect` only), `fit` (`cover` or `contain`), `flipX`, `stroke`, `strokeW`, `shadow` |
| `text` | `text` (may hold `{website}`, `{instagram}`, `{phone}`...), `font` (`@display`, `@script`, `@body`, `@serif` or a font name), `size`, `weight`, `italic`, `upper`, `color`, `grad` { c2, angle }, `align`, `valign`, `lh` (line height), `ls` (letter spacing), `shadow`, `bg` (badge colour behind the text), `radius`, `pad`, `stroke`, `strokeW` |
| `rect`, `ellipse` | `fill`, `grad`, `stroke`, `strokeW` (outline width; no outline without it), `dash`, `radius`, `shadow` |
| `line` | `stroke`, `strokeW`, `dash`, `ends` |
| `logo` | `variant` (`mark` or `full`), `color` |
| `qr` | `text` (what the code opens), `dark`, `light` (`none` for see-through), `frame` |
| `glass` | liquid glass: bends and frosts the picture under it. `radius` (corners; default half the height), `bend` (0 to 100, how much the edges bend the picture), `frost` (0 to 100), `tint` (colour), `plain` (true = plain frosted glass with no bending). A browser that cannot read the canvas back draws the plain glass. Text goes above it in the layer list |
| `icon` | `name` (one of the icons in `StudioRender.ICON_NAMES`), `color`, `bg`, `bgShape` (`circle` or `square`) |

Older files may use `bgColor` (now `bg`), `sw` (now `strokeW`), `shape` on photos (now `mask`; `round` is a
`rect` with a radius), `tone` on logos (now `color`), and `from` / `to` (now `t0` / `t1`). The studio reads them
and turns them into the new names when the design opens; it saves only the new names.

## Photo sliders (`adj`)

All numbers, 0 means unchanged: `exposure`, `brightness`, `contrast`, `highlights`, `shadows`, `whites`,
`blacks`, `warmth`, `tint`, `vibrance`, `saturation`, `clarity`, `sharpen`, `blur`, `fade`, `vignette`,
`grain`. They run on the graphics chip (WebGL2, `public/js/studio-gl.js`) when the browser has it, for photos
and for every frame of a video clip, and on the processor otherwise; both give the same picture. Most run from -100 to 100. `look` names one of the 12 looks in `StudioTemplates.LOOKS`;
the sliders are added on top of it.

## Reel clips

```json
{ "id": "c1", "src": "/api/admin/studio/file/abc.mp4", "type": "video", "dur": 2.5,
  "vstart": 0, "motion": "in", "trans": "fade", "adj": {}, "crop": { "zoom": 1, "x": 0.5, "y": 0.5 } }
```

- `dur`: seconds on screen (at least 0.3). A reel is the clips one after another; its length is their total.
  The templates add up to 10 s.
- `motion`: `in`, `out`, `left`, `right`, `up`, `down`, `none` (slow camera move).
- `trans`: how the clip comes in: `fade`, `slide`, `slideup`, `zoom`, `wipe`, `flash` or `cut`. A change takes 0.5 s
  (less when a clip is very short) and happens in the last part of the clip before, so it ends exactly where the
  new clip starts.
- `vstart`: where a video clip starts, in seconds. A finished video can be one clip (its whole length) and be
  split into shots: each shot is a clip of the same `src` with its own `vstart`, `dur`, `trans: "cut"` and sliders.
- `audio`: `{ "src": "...", "name": "...", "start": 0, "vol": 1 }` or `null`. `vol` runs from 0 to 1.5; the last
  1.2 s fade out. (Older files may say `volume`; it is read as `vol`.)
- `fadeOut`: when true the picture fades to dark in the last 0.6 s.
- `transDur`: how long the change into this clip takes, 0.2 to 1.5 s (0.5 s when absent).
- `type: "color"`: a plain colour shot with `fill` and an optional `grad` { c2, angle }, used by intros and outros.
- `role`: `intro` or `outro` marks the reel's intro (always the first clip) or outro (always the last). The owner's
  saved intros and outros are stored as `parts` beside designs and templates (`cat` `intro` or `outro`).

## The brand kit

Saved once (`PUT /api/admin/studio/kit`), used by headers, footers and new designs:
`handles` { instagram, tiktok, phone }, `links` { instagram, tiktok, website, order },
`theme`, `qr` (what the QR opens), `header`, `footer`, `drive` { folder }.

## Template from a picture

`POST /api/admin/studio/from-picture` takes `{ image, w, h, copy, note }`. `copy` says what is taken from the picture:
`colors` (true/false), `text` (`as` = the same words, `new` = placeholder words, `off`), `logo` (`mine` = the cafe's
logo, `cut` = cut from the picture, `none`), `photos` (`slots` = filled with the newest photos, `cut` = cut from the
picture). `note` is a short wish (at most 300 characters) that is passed on as a quote. Uses only the free Gemini key.

## Ask Claude (switched off)

`POST /api/admin/studio/assistant` takes `{ doc, ask, image? }` and asks Claude (`claude-opus-5-5` by default,
`STUDIO_CLAUDE_MODEL`) for a list of edits, which the server checks and applies before sending the design back:

- `set` { id, field, value }: only listed fields per item type; never `src`, `link` or locked items. Words with a
  link, an address or code are refused.
- `add` { type, ... }: text, shapes, lines, the logo, the QR code and icons only (no pictures).
- `remove` { id }, `order` { id, to: front | back | forward | backward }.
- `clip` { n, field, value } (shot number from 1) and `doc` { field, value } (never the page size).
- At most 40 edits at a time; anything not allowed is listed as skipped. One Undo puts the design back.

It is on only when `ANTHROPIC_API_KEY` is set (the `@anthropic-ai/sdk` package is in package.json). Limits: a monthly
dollar limit (`STUDIO_CLAUDE_MONTHLY_USD`, default 5; every attempt is counted at its own price in
`studio-ai-usage.json`), 15 requests in 10 minutes and 50 a day.

## Round 2 additions (16 Dec 2026)

All optional; designs without them draw as before, except the whole-reel rule below.

- `doc.bgOpacity` (0 to 1): how much the background photo shows. Missing means 1.
- `doc.frameId`, `doc.frameAuto`: the frame block (`gid: 'g-frame'`). While `frameAuto` is true the frame refits round the header and footer whenever they change; dragging the frame sets it to false, and "Fit round header and footer again" sets it back.
- Outro clip `cover: true`: when a frame is on, the outro is drawn over the whole screen (fading in over its change), and frame, header and footer parts end when it starts.
- Whole-reel items (no `clip`, no `t0`, not frame/header/footer) come in with their own animation after the intro and end when the outro starts (`StudioRender.liveTimes`). `doc.wholeEnds: false` keeps the older behaviour (on from the very first frame to the very end).
- Layers tied to a shot (`clip`) can be photos too: "Add a photo on top" puts an image layer on that shot.
- `doc.audio.credit`: the credit line a CC BY track needs; shown in Check with Copy.
- Media: `thumb` (a small JPEG made in the browser, `POST /api/admin/studio/media/:id/thumb`), `lic` for tracks from the free library: `{ src, title, by, lic: cc0|pdm|by, name, licUrl, page, credit }`.
- Free music library (owner only): `GET /api/admin/studio/music/search?q=&mood=` (Openverse, no key; only CC0, public domain and CC BY tracks of 10 s or more from allowed hosts; cached a day in `studio-music-cache.json`; track addresses stay on the server), `GET /api/admin/studio/music/preview/:id`, `POST /api/admin/studio/music/keep/:id` (keeps the track once as studio media with its licence).
- Ask Claude: requests send `ctx` (view, step, chosen shot, play-line time, chosen ids) so "this" and "here" mean where the owner is. New edits: `setMany` (one field on several layers), `set` with field `shot` (tie to shot n, or `""` for the whole reel), `add` with `shot`, `clip` fields `zoom`, `cropX`, `cropY`, `cover`, `doc` fields `bgOpacity`, `lookPreset`, `lookAnim`, and `audio` (`vol`, `start`).
- Step by step now works for photo designs too: Size, Photos, Words, Header and footer, Check (full preview and the downloads).
