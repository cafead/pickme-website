/* Pick Me Cafe: Santa's sleigh for the Noel look (14 Dec 2026), loaded by xmas-noel.js.
 * Santa, his sleigh and his reindeer are drawn in code, in a three-quarter view with light and depth:
 *  - each reindeer gallops through the air in a full stride (legs with real joints: shoulder, elbow, knee, fetlock,
 *    hip, stifle, hock), its back stretching and gathering, head and mane moving, in harness with bells;
 *  - the reindeer come in pairs, the far one of each pair a step out of time and in shadow;
 *  - Santa sits in a lacquered sleigh with gold runners and a lantern, holding the reins, beard and hat in the wind.
 * The pictures are drawn once into a short loop of frames (with a touch of motion blur on the legs), so flying them
 * across the page costs no more than drawing a few pictures. The flight itself (the curved path, each pair following
 * the one ahead, the traces and reins between them, the lantern glow) is in xmas-noel.js.
 * Nothing here touches ordering, payment, sign-in or admin. */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const lerp = (a, b, t) => a + (b - a) * t;
  const frac = (v) => v - Math.floor(v);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function seeded(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function hex(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  // k < 1 darker, k > 1 lighter; a = alpha
  function sh(h, k, a) {
    let [r, g, b] = hex(h);
    if (k < 1) { r *= k; g *= k; b *= k; } else { r += (255 - r) * (k - 1); g += (255 - g) * (k - 1); b += (255 - b) * (k - 1); }
    return a == null ? `rgb(${r | 0},${g | 0},${b | 0})` : `rgba(${r | 0},${g | 0},${b | 0},${a})`;
  }
  const cr = (a, b, c, d, t) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  // a looping pose track: keys [[p, [values]]], p from 0 to 1, read with a smooth curve
  function track(keys, p) {
    const n = keys.length; p = frac(p);
    let i = n - 1; for (let j = 0; j < n; j += 1) if (keys[j][0] <= p) i = j;
    const k0 = keys[(i - 1 + n) % n]; const k1 = keys[i]; const k2 = keys[(i + 1) % n]; const k3 = keys[(i + 2) % n];
    let p2 = k2[0]; if (p2 <= k1[0]) p2 += 1; let pp = p; if (pp < k1[0]) pp += 1;
    const t = (pp - k1[0]) / (p2 - k1[0]);
    return k1[1].map((_, j) => cr(k0[1][j], k1[1][j], k2[1][j], k3[1][j], t));
  }
  // a smooth closed outline through points
  function blob(c, pts, open) {
    const n = pts.length; c.moveTo(pts[0][0], pts[0][1]);
    const m = open ? n - 1 : n;
    for (let i = 0; i < m; i += 1) {
      const p0 = pts[(i - 1 + n) % n]; const p1 = pts[i]; const p2 = pts[(i + 1) % n]; const p3 = pts[(i + 2) % n];
      const a = open && i === 0 ? p1 : p0; const d = open && i === n - 2 ? p2 : p3;
      c.bezierCurveTo(p1[0] + (p2[0] - a[0]) / 6, p1[1] + (p2[1] - a[1]) / 6, p2[0] - (d[0] - p1[0]) / 6, p2[1] - (d[1] - p1[1]) / 6, p2[0], p2[1]);
    }
    if (!open) c.closePath();
  }
  // a tapered limb through joints, added to the current path
  function capsule(c, x1, y1, w1, x2, y2, w2) {
    const a = Math.atan2(y2 - y1, x2 - x1); const nx = -Math.sin(a); const ny = Math.cos(a);
    // wound the same way as the arcs, so the overlaps fill instead of cancelling
    c.moveTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2); c.lineTo(x2 - nx * w2 / 2, y2 - ny * w2 / 2);
    c.lineTo(x2 + nx * w2 / 2, y2 + ny * w2 / 2); c.lineTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2); c.closePath();
    c.moveTo(x1 + w1 / 2, y1); c.arc(x1, y1, w1 / 2, 0, TAU);
    c.moveTo(x2 + w2 / 2, y2); c.arc(x2, y2, w2 / 2, 0, TAU);
  }
  function limb(c, pts, ws, fill, light) {
    c.beginPath(); for (let i = 0; i < pts.length - 1; i += 1) capsule(c, pts[i][0], pts[i][1], ws[i], pts[i + 1][0], pts[i + 1][1], ws[i + 1]);
    c.fillStyle = fill; c.fill();
    if (light) { // a soft lit edge toward the moon (up and forward)
      c.beginPath(); for (let i = 0; i < pts.length - 1; i += 1) capsule(c, pts[i][0] + ws[i] * 0.16, pts[i][1] - ws[i] * 0.2, ws[i] * 0.42, pts[i + 1][0] + ws[i + 1] * 0.16, pts[i + 1][1] - ws[i + 1] * 0.2, ws[i + 1] * 0.42);
      c.fillStyle = light; c.fill();
    }
  }
  const chain = (x, y, angles, lens) => { const out = [[x, y]]; let a = 0; angles.forEach((r, i) => { a += r; x += Math.sin(a) * lens[i]; y += Math.cos(a) * lens[i]; out.push([x, y]); }); return out; };
  function gold(c, y0, y1, k) {
    const g = c.createLinearGradient(0, y0, 0, y1); k = k || 1;
    g.addColorStop(0, sh('#FFF1C2', k)); g.addColorStop(0.35, sh('#E4BE63', k)); g.addColorStop(0.7, sh('#A97C26', k)); g.addColorStop(1, sh('#6E4C12', k));
    return g;
  }
  function bell(c, x, y, r, k) {
    const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, sh('#FFF6CF', k)); g.addColorStop(0.35, sh('#E8C25E', k)); g.addColorStop(1, sh('#7A5512', k));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.fillStyle = sh('#2A1C08', k); c.beginPath(); c.ellipse(x, y + r * 0.45, r * 0.55, r * 0.14, 0, 0, TAU); c.fill();
  }

  /* ===================== the flying reindeer ===================== */
  // Facing right, origin in the middle of the body. p = stride phase (0 stretched out, 0.5 gathered under).
  // Joint angles are measured from straight down, forward positive.
  const FORE = [ // upper (abs), forearm (rel), pastern (rel)
    [0.00, [1.12, -0.12, 0.34]],
    [0.14, [0.80, -0.04, 0.18]],
    [0.29, [0.10, -0.04, -0.02]],
    [0.41, [-0.48, -0.30, -0.42]],
    [0.55, [-0.12, -1.65, -0.55]],
    [0.70, [0.52, -2.35, -0.35]],
    [0.85, [1.02, -1.15, 0.20]],
  ];
  const HIND = [ // thigh (abs), gaskin (rel), cannon (rel), pastern (rel)
    [0.00, [-0.62, -0.10, 0.08, -0.28]],
    [0.15, [-0.34, -0.95, 1.25, 0.32]],
    [0.31, [0.22, -1.65, 1.78, 0.36]],
    [0.46, [0.80, -1.38, 1.05, 0.26]],
    [0.61, [0.72, -0.86, 0.56, 0.12]],
    [0.76, [0.30, -0.56, 0.30, 0.00]],
    [0.90, [-0.24, -0.30, 0.14, -0.16]],
  ];
  const DEER = { back: '#3E291C', flank: '#6B4830', lowflank: '#866249', belly: '#D9CDB8', mane: '#E6DCCB', leg: '#4A3223', shin: '#34241A', sock: '#EAE2D3', hoof: '#262019', antler: '#9C8160' };
  const furCache = {};
  function furOf(seed) {
    if (furCache[seed]) return furCache[seed];
    const r = seeded(seed); const out = [];
    for (let i = 0; i < 160; i += 1) out.push([lerp(-56, 52, r()), lerp(-26, 22, r()), lerp(3, 7.5, r()), lerp(0.5, 1.2, r()), r() < 0.7, r()]);
    return (furCache[seed] = out);
  }
  // a whole leg as one soft shape: joints with widths, filled from the body colour at the top to the dark shin below,
  // lit along its front edge and shaded along its back
  function legShape(c, pts, ws, top, bot, k, far) {
    const n = pts.length; const L = []; const Rr = [];
    for (let i = 0; i < n; i += 1) {
      const a = pts[Math.max(0, i - 1)]; const b = pts[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0]; let dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      L.push([pts[i][0] - dy * ws[i] / 2, pts[i][1] + dx * ws[i] / 2]); Rr.push([pts[i][0] + dy * ws[i] / 2, pts[i][1] - dx * ws[i] / 2]);
    }
    const e = pts[n - 1]; const e0 = pts[n - 2]; const ed = Math.hypot(e[0] - e0[0], e[1] - e0[1]) || 1;
    const cap = [e[0] + (e[0] - e0[0]) / ed * ws[n - 1] * 0.45, e[1] + (e[1] - e0[1]) / ed * ws[n - 1] * 0.45];
    const s0 = pts[0]; const s1 = pts[1]; const sd = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) || 1;
    const cap0 = [s0[0] - (s1[0] - s0[0]) / sd * ws[0] * 0.45, s0[1] - (s1[1] - s0[1]) / sd * ws[0] * 0.45];
    const ring = [cap0, ...L, cap, ...Rr.reverse()];
    const path = () => {
      c.beginPath(); const m = ring.length; const mid = (i) => [(ring[i % m][0] + ring[(i + 1) % m][0]) / 2, (ring[i % m][1] + ring[(i + 1) % m][1]) / 2];
      const s = mid(0); c.moveTo(s[0], s[1]);
      for (let i = 1; i <= m; i += 1) { const q = mid(i); c.quadraticCurveTo(ring[i % m][0], ring[i % m][1], q[0], q[1]); }
      c.closePath();
    };
    const g = c.createLinearGradient(pts[0][0], pts[0][1], e[0], e[1]);
    g.addColorStop(0, sh(top, k)); g.addColorStop(0.45, sh(lerp1(top, bot), k)); g.addColorStop(1, sh(bot, k));
    path(); c.fillStyle = g; c.fill();
    c.save(); path(); c.clip(); c.lineCap = 'round'; c.lineJoin = 'round';
    const line = (ox, oy, w, col) => { c.beginPath(); pts.forEach((q, i) => { const x = q[0] + ox * ws[i]; const y = q[1] + oy * ws[i]; if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.strokeStyle = col; c.lineWidth = w; c.stroke(); };
    // shade the back edge, light the front edge (the moon is up and ahead)
    line(-0.42, 0.34, 6, sh('#120A06', 1, far ? 0.22 : 0.3));
    if (!far) { line(0.36, -0.3, 5, sh('#D8AE86', 1, 0.2 * k)); line(0.44, -0.36, 1.6, sh('#FFE2B8', 1, 0.35 * k)); }
    c.restore();
  }
  const lerp1 = (a, b) => { const x = hex(a); const y = hex(b); return '#' + x.map((v, i) => Math.round((v + y[i]) / 2).toString(16).padStart(2, '0')).join(''); };
  const dir = (a, l) => [Math.sin(a) * l, Math.cos(a) * l];
  const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
  const midp = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
  function sock(c, a, b, k) { c.beginPath(); capsule(c, a[0], a[1], 7.4, b[0], b[1], 7.2); c.fillStyle = sh(DEER.sock, k); c.fill(); }
  function foreLeg(c, S, p, k, far) {
    const [a1, a2, a3] = track(FORE, p);
    const J0 = [S[0] + 2, S[1] - 5]; const J1 = add(J0, dir(a1 * 0.45 - 0.15, 17));
    const J2 = add(J1, dir(a1, 22)); const J3 = add(J2, dir(a1 + a2, 19)); const J4 = add(J3, dir(a1 + a2 + a3, 8));
    legShape(c, [J0, J1, midp(J1, J2, 0.45), J2, midp(J2, J3, 0.5), J3, J4], [28, 19, 13, 8.8, 7, 7.6, 6.4], '#6B4830', DEER.shin, k, far);
    sock(c, midp(J2, J3, 0.86), midp(J3, J4, 0.25), k);
    hoof(c, J4, a1 + a2 + a3, k);
    return J4;
  }
  function hindLeg(c, Hp, p, k, far) {
    const [a1, a2, a3, a4] = track(HIND, p);
    const J0 = [Hp[0] + 6, Hp[1] - 6]; const J1 = add(J0, dir(a1, 25));
    const J2 = add(J1, dir(a1 + a2, 26)); const J3 = add(J2, dir(a1 + a2 + a3, 20)); const J4 = add(J3, dir(a1 + a2 + a3 + a4, 8));
    legShape(c, [J0, midp(J0, J1, 0.5), J1, midp(J1, J2, 0.45), J2, midp(J2, J3, 0.5), J3, J4], [32, 27, 19, 13, 9, 7, 7.6, 6.4], '#6E4A31', DEER.shin, k, far);
    sock(c, midp(J2, J3, 0.86), midp(J3, J4, 0.25), k);
    hoof(c, J4, a1 + a2 + a3 + a4, k);
    return J4;
  }
  function hoof(c, at, ang, k) {
    c.save(); c.translate(at[0], at[1]); c.rotate(-ang);
    const g = c.createLinearGradient(-4, 0, 5, 0); g.addColorStop(0, sh('#4A4038', k)); g.addColorStop(1, sh(DEER.hoof, k));
    c.fillStyle = g; c.beginPath(); c.moveTo(-3.6, -1.5); c.quadraticCurveTo(5.5, -2.5, 6, 3.5); c.quadraticCurveTo(1, 5.5, -4.2, 4); c.closePath(); c.fill();
    c.strokeStyle = sh('#100C08', k); c.lineWidth = 0.6; c.beginPath(); c.moveTo(1.5, -1.5); c.lineTo(2.2, 4.4); c.stroke();
    c.restore();
  }
  function antler(c, k, side) {
    c.lineCap = 'round'; c.lineJoin = 'round';
    const col = sh(DEER.antler, k); const tip = sh('#E2D2B4', k);
    const beam = (pts, w0, w1) => {
      for (let i = 0; i < pts.length - 1; i += 1) {
        const t = i / (pts.length - 1);
        c.strokeStyle = t > 0.6 ? tip : col; c.lineWidth = lerp(w0, w1, t) * 1.35;
        c.beginPath(); c.moveTo(pts[i][0], pts[i][1]); c.lineTo(pts[i + 1][0], pts[i + 1][1]); c.stroke();
      }
    };
    const o = side;
    // the main beam sweeps back and up, then forward at the crown
    beam([[0, 0], [-6 + o, -12], [-14 + o, -24], [-20 + o, -38], [-20 + o, -52], [-14 + o, -63], [-6 + o, -68]], 4.2, 1.6);
    // the brow tine and its shovel, forward over the face
    beam([[-2, -4], [6, -9], [12, -10], [17, -8]], 2.6, 1.4);
    beam([[12, -10], [15, -15], [19, -16]], 1.6, 1);
    // the bez tine
    beam([[-6 + o, -13], [2 + o, -20], [9 + o, -22]], 2.4, 1.2);
    // points on the crown
    beam([[-20 + o, -40], [-30 + o, -46], [-35 + o, -52]], 2, 1);
    beam([[-20 + o, -51], [-28 + o, -60], [-30 + o, -68]], 1.8, 1);
    beam([[-15 + o, -62], [-17 + o, -72], [-14 + o, -78]], 1.6, 0.9);
    beam([[-9 + o, -66], [-4 + o, -76], [1 + o, -79]], 1.5, 0.9);
    // moonlight along the beam
    c.strokeStyle = sh('#FFF0D2', 1, 0.28 * k); c.lineWidth = 1;
    c.beginPath(); c.moveTo(-5 + o, -13); c.lineTo(-13 + o, -25); c.lineTo(-19 + o, -39); c.lineTo(-19 + o, -52); c.stroke();
  }
  // the head, in its own space: origin at the poll, facing right, muzzle a little down
  function head(c, p, k, o) {
    const ear = Math.sin(TAU * p * 2 + 1) * 0.08;
    c.save(); c.translate(3, -1); c.scale(0.8, 0.8); antler(c, k * 0.72, 3); c.restore();
    // the ear behind, laid back in the wind
    c.save(); c.translate(-2, -1); c.rotate(-2.75 - ear); c.fillStyle = sh('#4E3424', k); c.beginPath(); c.ellipse(9, 0, 10, 3.6, 0, 0, TAU); c.fill(); c.restore();
    const g = c.createLinearGradient(0, -12, 0, 16);
    g.addColorStop(0, sh('#7E5A3E', k)); g.addColorStop(0.5, sh('#5F412D', k)); g.addColorStop(1, sh('#3C281B', k));
    c.fillStyle = g; c.beginPath();
    blob(c, [[-6, -6], [4, -10], [14, -8], [26, -2], [36, 6], [39, 12], [35, 16], [24, 15], [12, 12], [0, 10], [-8, 4]]);
    c.fill();
    // pale chin and the soft grey of the muzzle
    c.fillStyle = sh('#BFAF95', k, 0.6); c.beginPath(); c.ellipse(27, 13.5, 9, 3, 0.12, 0, TAU); c.fill();
    c.fillStyle = sh('#8C7560', k, 0.5); c.beginPath(); c.ellipse(31, 7, 6, 5, 0.3, 0, TAU); c.fill();
    // the nose
    if (o.red) {
      const ng = c.createRadialGradient(37, 8, 0.6, 38, 9, 5.2); ng.addColorStop(0, '#FFB4A0'); ng.addColorStop(0.4, '#E3241B'); ng.addColorStop(1, '#7A0A08');
      c.fillStyle = ng; c.beginPath(); c.ellipse(38, 9.5, 4.6, 4, 0.3, 0, TAU); c.fill();
    } else {
      const ng = c.createRadialGradient(37, 7.5, 0.5, 38, 9, 4.6); ng.addColorStop(0, sh('#6A5A54', k)); ng.addColorStop(1, sh('#18110E', k));
      c.fillStyle = ng; c.beginPath(); c.ellipse(38, 9.5, 4, 3.6, 0.3, 0, TAU); c.fill();
    }
    c.fillStyle = sh('#0C0806', k); c.beginPath(); c.ellipse(37.5, 11, 1.2, 0.8, 0.4, 0, TAU); c.fill();
    c.strokeStyle = sh('#20140E', k); c.lineWidth = 0.7; c.beginPath(); c.moveTo(35, 14.5); c.quadraticCurveTo(30, 15.5, 26, 14.6); c.stroke();
    // the eye, a little narrowed against the wind
    c.save(); c.translate(13, -1.5); c.rotate(0.2);
    c.fillStyle = sh('#2C1D14', k); c.beginPath(); c.ellipse(0, 0, 3.6, 2.6, 0, 0, TAU); c.fill();
    c.fillStyle = '#0B0705'; c.beginPath(); c.ellipse(0.3, 0.2, 2.6, 2, 0, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(1.2, -0.7, 0.75, 0, TAU); c.fill();
    c.fillStyle = sh('#5A3E2B', k); c.beginPath(); c.ellipse(0, -2.2, 4, 1.4, 0, Math.PI, TAU); c.fill();
    c.restore();
    // the bridle: a red noseband and cheek strap with a gold rosette, and the ring the reins clip to
    c.lineCap = 'round';
    c.strokeStyle = sh('#8C141C', k); c.lineWidth = 2.6;
    c.beginPath(); c.moveTo(25, -0.5); c.quadraticCurveTo(26.5, 7, 25.5, 15); c.stroke();
    c.beginPath(); c.moveTo(25.5, 4); c.quadraticCurveTo(12, 4, 1, -6); c.stroke();
    c.strokeStyle = sh('#C0303A', k, 0.6); c.lineWidth = 0.8;
    c.beginPath(); c.moveTo(24.6, -0.5); c.quadraticCurveTo(26, 7, 25, 14); c.stroke();
    bell(c, 25.5, 4, 2.2, k);
    c.strokeStyle = gold(c, 9, 15, k); c.lineWidth = 1.3; c.beginPath(); c.arc(27.5, 13, 2.1, 0, TAU); c.stroke();
    // the near ear and antler
    c.save(); c.translate(-1, -3); c.rotate(-2.6 + ear);
    const eg = c.createLinearGradient(0, -3, 0, 3); eg.addColorStop(0, sh('#7C5739', k)); eg.addColorStop(1, sh('#4E3424', k));
    c.fillStyle = eg; c.beginPath(); c.ellipse(10, 0, 11, 4, 0, 0, TAU); c.fill();
    c.fillStyle = sh('#D9C8AA', k, 0.55); c.beginPath(); c.ellipse(10, 0.8, 7, 1.6, 0, 0, TAU); c.fill(); c.restore();
    c.save(); c.scale(0.86, 0.86); antler(c, k, 0); c.restore();
    return { bit: [27.5, 13], nose: [39, 9.5] };
  }
  // one reindeer. o: k (light, 1 lit .. 0.5 in shadow), seed, red (a red nose), far (the far one of the pair)
  function deer(c, p, o) {
    const k = o.k == null ? 1 : o.k; const f = Math.cos(TAU * p); const arch = (1 - f) * 2.6;
    const out = {};
    c.save(); c.translate(0, -2.6 * Math.cos(TAU * p)); c.rotate(-0.045 * Math.sin(TAU * p + 0.4));
    const S = [31 + 3 * f, -4]; const Hp = [-33 - 3 * f, -5 + arch * 0.4]; const lp = p + (o.ld || 0);
    // far legs
    out.hooves = [hindLeg(c, Hp, lp + 0.07, k * 0.66, true), foreLeg(c, S, lp + 0.08, k * 0.66, true)];
    // the tail, a white flag that flicks up
    c.save(); c.translate(Hp[0] - 17, Hp[1] - 10); c.rotate(-0.9 + 0.3 * Math.sin(TAU * p + 2));
    c.fillStyle = sh('#F2ECE0', k); c.beginPath(); c.ellipse(-5, 0, 7, 3.4, 0, 0, TAU); c.fill(); c.restore();
    // the body
    const body = () => {
      c.beginPath(); blob(c, [[S[0] + 22, S[1] + 2], [S[0] + 14, S[1] - 16], [S[0] + 2, S[1] - 23], [(S[0] + Hp[0]) / 2, -24 - arch], [Hp[0] + 7, Hp[1] - 21],
        [Hp[0] - 15, Hp[1] - 13], [Hp[0] - 18, Hp[1] + 2], [Hp[0] - 10, Hp[1] + 16], [Hp[0] + 14, Hp[1] + 19 - arch * 0.5], [(S[0] + Hp[0]) / 2, 21 - arch * 0.7],
        [S[0] + 3, S[1] + 24], [S[0] + 17, S[1] + 16]]);
    };
    const bg = c.createLinearGradient(0, -27, 0, 24);
    bg.addColorStop(0, sh(DEER.back, k)); bg.addColorStop(0.34, sh(DEER.flank, k)); bg.addColorStop(0.6, sh(DEER.lowflank, k));
    bg.addColorStop(0.7, sh('#A99079', k)); bg.addColorStop(0.82, sh(DEER.belly, k)); bg.addColorStop(1, sh('#BFB29C', k * 0.9));
    body(); c.fillStyle = bg; c.fill();
    c.save(); body(); c.clip();
    // the dark stripe along the flank, the pale rump, light on the shoulder and haunch, shadow under the belly
    c.fillStyle = sh('#3A271A', k, 0.35); c.beginPath(); c.ellipse(-2, 9, 46, 3.2, -0.03, 0, TAU); c.fill();
    const rp = c.createRadialGradient(Hp[0] - 17, Hp[1] - 4, 1, Hp[0] - 17, Hp[1] - 4, 11); rp.addColorStop(0, sh('#F2EBDF', k, 0.95)); rp.addColorStop(0.7, sh('#E6DCCB', k, 0.8)); rp.addColorStop(1, sh('#E6DCCB', k, 0));
    c.fillStyle = rp; c.beginPath(); c.arc(Hp[0] - 17, Hp[1] - 4, 11, 0, TAU); c.fill();
    const lit = (x, y, r, a) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, sh('#E8C49E', 1, a * k)); g.addColorStop(1, sh('#E8C49E', 1, 0)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
    lit(S[0] - 2, S[1] - 8, 20, 0.22); lit(Hp[0] + 4, Hp[1] - 10, 22, 0.2); lit(0, -20, 26, 0.1);
    const rnd = c.createLinearGradient(Hp[0] - 20, 0, S[0] + 24, 0); rnd.addColorStop(0, 'rgba(18,10,6,.42)'); rnd.addColorStop(0.16, 'rgba(18,10,6,0)'); rnd.addColorStop(0.82, 'rgba(18,10,6,0)'); rnd.addColorStop(1, 'rgba(18,10,6,.3)');
    c.fillStyle = rnd; c.fillRect(-80, -40, 170, 80);
    const ao = c.createLinearGradient(0, 8, 0, 26); ao.addColorStop(0, 'rgba(20,14,10,0)'); ao.addColorStop(1, `rgba(20,14,10,${0.35})`); c.fillStyle = ao; c.fillRect(-70, 8, 140, 20);
    c.lineCap = 'round';
    for (const [fx, fy, len, w, dark, ph] of furOf(o.seed || 3)) {
      const x = fx * (fx > 0 ? (S[0] + 20) / 51 : (18 - Hp[0]) / 51); const y = fy;
      c.strokeStyle = dark ? `rgba(28,18,10,${0.2 * (0.6 + ph * 0.4)})` : `rgba(255,236,210,${0.13 * k})`; c.lineWidth = w;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - len * 0.85, y + len * 0.5); c.stroke();
    }
    c.restore();
    // moonlight along the back
    const rg = c.createLinearGradient(0, -28, 0, -14); rg.addColorStop(0, sh('#FFE2B8', 1, 0.75 * k)); rg.addColorStop(1, sh('#FFE2B8', 1, 0));
    body(); c.strokeStyle = rg; c.lineWidth = 1.8; c.stroke();
    // the neck, reaching forward, with the pale shaggy mane beneath
    const na = 0.62 + 0.07 * Math.sin(TAU * p + 1.1);
    const H0 = [S[0] + 16 + Math.cos(na) * 30, S[1] - 14 - Math.sin(na) * 30];
    const ng = c.createLinearGradient(S[0], S[1] - 30, S[0] + 30, S[1] + 10);
    ng.addColorStop(0, sh('#6E4C34', k)); ng.addColorStop(0.55, sh('#9B8269', k)); ng.addColorStop(1, sh('#CBBDA6', k));
    c.fillStyle = ng; c.beginPath();
    c.moveTo(S[0] - 2, S[1] - 21);
    c.quadraticCurveTo(S[0] + 18, S[1] - 34, H0[0] - 6, H0[1] - 6);
    c.lineTo(H0[0] + 8, H0[1] + 10);
    c.quadraticCurveTo(S[0] + 30, S[1] - 2, S[0] + 20, S[1] + 10);
    c.closePath(); c.fill();
    c.strokeStyle = sh('#FFE2B8', 1, 0.45 * k); c.lineWidth = 1.2; c.beginPath(); c.moveTo(S[0] - 1, S[1] - 22); c.quadraticCurveTo(S[0] + 18, S[1] - 35, H0[0] - 6, H0[1] - 6); c.stroke();
    const r = seeded((o.seed || 3) * 7 + 1); c.lineCap = 'round';
    for (let i = 0; i < 34; i += 1) {
      const t = r(); const bx = lerp(H0[0] + 4, S[0] + 21, t); const by = lerp(H0[1] + 9, S[1] + 8, t);
      const len = lerp(6, 13, r()) * (0.5 + t * 0.7); const wv = Math.sin(TAU * p + i * 0.7 + t * 3) * 2.2;
      c.strokeStyle = r() < 0.3 ? sh('#B6A68E', k) : sh(DEER.mane, k * lerp(0.86, 1, r())); c.lineWidth = lerp(1.4, 3, r());
      c.beginPath(); c.moveTo(bx, by - 2); c.quadraticCurveTo(bx - 2, by + len * 0.5, bx - 5 - len * 0.25 + wv, by + len); c.stroke();
    }
    // the harness: a saddle pad with gold rings, a belly band, a red breast collar with bells
    const padX = S[0] - 13; const padY = -23 - arch * 0.7;
    c.save(); c.translate(padX, padY); c.rotate(-0.05);
    c.fillStyle = sh('#7A1018', k); c.beginPath(); c.ellipse(0, 1, 11, 4, 0, 0, TAU); c.fill();
    c.fillStyle = sh('#B3202A', k, 0.8); c.beginPath(); c.ellipse(-1, -0.2, 9, 2, 0, 0, TAU); c.fill();
    c.strokeStyle = gold(c, -9, 0, k); c.lineWidth = 1.6; c.beginPath(); c.arc(-4, -4, 2.6, 0, TAU); c.stroke(); c.beginPath(); c.arc(4, -4.5, 2.6, 0, TAU); c.stroke();
    c.restore();
    c.strokeStyle = sh('#7A1018', k); c.lineWidth = 4; c.lineCap = 'butt';
    c.beginPath(); c.moveTo(padX + 1, padY + 2); c.quadraticCurveTo(padX + 3, 0, padX + 1, 21 - arch * 0.6); c.stroke();
    c.strokeStyle = sh('#C9343E', k, 0.5); c.lineWidth = 1; c.beginPath(); c.moveTo(padX + 2.4, padY + 3); c.quadraticCurveTo(padX + 4.4, 0, padX + 2.4, 20 - arch * 0.6); c.stroke();
    // the breast collar
    c.strokeStyle = sh('#8E1620', k); c.lineWidth = 5.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(S[0] + 1, S[1] - 19); c.quadraticCurveTo(S[0] + 22, S[1] - 12, S[0] + 21, S[1] + 6); c.stroke();
    c.strokeStyle = sh('#D24A52', k, 0.55); c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(S[0] + 2, S[1] - 21); c.quadraticCurveTo(S[0] + 23, S[1] - 14, S[0] + 23, S[1] + 4); c.stroke();
    for (let i = 0; i < 6; i += 1) { // gold studs
      const t = i / 5; const x = (1 - t) * (1 - t) * (S[0] + 1) + 2 * (1 - t) * t * (S[0] + 22) + t * t * (S[0] + 21); const y = (1 - t) * (1 - t) * (S[1] - 19) + 2 * (1 - t) * t * (S[1] - 12) + t * t * (S[1] + 6);
      c.fillStyle = sh('#F3D27E', k); c.beginPath(); c.arc(x, y, 0.95, 0, TAU); c.fill();
    }
    const swing = Math.sin(TAU * p + 0.6) * 0.5;
    for (let i = 0; i < 3; i += 1) {
      const bx = S[0] + 20.5 - i * 1.2 + Math.sin(swing) * 2; const by = S[1] + 7 + i * 4.6 - i * i * 0.3;
      bell(c, bx + Math.sin(swing) * 1.5, by + 2, 2.8, k);
    }
    // a strap of sleigh bells along the flank
    for (let i = 0; i < 5; i += 1) {
      const t = i / 4; const bx = lerp(padX - 2, Hp[0] + 12, t); const by = lerp(-4, -2 - arch * 0.3, t) + Math.sin(t * Math.PI) * 3;
      if (i === 0) { c.strokeStyle = sh('#7A1018', k); c.lineWidth = 2.6; c.beginPath(); c.moveTo(padX - 2, -5); c.quadraticCurveTo((padX + Hp[0]) / 2, 1, Hp[0] + 12, -3 - arch * 0.3); c.stroke(); }
      bell(c, bx + Math.sin(swing + t) * 0.8, by + 3.2, 2.3, k);
    }
    out.collar = [S[0] + 12, S[1] + 2]; out.pad = [padX, padY - 4];
    // the head
    c.save(); c.translate(H0[0], H0[1]); const ha = 0.2 + 0.08 * Math.sin(TAU * p + 2.2); c.rotate(ha);
    const hp = head(c, p, k, o);
    c.restore();
    const rot = (q) => [H0[0] + q[0] * Math.cos(ha) - q[1] * Math.sin(ha), H0[1] + q[0] * Math.sin(ha) + q[1] * Math.cos(ha)];
    out.bit = rot(hp.bit); out.nose = rot(hp.nose);
    // near legs, over the body
    out.hooves.push(hindLeg(c, Hp, lp, k, false), foreLeg(c, S, lp, k, false));
    c.restore();
    // everything above was drawn in the bobbing space: carry the bob into the points
    const dy = -2.6 * Math.cos(TAU * p); const ra = -0.045 * Math.sin(TAU * p + 0.4);
    const fix = (q) => [q[0] * Math.cos(ra) - q[1] * Math.sin(ra), q[0] * Math.sin(ra) + q[1] * Math.cos(ra) + dy];
    ['collar', 'pad', 'bit', 'nose'].forEach((key) => { out[key] = fix(out[key]); });
    out.hooves = out.hooves.map(fix);
    return out;
  }
  // a pair: the far reindeer a little up, back and in shadow, a step out of time
  const FAR = { dx: 7, dy: -21, s: 0.9 };
  function pair(c, p, o, ld) {
    const tmp = o.tmp; const tc = tmp.getContext('2d');
    tc.setTransform(1, 0, 0, 1, 0, 0); tc.clearRect(0, 0, tmp.width, tmp.height);
    tc.setTransform(o.k, 0, 0, o.k, o.ox * o.k, o.oy * o.k);
    tc.save(); tc.translate(FAR.dx, FAR.dy); tc.scale(FAR.s, FAR.s);
    const fp = deer(tc, p + 0.11, { k: 0.8, seed: o.seed + 1, ld }); tc.restore();
    // cool shadow over the far one
    tc.setTransform(1, 0, 0, 1, 0, 0); tc.globalCompositeOperation = 'source-atop'; tc.fillStyle = 'rgba(26,30,46,.3)'; tc.fillRect(0, 0, tmp.width, tmp.height);
    tc.globalCompositeOperation = 'source-over';
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(tmp, 0, 0); c.restore();
    const np = deer(c, p, { k: 1, seed: o.seed, red: o.red, ld });
    const map = (q) => [FAR.dx + q[0] * FAR.s, FAR.dy + q[1] * FAR.s];
    return { near: np, far: { collar: map(fp.collar), pad: map(fp.pad), bit: map(fp.bit), nose: map(fp.nose), hooves: fp.hooves.map(map) } };
  }

  /* ===================== Santa and the sleigh ===================== */
  // Facing right, origin in the middle of the sleigh. q = Santa's own loop (0..1).
  const SLEIGH = { red: '#B0141E', deep: '#5A070C' };
  function panelPath(c) {
    c.beginPath();
    c.moveTo(-96, -48);
    c.bezierCurveTo(-112, -42, -117, -12, -109, 8);
    c.bezierCurveTo(-103, 22, -90, 31, -70, 31);
    c.lineTo(40, 31);
    c.bezierCurveTo(66, 31, 84, 23, 92, 5);
    c.bezierCurveTo(98, -8, 100, -22, 94, -31);
    c.bezierCurveTo(90, -37, 81, -35, 81, -28);
    c.bezierCurveTo(83, -20, 78, -12, 66, -10);
    c.bezierCurveTo(44, -8, 30, -6, 18, -6);
    c.bezierCurveTo(-10, -6, -40, -12, -60, -29);
    c.bezierCurveTo(-72, -40, -84, -52, -96, -48);
    c.closePath();
  }
  function topEdge(c, dx, dy) {
    c.beginPath();
    c.moveTo(81 + dx, -28 + dy);
    c.bezierCurveTo(83 + dx, -20 + dy, 78 + dx, -12 + dy, 66 + dx, -10 + dy);
    c.bezierCurveTo(44 + dx, -8 + dy, 30 + dx, -6 + dy, 18 + dx, -6 + dy);
    c.bezierCurveTo(-10 + dx, -6 + dy, -40 + dx, -12 + dy, -60 + dx, -29 + dy);
    c.bezierCurveTo(-72 + dx, -40 + dy, -84 + dx, -52 + dy, -96 + dx, -48 + dy);
  }
  function runner(c, dx, dy, k) {
    c.lineCap = 'round'; c.lineJoin = 'round';
    const path = () => {
      c.beginPath();
      c.moveTo(-96 + dx, 44 + dy); c.bezierCurveTo(-108 + dx, 44 + dy, -112 + dx, 52 + dy, -102 + dx, 52 + dy);
      c.lineTo(62 + dx, 52 + dy);
      c.bezierCurveTo(92 + dx, 52 + dy, 110 + dx, 38 + dy, 112 + dx, 16 + dy);
      c.bezierCurveTo(114 + dx, -2 + dy, 102 + dx, -8 + dy, 96 + dx, -1 + dy);
      c.bezierCurveTo(91 + dx, 5 + dy, 97 + dx, 12 + dy, 103 + dx, 7 + dy);
    };
    path(); c.strokeStyle = sh('#5A3C0C', k); c.lineWidth = 6; c.stroke();
    path(); c.strokeStyle = gold(c, -8 + dy, 56 + dy, k); c.lineWidth = 4.4; c.stroke();
    c.save(); c.translate(-0.6, -1.4); path(); c.strokeStyle = sh('#FFF4CF', 1, 0.55 * k); c.lineWidth = 1.1; c.stroke(); c.restore();
    // the brackets up to the body
    [[-72, 31], [-14, 31], [42, 31]].forEach(([x, y]) => {
      c.beginPath(); c.moveTo(x + dx, y + dy); c.bezierCurveTo(x - 9 + dx, y + 8 + dy, x + 9 + dx, y + 12 + dy, x + 2 + dx, 52 + dy);
      c.strokeStyle = gold(c, y + dy, 52 + dy, k * 0.95); c.lineWidth = 3; c.stroke();
      c.beginPath(); c.arc(x - 3 + dx, y + 6 + dy, 2.4, 0, TAU); c.strokeStyle = gold(c, y + dy, y + 10 + dy, k); c.lineWidth = 1.3; c.stroke();
    });
  }
  function scroll(c, x, y, s, flip) {
    c.save(); c.translate(x, y); c.scale(s * (flip ? -1 : 1), s);
    c.beginPath(); c.moveTo(-14, 4); c.bezierCurveTo(-8, -6, 4, -6, 6, 0); c.bezierCurveTo(8, 6, 0, 8, -1, 3); c.bezierCurveTo(-2, 0, 2, -1, 3, 1);
    c.moveTo(-14, 4); c.bezierCurveTo(-20, 10, -30, 8, -32, 2);
    c.moveTo(-6, -3); c.quadraticCurveTo(-8, -10, -14, -11);
    c.restore();
  }
  function sack(c, q) {
    const w = Math.sin(TAU * q) * 0.8;
    // gifts peeking out
    const box = (x, y, w2, h, ang, col, rib) => {
      c.save(); c.translate(x, y); c.rotate(ang);
      const g = c.createLinearGradient(-w2 / 2, 0, w2 / 2, 0); g.addColorStop(0, sh(col, 1.12)); g.addColorStop(1, sh(col, 0.72));
      c.fillStyle = g; c.fillRect(-w2 / 2, -h / 2, w2, h);
      c.fillStyle = sh(col, 1.25); c.beginPath(); c.moveTo(-w2 / 2, -h / 2); c.lineTo(w2 / 2, -h / 2); c.lineTo(w2 / 2 + 4, -h / 2 - 3); c.lineTo(-w2 / 2 + 4, -h / 2 - 3); c.closePath(); c.fill();
      c.fillStyle = rib; c.fillRect(-1.6, -h / 2, 3.2, h); c.fillRect(-w2 / 2, -2, w2, 3.2);
      c.beginPath(); c.ellipse(-3, -h / 2 - 3, 4, 2.2, -0.5, 0, TAU); c.ellipse(3.5, -h / 2 - 3, 4, 2.2, 0.5, 0, TAU); c.fill();
      c.restore();
    };
    box(-78, -66, 18, 16, -0.25, '#C9A04E', '#8E1620');
    box(-58, -70, 16, 18, 0.12, '#9E1B24', '#E8D6AE');
    box(-44, -62, 14, 13, 0.32, '#F1EBDD', '#9E1B24');
    box(-67, -76, 12, 11, -0.08, '#1F5A3A', '#E4BE63');
    // the sack
    const g = c.createRadialGradient(-66, -52, 4, -62, -40, 38); g.addColorStop(0, '#3E7A55'); g.addColorStop(0.55, '#1F4D34'); g.addColorStop(1, '#0E2A1C');
    c.fillStyle = g; c.beginPath();
    blob(c, [[-92, -42], [-88, -58], [-74, -60 + w], [-58, -62], [-42, -56 + w], [-34, -44], [-38, -28], [-60, -22], [-84, -26]]);
    c.fill();
    c.strokeStyle = 'rgba(160,220,180,.22)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-86, -52); c.quadraticCurveTo(-72, -60, -54, -58); c.stroke();
    c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 1; [[-76, -56, -72, -34], [-60, -58, -58, -30], [-46, -52, -48, -32]].forEach(([a, b, d, e]) => { c.beginPath(); c.moveTo(a, b); c.quadraticCurveTo(a + 4, (b + e) / 2, d, e); c.stroke(); });
    // gold cord
    c.strokeStyle = gold(c, -64, -54); c.lineWidth = 2; c.beginPath(); c.moveTo(-88, -56); c.quadraticCurveTo(-66, -50, -40, -54); c.stroke();
    return [-62, -72];
  }
  // white fur trim: a soft band with a fluffy edge, shaded underneath, not a row of beads
  function furBand(c, pts, w, seed) {
    const r = seeded(seed || 5); const n = pts.length;
    const line = (ox, oy) => {
      c.beginPath();
      if (n === 1) { c.moveTo(pts[0][0] + ox, pts[0][1] + oy); c.lineTo(pts[0][0] + ox + 0.01, pts[0][1] + oy); return; }
      c.moveTo(pts[0][0] + ox, pts[0][1] + oy);
      for (let i = 1; i < n - 1; i += 1) c.quadraticCurveTo(pts[i][0] + ox, pts[i][1] + oy, (pts[i][0] + pts[i + 1][0]) / 2 + ox, (pts[i][1] + pts[i + 1][1]) / 2 + oy);
      c.lineTo(pts[n - 1][0] + ox, pts[n - 1][1] + oy);
    };
    c.lineCap = 'round'; c.lineJoin = 'round';
    line(0.5, 1); c.strokeStyle = '#9DA6B5'; c.lineWidth = w; c.stroke();
    line(0, 0); c.strokeStyle = '#E9E6E0'; c.lineWidth = w * 0.9; c.stroke();
    line(-w * 0.1, -w * 0.12); c.strokeStyle = '#FBFAF6'; c.lineWidth = w * 0.6; c.stroke();
    line(-w * 0.16, -w * 0.2); c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = w * 0.22; c.stroke();
    // the fluffy edge and a little texture
    const tot = Math.max(1, n - 1);
    for (let i = 0; i < 10 * tot + 6; i += 1) {
      const t = r() * tot; const j = Math.min(n - 1, Math.floor(t)); const a = pts[j]; const b = pts[Math.min(n - 1, j + 1)]; const f = t - j;
      const x = lerp(a[0], b[0], f); const y = lerp(a[1], b[1], f); const ang = r() * TAU; const d = w * (0.38 + r() * 0.12);
      c.fillStyle = r() < 0.5 ? '#F6F4EF' : '#DCDDE0'; c.beginPath(); c.arc(x + Math.cos(ang) * d, y + Math.sin(ang) * d, w * (0.1 + r() * 0.1), 0, TAU); c.fill();
    }
    c.strokeStyle = 'rgba(140,150,170,.35)'; c.lineWidth = 0.5;
    for (let i = 0; i < 6 * tot + 3; i += 1) {
      const t = r() * tot; const j = Math.min(n - 1, Math.floor(t)); const a = pts[j]; const b = pts[Math.min(n - 1, j + 1)]; const f = t - j;
      const x = lerp(a[0], b[0], f) + (r() - 0.5) * w * 0.6; const y = lerp(a[1], b[1], f) + (r() - 0.5) * w * 0.6;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + 1.2, y + 1); c.stroke();
    }
  }
  function santa(c, q) {
    const bob = Math.sin(TAU * q * 2) * 0.9; const pull = Math.sin(TAU * q) * 2.2;
    const wind = Math.sin(TAU * q * 3) * 0.6 + Math.sin(TAU * q * 5 + 1) * 0.35;
    const out = {};
    const SC = 1.13; const OX = 7; const OY = 3;
    c.save(); c.translate(OX, OY + bob); c.scale(SC, SC);
    // the far arm, holding the reins
    const fh = [47 + pull, -31 + pull * 0.3];
    limb(c, [[6, -45], [20, -31], fh], [12, 10.5, 9], sh(SLEIGH.red, 0.55));
    c.fillStyle = '#C9C3B8'; c.beginPath(); c.ellipse(fh[0] - 5, fh[1], 3.2, 5.6, 0.2, 0, TAU); c.fill();
    c.fillStyle = '#121010'; c.beginPath(); c.ellipse(fh[0], fh[1] + 0.5, 4.6, 4.2, 0, 0, TAU); c.fill();
    out.farHand = [fh[0] + 3, fh[1] + 1];
    // legs: red trousers, boots up on the dashboard
    limb(c, [[-2, -12], [38, -16], [56, -10]], [19, 15, 11], sh(SLEIGH.red, 0.8), sh('#E2444E', 1, 0.3));
    furBand(c, [[52.5, -16], [55.5, -4.5]], 6.4, 43);
    const bg = c.createLinearGradient(54, -18, 54, -4); bg.addColorStop(0, '#4A4642'); bg.addColorStop(0.4, '#151312'); bg.addColorStop(1, '#050404');
    c.fillStyle = bg; c.beginPath(); blob(c, [[55, -16], [63, -18], [70, -14], [70, -9], [56, -6], [53, -10]]); c.fill();
    c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(63, -15.5, 3.5, 1, -0.2, 0, TAU); c.fill();
    // the coat
    const coat = () => { c.beginPath(); blob(c, [[-25, -9], [-29, -28], [-24, -46], [-10, -55], [5, -57], [15, -50], [24, -36], [27, -20], [22, -8], [0, -3]]); };
    const cg = c.createLinearGradient(-30, -56, 24, -2);
    cg.addColorStop(0, sh(SLEIGH.red, 0.62)); cg.addColorStop(0.45, sh(SLEIGH.red, 1)); cg.addColorStop(0.75, sh('#D3242E', 1)); cg.addColorStop(1, sh(SLEIGH.red, 0.7));
    coat(); c.fillStyle = cg; c.fill();
    c.save(); coat(); c.clip();
    // velvet sheen on the belly, shadow at the back
    const vg = c.createRadialGradient(14, -30, 2, 12, -28, 18); vg.addColorStop(0, 'rgba(255,170,160,.42)'); vg.addColorStop(1, 'rgba(255,170,160,0)');
    c.fillStyle = vg; c.beginPath(); c.arc(12, -28, 18, 0, TAU); c.fill();
    c.fillStyle = 'rgba(40,0,6,.35)'; c.beginPath(); c.ellipse(-26, -28, 9, 26, 0, 0, TAU); c.fill();
    // the belt and buckle
    c.fillStyle = '#141010'; c.beginPath(); c.moveTo(-30, -26); c.quadraticCurveTo(0, -20, 30, -28); c.lineTo(30, -21); c.quadraticCurveTo(0, -13, -30, -19); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(-30, -25.5, 60, 0.8);
    c.restore();
    c.strokeStyle = gold(c, -29, -18); c.lineWidth = 2; c.strokeRect(17, -28, 7, 8);
    // white fur down the front and along the hem
    const fluff = (pts, r) => furBand(c, pts, r * 2.1, pts.length * 7 + Math.round(pts[0][0]));
    fluff([[16, -48], [20, -42], [23, -36], [25, -30], [25.5, -24], [25, -17], [23, -11]], 3.3);
    fluff([[-24, -9], [-17, -7], [-9, -5], [0, -4], [9, -4], [17, -6]], 3.4);
    // the head: rosy face, white brows and hair, the big beard blowing back
    c.save(); c.translate(3, -66);
    const hg = c.createRadialGradient(5, -1, 1, 3, 0, 13); hg.addColorStop(0, '#F7D2B6'); hg.addColorStop(1, '#D79A7A');
    c.fillStyle = hg; c.beginPath(); c.ellipse(3, 0, 11, 12, 0, 0, TAU); c.fill();
    // hair at the back
    c.fillStyle = '#ECE8E0'; c.beginPath(); blob(c, [[-10, -6], [-4, -8], [-2, 4], [-8, 10], [-14, 6]]); c.fill();
    // the beard
    const beard = (dx, dy, col) => {
      c.fillStyle = col; c.beginPath();
      blob(c, [[0 + dx, 2 + dy], [8 + dx, 5 + dy], [14 + dx, 6 + dy], [15 + dx, 14 + dy], [12 + dx, 24 + dy], [4 + dx, 32 + dy], [-6 + dx + wind, 34 + dy], [-14 + dx + wind * 1.5, 30 + dy], [-12 + dx + wind, 20 + dy], [-6 + dx, 8 + dy]]);
      c.fill();
    };
    beard(0.8, 1, '#AEB6C3'); beard(0, 0, '#F4F1EA');
    const br = seeded(9); c.strokeStyle = 'rgba(160,170,185,.55)'; c.lineWidth = 0.7; c.lineCap = 'round';
    for (let i = 0; i < 16; i += 1) { const x = lerp(-8, 12, br()); const y = lerp(8, 18, br()); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - 1, y + 7, x - 4 + wind, y + 12 + br() * 6); c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.ellipse(9, 10, 3.5, 6, -0.3, 0, TAU); c.fill();
    // cheek, nose, the smiling eye, the brow
    c.fillStyle = 'rgba(232,110,110,.45)'; c.beginPath(); c.ellipse(7, 1, 4.2, 3.2, 0, 0, TAU); c.fill();
    const nzg = c.createRadialGradient(13, -1, 0.4, 13, 0, 4); nzg.addColorStop(0, '#FFC8B0'); nzg.addColorStop(1, '#D9786A');
    c.fillStyle = nzg; c.beginPath(); c.ellipse(13.4, 0.4, 3.6, 3.1, 0, 0, TAU); c.fill();
    c.strokeStyle = '#3A2018'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(5, -3.4); c.quadraticCurveTo(7.5, -5.6, 10, -3.6); c.stroke();
    c.fillStyle = '#F7F4EE'; c.beginPath(); blob(c, [[3, -7], [8, -9.5], [12.5, -8], [9, -6], [4, -5.6]]); c.fill();
    // the moustache, curling back in the wind
    c.fillStyle = '#AEB6C3'; c.beginPath(); blob(c, [[13.5, 3.6], [9, 6.5], [2, 6.2 + wind * 0.5], [-3, 3.8 + wind], [3, 4], [9, 3]]); c.fill();
    c.fillStyle = '#FAF8F3'; c.beginPath(); blob(c, [[13, 3], [8.5, 5.6], [2, 5.2 + wind * 0.5], [-3, 2.8 + wind], [3, 3.1], [9, 2.2]]); c.fill();
    // the hat: fur band, and the long tail streaming back with its pompom
    const tip = [-26 + wind * 2.2, -20 + Math.sin(TAU * q * 2 + 0.5) * 2.4];
    const hatg = c.createLinearGradient(0, -24, 0, -6); hatg.addColorStop(0, sh(SLEIGH.red, 1.08)); hatg.addColorStop(1, sh(SLEIGH.red, 0.7));
    c.fillStyle = hatg; c.beginPath();
    c.moveTo(-9, -8); c.bezierCurveTo(-8, -20, 6, -24, 12, -12);
    c.bezierCurveTo(4, -16, -6, -18, (tip[0] - 9) / 2 + 2, (tip[1] - 14) / 2);
    c.quadraticCurveTo(tip[0] + 6, tip[1] + 1, tip[0], tip[1] + 2);
    c.quadraticCurveTo(tip[0] + 4, tip[1] + 8, -9, -8); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,180,170,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-6, -15); c.quadraticCurveTo(2, -21, 9, -14); c.stroke();
    const pg = c.createRadialGradient(tip[0] - 1.6, tip[1], 0.5, tip[0], tip[1] + 2, 6); pg.addColorStop(0, '#FFFFFF'); pg.addColorStop(0.7, '#ECEAE4'); pg.addColorStop(1, '#A9B0BC');
    c.fillStyle = pg; c.beginPath(); c.arc(tip[0], tip[1] + 2, 5.6, 0, TAU); c.fill(); furBand(c, [[tip[0] - 1, tip[1] + 2], [tip[0] + 1, tip[1] + 2.4]], 7, 47);
    fluff([[-10, -8], [-5, -10.5], [1, -11.6], [7, -11], [12, -9]], 3.4);
    c.restore();
    // the near arm, over the coat
    const nh = [44 - pull * 0.7, -27 - pull * 0.2];
    limb(c, [[0, -46], [17, -28], nh], [14, 12, 10], sh(SLEIGH.red, 0.9), sh('#F0525C', 1, 0.3));
    furBand(c, [[nh[0] - 6.5, nh[1] - 4.5], [nh[0] - 5.5, nh[1] + 4.5]], 6, 41);
    const glove = c.createRadialGradient(nh[0] - 1, nh[1] - 2, 0.5, nh[0], nh[1], 5.5); glove.addColorStop(0, '#4A4642'); glove.addColorStop(1, '#0C0A0A');
    c.fillStyle = glove; c.beginPath(); blob(c, [[nh[0] - 4, nh[1] - 3.5], [nh[0] + 2, nh[1] - 5], [nh[0] + 5.5, nh[1] - 2], [nh[0] + 5, nh[1] + 3.5], [nh[0] - 1, nh[1] + 5], [nh[0] - 5, nh[1] + 2]]); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(nh[0] - 2, nh[1] - 3.6); c.quadraticCurveTo(nh[0] + 3, nh[1] - 4, nh[0] + 4.2, nh[1] - 1); c.stroke();
    c.strokeStyle = 'rgba(0,0,0,.6)'; c.beginPath(); c.moveTo(nh[0] + 1, nh[1] - 1); c.lineTo(nh[0] + 4.5, nh[1] + 0.5); c.moveTo(nh[0] + 0.5, nh[1] + 1.6); c.lineTo(nh[0] + 4.2, nh[1] + 2.6); c.stroke();
    out.nearHand = [nh[0] + 3, nh[1] + 1];
    c.restore();
    const tf = (q) => [OX + q[0] * SC, OY + bob + q[1] * SC];
    out.nearHand = tf(out.nearHand); out.farHand = tf(out.farHand);
    return out;
  }
  function sleigh(c, q) {
    const out = {};
    // the far runner
    runner(c, 9, -6, 0.62);
    // the inside of the sleigh, behind Santa: the far wall and the tufted seat back
    c.fillStyle = '#3C0509'; c.beginPath(); topEdge(c, 0, 0); c.lineTo(-90, -54); topEdge(c, 9, -7); c.closePath(); c.fill();
    c.beginPath(); topEdge(c, 9, -7); c.strokeStyle = gold(c, -56, -10, 0.7); c.lineWidth = 2.4; c.stroke();
    const sg = c.createLinearGradient(-90, -54, -40, -10); sg.addColorStop(0, '#6E0C14'); sg.addColorStop(1, '#2A0306');
    c.fillStyle = sg; c.beginPath(); blob(c, [[-94, -50], [-80, -60], [-60, -46], [-30, -18], [-46, -12], [-80, -26]]); c.fill();
    c.fillStyle = 'rgba(255,190,190,.12)'; [[-80, -46], [-68, -38], [-56, -28]].forEach(([x, y]) => { c.beginPath(); c.arc(x, y, 2, 0, TAU); c.fill(); });
    out.sack = sack(c, q);
    Object.assign(out, santa(c, q));
    // the near side: lacquered red with a gold edge and scrolls
    const pg = c.createLinearGradient(0, -50, 0, 32);
    pg.addColorStop(0, sh('#D02A34', 1)); pg.addColorStop(0.35, SLEIGH.red); pg.addColorStop(0.8, '#7A0B12'); pg.addColorStop(1, SLEIGH.deep);
    panelPath(c); c.fillStyle = pg; c.fill();
    c.save(); panelPath(c); c.clip();
    const eg = c.createLinearGradient(-115, 0, 100, 0); eg.addColorStop(0, 'rgba(30,0,4,.5)'); eg.addColorStop(0.25, 'rgba(30,0,4,0)'); eg.addColorStop(0.8, 'rgba(30,0,4,0)'); eg.addColorStop(1, 'rgba(30,0,4,.45)');
    c.fillStyle = eg; c.fillRect(-120, -60, 230, 100);
    // the shine: a long reflection under the top edge, and a warm one from the lantern at the front
    c.save(); c.translate(0, 7); topEdge(c, 0, 0); c.strokeStyle = 'rgba(255,215,215,.22)'; c.lineWidth = 7; c.stroke(); c.strokeStyle = 'rgba(255,240,240,.4)'; c.lineWidth = 1.6; c.stroke(); c.restore();
    const lg = c.createRadialGradient(92, -18, 2, 86, -12, 46); lg.addColorStop(0, 'rgba(255,200,120,.5)'); lg.addColorStop(1, 'rgba(255,200,120,0)');
    c.fillStyle = lg; c.fillRect(30, -50, 80, 85);
    // a gold-leaf panel line and scrolls
    c.strokeStyle = gold(c, -20, 30, 0.95); c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(-92, 10); c.bezierCurveTo(-90, 24, -80, 24, -66, 24); c.lineTo(36, 24); c.bezierCurveTo(56, 24, 72, 18, 80, 4); c.stroke();
    scroll(c, -38, 10, 0.9, false); c.stroke(); scroll(c, 14, 10, 0.9, true); c.stroke(); scroll(c, -88, -14, 0.7, true); c.stroke();
    c.beginPath(); c.moveTo(-26, 12); c.quadraticCurveTo(-12, 4, 2, 12); c.stroke();
    c.restore();
    panelPath(c); c.strokeStyle = gold(c, -50, 32); c.lineWidth = 2.8; c.stroke();
    c.save(); c.translate(-0.5, -0.8); topEdge(c, 0, 0); c.strokeStyle = 'rgba(255,246,214,.7)'; c.lineWidth = 0.9; c.stroke(); c.restore();
    // the front scroll's gold knob
    const kg = c.createRadialGradient(85, -30, 0.5, 86, -29, 4); kg.addColorStop(0, '#FFF4CF'); kg.addColorStop(1, '#8A6417');
    c.fillStyle = kg; c.beginPath(); c.arc(86, -29, 3.4, 0, TAU); c.fill();
    // the near runner
    runner(c, 0, 0, 1);
    // the lantern on its iron crook
    c.strokeStyle = '#1B1512'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(92, -30); c.quadraticCurveTo(98, -44, 108, -38); c.lineTo(108, -34); c.stroke();
    const lx = 108; const ly = -26;
    c.fillStyle = '#2A2018'; c.fillRect(lx - 4.6, ly - 9, 9.2, 2.4); c.fillRect(lx - 4.6, ly + 5, 9.2, 2.4);
    const glass = c.createRadialGradient(lx, ly - 1, 0.5, lx, ly, 6); glass.addColorStop(0, '#FFFBE6'); glass.addColorStop(0.5, '#FFD27A'); glass.addColorStop(1, '#C7781E');
    c.fillStyle = glass; c.fillRect(lx - 3.8, ly - 6.6, 7.6, 11.6);
    c.strokeStyle = gold(c, ly - 9, ly + 8); c.lineWidth = 0.9; c.strokeRect(lx - 3.8, ly - 6.6, 7.6, 11.6); c.beginPath(); c.moveTo(lx, ly - 6.6); c.lineTo(lx, ly + 5); c.stroke();
    out.lantern = [lx, ly]; out.hitch = [[84, 14], [93, 8]]; out.tail = [-104, 46];
    return out;
  }

  /* ===================== baking the loops ===================== */
  // Pictures are made at k = display scale x pixel ratio. Each frame mixes three moments a hair apart, so the legs blur.
  const DEER_N = 16; const SANTA_N = 12;
  const PAIR_BOX = { x: -98, y: -132, w: 236, h: 222 };
  const SLEIGH_BOX = { x: -122, y: -112, w: 248, h: 172 };
  function baker(opt) {
    const mk = opt.mk; const k = opt.k; const blur = opt.blur !== false;
    const res = { k, deer: { box: PAIR_BOX, frames: [], pts: [] }, sleigh: { box: SLEIGH_BOX, frames: [], pts: [] }, ready: false };
    const W = (b) => Math.ceil(b.w * k); const Hh = (b) => Math.ceil(b.h * k);
    const tmp = mk(W(PAIR_BOX), Hh(PAIR_BOX)); const sub = mk(W(PAIR_BOX), Hh(PAIR_BOX));
    let i = 0;
    function frameOf(box, draw, n, idx) {
      const cv = mk(W(box), Hh(box)); const c = cv.getContext('2d');
      const shots = blur ? [0, -0.013, -0.026] : [0]; let pts = null;
      shots.forEach((d, j) => {
        let tc = c;
        if (j > 0) { const sc = sub.getContext('2d'); if (sub.width < cv.width || sub.height < cv.height) { sub.width = cv.width; sub.height = cv.height; } sc.setTransform(1, 0, 0, 1, 0, 0); sc.clearRect(0, 0, sub.width, sub.height); tc = sc; }
        tc.setTransform(k, 0, 0, k, -box.x * k, -box.y * k);
        const r = draw(tc, idx / n, d); if (j === 0) pts = r;
        if (j > 0) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = j === 1 ? 0.3 : 0.14; c.globalCompositeOperation = 'destination-over'; c.drawImage(sub, 0, 0); c.restore(); }
      });
      return [cv, pts];
    }
    res.step = () => {
      if (res.ready) return true;
      if (i < DEER_N) {
        const [cv, pts] = frameOf(PAIR_BOX, (c, p, d) => pair(c, p, { k, ox: -PAIR_BOX.x, oy: -PAIR_BOX.y, tmp, seed: 3 }, d), DEER_N, i);
        res.deer.frames.push(cv); res.deer.pts.push(pts);
      } else if (i < DEER_N + SANTA_N) {
        const j = i - DEER_N;
        const [cv, pts] = frameOf(SLEIGH_BOX, (c, q, d) => sleigh(c, q + d * 0.3), SANTA_N, j);
        res.sleigh.frames.push(cv); res.sleigh.pts.push(pts);
      }
      i += 1;
      if (i >= DEER_N + SANTA_N) { res.ready = true; tmp.width = 1; sub.width = 1; }
      return res.ready;
    };
    return res;
  }
  // a red-nosed lead reindeer, drawn live on top (only the nose), so one loop serves every pair
  root.NoelSleigh = { baker, deer, pair, sleigh, DEER_N, SANTA_N, PAIR_BOX, SLEIGH_BOX, track, FORE, HIND };
}(typeof window !== 'undefined' ? window : globalThis));
