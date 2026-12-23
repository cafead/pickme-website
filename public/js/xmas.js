/* Pick Me Cafe: the Christmas decorations (13 Dec 2026), loaded by app.js only while the Christmas look is on.
 * Heavy layered snow, a lifelike fir garland under the top bar (three depths of needles, velvet bows, glass baubles,
 * pearls, holly, pine cones and fairy lights that twinkle, baubles that swing), the sleigh crossing a moon and the elf
 * running over a snow bank in the hero, and six differently dressed garlands for the menu items (drawn once as
 * pictures: --x-gar1 to --x-gar6). Everything is pointer-events: none and never covers a button.
 * With "reduce motion" (and battery savers that ask for it) everything is drawn once and stands still.
 * Snow and twinkle stop while the page is hidden. window.PMXmas.refresh() after each render, .stop() to remove. */
(function () {
  'use strict';
  const H = document.documentElement;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const LITE = () => Boolean(window.PMLite); // set by the app's /m/noel page on Android: a lighter sky
  const DPR = () => Math.min(LITE() ? 1.5 : 2, window.devicePixelRatio || 1);
  const WARM = ['255,214,140', '255,190,110', '255,236,190'];
  let raf = 0;
  let on = false;

  /* ---------- the garlands: real fir boughs in three depths, dressed with glass baubles, velvet bows, berries,
   * pearls, pine cones, snow and warm fairy lights on a dark wire. Drawn once per size into a picture; only the
   * lights twinkle and the baubles swing on top of it, and the whole bough breathes by a pixel. ---------- */
  const TAU = Math.PI * 2;
  const frac = (v) => v - Math.floor(v);
  const NOEL = () => H.classList.contains('xmas-noel');
  const hexRgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  // k < 1 darker, k > 1 lighter (2 is white)
  const tone = (c, k) => { const [r, g, b] = hexRgb(c); const f = (v) => Math.round(k < 1 ? v * k : v + (255 - v) * Math.min(1, k - 1)); return `rgb(${f(r)},${f(g)},${f(b)})`; };
  const PAL = {
    back: ['#04140A', '#082012', '#0C2A17', '#11351E'],
    mid: ['#0F3A21', '#17482A', '#1E5834', '#286840'],
    front: ['#2A6A3E', '#357A4A', '#468A58', '#5F9C6C'],
  };
  function sizeCanvas(cv, w, h, dd) { const d = dd || DPR(); cv.width = Math.round(w * d); cv.height = Math.round(h * d); const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); return { x, d }; }
  function blank(w, h, d) { const cv = document.createElement('canvas'); const r = sizeCanvas(cv, w, h, d); return { cv, x: r.x, d: r.d }; }
  // the rope the boughs are tied to: n swags that meet at the anchors
  function rope(w, y0, sag, n) {
    const N = 240; const pts = [];
    for (let i = 0; i <= N; i += 1) { const t = i / N; pts.push([t * w, y0 + Math.sin(Math.PI * ((t * n) % 1)) * sag]); }
    const at = (t) => { const f = Math.max(0, Math.min(1, t)) * N; const i = Math.min(N - 1, Math.floor(f)); const u = f - i; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u]; };
    return at;
  }
  // one depth of fir: twigs off the rope, each with needles along both sides that lean toward the tip, lit from above
  function boughs(at, w, s, depth, opt) {
    const L = [{ pal: PAL.back, n: w / 2.4, len: [17, 28], lw: 1.4, st: 9 }, { pal: PAL.mid, n: w / 3.2, len: [14, 23], lw: 1.25, st: 8 }, { pal: PAL.front, n: w / 5.5, len: [9, 16], lw: 1.05, st: 7 }][depth];
    const bins = L.pal.map(() => new Path2D()); const stem = new Path2D(); const frost = new Path2D();
    const n = Math.round(L.n * (opt.dens || 1));
    for (let k = 0; k < n; k += 1) {
      const [px, py] = at(Math.random());
      const a = Math.random() * TAU; let dx = Math.cos(a); let dy = Math.sin(a) * 0.7 + 0.16;
      let x = px + rnd(-3, 3) * s; let y = py + rnd(-3, 4) * s;
      const step = (rnd(L.len[0], L.len[1]) * s) / L.st;
      stem.moveTo(x, y);
      for (let i = 1; i <= L.st; i += 1) {
        dy += 0.04; const m = Math.hypot(dx, dy); dx /= m; dy /= m;
        x += dx * step; y += dy * step; stem.lineTo(x, y);
        const th = Math.atan2(dy, dx); const nl = s * rnd(4.2, 6.4) * (1 - (0.45 * i) / L.st);
        for (const side of [-1, 1]) {
          const ph = th + side * rnd(0.72, 1.05); const ex = x + Math.cos(ph) * nl; const ey = y + Math.sin(ph) * nl;
          const up = -Math.sin(ph);
          if (depth === 2 && up > 0.25 && Math.random() < (opt.frost || 0)) { frost.moveTo(x, y); frost.lineTo(ex, ey); continue; }
          const b = bins[Math.max(0, Math.min(3, Math.floor(((up + 1) / 2) * 4 + rnd(-0.7, 0.7))))]; b.moveTo(x, y); b.lineTo(ex, ey);
        }
      }
      // the soft new growth at the tip
      const th = Math.atan2(dy, dx);
      for (const f of [-0.35, 0, 0.35]) { const b = bins[3]; b.moveTo(x, y); b.lineTo(x + Math.cos(th + f) * 3.6 * s, y + Math.sin(th + f) * 3.6 * s); }
    }
    return { bins, stem, frost, pal: L.pal, lw: L.lw * s };
  }
  function drawBoughs(c, B, offs) {
    c.lineCap = 'round';
    offs.forEach((o) => {
      c.save(); c.translate(o, 0);
      c.strokeStyle = 'rgba(52,40,24,.9)'; c.lineWidth = B.lw * 0.9; c.stroke(B.stem);
      B.bins.forEach((p, i) => { c.strokeStyle = B.pal[i]; c.lineWidth = B.lw; c.stroke(p); });
      c.strokeStyle = 'rgba(236,242,246,.92)'; c.lineWidth = B.lw * 1.15; c.stroke(B.frost);
      c.restore();
    });
  }
  function ball(c, x, y, r, top, mid, bot) {
    const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
    g.addColorStop(0, top); g.addColorStop(0.45, mid); g.addColorStop(1, bot);
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  // holly: two glossy spiked leaves and a cluster of berries (red, or white snowberries)
  function holly(c, x, y, s, white, flip) {
    if (!white) {
      [-0.5, 0.45].forEach((a, i) => {
        c.save(); c.translate(x, y); c.rotate(a + (flip ? Math.PI : 0)); const l = (i ? 11 : 13) * s; const wd = 4.2 * s;
        c.beginPath(); c.moveTo(0, 0);
        for (let j = 0; j <= 6; j += 1) { const u = j / 6; c.lineTo(u * l, -Math.sin(u * Math.PI) * wd - (j % 2 ? 1.6 * s : 0)); }
        for (let j = 6; j >= 0; j -= 1) { const u = j / 6; c.lineTo(u * l, Math.sin(u * Math.PI) * wd + (j % 2 ? 1.6 * s : 0)); }
        const g = c.createLinearGradient(0, -wd, 0, wd); g.addColorStop(0, '#2E7444'); g.addColorStop(1, '#0F3B20');
        c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(190,230,190,.35)'; c.lineWidth = 0.6 * s; c.beginPath(); c.moveTo(1, 0); c.lineTo(l * 0.92, 0); c.stroke();
        c.restore();
      });
    }
    const n = white ? 5 : 4;
    for (let i = 0; i < n; i += 1) {
      const bx = x + Math.cos(i * 2.2) * 3 * s * (i ? 1 : 0); const by = y + Math.sin(i * 2.2) * 2.6 * s * (i ? 1 : 0); const r = rnd(2.2, 2.9) * s;
      if (white) ball(c, bx, by, r, '#FFFFFF', '#EEEBE4', '#9D998F'); else ball(c, bx, by, r, '#FF7A6E', '#C0141E', '#4E050B');
      c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(bx - r * 0.35, by - r * 0.4, r * 0.22, 0, TAU); c.fill();
    }
  }
  function cone(c, x, y, s, a, frost) {
    c.save(); c.translate(x, y); c.rotate(a);
    const g = c.createLinearGradient(-5 * s, 0, 5 * s, 0); g.addColorStop(0, '#2A180B'); g.addColorStop(0.45, '#6E4826'); g.addColorStop(1, '#22130A');
    c.fillStyle = g; c.beginPath(); c.ellipse(0, 7 * s, 4.6 * s, 8.5 * s, 0, 0, TAU); c.fill();
    for (let i = 0; i < 6; i += 1) {
      const yy = (1.5 + i * 2.4) * s; const ww = Math.sin(((i + 1) / 7) * Math.PI) * 4.6 * s;
      for (let j = -1; j <= 1; j += 1) {
        const xx = j * ww * 0.6;
        c.fillStyle = '#7C5530'; c.beginPath(); c.ellipse(xx, yy, ww * 0.42, 1.5 * s, 0, 0, Math.PI); c.fill();
        c.strokeStyle = 'rgba(20,10,4,.7)'; c.lineWidth = 0.5 * s; c.stroke();
        if (frost) { c.fillStyle = 'rgba(245,248,252,.9)'; c.beginPath(); c.arc(xx, yy + 1.2 * s, 0.8 * s, 0, TAU); c.fill(); }
      }
    }
    c.restore();
  }
  function snowClump(c, x, y, s) {
    for (let i = 0; i < 6; i += 1) { const r = rnd(1.8, 4.2) * s; ball(c, x + rnd(-6, 6) * s, y + rnd(-2, 1.5) * s, r, '#FFFFFF', '#F2F5F8', '#BFC9D4'); }
  }
  function pearls(c, at2, w, s, col) {
    const sp = 5.6 * s; const r = 2.3 * s; let prev = at2(0); let dist = sp;
    for (let i = 1; i <= 600; i += 1) {
      const p = at2(i / 600); dist += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p;
      if (dist >= sp) { dist = 0; if (col === 'gold') ball(c, p[0], p[1], r, '#FFF4C8', '#D4AE55', '#6B4E18'); else ball(c, p[0], p[1], r, '#FFFFFF', '#EFE9DC', '#8F877A'); }
    }
  }
  // a velvet bow: two loops with deep folds, a knot and notched tails
  function velvetBow(c, x, y, s, col) {
    [-1, 1].forEach((d) => {
      c.beginPath(); c.moveTo(x + d * 1 * s, y + 1 * s); c.lineTo(x + d * 7 * s, y + 2 * s);
      c.bezierCurveTo(x + d * 10 * s, y + 12 * s, x + d * 13 * s, y + 22 * s, x + d * 16 * s, y + 31 * s);
      c.lineTo(x + d * 10.5 * s, y + 26.5 * s); c.lineTo(x + d * 6.5 * s, y + 32 * s);
      c.bezierCurveTo(x + d * 5 * s, y + 22 * s, x + d * 2 * s, y + 10 * s, x + d * 1 * s, y + 1 * s);
      const g = c.createLinearGradient(x, y, x + d * 16 * s, y + 4 * s); g.addColorStop(0, tone(col, 0.45)); g.addColorStop(0.4, col); g.addColorStop(0.7, tone(col, 1.22)); g.addColorStop(1, tone(col, 0.5));
      c.fillStyle = g; c.fill();
      c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 1.1 * s; c.beginPath(); c.moveTo(x + d * 4 * s, y + 4 * s); c.quadraticCurveTo(x + d * 8 * s, y + 18 * s, x + d * 10.5 * s, y + 26 * s); c.stroke();
    });
    [-1, 1].forEach((d) => {
      c.beginPath(); c.moveTo(x, y);
      c.bezierCurveTo(x + d * 6 * s, y - 15 * s, x + d * 23 * s, y - 17 * s, x + d * 22 * s, y - 4 * s);
      c.bezierCurveTo(x + d * 21 * s, y + 7 * s, x + d * 8 * s, y + 7 * s, x, y + 1 * s);
      const g = c.createRadialGradient(x + d * 12 * s, y - 5 * s, 0, x + d * 12 * s, y - 5 * s, 13 * s);
      g.addColorStop(0, tone(col, 0.28)); g.addColorStop(0.5, tone(col, 0.85)); g.addColorStop(0.82, tone(col, 1.28)); g.addColorStop(1, tone(col, 0.55));
      c.fillStyle = g; c.fill();
      c.fillStyle = tone(col, 0.22); c.globalAlpha = 0.8; c.beginPath(); c.ellipse(x + d * 12.5 * s, y - 4 * s, 4.6 * s, 2.6 * s, d * 0.15, 0, TAU); c.fill(); c.globalAlpha = 1;
      c.strokeStyle = 'rgba(255,205,200,.32)'; c.lineWidth = 1.3 * s; c.beginPath(); c.moveTo(x + d * 3 * s, y - 6 * s); c.bezierCurveTo(x + d * 8 * s, y - 14 * s, x + d * 18 * s, y - 14 * s, x + d * 20.5 * s, y - 7 * s); c.stroke();
    });
    const g = c.createRadialGradient(x - 1.5 * s, y - 2.5 * s, 0, x, y, 6.5 * s); g.addColorStop(0, tone(col, 1.35)); g.addColorStop(0.6, col); g.addColorStop(1, tone(col, 0.4));
    c.fillStyle = g; c.beginPath(); c.ellipse(x, y - 0.5 * s, 4.8 * s, 6 * s, 0, 0, TAU); c.fill();
  }
  // ornaments, each drawn once into its own little picture with the hook at the top middle
  function capTop(c, x, y, r) {
    const cw = Math.max(3, r * 0.52); const ch = Math.max(2, r * 0.3);
    c.strokeStyle = '#C9A85A'; c.lineWidth = 0.8; c.beginPath(); c.arc(x, y + 0.6, cw * 0.24, Math.PI, 0); c.stroke();
    const g = c.createLinearGradient(x - cw / 2, 0, x + cw / 2, 0);
    g.addColorStop(0, '#5E4518'); g.addColorStop(0.3, '#EAD38E'); g.addColorStop(0.55, '#B08A3A'); g.addColorStop(0.78, '#F5E6B2'); g.addColorStop(1, '#6E5320');
    c.fillStyle = g; c.fillRect(x - cw / 2, y, cw, ch);
    c.strokeStyle = 'rgba(60,40,10,.5)'; c.lineWidth = 0.4;
    for (let i = 1; i < 5; i += 1) { const xx = x - cw / 2 + (cw * i) / 5; c.beginPath(); c.moveTo(xx, y); c.lineTo(xx, y + ch); c.stroke(); }
    return ch;
  }
  function glass(c, x, y, r, col, band) {
    ball(c, x, y, r, tone(col, 1.7), col, tone(col, 0.28));
    c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip();
    if (band) {
      const g = c.createLinearGradient(x - r, 0, x + r, 0); g.addColorStop(0, tone(band, 0.35)); g.addColorStop(0.35, tone(band, 1.15)); g.addColorStop(1, tone(band, 0.3));
      c.fillStyle = g; c.beginPath(); c.ellipse(x, y + r * 0.05, r * 1.1, r * 0.24, 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,240,200,.75)'; c.fillRect(x - r, y - r * 0.27, r * 2, r * 0.05); c.fillRect(x - r, y + r * 0.32, r * 2, r * 0.05);
    }
    const b = c.createRadialGradient(x + r * 0.35, y + r * 0.5, 0, x + r * 0.35, y + r * 0.5, r * 0.75); b.addColorStop(0, 'rgba(255,214,150,.38)'); b.addColorStop(1, 'rgba(255,214,150,0)');
    c.fillStyle = b; c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();
    c.save(); c.translate(x - r * 0.38, y - r * 0.42); c.rotate(-0.7);
    const h = c.createRadialGradient(0, 0, 0, 0, 0, r * 0.34); h.addColorStop(0, 'rgba(255,255,255,.9)'); h.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = h; c.beginPath(); c.ellipse(0, 0, r * 0.34, r * 0.18, 0, 0, TAU); c.fill(); c.restore();
    c.fillStyle = 'rgba(255,255,255,.95)'; c.beginPath(); c.arc(x - r * 0.46, y - r * 0.46, r * 0.07, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = Math.max(0.5, r * 0.06); c.beginPath(); c.arc(x, y, r - 0.3, 0, TAU); c.stroke();
  }
  function frosted(c, x, y, r) {
    ball(c, x, y, r, '#FFFFFF', '#E9EDF1', '#8E9AA8');
    for (let i = 0; i < r * 3; i += 1) { const a = Math.random() * TAU; const d = Math.sqrt(Math.random()) * r * 0.9; c.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.95)' : 'rgba(214,190,130,.8)'; c.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.7, 0.7); }
    c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(x - r * 0.42, y - r * 0.44, r * 0.16, 0, TAU); c.fill();
  }
  function flake(c, x, y, r) {
    c.save(); c.translate(x, y); c.lineCap = 'round';
    c.shadowColor = 'rgba(255,255,255,.7)'; c.shadowBlur = 3;
    c.strokeStyle = '#F7FAFD'; c.lineWidth = Math.max(0.9, r * 0.13);
    for (let i = 0; i < 6; i += 1) {
      c.rotate(TAU / 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -r);
      c.moveTo(0, -r * 0.55); c.lineTo(-r * 0.28, -r * 0.78); c.moveTo(0, -r * 0.55); c.lineTo(r * 0.28, -r * 0.78); c.stroke();
    }
    c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(0, 0, r * 0.16, 0, TAU); c.fill();
    c.restore();
  }
  function star(c, x, y, r) {
    const pts = []; for (let i = 0; i < 10; i += 1) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.45 : r; pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); }
    for (let i = 0; i < 10; i += 1) {
      const p1 = pts[i]; const p2 = pts[(i + 1) % 10];
      c.fillStyle = i % 2 ? '#B48A35' : '#F3DC94'; c.beginPath(); c.moveTo(x, y); c.lineTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); c.closePath(); c.fill();
    }
    c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(x - r * 0.12, y - r * 0.2, r * 0.09, 0, TAU); c.fill();
  }
  function ornament(kind, col, r, L) {
    const w = Math.ceil(r * 2.8 + 4); const h = Math.ceil(L + r * 2.6 + 6); const o = blank(w, h); const c = o.x; const cx = w / 2;
    c.strokeStyle = 'rgba(236,214,160,.85)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(cx, 0); c.lineTo(cx, L); c.stroke();
    if (kind === 'flake') flake(c, cx, L + r * 1.1, r * 1.1);
    else if (kind === 'star') star(c, cx, L + r * 1.1, r * 1.15);
    else { const ch = capTop(c, cx, L, r); const y = L + ch + r * 0.92; if (kind === 'frost') frosted(c, cx, y, r); else glass(c, cx, y, r, col, kind === 'band' ? (col === '#F4EFE6' ? '#B3121C' : '#E8D6AE') : null); }
    return { spr: o.cv, sw: w, sh: h, hx: cx };
  }
  const GLOW = WARM.map((col) => { const s = document.createElement('canvas'); s.width = s.height = 64; const k = s.getContext('2d'); const g = k.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, `rgba(${col},1)`); g.addColorStop(0.14, `rgba(${col},.6)`); g.addColorStop(0.45, `rgba(${col},.14)`); g.addColorStop(1, `rgba(${col},0)`); k.fillStyle = g; k.fillRect(0, 0, 64, 64); return s; });
  const BULB = WARM.map((col) => { const s = document.createElement('canvas'); s.width = 20; s.height = 28; const k = s.getContext('2d'); const g = k.createRadialGradient(10, 13, 0, 10, 14, 10); g.addColorStop(0, '#FFFDF2'); g.addColorStop(0.45, `rgba(${col},1)`); g.addColorStop(1, `rgba(${col},.15)`); k.fillStyle = g; k.beginPath(); k.ellipse(10, 15, 6.5, 10, 0, 0, TAU); k.fill(); k.fillStyle = 'rgba(255,255,255,.9)'; k.beginPath(); k.arc(8, 11, 1.6, 0, TAU); k.fill(); return s; });
  function paintLights(c, lights, t, still2, s) {
    const R = 15 * s;
    c.globalCompositeOperation = 'lighter';
    lights.forEach((b, i) => {
      const a = still2 ? 0.85 : 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t / (650 + (i % 7) * 95) + i * 1.7));
      c.globalAlpha = a * (b.hid ? 0.55 : 0.9); c.drawImage(GLOW[b.c], b.x - R, b.y - R, R * 2, R * 2);
    });
    c.globalCompositeOperation = 'source-over';
    lights.forEach((b) => { if (b.hid) return; c.globalAlpha = 0.95; c.drawImage(BULB[b.c], b.x - 2.6 * s, b.y - 2.6 * s, 5.2 * s, 7.3 * s); });
    c.globalAlpha = 1;
  }
  /* Build a dressed garland w x h. r: { y0, sag, n, s, frost, dens, wrap, bows:[t], bowCol, holly:[t], snowberry:[t],
   * cones:[t], clumps, pearls:'white'|'gold'|null, gap, orns:[[t, kind, col]] }. Returns the picture and what moves. */
  function dressed(w, h, r, dpr) {
    const at = rope(w, r.y0, r.sag, r.n); const s = r.s;
    const B = blank(w, h, dpr); const c = B.x; const offs = r.wrap ? [-w, 0, w] : [0];
    const pick = (t) => at(t);
    drawBoughs(c, boughs(at, w, s, 0, r), offs);
    (r.cones || []).forEach((t) => { const [x, y] = pick(t); cone(c, x + rnd(-4, 4) * s, y + 2 * s, s, rnd(-0.5, 0.5), r.frost > 0.3); });
    drawBoughs(c, boughs(at, w, s, 1, r), offs);
    // the wire of the fairy lights, woven in and out of the boughs
    const wire = (t) => { const [x, y] = at(t); return [x, y + Math.sin((t * w) / (17 * s)) * 3.5 * s + 2 * s]; };
    c.strokeStyle = 'rgba(14,20,12,.9)'; c.lineWidth = 0.8 * s; c.beginPath();
    for (let i = 0; i <= 400; i += 1) { const [x, y] = wire(i / 400); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
    c.stroke();
    const lights = [];
    if (r.gap) {
      for (let x = r.gap / 2; x < w; x += r.gap * rnd(0.8, 1.2)) {
        if (r.wrap && (x < 8 || x > w - 8)) continue;
        const [bx, by] = wire(x / w); lights.push({ x: bx, y: by + 3 * s, c: lights.length % 3, hid: Math.random() < 0.3 });
        c.fillStyle = '#1C2A18'; c.fillRect(bx - 1.3 * s, by - 0.5 * s, 2.6 * s, 3 * s);
      }
    }
    if (r.pearls) {
      const n = r.n;
      pearls(c, (t) => { const [x] = at(t); return [x, r.y0 + 5 * s + Math.sin(Math.PI * ((t * n) % 1)) * (r.sag + 9 * s)]; }, w, s, r.pearls);
    }
    if (r.ribbon) {
      // a velvet ribbon twisting round the boughs: wide and bright where it faces us, thin and dark where it turns away
      const per = w / Math.max(1, Math.round(w / (44 * s))); const st = 1.4;
      for (let x = 0; x < w; x += st) {
        const f = (xx) => { const ph = (xx / per) * TAU; const [, y] = at(xx / w); return [y + Math.sin(ph) * 5 * s - s, Math.cos(ph)]; };
        const [y1, c1] = f(x); const [y2, c2] = f(x + st); const w1 = 4.8 * s * (0.3 + 0.7 * Math.abs(c1)); const w2 = 4.8 * s * (0.3 + 0.7 * Math.abs(c2));
        c.fillStyle = tone(r.ribbon, c1 > 0 ? 0.6 + 0.75 * c1 : 0.42);
        c.beginPath(); c.moveTo(x, y1 - w1 / 2); c.lineTo(x + st + 0.4, y2 - w2 / 2); c.lineTo(x + st + 0.4, y2 + w2 / 2); c.lineTo(x, y1 + w1 / 2); c.fill();
      }
    }
    drawBoughs(c, boughs(at, w, s, 2, r), offs);
    for (let i = 0; i < (r.clumps || 0); i += 1) { const t = r.wrap ? rnd(0.05, 0.95) : Math.random(); const [x, y] = at(t); snowClump(c, x, y - 5 * s, s); }
    (r.holly || []).forEach((t, i) => { const [x, y] = at(t); holly(c, x, y - 1 * s, s, false, i % 2); });
    (r.snowberry || []).forEach((t) => { const [x, y] = at(t); holly(c, x, y + 1 * s, s * 0.9, true); });
    (r.bows || []).forEach((t) => { const [x, y] = at(t); velvetBow(c, x, y - 2 * s, s, r.bowCol); });
    // a soft shadow under the whole garland, then the picture itself
    const base = blank(w, h, dpr);
    base.x.setTransform(1, 0, 0, 1, 0, 0);
    base.x.shadowColor = 'rgba(0,0,0,.4)'; base.x.shadowBlur = 5 * base.d; base.x.shadowOffsetY = 3 * base.d;
    base.x.drawImage(B.cv, 0, 0); base.x.shadowColor = 'rgba(0,0,0,0)';
    base.x.setTransform(base.d, 0, 0, base.d, 0, 0);
    const orns = (r.orns || []).map(([t, kind, col], i) => {
      const [x, y] = at(t); const rr = (kind === 'flake' || kind === 'star' ? rnd(6.5, 9) : rnd(7, 11)) * s * (r.ornK || 1);
      const L = (r.orL ? rnd(r.orL[0], r.orL[1]) : rnd(5, 18)) * s; const o = ornament(kind, col, rr, L);
      return { ...o, x, y: y + 2 * s, p: i * 1.9 + Math.random() };
    });
    return { base: base.cv, ctx: base.x, d: base.d, at, w, h, s, lights, orns };
  }
  function orsPalette() {
    return NOEL()
      ? { red: '#9E1B24', red2: '#7A1018', gold: '#C9A04E', champ: '#E8D6AE', silver: '#C9CED6', white: '#F4EFE6', bow: '#8E1620' }
      : { red: '#B3121C', red2: '#8E0D15', gold: '#D9A93E', champ: '#1E6B43', silver: '#AEB9C8', white: '#F4EFE6', bow: '#B3121C' };
  }

  /* ---------- the menu items' garlands: six different dressings, so no two neighbours look alike ---------- */
  let cardKey = ''; const cardUrls = [];
  function cardGarland() {
    const key = NOEL() ? 'noel' : 'std';
    if (key === cardKey) return; cardKey = key;
    const P = orsPalette(); const W = 840; const Hh = 70;
    const base = { y0: 24, sag: 8, n: 2, s: 0.95, wrap: true, gap: 24, orL: [3, 10], ornK: 0.9, frost: 0.22, clumps: 3 };
    const recipes = [
      // 1 classic: red velvet ribbon, red bow, red and gold glass
      { ribbon: P.bow, bows: [0.5], bowCol: P.bow, holly: [0.2, 0.8], orns: [[0.12, 'glass', P.red], [0.3, 'glass', P.gold], [0.38, 'band', P.white], [0.64, 'glass', P.red], [0.72, 'glass', P.gold], [0.9, 'band', P.white]] },
      // 2 snowfall: white pearls, snowflakes, frosted glass and snowberries
      { pearls: 'white', frost: 0.5, clumps: 8, snowberry: [0.25, 0.75], holly: [0.5], orns: [[0.1, 'flake'], [0.3, 'frost'], [0.42, 'glass', P.red], [0.6, 'flake'], [0.72, 'frost'], [0.88, 'glass', P.red]] },
      // 3 deep snow: boughs heavy with snow, red bow, silver and red
      { bows: [0.5], bowCol: P.bow, frost: 0.85, clumps: 18, holly: [0.22, 0.78], orns: [[0.12, 'frost'], [0.3, 'glass', P.silver], [0.38, 'glass', P.red], [0.64, 'frost'], [0.72, 'glass', P.red], [0.88, 'glass', P.silver]] },
      // 4 woodland: gold ribbon, gold bows, pine cones, red and white striped glass
      { ribbon: P.gold, bows: [0.25, 0.75], bowCol: P.gold, cones: [0.1, 0.42, 0.58, 0.9], holly: [0.5], orns: [[0.14, 'band', P.white], [0.36, 'glass', P.red], [0.64, 'band', P.white], [0.86, 'glass', P.red]] },
      // 5 candy: white satin ribbon, two red bows, red glass and white pearls
      { ribbon: P.white, pearls: 'white', bows: [0.25, 0.75], bowCol: P.bow, snowberry: [0.5], holly: [0.08, 0.92], orns: [[0.12, 'glass', P.red], [0.38, 'frost'], [0.5, 'band', P.red], [0.62, 'frost'], [0.88, 'glass', P.red]] },
      // 6 gold night: gold pearls, gold stars, champagne glass, a red bow
      { pearls: 'gold', bows: [0.5], bowCol: P.bow, snowberry: [0.2, 0.8], holly: [0.35, 0.65], gap: 18, orns: [[0.1, 'star'], [0.28, 'glass', P.champ], [0.4, 'glass', P.red], [0.6, 'glass', P.red], [0.72, 'glass', P.champ], [0.9, 'star']] },
    ];
    cardUrls.splice(0).forEach((u) => URL.revokeObjectURL(u));
    recipes.forEach((rc, i) => {
      const g = dressed(W, Hh, { ...base, ...rc }, Math.min(2, DPR() * 1.25));
      const k = g.ctx; paintLights(k, g.lights, 0, true, g.s);
      g.orns.forEach((o) => { k.save(); k.translate(o.x, o.y); k.rotate(Math.sin(o.p) * 0.06); k.drawImage(o.spr, -o.hx, 0, o.sw, o.sh); k.restore(); });
      const set = (u) => { H.style.setProperty(`--x-gar${i + 1}`, `url(${u})`); if (!i) H.style.setProperty('--x-gar', `url(${u})`); };
      if (g.base.toBlob) g.base.toBlob((b) => { if (!b) return; const u = URL.createObjectURL(b); cardUrls.push(u); set(u); }, 'image/png');
      else set(g.base.toDataURL());
    });
  }

  /* ---------- the wind (15 Dec 2026): one breeze for the whole page. A steady drift with slow swells, and now and then
   * a gust that rolls across the screen; the garland, its baubles and the snow all answer to it. ---------- */
  const WIND = { gusts: [], next: 0 };
  function windAt(x, t) {
    let v = 0.32 + 0.12 * Math.sin(t / 5300) + 0.08 * Math.sin(t / 1900 + 1.3) + 0.04 * Math.sin(t / 2300 + x / 620);
    for (const g of WIND.gusts) {
      const k = (t - g.t0) / g.dur; if (k < 0 || k > 1) continue;
      const cx = g.x0 + g.v * (t - g.t0); const dd = (x - cx) / g.wid;
      v += g.a * Math.sin(Math.PI * k) * Math.exp(-dd * dd);
    }
    return v;
  }
  function windTick(t) {
    for (let i = WIND.gusts.length - 1; i >= 0; i -= 1) if (t - WIND.gusts[i].t0 > WIND.gusts[i].dur) WIND.gusts.splice(i, 1);
    if (t > WIND.next) {
      WIND.next = t + rnd(7000, 15000); const w = window.innerWidth;
      WIND.gusts.push({ t0: t, dur: rnd(4200, 6500), x0: -w * 0.3, v: rnd(0.22, 0.38), wid: Math.max(360, w * 0.45), a: rnd(0.25, 0.6) });
    }
  }
  function gust(x, a, t) { if (WIND.gusts.length < 8) WIND.gusts.push({ t0: t, dur: 900, x0: x, v: 0.12, wid: 140, a }); }

  /* ---------- the garland under the top bar: swags meeting at velvet bows, heavy with baubles. Since 15 Dec it is
   * alive: the rope is a row of springs tied down at the bows, so the wind lifts and ruffles the swags, a gust rolls
   * along them, the robin and the squirrel weigh it down where they stand and set it bouncing as they hop, Santa's
   * sleigh pulls it in his wake, a finger or the mouse brushing past ripples it, and a scroll gives it a shake. The
   * baubles swing like real pendulums on their hooks, the fairy lights shimmer like old filament bulbs, sputter when
   * the bough is shaken and a few tired ones blink out now and then, and snow that settles on it is shaken off in puffs.
   * The picture is drawn once; each frame only moves narrow strips of it, so it stays light on phones. ---------- */
  let G = null; let gar = null; const GH = 108; const PAD = 14;
  const lite = (() => { const cn = navigator.connection || {}; return LITE() || Boolean(cn.saveData) || (navigator.hardwareConcurrency || 8) <= 4; })();
  function topGarland() {
    if (!G) { G = document.createElement('canvas'); G.id = 'xmas-garland'; G.setAttribute('aria-hidden', 'true'); document.body.appendChild(G); }
    const w = window.innerWidth; const phone = w < 700; const s = phone ? 0.8 : 1;
    const n = Math.max(1, Math.round(w / (phone ? 230 : 380)));
    const P = orsPalette();
    const kinds = [['glass', P.red], ['frost'], ['glass', P.gold], ['band', P.white], ['flake'], ['glass', P.champ], ['glass', P.red2], ['star'], ['frost'], ['glass', P.silver], ['band', P.red], ['glass', P.red]];
    const orns = []; const holly2 = []; const berries = []; const cones = []; const bows = [];
    let q = 0;
    for (let i = 0; i < n; i += 1) {
      const a = i / n; const span = 1 / n;
      [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].forEach((l) => { if (Math.random() < 0.9) { orns.push([a + span * (l + rnd(-0.04, 0.04)), ...kinds[q % kinds.length]]); q += 1; } });
      holly2.push(a + span * rnd(0.2, 0.3), a + span * rnd(0.62, 0.72)); berries.push(a + span * rnd(0.4, 0.55), a + span * rnd(0.82, 0.9));
      if (Math.random() < 0.6) cones.push(a + span * rnd(0.1, 0.9));
      if (i) { bows.push(a); orns.push([a - span * 0.07, 'glass', P.gold], [a + span * 0.07, 'glass', P.red]); }
    }
    gar = dressed(w, GH, { y0: 30, sag: phone ? 12 : 16, n, s, frost: 0.35, clumps: Math.round(n * 6), gap: phone ? 20 : 24, pearls: 'white', ribbon: P.bow, bows, bowCol: P.bow, holly: holly2, snowberry: berries, cones, orns, orL: [5, 26] });
    sizeCanvas(G, w, GH + PAD * 2, gar.d); gar.x = G.getContext('2d'); gar.look = NOEL() ? 'noel' : 'std'; gar.n = n;
    // the springs: one every 12 px (14 on phones), tied down hard at the bows and the screen's edges
    const ND = LITE() ? 16 : phone ? 14 : 12; const N = Math.ceil(w / ND) + 1; // 16 in the app's lighter mode on Android
    gar.nd = ND; gar.N = N; gar.dy = new Float32Array(N); gar.vy = new Float32Array(N); gar.dx = new Float32Array(N); gar.vx = new Float32Array(N);
    gar.free = new Float32Array(N); gar.snow = new Float32Array(N); gar.push = new Float32Array(N); gar.wt = new Float32Array(N);
    for (let i = 0; i < N; i += 1) { const u = Math.min(1, (i * ND) / w); gar.free[i] = Math.sin(Math.PI * frac(u * n)) ** 0.8; gar.snow[i] = Math.random() * 0.4; }
    gar.sw = lite || phone ? 8 : 6; // the width of each strip that moves
    gar.lights.forEach((b, i) => { b.p = Math.random() * TAU; b.sh = 0; b.out = 0; b.tired = Math.random() < 0.06; b.ph = i * 0.37; });
    gar.orns.forEach((o) => { o.th = rnd(-0.05, 0.05); o.w = 0; o.len = Math.max(10, o.sh * 0.62); o.pvx = 0; o.pvy = 0; });
    // each swag (bow to bow) moves as one heavy piece of rope: a slow main swing and a softer second one, so the rope
    // always bends in smooth curves and can never shiver or tear
    gar.imp = new Float32Array(N); gar.sid = new Int16Array(N); gar.s1 = new Float32Array(N); gar.s2 = new Float32Array(N);
    gar.modes = Array.from({ length: n }, (_, j) => ({ q1: 0, v1: 0, q2: 0, v2: 0, p: 0, vp: 0, n1: 0, n2: 0, c1: 0, mid: ((j + 0.5) / n) * w,
      w1: TAU * rnd(0.78, 0.92), w2: TAU * rnd(1.45, 1.7), wp: TAU * rnd(0.55, 0.68) }));
    for (let i = 0; i < N; i += 1) {
      const f = Math.min(1, (i * ND) / w) * n; const j = Math.min(n - 1, Math.floor(f)); const uu = f - j;
      gar.sid[i] = j; gar.s1[i] = Math.sin(Math.PI * uu); gar.s2[i] = Math.sin(TAU * uu);
      const md = gar.modes[j]; md.n1 += gar.s1[i] ** 2; md.n2 += gar.s2[i] ** 2; md.c1 += 1;
    }
    gar.sdy = gar.dy; gar.sdx = gar.dx; gar.svx = gar.vx; gar.svy = gar.vy;
    gar.top = 0; gar.last = 0; gar.puffs = []; gar.acc = 0; gar.scr = 0; gar.scrT = 0;
    paintGarland(0, 0);
  }
  // where the rope has moved to at x (in the garland's own pixels)
  function sampleAt(arr, x) {
    if (!gar) return 0; const f = Math.max(0, Math.min(gar.N - 1.001, x / gar.nd)); const i = Math.floor(f); const u = f - i;
    return arr[i] + (arr[i + 1] - arr[i]) * u;
  }
  function nodeNear(x) { return gar ? Math.max(0, Math.min(gar.N - 1, Math.round(x / gar.nd))) : 0; }
  // a push on the rope: imp in px/s, + is down; spread over rad px
  function poke(x, imp, rad) {
    if (!gar || still()) return; const r = Math.max(40, rad || 40); const i0 = Math.floor((x - r * 2.5) / gar.nd); const i1 = Math.ceil((x + r * 2.5) / gar.nd);
    for (let i = Math.max(1, i0); i <= Math.min(gar.N - 2, i1); i += 1) { const dd = (i * gar.nd - x) / r; gar.imp[i] += imp * Math.exp(-dd * dd) * (0.2 + 0.8 * gar.free[i]); }
  }
  // a weight resting on the rope for this frame (the robin sitting, the squirrel's paws)
  function weigh(x, px) { if (!gar) return; const i = nodeNear(x); gar.wt[i] += px; if (i > 0) gar.wt[i - 1] += px * 0.5; if (i < gar.N - 1) gar.wt[i + 1] += px * 0.5; }
  function stepGarland(t, dt) {
    const g = gar; const N = g.N; const M = g.modes; const H2 = 1 / 240; const kl = g.nd / 25;
    // what rests on, pushes and knocks each swag this frame, as amounts for its two swings
    for (const md of M) { md.L1 = 0; md.L2 = 0; md.F1 = 0; md.F2 = 0; md.I1 = 0; md.I2 = 0; }
    for (let i = 1; i < N - 1; i += 1) {
      const md = M[g.sid[i]]; const a = g.s1[i]; const b = g.s2[i];
      const load = g.wt[i] + g.snow[i] * g.free[i] * 1.2 * (md.c1 ? 1 / (md.c1 * kl * 0.64) : 0);
      md.L1 += load * a * kl; md.L2 += load * b * kl; md.F1 += g.push[i] * a; md.F2 += g.push[i] * b; md.I1 += g.imp[i] * a; md.I2 += g.imp[i] * b;
    }
    g.wt.fill(0); g.push.fill(0); g.imp.fill(0);
    // a scroll gives at most one soft nudge every 0.4 s
    let nudge = 0; if (g.scr && t - g.scrT > 400) { nudge = Math.max(-8, Math.min(8, -g.scr * 0.05)); g.scr = 0; g.scrT = t; }
    const cl = (v, m) => Math.max(-m, Math.min(m, v));
    for (const md of M) {
      const n1 = Math.max(0.5, md.n1); const n2 = Math.max(0.5, md.n2);
      md.F1 = cl(md.F1 / n1, 400); md.F2 = cl(md.F2 / n2, 300);
      md.v1 = cl(md.v1 + md.I1 / n1 + nudge, 60); md.v2 = cl(md.v2 + md.I2 / n2, 40);
    }
    // move every swag on a fixed small step, so a slow phone or a fast screen moves it the same way
    g.acc = Math.min(0.1, g.acc + dt);
    while (g.acc >= H2) {
      g.acc -= H2; const tt = t - g.acc * 1000;
      for (const md of M) {
        const W = windAt(md.mid, tt);
        md.v1 += (md.w1 * md.w1 * (-W * 2.4 + md.L1 - md.q1) - 0.4 * md.w1 * md.v1 + md.F1) * H2; md.q1 = cl(md.q1 + md.v1 * H2, PAD - 3);
        md.v2 += (md.w2 * md.w2 * (md.L2 - md.q2) - 0.5 * md.w2 * md.v2 + md.F2) * H2; md.q2 = cl(md.q2 + md.v2 * H2, 6);
        md.vp += (md.wp * md.wp * (W * 2.6 - md.p) - 0.4 * md.wp * md.vp) * H2; md.p = cl(md.p + md.vp * H2, 10);
      }
    }
    // back onto the rope, with a slow ripple that the breeze runs along it
    for (let i = 0; i < N; i += 1) {
      const md = M[g.sid[i]]; const a = g.s1[i]; const b = g.s2[i]; const x = i * g.nd; const fr = g.free[i];
      const rf = fr ? fr * windAt(x, t) * 0.9 * Math.sin(t * 0.0021 - x * 0.0075) : 0;
      g.dy[i] = md.q1 * a + md.q2 * b + rf; g.vy[i] = md.v1 * a + md.v2 * b; g.dx[i] = md.p * a; g.vx[i] = md.vp * a;
    }
    // a hard shake throws the settled snow off in a puff
    for (let i = 1; i < N - 1; i += 1) {
      if (g.snow[i] > 0.25 && Math.abs(g.vy[i]) > 24 && g.puffs.length < 120) {
        const x = i * g.nd + g.dx[i]; const [, y] = g.at(Math.min(1, (i * g.nd) / g.w));
        for (let j = 0; j < 3 + Math.round(g.snow[i] * 5); j += 1) g.puffs.push({ x: x + rnd(-6, 6), y: PAD + y + g.dy[i] + rnd(-2, 6), vx: rnd(-14, 14) + windAt(x, t) * 16, vy: rnd(-10, 18), r: rnd(0.8, 2.2), a: 1 });
        g.snow[i] = 0;
      } else g.snow[i] = Math.min(1, g.snow[i] + dt * 0.004);
    }
  }
  function lightLevel(b, t, shake) {
    // an old filament bulb: a slow glow, a fine shimmer, a gentle chase along the string
    let v = 0.78 + 0.1 * Math.sin(t / (1100 + (b.ph % 5) * 140) + b.p) + 0.05 * Math.sin(t / 97 + b.p * 3) + 0.08 * Math.sin(t / 780 - b.x / 70);
    b.sh = Math.max(0, Math.max(b.sh * 0.92, shake)); // a shaken wire makes it sputter
    if (b.sh > 0.3) v *= 1 - (b.sh - 0.3) * 0.5 * (0.5 + 0.5 * Math.sin(t / 60 + b.p));
    if (b.tired) { if (b.out > 0) { b.out -= 16; const e = Math.min(1, b.out / 120, (b.ot - b.out) / 120); v *= 1 - e * (0.82 + 0.1 * Math.sin(t / 140 + b.p)); } else if (Math.random() < 0.0015) { b.out = rnd(900, 2600); b.ot = b.out; } }
    return Math.max(0.05, Math.min(1, v));
  }
  function paintGarland(t, dt) {
    if (!gar) return;
    const g = gar; const k = g.x; const d = g.d; const m = still() ? 0 : 1; const w = g.w;
    if (m && dt > 0) {
      windTick(t); stepGarland(t, dt);
    }
    k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, G.width, G.height);
    // the picture, in narrow strips that follow the rope
    const sw = g.sw; const bh = g.base.height;
    // each strip's two edges follow the rope and are snapped to whole screen pixels, so neighbours meet exactly:
    // no gaps and no doubled shadow between them
    let e0 = Math.round((m ? sampleAt(g.sdx, 0) : 0) * d);
    for (let x = 0; x < w; x += sw) {
      const ww = Math.min(sw, w - x); const cx = x + ww / 2;
      const e1 = Math.round((x + ww + (m ? sampleAt(g.sdx, x + ww) : 0)) * d);
      const oy = m ? sampleAt(g.sdy, cx) : 0; const sx = Math.round(x * d); const sw2 = Math.max(1, Math.round((x + ww) * d) - sx);
      if (e1 > e0) k.drawImage(g.base, sx, 0, Math.min(sw2, g.base.width - sx), bh, e0, (PAD + oy) * d, e1 - e0, bh);
      e0 = e1;
    }
    k.setTransform(d, 0, 0, d, 0, 0);
    // the fairy lights, riding the wire
    const R = 15 * g.s;
    const pos = g.lights.map((b) => { const ox = m ? sampleAt(g.sdx, b.x) : 0; const oy = m ? sampleAt(g.sdy, b.x) : 0; const sh = m ? Math.min(1, Math.abs(sampleAt(g.svy, b.x)) / 60) : 0; return [b.x + ox, PAD + b.y + oy, m ? lightLevel(b, t, sh) : 0.85]; });
    k.globalCompositeOperation = 'lighter';
    g.lights.forEach((b, i) => { const [x, y, v] = pos[i]; k.globalAlpha = v * (b.hid ? 0.55 : 0.92); const rr = R * (0.85 + v * 0.35); k.drawImage(GLOW[b.c], x - rr, y - rr, rr * 2, rr * 2); });
    k.globalCompositeOperation = 'source-over';
    g.lights.forEach((b, i) => { if (b.hid) return; const [x, y, v] = pos[i]; k.globalAlpha = 0.35 + v * 0.62; k.drawImage(BULB[b.c], x - 2.6 * g.s, y - 2.6 * g.s, 5.2 * g.s, 7.3 * g.s); });
    k.globalAlpha = 1;
    // the baubles: pendulums on their hooks, rocked by the rope's own movement and leaned by the wind
    g.orns.forEach((o) => {
      const ox = m ? sampleAt(g.sdx, o.x) : 0; const oy = m ? sampleAt(g.sdy, o.x) : 0;
      if (m && dt > 0) {
        const vx = sampleAt(g.svx, o.x); const vy = sampleAt(g.svy, o.x);
        o.ax = (o.ax || 0) * 0.8 + ((vx - o.pvx) / dt) * 0.2; o.ay = (o.ay || 0) * 0.8 + ((vy - o.pvy) / dt) * 0.2; const ax = o.ax; const ay = o.ay; o.pvx = vx; o.pvy = vy;
        const W = windAt(o.x, t); const geff = Math.max(400, 1900 + ay);
        const acc = -(geff / o.len) * Math.sin(o.th) - (ax / o.len) * Math.cos(o.th) - 2.6 * o.w + W * (2.2 + 1.4 * Math.sin(t / 430 + o.p)) * (o.len / 30);
        o.w += Math.max(-30, Math.min(30, acc)) * dt; o.th = Math.max(-0.7, Math.min(0.7, o.th + o.w * dt));
      }
      k.save(); k.translate(o.x + ox, o.y + PAD + oy); k.rotate(m ? o.th : 0); k.drawImage(o.spr, -o.hx, 0, o.sw, o.sh); k.restore();
    });
    // snow shaken off the boughs
    if (g.puffs.length) {
      k.fillStyle = '#FFFFFF';
      for (let i = g.puffs.length - 1; i >= 0; i -= 1) {
        const p = g.puffs[i]; p.vy += 60 * dt; p.vx *= 1 - dt * 1.5; p.x += p.vx * dt; p.y += p.vy * dt; p.a -= dt * 0.9;
        if (p.a <= 0 || p.y > GH + PAD * 2) { g.puffs.splice(i, 1); continue; }
        k.globalAlpha = p.a * 0.9; k.beginPath(); k.arc(p.x, p.y, p.r, 0, TAU); k.fill();
      }
      k.globalAlpha = 1;
    }
  }
  // the rope's height on the screen at x, for the snow to land on
  function ropeY(x) { if (!gar || !G) return -1e9; const ww = gar.w; const [, y] = gar.at(Math.max(0, Math.min(1, x / ww))); return gar.top + PAD + y + sampleAt(gar.sdy, x) - 2; }
  // the page talks to the garland: a brush of the finger or mouse ripples it, a scroll shakes it
  let lp = null; let ls = window.scrollY;
  window.addEventListener('pointermove', (e) => {
    if (!on || !gar || still() || H.classList.contains('xmas-no-garland')) return;
    const now = performance.now();
    if (lp && now - lp.t < 60) return;
    if (lp && now - lp.t < 160) {
      const gy = ropeY(e.clientX); const vy = ((e.clientY - lp.y) / Math.max(8, now - lp.t)) * 1000;
      if (Math.abs(e.clientY - gy) < 34) poke(e.clientX, Math.max(-60, Math.min(60, vy * 0.08 + (e.clientX - lp.x) * 0.2)), 40);
    }
    lp = { x: e.clientX, y: e.clientY, t: now };
  }, { passive: true });
  window.addEventListener('pointerdown', (e) => { if (on && gar && !still() && Math.abs(e.clientY - ropeY(e.clientX)) < 34) poke(e.clientX, 110, 34); }, { passive: true });
  window.addEventListener('scroll', () => {
    const y = window.scrollY; const d = y - ls; ls = y;
    if (!on || !gar || still()) return;
    gar.scr += Math.max(-200, Math.min(200, d));
  }, { passive: true });

  /* ---------- snow with depth: far flakes small and slow, near ones large and soft ---------- */
  let C = null; let sn = null; let flakes = [];
  const sprite = (inner, mid, outer) => { const s = document.createElement('canvas'); s.width = s.height = 64; const k = s.getContext('2d'); const g = k.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, inner); g.addColorStop(0.45, mid); g.addColorStop(1, outer); k.fillStyle = g; k.fillRect(0, 0, 64, 64); return s; };
  // White flakes with a faint grey rim, so they also show on the cream page.
  const FLAKE = sprite('rgba(255,255,255,1)', 'rgba(255,255,255,.8)', 'rgba(150,160,175,0)');
  const RIM = sprite('rgba(120,130,150,.35)', 'rgba(120,130,150,.12)', 'rgba(120,130,150,0)');
  function snowSize() {
    if (!C) { C = document.createElement('canvas'); C.id = 'xmas-snow'; C.setAttribute('aria-hidden', 'true'); document.body.appendChild(C); }
    const w = window.innerWidth; const h = window.innerHeight;
    sn = sizeCanvas(C, w, h).x;
    const n = Math.min(still() ? 150 : (LITE() ? 220 : 420), Math.round((w * h) / (still() ? 6500 : (LITE() ? 4200 : 2300))));
    flakes = Array.from({ length: n }, () => { const z = Math.random(); return { x: Math.random() * w, y: Math.random() * h, z, r: 0.7 + z * z * 4, s: 0.45 + z * 1.6, w: Math.random() * 7 }; });
    paintSnow(0, false);
  }
  function paintSnow(t, move) {
    if (!sn) return;
    const w = window.innerWidth; const h = window.innerHeight;
    sn.clearRect(0, 0, w, h);
    for (const f of flakes) {
      if (move) {
        const py = f.y;
        f.y += f.s; f.x += Math.sin(t / 1400 + f.w) * (0.2 + f.z * 0.6) + 0.15 + (windAt(f.x, t) - 0.3) * (0.5 + f.z * 1.6);
        // a near flake that meets the garland settles on it, and now and then its weight sets the bough nodding
        if (gar && f.z > 0.5 && py < f.y && f.x > 0 && f.x < w) {
          const gy = ropeY(f.x);
          if (py < gy && f.y >= gy && Math.random() < 0.4) { const i = nodeNear(f.x); gar.snow[i] = Math.min(1, gar.snow[i] + 0.06); f.y = -10; f.x = Math.random() * w; }
        }
        if (f.y > h + 10) { f.y = -10; f.x = Math.random() * w; }
        if (f.x > w + 10) f.x = -10; else if (f.x < -10) f.x = w + 10;
      }
      const s = f.r * (f.z > 0.85 ? 3 : 2.2);
      sn.globalAlpha = 0.35 + f.z * 0.55;
      sn.drawImage(RIM, f.x - s / 2 - 0.5, f.y - s / 2 - 0.5, s + 1, s + 1);
      sn.drawImage(FLAKE, f.x - s / 2, f.y - s / 2, s, s);
    }
    sn.globalAlpha = 1;
  }

  /* ---------- the hero: moon, sleigh, snow bank and elf ---------- */
  const SLEIGH = `<svg class="xmas-sleigh" viewBox="0 0 520 140" aria-hidden="true" focusable="false">
    <path class="rein" d="M300 92 C340 92 372 96 396 96"/><path class="rein" d="M168 84 C210 88 248 90 300 92"/>
    <g id="xmas-deer"><path d="M8 78 C14 66 34 62 52 64 C62 65 70 62 76 56 C80 52 82 46 86 42 L90 34 C86 30 84 24 86 20 C88 24 90 26 93 27 C92 21 94 15 98 12 C97 19 98 24 101 27 L104 30 C108 30 112 32 113 35 L106 38 C104 44 100 50 96 58 C92 70 84 78 70 82 C54 86 30 86 16 84 C12 84 9 82 8 78Z"/>
      <path class="leg" d="M74 78 l6 18 l-3 12 l3 0 l4 -12 l-6 -18z"/><path class="leg b" d="M64 80 l-2 18 l6 10 l3 -1 l-5 -10 l2 -17z"/>
      <path class="leg" d="M24 80 l-10 14 l-2 12 l3 0 l3 -11 l11 -13z"/><path class="leg b" d="M16 78 l-14 8 l-8 6 l2 2 l9 -5 l15 -8z"/><path d="M8 78 l-6 -6 l5 0z"/></g>
    <use href="#xmas-deer" x="78" y="-4"/><use href="#xmas-deer" x="156" y="-8"/>
    <g transform="translate(386 34)"><path d="M4 58 C0 38 6 20 22 18 L40 18 C50 4 66 0 74 6 C80 10 78 20 70 24 L88 24 C98 24 104 16 110 4 L118 6 C114 28 104 52 84 58Z"/>
      <path d="M-4 70 C30 74 70 74 104 70 C116 68 122 62 124 54 L128 55 C126 66 118 74 104 76 C70 80 30 80 -6 74Z"/><path d="M16 58 l-2 14 h4 l2 -14zM78 58 l2 14 h4 l-2 -14z"/>
      <circle cx="54" cy="4" r="9"/><path d="M44 2 C46 -14 66 -16 72 -10 L84 -16 L82 -10 C76 -8 72 -4 64 0Z"/><path d="M86 24 C86 10 92 0 104 -2 C114 -2 116 8 112 18Z"/></g></svg>`;
  const ELF = `<svg class="xmas-elf" viewBox="0 0 60 90" aria-hidden="true" focusable="false"><g class="bob">
    <path d="M22 26 C24 12 32 2 46 0 C42 6 40 14 40 24Z"/><circle cx="47" cy="1" r="3.4"/><ellipse cx="31" cy="31" rx="10" ry="9"/><path d="M20 30 l-7 -6 l4 9z"/>
    <path d="M20 40 C22 38 40 38 42 40 L46 60 C38 63 24 63 16 60Z"/><path d="M21 42 l-4 15 l4 1 l4 -14z"/><path d="M40 42 l6 14 l-4 2 l-6 -13z"/><rect x="44" y="48" width="12" height="11" rx="1"/></g>
    <path class="l1" d="M25 60 l-3 22 l-8 2 l0 3 l12 -1 l3 -26z"/><path class="l2" d="M35 60 l3 22 l8 2 l0 3 l-12 -1 l-3 -26z"/></svg>`;
  function ground(cv) {
    const w = cv.clientWidth || window.innerWidth; const h = 70;
    const { x } = sizeCanvas(cv, w, h);
    const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(0.6, '#EEF2F7'); gr.addColorStop(1, 'rgba(238,242,247,0)');
    x.fillStyle = gr; x.beginPath(); x.moveTo(0, h); x.lineTo(0, 36);
    for (let i = 0; i <= 10; i += 1) { const xx = (i * w) / 10; x.quadraticCurveTo(xx - w / 20, 26 + Math.sin(i * 1.7) * 10, xx, 36 + Math.cos(i * 2.3) * 7); }
    x.lineTo(w, h); x.fill();
  }
  /* ---------- Noel (14 Dec 2026): the night scene and moving characters live in /js/xmas-noel.js ---------- */
  const noel = () => H.classList.contains('xmas-noel');
  function loadNoel() {
    if (window.PMNoel) { window.PMNoel.start(); return; }
    if (document.getElementById('xmas-noel-js')) return;
    const sc = document.createElement('script'); sc.id = 'xmas-noel-js'; sc.src = `/js/xmas-noel.js?v=${window.PM_V || ''}`; sc.defer = true;
    sc.onload = () => { if (on && noel() && window.PMNoel) window.PMNoel.start(); };
    document.head.appendChild(sc);
  }
  function dressHero() {
    if (noel()) {
      document.querySelectorAll('.xmas-sky, .xmas-ground, .xmas-elf').forEach((el) => el.remove());
      loadNoel(); return;
    }
    if (window.PMNoel) window.PMNoel.stop();
    const hero = document.getElementById('hero');
    if (!hero || hero.querySelector('.xmas-sky')) return;
    hero.insertAdjacentHTML('afterbegin', `<div class="xmas-sky" aria-hidden="true"><div class="xmas-moon"></div>${SLEIGH}</div>`);
    hero.insertAdjacentHTML('beforeend', `<canvas class="xmas-ground" aria-hidden="true"></canvas>${ELF}`);
    ground(hero.querySelector('.xmas-ground'));
  }

  /* ---------- the clock ---------- */
  let lastT = 0;
  function frame(t) {
    raf = 0;
    if (!on || document.hidden || still()) { lastT = 0; return; }
    if (LITE() && lastT && t - lastT < 30) { raf = requestAnimationFrame(frame); return; } // lite: about 30 frames a second
    const dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0.016; lastT = t;
    if (gar && G) gar.top = G.getBoundingClientRect().top;
    if (!H.classList.contains('xmas-no-garland')) paintGarland(t, dt);
    if (!H.classList.contains('xmas-no-snow')) paintSnow(t, true);
    raf = requestAnimationFrame(frame);
  }
  function go() { if (!raf && on && !still() && !document.hidden) { lastT = 0; raf = requestAnimationFrame(frame); } }
  // no size yet (the hidden preview in admin): drawn when it gets one, on resize
  function all() { if (!window.innerWidth || !window.innerHeight) return; cardGarland(); topGarland(); snowSize(); const g = document.querySelector('.xmas-ground'); if (g) ground(g); }
  let rt = 0;
  window.addEventListener('resize', () => { if (!on) return; clearTimeout(rt); rt = setTimeout(all, 200); });
  document.addEventListener('visibilitychange', go);

  window.PMXmas = {
    refresh() {
      if (!H.classList.contains('xmas')) return;
      if (!on) { on = true; all(); } else if (gar && gar.look !== (NOEL() ? 'noel' : 'std')) { cardGarland(); topGarland(); } // the look changed: redress
      dressHero(); go();
    },
    stop() {
      on = false; if (raf) cancelAnimationFrame(raf); raf = 0;
      [G, C].forEach((el) => { if (el) el.remove(); }); G = null; C = null; gar = null; sn = null;
      document.querySelectorAll('.xmas-sky, .xmas-ground, .xmas-elf').forEach((el) => el.remove());
      if (window.PMNoel) window.PMNoel.stop();
    },
    // the garland under the top bar as a curve on the screen, for the robin and the squirrel: u (0..1) -> [x, y].
    // It follows the rope as it moves, so whoever sits on it rides the swing.
    garland() {
      if (!gar || !G || H.classList.contains('xmas-no-garland')) return null;
      const top = G.getBoundingClientRect().top + PAD; const g = gar;
      return (u) => { if (g !== gar) return [u * window.innerWidth, top + 30]; const [x, y] = g.at(Math.max(0, Math.min(1, u))); const m = still() ? 0 : 1; return [(x + m * sampleAt(g.sdx, x)) * (window.innerWidth / g.w), top + y + m * sampleAt(g.sdy, x)]; };
    },
    // for the characters in /js/xmas-noel.js: a push on the rope (px/s, + down), a weight resting on it this frame,
    // the breeze at x, and the wake of something flying past at (x, y)
    poke(x, imp, rad) { poke(x * (gar ? gar.w / window.innerWidth : 1), imp, rad); },
    // a touch passed in from outside the page (the app's /m/noel overlay cannot be touched itself): x, y on the screen,
    // move = the finger is sliding (dx, dy since the last call) rather than just landing
    touch(x, y, move, dx, dy) {
      if (!on || !gar || still() || H.classList.contains('xmas-no-garland')) return;
      if (Math.abs(y - ropeY(x)) > 34) return;
      poke(x, move ? Math.max(-120, Math.min(120, (dy || 0) * 4 + (dx || 0) * 0.4)) : 110, move ? 30 : 34);
    },
    // a scroll passed in from outside the page: dy in px since the last call
    shake(dy) {
      if (!on || !gar || still()) return;
      gar.scr += Math.max(-200, Math.min(200, Number(dy) || 0));
    },
    weigh(x, px) { weigh(x * (gar ? gar.w / window.innerWidth : 1), px); },
    wind(x) { return still() ? 0 : windAt(x, performance.now()); },
    wake(x, y, strength, dt) {
      if (!gar || still() || H.classList.contains('xmas-no-garland')) return;
      const gy = ropeY(x); const dist = Math.abs(y - gy); if (dist > 240) return;
      const f = (1 - dist / 240) ** 2 * (strength || 1);
      const i0 = nodeNear(x - 90); const i1 = nodeNear(x + 90);
      for (let i = Math.max(1, i0); i <= Math.min(gar.N - 2, i1); i += 1) { const dd = (i * gar.nd - x) / 60; gar.push[i] += -f * 450 * Math.exp(-dd * dd) * gar.free[i]; }
      if (Math.random() < dt * 3) gust(x, 0.6 * f, performance.now());
    },
  };
  window.PMXmas.refresh();
}());
