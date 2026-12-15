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
(degrees), `opacity` (0 to 1), `locked`, `hidden`, `group` (`header` or `footer`) and `link`.

- `link`: where a tap goes in the PDF (`https://...`, `mailto:` or `tel:` only; the server refuses
  anything else). Footers set it for the QR, Instagram and TikTok.
- In reels, `from` and `to` (seconds) say when a layer shows, and `anim` how it comes in
  (`fade`, `rise`, `pop`, `slide`, `type`).

| type | extra fields |
| --- | --- |
| `image` | `src` (a studio file `/api/admin/studio/file/...`, a website photo `/uploads/...`, or a slot `@1` to `@6` that a template fills with the newest photos), `adj` (sliders, see below), `look`, `crop` { zoom, x, y }, `radius`, `shape` (`rect`, `round`, `circle`, `arch`), `border`, `shadow` |
| `text` | `text`, `font` (a font token such as `serif`, `script`, `sans`), `size`, `weight`, `italic`, `color`, `align`, `lh` (line height), `ls` (letter spacing), `upper`, `shadow`, `bgColor`, `pad` |
| `rect`, `ellipse` | `fill`, `stroke`, `sw` (stroke width), `radius` |
| `line` | `stroke`, `sw`, `dash` |
| `logo` | `tone` (`dark` or `light`) |
| `qr` | `text` (what the code opens), `dark`, `light` |
| `icon` | `name` (one of the 21 icons in `StudioRender.ICON_NAMES`), `color` |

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

- `dur`: seconds on screen. A reel is the clips one after another; the templates add up to 10 s.
- `motion`: `in`, `out`, `left`, `right`, `up`, `down`, `none` (slow camera move).
- `trans`: how the clip comes in (`fade`, `cut`, `slide`, `zoom`, `flash`), 0.5 s.
- `vstart`: where a video clip starts, in seconds. A finished video can be one clip (its whole length) and be
  split into shots: each shot is a clip of the same `src` with its own `vstart`, `dur`, `trans: "cut"` and sliders.
- `audio`: `{ "src": "...", "start": 0, "volume": 1, "fade": true }` or `null`.

## The brand kit

Saved once (`PUT /api/admin/studio/kit`), used by headers, footers and new designs:
`handles` { instagram, tiktok, phone }, `links` { instagram, tiktok, website, order },
`theme`, `qr` (what the QR opens), `header`, `footer`, `drive` { folder }.
