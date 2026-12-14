/* Pick Me Cafe: the Christmas decorations (13 Dec 2026), loaded by app.js only while the Christmas look is on.
 * Layered soft snow, a pine garland with twinkling bulbs and swinging glass baubles under the top bar, the sleigh
 * crossing a moon and the elf running over a snow bank in the hero, and a small garland with a red bow for every
 * menu card (drawn once as a picture: --x-gar). Everything is pointer-events: none and never covers a button.
 * With "reduce motion" (and battery savers that ask for it) everything is drawn once and stands still.
 * Snow and twinkle stop while the page is hidden. window.PMXmas.refresh() after each render, .stop() to remove. */
(function () {
  'use strict';
  const H = document.documentElement;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const DPR = () => Math.min(2, window.devicePixelRatio || 1);
  const WARM = ['255,214,140', '255,190,110', '255,236,190'];
  const BALLS = ['#B3121C', '#D9A93E', '#1E6B43', '#B3121C', '#AEB9C8'];
  let raf = 0;
  let on = false;

  /* ---------- the pine garland, drawn needle by needle ---------- */
  function pine(x, w, h, sag, dense) {
    const pts = [];
    for (let i = 0; i <= 40; i += 1) { const t = i / 40; pts.push([t * w, h * 0.32 + Math.sin(t * Math.PI) * sag]); }
    const at = (t) => { const i = Math.min(39, Math.floor(t * 40)); const f = t * 40 - i; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]; };
    const greens = ['#0E3B22', '#13502D', '#1B6337', '#0A2E1A', '#24713F'];
    for (let k = 0; k < dense * w; k += 1) {
      const t = Math.random(); const [px, py] = at(t); const a = rnd(0, Math.PI * 2); const len = rnd(6, 15);
      x.strokeStyle = greens[k % 5]; x.lineWidth = rnd(1, 1.8); x.globalAlpha = rnd(0.7, 1);
      x.beginPath(); x.moveTo(px + rnd(-4, 4), py + rnd(-5, 5)); x.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len * 0.8); x.stroke();
    }
    x.globalAlpha = 1;
    return at;
  }
  function sizeCanvas(cv, w, h) { const d = DPR(); cv.width = Math.round(w * d); cv.height = Math.round(h * d); const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); return { x, d }; }
  function garland(cv, w, h, opt) {
    const { x, d } = sizeCanvas(cv, w, h);
    const at = pine(x, w, h, opt.sag, opt.dense);
    const bulbs = [];
    for (let i = 0; i < w / opt.gap; i += 1) { const t = (i + 0.5) / (w / opt.gap); const [bx, by] = at(t); bulbs.push([bx + rnd(-3, 3), by + rnd(-2, 4)]); }
    return { x, d, at, bulbs, w, h };
  }
  function glow(c, bx, by, r, col, a) {
    const g = c.createRadialGradient(bx, by, 0, bx, by, r * 4);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.25, `rgba(${col},${a * 0.45})`); g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g; c.beginPath(); c.arc(bx, by, r * 4, 0, 7); c.fill();
    c.fillStyle = `rgba(255,250,235,${Math.min(1, a + 0.2)})`; c.beginPath(); c.arc(bx, by, r * 0.9, 0, 7); c.fill();
  }
  function ball(c, bx, by, r, col) {
    c.strokeStyle = '#B8933F'; c.lineWidth = 1; c.beginPath(); c.moveTo(bx, by - r - 9); c.lineTo(bx, by - r); c.stroke();
    c.fillStyle = '#C9A048'; c.fillRect(bx - 3, by - r - 3, 6, 4);
    const g = c.createRadialGradient(bx - r * 0.35, by - r * 0.4, r * 0.1, bx, by, r);
    g.addColorStop(0, '#fff'); g.addColorStop(0.18, col); g.addColorStop(1, '#000');
    c.fillStyle = g; c.beginPath(); c.arc(bx, by, r, 0, 7); c.fill();
  }
  function bow(c, mx, my, s) {
    c.fillStyle = '#B3121C';
    c.beginPath(); c.ellipse(mx - 11 * s, my - 4 * s, 10 * s, 6 * s, -0.4, 0, 7); c.ellipse(mx + 11 * s, my - 4 * s, 10 * s, 6 * s, 0.4, 0, 7); c.fill();
    c.beginPath(); c.moveTo(mx - 2 * s, my); c.lineTo(mx - 9 * s, my + 14 * s); c.lineTo(mx - 3 * s, my + 12 * s); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(mx + 2 * s, my); c.lineTo(mx + 9 * s, my + 14 * s); c.lineTo(mx + 3 * s, my + 12 * s); c.closePath(); c.fill();
    c.fillStyle = '#8E0D15'; c.beginPath(); c.arc(mx, my - 3 * s, 4 * s, 0, 7); c.fill();
  }

  /* ---------- the menu cards' garland (one picture for every card) ---------- */
  function cardGarland() {
    const cv = document.createElement('canvas');
    const g = garland(cv, 600, 44, { sag: 8, dense: 6, gap: 30 });
    g.bulbs.forEach((b, i) => glow(g.x, b[0], b[1], 2.6, WARM[i % 3], 0.9));
    [[0.22, '#D9A93E'], [0.78, '#1E6B43']].forEach(([t, col]) => { const [bx, by] = g.at(t); ball(g.x, bx, by + 9, 6, col); });
    const [mx, my] = g.at(0.5); bow(g.x, mx, my, 1);
    H.style.setProperty('--x-gar', `url(${cv.toDataURL()})`);
  }

  /* ---------- the garland under the top bar, with twinkling bulbs and swinging baubles ---------- */
  let G = null; let gar = null; let gbase = null;
  function topGarland() {
    if (!G) { G = document.createElement('canvas'); G.id = 'xmas-garland'; G.setAttribute('aria-hidden', 'true'); document.body.appendChild(G); }
    const w = window.innerWidth;
    gar = garland(G, w, 70, { sag: 14, dense: 5, gap: 34 });
    gbase = gar.x.getImageData(0, 0, G.width, G.height);
    gar.balls = gar.bulbs.filter((_, i) => i % 3 === 1).map((b, i) => ({ x: b[0], y: b[1] + 14, r: rnd(6, 9), c: BALLS[i % 5], p: Math.random() * 6 }));
    // a red bow every few metres of garland
    gar.bows = gar.bulbs.filter((_, i) => i % 6 === 3).map((b) => [b[0], b[1] - 2]);
    paintGarland(0);
  }
  function paintGarland(t) {
    if (!gar) return;
    const k = gar.x;
    k.setTransform(1, 0, 0, 1, 0, 0); k.putImageData(gbase, 0, 0); k.setTransform(gar.d, 0, 0, gar.d, 0, 0);
    gar.bows.forEach(([bx, by]) => bow(k, bx, by, 0.8));
    gar.bulbs.forEach((b, i) => { const a = still() ? 0.85 : 0.45 + 0.55 * Math.abs(Math.sin(t / (600 + (i % 5) * 130) + i)); glow(k, b[0], b[1], 3, WARM[i % 3], a); });
    gar.balls.forEach((b) => { const sw = still() ? 0 : Math.sin(t / 900 + b.p) * 0.12; k.save(); k.translate(b.x, b.y - b.r - 9); k.rotate(sw); ball(k, 0, b.r + 9, b.r, b.c); k.restore(); });
  }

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
    const n = Math.min(160, Math.round((w * h) / (still() ? 9000 : 5200)));
    flakes = Array.from({ length: n }, () => { const z = Math.random(); return { x: Math.random() * w, y: Math.random() * h, z, r: 0.6 + z * z * 3.6, s: 0.3 + z * 1.3, w: Math.random() * 7 }; });
    paintSnow(0, false);
  }
  function paintSnow(t, move) {
    if (!sn) return;
    const w = window.innerWidth; const h = window.innerHeight;
    sn.clearRect(0, 0, w, h);
    for (const f of flakes) {
      if (move) {
        f.y += f.s; f.x += Math.sin(t / 1400 + f.w) * (0.2 + f.z * 0.6) + 0.15;
        if (f.y > h + 10) { f.y = -10; f.x = Math.random() * w; }
        if (f.x > w + 10) f.x = -10;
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
  function frame(t) {
    raf = 0;
    if (!on || document.hidden || still()) return;
    if (!H.classList.contains('xmas-no-snow')) paintSnow(t, true);
    if (!H.classList.contains('xmas-no-garland')) paintGarland(t);
    raf = requestAnimationFrame(frame);
  }
  function go() { if (!raf && on && !still() && !document.hidden) raf = requestAnimationFrame(frame); }
  function all() { cardGarland(); topGarland(); snowSize(); const g = document.querySelector('.xmas-ground'); if (g) ground(g); }
  let rt = 0;
  window.addEventListener('resize', () => { if (!on) return; clearTimeout(rt); rt = setTimeout(all, 200); });
  document.addEventListener('visibilitychange', go);

  window.PMXmas = {
    refresh() { if (!H.classList.contains('xmas')) return; if (!on) { on = true; all(); } dressHero(); go(); },
    stop() {
      on = false; if (raf) cancelAnimationFrame(raf); raf = 0;
      [G, C].forEach((el) => { if (el) el.remove(); }); G = null; C = null; gar = null; sn = null;
      document.querySelectorAll('.xmas-sky, .xmas-ground, .xmas-elf').forEach((el) => el.remove());
      if (window.PMNoel) window.PMNoel.stop();
    },
    // the garland under the top bar as a curve on the screen, for the robin to sit on: u (0..1) -> [x, y]
    garland() {
      if (!gar || !G || H.classList.contains('xmas-no-garland')) return null;
      const top = G.getBoundingClientRect().top; const w = gar.w;
      return (u) => { const [x, y] = gar.at(Math.max(0, Math.min(1, u))); return [x * (window.innerWidth / w), top + y]; };
    },
  };
  window.PMXmas.refresh();
}());
