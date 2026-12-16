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

## Layers

Every layer has `id`, `type`, `x`, `y`, `w`, `h` (pixels from the top left), and may have `rot`
(degrees), `opacity` (0 to 1), `locked`, `hidden`, `name`, `group` (`header` or `footer`) and `link`.

- `link`: where a tap goes in the PDF (`https://...`, `mailto:` or `tel:` only; the server refuses
  anything else). Footers set it for the QR, Instagram and TikTok.
- In reels, `t0` and `t1` (seconds) say when a layer shows. No `t0` means from the start of the reel; no `t1`
  means to the end of the reel, however long the clips make it. A header or footer has neither, so it stays for the
  whole reel. `anim` says how it comes in: `fade`, `rise`, `drop`, `slide`, `pop`, `zoom`, `type` or `none`. It
  goes out the same way, except at the very start and end of the reel, where it is already there or stays.
- A layer without an `id` is given one when the design opens.

| type | extra fields |
| --- | --- |
| `image` | `src` (a studio file `/api/admin/studio/file/...`, a website photo `/uploads/...`, or a slot `@1` to `@6` that a template fills with the newest photos), `adj` (sliders, see below), `look`, `crop` { zoom, x, y }, `mask` (`rect`, `circle`, `arch`, `pill`), `radius` (rounded corners, `rect` only), `fit` (`cover` or `contain`), `flipX`, `stroke`, `strokeW`, `shadow` |
| `text` | `text` (may hold `{website}`, `{instagram}`, `{phone}`...), `font` (`@display`, `@script`, `@body`, `@serif` or a font name), `size`, `weight`, `italic`, `upper`, `color`, `grad` { c2, angle }, `align`, `valign`, `lh` (line height), `ls` (letter spacing), `shadow`, `bg` (badge colour behind the text), `radius`, `pad`, `stroke`, `strokeW` |
| `rect`, `ellipse` | `fill`, `grad`, `stroke`, `strokeW` (outline width; no outline without it), `dash`, `radius`, `shadow` |
| `line` | `stroke`, `strokeW`, `dash`, `ends` |
| `logo` | `variant` (`mark` or `full`), `color` |
| `qr` | `text` (what the code opens), `dark`, `light` (`none` for see-through), `frame` |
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

## The brand kit

Saved once (`PUT /api/admin/studio/kit`), used by headers, footers and new designs:
`handles` { instagram, tiktok, phone }, `links` { instagram, tiktok, website, order },
`theme`, `qr` (what the QR opens), `header`, `footer`, `drive` { folder }.
