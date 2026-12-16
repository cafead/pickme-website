/*
 * Design studio, drawing (15 Dec 2026). Draws a design ("doc", see docs/studio-format.md) on a canvas:
 * photos with their adjustments, text, shapes, icons, the logo, QR codes, and for reels the clips, moves,
 * transitions, text timings and snow or sparkle. The same code draws the screen preview and the full-size export.
 * window.StudioRender = { THEMES, FONTS, color, font, load*, adjust, renderDoc, renderReel, reelLength, ... }
 */
(function () {
  'use strict';

  /* ---------- themes: colour and font tokens ("@ink", "@display") ---------- */
  const THEMES = {
    ivory:     { name: 'Ivory and gold', bg: '#FBF6EE', surface: '#FFFDF9', ink: '#3B2A1A', muted: '#6F5B48', accent: '#8C6A2E', gold: '#C4A265', red: '#A3242B', green: '#2F5D3A', light: '#FFFDF9', dark: '#2B1D14' },
    christmas: { name: 'Christmas red and green', bg: '#F7F0E4', surface: '#FFFBF4', ink: '#3A1F1A', muted: '#6E4E3F', accent: '#A3242B', gold: '#C9A24B', red: '#B3262E', green: '#1F4D32', light: '#FFFBF4', dark: '#24120F' },
    noel:      { name: 'Christmas Eve night', bg: '#0F1B2D', surface: '#162640', ink: '#F6EBD5', muted: '#C9B48E', accent: '#D9B25F', gold: '#E2C27A', red: '#C7363E', green: '#2E6B47', light: '#F6EBD5', dark: '#08111D' },
    espresso:  { name: 'Espresso', bg: '#2B1D14', surface: '#3A2819', ink: '#F3E6D2', muted: '#CDB79A', accent: '#C4A265', gold: '#D8B877', red: '#B5463A', green: '#5E7B52', light: '#F3E6D2', dark: '#1A110B' },
    blush:     { name: 'Blush cake shop', bg: '#F8ECE8', surface: '#FFF8F5', ink: '#4A2A2A', muted: '#80605C', accent: '#B76E79', gold: '#C9A27E', red: '#B44A57', green: '#6C8B6A', light: '#FFF8F5', dark: '#2E1A1A' },
    minimal:   { name: 'Clean white', bg: '#FFFFFF', surface: '#F6F4F0', ink: '#1E1E1E', muted: '#666059', accent: '#8C6A2E', gold: '#C4A265', red: '#B3262E', green: '#2F5D3A', light: '#FFFFFF', dark: '#111111' },
    newyear:   { name: 'New Year night', bg: '#0B0B12', surface: '#16161F', ink: '#F5F0E6', muted: '#BDB4A2', accent: '#D4AF37', gold: '#E9CB6B', red: '#C2384A', green: '#3E7D5C', light: '#F5F0E6', dark: '#050508' },
  };
  const FONT_TOKENS = { display: 'Marcellus', script: 'Allura', body: 'Jost', serif: 'Cormorant Garamond' };
  const FONTS = ['Marcellus', 'Allura', 'Jost', 'Cormorant Garamond', 'Playfair Display', 'Cinzel', 'DM Serif Display', 'Montserrat', 'Oswald', 'Josefin Sans', 'Lato', 'Bitter', 'Arvo', 'Roboto Slab', 'Alfa Slab One', 'Rokkitt', 'Zilla Slab', 'Josefin Slab'];
  function theme(doc) { return THEMES[(doc && doc.theme) || 'ivory'] || THEMES.ivory; }
  function color(v, doc, fallback) {
    if (!v) return fallback || 'transparent';
    if (typeof v === 'string' && v[0] === '@') return theme(doc)[v.slice(1)] || fallback || '#000';
    return v;
  }
  function fontName(v) { return v && v[0] === '@' ? FONT_TOKENS[v.slice(1)] || 'Jost' : v || 'Jost'; }
  const fontsReady = {};
  async function loadFont(name, weight, italic) {
    const key = `${name}|${weight || 400}|${italic ? 'i' : 'n'}`;
    if (!fontsReady[key]) fontsReady[key] = document.fonts.load(`${italic ? 'italic ' : ''}${weight || 400} 40px "${name}"`).catch(() => null);
    return fontsReady[key];
  }
  // Text placeholders filled from the brand kit: {website} {instagram} {tiktok} {phone} {facebook}.
  function fillText(s, kit) {
    const k = (kit && kit.handles) || {};
    return String(s == null ? '' : s).replace(/\{(\w+)\}/g, (m, n) => (k[n] != null ? k[n] : m));
  }

  /* ---------- pictures ---------- */
  const imgCache = new Map();
  function loadImage(src) {
    if (!src) return Promise.resolve(null);
    if (imgCache.has(src)) return imgCache.get(src);
    const p = new Promise((resolve) => {
      const im = new Image();
      im.decoding = 'async';
      // Round 2: decode before first use, so the first draw does not stall the page.
      im.onload = () => (im.decode ? im.decode().catch(() => {}).then(() => resolve(im)) : resolve(im));
      im.onerror = () => resolve(null);
      im.src = src;
    });
    imgCache.set(src, p);
    p.then((im) => { if (!im) imgCache.delete(src); });
    return p;
  }
  const loaded = new Map(); // src -> HTMLImageElement, filled by preload(), read while drawing
  const videos = new Map(); // src -> HTMLVideoElement
  function getVideo(src) {
    let v = videos.get(src);
    if (!v) {
      v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
      v.src = src;
      videos.set(src, v);
    }
    return v;
  }
  function videoReady(v) {
    if (v.readyState >= 2) return Promise.resolve(v);
    return new Promise((resolve) => {
      const done = () => { v.removeEventListener('loadeddata', done); v.removeEventListener('error', done); resolve(v); };
      v.addEventListener('loadeddata', done); v.addEventListener('error', done);
      setTimeout(done, 15000);
    });
  }
  function seekVideo(v, t) {
    return new Promise((resolve) => {
      const tt = Math.max(0, Math.min((v.duration || 0) - 0.04, t));
      if (Math.abs(v.currentTime - tt) < 0.002 && v.readyState >= 2) return resolve();
      const done = () => { v.removeEventListener('seeked', done); resolve(); };
      v.addEventListener('seeked', done);
      v.currentTime = tt;
      setTimeout(done, 3000);
    });
  }
  // The logo as a picture in any colour (the SVG has one fill colour).
  const svgText = {};
  async function logoImage(variant, col) {
    const file = variant === 'full' ? '/img/pickme-logo.svg' : '/img/pickme-mark.svg';
    const key = `logo:${file}:${col}`;
    if (loaded.has(key)) return loaded.get(key);
    if (!svgText[file]) svgText[file] = fetch(file).then((r) => r.text()).catch(() => '');
    const txt = (await svgText[file]).replace(/fill="#[0-9a-fA-F]{3,8}"/g, `fill="${col}"`);
    const im = await loadImage(URL.createObjectURL(new Blob([txt], { type: 'image/svg+xml' })));
    loaded.set(key, im);
    return im;
  }
  async function qrImage(text, dark, light) {
    const key = `qr:${text}:${dark}:${light}`;
    if (loaded.has(key)) return loaded.get(key);
    let svg = '';
    try { const r = await fetch(`/api/admin/qr?text=${encodeURIComponent(text)}`, { credentials: 'same-origin' }); if (r.ok) svg = await r.text(); } catch { /* none */ }
    if (!svg) return null;
    svg = svg.replace(/#2B2118/gi, dark || '#2B2118').replace(/#ffffff/gi, light === 'none' ? 'none' : (light || '#ffffff'));
    if (!/width=/.test(svg.slice(0, 200))) svg = svg.replace('<svg ', '<svg width="600" height="600" ');
    const im = await loadImage(URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })));
    loaded.set(key, im);
    return im;
  }
  // Load everything a design needs before it is drawn. resolve(src) turns "@1" placeholders into real pictures.
  async function preload(doc, opts) {
    const jobs = [];
    const fonts = new Set();
    const add = (src) => { if (src && !loaded.has(src)) jobs.push(loadImage(src).then((im) => { if (im) loaded.set(src, im); })); };
    const res = (opts && opts.resolve) || ((s) => s);
    for (const l of doc.layers || []) {
      if (l.type === 'image') add(res(l.src));
      if (l.type === 'text') fonts.add(`${fontName(l.font)}|${l.weight || 400}|${l.italic ? 1 : 0}`);
      if (l.type === 'logo') jobs.push(logoImage(l.variant, color(l.color, doc, '#AF8701')));
      if (l.type === 'qr' && l.text) jobs.push(qrImage(fillText(l.text, opts && opts.kit), color(l.dark, doc, '#2B2118'), l.light === 'none' ? 'none' : color(l.light, doc, '#ffffff')));
    }
    if (doc.bgImage) add(res(doc.bgImage));
    for (const c of doc.clips || []) {
      const s = res(c.src);
      if (c.type === 'video') jobs.push(videoReady(getVideo(s)));
      else add(s);
    }
    for (const f of fonts) { const [n, w, i] = f.split('|'); jobs.push(loadFont(n, w, i === '1')); }
    await Promise.all(jobs);
  }

  /* ---------- photo adjustments ---------- */
  const ADJ_KEYS = ['exposure', 'brightness', 'contrast', 'highlights', 'shadows', 'whites', 'blacks', 'saturation', 'vibrance', 'warmth', 'tint', 'fade', 'clarity', 'sharpen', 'blur', 'vignette', 'grain'];
  const hasAdj = (a) => a && ADJ_KEYS.some((k) => Number(a[k]));
  function clamp(v) { return v < 0 ? 0 : v > 255 ? 255 : v; }
  // One look-up table for the tone sliders (exposure, brightness, contrast, highlights, shadows, whites, blacks, fade).
  function toneLut(a) {
    const lut = new Uint8ClampedArray(256);
    const ex = Math.pow(2, (Number(a.exposure) || 0) / 50);
    const br = (Number(a.brightness) || 0) / 100;
    const ct = (Number(a.contrast) || 0) / 100;
    const hi = (Number(a.highlights) || 0) / 100;
    const sh = (Number(a.shadows) || 0) / 100;
    const wh = (Number(a.whites) || 0) / 100;
    const bl = (Number(a.blacks) || 0) / 100;
    const fd = (Number(a.fade) || 0) / 100;
    for (let i = 0; i < 256; i++) {
      let v = i / 255;
      { const lin = v * ex; v = lin <= 0.8 ? lin : 0.8 + 0.2 * (1 - Math.exp(-(lin - 0.8) / 0.2)); } // exposure, soft shoulder
      if (br) v = br > 0 ? 1 - Math.pow(1 - v, 1 + br * 1.4) : Math.pow(v, 1 - br * 1.4); // gentle brightness curve
      if (ct) { const k = Math.tan((ct * 0.9 + 1) * Math.PI / 4); v = (v - 0.5) * k + 0.5; }
      if (sh) v += sh * 0.5 * Math.pow(1 - v, 3) * (v < 0.6 ? 1 : 0.4);
      if (hi) v += hi * 0.5 * Math.pow(v, 3) * (v > 0.4 ? 1 : 0.4);
      if (wh) v += wh * 0.25 * Math.pow(Math.max(0, v), 6);
      if (bl) v += bl * 0.25 * Math.pow(Math.max(0, 1 - v), 6);
      if (fd > 0) v = v * (1 - fd * 0.35) + fd * 0.12;
      lut[i] = clamp(Math.round(v * 255));
    }
    return lut;
  }
  // Box blur on RGBA bytes (3 passes come close to a Gaussian). Returns a new array.
  function boxBlur(src, w, h, r) {
    r = Math.max(1, Math.round(r));
    const a = new Uint8ClampedArray(src);
    const b = new Uint8ClampedArray(src.length);
    const pass = (from, to, horiz) => {
      const len = horiz ? w : h, lines = horiz ? h : w;
      const div = r * 2 + 1;
      for (let line = 0; line < lines; line++) {
        for (let c = 0; c < 4; c++) {
          let sum = 0;
          const idx = (i) => { const j = i < 0 ? 0 : i >= len ? len - 1 : i; return (horiz ? (line * w + j) : (j * w + line)) * 4 + c; };
          for (let i = -r; i <= r; i++) sum += from[idx(i)];
          for (let i = 0; i < len; i++) {
            to[idx(i)] = sum / div;
            sum += from[idx(i + r + 1)] - from[idx(i - r)];
          }
        }
      }
    };
    for (let k = 0; k < 3; k++) { pass(a, b, true); pass(b, a, false); }
    return a;
  }
  const procCache = new Map();
  const frameCache = new Map();
  // Round 2: a 2048 px copy of a big photo, used when it is drawn small (the preview, lists). It is used only where it
  // still has at least as many pixels as the drawing needs, so exports keep the full original sharpness.
  const smallCopies = new WeakMap();
  function smallOf(img) {
    if (!img || img.videoWidth || !(img instanceof HTMLImageElement)) return null;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    if (Math.max(iw, ih) <= 2600) return null;
    let c = smallCopies.get(img);
    if (!c) {
      const k = 2048 / Math.max(iw, ih);
      c = document.createElement('canvas');
      c.width = Math.round(iw * k); c.height = Math.round(ih * k);
      const x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, 0, 0, c.width, c.height);
      smallCopies.set(img, c);
    }
    return c;
  }
  // Draws `src` (cropped to the box's shape) into a new canvas of w x h with every adjustment applied.
  // crop: { zoom (1 = cover), x, y (0..1 = which part shows) }, fit 'cover' | 'contain'.
  function processed(img, w, h, adj, crop, fit, flipX, key) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    // Video frames ('frame:<clip>' keys) reuse one canvas per clip instead of caching every frame.
    const frame = key && key.startsWith('frame:');
    if (frame) key = null;
    const ck = key && `${key}|${w}x${h}|${JSON.stringify(adj || {})}|${JSON.stringify(crop || {})}|${fit}|${flipX ? 1 : 0}`;
    if (ck && procCache.has(ck)) return procCache.get(ck);
    let cv;
    if (frame) {
      const fk = `${arguments[7]}|${w}x${h}`;
      cv = frameCache.get(fk);
      if (!cv) { cv = document.createElement('canvas'); frameCache.set(fk, cv); if (frameCache.size > 12) frameCache.delete(frameCache.keys().next().value); }
    } else cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const gpu = hasAdj(adj) && window.StudioGL && window.StudioGL.ok(w, h);
    const ctx = cv.getContext('2d', { willReadFrequently: hasAdj(adj) && !gpu });
    ctx.imageSmoothingQuality = 'high';
    let iw = img.videoWidth || img.naturalWidth || img.width, ih = img.videoHeight || img.naturalHeight || img.height;
    if (iw && ih) {
      const z = Math.max(0.3, Number(crop && crop.zoom) || 1);
      let s = fit === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
      s *= z;
      if (s < 0.5) {
        const sm = smallOf(img);
        if (sm && iw * s <= sm.width) { s *= iw / sm.width; img = sm; iw = sm.width; ih = sm.height; }
      }
      const dw = iw * s, dh = ih * s;
      const cx = crop && crop.x != null ? Number(crop.x) : 0.5, cy = crop && crop.y != null ? Number(crop.y) : 0.5;
      const dx = (w - dw) * cx, dy = (h - dh) * cy;
      if (flipX) { ctx.translate(w, 0); ctx.scale(-1, 1); }
      ctx.drawImage(img, flipX ? w - dx - dw : dx, dy, dw, dh);
      if (flipX) ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (hasAdj(adj) && !(gpu && window.StudioGL.apply(cv, adj, toneLut))) applyAdj(ctx, w, h, adj);
    if (ck) {
      procCache.set(ck, cv);
      if (procCache.size > 60) procCache.delete(procCache.keys().next().value);
    }
    return cv;
  }
  function applyAdj(ctx, w, h, a) {
    const id = ctx.getImageData(0, 0, w, h);
    let d = id.data;
    const scale = Math.max(w, h) / 1080;
    const blur = Number(a.blur) || 0;
    if (blur > 0) d.set(boxBlur(d, w, h, blur * scale * 0.6));
    const clar = Number(a.clarity) || 0, shp = Number(a.sharpen) || 0;
    if (clar || shp > 0) {
      // Unsharp mask: clarity with a wide radius (local contrast), sharpen with a small one.
      for (const [amt, rad] of [[clar / 100 * 0.6, 18 * scale], [shp / 100 * 1.2, 1.2 * scale]]) {
        if (!amt) continue;
        const bl = boxBlur(d, w, h, rad);
        for (let i = 0; i < d.length; i += 4) {
          d[i] = clamp(d[i] + (d[i] - bl[i]) * amt);
          d[i + 1] = clamp(d[i + 1] + (d[i + 1] - bl[i + 1]) * amt);
          d[i + 2] = clamp(d[i + 2] + (d[i + 2] - bl[i + 2]) * amt);
        }
      }
    }
    const lut = toneLut(a);
    const sat = (Number(a.saturation) || 0) / 100, vib = (Number(a.vibrance) || 0) / 100;
    const warm = (Number(a.warmth) || 0) / 100, tint = (Number(a.tint) || 0) / 100;
    const rM = 1 + warm * 0.12 + tint * 0.04, gM = 1 - tint * 0.08, bM = 1 - warm * 0.14 + tint * 0.04;
    for (let i = 0; i < d.length; i += 4) {
      let r = lut[d[i]] * rM, g = lut[d[i + 1]] * gM, b = lut[d[i + 2]] * bM;
      if (sat || vib) {
        const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        const cur = mx ? (mx - mn) / mx : 0;
        const k = 1 + sat + vib * (1 - cur) * 1.2;
        r = l + (r - l) * k; g = l + (g - l) * k; b = l + (b - l) * k;
      }
      d[i] = clamp(r); d[i + 1] = clamp(g); d[i + 2] = clamp(b);
    }
    ctx.putImageData(id, 0, 0);
    const vig = Number(a.vignette) || 0;
    if (vig) {
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) / 2);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, vig > 0 ? `rgba(20,12,6,${Math.min(0.85, vig / 100 * 0.8)})` : `rgba(255,252,245,${Math.min(0.85, -vig / 100 * 0.8)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    const grain = Number(a.grain) || 0;
    if (grain > 0) {
      const gi = ctx.getImageData(0, 0, w, h); const gd = gi.data;
      let seed = 1234567;
      for (let i = 0; i < gd.length; i += 4) {
        seed = (seed * 16807) % 2147483647;
        const n = ((seed / 2147483647) - 0.5) * grain * 0.9;
        gd[i] = clamp(gd[i] + n); gd[i + 1] = clamp(gd[i + 1] + n); gd[i + 2] = clamp(gd[i + 2] + n);
      }
      ctx.putImageData(gi, 0, 0);
    }
  }
  // Quick look for moving video frames (the full pipeline is used for photos): the browser's own filter.
  function cssFilter(a) {
    if (!a) return 'none';
    const f = [];
    const ex = Math.pow(2, (Number(a.exposure) || 0) / 50) * (1 + (Number(a.brightness) || 0) / 250);
    if (ex !== 1) f.push(`brightness(${ex.toFixed(3)})`);
    if (a.contrast) f.push(`contrast(${(1 + a.contrast / 120).toFixed(3)})`);
    const s = 1 + ((Number(a.saturation) || 0) + (Number(a.vibrance) || 0) * 0.6) / 100;
    if (s !== 1) f.push(`saturate(${s.toFixed(3)})`);
    if (a.warmth > 0) f.push(`sepia(${(a.warmth / 400).toFixed(3)})`);
    if (a.blur) f.push(`blur(${(a.blur / 4).toFixed(1)}px)`);
    return f.length ? f.join(' ') : 'none';
  }

  /* ---------- small drawing helpers ---------- */
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(Number(r) || 0, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function shapePath(ctx, l, w, h) {
    const m = l.mask || 'rect';
    if (m === 'circle') { ctx.beginPath(); ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.closePath(); return; }
    if (m === 'arch') { ctx.beginPath(); const r = w / 2; ctx.moveTo(0, h); ctx.lineTo(0, Math.min(r, h)); ctx.arc(r, Math.min(r, h), r, Math.PI, 0); ctx.lineTo(w, h); ctx.closePath(); return; }
    if (m === 'pill') { roundRect(ctx, 0, 0, w, h, Math.min(w, h) / 2); return; }
    roundRect(ctx, 0, 0, w, h, l.radius || 0);
  }
  function fillStyle(ctx, doc, fill, grad, w, h) {
    if (!grad || !grad.c2) return color(fill, doc, 'transparent');
    const ang = ((Number(grad.angle) || 90) - 90) * Math.PI / 180;
    const cx = w / 2, cy = h / 2, len = (Math.abs(w * Math.cos(ang)) + Math.abs(h * Math.sin(ang))) / 2;
    const g = ctx.createLinearGradient(cx - Math.cos(ang) * len, cy - Math.sin(ang) * len, cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
    g.addColorStop(0, color(fill, doc));
    if (grad.mid) g.addColorStop(0.5, color(grad.mid, doc));
    g.addColorStop(1, color(grad.c2, doc));
    return g;
  }

  /* ---------- icons, drawn in a 24 x 24 box ---------- */
  const P = (d) => { try { return new Path2D(d); } catch { return null; } };
  const ICONS = {
    tiktok: { fill: P('M16.1 3c.3 2.4 1.8 4 4.2 4.3v3.3c-1.6.1-3-.4-4.2-1.2v6.3a5.7 5.7 0 1 1-5.7-5.7l.9.1v3.4a2.4 2.4 0 1 0 1.5 2.2V3h3.3z') },
    facebook: { fill: P('M14 8.2h3V4.6h-3.1c-2.6 0-4.1 1.6-4.1 4.2V11H7.4v3.6h2.4V21h3.7v-6.4h2.9l.5-3.6h-3.4V9c0-.5.3-.8.5-.8z') },
    phone: { fill: P('M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1l-2.3 2.2z') },
    pin: { fill: P('M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.6a2.6 2.6 0 1 1 0-5.2 2.6 2.6 0 0 1 0 5.2z') },
    star: { fill: P('M12 2.2l3 6.2 6.8 1-4.9 4.8 1.2 6.8L12 17.8 5.9 21l1.2-6.8-4.9-4.8 6.8-1z') },
    heart: { fill: P('M12 20.6s-7.4-4.5-9.4-9C1.2 8.4 3.2 5 6.6 5c2.2 0 3.6 1.3 4.4 2.6h2c.8-1.3 2.2-2.6 4.4-2.6 3.4 0 5.4 3.4 4 6.6-2 4.5-9.4 9-9.4 9z') },
    sparkle: { fill: P('M12 1.5c.7 5.2 2.8 7.3 8 8-5.2.7-7.3 2.8-8 8-.7-5.2-2.8-7.3-8-8 5.2-.7 7.3-2.8 8-8zM19.5 15.5c.3 2 1.1 2.8 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.2 2.7-1 3-3z') },
    coffee: { fill: P('M4 8h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8zm12 1.5h1.5a2.5 2.5 0 0 1 0 5H16v-1.8h1.5a.7.7 0 0 0 0-1.4H16V9.5zM3 20.3h14v1.4H3zM8.5 2.5c1 1 1 2 0 3s-1 2 0 3h-1.4c-1-1-1-2 0-3s1-2 0-3h1.4zm3.5 0c1 1 1 2 0 3s-1 2 0 3h-1.4c-1-1-1-2 0-3s1-2 0-3H12z') },
    cake: { fill: P('M11.3 2.5h1.4v3h-1.4zM12 1c.8.9.8 1.6 0 2.3-.8-.7-.8-1.4 0-2.3zM5 7h14a2 2 0 0 1 2 2v3H3V9a2 2 0 0 1 2-2zM3 13.2c1.5.9 3 .9 4.5 0s3 .9 4.5 0 3 .9 4.5 0 3 .9 4.5 0V19H3zM1.8 20h20.4v1.6H1.8z') },
    gift: { fill: P('M3 8h18v4H3zM4.2 13h7v8h-7zm8.6 0h7v8h-7zM11.2 8h1.6v13h-1.6zM12 7.6C10 4 6.8 3.4 6.4 5.1 6 6.8 9.4 7.6 12 7.6zm0 0c2-3.6 5.2-4.2 5.6-2.5.4 1.7-3 2.5-5.6 2.5z') },
    tree: { fill: P('M12 1.5l2 3h-1.2l3.2 4.2h-1.6l3.8 5h-1.9l4.2 5.3H3.5l4.2-5.3H5.8l3.8-5H8l3.2-4.2H10zM10.6 19h2.8v3.5h-2.8z') },
    bauble: { fill: P('M10.5 2.5h3v2.2h-3zM12 22a8.2 8.2 0 1 1 0-16.4A8.2 8.2 0 0 1 12 22z') },
    check: { fill: P('M9.2 16.6L4.6 12l-1.4 1.4 6 6 12-12-1.4-1.4z') },
    arrow: { fill: P('M4 11h12.2l-5.6-5.6L12 4l8 8-8 8-1.4-1.4 5.6-5.6H4z') },
    holly: { fill: P('M12 13.2a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm-3.6 1.6a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6zm7.2 0a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6zM10 9.4C8 9.8 6 9 4.8 7.2c.8-.1 1.4-.6 1.5-1.4-1-.2-1.7-.9-1.9-1.8 2.8-.5 5.6 1.4 5.6 5.4zm4 0c0-4 2.8-5.9 5.6-5.4-.2.9-.9 1.6-1.9 1.8.1.8.7 1.3 1.5 1.4C18 9 16 9.8 14 9.4z') },
  };
  function drawIcon(ctx, name, w, h, col) {
    const s = Math.min(w, h) / 24;
    ctx.save();
    ctx.translate((w - 24 * s) / 2, (h - 24 * s) / 2);
    ctx.scale(s, s);
    ctx.fillStyle = col; ctx.strokeStyle = col;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const ic = ICONS[name];
    if (ic && ic.fill) ctx.fill(ic.fill);
    else if (name === 'instagram') {
      ctx.lineWidth = 2; roundRect(ctx, 3, 3, 18, 18, 5.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(12, 12, 4.3, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(17.3, 6.7, 1.2, 0, Math.PI * 2); ctx.fill();
    } else if (name === 'web') {
      ctx.lineWidth = 1.7; ctx.beginPath(); ctx.arc(12, 12, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(12, 12, 4, 9, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(3, 12); ctx.lineTo(21, 12); ctx.moveTo(4.5, 7.5); ctx.lineTo(19.5, 7.5); ctx.moveTo(4.5, 16.5); ctx.lineTo(19.5, 16.5); ctx.stroke();
    } else if (name === 'whatsapp') {
      ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(12, 11.6, 8.6, 0.75 * Math.PI, 2.62 * Math.PI); ctx.lineTo(3.2, 21); ctx.closePath(); ctx.stroke();
      ctx.save(); ctx.translate(6.2, 6); ctx.scale(0.5, 0.5); ctx.fill(ICONS.phone.fill); ctx.restore();
    } else if (name === 'clock') {
      ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(12, 12, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(12, 6.5); ctx.lineTo(12, 12); ctx.lineTo(15.8, 14.2); ctx.stroke();
    } else if (name === 'snowflake') {
      ctx.lineWidth = 1.6;
      for (let k = 0; k < 6; k++) {
        ctx.save(); ctx.translate(12, 12); ctx.rotate(k * Math.PI / 3);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -10); ctx.moveTo(0, -6); ctx.lineTo(-2.6, -8.4); ctx.moveTo(0, -6); ctx.lineTo(2.6, -8.4); ctx.moveTo(0, -3); ctx.lineTo(-2, -4.6); ctx.moveTo(0, -3); ctx.lineTo(2, -4.6); ctx.stroke();
        ctx.restore();
      }
    } else if (name === 'calendar') {
      ctx.lineWidth = 1.8; roundRect(ctx, 3.5, 5, 17, 15.5, 2.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(3.5, 10); ctx.lineTo(20.5, 10); ctx.moveTo(8, 3); ctx.lineTo(8, 7); ctx.moveTo(16, 3); ctx.lineTo(16, 7); ctx.stroke();
    }
    ctx.restore();
  }
  const ICON_NAMES = ['instagram', 'tiktok', 'facebook', 'whatsapp', 'web', 'phone', 'pin', 'clock', 'calendar', 'star', 'heart', 'sparkle', 'coffee', 'cake', 'gift', 'tree', 'bauble', 'holly', 'snowflake', 'check', 'arrow'];

  /* ---------- text ---------- */
  function fontCss(l, size) {
    return `${l.italic ? 'italic ' : ''}${l.weight || 400} ${size}px "${fontName(l.font)}", "Jost", sans-serif`;
  }
  const canLS = (() => { try { const c = document.createElement('canvas').getContext('2d'); return 'letterSpacing' in c; } catch { return false; } })();
  function measure(ctx, s, ls) { return ctx.measureText(s).width + (ls && !canLS ? ls * Math.max(0, s.length - 1) : 0); }
  function wrapLines(ctx, text, maxW, ls) {
    const out = [];
    for (const para of String(text).split('\n')) {
      const words = para.split(/(\s+)/);
      let line = '';
      for (const wd of words) {
        const test = line + wd;
        if (line && measure(ctx, test.trimEnd(), ls) > maxW && wd.trim()) { out.push(line.trimEnd()); line = wd.trimStart(); }
        else line = test;
      }
      out.push(line.trimEnd());
    }
    return out;
  }
  // Lays out a text layer: returns { lines, size, lh, height } (height in design pixels).
  function layoutText(ctx, l, kit) {
    let txt = fillText(l.text, kit);
    if (l.upper) txt = txt.toUpperCase();
    const pad = Number(l.pad) || 0;
    const size = Math.max(4, Number(l.size) || 48);
    ctx.font = fontCss(l, size);
    const ls = (Number(l.ls) || 0) * size / 100;
    if (canLS) ctx.letterSpacing = `${ls}px`;
    const lines = wrapLines(ctx, txt, Math.max(10, l.w - pad * 2), ls);
    const lh = size * (Number(l.lh) || 1.2);
    return { lines, size, lh, ls, pad, height: lines.length * lh + pad * 2 };
  }
  function drawText(ctx, l, doc, kit) {
    const L = layoutText(ctx, l, kit);
    const h = Math.max(l.h, L.height);
    if (l.bg) {
      ctx.fillStyle = color(l.bg, doc);
      roundRect(ctx, 0, 0, l.w, h, l.radius || 0);
      ctx.fill();
    }
    ctx.textBaseline = 'alphabetic';
    const align = l.align || 'left';
    const top = (l.valign === 'middle' ? (h - L.height) / 2 : l.valign === 'bottom' ? h - L.height : 0) + L.pad;
    if (l.shadow) { ctx.shadowColor = `rgba(0,0,0,${Math.min(0.9, Number(l.shadow) / 100)})`; ctx.shadowBlur = L.size * 0.25; ctx.shadowOffsetY = L.size * 0.06; }
    const fill = fillStyle(ctx, doc, l.color || '@ink', l.grad, l.w, h);
    L.lines.forEach((line, i) => {
      const y = top + i * L.lh + L.lh * 0.5 + L.size * 0.34;
      const lw = measure(ctx, line, L.ls);
      let x = align === 'center' ? (l.w - lw) / 2 : align === 'right' ? l.w - L.pad - lw : L.pad;
      const paint = (fn) => {
        if (!L.ls || canLS) { fn(line, x, y); return; }
        let cx = x;
        for (const ch of line) { fn(ch, cx, y); cx += ctx.measureText(ch).width + L.ls; }
      };
      if (l.stroke && l.strokeW) { ctx.lineWidth = Number(l.strokeW); ctx.strokeStyle = color(l.stroke, doc); ctx.lineJoin = 'round'; paint((s, a, b) => ctx.strokeText(s, a, b)); }
      ctx.fillStyle = fill;
      paint((s, a, b) => ctx.fillText(s, a, b));
    });
    if (canLS) ctx.letterSpacing = '0px';
    return h;
  }

  /* ---------- one layer ---------- */
  function animState(l, t, len) {
    // Reels: a layer shows from t0 to t1 (seconds) and comes in / goes out with its animation.
    // No t0 = from the start, no t1 = to the end. Nothing animates at the very start or end of the reel (16 Dec,
    // phase 1), and a short window gets a shorter animation so the item is whole for at least its middle third.
    if (t == null || (l.t0 == null && l.t1 == null && !l.whole)) return { a: 1, dx: 0, dy: 0, s: 1, chars: 1 };
    const t0 = l.t0 == null ? 0 : Number(l.t0) || 0, t1 = l.t1 == null ? Infinity : Number(l.t1);
    if (!(t1 > t0) || t < t0 || t > t1) return null;
    const startEdge = (l.t0 == null || t0 <= 0) && !l.whole;
    const endEdge = l.t1 == null || (len != null && t1 >= len - 0.01);
    const win = Math.min(t1, len != null ? len : Infinity) - t0;
    const D = Number.isFinite(win) ? Math.max(0.02, Math.min(0.45, win / 3)) : 0.45;
    const pin = startEdge ? 1 : Math.min(1, (t - t0) / D), pout = endEdge ? 1 : Math.min(1, (t1 - t) / D);
    const e = (p) => 1 - Math.pow(1 - p, 3);
    const k = Math.min(e(pin), e(pout));
    const an = l.anim || 'fade';
    if (an === 'none') return { a: 1, dx: 0, dy: 0, s: 1, chars: 1 };
    if (an === 'rise') return { a: k, dx: 0, dy: (1 - k) * 60, s: 1, chars: 1 };
    if (an === 'drop') return { a: k, dx: 0, dy: -(1 - k) * 60, s: 1, chars: 1 };
    if (an === 'slide') return { a: k, dx: (1 - e(pin)) * -120 + (1 - e(pout)) * 120, dy: 0, s: 1, chars: 1 };
    if (an === 'pop') { const b = pin < 1 ? 0.6 + 0.4 * e(pin) + Math.sin(pin * Math.PI) * 0.12 : 1; return { a: Math.min(1, pin * 2, e(pout)), dx: 0, dy: 0, s: b * (0.85 + 0.15 * e(pout)), chars: 1 }; }
    if (an === 'type') {
      const typeDur = Number.isFinite(win) ? Math.min(1.6, Math.max(0.15, Math.min(win * 0.6, Math.max(0.5, win * 0.5)))) : 1.6;
      return { a: e(pout), dx: 0, dy: 0, s: 1, chars: startEdge ? 1 : Math.min(1, (t - t0) / typeDur) };
    }
    if (an === 'glide') {
      const G = Number.isFinite(win) ? Math.max(0.3, Math.min(1.8, win / 2.5)) : 1.8;
      const gi = startEdge ? 1 : e(Math.min(1, (t - t0) / G));
      return { a: Math.min(1, gi * 2.5, e(pout)), dx: (1 - gi) * -300, dy: (1 - gi) * 340, s: 1, chars: 1 };
    }
    if (an === 'zoom') return { a: k, dx: 0, dy: 0, s: 1.25 - 0.25 * e(pin), chars: 1 };
    return { a: k, dx: 0, dy: 0, s: 1, chars: 1 };
  }
  // Phase 3: an item can belong to a shot (layer.clip = the clip's id); its t0/t1 are then seconds from that shot's
  // start (no t0 = the shot's start, no t1 = the shot's end). It leaves before the change into the next shot begins.
  // Returns the item's times on the reel's clock as { t0, t1, anim } (no t0 = from the reel's start, no t1 = to its
  // end), the layer itself when it is not tied, or null when its shot is gone.
  function absTimes(doc, l, times, len) {
    if (!l || !l.clip || !doc || doc.kind !== 'reel') return l;
    times = times || clipTimes(doc);
    const k = times.findIndex((x) => x.c && x.c.id === l.clip);
    if (k < 0) return null;
    if (len == null) len = reelLength(doc);
    const sh = times[k], nx = times[k + 1];
    const endAt = nx && nx.pre > 0 && sh.e - nx.pre > sh.s + 0.2 ? sh.e - nx.pre : sh.e;
    const a = sh.s + (l.t0 == null ? 0 : Math.max(0, Number(l.t0) || 0));
    const b = l.t1 == null ? endAt : Math.min(endAt, sh.s + Number(l.t1));
    const o = { anim: l.anim };
    if (!(b > a)) { o.t0 = a; o.t1 = a; return o; }
    if (a > 0.001) o.t0 = a;
    if (b < len - 0.01) o.t1 = b;
    else if (o.t0 == null) o.t1 = b; // a shot item on a one-shot reel still has a window, not "the whole time"
    return o;
  }
  // Round 2: when an item really shows, on the reel's clock. Shot items: as absTimes. Whole-reel words, photos and
  // shapes (not headers, footers or frame parts) start after an intro and end before an outro begins, and come in
  // and go with their own animation (whole: true). An outro with cover: true covers the whole screen, so headers,
  // footers and frame parts end when it starts too. doc.wholeEnds === false keeps the older whole-time behaviour.
  function partTimes(times) {
    const intro = times.length && times[0].c.role === 'intro' ? times[0] : null;
    const last = times[times.length - 1];
    const outro = times.length > 1 && last && last.c.role === 'outro' ? last : null;
    return { intro, outro };
  }
  function liveTimes(doc, l, times, len) {
    if (!l || !doc || doc.kind !== 'reel') return l;
    if (l.clip) return absTimes(doc, l, times, len);
    times = times || clipTimes(doc);
    if (len == null) len = reelLength(doc);
    const { intro, outro } = partTimes(times);
    if (!intro && !outro) return doc.wholeEnds === false || l.part === 'frame' || l.group === 'header' || l.group === 'footer' ? l : Object.assign({}, l, { whole: l.t0 == null });
    const deco = l.part === 'frame' || l.group === 'header' || l.group === 'footer';
    let a = l.t0 == null ? 0 : Number(l.t0) || 0;
    let b = l.t1 == null ? len : Number(l.t1);
    if (deco) {
      if (!(outro && outro.c.cover)) return l;
      b = Math.min(b, outro.s);
    } else {
      if (doc.wholeEnds === false) return l;
      if (intro) a = Math.max(a, intro.e);
      if (outro) b = Math.min(b, outro.s);
    }
    const o = { anim: l.anim, whole: !deco };
    if (!(b > a)) { o.t0 = a; o.t1 = a; return o; }
    if (a > 0.001) o.t0 = a;
    o.t1 = b >= len - 0.01 ? (o.t0 == null ? undefined : b) : b;
    if (o.t1 === undefined) delete o.t1;
    return o;
  }
  // Which shot holds time t (index into clipTimes), and the shot a timed whole-reel item belongs to (its middle).
  function shotAt(doc, t, times) {
    times = times || clipTimes(doc);
    if (!times.length) return -1;
    const i = times.findIndex((x) => t >= x.s && t < x.e);
    return i < 0 ? (t < 0 ? 0 : times.length - 1) : i;
  }
  // Untied items that start inside a shot travel with that shot when shots are removed, reordered, lengthened or
  // added before it: before = clipTimes() from before the change. Whole-time items stay. Returns how many moved.
  function followClips(doc, before) {
    if (!doc || doc.kind !== 'reel' || !before || !before.length) return 0;
    const after = clipTimes(doc);
    const start = new Map(after.map((x) => [x.c.id, x.s]));
    const oldLen = before[before.length - 1].e;
    let moved = 0;
    for (const l of doc.layers || []) {
      if (!l || l.clip || l.t0 == null) continue;
      const a = Number(l.t0), b = l.t1 == null ? oldLen : Number(l.t1);
      const mid = (a + Math.min(b, oldLen)) / 2;
      const k = before.findIndex((x) => mid >= x.s && mid < x.e);
      if (k < 0 || !before[k].c.id || !start.has(before[k].c.id)) continue;
      const d = start.get(before[k].c.id) - before[k].s;
      if (Math.abs(d) < 1e-6) continue;
      l.t0 = Math.round((a + d) * 1000) / 1000;
      if (!(l.t0 > 0)) delete l.t0;
      if (l.t1 != null) l.t1 = Math.round((Number(l.t1) + d) * 1000) / 1000;
      moved++;
    }
    return moved;
  }
  // Old or hand-made designs: give missing ids and map field names used by older versions and by "template from a
  // picture" (bgColor, shape, sw, tone, from/to, volume) to the names the drawing code reads. Run when a design opens.
  // Older names (from the first "template from a picture" designs) changed to the names the drawing code reads.
  function oldNames(l) {
    if (l.bgColor != null) { if (l.bg == null) l.bg = l.bgColor; delete l.bgColor; }
    if (l.sw != null) { if (l.strokeW == null) l.strokeW = l.sw; delete l.sw; }
    if (l.type === 'image' && l.shape != null) {
      if (l.mask == null) l.mask = { round: 'rect', rect: 'rect', circle: 'circle', arch: 'arch', pill: 'pill' }[l.shape] || 'rect';
      if (l.shape === 'round' && !l.radius) l.radius = Math.round(Math.min(l.w || 0, l.h || 0) * 0.08);
      delete l.shape;
    }
    if (l.type === 'logo' && l.tone != null) { if (l.color == null) l.color = l.tone === 'light' ? '#FFFFFF' : '@ink'; delete l.tone; }
    return l;
  }
  function normalizeLayer(l, mkId) {
    if (!l || typeof l !== 'object') return l;
    if (!l.id) l.id = mkId ? mkId('l') : 'l' + Math.random().toString(36).slice(2, 10);
    oldNames(l);
    if (l.from != null) { if (l.t0 == null) l.t0 = Number(l.from); delete l.from; }
    if (l.to != null) { if (l.t1 == null) l.t1 = Number(l.to); delete l.to; }
    if (l.t0 != null) { l.t0 = Number(l.t0); if (!Number.isFinite(l.t0) || l.t0 <= 0) delete l.t0; }
    if (l.t1 != null) { l.t1 = Number(l.t1); if (!Number.isFinite(l.t1)) delete l.t1; }
    return l;
  }
  // Keeps item times right after the reel's length changes (a clip added, removed, made longer or shorter):
  // an item that ran to the old end runs to the new end, and an item that would start after the new end is moved
  // inside it. Returns how many items were moved. oldLen = the length before the change.
  function fitTimes(doc, oldLen) {
    if (!doc || doc.kind !== 'reel') return 0;
    const len = reelLength(doc);
    let moved = 0;
    const times = clipTimes(doc);
    for (const l of doc.layers || []) {
      if (l.clip) {
        const sh = times.find((x) => x.c.id === l.clip);
        if (!sh) continue;
        const d = sh.e - sh.s;
        if (l.t0 != null && !(Number(l.t0) > 0)) delete l.t0;
        if (l.t1 != null && Number(l.t1) >= d - 0.05) delete l.t1;
        if (l.t0 != null && Number(l.t0) >= d - 0.05) {
          l.t0 = Math.max(0, Math.round((d - Math.min(1, d / 2)) * 10) / 10);
          if (!(l.t0 > 0)) delete l.t0;
          delete l.t1;
          moved++;
        }
        continue;
      }
      if (l.t0 != null && !(Number(l.t0) > 0)) delete l.t0;
      if (l.t1 != null && (Number(l.t1) >= oldLen - 0.05 || Number(l.t1) >= len - 0.05)) delete l.t1;
      if (l.t0 != null && Number(l.t0) >= len - 0.05) {
        l.t0 = Math.max(0, Math.round((len - 1) * 10) / 10);
        if (!(l.t0 > 0)) delete l.t0;
        delete l.t1;
        moved++;
      }
    }
    return moved;
  }
  function normalizeDoc(doc, mkId, out) {
    if (!doc || typeof doc !== 'object') return doc;
    doc.layers = Array.isArray(doc.layers) ? doc.layers : [];
    for (const l of doc.layers) normalizeLayer(l, mkId);
    // Phase 4: an old header or footer becomes one block (one gid per group).
    for (const g of ['header', 'footer']) {
      const ls = doc.layers.filter((l) => l && l.group === g && !l.gid && !l.clip);
      if (ls.length > 1) { const gid = 'g-' + g + '-' + Math.random().toString(36).slice(2, 7); for (const l of ls) l.gid = gid; }
    }
    if (doc.kind === 'reel') {
      doc.clips = Array.isArray(doc.clips) ? doc.clips : [];
      for (const c of doc.clips) if (c && !c.id) c.id = mkId ? mkId('c') : 'c' + Math.random().toString(36).slice(2, 10);
      const ids = new Set(doc.clips.map((c) => c && c.id));
      for (const l of doc.layers) if (l && l.clip && !ids.has(l.clip)) { delete l.clip; delete l.t0; delete l.t1; }
      if (doc.audio && doc.audio.volume != null) { if (doc.audio.vol == null) doc.audio.vol = Number(doc.audio.volume); delete doc.audio.volume; }
      const len = reelLength(doc);
      const moved = fitTimes(doc, len);
      if (out) out.moved = moved;
    }
    return doc;
  }

  /* ---------- liquid glass (16 Dec): a glass panel that bends the picture under it at its edges ---------- */
  // Drawn from the pixels already on the canvas, so it works over photos, shots and anything below it. Where the
  // canvas can't be read back (a very old phone, a picture from another site, l.plain, or a preview that is too
  // slow while a reel plays) it falls back to a plain frosted panel that still keeps the text readable.
  let glassSlow = 0; // set when a preview frame took too long; plain glass is then used while a reel plays
  function glassTint(l, doc) {
    const c = color(l.tint || '#FBF6EE', doc, '#FBF6EE');
    const m = /^#([0-9a-f]{6})$/i.exec(c);
    if (!m) return [251, 246, 238];
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function glassRadius(l) { return Math.max(0, Math.min(l.w / 2, l.h / 2, l.radius == null ? l.h / 2 : Number(l.radius) || 0)); }
  function glassPlain(ctx, l, doc) {
    const r = glassRadius(l), [tr, tg, tb] = glassTint(l, doc);
    const frost = l.frost == null ? 50 : Number(l.frost);
    ctx.save();
    ctx.shadowColor = 'rgba(40,24,10,0.28)'; ctx.shadowBlur = l.h * 0.3 * Math.hypot(ctx.getTransform().a, ctx.getTransform().b); ctx.shadowOffsetY = l.h * 0.08 * Math.hypot(ctx.getTransform().a, ctx.getTransform().b);
    roundRect(ctx, 0, 0, l.w, l.h, r);
    ctx.fillStyle = `rgba(${tr},${tg},${tb},${Math.min(0.92, 0.5 + frost / 250)})`;
    ctx.fill();
    ctx.restore();
    const g = ctx.createLinearGradient(0, 0, l.w * 0.4, l.h);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.5, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(120,90,50,0.25)');
    roundRect(ctx, 0, 0, l.w, l.h, r);
    ctx.strokeStyle = g; ctx.lineWidth = Math.max(1, l.h * 0.02); ctx.stroke();
  }
  // The soft copy of the picture under the glass: the browser's own blur where it has one (fast), else boxBlur.
  let canFilter = null;
  function glassBlur(img, w, h, r) {
    if (canFilter == null) { try { const t = document.createElement('canvas').getContext('2d'); t.filter = 'blur(2px)'; canFilter = t.filter === 'blur(2px)'; } catch { canFilter = false; } }
    if (canFilter) {
      try {
        const a = document.createElement('canvas'); a.width = w; a.height = h; a.getContext('2d').putImageData(img, 0, 0);
        const b = document.createElement('canvas'); b.width = w; b.height = h;
        const bx = b.getContext('2d', { willReadFrequently: true });
        bx.drawImage(a, 0, 0); // edges: start from the sharp copy so the blur does not fade to black at the sides
        bx.filter = `blur(${Math.round(r * 1.2)}px)`; bx.drawImage(a, 0, 0); bx.filter = 'none';
        return bx.getImageData(0, 0, w, h).data;
      } catch { canFilter = false; }
    }
    return boxBlur(img.data, w, h, r);
  }
  function drawGlass(ctx, l, doc, o) {
    const plainNow = l.plain || typeof ctx.getImageData !== 'function' || typeof ctx.getTransform !== 'function' || (o.preview && glassSlow && !o.still && o.t != null);
    if (plainNow) return glassPlain(ctx, l, doc);
    const started = (typeof performance !== 'undefined' ? performance : Date).now();
    const m = ctx.getTransform();
    const sc = Math.hypot(m.a, m.b) || 1;
    const W = l.w, H = l.h, r = glassRadius(l), cx = W / 2, cy = H / 2, hw = W / 2, hh = H / 2;
    const bend = (l.bend == null ? 50 : Number(l.bend)) / 50, frost = (l.frost == null ? 50 : Number(l.frost)) / 50;
    const mg = H * Math.max(0.75, 0.6 * bend);
    const cs = [[-mg, -mg], [W + mg, -mg], [W + mg, H + mg * 1.4], [-mg, H + mg * 1.4]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
    const cw = ctx.canvas.width, chh = ctx.canvas.height;
    const x0 = Math.max(0, Math.floor(Math.min(...cs.map((p) => p[0])))), y0 = Math.max(0, Math.floor(Math.min(...cs.map((p) => p[1]))));
    const x1 = Math.min(cw, Math.ceil(Math.max(...cs.map((p) => p[0])))), y1 = Math.min(chh, Math.ceil(Math.max(...cs.map((p) => p[1]))));
    const bw = x1 - x0, bh = y1 - y0;
    if (bw < 2 || bh < 2) return;
    if (bw * bh > 9e6) return glassPlain(ctx, l, doc);
    let B, C;
    try { B = ctx.getImageData(x0, y0, bw, bh); } catch { return glassPlain(ctx, l, doc); }
    // the soft shadow under the glass
    ctx.save();
    ctx.shadowColor = 'rgba(40,24,10,0.32)'; ctx.shadowBlur = H * 0.32 * sc; ctx.shadowOffsetY = H * 0.10 * sc;
    roundRect(ctx, 0, 0, W, H, r); ctx.fillStyle = '#000'; ctx.fill();
    ctx.restore();
    try { C = ctx.getImageData(x0, y0, bw, bh); } catch { return glassPlain(ctx, l, doc); }
    const src = B.data, soft = glassBlur(B, bw, bh, Math.max(1, H * sc * 0.02 * Math.max(0.2, frost)));
    const out = C.data;
    // device pixel -> layer coordinates (the inverse of m), and back
    const det = m.a * m.d - m.b * m.c || 1;
    const ia = m.d / det, ib = -m.b / det, ic = -m.c / det, id = m.a / det, ie = (m.c * m.f - m.d * m.e) / det, iF = (m.b * m.e - m.a * m.f) / det;
    const [tr, tg, tb] = glassTint(l, doc).map((v) => v / 255);
    const tintK = Math.min(0.6, 0.22 * frost);
    const band = hh * 0.55, mag = 1 - 0.14 * bend, rimW = hh * 0.035;
    const alpha = ctx.globalAlpha;
    let sheen = l.sheen == null ? 0.28 : Number(l.sheen);
    if (o.t != null && doc.kind === 'reel') sheen = -0.3 + 1.6 * (((Number(o.t) || 0) % 5) / 5);
    const ld = [-0.55, -0.83];
    const samp = (arr, x, y, ch) => {
      x = x < 0 ? 0 : x > bw - 1.001 ? bw - 1.001 : x; y = y < 0 ? 0 : y > bh - 1.001 ? bh - 1.001 : y;
      const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, i = (yi * bw + xi) * 4 + ch;
      const a = arr[i], b = arr[i + 4], c = arr[i + bw * 4], d = arr[i + bw * 4 + 4];
      return ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy) / 255;
    };
    const K = [1.0, 1.07, 1.15];
    const ps = [[0, 0], [W, 0], [W, H], [0, H]].map(([x, y]) => [m.a * x + m.c * y + m.e - x0, m.b * x + m.d * y + m.f - y0]);
    const px0 = Math.max(0, Math.floor(Math.min(...ps.map((p) => p[0])) - 2)), px1 = Math.min(bw, Math.ceil(Math.max(...ps.map((p) => p[0])) + 2));
    const py0 = Math.max(0, Math.floor(Math.min(...ps.map((p) => p[1])) - 2)), py1 = Math.min(bh, Math.ceil(Math.max(...ps.map((p) => p[1])) + 2));
    for (let py = py0; py < py1; py++) {
      for (let px = px0; px < px1; px++) {
        const dx = px + x0 + 0.5, dy = py + y0 + 0.5;
        const lx = ia * dx + ic * dy + ie, ly = ib * dx + id * dy + iF;
        const ax = Math.abs(lx - cx), ay = Math.abs(ly - cy);
        const qx = ax - (hw - r), qy = ay - (hh - r);
        const ox = qx > 0 ? qx : 0, oy = qy > 0 ? qy : 0;
        const d = Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - r;
        const mask = Math.min(1, Math.max(0, 0.5 - d * sc)) * alpha;
        if (mask <= 0) continue;
        let nx, ny;
        if (qx > 0 && qy > 0) { const n = Math.sqrt(qx * qx + qy * qy) || 1; nx = qx / n; ny = qy / n; } else if (qx > qy) { nx = 1; ny = 0; } else { nx = 0; ny = 1; }
        if (lx < cx) nx = -nx;
        if (ly < cy) ny = -ny;
        const t = Math.min(1, Math.max(0, -d / band));
        const u1 = 1 - t;
        let slope = u1 / Math.sqrt(Math.max(1 - u1 * u1, 0.02));
        if (slope > 6) slope = 6;
        const disp = band * 0.42 * slope / 6 * 4.0 * bend;
        const rim = d < rimW * 0.5 ? Math.exp(-Math.abs(d) / rimW) : 0;
        const facing = -(nx * ld[0] + ny * ld[1]);
        const inner = d < 0 ? Math.exp(-Math.max(-d - hh * 0.06, 0) / (hh * 0.05)) : 0;
        const us = ((lx - (cx - hw)) + (ly - (cy - hh)) * 0.6) / (2 * hw + 1.2 * hh);
        const sh = Math.exp(-(((us - sheen) / 0.05) ** 2)) * 0.16;
        const add = rim * Math.max(0, -facing) * 0.85 + rim * Math.max(0, facing) * 0.25 + inner * 0.10 + sh;
        const o4 = (py * bw + px) * 4;
        for (let ch = 0; ch < 3; ch++) {
          const k = K[ch];
          const sx = cx + (lx - cx) * mag + nx * disp * k, sy = cy + (ly - cy) * mag + ny * disp * k;
          const gx = m.a * sx + m.c * sy + m.e - x0 - 0.5, gy = m.b * sx + m.d * sy + m.f - y0 - 0.5;
          let v = samp(src, gx, gy, ch) * 0.6 + samp(soft, gx, gy, ch) * 0.4;
          v = (v * (1 - tintK) + (ch === 0 ? tr : ch === 1 ? tg : tb) * tintK) * 1.04 + add;
          v = v < 0 ? 0 : v > 1 ? 1 : v;
          out[o4 + ch] = out[o4 + ch] * (1 - mask) + v * 255 * mask;
        }
        out[o4 + 3] = Math.max(out[o4 + 3], 255 * mask);
      }
    }
    ctx.putImageData(C, x0, y0);
    if (o.preview) { const ms = (typeof performance !== 'undefined' ? performance : Date).now() - started; glassSlow = ms > 60 ? Math.min(5, glassSlow + 1) : Math.max(0, glassSlow - 1); }
  }
  function drawLayer(ctx, l, doc, o) {
    if (l.hidden) return;
    const tl = doc.kind === 'reel' ? liveTimes(doc, l, o.times, o.len) : l;
    if (!tl) return;
    let st = animState(tl, o.t, o.len);
    if (!st) return;
    // Paused in the editor (and the cover picture): show the layer whole while it is on, without its animation.
    if (o.still) st = { a: 1, dx: 0, dy: 0, s: 1, chars: 1 };
    const res = o.resolve || ((s) => s);
    ctx.save();
    ctx.globalAlpha = (l.opacity == null ? 1 : Number(l.opacity)) * st.a;
    if (l.blend) ctx.globalCompositeOperation = l.blend;
    ctx.translate(l.x + l.w / 2 + st.dx, l.y + l.h / 2 + st.dy);
    if (l.rot) ctx.rotate(l.rot * Math.PI / 180);
    if (st.s !== 1) ctx.scale(st.s, st.s);
    ctx.translate(-l.w / 2, -l.h / 2);
    const sh = Number(l.shadow) || 0;
    const shadowOn = () => { if (sh && l.type !== 'text') { ctx.shadowColor = `rgba(20,10,0,${Math.min(0.8, sh / 100)})`; ctx.shadowBlur = Math.max(l.w, l.h) * 0.05; ctx.shadowOffsetY = Math.max(l.w, l.h) * 0.015; } };
    const shadowOff = () => { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; };
    switch (l.type) {
      case 'image': {
        const src = res(l.src);
        const im = src && loaded.get(src);
        if (sh) { shadowOn(); ctx.fillStyle = color('@surface', doc); shapePath(ctx, l, l.w, l.h); ctx.fill(); shadowOff(); }
        ctx.save();
        shapePath(ctx, l, l.w, l.h);
        ctx.clip();
        if (im) {
          const pw = l.w * o.scale, ph = l.h * o.scale;
          const cap = o.preview ? 1600 : 8000;
          const k = Math.min(1, cap / Math.max(pw, ph));
          const cv = processed(im, pw * k, ph * k, l.adj, l.crop, l.fit, l.flipX, src);
          ctx.drawImage(cv, 0, 0, l.w, l.h);
        } else {
          // A photo still to choose: a soft frame that says so.
          ctx.fillStyle = fillStyle(ctx, doc, '@surface', { c2: '@bg', angle: 135 }, l.w, l.h);
          ctx.fillRect(0, 0, l.w, l.h);
          ctx.strokeStyle = color('@gold', doc); ctx.lineWidth = Math.max(2, Math.min(l.w, l.h) * 0.006); ctx.setLineDash([12, 10]);
          ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, l.w - ctx.lineWidth * 2, l.h - ctx.lineWidth * 2);
          ctx.setLineDash([]);
          if (o.preview) {
            const s = Math.max(14, Math.min(l.w, l.h) * 0.07);
            ctx.fillStyle = color('@muted', doc); ctx.font = `500 ${s}px Jost, sans-serif`; ctx.textAlign = 'center';
            ctx.fillText('Choose a photo', l.w / 2, l.h / 2 + s * 0.35);
            ctx.textAlign = 'start';
          }
        }
        if (l.overlay && l.overlay.c) { ctx.fillStyle = fillStyle(ctx, doc, l.overlay.c, l.overlay.c2 ? { c2: l.overlay.c2, angle: l.overlay.angle || 180 } : null, l.w, l.h); ctx.globalAlpha *= Number(l.overlay.a == null ? 0.4 : l.overlay.a); ctx.fillRect(0, 0, l.w, l.h); }
        ctx.restore();
        if (l.stroke && l.strokeW) { ctx.strokeStyle = color(l.stroke, doc); ctx.lineWidth = Number(l.strokeW); shapePath(ctx, l, l.w, l.h); ctx.stroke(); }
        break;
      }
      case 'text': {
        if (st.chars < 1) {
          const full = String(fillText(l.text, o.kit));
          drawText(ctx, Object.assign({}, l, { text: full.slice(0, Math.ceil(full.length * st.chars)) }), doc, o.kit);
        } else drawText(ctx, l, doc, o.kit);
        break;
      }
      case 'rect': case 'ellipse': {
        shadowOn();
        if (l.type === 'ellipse') { ctx.beginPath(); ctx.ellipse(l.w / 2, l.h / 2, l.w / 2, l.h / 2, 0, 0, Math.PI * 2); } else roundRect(ctx, 0, 0, l.w, l.h, l.radius || 0);
        if (l.fill) { ctx.fillStyle = fillStyle(ctx, doc, l.fill, l.grad, l.w, l.h); ctx.fill(); }
        shadowOff();
        if (l.stroke && l.strokeW) { ctx.strokeStyle = color(l.stroke, doc); ctx.lineWidth = Number(l.strokeW); if (l.dash) ctx.setLineDash([l.dash, l.dash]); ctx.stroke(); ctx.setLineDash([]); }
        break;
      }
      case 'line': {
        ctx.strokeStyle = color(l.stroke || '@gold', doc); ctx.lineWidth = Number(l.strokeW) || 3; ctx.lineCap = 'round';
        if (l.dash) ctx.setLineDash([l.dash, l.dash * 0.8]);
        ctx.beginPath(); ctx.moveTo(0, l.h / 2); ctx.lineTo(l.w, l.h / 2); ctx.stroke(); ctx.setLineDash([]);
        if (l.ends === 'diamond') { const d = ctx.lineWidth * 2.6; for (const xx of [0, l.w]) { ctx.save(); ctx.translate(xx, l.h / 2); ctx.rotate(Math.PI / 4); ctx.fillStyle = ctx.strokeStyle; ctx.fillRect(-d / 2, -d / 2, d, d); ctx.restore(); } }
        break;
      }
      case 'logo': {
        const im = loaded.get(`logo:${l.variant === 'full' ? '/img/pickme-logo.svg' : '/img/pickme-mark.svg'}:${color(l.color, doc, '#AF8701')}`);
        if (im) { shadowOn(); const s = Math.min(l.w / im.width, l.h / im.height); ctx.drawImage(im, (l.w - im.width * s) / 2, (l.h - im.height * s) / 2, im.width * s, im.height * s); shadowOff(); }
        break;
      }
      case 'qr': {
        const im = loaded.get(`qr:${fillText(l.text, o.kit)}:${color(l.dark, doc, '#2B2118')}:${l.light === 'none' ? 'none' : color(l.light, doc, '#ffffff')}`);
        if (l.frame) { ctx.fillStyle = color(l.frame, doc); roundRect(ctx, -l.w * 0.06, -l.h * 0.06, l.w * 1.12, l.h * 1.12, l.w * 0.08); ctx.fill(); }
        if (im) { ctx.imageSmoothingEnabled = false; ctx.drawImage(im, 0, 0, l.w, l.h); ctx.imageSmoothingEnabled = true; }
        break;
      }
      case 'glass': drawGlass(ctx, l, doc, o); break;
      case 'icon': {
        if (l.bg) { ctx.fillStyle = color(l.bg, doc); if (l.bgShape === 'square') roundRect(ctx, 0, 0, l.w, l.h, Math.min(l.w, l.h) * 0.22); else { ctx.beginPath(); ctx.ellipse(l.w / 2, l.h / 2, l.w / 2, l.h / 2, 0, 0, Math.PI * 2); } ctx.fill(); }
        const inset = l.bg ? 0.22 : 0;
        ctx.translate(l.w * inset, l.h * inset);
        shadowOn();
        drawIcon(ctx, l.name, l.w * (1 - inset * 2), l.h * (1 - inset * 2), color(l.color || '@accent', doc));
        break;
      }
      default: break;
    }
    ctx.restore();
  }

  /* ---------- whole-picture effects (snow, sparkle, confetti, warm lights) ---------- */
  function rnd(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  function drawFx(ctx, doc, t, w, h) {
    const fx = doc.fx;
    if (!fx || fx === 'none') return;
    const time = t || 0;
    const r = rnd(97);
    ctx.save();
    if (fx === 'snow') {
      const n = Math.round(w * h / 9000);
      for (let i = 0; i < n; i++) {
        const z = r(); const size = (1.2 + z * 4.2) * w / 1080;
        const speed = (40 + z * 120) * h / 1920;
        const x0 = r() * w, y0 = r() * h, ph = r() * 6.28;
        const y = (y0 + time * speed) % (h + 20) - 10;
        const x = x0 + Math.sin(time * (0.6 + z) + ph) * 18 * (w / 1080);
        ctx.globalAlpha = 0.45 + z * 0.5;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill();
      }
    } else if (fx === 'sparkle' || fx === 'lights') {
      const n = fx === 'lights' ? 26 : 60;
      for (let i = 0; i < n; i++) {
        const x = r() * w, y = r() * h, ph = r() * 6.28, sp = 1 + r() * 2.5, sz = (fx === 'lights' ? 30 + r() * 70 : 6 + r() * 16) * w / 1080;
        const tw = 0.5 + 0.5 * Math.sin(time * sp * 2 + ph);
        if (fx === 'lights') {
          const g = ctx.createRadialGradient(x, y, 0, x, y, sz);
          g.addColorStop(0, `rgba(255,214,140,${0.35 * tw + 0.1})`); g.addColorStop(1, 'rgba(255,214,140,0)');
          ctx.fillStyle = g; ctx.fillRect(x - sz, y - sz, sz * 2, sz * 2);
        } else {
          ctx.globalAlpha = tw;
          ctx.save(); ctx.translate(x - sz, y - sz); drawIcon(ctx, 'sparkle', sz * 2, sz * 2, '#F3D98B'); ctx.restore();
        }
      }
    } else if (fx === 'confetti') {
      const cols = ['#D4AF37', '#F5F0E6', '#C2384A', '#E9CB6B', '#8C6A2E'];
      for (let i = 0; i < 120; i++) {
        const x0 = r() * w, y0 = r() * h, sp = (80 + r() * 160) * h / 1920, rot = r() * 6.28, c = cols[i % cols.length];
        const y = (y0 + time * sp) % (h + 40) - 20, x = x0 + Math.sin(time * 2 + rot) * 20;
        ctx.save(); ctx.translate(x, y); ctx.rotate(rot + time * 3); ctx.fillStyle = c; ctx.fillRect(-6 * w / 1080, -3 * w / 1080, 12 * w / 1080, 6 * w / 1080); ctx.restore();
      }
    }
    ctx.restore();
  }

  /* ---------- a whole design ---------- */
  // o: { scale (canvas pixels per design pixel), preview, resolve, kit, t (reels), skip (layer id) }
  // The frame's window (Phase 5), or null when the reel has no frame or the window is not usable.
  function winOf(doc) {
    const v = doc && doc.win;
    if (!v || typeof v !== 'object') return null;
    const x = Number(v.x), y = Number(v.y), ww = Number(v.w), hh = Number(v.h);
    if (![x, y, ww, hh].every(Number.isFinite) || ww < 40 || hh < 40) return null;
    return { x, y, w: ww, h: hh, r: Math.max(0, Number(v.r) || 0) };
  }
  function renderDoc(ctx, doc, o) {
    o = Object.assign({ scale: 1 }, o || {});
    const w = doc.w, h = doc.h;
    ctx.save();
    ctx.setTransform(o.scale, 0, 0, o.scale, 0, 0);
    ctx.fillStyle = fillStyle(ctx, doc, doc.bg || '@bg', doc.bgGrad, w, h);
    ctx.fillRect(0, 0, w, h);
    const bgSrc = doc.bgImage && (o.resolve || ((s) => s))(doc.bgImage);
    const bgi = bgSrc && loaded.get(bgSrc);
    if (bgi) {
      const k = Math.min(1, (o.preview ? 1600 : 8000) / Math.max(w * o.scale, h * o.scale));
      // Round 2: doc.bgOpacity (0..1) lets the background colour show through the photo.
      const op = doc.bgOpacity == null ? 1 : Math.max(0, Math.min(1, Number(doc.bgOpacity)));
      ctx.globalAlpha = Number.isFinite(op) ? op : 1;
      ctx.drawImage(processed(bgi, w * o.scale * k, h * o.scale * k, doc.bgAdj, doc.bgCrop, 'cover', false, bgSrc), 0, 0, w, h);
      ctx.globalAlpha = 1;
    }
    if (doc.kind === 'reel') { o.len = reelLength(doc); o.times = clipTimes(doc); }
    if (doc.kind === 'reel' && doc.clips && doc.clips.length) {
      // Phase 5: with a frame (doc.win), every shot is drawn inside the frame's rounded window, filling it (cover).
      const wn = winOf(doc);
      if (wn) {
        ctx.save();
        roundRect(ctx, wn.x, wn.y, wn.w, wn.h, wn.r); ctx.clip();
        const s = Math.max(wn.w / w, wn.h / h);
        ctx.translate(wn.x + (wn.w - w * s) / 2, wn.y + (wn.h - h * s) / 2); ctx.scale(s, s);
        drawClips(ctx, doc, o.t || 0, o);
        ctx.restore();
        // Round 2: an outro set to cover the whole screen fills it, not just the frame's window.
        const { outro } = partTimes(o.times);
        const tt = o.t || 0;
        if (outro && outro.c.cover && tt >= outro.s - outro.pre) {
          const p = outro.pre > 0 ? Math.max(0, Math.min(1, (tt - (outro.s - outro.pre)) / outro.pre)) : 1;
          ctx.save(); ctx.globalAlpha = p * p * (3 - 2 * p);
          drawClip(ctx, doc, outro, tt - (outro.s - outro.pre), o);
          ctx.restore();
        }
      } else drawClips(ctx, doc, o.t || 0, o);
    }
    for (const l of doc.layers || []) {
      if (!l || (o.skip && l.id === o.skip)) continue;
      if (l.bgColor != null || l.sw != null || l.shape != null || l.tone != null) oldNames(l);
      drawLayer(ctx, l, doc, o);
    }
    // Round 2: o.extra holds items being tried out (not part of the design yet), drawn on top.
    for (const l of o.extra || []) if (l) drawLayer(ctx, l, doc, o);
    drawFx(ctx, doc, doc.kind === 'reel' ? (o.t || 0) : 0.5, w, h);
    if (doc.kind === 'reel' && doc.fadeOut && o.t != null) {
      const left = reelLength(doc) - o.t;
      if (left < 0.6) { ctx.globalAlpha = Math.min(1, 1 - left / 0.6); ctx.fillStyle = color('@dark', doc); ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; }
    }
    ctx.restore();
  }

  /* ---------- reels ---------- */
  const TRANS = 0.5; // seconds a transition takes (inside the end of the clip before it)
  // How long the change into a clip takes: clip.transDur (0.2 to 1.5 s), 0.5 s when absent (Phase 2).
  function transDur(c) { const v = Number(c && c.transDur); return Number.isFinite(v) && v > 0 ? Math.max(0.2, Math.min(1.5, v)) : TRANS; }
  function reelLength(doc) { return Math.max(0.5, (doc.clips || []).reduce((s, c) => s + Math.max(0.3, Number(c.dur) || 2), 0)); }
  // Each clip: start s, end e, and pre = how long it already shows before s (during the transition into it).
  // The change into a clip takes TRANS seconds, or half the shorter of the two clips when one is very short.
  function clipTimes(doc) {
    let t = 0;
    const cs = doc.clips || [];
    const d = (c) => Math.max(0.3, Number(c.dur) || 2);
    return cs.map((c, k) => { const s = t; t += d(c); return { c, s, e: t, pre: k > 0 && (c.trans || 'fade') !== 'cut' ? Math.min(transDur(c), d(c) / 2, d(cs[k - 1]) / 2) : 0 }; });
  }
  function motionAt(c, p) {
    const e = p < 0 ? 0 : p > 1 ? 1 : p;
    const s = (a, b) => a + (b - a) * (e * e * (3 - 2 * e) * 0.35 + e * 0.65);
    const Z = 1.14;
    switch (c.motion) {
      case 'in': return { z: s(1, Z), x: 0, y: 0 };
      case 'out': return { z: s(Z, 1), x: 0, y: 0 };
      case 'left': return { z: Z, x: s(0.06, -0.06), y: 0 };
      case 'right': return { z: Z, x: s(-0.06, 0.06), y: 0 };
      case 'up': return { z: Z, x: 0, y: s(0.06, -0.06) };
      case 'down': return { z: Z, x: 0, y: s(-0.06, 0.06) };
      case 'none': return { z: 1, x: 0, y: 0 };
      default: return { z: s(1, 1.08), x: 0, y: 0 };
    }
  }
  function drawClip(ctx, doc, ci, local, o) {
    const c = ci.c;
    const w = doc.w, h = doc.h;
    const src = (o.resolve || ((s) => s))(c.src);
    const m = motionAt(c, local / (ci.e - ci.s + ci.pre));
    ctx.save();
    ctx.translate(w / 2 + m.x * w, h / 2 + m.y * h);
    ctx.scale(m.z, m.z);
    ctx.translate(-w / 2, -h / 2);
    if (c.type === 'color') {
      // Phase 5: a plain or brand-colour shot (intros and outros), no photo needed.
      ctx.fillStyle = fillStyle(ctx, doc, c.fill || '@bg', c.grad, w, h);
      ctx.fillRect(0, 0, w, h);
    } else if (c.type === 'video') {
      const v = src && videos.get(src);
      if (v && v.readyState >= 2) {
        const vw = v.videoWidth, vh = v.videoHeight;
        const z = Math.max(0.3, Number(c.crop && c.crop.zoom) || 1);
        const s = Math.max(w / vw, h / vh) * z;
        const cx = c.crop && c.crop.x != null ? c.crop.x : 0.5, cy = c.crop && c.crop.y != null ? c.crop.y : 0.5;
        if (hasAdj(c.adj) && window.StudioGL && window.StudioGL.ok(Math.round(w * o.scale), Math.round(h * o.scale))) {
          // Full slider maths on every frame (graphics chip), the same as photos get.
          ctx.drawImage(processed(v, w * o.scale, h * o.scale, c.adj, c.crop, 'cover', false, 'frame:' + (c.id || c.src)), 0, 0, w, h);
        } else {
          ctx.filter = cssFilter(c.adj);
          ctx.drawImage(v, (w - vw * s) * cx, (h - vh * s) * cy, vw * s, vh * s);
          ctx.filter = 'none';
        }
      } else { ctx.fillStyle = color('@dark', doc); ctx.fillRect(0, 0, w, h); }
    } else {
      const im = src && loaded.get(src);
      if (im) {
        const k = Math.min(1, (o.preview ? 1400 : 8000) / Math.max(w * o.scale, h * o.scale));
        ctx.drawImage(processed(im, w * o.scale * k, h * o.scale * k, c.adj, c.crop, 'cover', false, src), 0, 0, w, h);
      } else {
        ctx.fillStyle = fillStyle(ctx, doc, '@surface', { c2: '@bg', angle: 160 }, w, h);
        ctx.fillRect(0, 0, w, h);
        if (o.preview) { ctx.fillStyle = color('@muted', doc); ctx.font = '500 54px Jost, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Choose a photo or video', w / 2, h / 2); ctx.textAlign = 'start'; }
      }
    }
    ctx.restore();
  }
  function drawClips(ctx, doc, t, o) {
    const list = clipTimes(doc);
    const w = doc.w, h = doc.h;
    let i = list.findIndex((x) => t >= x.s && t < x.e);
    if (i < 0) i = t < 0 ? 0 : list.length - 1; // at or past the very end: the last clip, with nothing after it
    const cur = list[i];
    const next = list[i + 1];
    const into = t - (cur.s - cur.pre);
    // The change into the next clip starts next.pre seconds before this one ends.
    const tr = next ? (next.c.trans || 'fade') : 'cut';
    const p = next && tr !== 'cut' && next.pre > 0 ? (t - (cur.e - next.pre)) / next.pre : -1;
    if (p <= 0) { drawClip(ctx, doc, cur, into, o); return; }
    const e = p * p * (3 - 2 * p);
    const nextLocal = t - (next.s - next.pre);
    if (tr === 'fade') { drawClip(ctx, doc, cur, into, o); ctx.save(); ctx.globalAlpha = e; drawClip(ctx, doc, next, nextLocal, o); ctx.restore(); }
    else if (tr === 'slide' || tr === 'slideup') {
      const horiz = tr === 'slide';
      ctx.save(); ctx.translate(horiz ? -e * w : 0, horiz ? 0 : -e * h); drawClip(ctx, doc, cur, into, o); ctx.restore();
      ctx.save(); ctx.translate(horiz ? (1 - e) * w : 0, horiz ? 0 : (1 - e) * h); drawClip(ctx, doc, next, nextLocal, o); ctx.restore();
    } else if (tr === 'zoom') {
      ctx.save(); ctx.translate(w / 2, h / 2); ctx.scale(1 + e * 0.4, 1 + e * 0.4); ctx.translate(-w / 2, -h / 2); ctx.globalAlpha = 1 - e; drawClip(ctx, doc, cur, into, o); ctx.restore();
      ctx.save(); ctx.globalAlpha = e; ctx.translate(w / 2, h / 2); ctx.scale(0.85 + 0.15 * e, 0.85 + 0.15 * e); ctx.translate(-w / 2, -h / 2); drawClip(ctx, doc, next, nextLocal, o); ctx.restore();
    } else if (tr === 'wipe') {
      drawClip(ctx, doc, cur, into, o);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w * e, h); ctx.clip(); drawClip(ctx, doc, next, nextLocal, o); ctx.restore();
      ctx.save(); ctx.fillStyle = color('@gold', doc); ctx.fillRect(w * e - 6, 0, 12, h); ctx.restore();
    } else if (tr === 'flash') {
      if (p < 0.5) drawClip(ctx, doc, cur, into, o); else drawClip(ctx, doc, next, nextLocal, o);
      ctx.save(); ctx.globalAlpha = 1 - Math.abs(p - 0.5) * 2; ctx.fillStyle = '#FFF8EA'; ctx.fillRect(0, 0, w, h); ctx.restore();
    } else drawClip(ctx, doc, next, nextLocal, o);
  }
  // Puts every video at the right moment for time t (before drawing a frame of an export).
  async function seekReel(doc, t, resolve) {
    const jobs = [];
    for (const x of clipTimes(doc)) {
      if (x.c.type !== 'video') continue;
      if (t < x.s - x.pre - 0.05 || t > x.e + 0.05) continue;
      const v = getVideo((resolve || ((s) => s))(x.c.src));
      jobs.push(seekVideo(v, (Number(x.c.vstart) || 0) + Math.max(0, t - (x.s - x.pre))));
    }
    await Promise.all(jobs);
  }
  // Live preview playback: keeps the videos running in step with the clock.
  function syncVideos(doc, t, playing, resolve) {
    for (const x of clipTimes(doc)) {
      if (x.c.type !== 'video') continue;
      const v = getVideo((resolve || ((s) => s))(x.c.src));
      const on = t >= x.s - x.pre && t < x.e;
      const want = (Number(x.c.vstart) || 0) + Math.max(0, t - (x.s - x.pre));
      if (!on) { if (!v.paused) v.pause(); continue; }
      if (Math.abs(v.currentTime - want) > 0.25) v.currentTime = Math.min(want, (v.duration || 1e9) - 0.05);
      if (playing && v.paused) v.play().catch(() => {});
      if (!playing && !v.paused) v.pause();
    }
  }

  // Where a layer's corners are (for clicks, selection boxes and links in a PDF).
  function corners(l, h) {
    const hh = h != null ? h : l.h;
    const cx = l.x + l.w / 2, cy = l.y + hh / 2, a = (l.rot || 0) * Math.PI / 180;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
      const dx = sx * l.w / 2, dy = sy * hh / 2;
      return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)];
    });
  }
  function textHeight(l, kit) {
    const c = document.createElement('canvas').getContext('2d');
    return layoutText(c, l, kit).height;
  }

  window.StudioRender = {
    THEMES, FONTS, FONT_TOKENS, ICON_NAMES, ADJ_KEYS, TRANS,
    theme, color, fontName, fillText, loadFont, loadImage, logoImage, qrImage, preload, loaded, getVideo, videoReady, seekVideo,
    processed, hasAdj, drawGlass, cssFilter, winOf, renderDoc, drawLayer, drawIcon, reelLength, clipTimes, transDur, animState, absTimes, liveTimes, shotAt, followClips, normalizeLayer, normalizeDoc, fitTimes, seekReel, syncVideos, corners, textHeight, layoutText,
    clearCache: () => procCache.clear(),
  };
})();
