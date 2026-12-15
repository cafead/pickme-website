/* Pick Me Cafe: the Noel look (14 Dec 2026), loaded by xmas.js only while Admin > Christmas look is "Noel", or with
 * ?xmas=noel. Two parts in one file: NoelRig (the characters, drawn and animated in code: reindeer, snowmen, a robin,
 * gifts) and PMNoel (the scene: string lights and a snow drift with snowmen and reindeer over the cafe's own photo,
 * and over the whole page Santa's sleigh dropping gifts, reindeer and snowmen running out from behind photos, a robin).
 * Nothing here touches ordering, payment, sign-in or admin: it only draws on two canvases that ignore the pointer. */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const lerp = (a, b, t) => a + (b - a) * t;
  const frac = (v) => v - Math.floor(v);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // a seeded random, so every reindeer keeps the same fur and every snowman the same sparkle
  function seeded(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  function seg(c, x1, y1, w1, x2, y2, w2, col) {
    const a = Math.atan2(y2 - y1, x2 - x1); const nx = -Math.sin(a); const ny = Math.cos(a);
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2); c.lineTo(x2 + nx * w2 / 2, y2 + ny * w2 / 2);
    c.lineTo(x2 - nx * w2 / 2, y2 - ny * w2 / 2); c.lineTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2); c.closePath(); c.fill();
    c.beginPath(); c.arc(x1, y1, w1 / 2, 0, TAU); c.fill();
    c.beginPath(); c.arc(x2, y2, w2 / 2, 0, TAU); c.fill();
  }
  function shade(hex, k) { // k < 1 darker, > 1 lighter
    const n = parseInt(hex.slice(1), 16); let r = n >> 16; let g = (n >> 8) & 255; let b = n & 255;
    if (k < 1) { r *= k; g *= k; b *= k; } else { r += (255 - r) * (k - 1); g += (255 - g) * (k - 1); b += (255 - b) * (k - 1); }
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }

  /* ================= the reindeer ================= */
  // Drawn facing right around the middle of the body, ground at y = 64. pose:
  //   x, y (ground point), s (scale), dir (1 right, -1 left), p (stride phase, grows with time),
  //   run (0 walk .. 1 gallop), amp (0 standing .. 1 moving), graze (0..1 head down to the snow),
  //   look (head turn up/down, radians), blink (0 open .. 1 shut), ear (twitch, radians), seed, night (0..1 darker)
  const BODY = (c) => {
    c.beginPath();
    c.moveTo(48, -6);
    c.bezierCurveTo(48, -18, 40, -26, 28, -25);
    c.bezierCurveTo(10, -24, -10, -21, -30, -24);
    c.bezierCurveTo(-46, -26, -56, -16, -55, -4);
    c.bezierCurveTo(-54, 8, -48, 16, -36, 17);
    c.bezierCurveTo(-16, 22, 10, 22, 30, 17);
    c.bezierCurveTo(42, 14, 48, 6, 48, -6);
    c.closePath();
  };
  const furCache = {};
  function fur(seed) {
    if (furCache[seed]) return furCache[seed];
    const r = seeded(seed); const out = [];
    for (let i = 0; i < 90; i += 1) out.push([lerp(-54, 46, r()), lerp(-24, 18, r()), lerp(3, 7, r()), lerp(0.7, 1.4, r()), r() < 0.75]);
    furCache[seed] = out; return out;
  }
  function antler(c, side, col, w) {
    c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
    const beam = (pts, ws) => { for (let i = 0; i < pts.length - 1; i += 1) { c.lineWidth = ws[i] * w; c.beginPath(); c.moveTo(pts[i][0], pts[i][1]); c.lineTo(pts[i + 1][0], pts[i + 1][1]); c.stroke(); } };
    const o = side;
    beam([[0, -14], [-4 + o, -28], [-11 + o, -40], [-16 + o, -52], [-12 + o, -62]], [3.4, 3, 2.5, 2, 1.4]);
    beam([[-4 + o, -28], [4 + o, -36], [10 + o, -40]], [2.2, 1.6, 1.1]);
    beam([[-11 + o, -40], [-4 + o, -52], [0 + o, -58]], [2, 1.5, 1]);
    beam([[-16 + o, -52], [-24 + o, -60], [-27 + o, -66]], [1.7, 1.3, 0.9]);
    beam([[-1, -16], [8, -20], [13, -26]], [2, 1.5, 1]);
  }
  // the head, in its own space: origin where the neck meets it, facing right
  function deerHead(c, o) {
    const blink = o.blink || 0; const ear = o.ear || 0; const k = o.dark || 1;
    antler(c, -3, shade('#8E7552', 0.8 * k), 1);
    c.save(); c.scale(1.3, 1.3);
    // ear behind
    c.save(); c.translate(-4, -8); c.rotate(-0.5 + ear); c.fillStyle = shade('#5E3F2B', k);
    c.beginPath(); c.ellipse(-10, 0, 10, 4, 0, 0, TAU); c.fill(); c.restore();
    // the head
    const g = c.createLinearGradient(0, -18, 0, 12);
    g.addColorStop(0, shade('#8A6243', k)); g.addColorStop(0.55, shade('#6A472F', k)); g.addColorStop(1, shade('#4A3020', k));
    c.fillStyle = g;
    c.beginPath(); c.moveTo(-6, -8);
    c.quadraticCurveTo(2, -18, 12, -12);
    c.quadraticCurveTo(24, -4, 30, 4);
    c.quadraticCurveTo(32, 10, 26, 12);
    c.quadraticCurveTo(14, 12, 4, 6);
    c.quadraticCurveTo(-6, 2, -6, -8); c.closePath(); c.fill();
    // pale muzzle and chin
    c.fillStyle = shade('#C9B395', k); c.globalAlpha = 0.55;
    c.beginPath(); c.ellipse(22, 8, 8, 3.2, 0.35, 0, TAU); c.fill(); c.globalAlpha = 1;
    // nose
    const ng = c.createRadialGradient(28, 5, 0.5, 29, 6, 5); ng.addColorStop(0, '#5a4a44'); ng.addColorStop(1, '#1C1412');
    c.fillStyle = ng; c.beginPath(); c.ellipse(29, 6, 4.2, 3.4, 0.4, 0, TAU); c.fill();
    // eye
    c.save(); c.translate(9, -8); c.scale(1, Math.max(0.08, 1 - blink));
    c.fillStyle = '#120B08'; c.beginPath(); c.ellipse(0, 0, 2.6, 2.3, 0, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(0.9, -0.8, 0.8, 0, TAU); c.fill(); c.restore();
    c.strokeStyle = shade('#3A2518', k); c.lineWidth = 0.8; c.beginPath(); c.arc(9, -8, 3.3, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    // ear in front
    c.save(); c.translate(-2, -10); c.rotate(-0.35 + ear); const eg = c.createLinearGradient(-14, 0, 0, 0);
    eg.addColorStop(0, shade('#7C5638', k)); eg.addColorStop(1, shade('#5E3F2B', k)); c.fillStyle = eg;
    c.beginPath(); c.ellipse(-9, 0, 9.5, 3.8, 0, 0, TAU); c.fill();
    c.fillStyle = shade('#D8C6AA', k); c.globalAlpha = 0.6; c.beginPath(); c.ellipse(-9, 0.5, 6, 1.6, 0, 0, TAU); c.fill(); c.globalAlpha = 1; c.restore();
    c.restore();
    antler(c, 3, shade('#B79D74', k), 1);
    // a warm rim of light on the antlers and brow
    c.strokeStyle = 'rgba(255,220,160,.35)'; c.lineWidth = 0.9;
    c.beginPath(); c.moveTo(-6, -9); c.quadraticCurveTo(2, -19, 12, -13); c.stroke();
  }
  function gait(q, front, run, amp) {
    const A = (front ? lerp(0.42, 0.82, run) : lerp(0.34, 0.62, run)) * amp;
    const a1 = A * Math.cos(TAU * q) + (front ? 0.02 : -0.24);
    const flex = q > 0.5 ? Math.sin(Math.PI * (q - 0.5) / 0.5) : 0;
    const F = (front ? lerp(0.95, 1.7, run) : lerp(0.7, 1.15, run)) * amp;
    return [a1, front ? -F * flex : 0.24 + F * flex];
  }
  function leg(c, jx, jy, l1, l2, a, w1, w2, col, pale, hoof) {
    const [a1, a2] = a;
    const kx = jx + Math.sin(a1) * l1; const ky = jy + Math.cos(a1) * l1;
    const hx = kx + Math.sin(a1 + a2) * l2; const hy = ky + Math.cos(a1 + a2) * l2;
    seg(c, jx, jy, w1, kx, ky, w2 * 1.25, col);
    seg(c, kx, ky, w2 * 1.25, hx, hy, w2, col);
    seg(c, lerp(kx, hx, 0.7), lerp(ky, hy, 0.7), w2 * 1.12, hx, hy, w2 * 1.1, pale);
    c.save(); c.translate(hx, hy); c.rotate(-(a1 + a2)); c.fillStyle = hoof;
    c.beginPath(); c.moveTo(-w2 * 0.62, -1); c.lineTo(w2 * 0.7, -1); c.lineTo(w2 * 0.95, 3.5); c.lineTo(-w2 * 0.75, 3.5); c.closePath(); c.fill(); c.restore();
  }
  function reindeer(c, o) {
    const run = clamp(o.run == null ? 1 : o.run, 0, 1); const amp = clamp(o.amp == null ? 1 : o.amp, 0, 1);
    const p = o.p || 0; const k = 1 - (o.night || 0) * 0.35; const graze = o.graze || 0;
    c.save(); c.translate(o.x, o.y); c.scale(o.s * (o.dir || 1), o.s);
    // shadow on the snow
    const lift = amp * (run * 5 * Math.sin(TAU * p) ** 2 + (1 - run) * 1.2 * Math.abs(Math.sin(TAU * p * 2)));
    if (o.shadow !== false) {
      c.fillStyle = `rgba(40,55,85,${0.22 - lift * 0.015})`; c.beginPath(); c.ellipse(-2, 66, 52 - lift, 5, 0, 0, TAU); c.fill();
    }
    c.translate(0, -lift);
    c.rotate(amp * run * 0.06 * Math.sin(TAU * p + 0.8));
    const off = run > 0.5 ? [0, 0.9, 0.6, 0.5] : [0, 0.75, 0.5, 0.25]; // far hind, near hind, far front, near front
    const q = off.map((v) => frac(p + v));
    const far = shade('#4E3322', k * 0.78); const near = shade('#664330', k);
    const paleF = shade('#B9A68A', k * 0.8); const paleN = shade('#DDCDB3', k); const hoof = '#1A120D';
    // far legs
    leg(c, -36, 2, 29, 35, gait(q[0], false, run, amp), 13, 4.6, far, paleF, hoof);
    leg(c, 30, 4, 25, 36, gait(q[2], true, run, amp), 11, 4.4, far, paleF, hoof);
    // tail and rump patch
    c.save(); c.translate(-54, -12); c.rotate(-0.5 + 0.25 * Math.sin(TAU * p * 2) * amp);
    c.fillStyle = shade('#EFE6D6', k); c.beginPath(); c.ellipse(-3, 0, 6, 3.4, 0, 0, TAU); c.fill(); c.restore();
    // body
    const bg = c.createLinearGradient(0, -26, 0, 22);
    bg.addColorStop(0, shade('#93643F', k)); bg.addColorStop(0.45, shade('#704830', k)); bg.addColorStop(1, shade('#4D3020', k));
    BODY(c); c.fillStyle = bg; c.fill();
    c.save(); BODY(c); c.clip();
    c.fillStyle = shade('#DCCAAC', k); c.globalAlpha = 0.85; c.beginPath(); c.ellipse(-6, 19, 42, 8, 0, 0, TAU); c.fill();
    c.fillStyle = shade('#EFE6D6', k); c.globalAlpha = 0.9; c.beginPath(); c.ellipse(-52, -4, 8, 13, 0.1, 0, TAU); c.fill();
    c.globalAlpha = 1; c.lineCap = 'round';
    for (const [fx, fy, len, w, dark] of fur(o.seed || 7)) {
      c.strokeStyle = dark ? 'rgba(35,20,12,.22)' : 'rgba(255,235,210,.14)'; c.lineWidth = w;
      c.beginPath(); c.moveTo(fx, fy); c.lineTo(fx - len * 0.8, fy + len * 0.6); c.stroke();
    }
    c.restore();
    // warm rim light on the back
    const rg = c.createLinearGradient(0, -27, 0, -12); rg.addColorStop(0, 'rgba(255,214,150,.6)'); rg.addColorStop(1, 'rgba(255,214,150,0)');
    BODY(c); c.strokeStyle = rg; c.lineWidth = 1.6; c.stroke();
    // haunch and shoulder, swinging a little with the near legs
    const mass = (mx, my, rx, ry, ang) => { c.save(); c.translate(mx, my); c.rotate(ang); const mg = c.createLinearGradient(0, -ry, 0, ry); mg.addColorStop(0, shade('#7E5537', k)); mg.addColorStop(1, shade('#5A3A27', k)); c.fillStyle = mg; c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, TAU); c.fill(); c.restore(); };
    mass(-38, 0, 15, 17, gait(q[1], false, run, amp)[0] * 0.45);
    mass(31, 2, 11, 15, gait(q[3], true, run, amp)[0] * 0.4);
    // neck and head, lowered together for grazing
    c.save(); c.translate(32, -14); c.rotate(graze * 0.85 + amp * run * 0.05 * Math.sin(TAU * p + 2.4)); c.translate(-32, 14);
    const ng = c.createLinearGradient(30, -50, 50, 0); ng.addColorStop(0, shade('#9C7B5C', k)); ng.addColorStop(1, shade('#73503A', k));
    c.fillStyle = ng; c.beginPath(); c.moveTo(18, -18); c.quadraticCurveTo(40, -36, 52, -60); c.lineTo(72, -46); c.quadraticCurveTo(62, -22, 50, 0); c.closePath(); c.fill();
    // the pale shaggy mane under the throat
    const r = seeded((o.seed || 7) + 3); c.strokeStyle = shade('#D9CBB5', k); c.lineCap = 'round';
    c.globalAlpha = 0.75; for (let i = 0; i < 18; i += 1) { const t = r(); const mx = lerp(66, 49, t) - r() * 2; const my = lerp(-44, -4, t); c.lineWidth = lerp(1.6, 3.2, r()); c.beginPath(); c.moveTo(mx - 2, my); c.quadraticCurveTo(mx + 3, my + 4, mx + 2 + r() * 3, my + 6 + r() * 4 + Math.sin(p * TAU + i) * amp); c.stroke(); } c.globalAlpha = 1;
    // collar with a gold bell
    c.strokeStyle = '#8E1620'; c.lineWidth = 4.5; c.beginPath(); c.moveTo(29, -27); c.quadraticCurveTo(42, -17, 50, -8); c.stroke();
    c.fillStyle = '#E2BE6A'; for (let i = 0; i < 4; i += 1) { c.beginPath(); c.arc(lerp(31, 48, i / 3), lerp(-25, -10, i / 3), 0.9, 0, TAU); c.fill(); }
    const sw = 0.5 * Math.sin(TAU * p * (run > 0.5 ? 1 : 2) + 1) * amp;
    c.save(); c.translate(49, -6); c.rotate(sw - 0.2); const bl = c.createRadialGradient(-1.5, 4, 0.5, 0, 5, 4.5);
    bl.addColorStop(0, '#FFF3C4'); bl.addColorStop(0.4, '#E2BE6A'); bl.addColorStop(1, '#8A6417');
    c.fillStyle = bl; c.beginPath(); c.arc(0, 5, 4, 0, TAU); c.fill(); c.fillStyle = '#3B2A12'; c.fillRect(-1.2, 7.5, 2.4, 1.2); c.restore();
    // the head
    c.save(); c.translate(62, -52); c.rotate((o.look || 0) + graze * 0.75 + amp * run * 0.09 * Math.sin(TAU * p + 3.4));
    deerHead(c, { blink: o.blink, ear: o.ear, dark: k }); c.restore();
    c.restore();
    // near legs, in front of the body
    leg(c, -38, 0, 30, 35, gait(q[1], false, run, amp), 15, 5, near, paleN, hoof);
    leg(c, 32, 2, 26, 36, gait(q[3], true, run, amp), 12.5, 4.8, near, paleN, hoof);
    c.restore();
  }

  /* ================= the snowman ================= */
  // o: x, y (ground), s, t (seconds), wave (0..1 arm raised), blink, tilt, seed, wind (-1..1)
  const sparkCache = {};
  function sparkles(seed) {
    if (sparkCache[seed]) return sparkCache[seed];
    const r = seeded(seed); const out = [];
    for (let i = 0; i < 60; i += 1) out.push([r(), r(), r()]);
    sparkCache[seed] = out; return out;
  }
  function snowBall(c, x, y, r, t, seed) {
    const g = c.createRadialGradient(x - r * 0.35, y - r * 0.42, r * 0.08, x, y, r * 1.08);
    g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.45, '#F1F5FA'); g.addColorStop(0.8, '#CDD7E5'); g.addColorStop(1, '#A7B6CC');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    // warm glow from the cafe on the right side
    const w = c.createRadialGradient(x + r * 0.7, y - r * 0.1, 0, x + r * 0.7, y - r * 0.1, r * 0.9);
    w.addColorStop(0, 'rgba(255,205,140,.32)'); w.addColorStop(1, 'rgba(255,205,140,0)');
    c.fillStyle = w; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    // packed-snow texture and sparkles
    for (const [a, b, ph] of sparkles(seed)) {
      const ang = a * TAU; const d = Math.sqrt(b) * r * 0.92; const px = x + Math.cos(ang) * d; const py = y + Math.sin(ang) * d;
      const tw = 0.5 + 0.5 * Math.sin(t * 2.4 + ph * 20);
      if (ph < 0.25) { c.fillStyle = `rgba(255,255,255,${0.5 + tw * 0.5})`; c.beginPath(); c.arc(px, py, 0.7 + tw * 0.5, 0, TAU); c.fill(); }
      else { c.fillStyle = 'rgba(120,140,170,.10)'; c.beginPath(); c.arc(px, py, 1.6, 0, TAU); c.fill(); }
    }
  }
  function twig(c, x1, y1, x2, y2, w) {
    c.strokeStyle = '#4A3426'; c.lineCap = 'round';
    c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    const mx = lerp(x1, x2, 0.62); const my = lerp(y1, y2, 0.62); const a = Math.atan2(y2 - y1, x2 - x1);
    c.lineWidth = w * 0.6; c.beginPath(); c.moveTo(mx, my); c.lineTo(mx + Math.cos(a - 0.7) * 12, my + Math.sin(a - 0.7) * 12); c.stroke();
    c.beginPath(); c.moveTo(x2, y2); c.lineTo(x2 + Math.cos(a + 0.6) * 7, y2 + Math.sin(a + 0.6) * 7); c.stroke();
    c.beginPath(); c.moveTo(x2, y2); c.lineTo(x2 + Math.cos(a - 0.5) * 8, y2 + Math.sin(a - 0.5) * 8); c.stroke();
  }
  function snowman(c, o) {
    const t = o.t || 0; const wind = o.wind == null ? 0.4 : o.wind; const seed = o.seed || 11;
    const tilt = (o.tilt || 0) + 0.04 * Math.sin(t * 0.9 + seed);
    c.save(); c.translate(o.x, o.y); c.scale(o.s * (o.dir || 1), o.s);
    // mound and shadow (not when he is hopping about)
    if (!o.bare) {
      c.fillStyle = 'rgba(60,80,120,.22)'; c.beginPath(); c.ellipse(4, 2, 46, 7, 0, 0, TAU); c.fill();
      const mg = c.createLinearGradient(0, -10, 0, 6); mg.addColorStop(0, '#FFFFFF'); mg.addColorStop(1, '#D5DEEA');
      c.fillStyle = mg; c.beginPath(); c.ellipse(0, 0, 42, 8, 0, Math.PI, TAU); c.fill();
    }
    // left arm, behind
    twig(c, -22, -90, -58, -108 + Math.sin(t * 1.3) * 2, 3.2);
    // body balls
    snowBall(c, 0, -34, 36, t, seed);
    c.fillStyle = 'rgba(90,110,145,.25)'; c.beginPath(); c.ellipse(0, -63, 22, 5, 0, 0, TAU); c.fill();
    snowBall(c, 0, -86, 26, t, seed + 1);
    // coal buttons
    [[-1, -96], [0, -84], [1, -72]].forEach(([bx, by]) => { const g = c.createRadialGradient(bx - 1, by - 1, 0.3, bx, by, 3.2); g.addColorStop(0, '#555'); g.addColorStop(1, '#0D0D0D'); c.fillStyle = g; c.beginPath(); c.arc(bx, by, 3, 0, TAU); c.fill(); });
    // right arm, waving
    const wave = o.wave || 0; const wa = -0.35 - wave * (0.9 + 0.35 * Math.sin(t * 9));
    c.save(); c.translate(22, -92); c.rotate(wa); twig(c, 0, 0, 38, -6, 3.2); c.restore();
    // head
    c.save(); c.translate(0, -112); c.rotate(tilt); c.translate(0, -16);
    c.fillStyle = 'rgba(90,110,145,.22)'; c.beginPath(); c.ellipse(0, 15, 14, 3.5, 0, 0, TAU); c.fill();
    snowBall(c, 0, 0, 19, t, seed + 2);
    // eyes, smile, carrot
    const bk = Math.max(0.1, 1 - (o.blink || 0));
    [[-6.5, -4], [6.5, -4]].forEach(([ex, ey]) => { c.save(); c.translate(ex, ey); c.scale(1, bk); c.fillStyle = '#111'; c.beginPath(); c.arc(0, 0, 2.6, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(0.8, -0.8, 0.7, 0, TAU); c.fill(); c.restore(); });
    for (let i = 0; i < 5; i += 1) { const a = lerp(0.35, Math.PI - 0.35, i / 4); c.fillStyle = '#1A1A1A'; c.beginPath(); c.arc(Math.cos(a) * 9, 3 + Math.sin(a) * 6, 1.4, 0, TAU); c.fill(); }
    c.save(); c.translate(1, 1); c.rotate(0.12 + 0.05 * Math.sin(t * 1.7));
    const cg = c.createLinearGradient(0, -3, 0, 3); cg.addColorStop(0, '#FFA45C'); cg.addColorStop(1, '#C4541A');
    c.fillStyle = cg; c.beginPath(); c.moveTo(0, -3.2); c.lineTo(20, 0.2); c.lineTo(0, 3.2); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(120,50,10,.5)'; c.lineWidth = 0.6; for (let i = 1; i < 4; i += 1) { c.beginPath(); c.moveTo(i * 4.5, -2.6 + i * 0.6); c.lineTo(i * 4.5 + 1, 2.6 - i * 0.6); c.stroke(); }
    c.restore();
    // top hat with a red band and holly
    c.save(); c.translate(0, -16); c.rotate(-0.14);
    const hg = c.createLinearGradient(-14, 0, 14, 0); hg.addColorStop(0, '#0B0B0B'); hg.addColorStop(0.35, '#3A3A3A'); hg.addColorStop(0.55, '#141414'); hg.addColorStop(1, '#050505');
    c.fillStyle = hg; c.beginPath(); c.moveTo(-12, 0); c.lineTo(-13, -26); c.quadraticCurveTo(0, -29, 13, -26); c.lineTo(12, 0); c.closePath(); c.fill();
    c.fillStyle = '#8E1620'; c.fillRect(-12.4, -7, 24.8, 5);
    c.fillStyle = '#1F5A35'; c.beginPath(); c.ellipse(6, -6, 5, 2, -0.5, 0, TAU); c.ellipse(10, -8, 5, 2, 0.4, 0, TAU); c.fill();
    c.fillStyle = '#C21A24'; [[7, -9], [9.5, -10.5], [8, -11.8]].forEach(([bx, by]) => { c.beginPath(); c.arc(bx, by, 1.5, 0, TAU); c.fill(); });
    const bg = c.createLinearGradient(0, -3, 0, 3); bg.addColorStop(0, '#2A2A2A'); bg.addColorStop(1, '#050505');
    c.fillStyle = bg; c.beginPath(); c.ellipse(0, 0, 20, 4, 0, 0, TAU); c.fill();
    c.restore();
    c.restore();
    // scarf around the neck, two knitted tails blowing in the wind
    const red = '#A3121B'; const cream = '#F1E4C8';
    c.fillStyle = red; c.beginPath(); c.ellipse(0, -110, 21, 6.5, 0, 0, TAU); c.fill();
    c.strokeStyle = cream; c.lineWidth = 1.4; [-12, -4, 4, 12].forEach((sx) => { c.beginPath(); c.moveTo(sx, -115); c.lineTo(sx + 1, -104.5); c.stroke(); });
    const tail = (bx, by, len, base, ph) => {
      let x = bx; let y = by; const pts = [[x, y]];
      for (let i = 0; i < 7; i += 1) { const a = base - wind * (0.15 + i * 0.12) + 0.22 * Math.sin(t * 3.1 + ph + i * 0.7) * (0.4 + wind * 0.6); x += Math.cos(a) * len; y += Math.sin(a) * len; pts.push([x, y]); }
      for (let i = 0; i < pts.length - 1; i += 1) { const w = lerp(8, 6.5, i / 7); seg(c, pts[i][0], pts[i][1], w, pts[i + 1][0], pts[i + 1][1], w, i % 2 ? cream : red); }
      const [ex, ey] = pts[pts.length - 1]; c.strokeStyle = red; c.lineWidth = 1;
      for (let i = -3; i <= 3; i += 1) { c.beginPath(); c.moveTo(ex + i, ey); c.lineTo(ex + i * 1.4 + Math.sin(t * 5 + i) * 1.2, ey + 6); c.stroke(); }
    };
    tail(10, -106, 6, Math.PI * 0.42, 0);
    tail(14, -104, 5.2, Math.PI * 0.32, 1.7);
    c.restore();
  }

  /* ================= the robin ================= */
  // o: x, y (feet), s, dir, t, hop (0..1 in the air), flap (0 folded .. 1 flying), look (head tilt), tail (flick 0..1), blink
  function robin(c, o) {
    const t = o.t || 0; const flap = o.flap || 0;
    c.save(); c.translate(o.x, o.y); c.scale(o.s * (o.dir || 1), o.s);
    if (!flap) { c.strokeStyle = '#6B4A32'; c.lineWidth = 1; c.beginPath(); c.moveTo(-1, -4); c.lineTo(-2, 0); c.moveTo(2, -4); c.lineTo(2, 0); c.stroke(); }
    c.rotate(-0.12 - (o.hop || 0) * 0.25);
    // tail
    c.save(); c.translate(-9, -11); c.rotate(0.25 - (o.tail || 0) * 0.7);
    c.fillStyle = '#5A4532'; c.beginPath(); c.moveTo(0, -2.5); c.lineTo(-12, -4.5); c.lineTo(-12, 1.5); c.lineTo(0, 2.5); c.closePath(); c.fill(); c.restore();
    // body
    const g = c.createLinearGradient(0, -20, 0, -2); g.addColorStop(0, '#8A6E50'); g.addColorStop(1, '#6E5640');
    c.fillStyle = g; c.beginPath(); c.ellipse(0, -11, 11, 8.5, -0.15, 0, TAU); c.fill();
    c.save(); c.beginPath(); c.ellipse(0, -11, 11, 8.5, -0.15, 0, TAU); c.clip();
    c.fillStyle = '#F2ECE2'; c.beginPath(); c.ellipse(1, -3, 9, 5, 0, 0, TAU); c.fill();
    const br = c.createRadialGradient(8, -12, 1, 7, -11, 9); br.addColorStop(0, '#F08A4B'); br.addColorStop(1, '#C9531F');
    c.fillStyle = br; c.beginPath(); c.ellipse(7, -11, 7.5, 7, 0, 0, TAU); c.fill(); c.restore();
    // wing
    c.save(); c.translate(-1, -14);
    if (flap) { const a = Math.sin(t * 38) * 1.1 * flap; c.rotate(-0.4 + a); c.fillStyle = '#5E4A36'; c.beginPath(); c.ellipse(-3, -6, 4, 10, 0.3, 0, TAU); c.fill(); }
    else { c.rotate(0.1); c.fillStyle = '#6A533D'; c.beginPath(); c.ellipse(-2, 2, 8, 4.6, 0.1, 0, TAU); c.fill(); c.strokeStyle = 'rgba(40,28,18,.4)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(-8, 2); c.lineTo(3, 3); c.stroke(); }
    c.restore();
    // head
    c.save(); c.translate(8, -17); c.rotate(o.look || 0);
    c.fillStyle = '#7E654A'; c.beginPath(); c.arc(0, 0, 6, 0, TAU); c.fill();
    c.fillStyle = '#E0743A'; c.beginPath(); c.arc(2.4, 2.6, 4.3, -0.4, Math.PI * 0.9); c.fill();
    c.fillStyle = '#2B1E14'; c.beginPath(); c.moveTo(5.4, -0.6); c.lineTo(10, 0.4); c.lineTo(5.4, 1.4); c.closePath(); c.fill();
    c.save(); c.translate(2.6, -1.4); c.scale(1, Math.max(0.1, 1 - (o.blink || 0))); c.fillStyle = '#0B0806'; c.beginPath(); c.arc(0, 0, 1.5, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(0.5, -0.5, 0.45, 0, TAU); c.fill(); c.restore();
    c.restore();
    c.restore();
  }

  /* ================= a wrapped gift ================= */
  // wrapped in the cafe's own colours: red and gold, cream, espresso
  const GIFTS = [['#8E1620', '#E2BE6A'], ['#3B2A1A', '#E2BE6A'], ['#E8D6AE', '#8E1620'], ['#F4EEE2', '#B8933F'], ['#C9A04E', '#8E1620'], ['#6B1018', '#F1DFAE']];
  function gift(c, o) {
    const [col, rib] = GIFTS[o.kind % GIFTS.length]; const w = o.w || 12; const h = (o.h || 10); const d = w * 0.35;
    c.save(); c.translate(o.x, o.y); c.rotate(o.r || 0); c.globalAlpha = o.a == null ? 1 : o.a;
    // side
    c.fillStyle = shade(col, 0.62); c.beginPath(); c.moveTo(w / 2, -h / 2); c.lineTo(w / 2 + d * 0.6, -h / 2 - d * 0.5); c.lineTo(w / 2 + d * 0.6, h / 2 - d * 0.5); c.lineTo(w / 2, h / 2); c.closePath(); c.fill();
    // top
    c.fillStyle = shade(col, 1.18); c.beginPath(); c.moveTo(-w / 2, -h / 2); c.lineTo(w / 2, -h / 2); c.lineTo(w / 2 + d * 0.6, -h / 2 - d * 0.5); c.lineTo(-w / 2 + d * 0.6, -h / 2 - d * 0.5); c.closePath(); c.fill();
    // front
    const g = c.createLinearGradient(-w / 2, 0, w / 2, 0); g.addColorStop(0, shade(col, 1.08)); g.addColorStop(1, shade(col, 0.85));
    c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w, h);
    // ribbon
    c.fillStyle = rib; c.fillRect(-w * 0.08, -h / 2, w * 0.16, h); c.fillRect(-w / 2, -h * 0.1, w, h * 0.2);
    c.beginPath(); c.ellipse(-w * 0.16, -h / 2 - d * 0.35, w * 0.17, w * 0.09, -0.5, 0, TAU); c.ellipse(w * 0.2, -h / 2 - d * 0.35, w * 0.17, w * 0.09, 0.5, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(-w / 2, -h / 2, w, 1);
    c.restore();
  }

  /* ================= a red squirrel (15 Dec 2026) =================
   * Drawn facing right, feet at y = 0, about 34 px nose to rump at s = 1. o: x, y, s, dir, q (bounding stride 0..1,
   * grows while running), run (0 sitting up .. 1 bounding), tail (flick 0..1), look (head turn), blink, t.
   * Shapes, not lines: a soft-edged plume of a tail, a bean of a body with a big haunch, long hind feet, tufted ears. */
  function squirrel(c, o) {
    const run = o.run || 0; const q = frac(o.q || 0); const t = o.t || 0;
    const ext = run * Math.cos(q * TAU); // + stretched out, - gathered
    const hop = run * Math.max(0, Math.sin(q * TAU)) * 6;
    c.save(); c.translate(o.x, o.y - hop); c.scale(o.s * (o.dir || 1), o.s);
    // the tail: a plume along a spine; upright along the back when sitting, streaming behind when running
    const wv = Math.sin(t * 3.2 + q * TAU) * (0.4 + run * 0.6) + (o.tail || 0) * Math.sin(t * 24) * 0.8;
    const sitS = [[-9, -7], [-17, -11], [-21, -22], [-19, -34], [-12, -41], [-5, -40]];
    const runS = [[-10, -9], [-21, -11], [-31, -15], [-39, -22], [-42, -30], [-39, -36]];
    const spine = sitS.map((p, i) => { const r = runS[i]; const u = i / 5; return [lerp(p[0], r[0], run) + wv * u * u * 3, lerp(p[1], r[1], run) - wv * u * 2]; });
    const N = 24; const pts = [];
    for (let i = 0; i <= N; i += 1) {
      const f = (i / N) * 5; const k = Math.min(4, Math.floor(f)); const u = f - k;
      const p0 = spine[Math.max(0, k - 1)]; const p1 = spine[k]; const p2 = spine[k + 1]; const p3 = spine[Math.min(5, k + 2)];
      const cr = (a0, a1, a2, a3) => 0.5 * (2 * a1 + (-a0 + a2) * u + (2 * a0 - 5 * a1 + 4 * a2 - a3) * u * u + (-a0 + 3 * a1 - 3 * a2 + a3) * u * u * u);
      pts.push([cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])]);
    }
    const outline = (grow, jit) => {
      const L = []; const Rr = [];
      for (let i = 0; i <= N; i += 1) {
        const u = i / N; const [x, y] = pts[i]; const [nx0, ny0] = pts[Math.min(N, i + 1)]; const [px, py] = pts[Math.max(0, i - 1)];
        const dx = nx0 - px; const dy = ny0 - py; const m = Math.hypot(dx, dy) || 1;
        const w = (2 + 7.2 * Math.sin(Math.PI * Math.min(1, u * 1.08 + 0.04)) ** 0.55) + grow + jit * Math.sin(i * 2.7 + t * 2);
        L.push([x - (dy / m) * w, y + (dx / m) * w]); Rr.push([x + (dy / m) * w * 0.85, y - (dx / m) * w * 0.85]);
      }
      const path = new Path2D(); path.moveTo(L[0][0], L[0][1]);
      for (let i = 1; i <= N; i += 1) path.lineTo(L[i][0], L[i][1]);
      const tip = pts[N]; path.quadraticCurveTo(tip[0] + 4, tip[1] - 2, Rr[N][0], Rr[N][1]);
      for (let i = N - 1; i >= 0; i -= 1) path.lineTo(Rr[i][0], Rr[i][1]);
      path.closePath(); return path;
    };
    c.fillStyle = 'rgba(214,128,70,.32)'; c.fill(outline(1.8, 1.1)); // the frizz of the outer hairs
    const tg = c.createLinearGradient(-40, -40, -8, -6); tg.addColorStop(0, '#C4672F'); tg.addColorStop(0.5, '#A24A20'); tg.addColorStop(1, '#7E3616');
    c.fillStyle = tg; c.fill(outline(0, 0.5));
    // a lighter sheen down the middle of the plume
    c.strokeStyle = 'rgba(214,128,70,.45)'; c.lineWidth = 2.4; c.lineCap = 'round'; c.beginPath(); c.moveTo(pts[3][0], pts[3][1]); for (let i = 4; i < N - 2; i += 1) c.lineTo(pts[i][0], pts[i][1]); c.stroke();
    // far legs, a shade darker, behind the body
    c.fillStyle = '#6E2F12';
    c.beginPath(); c.ellipse(-2 - ext * 7, -0.8, 5, 1.6, 0.05, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(12 + ext * 6 - (1 - run) * 3, -1 - (1 - run) * 7, 1.6, 4, 0.3 - ext * 0.5, 0, TAU); c.fill();
    // the body: a bean with a big haunch; it rears up when sitting
    c.save(); c.translate(-6, -3); c.rotate(-(1 - run) * 0.75 + run * ext * 0.06); c.translate(6, 3);
    const bg = c.createLinearGradient(0, -18, 0, 0); bg.addColorStop(0, '#8E3E1C'); bg.addColorStop(0.45, '#B5532A'); bg.addColorStop(1, '#C26434');
    const bl = 1 + ext * 0.12;
    c.fillStyle = bg; c.beginPath();
    c.moveTo(-14, -7); c.bezierCurveTo(-15, -15, -6, -17, 2 * bl, -15); c.bezierCurveTo(9 * bl, -14, 14 * bl, -12, 15 * bl, -8);
    c.bezierCurveTo(15 * bl, -4, 10, -2, 4, -2.5); c.bezierCurveTo(-2, -2, -13, -1, -14, -7); c.closePath(); c.fill();
    c.fillStyle = '#F2E2C6'; c.beginPath(); c.ellipse(9 * bl, -5, 6, 2.6, 0.15, 0, TAU); c.fill();
    // the haunch and the long hind foot
    c.fillStyle = '#9E461F'; c.beginPath(); c.ellipse(-8, -6.5, 6.6, 6, -0.4, 0, TAU); c.fill();
    c.fillStyle = '#7E3616'; c.beginPath(); c.ellipse(-4 - ext * 7, -1, 6, 1.9, 0.08, 0, TAU); c.fill();
    // the near front leg and paw
    c.fillStyle = '#A44A22'; c.save(); c.translate(11 * bl, -6); c.rotate(-0.2 - ext * 0.6 + (1 - run) * 0.9);
    c.beginPath(); c.ellipse(0, 3, 1.9, 4.2, 0, 0, TAU); c.fill(); c.fillStyle = '#7E3616'; c.beginPath(); c.ellipse(0.6, 7, 1.7, 1.2, 0, 0, TAU); c.fill(); c.restore();
    // the head
    c.save(); c.translate(15 * bl, -12); c.rotate((o.look || 0) + (1 - run) * 0.55 - run * ext * 0.08);
    const hg = c.createLinearGradient(0, -6, 0, 5); hg.addColorStop(0, '#9A421D'); hg.addColorStop(1, '#C26434');
    c.fillStyle = hg; c.beginPath(); c.moveTo(-5, -3); c.bezierCurveTo(-4, -7, 3, -7, 6, -3.5); c.bezierCurveTo(8.5, -1.5, 10, 0.5, 9.5, 1.8); c.bezierCurveTo(7, 3.6, 0, 5, -4, 3); c.closePath(); c.fill();
    c.fillStyle = '#F2E2C6'; c.beginPath(); c.ellipse(4.5, 2.6, 3.4, 1.4, 0.15, 0, TAU); c.fill();
    // the ear, tall, with its dark winter tuft
    c.fillStyle = '#8E3E1C'; c.beginPath(); c.moveTo(-3, -4.5); c.quadraticCurveTo(-3.5, -10, -1.5, -12); c.quadraticCurveTo(0.5, -9, 0.5, -5); c.closePath(); c.fill();
    c.fillStyle = '#4A1E0C'; c.beginPath(); c.moveTo(-2.4, -10.6); c.quadraticCurveTo(-3.2, -14.5, -1.2, -15.2); c.quadraticCurveTo(-0.8, -13, -0.6, -11); c.closePath(); c.fill();
    // the eye, with its pale ring
    c.fillStyle = '#F2E2C6'; c.beginPath(); c.ellipse(3, -2.4, 2.3, 2.2 * Math.max(0.3, 1 - (o.blink || 0)), 0, 0, TAU); c.fill();
    c.fillStyle = '#140A05'; c.beginPath(); c.ellipse(3.2, -2.4, 1.5, 1.5 * Math.max(0.12, 1 - (o.blink || 0)), 0, 0, TAU); c.fill();
    if (!(o.blink > 0.5)) { c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(3.7, -3, 0.45, 0, TAU); c.fill(); }
    c.fillStyle = '#2A1208'; c.beginPath(); c.ellipse(9.4, 1.2, 0.9, 0.7, 0, 0, TAU); c.fill();
    c.restore();
    c.restore();
    c.restore();
  }

  root.NoelRig = { reindeer, deerHead, snowman, robin, squirrel, gift, seeded, lerp, clamp, frac, TAU, GIFTS };
}(typeof window !== 'undefined' ? window : globalThis));

/* ---------------- the Noel scene on the website ----------------
 * Hero: the cafe's own photo, unchanged, with string lights across its top, a snow drift along its foot, two snowmen
 * (they wave when Santa flies over) and a reindeer with her calf who gallop in, stop to graze or look around, and go.
 * Page: Santa's sleigh flies across the screen on a new path each time, dropping gifts that land on the photos;
 * reindeer and hopping snowmen burst out from behind the menu and cake photos and run off; a reindeer peeks from
 * behind a photo; a robin hops along the garland; now and then a reindeer gallops along the bottom of the screen.
 * Reduced motion: one still, lit picture. Everything has pointer-events: none and stops while the tab is hidden. */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;
  const R = window.NoelRig;
  const { TAU, lerp, clamp, frac, seeded } = R;
  const H = document.documentElement;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const conn = navigator.connection || {};
  const lite = Boolean(window.PMLite || conn.saveData || /(^|-)2g|3g/.test(conn.effectiveType || '')) || (navigator.hardwareConcurrency || 8) <= 4;
  const DPR = () => Math.min(lite ? 1.5 : 2, window.devicePixelRatio || 1);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  const off = (k) => H.classList.contains(`xmas-no-${k}`);

  // Santa, his sleigh and the reindeer are drawn in code in /js/xmas-sleigh.js, loaded here, and drawn once into short
  // loops of frames sized for this screen before the first flight
  function loadSleigh() {
    if (window.NoelSleigh || document.getElementById('xmas-sleigh-js')) return;
    const sc = document.createElement('script'); sc.id = 'xmas-sleigh-js'; sc.src = `/js/xmas-sleigh.js?v=${window.PM_V || ''}`; sc.defer = true;
    (document.head || document.body).appendChild(sc);
  }
  loadSleigh();

  function fit(cv, w, h) {
    const d = DPR(); cv.width = Math.max(1, Math.round(w * d)); cv.height = Math.max(1, Math.round(h * d));
    cv.style.width = `${w}px`; cv.style.height = `${h}px`;
    const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); return x;
  }

  /* ================= the hero ================= */
  const S = { cv: null, x: null, w: 0, h: 0, sky: null, ground: 0, wide: false, swags: [], men: [], herd: null, drift: [], vis: true };

  function heroLayout() {
    const hero = document.getElementById('hero'); if (!hero) return false;
    if (!S.cv || !hero.contains(S.cv)) {
      S.cv = document.createElement('canvas'); S.cv.className = 'noel-stage'; S.cv.setAttribute('aria-hidden', 'true');
      hero.insertBefore(S.cv, hero.firstChild);
      if (S.io) S.io.disconnect();
      S.io = new IntersectionObserver((e) => { S.vis = e[0].isIntersecting; loop(); }); S.io.observe(S.cv);
    }
    const hr = hero.getBoundingClientRect(); const media = hero.querySelector('.hero-media');
    const mr = media ? media.getBoundingClientRect() : hr;
    S.w = hr.width; S.h = hr.height; S.wide = window.innerWidth >= 821;
    S.x = fit(S.cv, S.w, S.h);
    if (!S.L) S.L = document.createElement('canvas'); S.lx = fit(S.L, S.w, S.h);
    // the page's own colour, for the snow to melt into
    S.bg = (getComputedStyle(H).getPropertyValue('--bg') || '').trim(); if (!/^(#[0-9a-f]{3,8}|rgba?\()/i.test(S.bg)) S.bg = '#FBF6EE';
    S.sky = { x: mr.left - hr.left, y: mr.top - hr.top, w: mr.width, h: mr.height };
    S.ground = S.wide ? S.h - 20 : S.sky.y + S.sky.h - 50;
    // which side the photo sits on (computers): 1 right, -1 left, 0 the whole width
    S.side = !S.wide ? 0 : S.sky.x > 1 ? 1 : S.sky.x + S.sky.w < S.w - 1 ? -1 : 0;
    S.k = S.wide ? 1 : 0.72; // character scale
    const r = seeded(42);
    // string lights: swags hung across the top of the photo
    const x0 = S.sky.x - 10; const x1 = S.sky.x + S.sky.w + 10; const top = S.sky.y + (S.wide ? 18 : 6);
    const span = S.wide ? 3 : 2; const step = (x1 - x0) / span;
    S.swags = [];
    for (let i = 0; i < span; i += 1) {
      const a = x0 + i * step; const b = a + step; const sag = step * (S.wide ? 0.16 : 0.2);
      const bulbs = []; const nb = Math.max(6, Math.round(step / (S.wide ? 30 : 24)));
      for (let j = 1; j < nb; j += 1) bulbs.push({ t: j / nb, c: j % 5 === 2 ? '255,170,90' : j % 7 === 3 ? '255,120,110' : '255,226,160', p: r() * TAU });
      S.swags.push({ a, b, y: top, sag, bulbs });
    }
    // a second, deeper row of lights on computers
    if (S.wide) S.swags.push({ a: S.sky.x + S.sky.w * 0.18, b: S.sky.x + S.sky.w * 0.86, y: top + 26, sag: S.sky.w * 0.08, bulbs: Array.from({ length: 22 }, (_, j) => ({ t: (j + 1) / 23, c: j % 4 === 1 ? '255,170,90' : '255,226,160', p: r() * TAU })) });
    // the snowmen
    const gx = S.wide ? (S.side > 0 ? [S.sky.x + S.sky.w * 0.42, S.sky.x + S.sky.w - 90] : S.side < 0 ? [S.sky.x + 90, S.sky.x + S.sky.w * 0.58] : [S.sky.x + 90, S.sky.x + S.sky.w - 90]) : [32, S.w - 30];
    S.men = [{ x: gx[0], s: S.k * (S.wide ? 0.62 : 0.4), dir: 1, wave: 0, blinkAt: rnd(1, 4), blink: 0, seed: 3 }, { x: gx[1], s: S.k * (S.wide ? 0.52 : 0.34), dir: -1, wave: 0, blinkAt: rnd(2, 5), blink: 0, seed: 8 }];
    S.drift = Array.from({ length: 9 }, () => r());
    return true;
  }

  function swagAt(sw, t) { const b = sw.blow || 0; const m = Math.sin(Math.PI * t); return [lerp(sw.a, sw.b, t) + b * 3 * m, sw.y + m * sw.sag * (1 - b * 0.12) + (sw.bob || 0) * m]; }
  function drawLights(c, t, still) {
    const hr = !still && S.cv ? S.cv.getBoundingClientRect() : null;
    for (const sw of S.swags) {
      if (hr && window.PMXmas && window.PMXmas.wind) { const W = window.PMXmas.wind(hr.left + (sw.a + sw.b) / 2); sw.blow = lerp(sw.blow || 0, W, 0.06); sw.bob = Math.sin(t * 1.7 + sw.a * 0.01) * W * 1.6; } else { sw.blow = 0; sw.bob = 0; }
      c.strokeStyle = 'rgba(30,24,20,.75)'; c.lineWidth = 1.1; c.beginPath();
      for (let i = 0; i <= 30; i += 1) { const [px, py] = swagAt(sw, i / 30); if (i) c.lineTo(px, py); else c.moveTo(px, py); }
      c.stroke();
      sw.bulbs.forEach((b, i) => {
        const [bx, by0] = swagAt(sw, b.t); const by = by0 + 4;
        const chase = 0.5 + 0.5 * Math.sin(t * 1.8 - i * 0.55); const tw = 0.6 + 0.4 * Math.sin(t * 3.1 + b.p);
        let a = still ? 0.9 : clamp(0.35 + chase * 0.45 + tw * 0.2 + 0.06 * Math.sin(t * 10.3 + b.p * 5), 0, 1);
        if (!still) { if (b.out > 0) { b.out -= 1 / 60; a *= Math.random() < 0.35 ? 0.6 : 0.12; } else if ((i + sw.bulbs.length) % 9 === 4 && Math.random() < 0.003) b.out = rnd(0.1, 0.45); }
        const g = c.createRadialGradient(bx, by, 0, bx, by, 14);
        g.addColorStop(0, `rgba(${b.c},${a * 0.55})`); g.addColorStop(0.3, `rgba(${b.c},${a * 0.18})`); g.addColorStop(1, `rgba(${b.c},0)`);
        c.fillStyle = g; c.beginPath(); c.arc(bx, by, 14, 0, TAU); c.fill();
        c.fillStyle = '#2B2520'; c.fillRect(bx - 1.3, by - 4.5, 2.6, 2.5);
        c.fillStyle = `rgba(255,248,230,${0.55 + a * 0.45})`; c.beginPath(); c.ellipse(bx, by, 2.1, 2.9, 0, 0, TAU); c.fill();
      });
    }
  }
  function drawBank(c) {
    const y = S.ground; const w = S.w;
    c.save(); if (S.wide) { c.translate(S.sky.x, 0); } const bw = S.wide ? S.sky.w : w;
    const g = c.createLinearGradient(0, y - 22, 0, y + 30);
    g.addColorStop(0, 'rgba(236,240,247,0)'); g.addColorStop(0.28, 'rgba(236,240,247,.96)'); g.addColorStop(0.62, S.bg); g.addColorStop(1, S.bg);
    c.fillStyle = g; c.beginPath(); c.moveTo(0, y + 30);
    const n = S.drift.length;
    for (let i = 0; i <= n; i += 1) { const xx = (i / n) * bw; c.lineTo(xx, y - 6 - S.drift[i % n] * 10); }
    c.lineTo(bw, y + 30); c.closePath(); c.fill();
    // below the drift, solid page colour, so the snow runs straight into the page
    const yb = S.wide ? S.h : S.sky.y + S.sky.h; if (yb > y + 29) { c.fillStyle = S.bg; c.fillRect(0, y + 29, bw, yb - y - 29); }
    // a soft blue line where light meets shade
    c.strokeStyle = 'rgba(150,165,195,.3)'; c.lineWidth = 1; c.beginPath();
    for (let i = 0; i <= n; i += 1) { const xx = (i / n) * bw; const yy = y - 2 - S.drift[i % n] * 6; if (i) c.lineTo(xx, yy); else c.moveTo(xx, yy); }
    c.stroke(); c.restore();
  }
  // keep the scene on the photo: fade it out where the photo itself fades into the page, so it never runs over the words
  function trimToSky(c) {
    const { x, y, w, h } = S.sky;
    c.save(); c.globalCompositeOperation = 'destination-out';
    if (S.side) {
      // the photo is see-through at its inner edge and solid from 42% in: fade the scene from 10% to 36%
      const a = S.side > 0 ? x + w * 0.1 : x + w * 0.9; const b = S.side > 0 ? x + w * 0.36 : x + w * 0.64;
      const g = c.createLinearGradient(a, 0, b, 0); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; if (S.side > 0) c.fillRect(0, 0, b, S.h); else c.fillRect(b, 0, S.w - b, S.h);
    }
    if (!S.wide && y + h < S.h) { c.fillStyle = '#000'; c.fillRect(0, y + h, S.w, S.h - y - h); }
    c.restore();
  }

  /* --- the reindeer and her calf on the snow --- */
  // a little play: gallop in, slow to a walk, stop and graze or look round, then gallop away
  function newHerd(t) {
    const fromRight = Math.random() < 0.6; const dir = fromRight ? -1 : 1;
    const stopX = S.wide ? lerp(S.sky.x + S.sky.w * (S.side > 0 ? 0.5 : 0.25), S.sky.x + S.sky.w * (S.side < 0 ? 0.5 : 0.78), Math.random()) : lerp(S.w * 0.3, S.w * 0.7, Math.random());
    return { dir, x: fromRight ? S.w + 90 : -90, stopX, state: 'in', t0: t, p: 0, calfP: 0.3, run: 1, amp: 1, graze: 0, look: 0, blink: 0, blinkAt: t + 2, stay: rnd(3.5, 6), act: Math.random() < 0.6 ? 'graze' : 'look' };
  }
  function drawHerd(c, t, dt) {
    if (!S.herd) { if (t > (S.herdNext || 0)) S.herd = newHerd(t); else return; }
    const d = S.herd; const s = S.k * (S.wide ? 0.62 : 0.46); const stride = 150 * s;
    let speed = 0;
    if (d.state === 'in') {
      const left = (d.stopX - d.x) * d.dir;
      d.run = clamp(left / (stride * 3), 0, 1); d.amp = clamp(left / (stride * 0.6), 0.25, 1);
      speed = lerp(stride * 0.9, stride / 0.42, d.run) * d.amp;
      if (left < 2) { d.state = 'stay'; d.t0 = t; }
    } else if (d.state === 'stay') {
      d.amp = Math.max(0, d.amp - dt * 3); const k = t - d.t0;
      const on = clamp(Math.min(k / 0.8, (d.stay - k) / 0.8), 0, 1);
      if (d.act === 'graze') { d.graze = ease(on); d.look = 0.06 * Math.sin(t * 6) * on; } else { d.look = -0.25 * ease(on) + 0.12 * Math.sin(k * 1.3) * on; d.ear = 0.3 * Math.max(0, Math.sin(k * 4)) * on; }
      if (k > d.stay) { d.state = 'out'; d.t0 = t; }
    } else {
      d.run = clamp((t - d.t0) / 0.8, 0, 1); d.amp = clamp((t - d.t0) / 0.3, 0, 1); d.graze = 0; d.look = 0;
      speed = lerp(stride * 0.9, stride / 0.42, d.run) * d.amp;
      if (d.x < -140 || d.x > S.w + 140) { S.herd = null; S.herdNext = t + rnd(6, 12); return; }
    }
    d.x += speed * d.dir * dt;
    const cyc = lerp(1.0, 0.42, d.run); d.p += (d.amp > 0.05 ? dt / cyc : 0);
    if (t > d.blinkAt) { d.blinkAt = t + rnd(2.5, 5); d.blinkT = t; }
    d.blink = d.blinkT && t - d.blinkT < 0.16 ? Math.sin(((t - d.blinkT) / 0.16) * Math.PI) : 0;
    // the calf trots behind her mother
    const cx = d.x - d.dir * stride * 0.95;
    R.reindeer(c, { x: cx, y: S.ground + 2, s: s * 0.68, dir: d.dir, p: d.p * 1.15 + d.calfP, run: d.run, amp: d.state === 'stay' ? Math.max(0, d.amp) : d.amp, graze: d.graze * 0.6, look: -d.look * 0.6, blink: d.blink, seed: 21, night: 0.1 });
    R.reindeer(c, { x: d.x, y: S.ground, s, dir: d.dir, p: d.p, run: d.run, amp: d.amp, graze: d.graze, look: d.look, ear: d.ear || 0, blink: d.blink, seed: 5, night: 0.05 });
  }
  function drawMen(c, t) {
    S.men.forEach((m) => {
      const target = m.waveUntil && t < m.waveUntil ? 1 : 0; m.wave = lerp(m.wave, target, 0.08);
      if (t > m.blinkAt) { m.blinkAt = t + rnd(2.5, 5.5); m.bt = t; }
      const blink = m.bt && t - m.bt < 0.18 ? Math.sin(((t - m.bt) / 0.18) * Math.PI) : 0;
      R.snowman(c, { x: m.x, y: S.ground + 4, s: m.s, dir: m.dir, t, wave: m.wave, blink, seed: m.seed, wind: 0.5 + 0.3 * Math.sin(t * 0.4) });
    });
  }

  function heroFrame(t, dt, still) {
    const c = S.x; if (!c) return;
    c.clearRect(0, 0, S.w, S.h);
    drawBank(c);
    // the characters on their own layer, with a soft cool shade so they sit in the snow
    const L = S.lx; L.clearRect(0, 0, S.w, S.h);
    if (!off('elf')) {
      drawMen(L, t);
      if (still) R.reindeer(L, { x: S.wide ? S.sky.x + S.sky.w * (S.side < 0 ? 0.35 : 0.62) : S.w * 0.62, y: S.ground, s: S.k * (S.wide ? 0.62 : 0.46), dir: -1, amp: 0, graze: 0, look: -0.15, seed: 5 });
      else drawHerd(L, t, dt);
    }
    L.save(); L.globalCompositeOperation = 'source-atop'; L.fillStyle = 'rgba(40,52,80,.08)'; L.fillRect(0, 0, S.w, S.h); L.restore();
    c.drawImage(S.L, 0, 0, S.w, S.h);
    drawLights(c, t, still);
    trimToSky(c);
  }

  /* ================= the page: robin, peeking reindeer, a runner ================= */
  const P = { cv: null, x: null, w: 0, h: 0, robin: null, peek: null, peekNext: 0, runner: null, runNext: 0, santa: null, santaNext: 0, gifts: [], sparks: [], esc: [], escNext: 0 };
  function pageLayout() {
    if (!P.cv) { P.cv = document.createElement('canvas'); P.cv.id = 'noel-cast'; P.cv.setAttribute('aria-hidden', 'true'); document.body.appendChild(P.cv); }
    P.w = window.innerWidth; P.h = window.innerHeight; P.x = fit(P.cv, P.w, P.h);
    P.gar = undefined;
    P.navH = parseFloat(getComputedStyle(H).getPropertyValue('--nav-h')) || 64;
    const dock = document.querySelector('.dock'); P.dockH = dock && dock.offsetParent !== null ? dock.getBoundingClientRect().height : 0;
  }
  function garlandAt(u) { if (P.gar === undefined) P.gar = (window.PMXmas && window.PMXmas.garland && window.PMXmas.garland()) || null; return P.gar ? P.gar(u) : [u * P.w, P.navH + 8]; }
  function robinTick(c, t, dt) {
    if (off('garland')) return;
    let r = P.robin;
    if (!r) r = P.robin = { u: 0.35, from: 0.35, to: 0.35, state: 'sit', t0: t, wait: 1.2, dir: 1, look: 0, tail: 0, fx: 0, fy: 0 };
    const [gx, gy] = garlandAt(r.u); const s = P.w < 821 ? 0.72 : 0.9;
    let x = gx; let y = gy + 1; let hop = 0; let flap = 0;
    const k = t - r.t0;
    if (r.state === 'sit') {
      r.look = 0.25 * Math.sin(k * 2.2) * (Math.sin(k * 0.7) > 0 ? 1 : 0); r.tail = Math.max(0, Math.sin(k * 7)) * (k % 2.3 < 0.4 ? 1 : 0);
      if (window.PMXmas && window.PMXmas.weigh) window.PMXmas.weigh(gx, 1.6);
      if (k > r.wait) {
        r.t0 = t; const roll = Math.random();
        if (roll < 0.12) { r.state = 'away'; r.fx = gx; r.fy = gy; r.dir = Math.random() < 0.5 ? -1 : 1; if (window.PMXmas && window.PMXmas.poke) window.PMXmas.poke(gx, -18, 40); }
        else { r.state = 'hop'; r.from = r.u; r.to = clamp(r.u + (Math.random() < 0.5 ? -1 : 1) * rnd(0.025, 0.06), 0.15, 0.85); r.dir = r.to > r.from ? 1 : -1; }
      }
    } else if (r.state === 'hop') {
      const q = clamp(k / 0.26, 0, 1); r.u = lerp(r.from, r.to, q); [x, y] = garlandAt(r.u); hop = Math.sin(q * Math.PI); y -= hop * 10;
      if (q >= 1) { r.state = 'sit'; r.t0 = t; r.wait = rnd(0.5, 2.4); if (window.PMXmas && window.PMXmas.poke) window.PMXmas.poke(x, 20, 40); }
    } else if (r.state === 'away') {
      // flies off the screen, comes back a while later to a new spot
      const q = k / 1.6; flap = 1; x = r.fx + r.dir * q * P.w * 0.7; y = r.fy - Math.sin(Math.min(q, 1) * Math.PI * 0.5) * 40 + Math.sin(k * 9) * 3;
      if (q > 1.6) { r.state = 'back'; r.t0 = t; r.u = rnd(0.2, 0.8); r.dir = -r.dir; }
    } else if (r.state === 'back') {
      const q = clamp(k / 1.5, 0, 1); const [tx, ty] = garlandAt(r.u); flap = 1 - Math.max(0, (q - 0.85) / 0.15);
      x = lerp(tx - r.dir * P.w * 0.6, tx, ease(q)); y = lerp(ty - 60, ty, ease(q)) - Math.sin(q * Math.PI) * 20;
      if (q >= 1) { r.state = 'sit'; r.t0 = t; r.wait = rnd(1, 2.5); if (window.PMXmas && window.PMXmas.poke) window.PMXmas.poke(x, 26, 40); }
    }
    R.robin(c, { x, y, s, dir: r.dir, t, hop, flap, look: r.look, tail: r.tail });
  }
  /* --- a red squirrel that now and then scampers along the garland, bouncing it with every bound, stops to sit up and
   * look about with a flick of its tail, scares the robin off if it gets too close, and runs on off the screen --- */
  function squirrelTick(c, t, dt) {
    if (off('garland') || off('elf')) { P.sq = null; return; }
    if (!P.sq) {
      if (t < P.sqNext) return;
      P.sqNext = t + rnd(24, 42);
      // only where there is room above the rope for it (in the app's overlay the rope hangs just under the status bar)
      const gl = window.PMXmas && window.PMXmas.garland(); if (!gl || gl(0.5)[1] < 44) return;
      const dir = Math.random() < 0.5 ? 1 : -1;
      P.sq = { dir, u: dir > 0 ? -0.04 : 1.04, q: 0, run: 1, state: 'run', stopU: rnd(0.3, 0.7), t0: t, look: 0, tail: 0, lastFoot: 0 };
    }
    const q = P.sq; const s = P.w < 821 ? 0.62 : 0.78; const perU = 1 / Math.max(320, P.w);
    if (q.state === 'run') {
      q.run = Math.min(1, q.run + dt * 3); q.u += q.dir * 210 * s * perU * dt; q.q += dt * 2.6;
      if ((q.stopU - q.u) * q.dir <= 0 && !q.stopped) { q.state = 'sit'; q.t0 = t; q.stopped = true; }
      if (q.u < -0.08 || q.u > 1.08) { P.sq = null; return; }
    } else {
      const k = t - q.t0; q.run = Math.max(0, q.run - dt * 4);
      q.look = 0.35 * Math.sin(k * 2.4) * (k > 0.5 ? 1 : 0); q.tail = k % 1.6 < 0.35 ? 1 : 0;
      if (k > 2.8) { q.state = 'run'; q.q = 0; }
    }
    const [x, y] = garlandAt(clamp(q.u, 0, 1));
    const [x2, y2] = garlandAt(clamp(q.u + q.dir * 0.01, 0, 1));
    const ang = clamp(Math.atan2((y2 - y) * q.dir, Math.abs(x2 - x) || 1), -0.5, 0.5);
    // every bound lands with a little thump on the rope; sitting, its weight rests there
    const ph = frac(q.q);
    if (q.run > 0.3 && ph < q.lastFoot && window.PMXmas && window.PMXmas.poke) window.PMXmas.poke(x, 16, 40);
    q.lastFoot = ph;
    if (window.PMXmas && window.PMXmas.weigh) window.PMXmas.weigh(x, q.run > 0.3 ? 1.4 : 2.4);
    if (P.robin && P.robin.state === 'sit') { const [rx] = garlandAt(P.robin.u); if (Math.abs(rx - x) < 80) { P.robin.state = 'away'; P.robin.t0 = t; const [fx, fy] = garlandAt(P.robin.u); P.robin.fx = fx; P.robin.fy = fy; P.robin.dir = rx > x ? 1 : -1; if (window.PMXmas && window.PMXmas.poke) window.PMXmas.poke(rx, -18, 40); } }
    const blink = (t % 3.1) < 0.12 ? 1 : 0;
    c.save(); c.translate(x, y + 2); c.rotate(ang * q.dir);
    R.squirrel(c, { x: 0, y: 0, s, dir: q.dir, q: q.q, run: q.run, tail: q.tail, look: q.look, blink, t });
    c.restore();
  }
  function pickPhoto() {
    const list = [...document.querySelectorAll('main .pic img, .pic img')].filter((im) => !im.closest('#hero') && !im.closest('.modal, .drawer'));
    const ok = list.map((im) => im.closest('.pic') || im).map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width >= 90 && r.height >= 70 && r.top > P.navH + 70 && r.bottom < P.h - P.dockH - 20 && r.left > -2 && r.right < P.w + 2);
    return ok.length ? ok[Math.floor(Math.random() * ok.length)] : null;
  }
  function peekTick(c, t) {
    if (off('elf')) return;
    if (!P.peek) {
      if (t < P.peekNext) return;
      const ph = pickPhoto(); P.peekNext = t + rnd(7, 13); if (!ph) return;
      const r = ph.r; const fromTop = Math.random() < 0.4 || r.width > P.w * 0.7 || ph.el.getAttribute('data-noel') === 'top';
      const right = r.right < P.w - 70 ? (r.left > 70 ? Math.random() < 0.5 : true) : false;
      const round = parseFloat(getComputedStyle(ph.el).borderTopLeftRadius) >= Math.min(r.width, r.height) * 0.4;
      P.peek = { el: ph.el, t0: t, fromTop, right, round, dur: rnd(3.6, 5), seed: Math.floor(rnd(1, 99)) };
    }
    const pk = P.peek; const r = pk.el.getBoundingClientRect(); const k = t - pk.t0;
    if (!pk.el.isConnected || k > pk.dur) { P.peek = null; return; }
    const out = ease(clamp(Math.min(k / 0.8, (pk.dur - k) / 0.7), 0, 1));
    const s = clamp(r.height / 150, 0.5, 0.95);
    c.save();
    // clip away the photo itself, so the reindeer is behind it
    c.beginPath(); c.rect(0, P.navH, P.w, P.h - P.navH - P.dockH);
    if (pk.round) { c.moveTo(r.left + r.width / 2 + r.width / 2, r.top + r.height / 2); c.ellipse(r.left + r.width / 2, r.top + r.height / 2, r.width / 2, r.height / 2, 0, 0, TAU, true); }
    else c.rect(r.right, r.top, -r.width, r.height);
    c.clip('evenodd');
    const blink = (k % 2.1) < 0.15 ? Math.sin(((k % 2.1) / 0.15) * Math.PI) : 0;
    const look = 0.18 * Math.sin(k * 1.6) * out; const ear = 0.35 * Math.max(0, Math.sin(k * 5)) * (k % 1.7 < 0.5 ? 1 : 0);
    if (pk.fromTop) {
      // antlers first, then the eyes over the top edge
      const x = r.left + r.width * (pk.right ? 0.72 : 0.28); const y = r.top + 34 * s - out * 40 * s;
      c.save(); c.translate(x, y); c.scale(s * (pk.right ? -1 : 1), s); c.rotate(-0.25 + look);
      c.fillStyle = '#6E4B33'; c.beginPath(); c.ellipse(-4, 22, 13, 24, 0.2, 0, TAU); c.fill();
      R.deerHead(c, { blink, ear }); c.restore();
    } else {
      const edge = pk.right ? r.right : r.left; const d = pk.right ? 1 : -1;
      const x = edge - d * 30 * s + d * out * 44 * s; const y = r.top + r.height * 0.42;
      c.save(); c.translate(x, y); c.scale(s * d, s); c.rotate(0.15 + look);
      c.fillStyle = '#6E4B33'; c.beginPath(); c.ellipse(-16, 10, 22, 14, 0.4, 0, TAU); c.fill();
      R.deerHead(c, { blink, ear }); c.restore();
    }
    c.restore();
  }
  function runnerTick(c, t, dt) {
    if (off('elf') || H.classList.contains('xmas-no-runner')) return; // xmas-no-runner: the app, where it would cross the order bar
    if (!P.runner) {
      if (t < P.runNext) return;
      P.runNext = t + rnd(22, 38); if (window.scrollY < 200) return;
      const dir = Math.random() < 0.5 ? 1 : -1;
      P.runner = { dir, x: dir > 0 ? -80 : P.w + 80, p: 0, stopX: rnd(P.w * 0.3, P.w * 0.7), stopped: false, t0: 0, amp: 1, run: 1, look: 0 };
    }
    const d = P.runner; const s = P.w < 821 ? 0.42 : 0.55; const stride = 150 * s;
    if (!d.stopped && (d.stopX - d.x) * d.dir < stride * 2.5 && (d.stopX - d.x) * d.dir > 0) { d.run = clamp(((d.stopX - d.x) * d.dir) / (stride * 2.5), 0, 1); d.amp = clamp(((d.stopX - d.x) * d.dir) / (stride * 0.5), 0.2, 1); }
    if (!d.stopped && (d.stopX - d.x) * d.dir <= 1) { d.stopped = true; d.t0 = t; }
    let speed = lerp(stride * 0.9, stride / 0.42, d.run) * d.amp;
    if (d.stopped) {
      const k = t - d.t0; speed = 0; d.amp = Math.max(0, d.amp - dt * 3);
      d.look = -0.3 * ease(clamp(Math.min(k / 0.6, (2.6 - k) / 0.6), 0, 1)); d.ear = 0.3 * Math.max(0, Math.sin(k * 5));
      if (k > 2.6) { d.stopped = 'gone'; d.stopX = d.dir > 0 ? P.w * 9 : -P.w * 9; d.run = 0; d.amp = 0.3; d.t1 = t; }
    } else if (d.stopped === 'gone') { d.run = clamp((t - d.t1) / 0.8, 0, 1); d.amp = clamp((t - d.t1) / 0.3, 0.3, 1); }
    if (d.stopped !== true) d.x += speed * d.dir * dt;
    d.p += d.amp > 0.05 ? dt / lerp(1, 0.42, d.run) : 0;
    const y = P.h - P.dockH - 10 * s - 64 * s;
    R.reindeer(c, { x: d.x, y: y + 64 * s - 64 * s, s, dir: d.dir, p: d.p, run: d.run, amp: d.amp, look: d.look, ear: d.ear || 0, seed: 13 });
    if (d.x < -200 || d.x > P.w + 200) P.runner = null;
  }
  /* --- Santa over the whole page: a new path each time, gifts falling onto the photos --- */
  // the team's size on this screen: three pairs on a wide screen, two on a phone
  const PS = 178; // from one pair to the next, in the drawing's own units
  function teamSize() {
    const W = P.w; const phone = W < 821; const pairs = phone ? 2 : 3;
    const units = 250 + pairs * PS; const want = phone ? Math.min(W * 0.72, 320) : clamp(W * 0.36, 420, 570); // about a quarter smaller (owner, 14 Dec)
    return { pairs, sc: want / units, units };
  }
  function bakeTick() {
    const NS = window.NoelSleigh; if (!NS || !P.w) return null;
    const { sc } = teamSize(); const k = sc * DPR();
    if (!P.bk || (!P.santa && Math.abs(P.bk.k - k) / k > 0.22)) {
      P.bk = NS.baker({ k, mk: (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; }, blur: true });
    }
    if (!P.bk.ready) for (let i = 0; i < (lite ? 2 : 4) && !P.bk.step(); i += 1);
    return P.bk.ready ? P.bk : null;
  }
  function launchSanta(t) {
    const W = P.w; const phone = W < 821; const top = P.navH + 30; const bot = Math.max(top + 60, (P.h - P.dockH) * 0.5);
    const far = Math.random() < 0.25; // now and then a smaller team, further off and slower
    const T = teamSize(); const sc = T.sc * (far ? 0.6 : 1);
    const y0 = rnd(top + 40, bot); const y1 = clamp(y0 + rnd(-160, 120) * (phone ? 0.5 : 1), top + 40, bot);
    const len = (T.units + 120) * sc;
    P.santa = { t0: t, dur: (phone ? 7.5 : 11.5) * (far ? 1.35 : 1) * rnd(0.92, 1.1), sc, pairs: T.pairs, len, dir: Math.random() < 0.5 ? -1 : 1,
      y0, y1, arc: rnd(-90, 60) * (phone ? 0.6 : 1), wav: rnd(14, 34) * (far || phone ? 0.6 : 1), wph: rnd(0, TAU), lastGift: t, far, ph: rnd(0, 1) };
    // the photos a gift can land on, looked up once per flight
    P.perches = [...document.querySelectorAll('main .pic, .pic')].filter((el) => !el.closest('#hero') && !el.closest('.modal, .drawer'))
      .map((el) => ({ el, round: parseFloat(getComputedStyle(el).borderTopLeftRadius) >= el.getBoundingClientRect().width * 0.4 }));
  }
  // the path: a gentle swoop across the screen; y for any x, and its slope
  function pathY(s, x) {
    // measured over the whole flight, from the moment the lead enters to the moment the sleigh leaves, so a long team on a
    // narrow phone still rides one gentle curve and does not bend in a hoop
    const u = clamp((x + s.len) / (P.w + 2 * s.len), 0, 1); const v = s.dir > 0 ? u : 1 - u;
    return lerp(s.y0, s.y1, v) + Math.sin(Math.PI * v) * s.arc + Math.sin(TAU * v * 0.85 + s.wph) * s.wav;
  }
  function place(s, x, t, bobPh) {
    const y = pathY(s, x) + Math.sin(t * 2.2 + bobPh) * 2.5 * s.sc;
    const k = clamp((pathY(s, x + 6) - pathY(s, x - 6)) / 12, -0.3, 0.3);
    const ang = Math.atan2(k * s.dir, s.dir);
    const ca = Math.cos(ang); const sa = Math.sin(ang); const fy = s.dir < 0 ? -1 : 1; const sc = s.sc;
    return { x, y, ang, fy, sc, w: (q) => [x + (q[0] * ca - q[1] * fy * sa) * sc, y + (q[0] * sa + q[1] * fy * ca) * sc] };
  }
  function sprite(c, el, img, box) {
    c.save(); c.translate(el.x, el.y); c.rotate(el.ang); c.scale(el.sc, el.sc * el.fy);
    c.drawImage(img, box.x, box.y, box.w, box.h); c.restore();
  }
  function strap(c, a, b, sag, w, col, hi) {
    const mx = (a[0] + b[0]) / 2; const my = (a[1] + b[1]) / 2 + sag;
    c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(mx, my, b[0], b[1]); c.strokeStyle = col; c.lineWidth = w; c.stroke();
    if (hi) { c.beginPath(); c.moveTo(a[0], a[1] - w * 0.3); c.quadraticCurveTo(mx, my - w * 0.3, b[0], b[1] - w * 0.3); c.strokeStyle = hi; c.lineWidth = w * 0.35; c.stroke(); }
  }
  function rein(c, pts, w, col) {
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i += 1) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    const z = pts[pts.length - 1]; const y = pts[pts.length - 2];
    c.quadraticCurveTo((y[0] + z[0]) / 2, Math.max(y[1], z[1]) + 4 * w, z[0], z[1]);
    c.strokeStyle = col; c.lineWidth = w; c.stroke();
  }
  function flyTeam(c, s, t, bk) {
    const NS = window.NoelSleigh; const u = (t - s.t0) / s.dur;
    const lead = s.dir > 0 ? lerp(-40, P.w + s.len + 40, u) : lerp(P.w + 40, -s.len - 40, u);
    const D = bk.deer; const SL = bk.sleigh; const FARK = { dx: 7, dy: -21, s: 0.9 };
    // each pair a step out of time with the next; each follows the path the one ahead has flown
    const pairs = [];
    for (let i = 0; i < s.pairs; i += 1) {
      const el = place(s, lead - s.dir * i * PS * s.sc, t, i * 1.3);
      const ph = frac(t * 1.75 + s.ph + i * 0.31); const fi = Math.floor(ph * NS.DEER_N) % NS.DEER_N;
      pairs.push({ el, fi, pts: D.pts[fi] });
    }
    const sl = place(s, lead - s.dir * ((s.pairs - 1) * PS + 196) * s.sc, t, 4.1);
    const si = Math.floor(frac(t / 1.3 + s.ph) * NS.SANTA_N) % NS.SANTA_N; const sp = SL.pts[si];
    const chest = (pr, far) => pr.el.w(far ? [FARK.dx + 52 * FARK.s, FARK.dy - 2 * FARK.s] : [52, -2]);
    const traceTo = (i, far) => (i < s.pairs - 1 ? chest(pairs[i + 1], far) : sl.w(sp.hitch[far ? 1 : 0]));
    const tw = Math.max(0.8, 1.7 * s.sc); const sag = 5 * s.sc;
    c.save(); c.lineCap = 'round';
    // far traces, behind everything
    pairs.forEach((pr, i) => strap(c, pr.el.w(pr.pts.far.collar), traceTo(i, true), sag, tw * 0.85, 'rgba(30,16,10,.75)'));
    // the sleigh, then the pairs from the back to the lead
    sprite(c, sl, SL.frames[si], SL.box);
    for (let i = pairs.length - 1; i >= 0; i -= 1) sprite(c, pairs[i].el, D.frames[pairs[i].fi], D.box);
    // near traces over the flanks
    pairs.forEach((pr, i) => strap(c, pr.el.w(pr.pts.near.collar), traceTo(i, false), sag, tw, '#2A150D', 'rgba(255,214,170,.28)'));
    // the reins: from Santa's hands, through the rings on each saddle pad, to every bridle
    ['near', 'far'].forEach((side) => {
      const hand = sl.w(side === 'near' ? sp.nearHand : sp.farHand);
      pairs.forEach((pr, i) => {
        const pts = [hand]; for (let j = s.pairs - 1; j >= i; j -= 1) pts.push(pairs[j].el.w(pairs[j].pts[side].pad));
        pts.push(pr.el.w(pr.pts[side].bit));
        rein(c, pts, Math.max(0.6, (side === 'near' ? 1.05 : 0.8) * s.sc), side === 'near' ? 'rgba(48,24,14,.92)' : 'rgba(40,22,14,.6)');
      });
    });
    c.restore();
    // light: the lantern's warm glow, the lead's red nose, and stardust from the runners and hooves
    c.save(); c.globalCompositeOperation = 'lighter';
    const L = sl.w(sp.lantern); const fl = 0.85 + 0.15 * Math.sin(t * 13) * Math.sin(t * 7.3);
    let g = c.createRadialGradient(L[0], L[1], 0, L[0], L[1], 70 * s.sc);
    g.addColorStop(0, `rgba(255,214,140,${0.55 * fl})`); g.addColorStop(0.25, `rgba(255,180,90,${0.2 * fl})`); g.addColorStop(1, 'rgba(255,170,80,0)');
    c.fillStyle = g; c.beginPath(); c.arc(L[0], L[1], 70 * s.sc, 0, TAU); c.fill();
    const N = pairs[0].el.w(pairs[0].pts.near.nose); const pulse = 0.75 + 0.25 * Math.sin(t * 4);
    g = c.createRadialGradient(N[0], N[1], 0, N[0], N[1], 16 * s.sc); g.addColorStop(0, `rgba(255,90,70,${0.85 * pulse})`); g.addColorStop(0.35, `rgba(255,40,30,${0.35 * pulse})`); g.addColorStop(1, 'rgba(255,30,20,0)');
    c.fillStyle = g; c.beginPath(); c.arc(N[0], N[1], 16 * s.sc, 0, TAU); c.fill();
    c.fillStyle = `rgba(255,120,100,${0.9 * pulse})`; c.beginPath(); c.arc(N[0], N[1], 2.2 * s.sc, 0, TAU); c.fill();
    c.restore();
    const R0 = sl.w(sp.tail);
    for (let i = 0; i < (lite ? 2 : 5); i += 1) P.sparks.push({ x: R0[0] + rnd(-6, 6), y: R0[1] + rnd(-4, 4), vx: rnd(-10, 10) - s.dir * 30, vy: rnd(-10, 16), life: 1, r: rnd(0.6, 2.2) * Math.max(0.7, s.sc) });
    if (Math.random() < 0.5) { const pr = pairs[Math.floor(Math.random() * pairs.length)]; const hv = pr.pts.near.hooves[Math.floor(Math.random() * 4)]; const hw = pr.el.w(hv); P.sparks.push({ x: hw[0], y: hw[1], vx: -s.dir * rnd(10, 30), vy: rnd(-6, 10), life: 0.7, r: rnd(0.5, 1.4) }); }
    return { sl, sp };
  }
  function santaTick(c, t, dt) {
    const bk = bakeTick();
    if (off('sleigh')) { P.santa = null; } else if (!P.santa && bk && t > P.santaNext) launchSanta(t);
    const s = P.santa;
    if (s && bk) {
      const u = (t - s.t0) / s.dur;
      if (u > 1) { P.santa = null; P.santaNext = t + rnd(7, 14); } else {
        c.save(); c.globalAlpha = s.far ? 0.88 : 1;
        const { sl, sp } = flyTeam(c, s, t, bk);
        c.restore();
        // the team's wake tugs the garland as it flies past close to it
        if (window.PMXmas && window.PMXmas.wake) { window.PMXmas.wake(sl.x, sl.y, s.far ? 0.5 : 1, dt); const ld = place(s, (s.dir > 0 ? lerp(-40, P.w + s.len + 40, u) : lerp(P.w + 40, -s.len - 40, u)), t, 0); window.PMXmas.wake(ld.x, ld.y, s.far ? 0.4 : 0.8, dt); }
        // gifts come out of the sack
        const [bx, by] = sl.w(sp.sack);
        if (t - s.lastGift > rnd(0.55, 1.15) && bx > 20 && bx < P.w - 20) {
          s.lastGift = t; const gw = rnd(15, 23) * (P.w < 821 ? 0.85 : 1.05) * (s.far ? 0.72 : 1);
          P.gifts.push({ x: bx, y: by - 4, vx: -s.dir * rnd(10, 40), vy: rnd(-30, -8), r: rnd(-0.4, 0.4), vr: rnd(-2.2, 2.2), w: gw, h: gw * rnd(0.75, 1), kind: Math.floor(rnd(0, 6)), rest: 0, a: 1, sw: rnd(0, TAU) });
        }
        // the snowmen in the big photo wave as he passes over them
        if (S.cv && S.vis) { const hr = S.cv.getBoundingClientRect(); S.men.forEach((m) => { if (Math.abs(hr.left + m.x - sl.x) < 180) m.waveUntil = t + 2.6; }); }
      }
    }
    // the stardust and the falling gifts
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = P.sparks.length - 1; i >= 0; i -= 1) {
      const p = P.sparks[i]; p.life -= dt * 0.7; if (p.life <= 0) { P.sparks.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 10 * dt;
      c.fillStyle = `rgba(255,${190 + Math.round(55 * p.life)},${110 + Math.round(70 * p.life)},${p.life * p.life})`;
      c.beginPath(); c.arc(p.x, p.y, p.r * (0.5 + p.life), 0, TAU); c.fill();
    }
    c.restore();
    const floor = P.h - P.dockH;
    for (let i = P.gifts.length - 1; i >= 0; i -= 1) {
      const g = P.gifts[i];
      if (!g.rest) {
        const py = g.y;
        g.vy = Math.min(g.vy + 80 * dt, 75); g.vx *= 1 - dt * 0.6; g.sw += dt * 2.4;
        g.x += (g.vx + Math.sin(g.sw) * 14) * dt; g.y += g.vy * dt; g.r += g.vr * dt;
        if (Math.random() < 0.4) P.sparks.push({ x: g.x + rnd(-3, 3), y: g.y - g.h / 2, vx: rnd(-6, 6), vy: rnd(-14, -4), life: 0.6, r: rnd(0.5, 1.3) });
        // land on the top edge of a photo it falls onto, or at the bottom of the screen
        for (const pc of P.perches || []) {
          const rr = pc.el.getBoundingClientRect(); const edge = rr.top - g.h / 2 + 1;
          const inX = pc.round ? Math.abs(g.x - (rr.left + rr.width / 2)) < rr.width * 0.2 : g.x > rr.left + 8 && g.x < rr.right - 8;
          if (inX && py <= edge && g.y >= edge && rr.top > P.navH + 20) { g.rest = t; g.on = pc.el; g.ox = g.x - rr.left; g.oy = edge - rr.top; g.r = rnd(-0.1, 0.1); g.stay = rnd(4, 7); break; }
        }
        if (!g.rest && g.y > floor - g.h / 2 - 2) { g.y = floor - g.h / 2 - 2; g.rest = t; g.r = rnd(-0.1, 0.1); g.stay = 1.6; }
      } else {
        if (g.on) { const rr = g.on.getBoundingClientRect(); g.x = rr.left + g.ox; g.y = rr.top + g.oy; }
        g.a = clamp(1 - (t - g.rest - g.stay) / 1.2, 0, 1); if (g.a <= 0) { P.gifts.splice(i, 1); continue; }
      }
      const gl = c.createRadialGradient(g.x, g.y, 0, g.x, g.y, g.w * 1.5); gl.addColorStop(0, `rgba(255,220,150,${0.25 * g.a})`); gl.addColorStop(1, 'rgba(255,220,150,0)');
      c.fillStyle = gl; c.beginPath(); c.arc(g.x, g.y, g.w * 1.5, 0, TAU); c.fill();
      R.gift(c, g);
    }
    if (P.gifts.length > 30) P.gifts.splice(0, P.gifts.length - 30);
  }

  /* --- reindeer and snowmen that burst out from behind a photo and run off across the page --- */
  function escapeTick(c, t, dt) {
    if (off('elf')) { P.esc = []; return; }
    if (t > P.escNext && P.esc.length < 2) {
      P.escNext = t + rnd(4, 8);
      const ph = pickPhoto();
      // data-noel="top" (the app's menu photos): nobody runs out sideways over the prices
      if (ph && ph.el.getAttribute('data-noel') !== 'top' && !P.esc.some((e) => e.el === ph.el) && (!P.peek || P.peek.el !== ph.el)) {
        const r = ph.r; const deer = Math.random() < 0.62;
        const dir = r.left + r.width / 2 < P.w / 2 ? 1 : -1;
        const round = parseFloat(getComputedStyle(ph.el).borderTopLeftRadius) >= Math.min(r.width, r.height) * 0.4;
        const s = deer ? clamp(r.height / 230, 0.3, 0.52) : clamp(r.height / 340, 0.22, 0.36);
        P.esc.push({ el: ph.el, deer, dir, round, s, ox: r.width / 2, state: 'go', t0: t, p: Math.random(), run: 1, amp: 1, look: 0, wave: 0, stopAt: rnd(0.18, 0.4) * P.w, seed: deer ? 9 : 14, blinkAt: t + 1.5 });
      }
    }
    for (let i = P.esc.length - 1; i >= 0; i -= 1) {
      const e = P.esc[i]; const r = e.el.getBoundingClientRect();
      if (!e.el.isConnected || r.bottom < -150 || r.top > P.h + 150) { P.esc.splice(i, 1); continue; }
      const k = t - e.t0;
      const stride = (e.deer ? 150 : 70) * e.s; let speed = 0;
      if (e.state === 'go') {
        const left = e.stopAt - Math.abs(e.ox - r.width / 2);
        e.run = e.deer ? clamp(left / (stride * 2.5), 0, 1) : 1; e.amp = e.deer ? clamp(left / (stride * 0.5), 0.25, 1) : 1;
        speed = e.deer ? lerp(stride * 0.9, stride / 0.42, e.run) * e.amp : stride / 0.55;
        if (left <= 1) { e.state = 'stay'; e.t1 = t; }
      } else if (e.state === 'stay') {
        const q = t - e.t1; e.amp = Math.max(0, e.amp - dt * 3);
        const on = ease(clamp(Math.min(q / 0.5, (2.4 - q) / 0.5), 0, 1));
        e.look = -0.3 * on; e.wave = on; e.ear = 0.3 * Math.max(0, Math.sin(q * 5)) * on;
        if (q > 2.4) { e.state = 'off'; e.t1 = t; }
      } else {
        const q = t - e.t1; e.run = clamp(q / 0.8, 0, 1); e.amp = clamp(q / 0.3, 0.3, 1); e.look = 0; e.wave = 0;
        speed = e.deer ? lerp(stride * 0.9, stride / 0.42, e.run) * e.amp : stride / 0.5;
        if (r.left + e.ox < -200 || r.left + e.ox > P.w + 200) { P.esc.splice(i, 1); continue; }
      }
      e.ox += speed * e.dir * dt;
      e.p += e.deer ? (e.amp > 0.05 ? dt / lerp(1, 0.42, e.run) : 0) : (speed > 0 ? dt / 0.55 : 0);
      if (t > e.blinkAt) { e.blinkAt = t + rnd(2.5, 5); e.bt = t; }
      const blink = e.bt && t - e.bt < 0.16 ? Math.sin(((t - e.bt) / 0.16) * Math.PI) : 0;
      const x = r.left + e.ox; const feet = r.bottom - 4;
      c.save();
      // the photo itself is cut out of the canvas, so they come from behind it
      c.beginPath(); c.rect(0, P.navH, P.w, P.h - P.navH - P.dockH);
      if (e.round) { c.moveTo(r.right, r.top + r.height / 2); c.ellipse(r.left + r.width / 2, r.top + r.height / 2, r.width / 2, r.height / 2, 0, 0, TAU, true); } else c.rect(r.right, r.top, -r.width, r.height);
      c.clip('evenodd');
      if (e.deer) R.reindeer(c, { x, y: feet - 66 * e.s, s: e.s, dir: e.dir, p: e.p, run: e.run, amp: e.amp, look: e.look, ear: e.ear || 0, blink, seed: e.seed });
      else {
        // a snowman hopping: up, a lean into the hop, a squash as he lands
        const q = e.p % 1; const moving = speed > 0; const hop = moving ? Math.sin(q * Math.PI) : 0; const sq = moving ? Math.max(0, Math.cos(q * Math.PI * 2)) * 0.06 : 0;
        c.fillStyle = `rgba(40,55,85,${0.2 - hop * 0.1})`; c.beginPath(); c.ellipse(x, feet, 34 * e.s * (1 - hop * 0.3), 5 * e.s, 0, 0, TAU); c.fill();
        c.save(); c.translate(x, feet - hop * 26 * e.s); c.rotate((moving ? 0.1 : 0) * e.dir); c.scale(1 + sq, 1 - sq);
        R.snowman(c, { x: 0, y: 0, s: e.s, dir: e.dir, t, wave: e.wave, blink, seed: e.seed, bare: true, wind: 0.6 });
        c.restore();
      }
      c.restore();
    }
  }
  function pageFrame(t, dt) {
    const c = P.x; if (!c) return;
    c.clearRect(0, 0, P.w, P.h);
    if (document.body.classList.contains('lock') || document.querySelector('.shade')) return; // a sheet is open: keep out of the way
    robinTick(c, t, dt);
    squirrelTick(c, t, dt);
    peekTick(c, t);
    escapeTick(c, t, dt);
    runnerTick(c, t, dt);
    santaTick(c, t, dt);
  }

  /* ================= the clock ================= */
  let raf = 0; let on = false; let last = 0;
  function frame(ms) {
    raf = 0; if (!on || document.hidden) return;
    if (window.PMLite && last && ms / 1000 - last < 0.03) { raf = requestAnimationFrame(frame); return; } // lite: about 30 frames a second
    const t = ms / 1000; const dt = Math.min(0.05, last ? t - last : 0.016); last = t;
    if (S.vis) heroFrame(t, dt, false);
    pageFrame(t, dt);
    raf = requestAnimationFrame(frame);
  }
  function loop() { if (on && !raf && !document.hidden && !still()) { last = 0; raf = requestAnimationFrame(frame); } }
  function drawStill() { if (heroLayout()) { heroFrame(performance.now() / 1000, 0, true); } if (P.x) P.x.clearRect(0, 0, P.w, P.h); }
  function layout() { heroLayout(); pageLayout(); if (still()) drawStill(); }
  let rt = 0;
  window.addEventListener('resize', () => { if (!on) return; clearTimeout(rt); rt = setTimeout(layout, 180); });
  document.addEventListener('visibilitychange', loop);

  window.PMNoel = {
    start() {
      if (!on) { on = true; P.santaNext = performance.now() / 1000 + 1.5; P.escNext = performance.now() / 1000 + 3; S.herdNext = performance.now() / 1000 + 2.5; P.peekNext = performance.now() / 1000 + 6; P.runNext = performance.now() / 1000 + 18; P.sqNext = performance.now() / 1000 + 9; }
      layout(); if (still()) drawStill(); else loop();
    },
    refresh() { if (on) { layout(); loop(); } },
    stop() {
      on = false; if (raf) cancelAnimationFrame(raf); raf = 0;
      if (S.io) S.io.disconnect(); [S.cv, P.cv].forEach((el) => { if (el) el.remove(); }); S.cv = null; S.x = null; P.cv = null; P.x = null; S.herd = null; P.robin = null; P.sq = null; P.peek = null; P.runner = null; P.santa = null; P.bk = null; P.gifts = []; P.sparks = []; P.esc = [];
    },
  };
}());
