/* Pick Me Cafe: customer website. Everything on the page is drawn from /api/content. */
(function () {
  'use strict';

  const PREVIEW = /[?&]preview=1/.test(location.search);
  const ADMIN = (location.hash === '#admin' || /^\/admin\/?$/.test(location.pathname)) && !PREVIEW;
  // Guests who scan the QR on their table arrive with ?table=5 and order without paying first.
  const TABLE = (() => {
    const t = (new URLSearchParams(location.search).get('table') || '').replace(/[^\w -]/g, '').slice(0, 20);
    try { if (t) sessionStorage.setItem('pm_table', t); return t || sessionStorage.getItem('pm_table') || ''; } catch (e) { return t; }
  })();
  // Version 16: a friend's share link (?ref=PMXXXXX) keeps the code for the sign-up form.
  (() => { const r = (new URLSearchParams(location.search).get('ref') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12); try { if (r) localStorage.setItem('pm_ref', JSON.stringify(r)); } catch (e) { /* private mode */ } })();
  // Which page this is: the home page, or the menu, cake or gallery page.
  const PAGE = (() => { const m = location.pathname.match(/^\/(menu|cake|gallery|school)\/?$/) || location.pathname.match(/^\/(school)\/[\w-]+\/?$/); return m ? m[1] : 'home'; })();
  // A level of the Barista School has its own page: /school/<level id>.
  const LEVEL = (location.pathname.match(/^\/school\/([\w-]+)\/?$/) || [])[1] || '';
  const PAGEABLE = { menu: '/menu', cake: '/cake', gallery: '/gallery', moments: '/gallery', school: '/school' };
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const safeUrl = (u) => (/^(https?:\/\/|\/(?!\/)|#)/i.test(u || '') ? u : '');
  const rs = (n) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN');
  const digits = (s) => String(s || '').replace(/\D/g, '');
  // A phone number as people type it (spaces, dashes, dots, brackets, Nepali digits) made plain; server.js does the same.
  const plainPhone = (s) => String(s || '').replace(/[०-९]/g, (c) => c.charCodeAt(0) - 0x966).replace(/[\s().\-\/\u2010-\u2015\u200b-\u200f\u202a-\u202e]/g, '');
  // In the admin preview, text carries its content path so it can be edited in place.
  const ed = (p) => (PREVIEW ? ` data-edit="${p}"` : '');

  const FONTS = {
    display: { Marcellus: '', 'Cormorant Garamond': ':wght@500;600', 'Playfair Display': ':wght@500;600', Cinzel: ':wght@500;600', 'DM Serif Display': '', Italiana: '', Fraunces: ':wght@400;500' },
    script: { Allura: '', 'Great Vibes': '', 'Pinyon Script': '', Parisienne: '', Sacramento: '', 'Dancing Script': '' },
    body: { Jost: ':wght@300;400;500;600', Lora: ':wght@400;500;600', Mulish: ':wght@400;500;600', 'DM Sans': ':wght@400;500;600', 'Nunito Sans': ':wght@400;500;600', Karla: ':wght@400;500;600', 'Plus Jakarta Sans': ':wght@400;500;600' },
  };

  const svg = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
    clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    pin: svg('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
    phone: svg('<path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>'),
    bag: svg('<path d="M6 8h12l1 12H5L6 8z"/><path d="M9 8V7a3 3 0 0 1 6 0v1"/>'),
    arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
    left: svg('<path d="M15 6l-6 6 6 6"/>'),
    right: svg('<path d="M9 6l6 6-6 6"/>'),
    pause: svg('<path d="M9 6v12M15 6v12"/>'),
    play: svg('<path d="M8 6l10 6-10 6z"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    heart: svg('<path d="M12 20s-7-4.400-7-9.500A4 4 0 0 1 12 8a4 4 0 0 1 7 2.500c0 5.100-7 9.500-7 9.500z"/>'),
    star: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 3l2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8z"/></svg>',
    instagram: svg('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r=".7" fill="currentColor"/>'),
    facebook: svg('<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>'),
    tiktok: svg('<path d="M14 3v11.500a3.500 3.500 0 1 1-3.500-3.500"/><path d="M14 3c.3 2.600 2 4.400 4.500 4.600"/>'),
    youtube: svg('<rect x="2" y="5" width="20" height="14" rx="4"/><path d="M10 9l5 3-5 3z"/>'),
    whatsapp: svg('<path d="M3.500 20.500l1.200-4.300A8.500 8.500 0 1 1 8 19.400z"/><path d="M9 8.500c-.3 1 .5 2.900 2 4.400s3.400 2.300 4.400 2l.9-1.200-2-1.200-.8.700c-.8-.3-2-1.500-2.300-2.300l.700-.8-1.200-2z"/>'),
    link: svg('<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>'),
    book: svg('<path d="M4 5.500A1.500 1.500 0 0 1 5.500 4H11v16H5.500A1.500 1.500 0 0 1 4 18.500z"/><path d="M20 5.500A1.500 1.500 0 0 0 18.500 4H13v16h5.500a1.500 1.500 0 0 0 1.500-1.500z"/>'),
    cake: svg('<path d="M4 20h16v-7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2z"/><path d="M4 15c2 1.500 4 1.500 5.300 0 1.300 1.500 4.100 1.500 5.400 0 1.300 1.500 3.300 1.500 5.300 0"/><path d="M12 11V7.500"/><path d="M12 3.500c.8.8 1 1.800 0 2.500-1-.7-.8-1.700 0-2.500z"/>'),
    calendar: svg('<rect x="3.500" y="5" width="17" height="15" rx="2.500"/><path d="M3.500 10h17M8 3v4M16 3v4"/>'),
    chat: svg('<path d="M4 18.500V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H8z"/><path d="M8.500 9.500h7M8.500 12.500h4"/>'),
    search: svg('<circle cx="11" cy="11" r="6.500"/><path d="M20 20l-4.200-4.200"/>'),
    cartSmall: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h2.200l2.300 11h10.300l2-8H6.400"/><circle cx="9.500" cy="19" r="1.400"/><circle cx="16.500" cy="19" r="1.400"/></svg>',
    download: svg('<path d="M12 4v11M7.500 10.500L12 15l4.500-4.500"/><path d="M5 19h14"/>'),
    share: svg('<circle cx="18" cy="5.500" r="2.500"/><circle cx="6" cy="12" r="2.500"/><circle cx="18" cy="18.500" r="2.500"/><path d="M8.200 10.800l7.600-4.100M8.200 13.200l7.600 4.100"/>'),
    google: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M21.600 12.200c0-.7-.1-1.300-.2-2H12v3.800h5.400a4.600 4.600 0 0 1-2 3v2.500h3.200c1.900-1.700 3-4.300 3-7.300z"/><path fill="#34A853" d="M12 22c2.700 0 5-.9 6.600-2.400l-3.200-2.500c-.9.600-2 1-3.400 1-2.600 0-4.800-1.800-5.600-4.100H3.100v2.600A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.400 14c-.2-.6-.3-1.300-.3-2s.1-1.400.3-2V7.400H3.100a10 10 0 0 0 0 9.200z"/><path fill="#EA4335" d="M12 6c1.500 0 2.800.5 3.800 1.500l2.900-2.900A10 10 0 0 0 3.100 7.400L6.400 10C7.200 7.700 9.400 6 12 6z"/></svg>',
  };
  ICON.maps = ICON.pin;

  const S = { c: null, reviews: [], tab: null, cart: [], slide: 0, preset: null, inline: false, layout: false, q: '', filter: '', groups: {}, album: 0, lb: null };
  const WIDE = () => matchMedia('(min-width: 821px)').matches;
  // Small marks on menu items. Veg and non-veg use the usual green and brown squares.
  const MARKS = {
    veg: { label: 'Veg', icon: '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="2" fill="none" stroke="#2E7D4F" stroke-width="1.6"/><circle cx="8" cy="8" r="3.600" fill="#2E7D4F"/></svg>' },
    nonveg: { label: 'Non-veg', icon: '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="2" fill="none" stroke="#8E2A1E" stroke-width="1.600"/><path d="M8 4.200l3.900 7H4.100z" fill="#8E2A1E"/></svg>' },
    eggless: { label: 'Eggless' },
    sugarfree: { label: 'Sugar-free' },
    nuts: { label: 'Contains nuts' },
    spicy: { label: 'Spicy' },
  };

  // Parts of the page whose size can be changed by dragging their edge in admin ("Edit layout").
  const SIZES = {
    logo: { sel: '.nav .logo-img', axes: 'x', label: 'Logo' },
    heroPhoto: { sel: '.hero-media', axes: 'xy', label: 'Top photo' },
    heroCard: { sel: '.hero-card', axes: 'x', label: 'Floating card' },
    arch: { sel: '.arch-pic', axes: 'xy', label: 'Speciality photos' },
    slides: { sel: '#events .slide', axes: 'y', label: 'Event slideshow' },
    menuPhoto: { sel: '.mi-ring', axes: 'x', label: 'Menu photos (round)' },
    menuCard: { sel: '.mc', axes: 'x', label: 'Menu cards' },
    menuCardPhoto: { sel: '.mc-pic', axes: 'y', label: 'Menu card photos' },
    cakePhoto: { sel: '#cake .fade-pic', axes: 'xy', label: 'Cake section photo' },
    bookingPhoto: { sel: '#booking .fade-pic', axes: 'xy', label: 'Booking section photo' },
    storyPhoto: { sel: '.story-pic', axes: 'xy', label: 'Our story photo' },
    gallery: { sel: '#gallery .sl-item', axes: 'xy', label: 'Gallery photos' },
    reviewCard: { sel: '.rev', axes: 'x', label: 'Review cards' },
    map: { sel: '.map', axes: 'xy', label: 'Map' },
  };

  /* Make big phone photos small before upload: no wider than `max`, and re-saved when the file is heavy.
     WebP is used when the browser can make it (about a third smaller than JPG). PNGs are kept as they are when keepPng is set (logos, QR codes). */
  // A photo: big, no see-through parts, many colours. Logos, QR codes and drawings are not.
  function isPhoto(im) {
    if (Math.min(im.width, im.height) < 500) return false;
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
    const x = cv.getContext('2d'); x.drawImage(im, 0, 0, 64, 64);
    const d = x.getImageData(0, 0, 64, 64).data; const seen = new Set();
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 250) return false; seen.add(`${d[i] >> 3},${d[i + 1] >> 3},${d[i + 2] >> 3}`); }
    return seen.size > 250;
  }
  function shrink(file, max, keepPng) {
    return new Promise((resolve) => {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return resolve(file);
      const small = keepPng && file.type === 'image/png' && file.size < 1.5e6;
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => {
        URL.revokeObjectURL(url);
        const scale = Math.min(1, max / Math.max(im.width, im.height));
        // Version 25: a PNG that is really a photo is made smaller too (five event pictures were 1.3 MB each).
        if (small && !isPhoto(im)) return resolve(file);
        if (scale === 1 && file.size < 350e3) return resolve(file);
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(im.width * scale));
        cv.height = Math.max(1, Math.round(im.height * scale));
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.drawImage(im, 0, 0, cv.width, cv.height);
        const done = (b) => resolve(b && b.size < file.size ? b : file);
        cv.toBlob((b) => {
          if (b && b.type === 'image/webp') return done(b);
          cv.toBlob(done, 'image/jpeg', 0.82);
        }, 'image/webp', 0.8);
      };
      im.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
      im.src = url;
    });
  }
  window.PM = { FONTS, ICON, esc, rs, shrink, SIZES };

  /* ---------- theme ---------- */
  function fontLink(id, name, spec) {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('link');
      el.id = id;
      el.rel = 'stylesheet';
      document.head.appendChild(el);
    }
    const href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replace(/%20/g, '+')}${spec || ''}&display=swap`;
    if (el.getAttribute('href') !== href) el.setAttribute('href', href);
  }
  /* ---------- 13 Dec 2026: the Christmas look (Admin > Christmas look) ----------
   * Between content.christmas.from and .to (Nepal days) the colours follow the chosen look and /js/xmas.js adds the
   * snow, the garland under the top bar, the sleigh, the elf and the menu-card garlands. ?xmas=<look> shows a look
   * at any time (for the owner to try one); ?xmas=off hides it. */
  const XMAS_LOOKS = {
    velvetroyal: { bg: '#FBF3E6', surface: '#FFFCF6', ink: '#2E2118', muted: '#6B5A48', accent: '#9E1B22', gold: '#C9A04E', button: '#9E1B22' },
    velvet: { bg: '#F8F3E8', surface: '#FFFCF6', ink: '#1F2A22', muted: '#5D6658', accent: '#1E5C3F', gold: '#C9A04E', button: '#1E5C3F' },
    royal: { bg: '#FBF1EA', surface: '#FFFBF6', ink: '#3A1A14', muted: '#6E5048', accent: '#8E1620', gold: '#C9A04E', button: '#8E1620' },
    frost: { bg: '#FAF8F4', surface: '#FFFFFF', ink: '#24324A', muted: '#5E6878', accent: '#A3121B', gold: '#B89A5A', button: '#A3121B' },
    // 14 Dec 2026: Christmas Eve at night: the big photo after dark with string lights, Santa's sleigh dropping gifts,
    // snowmen and reindeer moving on the snow (/js/xmas-noel.js). It keeps the cafe's own colours (Admin > Colours):
    // the bands, frames and festive touches in xmas.css are made from them, so nothing looks pasted on.
    noel: {},
  };
  function xmasLook(c) {
    const q = (new URLSearchParams(location.search).get('xmas') || '').toLowerCase();
    if (q === 'off') return '';
    if (XMAS_LOOKS[q]) return q;
    const x = (c && c.christmas) || {};
    if (!x.on) return '';
    const today = new Date(Date.now() + 345 * 60e3).toISOString().slice(0, 10);
    if ((x.from && today < x.from) || (x.to && today > x.to)) return '';
    return XMAS_LOOKS[x.look] ? x.look : 'velvetroyal';
  }
  function applyXmas(c) {
    const look = xmasLook(c);
    const h = document.documentElement;
    Object.keys(XMAS_LOOKS).forEach((k) => h.classList.toggle(`xmas-${k}`, look === k));
    h.classList.toggle('xmas', Boolean(look));
    if (!look) { if (window.PMXmas) window.PMXmas.stop(); return; }
    const x = c.christmas || {};
    ['snow', 'garland', 'sleigh', 'elf', 'frames'].forEach((k) => h.classList.toggle(`xmas-no-${k}`, x[k] === false));
    if (!document.getElementById('xmas-css')) {
      const l = document.createElement('link'); l.id = 'xmas-css'; l.rel = 'stylesheet'; l.href = `/css/xmas.css?v=${window.PM_V || ''}`; document.head.appendChild(l);
      const sc = document.createElement('script'); sc.id = 'xmas-js'; sc.src = `/js/xmas.js?v=${window.PM_V || ''}`; sc.defer = true; document.head.appendChild(sc);
    } else if (window.PMXmas) window.PMXmas.refresh();
  }
  function applyTheme(t) {
    const look = xmasLook(S.c);
    if (look) t = Object.assign({}, t, XMAS_LOOKS[look]);
    const st = document.documentElement.style;
    const set = (k, v) => st.setProperty(k, v);
    const color = (v, d) => (/^#[0-9a-f]{3,8}$/i.test(v || '') ? v : d);
    const font = (v, d) => String(v || d).replace(/[^\w\s-]/g, '');
    const within = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : d; };
    set('--bg', color(t.bg, '#FBF6EE'));
    set('--surface', color(t.surface, '#FFFDF9'));
    set('--ink', color(t.ink, '#3B2A1A'));
    set('--muted', color(t.muted, '#6F5B48'));
    set('--accent', color(t.accent, '#8C6A2E'));
    set('--gold', color(t.gold, '#C4A265'));
    set('--btn', color(t.button, color(t.accent, '#8C6A2E')));
    set('--radius', within(t.radius, 0, 40, 18) + 'px');
    set('--h-scale', within(t.headingScale, 0.7, 1.5, 1));
    set('--body', within(t.bodySize, 13, 22, 16) + 'px');
    set('--wrap', within(t.width, 900, 1600, 1180) + 'px');
    set('--hero-h', within(t.heroHeight, 420, 1100, 760) + 'px');
    set('--sec-gap', within(t.sectionGap, 0, 200, 56) + 'px');
    const fd = font(t.fontDisplay, 'Marcellus');
    const fs = font(t.fontScript, 'Allura');
    const fb = font(t.fontBody, 'Jost');
    set('--f-display', `"${fd}", "Cormorant Garamond", Georgia, serif`);
    set('--f-script', `"${fs}", "Brush Script MT", cursive`);
    set('--f-body', `"${fb}", "Helvetica Neue", Arial, sans-serif`);
    fontLink('font-display', fd, FONTS.display[fd]);
    fontLink('font-script', fs, FONTS.script[fs]);
    fontLink('font-body', fb, FONTS.body[fb]);
    fontLink('font-ital', 'Cormorant Garamond', ':ital,wght@1,500');
    const calm = PREVIEW || t.animations === false || matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.documentElement.classList.toggle('anim', !calm);
    document.documentElement.classList.toggle('no-blend', t.blend === false);
  }
  function applySizes(sizes) {
    const st = document.documentElement.style;
    for (const key of Object.keys(SIZES)) {
      const v = (sizes || {})[key] || {};
      for (const ax of ['w', 'h']) {
        const n = Number(v[ax]);
        if (n >= 16 && n <= 3000) st.setProperty(`--sz-${key}-${ax}`, Math.round(n) + 'px');
        else st.removeProperty(`--sz-${key}-${ax}`);
      }
    }
  }

  /* ---------- small builders ---------- */
  const clampN = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  // Photo position and zoom set in admin. Kept per photo address.
  // Zoom can go below 100%; then (and for "show the whole photo") the empty part of the frame
  // is filled with a soft, blurred copy of the same photo, so it blends in.
  const ZMIN = 0.3;
  const needsFill = (k) => Boolean(k && (k.fit === 'contain' || clampN(k.z, ZMIN, 4, 1) < 1));
  const fillUrl = (u) => `url('${String(u).replace(/['\\()\s]/g, (ch) => '%' + ch.charCodeAt(0).toString(16).padStart(2, '0'))}')`;
  function cropAttrs(url) {
    const k = S.c && S.c.crops && S.c.crops[url];
    if (!k) return '';
    return ` style="--ox:${clampN(k.x, 0, 100, 50)}%;--oy:${clampN(k.y, 0, 100, 50)}%;--z:${clampN(k.z, ZMIN, 4, 1)}"${k.fit === 'contain' ? ' data-fit="contain"' : ''}`;
  }
  function fillAttrs(url) {
    const k = S.c && S.c.crops && S.c.crops[url];
    return needsFill(k) ? ` data-fill style="--fill:${esc(fillUrl(smallPic(url, 160)))}"` : '';
  }
  function setFill(box, url, k) {
    if (!box) return;
    if (needsFill(k)) { box.setAttribute('data-fill', ''); box.style.setProperty('--fill', fillUrl(smallPic(url, 160))); } else { box.removeAttribute('data-fill'); box.style.removeProperty('--fill'); }
  }
  /* Version 25 (23 Dec 2026): lighter photos. The page asks for each photo in the width it shows it: the cafe's own
   * uploads come from the server as small WebP copies (server/photos.js), stock photos from Unsplash in that width.
   * data-src keeps the photo's own address (the photo tools in admin and the saved crops go by it). */
  const PIC_W = [160, 320, 480, 640, 960, 1280, 1600];
  function smallPic(url, w) {
    const u = String(url || '');
    if (/^\/uploads\/[a-f0-9]+\.(png|jpe?g|webp)$/.test(u)) return `${u}?w=${w}`;
    if (/^https:\/\/images\.unsplash\.com\/[^?]+\?/.test(u) && /[?&]w=\d+/.test(u)) return u.replace(/([?&]w=)\d+/, `$1${w}`);
    return u;
  }
  // How wide each kind of photo is shown: [phone, computer].
  const PIC_SIZE = { 'hero-media': ['130vw', '70vw'], 'mi-pic': ['130px', '170px'], 'mc-pic': ['60vw', '340px'], 'arch-pic': ['80vw', '420px'], 'hero-card-pic': ['110px', '110px'], 'album-pic': ['120px', '140px'], 'up-pic': ['180px', '180px'], 'story-pic': ['120vw', '100vw'] };
  function picSrc(url) {
    if (smallPic(url, 480) === url) return `src="${esc(url)}"`;
    return `src="${esc(smallPic(url, 640))}" srcset="${esc(PIC_W.map((w) => `${smallPic(url, w)} ${w}w`).join(', '))}"`;
  }
  function picSizes(cls, url) {
    const kind = String(cls || '').split(' ').find((x) => PIC_SIZE[x]);
    const [m, d] = PIC_SIZE[kind] || ['100vw', '50vw'];
    const z = Math.max(1, clampN(((S.c.crops || {})[url] || {}).z, ZMIN, 4, 1)); // a zoomed-in photo needs more of it
    const at = (v) => (z > 1 ? `calc(${v} * ${z})` : v);
    return ` sizes="(min-width: 821px) ${at(d)}, ${at(m)}"`;
  }
  const srcOf = (im) => im.dataset.src || im.getAttribute('src');
  const pic = (url, alt, cls, eager) => {
    const u = safeUrl(url);
    return `<div class="pic ${cls || ''}" data-alt="${esc(alt)}"${u ? fillAttrs(u) : ''}>${u ? `<img ${picSrc(u)}${picSizes(cls, u)} data-src="${esc(u)}" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"${cropAttrs(u)}>` : ''}</div>`;
  };
  const head = (o, path, extra) => `<header class="head rv">${o.script || (PREVIEW && o.script !== null) ? `<p class="script"${ed(path + '.script')}>${esc(o.script)}</p>` : ''}${o.title || PREVIEW ? `<h2${ed(path + '.title')}>${esc(o.title)}</h2>` : ''}${extra || ''}</header>`;
  // Events and Menu: the handwritten line is for the phone app only; the website shows just the title (27 Dec 2026).
  const onlyTitle = (o) => Object.assign({}, o, { script: null });
  const btn = (label, href, cls, path) => `<a class="btn ${cls || ''}" href="${esc(safeUrl(href) || '#')}"><span${path ? ed(path) : ''}>${esc(label)}</span>${ICON.arrow}</a>`;
  const logo = (c) => (safeUrl(c.brand.logo) ? `<img class="logo-img" src="${esc(safeUrl(c.brand.logo))}" alt="">` : `<span class="logo-mono" aria-hidden="true">${esc((c.brand.shortName || c.brand.name || 'P').slice(0, 1))}</span>`);
  const nepalTime = () => new Date(Date.now() + 345 * 60e3).toISOString().slice(11, 16);
  // The "closed today" notice from admin, while it applies.
  function closure(c) {
    const k = c.closure || {};
    if (!k.on) return null;
    if (k.until && /^\d{4}-\d{2}-\d{2}$/.test(k.until) && BS.todayAD() > k.until) return null;
    return k;
  }
  const isOpen = (c) => { const t = nepalTime(); return !closure(c) && t >= c.brand.open && t <= c.brand.close; };
  // Photo border theme, chosen under Colours, fonts and sizes.
  const siteBorder = (c) => c.theme.border || 'none';
  const deco = (html, border, cls) => (border && border !== 'none' ? `<div class="deco deco--${esc(border)} ${cls || ''}">${html}</div>` : html);
  const t12 = (t) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${m < 10 ? '0' : ''}${m} ${h < 12 ? 'AM' : 'PM'}`; };
  // Round 2 (8 Dec 2026): a time list never offers a time before `min` ({ date, time }, the earliest slot: now + the
  // notice for a whole cake, half an hour for an order, an hour for a booking) on the date shown (`date`). The select
  // carries data-min (minAttr) so a later date change (bs-change) shows or hides the early times again (limitTimes).
  const tooEarly = (v, date, min) => Boolean(min && date && (date < min.date || (date === min.date && v < min.time)));
  const minAttr = (min) => (min ? ` data-min="${esc(min.date)}T${esc(min.time)}"` : '');
  function timeOptions(c, chosen, min, date) {
    const [oh, om] = c.brand.open.split(':').map(Number);
    const [ch, cm] = c.brand.close.split(':').map(Number);
    const day = date || (min && min.date);
    let out = '<option value="">Choose a time</option>';
    for (let m = oh * 60 + om; m <= ch * 60 + cm; m += 30) {
      const v = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      // Build of 9 Dec 2026: times before the earliest slot are left out (iPhone Safari shows hidden options greyed).
      if (tooEarly(v, day, min)) continue;
      out += `<option value="${v}"${v === chosen ? ' selected' : ''}>${t12(v)}</option>`;
    }
    return out;
  }
  function limitTimes(sel, date) {
    if (!sel || !sel.dataset.min) return;
    const [d, t] = sel.dataset.min.split('T');
    const min = { date: d, time: t };
    // Build of 9 Dec 2026: the list is made again without the too-early times (iPhone Safari greys out hidden options
    // instead of hiding them). The choice is kept when it is still allowed, else the first allowed time.
    const was = sel.value;
    const all = [];
    if (S.c && S.c.brand && S.c.brand.open) {
      const [oh, om] = S.c.brand.open.split(':').map(Number);
      const [ch, cm] = S.c.brand.close.split(':').map(Number);
      for (let m = oh * 60 + om; m <= ch * 60 + cm; m += 30) { const v = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; all.push([v, t12(v)]); }
    } else Array.from(sel.options).filter((o) => o.value).forEach((o) => all.push([o.value, o.textContent]));
    const ok = all.filter(([v]) => !tooEarly(v, date, min));
    sel.innerHTML = `<option value="">${sel.options[0] && !sel.options[0].value ? sel.options[0].textContent : 'Choose a time'}</option>${ok.map(([v, txt]) => `<option value="${v}">${txt}</option>`).join('')}`;
    sel.value = ok.some(([v]) => v === was) ? was : (ok[0] ? ok[0][0] : '');
  }
  document.addEventListener('bs-change', (e) => {
    const form = e.target.closest && e.target.closest('form');
    if (form) $$('select[data-min]', form).forEach((sel) => limitTimes(sel, e.detail));
  });
  // The earliest time we can take something, at least `leadHours` from now and inside opening hours.
  const t12s = (t) => t12(t).replace(':00', '');
  // "Wed 23 Dec, 7:00 AM"
  const slotText = (date, time) => (date && time ? `${new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '')}, ${t12(time)}` : '');
  // Version 25: said on the menu before anything is chosen, while the cafe is closed for the night.
  function closedLine(c) {
    if (closure(c) || isOpen(c)) return '';
    return `<p class="closed-line" role="note">${ICON.clock}<span>Closed now. Order for ${nepalTime() < c.brand.open ? 'today' : 'tomorrow'} from ${t12s(c.brand.open)}.</span></p>`;
  }
  function nextSlot(c, leadHours) {
    const [oh, om] = c.brand.open.split(':').map(Number);
    const [ch, cm] = c.brand.close.split(':').map(Number);
    let t = new Date(Date.now() + 345 * 60e3 + (Number(leadHours) || 0) * 3600e3);
    t = new Date(Math.ceil(t.getTime() / 18e5) * 18e5);
    const mins = t.getUTCHours() * 60 + t.getUTCMinutes();
    if (mins < oh * 60 + om) t.setUTCHours(oh, om, 0, 0);
    else if (mins > ch * 60 + cm) { t.setUTCDate(t.getUTCDate() + 1); t.setUTCHours(oh, om, 0, 0); }
    // A day the owner has marked as closed is not offered: the first day after it is.
    const shut = closure(c);
    const last = shut ? shut.until || BS.todayAD() : '';
    if (last && t.toISOString().slice(0, 10) <= last) { t.setTime(Date.parse(`${last}T00:00:00Z`) + 864e5); t.setUTCHours(oh, om, 0, 0); }
    const iso = t.toISOString();
    return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
  }
  const waNumber = (c) => digits(c.brand.whatsapp).replace(/^(?=9\d{9}$)/, '977');
  const waLink = (c, text) => `https://wa.me/${waNumber(c)}?text=${encodeURIComponent(text)}`;
  const visible = (c, id) => c.sections.some((s) => s.id === id && s.show !== false);
  const placeOf = (c, id) => { const s = c.sections.find((x) => x.id === id); return (s && s.place) || 'page'; };
  // Where a link to a section goes: its own page, or the section on the home page.
  function hrefFor(c, id) {
    if (id in PAGEABLE && placeOf(c, id) !== 'home') {
      const path = PAGEABLE[id];
      return `/${PAGE}` === path ? `#${id}` : path;
    }
    return PAGE === 'home' ? `#${id}` : `/#${id}`;
  }
  // Button links typed in admin, like #menu or #cake, follow the section to its page.
  const linkFor = (c, link) => { const m = /^#([\w-]+)$/.exec(link || ''); return m && c.sections.some((x) => x.id === m[1]) ? hrefFor(c, m[1]) : link; };
  // The sections drawn on this page.
  function pageSections(c) {
    const on = (s) => s.show !== false && R[s.id];
    if (PAGE === 'home') return c.sections.filter((s) => on(s) && !(s.id in PAGEABLE && placeOf(c, s.id) === 'page'));
    const want = PAGE === 'menu' ? ['menu'] : PAGE === 'cake' ? ['cake'] : PAGE === 'school' ? ['school'] : ['gallery', 'moments'];
    const list = c.sections.filter((s) => on(s) && want.includes(s.id));
    if (PAGE === 'menu' && c.menu.showEvents !== false && visible(c, 'events')) list.push({ id: 'events' });
    return list;
  }

  /* ---------- menu lookups and cart ---------- */
  function findPrice(itemId, label) {
    const groups = (S.c.menu.categories || []).map((g) => ({ id: g.id, items: g.items, hidden: g.hidden, timeFrom: g.timeFrom, timeTo: g.timeTo }))
      .concat((S.c.events.items || []).filter((e) => e.enabled !== false).map((e) => ({ id: 'event-' + e.id, items: e.menu })));
    for (const g of groups) {
      for (const it of g.items || []) {
        if (it.id !== itemId) continue;
        const p = (it.prices || []).find((x) => (x.label || '') === (label || ''));
        if (!p) return null;
        const off = g.hidden || it.hidden || it.available === false;
        return { item: Object.assign({}, it, { available: off ? false : it.available }), price: p, group: g.id, hours: hoursOf(it, g) };
      }
    }
    return null;
  }
  // Items (or whole groups) served only between two times, like a morning combo.
  function hoursOf(it, g) {
    if (it.timeFrom || it.timeTo) return { from: it.timeFrom || '', to: it.timeTo || '' };
    if (g && (g.timeFrom || g.timeTo)) return { from: g.timeFrom || '', to: g.timeTo || '' };
    return null;
  }
  const servedNow = (hrs) => { if (!hrs) return true; const t = nepalTime(); return !((hrs.from && t < hrs.from) || (hrs.to && t > hrs.to)); };
  const hoursText = (hrs) => (hrs.from && hrs.to ? `${t12(hrs.from)} to ${t12(hrs.to)}` : hrs.from ? `after ${t12(hrs.from)}` : `until ${t12(hrs.to)}`);
  // Choices a customer can add (less sugar, extra shot), from the extras sets that cover the item's menu group.
  function ruleHit(list, name, label) {
    const low = (x) => String(x || '').trim().toLowerCase();
    return String(list || '').split(',').some((e) => { const [n, z] = e.split('|'); return low(n) && low(n) === low(name) && (z === undefined || !low(z) || low(z) === low(label)); });
  }
  function extrasOf(groupId, itemName, label) {
    const x = S.c.extras || {};
    if (x.show === false) return [];
    const out = [];
    for (const g of x.groups || []) {
      if (g.show === false || !(g.categories || []).includes(groupId)) continue;
      for (const o of g.options || []) {
        if (o.show === false || !o.id || !o.name || out.some((y) => y.id === o.id)) continue;
        if (o.only && String(o.only).trim() && !ruleHit(o.only, itemName, label)) continue;
        if (o.skip && ruleHit(o.skip, itemName, label)) continue;
        out.push(o);
      }
    }
    return out;
  }
  const cakeOpts = () => ((S.c.cake || {}).options || []).filter((o) => o.show !== false && o.id && o.name);
  // Add-ons with a whole cake, chosen by number (shown once the owner gives them a price).
  const cakeAddons = () => ((S.c.cake || {}).addons || []).filter((o) => o.show !== false && o.id && o.name && Number(o.price) > 0);
  const addonKey = (a) => Object.keys(a || {}).sort().map((k) => `${k}*${a[k]}`).join(',');
  function pounds(label) {
    const t = String(label || '').toLowerCase().replace(/(\d)\s*(?:½|1\/2|and a half|and half|& half)/, '$1.5').replace(/½/, '0.5').replace(/(^|\D)1\/2/, (m, a) => `${a}0.5`);
    if (/half/.test(t)) return 0.5;
    const m = t.match(/(\d+(?:\.\d+)?)\s*(pound|lb|kg)/);
    if (!m) return 1;
    return m[2] === 'kg' ? Number(m[1]) * 2.2 : Number(m[1]);
  }
  const optCost = (o, label) => Math.round(Math.max(0, Number(o.price) || 0) * (o.perPound ? pounds(label) : 1));
  const lineKey = (l) => `${l.itemId}|${l.label}|${(l.extras || []).slice().sort().join(',')}|${addonKey(l.addons)}`;
  function cartLines() {
    return S.cart.map((l) => {
      const f = findPrice(l.itemId, l.label);
      if (!f || f.item.available === false || !(Number(f.price.price) > 0)) return null;
      const whole = Boolean(f.price.whole);
      const allowed = whole ? cakeOpts() : extrasOf(f.group, f.item.name, f.price.label || '');
      const picked = (l.extras || []).map((id) => allowed.find((o) => o.id === id)).filter(Boolean);
      if (picked.length !== (l.extras || []).length) return null;
      const ads = whole ? Object.entries(l.addons || {}).map(([id, n]) => ({ o: cakeAddons().find((x) => x.id === id), n: Math.round(Number(n)) })).filter((x) => x.n >= 1) : [];
      if (ads.some((x) => !x.o)) return null;
      const add = picked.reduce((sum, o) => sum + optCost(o, f.price.label), 0) + ads.reduce((sum, x) => sum + Number(x.o.price) * x.n, 0);
      return {
        key: lineKey(l), itemId: l.itemId, label: l.label, qty: l.qty, extras: picked.map((o) => o.id), addons: ads.length ? Object.fromEntries(ads.map((x) => [x.o.id, x.n])) : undefined,
        extraNames: [...picked.map((o) => o.name), ...ads.map((x) => (x.n > 1 ? `${x.o.name} × ${x.n}` : x.o.name))],
        notice: whole ? Math.max(0, ...picked.map((o) => Number(o.notice) || 0)) : 0, photo: picked.some((o) => o.id === 'photo'),
        name: f.item.name, group: f.group, price: Number(f.price.price) + add, whole,
      };
    }).filter(Boolean);
  }
  function saveCart() {
    try { localStorage.setItem('pm_cart', JSON.stringify(S.cart)); } catch (e) { /* storage not available */ }
    const lines = cartLines();
    const n = lines.reduce((s, l) => s + l.qty, 0);
    const total = lines.reduce((s, l) => s + l.qty * l.price, 0);
    $$('.cart-count').forEach((el) => { el.textContent = n; el.hidden = !n; });
    $$('.dk-total').forEach((el) => { el.textContent = n ? rs(total) : ''; });
    $$('.dk-label').forEach((el) => { el.textContent = n ? 'Your order' : 'Order'; });
    $$('.dk--order').forEach((el) => { el.classList.toggle('is-full', Boolean(n)); el.setAttribute('aria-label', n ? 'Your order' : 'Order: opens the menu'); });
    $$('.cart-sum').forEach((el) => { el.textContent = n ? `Your order · ${rs(total)}` : ''; el.parentNode.classList.toggle('has-sum', Boolean(n)); });
  }
  function addToCart(itemId, label, qty, replace, extras, addons) {
    const want = { itemId, label, extras: (extras || []).slice(), ...(addons && Object.keys(addons).length ? { addons } : {}) };
    const line = S.cart.find((l) => lineKey(l) === lineKey(want));
    if (line) line.qty = replace ? qty : Math.min(50, line.qty + qty);
    else S.cart.push(Object.assign(want, { qty }));
    S.cart = S.cart.filter((l) => l.qty > 0);
    saveCart();
  }
  function bump() { $$('.cart-btn, .dk--order').forEach((b) => { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }); }
  function toast(msg) {
    let el = $('#toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.remove('is-on'), 2600);
  }

  /* ---------- sections ---------- */
  const R = {};

  // Version 25: what most visitors come for is on the first phone screen: order a cake (with its lowest price) and the menu.
  const cakeFrom = (c) => { const all = wholeCakes(c).flatMap((w) => w.sizes.map((z) => z.price)); return all.length ? Math.min(...all) : 0; };
  function readyLine(c) {
    const h = Number((c.cake || {}).noticeHours) || 0;
    const deliver = (c.ordering || {}).delivery !== false && !c.deliveryOff;
    return `${h ? `Ready in ${h} hours. ` : ''}Pick up free${deliver ? `, or delivered in Hetauda from ${rs(Number((c.payment || {}).deliveryFee) || 0)}` : ''}.`;
  }
  R.hero = (c) => {
    const h = c.hero;
    const open = isOpen(c);
    const words = String(h.marquee || '').split('•').map((w) => w.trim()).filter(Boolean);
    const strip = words.map((w) => `<span>${esc(w)}</span>`).join('<i aria-hidden="true">✦</i>') + '<i aria-hidden="true">✦</i>';
    const k = h.card || {};
    return `<section id="hero" class="hero hero--${esc(h.layout || 'right')}">
      ${pic(h.image, 'Inside ' + c.brand.name, 'hero-media', true)}
      <div class="hero-text">
        ${h.script || PREVIEW ? `<p class="script hero-in"${ed('hero.script')}>${esc(h.script)}</p>` : ''}
        <h1 class="hero-in"${ed('hero.title')}>${esc(h.title)}</h1>
        ${h.line || PREVIEW ? `<p class="hero-line hero-in"${ed('hero.line')}>${esc(h.line)}</p>` : ''}
        ${h.tagline || PREVIEW ? `<p class="ital hero-tag hero-in"${ed('hero.tagline')}>${esc(h.tagline)}</p>` : ''}
        <div class="hero-go hero-in">
          ${h.button3 && visible(c, 'cake') ? btn(h.button3, hrefFor(c, 'cake'), 'btn--cake', 'hero.button3').replace('</span>', `</span>${cakeFrom(c) ? `<small>from ${rs(cakeFrom(c))}</small>` : ''}`) : ''}
          ${h.button && visible(c, 'menu') ? btn(h.button, hrefFor(c, 'menu'), 'btn--ghost', 'hero.button') : ''}
          ${h.button2 && visible(c, 'booking') ? btn(h.button2, hrefFor(c, 'booking'), 'btn--ghost hero-book-pc', 'hero.button2') : ''}
          ${h.button3 && visible(c, 'cake') ? `<p class="hero-ready">${readyLine(c)}</p>` : ''}
        </div>
        <div class="pill hero-in">
          <span>${ICON.clock}<span><small class="${open ? 'dot dot--on' : 'dot'}">${open ? 'Open now' : (closure(c) ? 'Closed today' : 'Closed now')}</small><span${ed('brand.hoursText')}>${esc(c.brand.hoursText)}</span></span></span>
          <a href="${esc(safeUrl(c.visit.mapLink) || '#visit')}"${safeUrl(c.visit.mapLink) ? ' target="_blank" rel="noopener"' : ''}>${ICON.pin}<span><small>Find us</small>${esc(c.brand.address.split(',').slice(0, 2).join(','))}</span></a>
          <a href="${esc(waLink(c, 'Hello ' + c.brand.name))}" target="_blank" rel="noopener">${ICON.whatsapp}<span><small>Call or WhatsApp</small>${esc(c.brand.phone)}</span></a>
        </div>
        ${h.button2 && visible(c, 'booking') ? `<div class="hero-book hero-in">${btn(h.button2, hrefFor(c, 'booking'), 'btn--ghost', 'hero.button2')}</div>` : ''}
      </div>
      ${k.show !== false && k.title && visible(c, 'cake') ? `<a class="hero-card" href="${esc(hrefFor(c, 'cake'))}">${pic(k.image, k.title, 'hero-card-pic')}<span><small${ed('hero.card.label')}>${esc(k.label)}</small><strong${ed('hero.card.title')}>${esc(k.title)}</strong><em${ed('hero.card.text')}>${esc(k.text)}</em></span></a>` : ''}
    </section>
    ${words.length ? `<div class="marquee" aria-hidden="true"><div>${strip}${strip}</div></div>` : ''}`;
  };

  function fromPrice(c, catId) {
    const cat = (c.menu.categories || []).find((x) => x.id === catId);
    const all = cat && !cat.hidden ? (cat.items || []).filter((i) => i.available !== false && !i.hidden).flatMap((i) => (i.prices || []).map((p) => Number(p.price))).filter((n) => n > 0) : [];
    return all.length ? `From ${rs(Math.min(...all))}` : '';
  }
  R.highlights = (c) => {
    const h = c.highlights;
    const border = siteBorder(c);
    return `<section id="highlights" class="sec"><div class="wrap">
      ${head(h, 'highlights')}
      <div class="trio">${(h.cards || []).map((k, i) => `
        <a class="arch rv" style="--d:${i * 90}ms" href="${esc(hrefFor(c, 'menu').startsWith('#') ? '#menu' : `${hrefFor(c, 'menu')}#tab-${k.category}`)}" data-act="cat" data-id="${esc(k.category)}">
          ${deco(pic(k.image, k.title, 'arch-pic'), border, 'deco--arch')}
          <h3${ed(`highlights.cards.${i}.title`)}>${esc(k.title)}</h3>
          <p${ed(`highlights.cards.${i}.text`)}>${esc(k.text)}</p>
          ${fromPrice(c, k.category) ? `<span class="from">${fromPrice(c, k.category)}</span>` : ''}
        </a>`).join('')}
      </div></div></section>`;
  };

  /* Barista School (owner, 8 Dec 2026): a short section on the home page, the full page at /school.
     The fee is never shown: guests ask by the website message box or WhatsApp. Lists in admin are one item a line. */
  const lines = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);
  function batchHtml(c) {
    const b = (c.school && c.school.batch) || {};
    if (b.show === false) return '';
    const seats = Number(b.seats);
    return `<p class="sc-batch rv">${ICON.calendar}<span><strong${ed('school.batch.title')}>${esc(b.title || 'Next batch')}</strong>
      ${b.date ? `<span${ed('school.batch.date')}>${esc(b.date)}</span>` : `<span${ed('school.batch.text')}>${esc(b.text)}</span>`}
      ${seats > 0 ? `<b class="sc-seats">${seats} seat${seats === 1 ? '' : 's'} left</b>` : ''}</span></p>`;
  }
  const jobOn = (c) => Boolean(c.jobs && c.jobs.show !== false);
  // Not live yet: only the owner's login gets the school (the server hides it from everyone else).
  const ownerOnly = (c) => (c.schoolHidden ? `<p class="sc-owner">${ICON.lock}<span>Only you can see this, because you are signed in as admin. Customers will see it once it goes live.</span></p>` : '');
  R.school = (c) => (PAGE !== 'school' ? schoolHome(c) : LEVEL && levelOf(c) ? levelPage(c, levelOf(c)) : schoolPage(c));
  function schoolHome(c) {
    const s = c.school;
    const border = siteBorder(c);
    return `<section id="school" class="sec sec--tint school-home"><div class="wrap">
      ${ownerOnly(c)}
      ${head(s, 'school')}
      <p class="lede sc-lede rv"${ed('school.text')}>${esc(s.text)}</p>
      ${batchHtml(c)}
      <div class="trio">${(s.levels || []).length ? s.levels.map((k, i) => `
        <a class="arch rv" style="--d:${i * 90}ms" href="/school/${esc(k.id)}">
          ${deco(pic(k.image, k.name, 'arch-pic'), border, 'deco--arch')}
          <h3>${esc(k.name)}</h3>
          <p>${esc(k.level)} · ${esc(k.tag)}</p>
          ${k.length ? `<span class="from">${esc(k.length)}</span>` : ''}
        </a>`).join('') : (s.classes || []).map((k, i) => `
        <a class="arch rv" style="--d:${i * 90}ms" href="/school#cls-${esc(k.id || i)}">
          ${deco(pic(k.image, k.title, 'arch-pic'), border, 'deco--arch')}
          <h3${ed(`school.classes.${i}.title`)}>${esc(k.title)}</h3>
          <p${ed(`school.classes.${i}.text`)}>${esc(k.text)}</p>
          ${k.length ? `<span class="from">${esc(k.length)}</span>` : ''}
        </a>`).join('')}
      </div>
      <div class="row row--center">
        <a class="btn" href="/school"><span>See the classes</span>${ICON.arrow}</a>
        <a class="btn btn--ghost" href="/school#ask"><span>Ask the fee</span></a>
      </div>
      ${jobOn(c) ? `<p class="job-strip rv"><span${ed('jobs.strip')}>${esc(c.jobs.strip || 'Want to work at Pick Me?')}</span> <button type="button" class="link-btn" data-act="job">${esc(c.jobs.title || 'Work at Pick Me')}</button></p>` : ''}
    </div></section>`;
  }
  function classOptions(c, chosen) {
    const s = c.school;
    const names = (s.levels || []).map((k) => k.name).concat((s.classes || []).map((k) => k.title), (s.more || []).map((k) => k.title)).filter(Boolean);
    return names.concat('Not sure yet').map((n) => `<option${n === chosen ? ' selected' : ''}>${esc(n)}</option>`).join('');
  }
  function twoWays() {
    return `<input type="hidden" name="way" value="wa">
      <div class="sc-ways f--wide">
        <button class="btn" type="submit" data-way="wa">${ICON.whatsapp}<span>Send on WhatsApp</span></button>
        <button class="btn btn--ghost" type="submit" data-way="site">${ICON.chat}<span>Send from the website</span></button>
      </div>`;
  }
  /* Page polish (owner, 8 Dec 2026: "too generic, simple and boring"): a numbers band, bigger class cards with a coloured
     badge, a "Which class is for me?" quiz, the 10 days as a path with a cup that fills as you scroll, drawings of the
     latte art you will pour, tools you can tap, a certificate drawn on the page, dark coffee bands and, on phones,
     an "Ask the fee" bar that stays at the bottom of the screen. Every text is editable in admin. */
  const SC_ICON = {
    bean: '<ellipse cx="12" cy="12" rx="5.5" ry="8.5" transform="rotate(30 12 12)"/><path d="M9.5 5.5c3 3.500 2 9.500 5 13"/>',
    machine: '<rect x="4" y="3.500" width="16" height="6" rx="1.500"/><path d="M6 9.500V20.500h12V9.500M9 12.500h6M12 12.500v2M9.500 17.500h5"/>',
    grinder: '<path d="M8 3.500h8l-1.500 5h-5z"/><rect x="7" y="8.500" width="10" height="8" rx="1.500"/><path d="M9 20.500h6M10 16.500v4M14 16.500v4"/>',
    shot: '<path d="M7 10h9v4a4.500 4.500 0 0 1-9 0z"/><path d="M16 11h1.500a2 2 0 0 1 0 4H16M5 20.500h13M10 3.500c-1 1.500 1 2.500 0 4M13 3.500c-1 1.500 1 2.500 0 4"/>',
    cup: '<path d="M5 9h12v5a6 6 0 0 1-12 0z"/><path d="M17 10.500h1.500a2.500 2.500 0 0 1 0 5H16.500M8 3.500c-1 1.500 1 2.500 0 4M12 3.500c-1 1.500 1 2.500 0 4"/>',
    jug: '<path d="M6.500 5h10l-1 15h-8z"/><path d="M16.500 5l3-1M16 8h1.500a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2"/>',
    latte: '<circle cx="12" cy="12" r="8.500"/><path d="M12 15.500s-3.500-2-3.500-4.300a1.800 1.800 0 0 1 3.500-.600 1.800 1.800 0 0 1 3.500.600c0 2.300-3.500 4.300-3.500 4.300z"/>',
    ice: '<path d="M6 4h12l-1.500 16h-9z"/><rect x="8.500" y="8" width="3.500" height="3.500" rx=".600"/><rect x="12" y="11.500" width="3.500" height="3.500" rx=".600"/>',
    clean: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.500 2.500M15.500 15.500L18 18M18 6l-2.500 2.500M8.500 15.500L6 18"/>',
    cert: '<circle cx="12" cy="9" r="5.500"/><path d="M9 13.500L7.500 21l4.500-2.500 4.500 2.500-1.500-7.500"/>',
    tamper: '<rect x="10" y="3.500" width="4" height="8" rx="1"/><path d="M6 11.500h12v3H6zM5 18.500h14"/>',
    scale: '<rect x="3.500" y="12" width="17" height="7" rx="1.500"/><path d="M6 12V9.500h12V12"/><circle cx="12" cy="15.500" r="1.200"/>',
    shaker: '<path d="M8 9h8l-1 11.500H9z"/><path d="M8.500 9V7h7v2M10 7V5a2 2 0 0 1 4 0v2"/>',
  };
  const scIcon = (k) => svg(SC_ICON[k] || SC_ICON.cup);
  const DAY_ICONS = ['bean', 'machine', 'shot', 'cup', 'jug', 'cup', 'latte', 'ice', 'clean', 'cert'];
  const WEEK_ICONS = ['bean', 'jug', 'latte', 'shaker', 'cup', 'scale', 'clean', 'cert'];
  // Class badges: their own colour per kind of class (coffee, fruit drinks, service); other classes are gold.
  const CLASS_TAG = { barista: ['Coffee', 'coffee'], mocktail: ['Drinks', 'fruit'], waiter: ['Service', 'service'] };
  // The three latte art patterns, drawn from above in a cup.
  function pourArt(kind) {
    const milk = '#F7EBDD';
    const heart = (y, w) => `<path fill="${milk}" d="M60 ${y + 26 * w}C${60 - 22 * w} ${y + 13 * w} ${60 - 25 * w} ${y} ${60 - 17 * w} ${y - 6 * w}C${60 - 10 * w} ${y - 11 * w} ${60 - 2 * w} ${y - 8 * w} 60 ${y - 1 * w}C${60 + 2 * w} ${y - 8 * w} ${60 + 10 * w} ${y - 11 * w} ${60 + 17 * w} ${y - 6 * w}C${60 + 25 * w} ${y} ${60 + 22 * w} ${y + 13 * w} 60 ${y + 26 * w}Z"/>`;
    let art = '';
    if (kind === 0) art = heart(50, 1.05);
    else if (kind === 1) {
      art = `<ellipse fill="${milk}" cx="60" cy="80" rx="21" ry="9"/><ellipse fill="${milk}" stroke="#7A4A2A" stroke-width="2" cx="60" cy="67" rx="17" ry="8"/>${heart(48, .55)}<path d="M60 44v44" stroke="#7A4A2A" stroke-width="1.6"/>`;
    } else {
      for (let i = 0; i < 8; i += 1) art += `<ellipse fill="${milk}" stroke="#7A4A2A" stroke-width="1.4" cx="60" cy="${46 + i * 5.2}" rx="${9 + i * 2.1}" ry="3.6"/>`;
      art += `${heart(34, .32)}<path d="M60 34v58" stroke="#7A4A2A" stroke-width="1.6"/>`;
    }
    return `<svg class="sc-pour-art" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="57" fill="#FFFDF9" stroke="var(--gold)" stroke-width="2"/><circle cx="60" cy="60" r="47" fill="#7A4A2A"/><circle cx="60" cy="60" r="47" fill="none" stroke="#A8743F" stroke-width="5" opacity=".55"/>${art}</svg>`;
  }
  // The quiz: three questions; each answer adds points to classes. The keys taster and pro are the "More ways to learn"
  // cards whose names contain "taster" and "professional".
  const QUIZ = [
    { q: 'What sounds most fun?', a: [['Making coffee and latte art', { foundation: 2, professional: 1 }], ['Colourful fruit drinks', { mocktail: 2 }], ['Looking after guests', { waiter: 2 }], ['Running the whole cafe', { cafe: 3 }]] },
    { q: 'How much time do you have?', a: [['Just one day', { taster: 4 }], ['About two weeks', { foundation: 1, mocktail: 1, waiter: 1 }], ['About a month', { professional: 2 }], ['Two months', { cafe: 2 }]] },
    { q: 'What is your goal?', a: [['A job in a cafe or hotel', { professional: 2 }], ['Just for fun', { taster: 2, foundation: 1 }], ['Opening my own cafe', { cafe: 3 }], ['Working abroad', { professional: 2, cafe: 1 }]] },
  ];
  function quizPick(c) {
    const s = c.school;
    const score = {};
    (S.quiz.a || []).forEach((n, i) => { const add = QUIZ[i] && QUIZ[i].a[n] ? QUIZ[i].a[n][1] : {}; Object.keys(add).forEach((k) => { score[k] = (score[k] || 0) + add[k]; }); });
    const lv = (id) => { const l = (s.levels || []).find((k) => k.id === id); return l ? { title: l.name, length: l.length, text: l.text, href: `/school/${l.id}` } : null; };
    const cl = (id) => { const k = (s.classes || []).find((x) => x.id === id); return k ? { title: k.title, length: k.length, text: k.text, href: `#cls-${k.id}` } : null; };
    const taster = (s.more || []).find((k) => /taster/i.test(k.title || ''));
    const found = { foundation: lv('foundation') || cl('barista'), professional: lv('professional'), cafe: lv('cafe'), mocktail: cl('mocktail'), waiter: cl('waiter'), taster: taster ? { title: taster.title, text: taster.text } : null };
    const order = ['foundation', 'professional', 'cafe', 'mocktail', 'waiter', 'taster'].filter((k) => found[k]);
    const best = order.reduce((a, k) => ((score[k] || 0) > (score[a] || 0) ? k : a), order[0]);
    return best ? { key: best, k: found[best] } : null;
  }
  function quizHtml(c) {
    const q = S.quiz || (S.quiz = { a: [] });
    const n = q.a.length;
    if (n >= QUIZ.length) {
      const r = quizPick(c);
      if (!r) return '';
      const isClass = Boolean(r.k.href);
      return `<div class="sc-quiz-res" aria-live="polite">
        <p class="sc-quiz-step">We suggest</p>
        <h3>${esc(r.k.title)}</h3>
        ${r.k.length ? `<p class="sc-quiz-len">${ICON.clock}<span>${esc(r.k.length)}</span></p>` : ''}
        <p>${esc(r.k.text)}</p>
        <div class="row row--center">
          ${isClass ? `<a class="btn btn--light" href="${esc(r.k.href)}"><span>See it</span>${ICON.arrow}</a>` : ''}
          <button type="button" class="btn ${isClass ? 'btn--glass' : 'btn--light'}" data-act="schoolask" data-id="${esc(r.k.title)}"><span>Ask about it</span></button>
        </div>
        <button type="button" class="link-btn sc-quiz-again" data-act="quizagain">Start again</button>
      </div>`;
    }
    const Q = QUIZ[n];
    return `<p class="sc-quiz-step">Question ${n + 1} of ${QUIZ.length}</p>
      <div class="sc-quiz-dots" aria-hidden="true">${QUIZ.map((_, i) => `<i class="${i < n ? 'is-done' : i === n ? 'is-now' : ''}"></i>`).join('')}</div>
      <h3 aria-live="polite">${esc(Q.q)}</h3>
      <div class="sc-quiz-opts">${Q.a.map(([t], i) => `<button type="button" class="sc-quiz-opt" data-act="quiz" data-id="${i}">${esc(t)}</button>`).join('')}</div>
      ${n ? '<button type="button" class="link-btn sc-quiz-again" data-act="quizback">‹ Back</button>' : ''}`;
  }
  function toolsHtml(c) {
    const tools = (c.school.tools || []).filter((t) => t && t.name);
    if (!tools.length) return '';
    const on = Math.min(S.tool || 0, tools.length - 1);
    return `<div class="sc-tools" role="tablist" aria-label="${esc(c.school.toolsTitle || 'Tools')}">${tools.map((t, i) => `
        <button type="button" class="sc-tool${i === on ? ' is-on' : ''}" role="tab" aria-selected="${i === on}" aria-controls="sc-tool-text" data-act="tool" data-id="${i}">${scIcon(t.icon)}<span>${esc(t.name)}</span></button>`).join('')}
      </div>
      <div class="sc-tool-text" id="sc-tool-text" role="tabpanel" aria-live="polite"><h3>${esc(tools[on].name)}</h3><p>${esc(tools[on].text)}</p></div>`;
  }
  // A certificate drawn on the page when no photo of the real one is chosen in admin.
  function certPaper(c, course) {
    const s = c.school;
    return `<div class="sc-paper" role="img" aria-label="A sample certificate of the ${esc(s.title)}">
      <p class="sc-paper-brand">${esc(c.brand.name)}</p>
      <p class="sc-paper-kind">Certificate of completion</p>
      <p class="sc-paper-small">This is to certify that</p>
      <p class="sc-paper-name">Your name here</p>
      <p class="sc-paper-small">has completed ${esc(course || 'the Barista class')} at ${esc(s.title)}, Hetauda</p>
      <div class="sc-paper-foot"><span>No. PMBS-0001</span>${svg(SC_ICON.cert)}<span>Trainer</span></div>
    </div>`;
  }
  /* A level's own page, /school/<id> (owner, 8 Dec 2026: "flows like Apple's product pages"): a full-screen opening,
     a bar with the level's name and "Ask the fee" that stays on top, highlight cards to swipe, chapters whose photo
     stays still while the words change, big numbers, "Take a closer look" tabs, the days as a path, and the ask form. */
  const levelOf = (c) => ((c.school && c.school.levels) || []).find((l) => l.id === LEVEL);
  function looksHtml(lv) {
    const looks = (lv.looks || []).filter((k) => k && k.name);
    if (!looks.length) return '';
    const on = Math.min(S.look || 0, looks.length - 1);
    return `<div class="lv-look-stage">${looks.map((k, i) => pic(k.image, k.name, 'lv-look-pic' + (i === on ? ' is-on' : ''))).join('')}
        <p class="lv-look-text" aria-live="polite"><b>${esc(looks[on].name)}.</b> ${esc(looks[on].text)}</p></div>
      <div class="lv-look-tabs" role="tablist" aria-label="${esc(lv.looksTitle || 'Take a closer look')}">${looks.map((k, i) => `<button type="button" role="tab" aria-selected="${i === on}" class="lv-look-tab${i === on ? ' is-on' : ''}" data-act="look" data-id="${i}">${esc(k.name)}</button>`).join('')}</div>`;
  }
  function levelPage(c, lv) {
    const s = c.school;
    const li = (s.levels || []).indexOf(lv);
    const p = `school.levels.${li}`;
    const hl = (lv.highlights || []).filter((h) => h && h.title);
    const ch = (lv.chapters || []).filter((h) => h && h.title);
    const stats = lines(lv.stats);
    const days = lines(lv.path);
    const inc = lines(lv.includes);
    const unit = lv.pathUnit || 'Day';
    const next = (s.levels || [])[li + 1];
    return `<section id="school" class="school level">
      ${ownerOnly(c)}
      <div class="lv-bar"><div class="lv-bar-in">
        <a class="lv-bar-back" href="/school" aria-label="All levels of the ${esc(s.title)}">‹<span> All levels</span></a>
        <b>${esc(lv.name)}</b>
        <a class="btn btn--small" href="#ask"><span>Ask the fee</span></a>
      </div></div>
      <div class="lv-hero sc-dark">
        ${pic(lv.image, lv.name, 'lv-hero-pic', true)}
        <div class="lv-hero-body">
          <p class="lv-kicker"><span${ed(p + '.level')}>${esc(lv.level)}</span>${lv.tag ? ` · <span${ed(p + '.tag')}>${esc(lv.tag)}</span>` : ''}</p>
          <p class="lv-name"${ed(p + '.name')}>${esc(lv.name)}</p>
          <h1${ed(p + '.headline')}>${esc(lv.headline)}</h1>
          <p class="lv-hero-text"${ed(p + '.text')}>${esc(lv.text)}</p>
          ${lv.length ? `<p class="lv-len">${ICON.clock}<span${ed(p + '.length')}>${esc(lv.length)}</span></p>` : ''}
          <div class="row sc-top-btns"><a class="btn btn--light" href="#ask"><span>Ask the fee and dates</span>${ICON.arrow}</a></div>
        </div>
      </div>
      ${hl.length ? `<div class="lv-hl">
        <div class="wrap lv-hl-head"><h2${ed(p + '.highlightsTitle')}>${esc(lv.highlightsTitle || 'Get the highlights.')}</h2>
          <div class="lv-hl-nav"><button type="button" class="icon-btn" data-act="hlmove" data-id="-1" aria-label="Earlier highlights">‹</button><button type="button" class="icon-btn" data-act="hlmove" data-id="1" aria-label="More highlights">›</button></div></div>
        <div class="lv-hl-row" id="lv-hl-row" tabindex="0" role="group" aria-label="Highlights, swipe sideways">${hl.map((h, i) => `
          <article class="lv-hl-card">${pic(h.image, h.title, 'lv-hl-pic')}<div><h3${ed(`${p}.highlights.${i}.title`)}>${esc(h.title)}</h3><p${ed(`${p}.highlights.${i}.text`)}>${esc(h.text)}</p></div></article>`).join('')}
        </div></div>` : ''}
      ${ch.length ? `<div class="lv-story"><div class="lv-story-in">
        <div class="lv-story-pics" aria-hidden="true">${ch.map((h, i) => pic(h.image, '', 'lv-story-pic' + (i ? '' : ' is-on'))).join('')}</div>
        <div class="lv-story-text">${ch.map((h, i) => `
          <div class="lv-chap${i ? '' : ' is-on'}">
            <p class="lv-kicker"${ed(`${p}.chapters.${i}.kicker`)}>${esc(h.kicker)}</p>
            <h2${ed(`${p}.chapters.${i}.title`)}>${esc(h.title)}</h2>
            <p${ed(`${p}.chapters.${i}.text`)}>${esc(h.text)}</p>
            ${lines(h.facts).length ? `<ul class="lv-facts">${lines(h.facts).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
          </div>`).join('')}</div>
      </div></div>` : ''}
      ${stats.length ? `<div class="sc-dark lv-nums-band"><ul class="wrap lv-nums">${stats.map((t) => {
        const m = t.match(/^(\S+)\s+(.*)$/);
        return `<li class="rv"><b data-n="${esc(m ? m[1] : t)}">${esc(m ? m[1] : t)}</b>${m ? `<span>${esc(m[2])}</span>` : ''}</li>`;
      }).join('')}</ul></div>` : ''}
      ${(lv.looks || []).length ? `<div class="sec lv-looks"><div class="wrap">
        <h2 class="lv-h2 rv"${ed(p + '.looksTitle')}>${esc(lv.looksTitle || 'Take a closer look.')}</h2>
        <div id="lv-looks" class="lv-look rv">${looksHtml(lv)}</div>
      </div></div>` : ''}
      ${days.length ? `<div class="sec sec--tint sc-journey"><div class="wrap">
        <h2 class="lv-h2 rv"${ed(p + '.pathTitle')}>${esc(lv.pathTitle)}</h2>
        <div class="sc-path-wrap">
          <div class="sc-mug-col" aria-hidden="true"><div class="sc-mug"><div class="sc-mug-cup"><i></i></div><span class="sc-mug-day">${esc(unit)} 1</span></div></div>
          <ol class="sc-path" data-unit="${esc(unit)}">${days.map((d, i) => `<li class="rv"><span class="sc-node">${scIcon(unit === 'Day' ? DAY_ICONS[i] : WEEK_ICONS[i])}</span><div><b>${esc(unit)} ${i + 1}</b><span>${esc(d)}</span></div></li>`).join('')}</ol>
        </div>
      </div></div>` : ''}
      <div class="sec"><div class="wrap sc-two">
        <div class="rv">
          <h2 class="lv-h2 lv-h2--left"${ed(p + '.includesTitle')}>${esc(lv.includesTitle)}</h2>
          <ul class="sc-ticks lv-inc">${inc.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
          <p class="sc-fee"${ed('school.feeText')}>${esc(s.feeText)}</p>
        </div>
        <div class="rv">${safeUrl(s.certImage) ? pic(s.certImage, 'A Pick Me Barista School certificate', 'sc-cert-pic') : certPaper(c, lv.name)}</div>
      </div></div>
      <div class="sc-dark sec lv-end"><div class="wrap sc-narrow">
        <h2 class="lv-h2 rv"${ed(p + '.endTitle')}>${esc(lv.endTitle)}</h2>
        ${batchHtml(c)}
        <form class="form form--solo rv" id="ask" data-form="classask" novalidate>
          <h3${ed('school.askTitle')}>${esc(s.askTitle)}</h3>
          <p class="hint"${ed('school.askText')}>${esc(s.askText)}</p>
          <label class="f"><span>Your name</span><input name="name" id="sa-name" autocomplete="name" maxlength="80" required></label>
          <label class="f"><span>Phone</span><input name="phone" id="sa-phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="20" placeholder="98XXXXXXXX" required></label>
          <label class="f"><span>Which class?</span><select name="topic" id="sa-class">${classOptions(c, lv.name)}</select></label>
          <label class="f"><span>Message (optional)</span><textarea name="text" id="sa-text" rows="2" maxlength="600"></textarea></label>
          <p class="form-msg" role="alert"></p>
          ${twoWays()}
        </form>
        ${next ? `<a class="lv-next rv" href="/school/${esc(next.id)}">${pic(next.image, next.name, 'lv-next-pic')}<span><small>Next · ${esc(next.level)}</small><b>${esc(next.name)}</b><em>${esc(next.length)}</em></span>${ICON.arrow}</a>` : ''}
        <p class="lv-all"><a href="/school#levels">‹ Compare all levels</a></p>
      </div></div>
    </section>`;
  }
  // The line-up: one card for each level (tags, three bars, no price), then the levels side by side.
  const BARS = [['hands', 'Hands-on'], ['career', 'Career boost'], ['difficulty', 'Difficulty']];
  function levelsHtml(c) {
    const s = c.school;
    const L = s.levels || [];
    const tags = (l) => String(l.tags || '').split(',').map((x) => x.trim()).filter(Boolean);
    const row = (label, fn) => `<tr><th scope="row">${label}</th>${L.map((l) => `<td>${fn(l)}</td>`).join('')}</tr>`;
    return `<div class="sec sc-levels" id="levels"><div class="wrap">
      <header class="head rv"><h2${ed('school.levelsTitle')}>${esc(s.levelsTitle || 'Pick your level')}</h2>${s.levelsText ? `<p class="lede"${ed('school.levelsText')}>${esc(s.levelsText)}</p>` : ''}</header>
      <div class="sc-tiers">${L.map((l, i) => `
        <article class="sc-tier${i === 1 ? ' sc-tier--mid' : ''} rv" style="--d:${i * 110}ms">
          <a class="sc-tier-media" href="/school/${esc(l.id)}" tabindex="-1" aria-hidden="true">${pic(l.image, l.name, 'sc-tier-pic')}<span class="sc-tier-n">${esc(l.level)}</span></a>
          <div class="sc-tier-body">
            <p class="sc-tier-top"><span class="sc-tier-tag"${ed(`school.levels.${i}.tag`)}>${esc(l.tag)}</span><span class="sc-tier-len">${esc(l.length)}</span></p>
            <h3${ed(`school.levels.${i}.name`)}>${esc(l.name)}</h3>
            <ul class="sc-tier-tags">${tags(l).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
            <dl class="sc-bars">${BARS.map(([k, label]) => { const v = Math.max(0, Math.min(100, Number((l.bars || {})[k]) || 0)); return `<div><dt>${label}</dt><dd><span class="sc-bar" role="img" aria-label="${label}: ${v} out of 100"><i style="--v:${v}%"></i></span><b>${v}%</b></dd></div>`; }).join('')}</dl>
            <div class="sc-tier-btns"><a class="btn" href="/school/${esc(l.id)}"><span>Explore</span>${ICON.arrow}</a><button type="button" class="btn btn--ghost" data-act="schoolask" data-id="${esc(l.name)}"><span>Ask the fee</span></button></div>
          </div>
        </article>`).join('')}
      </div>
      <div class="sc-compare rv">
        <h3${ed('school.compareTitle')}>${esc(s.compareTitle || 'Which level is right for you?')}</h3>
        <div class="sc-compare-scroll" tabindex="0" role="group" aria-label="The levels side by side"><table>
          <thead><tr><td></td>${L.map((l) => `<th scope="col"><small>${esc(l.level)}</small>${esc(l.name)}</th>`).join('')}</tr></thead>
          <tbody>
            ${row('Length', (l) => esc(l.length))}
            ${row('For', (l) => esc(l.tag))}
            ${row('You learn', (l) => `<ul>${tags(l).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`)}
            ${row('Includes', (l) => { const n = L.indexOf(l); return n ? esc(L.slice(0, n).map((x) => x.level).join(' and ')) + ' inside' : 'Starts from zero'; })}
            ${row('Certificate', () => 'Yes, numbered')}
            ${row('Fee', () => '<button type="button" class="link-btn" data-act="schoolask">Ask us</button>')}
            <tr><th scope="row"></th>${L.map((l) => `<td><a class="btn btn--small" href="/school/${esc(l.id)}"><span>Explore</span></a></td>`).join('')}</tr>
          </tbody>
        </table></div>
      </div>
    </div></div>`;
  }
  function schoolPage(c) {
    const s = c.school;
    const steps = lines(s.enroll);
    const days = lines(s.outline);
    const careers = lines(s.careers);
    const stats = lines(s.stats);
    const pours = lines(s.pours).slice(0, 3);
    const levels = s.levels || [];
    const grads = (s.graduates || []).filter((g) => safeUrl(g.image)).map((g) => ({ src: g.image, cap: g.caption || '' }));
    const faq = (s.faq || []).filter((q) => q && String(q.q || '').trim());
    const sub = (key, extra) => `<header class="head rv">${s[key] || PREVIEW ? `<h2${ed('school.' + key)}>${esc(s[key])}</h2>` : ''}${extra || ''}</header>`;
    const askWa = waLink(c, `Hello ${c.brand.name}, I want to know about the barista classes.`);
    return `<section id="school" class="school">
      ${ownerOnly(c)}
      <div class="sc-top">
        ${pic(s.image, 'Learning at ' + c.brand.name, 'sc-top-pic', true)}
        <div class="sc-top-body">
          ${s.script || PREVIEW ? `<p class="script"${ed('school.script')}>${esc(s.script)}</p>` : ''}
          <h1${ed('school.title')}>${esc(s.title)}</h1>
          <p${ed('school.text')}>${esc(s.text)}</p>
          ${batchHtml(c)}
          <div class="row sc-top-btns">${levels.length ? `<a class="btn" href="#levels"><span>See the three levels</span>${ICON.arrow}</a>` : `<a class="btn" href="#ask"><span>Ask the fee and dates</span>${ICON.arrow}</a>`}
          <a class="btn btn--ghost" href="${esc(askWa)}" target="_blank" rel="noopener">${ICON.whatsapp}<span>WhatsApp us</span></a></div>
        </div>
      </div>
      ${stats.length ? `<div class="sc-dark sc-stats-band"><ul class="wrap sc-stats"${ed('school.stats')}>${stats.map((t, i) => {
        const m = t.match(/^(\S+)\s+(.*)$/);
        return `<li class="rv" style="--d:${i * 80}ms"><b>${esc(m ? m[1] : t)}</b>${m ? `<span>${esc(m[2])}</span>` : ''}</li>`;
      }).join('')}</ul></div>` : ''}
      ${levels.length ? levelsHtml(c) : ''}
      <div class="sec"${levels.length ? ' id="short"' : ''}><div class="wrap">
        ${sub(levels.length ? 'shortTitle' : 'classesTitle')}
        <div class="sc-classes">${(s.classes || []).map((k, i) => {
          if (levels.length && k.id === 'barista') return '';
          const tag = CLASS_TAG[k.id] || [k.tag || 'Class', 'gold'];
          return `
          <article class="sc-class sc-class--${tag[1]} rv" id="cls-${esc(k.id || i)}">
            <div class="sc-class-media">${pic(k.image, k.title, 'sc-class-pic')}<span class="sc-tag">${esc(k.tag || tag[0])}</span></div>
            <div class="sc-class-body">
              <h3${ed(`school.classes.${i}.title`)}>${esc(k.title)}</h3>
              ${k.length ? `<p class="sc-len">${ICON.clock}<span${ed(`school.classes.${i}.length`)}>${esc(k.length)}</span></p>` : ''}
              <p${ed(`school.classes.${i}.text`)}>${esc(k.text)}</p>
              ${lines(k.learn).length ? `<p class="sc-what">What you learn</p><ul class="sc-ticks">${lines(k.learn).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
              <button type="button" class="btn btn--small" data-act="schoolask" data-id="${esc(k.title)}"><span>Ask about this class</span>${ICON.arrow}</button>
            </div>
          </article>`;
        }).join('')}
        </div>
      </div></div>
      <div class="sc-dark sec"><div class="wrap sc-narrow sc-quiz-wrap rv">
        <p class="script">Not sure?</p>
        <h2${ed('school.quizTitle')}>${esc(s.quizTitle || 'Which class is for me?')}</h2>
        ${s.quizText ? `<p class="sc-quiz-sub"${ed('school.quizText')}>${esc(s.quizText)}</p>` : ''}
        <div class="sc-quiz" id="sc-quiz">${quizHtml(c)}</div>
      </div></div>
      ${days.length && !levels.length ? `<div class="sec sec--tint sc-journey"><div class="wrap">
        ${sub('outlineTitle')}
        <div class="sc-path-wrap">
          <div class="sc-mug-col" aria-hidden="true"><div class="sc-mug"><div class="sc-mug-cup"><i></i></div><span class="sc-mug-day">Day 1</span></div></div>
          <ol class="sc-path">${days.map((d, i) => `<li class="rv"><span class="sc-node">${scIcon(DAY_ICONS[i])}</span><div><b>Day ${i + 1}</b><span>${esc(d)}</span></div></li>`).join('')}</ol>
        </div>
        ${pours.length ? `<div class="sc-pours">${s.poursTitle || PREVIEW ? `<h3${ed('school.poursTitle')}>${esc(s.poursTitle)}</h3>` : ''}
          <ul>${pours.map((t, i) => `<li class="rv" style="--d:${i * 120}ms">${pourArt(i)}<span>${esc(t)}</span></li>`).join('')}</ul></div>` : ''}
      </div></div>` : ''}
      ${(s.tools || []).length ? `<div class="sec"><div class="wrap sc-narrow">
        ${sub('toolsTitle')}
        <div id="sc-tools-box" class="rv">${toolsHtml(c)}</div>
      </div></div>` : ''}
      ${(s.more || []).length ? `<div class="sec sec--tint"><div class="wrap">
        ${sub('moreTitle')}
        <div class="sc-cards">${s.more.filter((k) => !(levels.length && /professional/i.test(k.title || ''))).map((k, i) => `<div class="sc-card rv" style="--d:${i * 90}ms"><span class="sc-card-n">${String(i + 1).padStart(2, '0')}</span><h3${ed(`school.more.${i}.title`)}>${esc(k.title)}</h3><p${ed(`school.more.${i}.text`)}>${esc(k.text)}</p><button type="button" class="link-btn" data-act="schoolask" data-id="${esc(k.title)}">Ask about it ›</button></div>`).join('')}</div>
      </div></div>` : ''}
      <div class="sec"><div class="wrap sc-two">
        <div class="rv">
          ${sub('enrollTitle')}
          <ol class="sc-steps">${steps.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
          <p class="sc-fee"${ed('school.feeText')}>${esc(s.feeText)}</p>
        </div>
        <div class="rv">
          ${sub('certTitle')}
          ${safeUrl(s.certImage) ? pic(s.certImage, 'A Pick Me Barista School certificate', 'sc-cert-pic') : certPaper(c)}
          <p${ed('school.certText')}>${esc(s.certText)}</p>
        </div>
      </div></div>
      ${careers.length ? `<div class="sc-dark sec"><div class="wrap sc-narrow">
        ${sub('careersTitle')}
        <ul class="sc-careers rv">${careers.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        ${s.welcome ? `<p class="sc-note rv">${ICON.heart}<span${ed('school.welcome')}>${esc(s.welcome)}</span></p>` : ''}
        ${s.refer ? `<p class="sc-note rv">${ICON.star}<span${ed('school.refer')}>${esc(s.refer)}</span></p>` : ''}
      </div></div>` : ''}
      ${grads.length ? `<div class="sec sec--tint"><div class="wrap">${sub('graduatesTitle')}${slider('grads', grads, s.graduatesTitle || 'Our graduates')}</div></div>` : ''}
      <div class="sec"><div class="wrap sc-two">
        <div class="rv">
          ${faq.length ? `${sub('faqTitle')}<div class="faq">${faq.map((q) => `<details class="faq-q"><summary>${esc(q.q)}</summary><p>${esc(q.a)}</p></details>`).join('')}</div>` : ''}
          <form class="form form--solo sc-check" data-form="certcheck" novalidate>
            <h3${ed('school.checkTitle')}>${esc(s.checkTitle || 'Check a certificate')}</h3>
            <label class="f"><span>Certificate number</span><input name="no" id="cert-no" maxlength="30" autocomplete="off" placeholder="PMBS-0001" required></label>
            <p class="form-msg" role="alert"></p>
            <button class="btn btn--ghost" type="submit">${ICON.search}<span>Check</span></button>
          </form>
        </div>
        <form class="form form--solo rv" id="ask" data-form="classask" novalidate>
          <h3${ed('school.askTitle')}>${esc(s.askTitle)}</h3>
          <p class="hint"${ed('school.askText')}>${esc(s.askText)}</p>
          <label class="f"><span>Your name</span><input name="name" id="sa-name" autocomplete="name" maxlength="80" required></label>
          <label class="f"><span>Phone</span><input name="phone" id="sa-phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="20" placeholder="98XXXXXXXX" required></label>
          <label class="f"><span>Which class?</span><select name="topic" id="sa-class">${classOptions(c, '')}</select></label>
          <label class="f"><span>Message (optional)</span><textarea name="text" id="sa-text" rows="2" maxlength="600"></textarea></label>
          <p class="form-msg" role="alert"></p>
          ${twoWays()}
        </form>
      </div></div>
      ${jobOn(c) ? `<div class="sec sec--tint"><div class="wrap sc-narrow sc-jobs rv">
        <h2${ed('jobs.title')}>${esc(c.jobs.title)}</h2>
        <p${ed(c.jobs.hiring === false ? 'jobs.closedText' : 'jobs.text')}>${esc(c.jobs.hiring === false ? c.jobs.closedText : c.jobs.text)}</p>
        <button type="button" class="btn" data-act="job"><span>Apply to work with us</span>${ICON.arrow}</button>
      </div></div>` : ''}
      <div class="sc-askbar" aria-hidden="true">
        <a class="btn" href="#ask" tabindex="-1"><span>Ask the fee</span>${ICON.arrow}</a>
        <a class="sc-askbar-wa" href="${esc(askWa)}" target="_blank" rel="noopener" tabindex="-1" aria-label="WhatsApp us">${ICON.whatsapp}</a>
      </div>
    </section>`;
  }
  // The day-by-day path fills as it scrolls past the middle of the screen; the cup beside it (computers and tablets)
  // fills with it and says which day you are reading. On phones the "Ask the fee" bar shows only while neither the
  // top buttons nor the ask form are on the screen.
  function schoolScroll() {
    if (PAGE !== 'school') return;
    const path = $('.sc-path');
    const vh = window.innerHeight;
    if (path) {
      const r = path.getBoundingClientRect();
      const mid = vh * 0.62;
      const fill = Math.max(0, Math.min(1, (mid - r.top) / Math.max(1, r.height)));
      const box = path.closest('.sc-journey');
      box.style.setProperty('--fill', fill.toFixed(3));
      let day = 1;
      $$('li', path).forEach((li, i) => { const on = li.getBoundingClientRect().top < mid; li.classList.toggle('is-on', on); if (on) day = i + 1; });
      const d = $('.sc-mug-day', box);
      if (d) d.textContent = fill >= 0.999 ? 'Ready to serve!' : `${path.dataset.unit || 'Day'} ${day}`;
      box.classList.toggle('is-full', fill >= 0.999);
    }
    // level pages: the chapter nearest the middle of the screen shows its photo; the opening photo eases back
    const chaps = $$('.lv-chap');
    if (chaps.length) {
      let best = 0; let gap = Infinity;
      chaps.forEach((el, i) => { const r = el.getBoundingClientRect(); const g = Math.abs(r.top + r.height / 2 - vh * 0.6); if (g < gap) { gap = g; best = i; } });
      chaps.forEach((el, i) => el.classList.toggle('is-on', i === best));
      $$('.lv-story-pic').forEach((el, i) => el.classList.toggle('is-on', i === best));
    }
    const hero = $('.lv-hero');
    if (hero) hero.style.setProperty('--hz', Math.max(0, Math.min(1, window.scrollY / vh)).toFixed(3));
    const lbar = $('.lv-bar');
    if (lbar && hero) lbar.classList.toggle('is-on', hero.getBoundingClientRect().bottom < vh * 0.55);
    const bar = $('.sc-askbar');
    if (bar) {
      const vis = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < vh; };
      const show = !vis($('.sc-top-btns')) && !vis($('#ask'));
      bar.classList.toggle('is-on', show);
      bar.setAttribute('aria-hidden', String(!show));
      $$('a', bar).forEach((a) => a.setAttribute('tabindex', show ? '0' : '-1'));
    }
  }
  window.addEventListener('scroll', () => { if (schoolScroll.f) return; schoolScroll.f = requestAnimationFrame(() => { schoolScroll.f = 0; schoolScroll(); }); }, { passive: true });
  window.addEventListener('resize', () => schoolScroll());
  // "Work at Pick Me": a sheet with a short form, from the footer of every page, the home page and the school page.
  function jobHtml() {
    const c = S.c;
    const j = c.jobs || {};
    const roles = String(j.roles || '').split(',').map((x) => x.trim()).filter(Boolean);
    return `<div class="shade" data-act="close"></div>
      <div class="modal modal--sheet modal--job" role="dialog" aria-label="${esc(j.title || 'Work at Pick Me')}">
        <header><h2>${esc(j.title || 'Work at Pick Me')}</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${ICON.x}</button></header>
        <p class="hint">${esc(j.hiring === false ? j.closedText : j.text)}</p>
        <form class="form" data-form="job" novalidate>
          <label class="f"><span>Your name</span><input name="name" id="jb-name" autocomplete="name" maxlength="80" required></label>
          <label class="f"><span>Phone</span><input name="phone" id="jb-phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="20" placeholder="98XXXXXXXX" required></label>
          ${roles.length ? `<label class="f"><span>Which work?</span><select name="topic" id="jb-role">${roles.map((r) => `<option>${esc(r)}</option>`).join('')}</select></label>` : ''}
          <label class="f"><span>About you (optional)</span><textarea name="text" id="jb-text" rows="3" maxlength="800" placeholder="Your experience, your age, when you can start"></textarea></label>
          <p class="hint">Have a CV or photo? Send it to us on WhatsApp.</p>
          <p class="form-msg" role="alert"></p>
          ${twoWays()}
        </form>
      </div>`;
  }
  // Sends a class question or a job application: WhatsApp opens at once (so the browser does not block it), and a copy
  // always goes to the cafe's Messages; "Send from the website" only saves it there.
  function sendAsk(kind, d, form) {
    const name = String(d.name || '').trim();
    const phone = String(d.phone || '').trim();
    if (!name) throw new Error('Please enter your name.');
    if (!/^\+?[\d\s-]{7,20}$/.test(phone)) throw new Error('Please enter your phone number so we can reach you.');
    const topic = String(d.topic || '').trim();
    const head = kind === 'job' ? `I would like to work at ${S.c.brand.name}${topic ? ` (${topic})` : ''}.` : `I would like to know the fee and dates for the ${topic && topic !== 'Not sure yet' ? topic : 'barista classes'}.`;
    const text = [head, String(d.text || '').trim()].filter(Boolean).join('\n');
    const wa = form.elements.way && form.elements.way.value !== 'site';
    if (wa) window.open(waLink(S.c, `Hello ${S.c.brand.name}, this is ${name} (${phone}).\n${text}`), '_blank', 'noopener');
    const sent = post('/api/messages', { kind, topic, name, phone, text });
    return { wa, sent };
  }

  function activeEvents(c) {
    const today = BS.todayAD();
    return (c.events.items || []).map((e, i) => {
      if (e.enabled === false || !/^\d{4}-\d{2}-\d{2}$/.test(e.start || '')) return null;
      const end = Date.parse(e.start) + (Number(e.days) || 1) * 864e5;
      const now = Date.parse(today);
      return now >= Date.parse(e.start) && now < end ? { e, i, left: Math.round((end - now) / 864e5) } : null;
    }).filter(Boolean);
  }
  // An event's photos: the first one is its main photo. Each has its own heading and description,
  // shown on the left of the photo (the event's title and text fill in when they are empty).
  function eventPhotos(e) {
    const list = (e.photos || []).map((p, n) => ({ image: p.image, caption: p.caption || '', text: p.text || '', n })).filter((p) => safeUrl(p.image));
    return list.length ? list : (safeUrl(e.image) ? [{ image: e.image, caption: '', text: '', n: -1 }] : []);
  }
  const hasPage = (e) => Boolean((e.menu || []).some((it) => !it.hidden) || eventPhotos(e).length > 1 || e.message);
  // Every event that is on right now joins one slideshow: two events with 5 photos each make 10 slides.
  function eventSlides(c) {
    return activeEvents(c).flatMap(({ e, i, left }) => {
      const shots = eventPhotos(e);
      return (shots.length ? shots : [null]).map((p) => ({ e, i, left, p }));
    });
  }
  R.events = (c) => {
    const slides = eventSlides(c);
    if (!slides.length) return '';
    if (S.slide >= slides.length) S.slide = 0;
    const many = slides.length > 1;
    const start = Math.max(0, Math.min(70, Number(c.events.photoStart) || 0));
    const withPhoto = slides.filter((s) => s.p);
    S.groups.event = withPhoto.map((s) => ({ src: s.p.image, cap: s.p.caption || s.e.title }));
    const heading = ({ e, i, p }) => (p && p.caption
      ? `<h3${ed(`events.items.${i}.photos.${p.n}.caption`)}>${esc(p.caption)}</h3>`
      : `<h3${ed(`events.items.${i}.title`)}>${esc(e.title)}</h3>`);
    const words = ({ e, i, p }) => (p && p.text
      ? `<p${ed(`events.items.${i}.photos.${p.n}.text`)}>${esc(p.text)}</p>`
      : e.text ? `<p${ed(`events.items.${i}.text`)}>${esc(e.text)}</p>` : '');
    return `<section id="events" class="sec"><div class="wrap">
      ${head(onlyTitle(c.events), 'events')}
      <div class="slides rv" data-n="${slides.length}" style="--secs:${Math.max(2, Number(c.events.seconds) || 5)}s;--ev-start:${start}%;--ev-fade:${start ? 18 : 0}%">
        <div class="ev-stage">
        ${slides.map((s, n) => {
          const { e, i, left, p } = s;
          return `<article class="slide${p ? '' : ' slide--text'}${n === S.slide ? ' is-on' : ''}" aria-hidden="${n !== S.slide}">
            ${p ? `<button type="button" class="ev-shot" data-act="zoom" data-group="event" data-i="${withPhoto.indexOf(s)}" aria-label="Open photo${p.caption ? ': ' + esc(p.caption) : ''}" tabindex="${n === S.slide ? 0 : -1}">${pic(p.image, p.caption || e.title, 'slide-pic', n === 0)}</button>` : ''}
            <div class="slide-text">
              <p class="slide-tags">${e.tag ? `<span class="tag"${ed(`events.items.${i}.tag`)}>${esc(e.tag)}</span>` : ''}<span class="tag tag--soft">${left} day${left === 1 ? '' : 's'} left</span></p>
              ${heading(s)}
              ${words(s)}
              ${hasPage(e)
                ? `<button type="button" class="btn" data-act="event" data-id="${esc(e.id)}" tabindex="${n === S.slide ? 0 : -1}"><span${ed(`events.items.${i}.button`)}>${esc(e.button || 'See the specials')}</span>${ICON.arrow}</button>`
                : (e.button ? btn(e.button, linkFor(c, e.link || '#menu'), '', `events.items.${i}.button`) : '')}
            </div></article>`;
        }).join('')}
        </div>
        ${many ? `<div class="slide-bar"><i></i></div>
          <div class="slide-ctl">
            <div class="dots">${slides.map((s, n) => `<button type="button" data-act="slide" data-i="${n}" class="${n === S.slide ? 'is-on' : ''}" aria-label="Show slide ${n + 1}: ${esc((s.p && s.p.caption) || s.e.title)}"></button>`).join('')}</div>
            <div class="row"><button type="button" class="icon-btn" data-act="slide-step" data-d="-1" aria-label="Previous slide">${ICON.left}</button>
              <button type="button" class="icon-btn" data-act="slide-step" data-d="1" aria-label="Next slide">${ICON.right}</button></div>
          </div>` : ''}
      </div></div></section>`;
  };

  // Menu groups shown as tabs: the specials of events showing now come first.
  /* Version 16: favourites (heart on each item). Kept on the account when signed in, else on this device. */
  function favIds() {
    try { if (A.me && A.me.me) return A.me.me.favourites || []; } catch (e) { /* account not ready yet */ }
    return store.get('pm_favs', []) || [];
  }
  async function toggleFav(id) {
    const now = favIds();
    const next = now.includes(id) ? now.filter((x) => x !== id) : [id, ...now].slice(0, 100);
    if (A.me && A.me.me) {
      A.me.me.favourites = next;
      call('PATCH', '/api/account/me', { favourites: next, device: DEVICE }).catch(() => {});
    } else store.set('pm_favs', next);
    return next.includes(id);
  }
  function menuGroups(c) {
    const out = [];
    const favs = PREVIEW ? [] : favIds();
    if (favs.length) {
      const all = (c.menu.categories || []).filter((g) => !g.hidden).flatMap((g) => (g.items || []).map((it) => ({ it, g })));
      const items = favs.map((id) => all.find((x) => x.it.id === id)).filter((x) => x && !x.it.hidden);
      if (items.length) out.push({ id: 'favs', name: '♥ Favourites', items: items.map((x) => x.it), path: 'favs', fav: true });
    }
    for (const { e, i } of activeEvents(c)) {
      if ((e.menu || []).some((it) => !it.hidden)) out.push({ id: 'event-' + e.id, name: e.menuTitle || e.title, note: e.message, items: e.menu, path: `events.items.${i}.menu`, notePath: `events.items.${i}.message`, special: true });
    }
    (c.menu.categories || []).forEach((g, ci) => {
      if (!g.hidden) out.push({ id: g.id, name: g.name, note: g.note, items: g.items || [], path: `menu.categories.${ci}.items`, notePath: `menu.categories.${ci}.note`, timeFrom: g.timeFrom, timeTo: g.timeTo });
    });
    return out;
  }
  function marksHtml(it) {
    const c = S.c;
    if (((c.menu || {}).marks || {}).show === false) return '';
    const tags = (it.tags || []).filter((t) => MARKS[t]);
    if (!tags.length) return '';
    return `<span class="marks">${tags.map((t) => (MARKS[t].icon ? `<span class="mark mark--icon" title="${MARKS[t].label}" role="img" aria-label="${MARKS[t].label}">${MARKS[t].icon}</span>` : `<span class="mark mark--${t}">${MARKS[t].label}</span>`)).join('')}</span>`;
  }
  function itemHtml(it, base, cards, g, pop) {
    const hrs = hoursOf(it, g);
    const later = hrs && !servedNow(hrs);
    const off = it.available === false;
    const prices = off ? `<span class="mi-off">${it.soldOut ? 'Sold out today' : 'Not available today'}</span>` : (it.prices || []).filter((p) => Number(p.price) > 0).map((p) => (later && !p.whole
      ? `<span class="pchip pchip--off">${p.label ? `<span>${esc(p.label)}</span>` : ''}<b>${rs(p.price)}</b></span>`
      : `<button type="button" class="pchip" data-act="${p.whole ? 'cake' : 'add'}" data-item="${esc(it.id)}" data-label="${esc(p.label || '')}"
        aria-label="${p.whole ? 'Pre-order' : 'Add'} ${esc(it.name)} ${esc(p.label || '')}, ${rs(p.price)}">
        ${p.label ? `<span>${esc(p.label)}${p.note ? ` <em class="pnote">${esc(p.note)}</em>` : ''}</span>` : ''}<b>${rs(p.price)}</b>${p.whole ? `<i class="pre" aria-hidden="true">${ICON.cartSmall}Pre-order</i>` : '<i aria-hidden="true">+</i>'}
      </button>`)).join('');
    const when = hrs ? `<p class="mi-time">${later ? 'Served' : 'Today'} ${hoursText(hrs)}</p>` : '';
    const badge = it.badge ? `<span class="badge"${ed(base + '.badge')}>${esc(it.badge)}</span>` : '';
    const text = `<h4><span${ed(base + '.name')}>${esc(it.name)}</span>${marksHtml(it)}${cards || pop ? '' : badge}</h4>${it.desc || PREVIEW ? `<p${ed(base + '.desc')}>${esc(it.desc)}</p>` : ''}${when}`;
    const heart = PREVIEW || !FEATURE('favourites') ? '' : `<button type="button" class="fav${favIds().includes(it.id) ? ' is-on' : ''}" data-act="fav" data-id="${esc(it.id)}" aria-pressed="${favIds().includes(it.id)}" aria-label="Favourite: ${esc(it.name)}">${ICON.heart}</button>`;
    if (pop) {
      // Colour cards (25 Dec 2026, /js/menu-pop.js + /css/menu-pop.css): a bold card per item, a big faded word behind,
      // and the photo standing out of the top. A photo with a ready cut-out (no background) is shown as the cut-out;
      // any other photo sits in a round frame, and an item without a photo is just the card.
      const cut = window.PMPop.cut(it);
      const art = cut
        ? `<div class="mp-art"><div class="mp-float"><img class="mp-cut" src="${esc(cut.src)}" width="${cut.w}" height="${cut.h}" alt="${esc(it.name)}" loading="lazy" decoding="async"></div></div>`
        : safeUrl(it.image) ? `<div class="mp-art mp-art--ring"><div class="mp-float"><div class="mp-ring">${pic(it.image, it.name, 'mi-pic')}</div></div></div>` : '';
      return `<article class="mp${cut ? (cut.w > cut.h * 1.08 ? ' mp--wide' : '') : art ? ' mp--ring' : ' mp--plain'}${off ? ' mi--off' : ''}" style="--pc:${pop.pc};--pc2:${pop.pc2};--i:${pop.i}">
        <div class="mp-bg" aria-hidden="true"><span class="mp-word"><b>${esc(window.PMPop.word(it.name))}</b></span></div>
        <div class="mp-head">${art}${badge}<div class="mp-body">${text}</div></div>${heart}
        <div class="mi-prices">${prices}</div></article>`;
    }
    if (cards) return `<article class="mc${off ? ' mi--off' : ''}"><div class="mc-top">${pic(it.image, it.name, 'mc-pic')}${badge}${heart}</div><div class="mc-body">${text}<div class="mi-prices">${prices}</div></div></article>`;
    // Rounded card: a round photo whose edge matches the card's rounded end, then the name and prices.
    const photo = safeUrl(it.image) ? `<div class="mi-ring">${pic(it.image, it.name, 'mi-pic')}</div>` : '';
    return `<article class="mi${off ? ' mi--off' : ''}${photo ? '' : ' mi--plain'}">${photo}${heart}<div class="mi-main"><div class="mi-body">${text}</div><div class="mi-prices">${prices}</div></div></article>`;
  }
  // The veg / eggless filter.
  function passes(it) {
    const t = it.tags || [];
    if (S.filter === 'veg') return !t.includes('nonveg');
    if (S.filter && MARKS[S.filter]) return t.includes(S.filter);
    return true;
  }
  const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, ' ');
  // How the menu is shown: 'list' (rounded cards, round photo), 'cards' (tall photo cards) or 'pop' (colour cards, 25 Dec 2026).
  // Edit website > Menu > "How items are shown"; ?menu=pop / ?menu=list / ?menu=cards tries one for the visit without saving
  // anything (pop only for the owner's login, see below). The colour cards need /js/menu-pop.js and /css/menu-pop.css, fetched the first time they are wanted: until
  // they arrive the menu waits unseen for a moment ('wait'), and if they never arrive it shows as the rounded cards.
  function menuLook(c) {
    let pick = null;
    if (!PREVIEW) {
      pick = (/[?&]menu=(pop|list|cards)\b/.exec(location.search) || [])[1] || null;
      try { if (pick) sessionStorage.setItem('pm_menu', pick); else pick = sessionStorage.getItem('pm_menu'); } catch (e) {}
    }
    let lay = pick || c.menu.layout;
    // The colour cards are a trial (owner, 25 Dec 2026: "these are experimental, so only visible to admin"): only the owner's
    // login sees them (the server adds ownerView for it), by the try-out link or by the saved setting. Everyone else gets
    // the rounded cards. The editor's own preview is the owner's too.
    // Since 26 Dec 2026 the owner opens them to everyone with the "Colour cards menu" switch on the dashboard (menu.popLive).
    if (lay === 'pop' && !(PREVIEW || c.ownerView === true || c.menu.popLive === true)) lay = 'list';
    if (lay !== 'pop') return lay === 'cards' ? 'cards' : 'list';
    if (menuLook.failed) return 'list';
    if (window.PMPop && menuLook.css) return 'pop';
    if (!document.getElementById('pop-js')) {
      const v = window.PM_V || '';
      // both files are needed: the cards' markup without its styles would be unreadable, so either one failing means the rounded cards
      const giveUp = () => { if (menuLook.failed || (window.PMPop && menuLook.css)) return; menuLook.failed = true; redrawMenu(); };
      const ready = () => { if (window.PMPop && menuLook.css && !menuLook.failed) redrawMenu(); };
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `/css/menu-pop.css?v=${v}`;
      l.onload = () => { menuLook.css = true; ready(); };
      l.onerror = giveUp;
      document.head.appendChild(l);
      const sc = document.createElement('script'); sc.id = 'pop-js'; sc.src = `/js/menu-pop.js?v=${v}`;
      sc.onload = () => { if (window.PMPop) ready(); else giveUp(); };
      sc.onerror = giveUp;
      setTimeout(giveUp, 4000);
      document.head.appendChild(sc);
    }
    return 'wait';
  }
  function menuPanel(c) {
    const groups = menuGroups(c);
    const lay = menuLook(c);
    const cards = lay === 'cards';
    const popOn = lay === 'pop';
    const wrapCls = popOn ? 'menu-pop' : cards ? 'menu-cards' : `menu-list${lay === 'wait' ? ' menu-wait' : ''}`;
    // Colour cards: each card gets its colour here, so two neighbours never share one.
    let popN = 0, popPrev = '';
    const popOf = (it) => { if (!popOn) return null; const k = window.PMPop.look(it, popN, popPrev); popPrev = k.key; k.i = Math.min(popN++, 9); return k; };
    if (S.q.trim()) {
      const words = norm(S.q).split(/\s+/).filter(Boolean);
      // Items whose own name or description matches come first; if none do, items from a matching group (for example "coffee").
      const find = (withGroup) => {
        const hits = [];
        for (const g of groups) {
          g.items.forEach((it, ii) => {
            if (it.hidden || !passes(it)) return;
            const hay = norm(`${it.name} ${it.desc} ${(it.tags || []).map((t) => (MARKS[t] || {}).label).join(' ')}${withGroup ? ' ' + g.name : ''}`);
            if (words.every((w) => hay.includes(w))) hits.push(itemHtml(it, `${g.path}.${ii}`, cards, g, popOf(it)));
          });
        }
        return hits;
      };
      let hits = find(false);
      if (!hits.length) { popN = 0; popPrev = ''; hits = find(true); }
      return hits.length
        ? `<p class="menu-count" role="status">${hits.length} found for "${esc(S.q.trim())}"</p><div class="${wrapCls} menu-found">${hits.join('')}</div>`
        : `<p class="menu-count" role="status">Nothing found for "${esc(S.q.trim())}". Try another word, like latte or cheesecake.</p>`;
    }
    const g = groups.find((x) => x.id === S.tab) || groups[0];
    if (!g) return '<p class="muted">The menu is being updated.</p>';
    S.tab = g.id;
    const tabs = groups.map((x) => `<button type="button" role="tab" aria-selected="${x.id === g.id}" class="tab${x.id === g.id ? ' is-on' : ''}${x.special ? ' tab--special' : ''}" data-act="tab" data-id="${esc(x.id)}">${x.special ? '<i aria-hidden="true">✦</i> ' : ''}${esc(x.name)}</button>`).join('');
    const items = g.items.map((it, ii) => (it.hidden || !passes(it) ? '' : itemHtml(it, `${g.path}.${ii}`, cards, g, popOf(it)))).join('');
    return `<div class="tabs" role="tablist" aria-label="Menu groups">${tabs}</div>
      ${g.note ? `<p class="menu-note${g.special ? ' menu-note--special' : ''}"${ed(g.notePath)}>${esc(g.note)}</p>` : ''}
      ${g.timeFrom || g.timeTo ? `<p class="menu-note">Served ${hoursText({ from: g.timeFrom, to: g.timeTo })}</p>` : ''}
      ${popOn && !PREVIEW && c.menu.popLive !== true ? `<p class="sc-owner mp-owner">${ICON.lock}<span>Only you can see this menu look, because you are signed in as admin. The switch on the dashboard shows it to customers.</span></p>` : ''}
      <div class="${wrapCls}" role="tabpanel">${items || '<p class="muted">Nothing here matches the filter.</p>'}</div>`;
  }
  function menuTools(c) {
    const m = c.menu || {};
    const all = menuGroups(c).flatMap((g) => g.items.filter((it) => !it.hidden));
    const used = new Set(all.flatMap((it) => it.tags || []));
    const chips = [];
    if (((m.marks || {}).filter !== false) && ((m.marks || {}).show !== false)) {
      if (used.has('nonveg') || used.has('veg')) chips.push(['veg', `${MARKS.veg.icon} Veg only`]);
      for (const t of ['eggless', 'sugarfree']) if (used.has(t)) chips.push([t, MARKS[t].label]);
    }
    const search = m.search !== false;
    if (!search && !chips.length) return '';
    return `<div class="menu-tools">
      ${search ? `<label class="msearch">${ICON.search}<input type="search" id="menu-q" placeholder="Search the menu" autocomplete="off" enterkeyhint="search" value="${esc(S.q)}" aria-label="Search the menu"></label>` : ''}
      ${chips.length ? `<div class="mfilters" role="group" aria-label="Filter the menu">${chips.map(([k, l]) => `<button type="button" class="mfilter${S.filter === k ? ' is-on' : ''}" data-act="filter" data-id="${k}" aria-pressed="${S.filter === k}">${l}</button>`).join('')}</div>` : ''}
    </div>`;
  }
  const menuBody = (c) => `${menuTools(c)}<div id="menu-panel">${menuPanel(c)}</div>`;
  function redrawMenu() {
    const p = $('#menu-panel');
    if (!p) return;
    const before = $('.tabs', p);
    const left = before ? before.scrollLeft : 0;
    p.innerHTML = menuPanel(S.c);
    if (PREVIEW) setInline();
    centreTab(left);
    if (window.PMPop) window.PMPop.mount(p);
  }
  // On phones the tabs scroll sideways: the chosen one slides to the middle, so the next group shows beside it.
  function centreTab(from) {
    const bar = $('#menu-panel .tabs');
    const on = bar && $('.tab.is-on', bar);
    if (!on || bar.scrollWidth <= bar.clientWidth + 1) return;
    bar.scrollLeft = from || 0;
    const r = on.getBoundingClientRect();
    const b = bar.getBoundingClientRect();
    const target = bar.scrollLeft + (r.left - b.left) - (bar.clientWidth - r.width) / 2;
    const to = Math.max(0, Math.min(bar.scrollWidth - bar.clientWidth, target));
    const smooth = document.documentElement.classList.contains('anim') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => { try { bar.scrollTo({ left: to, behavior: smooth ? 'smooth' : 'auto' }); } catch (e) { bar.scrollLeft = to; } });
  }
  R.menu = (c) => `<section id="menu" class="sec sec--tint"><div class="wrap">
      ${head(onlyTitle(c.menu), 'menu', c.menu.note ? `<p class="lede"${ed('menu.note')}>${esc(c.menu.note)}</p>` : '')}
      ${closedLine(c)}
      <div id="menu-body" class="rv">${menuBody(c)}</div>
    </div></section>`;

  // Cakes that can be ordered whole, grouped by flavour with their sizes.
  function wholeCakes(c) {
    const out = [];
    for (const g of menuGroups(c)) {
      for (const it of g.items || []) {
        if (it.available === false || it.hidden) continue;
        const sizes = (it.prices || []).filter((p) => p.whole && Number(p.price) > 0).map((p) => ({ label: p.label || '', price: Number(p.price) }));
        if (sizes.length && !out.some((x) => x.id === it.id)) out.push({ id: it.id, name: it.name, sizes, tags: it.tags || [] });
      }
    }
    return out;
  }
  function serves(label) {
    const k = S.c.cake || {};
    const lb = pounds(label);
    const lo = Math.max(1, Math.round((Number(k.serveMin) || 4) * lb));
    const hi = Math.max(lo, Math.round((Number(k.serveMax) || 6) * lb));
    return lo === hi ? `Serves about ${lo}` : `Serves about ${lo} to ${hi}`;
  }
  function sizeChoices(cake, chosen) {
    if (!cake) return '';
    const pick = cake.sizes.some((z) => z.label === chosen) ? chosen : cake.sizes[0].label;
    return cake.sizes.map((z, n) => `<input type="radio" name="size" id="cake-size-${n}" value="${esc(z.label)}"${z.label === pick ? ' checked' : ''}>
      <label for="cake-size-${n}" class="size-card"><strong>${esc(z.label || 'Whole cake')}</strong><span>${rs(z.price)}</span><small>${serves(z.label)}</small></label>`).join('');
  }
  const optPrice = (o) => (Number(o.price) > 0 ? `+${rs(o.price)}${o.perPound ? ' a pound' : ''}` : 'Free');
  // Recalculate the cake total and the notice needed whenever something changes.
  function cakeTotal() {
    const form = $('form[data-form=cake]');
    if (!form) return;
    const cake = wholeCakes(S.c).find((x) => x.id === form.elements.cakeId.value);
    const sizeEl = $('input[name=size]:checked', form);
    const out = $('#cake-total');
    if (!cake || !sizeEl) { if (out) out.textContent = ''; return; }
    const size = cake.sizes.find((z) => z.label === sizeEl.value) || cake.sizes[0];
    const picked = $$('input[name=opt]:checked', form).map((el) => cakeOpts().find((o) => o.id === el.value)).filter(Boolean);
    const qty = Math.max(1, Math.min(20, Number($('#cake-qty').value) || 1));
    const each = size.price + picked.reduce((sum, o) => sum + optCost(o, size.label), 0) + cakeAddons().reduce((sum, o) => sum + Number(o.price) * (Number(($(`[data-addon="${o.id}"]`, form) || {}).value) || 0), 0);
    out.textContent = rs(each * qty);
    const base = Number(S.c.cake.noticeHours) || 0;
    const extra = picked.filter((o) => Number(o.notice) > base);
    // Round 2: options that need more notice move the earliest time too.
    const need = Math.max(base, ...picked.map((o) => Number(o.notice) || 0));
    const earliest = nextSlot(S.c, need);
    const tsel = $('#cake-time', form);
    if (tsel) { tsel.dataset.min = `${earliest.date}T${earliest.time}`; limitTimes(tsel, ($('input[name=date]', form) || {}).value || earliest.date); }
    const hint = $('#cake-notice');
    if (hint) hint.textContent = extra.length ? `${extra.map((o) => o.name).join(' and ')} needs at least ${Math.max(...extra.map((o) => Number(o.notice)))} hours notice, so please choose a later date if needed.` : `We need at least ${base} hours to prepare a whole cake.`;
  }
  // Order a Cake: the photo changes to the cake the guest picks, with a soft fade.
  function cakePhotoUrl(id) {
    const own = ((S.c.cake || {}).photos || {})[id];
    if (safeUrl(own)) return own;
    for (const g of S.c.menu.categories || []) for (const it of g.items || []) if (it.id === id && safeUrl(it.image)) return it.image;
    return S.c.cake.image;
  }
  function showCakePhoto(id) {
    const box = $('.cake-photo');
    const u = safeUrl(cakePhotoUrl(id));
    if (!box || !u) return;
    const old = $('img', box);
    if (old && srcOf(old) === u) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = `<img ${picSrc(u)}${picSizes('', u)} data-src="${esc(u)}" alt="" decoding="async"${cropAttrs(u)}>`;
    const img = tmp.firstChild;
    img.classList.add('cake-next');
    box.classList.remove('pic--empty');
    setFill(box, u, S.c.crops && S.c.crops[u]);
    box.appendChild(img);
    const swap = () => { requestAnimationFrame(() => img.classList.add('is-in')); setTimeout(() => { $$('img', box).forEach((x) => { if (x !== img) x.remove(); }); img.classList.remove('cake-next', 'is-in'); }, 650); };
    if (img.complete) swap(); else { img.onload = swap; img.onerror = () => img.remove(); }
  }
  R.cake = (c) => {
    const k = c.cake;
    const slot = nextSlot(c, k.noticeHours);
    const cakes = wholeCakes(c);
    const opts = cakeOpts();
    return `<section id="cake" class="sec"><div class="wrap split">
      <div class="split-pic rv">${deco(pic(k.image, 'Celebration cake', 'fade-pic cake-photo'), siteBorder(c), 'deco--tall')}</div>
      <div class="split-body rv">
        ${head(k, 'cake')}
        <p class="lede"${ed('cake.text')}>${esc(k.text)}</p>
        ${cakes.length ? `<form class="form cake-form" data-form="cake" novalidate>
          <label class="f f--wide"><span>Flavour</span><select name="cakeId" id="cake-flavour" required>
            ${cakes.map((w) => `<option value="${esc(w.id)}">${esc(w.name)}</option>`).join('')}
          </select></label>
          <fieldset class="f f--wide sizes" id="cake-sizes"><legend>Size</legend>${sizeChoices(cakes[0])}</fieldset>
          ${opts.length ? `<fieldset class="f f--wide cake-opts"><legend>Make it special</legend>${opts.map((o) => `<label class="copt"><input type="checkbox" name="opt" value="${esc(o.id)}"><span><strong>${esc(o.name)}</strong>${o.note ? `<small>${esc(o.note)}</small>` : ''}</span><b>${optPrice(o)}</b></label>`).join('')}</fieldset>` : ''}
          ${cakeAddons().length ? `<fieldset class="f f--wide cake-opts cake-adds"><legend>Add to each cake</legend>${cakeAddons().map((o) => `<div class="copt cadd"><span><strong>${esc(o.name)}</strong><small>${rs(o.price)} each</small></span><span class="stepper"><button type="button" data-act="addon-step" data-d="-1" aria-label="One less ${esc(o.name)}">−</button><input type="number" min="0" max="20" value="0" inputmode="numeric" data-addon="${esc(o.id)}" aria-label="${esc(o.name)}, how many"><button type="button" data-act="addon-step" data-d="1" aria-label="One more ${esc(o.name)}">+</button></span></div>`).join('')}</fieldset>` : ''}
          <label class="f"><span>How many cakes</span><input name="qty" id="cake-qty" type="number" min="1" max="20" value="1" inputmode="numeric" required></label>
          <label class="f"><span>Occasion (optional)</span><input name="occasion" id="cake-occasion" maxlength="80" placeholder="Birthday, anniversary"></label>
          <label class="f f--wide"><span>Name or message on the cake (optional)</span><input name="cakeMessage" id="cake-msg" maxlength="120" placeholder="Happy Birthday Aarav"></label>
          <label class="f f--wide cake-ref"><span>Have a picture of the cake you want? (optional)</span><input type="file" id="cake-ref" accept="image/png,image/jpeg,image/webp"><small class="hint">A photo from the internet, or one made with AI. We will make a cake like it.</small><small id="cake-photo-state" class="hint" aria-live="polite"></small></label>
          <div class="f"><span>Date</span><div data-bsp="date" data-value="${slot.date}"></div></div>
          <label class="f"><span>Time</span><select name="time" id="cake-time" required${minAttr(slot)}>${timeOptions(c, slot.time, slot)}</select></label>
          <p class="hint f--wide" id="cake-notice">We need at least ${esc(k.noticeHours)} hours to prepare a whole cake.</p>
          <p class="sum sum--big f--wide"><span>Total</span><b id="cake-total"></b></p>
          <p class="form-msg f--wide" role="alert"></p>
          <button class="btn f--wide" type="submit"><span${ed('cake.button')}>${esc(k.button || 'Continue')}</span>${ICON.arrow}</button>
        </form>` : '<p class="muted">Whole cakes will be listed here soon. Call or WhatsApp us to order one.</p>'}
      </div></div></section>`;
  };

  R.booking = (c) => {
    const b = c.booking;
    const seats = String(b.seating || '').split(',').map((x) => x.trim()).filter(Boolean);
    const slot = nextSlot(c, 1);
    return `<section id="booking" class="sec sec--tint"><div class="wrap split split--flip">
      <div class="split-pic rv">${deco(pic(b.image, 'A table at ' + c.brand.name, 'fade-pic'), siteBorder(c), 'deco--tall')}</div>
      <div class="split-body rv">
        ${head(b, 'booking')}
        <p class="lede"${ed('booking.text')}>${esc(b.text)}</p>
        <form class="form" data-form="booking" novalidate>
          <label class="f"><span>Phone</span><input name="phone" id="bk-phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="20" placeholder="98XXXXXXXX" required></label>
          <label class="f"><span>Your name (optional)</span><input name="name" id="bk-name" autocomplete="name" maxlength="80"></label>
          <div class="f"><span>Date</span><div data-bsp="date" data-value="${slot.date}"></div></div>
          <label class="f"><span>Time</span><select name="time" id="bk-time" required${minAttr(slot)}>${timeOptions(c, slot.time, slot)}</select></label>
          <label class="f"><span>Number of people</span><input name="people" id="bk-people" type="number" min="1" max="${esc(b.maxPeople)}" value="2" inputmode="numeric" required></label>
          ${seats.length ? `<label class="f"><span>Where would you like to sit?</span><select name="seating" id="bk-seat">${seats.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label>` : ''}
          <label class="f f--wide"><span>Food or drinks to have ready (optional)</span><input name="food" id="bk-food" maxlength="600" placeholder="2 Iced Latte, 1 Blueberry Cheese Cake"></label>
          <label class="f"><span>Name on the cake (optional)</span><input name="cakeName" id="bk-cake" maxlength="120" placeholder="Happy Anniversary"></label>
          <label class="f"><span>Decoration you want (optional)</span><input name="decoration" id="bk-deco" maxlength="600" placeholder="Candles, balloons"></label>
          <label class="f f--wide"><span>Other remarks (optional)</span><textarea name="remarks" id="bk-rem" rows="2" maxlength="600"></textarea></label>
          <p class="form-msg f--wide" role="alert"></p>
          <button class="btn f--wide" type="submit"><span${ed('booking.button')}>${esc(b.button || 'Request booking')}</span>${ICON.arrow}</button>
        </form>
      </div></div></section>`;
  };

  R.story = (c) => {
    const s = c.story;
    return `<section id="story" class="story">
      ${pic(s.image, 'Inside ' + c.brand.name, 'story-pic')}
      <div class="story-body rv">
        ${s.script || PREVIEW ? `<p class="script"${ed('story.script')}>${esc(s.script)}</p>` : ''}
        <h2${ed('story.title')}>${esc(s.title)}</h2>
        <p${ed('story.text')}>${esc(s.text)}</p>
        ${s.side ? `<p class="script story-side"><span${ed('story.side')}>${esc(s.side)}</span> ${ICON.heart}</p>` : ''}
      </div></section>`;
  };

  /* Photos in one sliding row: the photo in the middle is full size and sharp, the ones near the edges smaller and softer. */
  function slider(group, photos, label) {
    S.groups[group] = photos;
    return `<div class="slider rv" data-group="${esc(group)}">
      <button type="button" class="sl-arrow sl-prev" data-act="sl-step" data-d="-1" aria-label="Previous photos">${ICON.left}</button>
      <div class="sl-track" tabindex="0" role="region" aria-label="${esc(label)}">${photos.map((ph, i) => `
        <button type="button" class="sl-item" data-act="zoom" data-group="${esc(group)}" data-i="${i}" aria-label="Open photo ${i + 1} of ${photos.length}${ph.cap ? `: ${esc(ph.cap)}` : ''}">
          ${pic(ph.src, ph.cap || label)}
          ${ph.cap || ph.tag ? `<span class="sl-cap">${ph.tag ? `<small>${esc(ph.tag)}</small>` : ''}${esc(ph.cap)}</span>` : ''}
        </button>`).join('')}
      </div>
      <button type="button" class="sl-arrow sl-next" data-act="sl-step" data-d="1" aria-label="More photos">${ICON.right}</button>
    </div>`;
  }
  R.gallery = (c) => {
    const g = c.gallery;
    const photos = (g.images || []).filter((im) => safeUrl(im.image)).map((im) => ({ src: im.image, cap: im.caption, tag: im.tag }));
    if (!photos.length) return '';
    return `<section id="gallery" class="sec"><div class="wrap">
      ${head(g, 'gallery')}
      </div>${slider('gallery', photos, 'Gallery')}</section>`;
  };
  // Guest moments: albums that show for a few days. The newest album comes first.
  function liveAlbums(c) {
    const today = BS.todayAD();
    return ((c.moments || {}).albums || []).filter((a) => {
      const start = /^\d{4}-\d{2}-\d{2}$/.test(a.date || '') ? a.date : today;
      const end = new Date(Date.parse(start) + Math.max(1, Number(a.days) || 1) * 864e5).toISOString().slice(0, 10);
      return start <= today && today < end && (a.photos || []).some((p) => safeUrl(p.image));
    }).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }
  R.moments = (c) => {
    const m = c.moments || {};
    const albums = liveAlbums(c);
    if (!albums.length) return '';
    if (!albums[S.album]) S.album = 0;
    const a = albums[S.album];
    const photos = (a.photos || []).filter((p) => safeUrl(p.image)).map((p, i) => ({ src: p.image, full: a.download ? (p.full || p.image) : '', cap: '', name: `Pick-Me-${String(i + 1).padStart(2, '0')}` }));
    return `<section id="moments" class="sec sec--tint"><div class="wrap">
      ${head(m, 'moments')}
      ${m.text ? `<p class="lede center moments-text"${ed('moments.text')}>${esc(m.text)}</p>` : ''}
      ${albums.length > 1 ? `<div class="albums" role="tablist" aria-label="Albums">${albums.map((x, i) => `<button type="button" role="tab" aria-selected="${i === S.album}" class="album${i === S.album ? ' is-on' : ''}" data-act="album" data-i="${i}">
        ${pic(x.photos[0].image, x.title, 'album-pic')}<span><strong>${esc(x.title)}</strong><small>${x.photos.length} photos</small></span></button>`).join('')}</div>` : `<p class="album-name"><strong>${esc(a.title)}</strong> · ${a.photos.length} photo${a.photos.length === 1 ? '' : 's'}</p>`}
      </div>
      ${slider('moments', photos, a.title)}
      <div class="wrap moments-foot">
        ${a.download ? `<a class="btn btn--ghost" href="/api/moments/${encodeURIComponent(a.id)}.zip" download>${ICON.download}<span>Download all ${a.photos.length} photos</span></a>` : ''}
        ${m.privacy ? `<p class="muted moments-privacy">${PREVIEW ? `<span${ed('moments.privacy')}>${esc(m.privacy)}</span>` : `<a href="${esc(waLink(c, 'Hello, please remove a photo of me from the Guest moments album: '))}" target="_blank" rel="noopener">${esc(m.privacy)}</a>`}</p>` : ''}
      </div></section>`;
  };

  const stars = (n) => `<span class="stars" role="img" aria-label="${n} out of 5 stars">${ICON.star.repeat(n)}</span>`;
  const monthYear = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }); };
  // Google reviews chosen by the owner (Admin > Reviews): blocks separated by an empty line, the first line of
  // a block is the guest's name, the rest is the review, word for word.
  function googleQuotes() {
    return String((S.c.reviews || {}).googleQuotes || '').replace(/\r/g, '').split(/\n\s*\n/).map((b) => {
      const lines = b.trim().split('\n');
      return { name: (lines.shift() || '').trim(), text: lines.join(' ').trim() };
    }).filter((q) => q.name && q.text).slice(0, 12);
  }
  function reviewList() {
    const g = googleQuotes();
    if (!S.reviews.length && !g.length) return '<p class="muted center">Be the first to leave a review.</p>';
    return `<div class="revs">${g.map((q) => `<figure class="rev rev--google">
      <div class="rev-top">${stars(5)}<small>${ICON.google}Google review</small></div>
      <blockquote>${esc(q.text)}</blockquote>
      <figcaption>${esc(q.name)}</figcaption>
    </figure>`).join('')}${S.reviews.map((r) => `<figure class="rev">
      <div class="rev-top">${stars(r.rating)}<small>${r.source === 'google' ? 'Google review' : 'Cafe guest'}</small></div>
      <blockquote>${esc(r.text)}</blockquote>
      ${r.favorite ? `<p class="rev-fav">Tried: ${esc(r.favorite)}</p>` : ''}
      <figcaption>${esc(r.name)}<small>${monthYear(r.createdAt)}</small></figcaption>
    </figure>`).join('')}</div>`;
  }
  R.reviews = (c) => {
    const r = c.reviews;
    const sum = r.rating ? `<span class="rev-sum"><strong>${esc(r.rating)}</strong>${stars(5)}${r.count ? `<small>${esc(r.count)} Google reviews</small>` : ''}</span>` : '';
    return `<section id="reviews" class="sec sec--tint"><div class="wrap">
      ${head(r, 'reviews', sum)}
      <div id="review-list" class="rv">${reviewList()}</div>
      <div class="row row--center rv">
        ${googleReviewUrl() ? `<a class="btn btn--ghost btn--google" href="${esc(googleReviewUrl())}" target="_blank" rel="noopener">${ICON.google}<span${ed('reviews.googleButton')}>${esc(r.googleButton || 'Review us on Google')}</span></a>` : ''}
        ${safeUrl(c.visit.mapLink) ? `<a class="btn btn--ghost" href="${esc(safeUrl(c.visit.mapLink))}" target="_blank" rel="noopener"><span>${googleQuotes().length ? 'See all our reviews on Google' : 'See us on Google Maps'}</span>${ICON.arrow}</a>` : ''}
      </div>
      <details class="review-box rv">
        <summary class="btn"><span${ed('reviews.formTitle')}>${esc(r.formTitle || 'Leave a review')}</span></summary>
        <form class="form" data-form="review" novalidate>
          <label class="f"><span>Your name (optional)</span><input name="name" id="rv-name" maxlength="60"></label>
          <fieldset class="f rate"><legend>Your rating</legend>
            ${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="rating" id="rv-s${n}" value="${n}"${n === 5 ? ' checked' : ''}><label for="rv-s${n}" aria-label="${n} stars">${ICON.star}</label>`).join('')}
          </fieldset>
          <label class="f f--wide"><span>What did you try? (optional)</span><input name="favorite" id="rv-fav" maxlength="100" placeholder="Blueberry Cheese Cake and Iced Latte"></label>
          <label class="f f--wide"><span>Your review</span><textarea name="text" id="rv-text" rows="3" maxlength="800" required></textarea></label>
          <p class="form-msg f--wide" role="alert"></p>
          <button class="btn f--wide" type="submit"><span>Send review</span>${ICON.arrow}</button>
        </form>
      </details>
    </div></section>`;
  };

  R.visit = (c) => {
    const v = c.visit;
    const embed = /^https:\/\/(www\.)?google\.com\/maps/.test(v.mapEmbed || '') ? v.mapEmbed : '';
    return `<section id="visit" class="sec"><div class="wrap">
      ${head(v, 'visit')}
      <div class="visit">
        <div class="visit-left"><div class="map rv">${embed ? `<iframe src="${esc(embed)}" title="Map showing ${esc(c.brand.name)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>` : '<div class="pic pic--empty" data-alt="Add a Google Maps embed link in admin"></div>'}</div>${appCardHtml(c)}</div>
        <div class="visit-info rv">
          <ul class="facts">
            <li>${ICON.pin}<span${ed('brand.address')}>${esc(c.brand.address)}</span></li>
            <li>${ICON.clock}<span${ed('brand.hoursText')}>${esc(c.brand.hoursText)}</span></li>
            <li>${ICON.phone}<a href="tel:${esc(digits(c.brand.phone))}">${esc(c.brand.phone)}</a></li>
          </ul>
          <div class="row">
            <a class="btn" href="${esc(waLink(c, 'Hello ' + c.brand.name))}" target="_blank" rel="noopener">${ICON.whatsapp}<span>Chat on WhatsApp</span></a>
            ${safeUrl(v.mapLink) ? `<a class="btn btn--ghost" href="${esc(safeUrl(v.mapLink))}" target="_blank" rel="noopener"><span>Open in Google Maps</span>${ICON.arrow}</a>` : ''}
          </div>
          <form class="form form--solo" data-form="message" novalidate>
            <h3${ed('visit.messageTitle')}>${esc(v.messageTitle)}</h3>
            <p class="hint"${ed('visit.messageText')}>${esc(v.messageText)}</p>
            <label class="f"><span>Your name (optional)</span><input name="name" id="msg-name" maxlength="80"></label>
            <label class="f"><span>Phone (optional)</span><input name="phone" id="msg-phone" type="tel" inputmode="tel" maxlength="20" placeholder="98XXXXXXXX"></label>
            <label class="f"><span>Message</span><textarea name="text" id="msg-text" rows="3" maxlength="800" required></textarea></label>
            <p class="form-msg" role="alert"></p>
            <button class="btn" type="submit">${ICON.whatsapp}<span>Send on WhatsApp</span></button>
          </form>
        </div>
      </div></div></section>`;
  };

  function nav(c) {
    const links = c.sections.filter((s) => s.show !== false && s.nav !== false && R[s.id] && s.id !== 'hero')
      .map((s) => { const href = hrefFor(c, s.id); const here = s.id in PAGEABLE && `/${PAGE}` === PAGEABLE[s.id]; return `<a href="${esc(href)}"${here ? ' aria-current="page"' : ''}>${esc(s.label)}</a>`; }).join('');
    return `<header class="nav" id="top"><div class="nav-in">
      <a class="brand" href="${PAGE === 'home' ? '#hero' : '/'}" aria-label="${esc(c.brand.name)}, home">${logo(c)}<span${ed('brand.name')}>${esc(c.brand.name)}</span></a>
      <nav class="nav-links" id="nav-links" aria-label="Sections">${links}</nav>
      <div class="nav-right">
        <button type="button" class="help-btn" data-act="cafechat" aria-label="Help (Chat with us)">${ICON.chat}<span>Help (Chat with us)</span></button>
        <button type="button" class="acct-btn" data-act="account" aria-label="Your orders, points and settings">${ICON.user}</button>
        <button type="button" class="cart-btn" data-act="cart" aria-label="Open cart">${ICON.bag}<span class="cart-sum"></span><span class="cart-count" hidden>0</span></button>
        <button type="button" class="nav-toggle" data-act="nav" aria-label="Open menu" aria-expanded="false" aria-controls="nav-links">${ICON.menu}</button>
      </div></div>
      ${closure(c) ? `<p class="closed-bar"><strong${ed('closure.title')}>${esc(c.closure.title)}</strong> <span${ed('closure.text')}>${esc(c.closure.text)}</span></p>` : ''}
      ${TABLE && !PREVIEW ? `<p class="table-bar">${ICON.bag}<span>Table ${esc(TABLE)}: add what you like from the menu, then tap the bag to send your order. Pay at the counter when you are done.</span>${pageSections(c).some((x) => x.id === 'menu') ? '' : `<a href="${esc(hrefFor(c, 'menu'))}">Open the menu</a>`}</p>${tableHelpHtml(c)}` : ''}</header>`;
  }
  const SOCIAL_NAMES = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube', maps: 'Google Maps', viber: 'Viber', website: 'Website', link: 'Link' };
  function footer(c) {
    const bar = c.socialBar || {};
    const wa = bar.whatsapp !== false;
    const links = (c.social || []).filter((s) => s.show !== false && /^https?:\/\//i.test(s.url || ''));
    const icon = (s, cls) => `<a class="${cls} ${cls}--${esc(s.type)}" href="${esc(s.url)}" target="_blank" rel="noopener" aria-label="${esc(SOCIAL_NAMES[s.type] || s.type)}">${ICON[s.type] || ICON.link}</a>`;
    const waIcon = (cls) => `<a class="${cls} ${cls}--whatsapp" href="${esc(waLink(c, 'Hello ' + c.brand.name))}" target="_blank" rel="noopener" aria-label="WhatsApp">${ICON.whatsapp}</a>`;
    const soc = links.map((s) => icon(s, 'sl')).join('');
    return `<footer class="foot"><div class="wrap foot-in">
      <a class="brand brand--foot" href="${PAGE === 'home' ? '#hero' : '/'}">${logo(c)}<span>${esc(c.brand.name)}</span></a>
      <p>${ICON.pin}<span>${esc(c.brand.address)}</span></p>
      <p>${ICON.clock}<span>${esc(c.brand.hoursText)}</span></p>
      <div class="soc">${soc}${wa ? waIcon('sl') : ''}</div>
      </div>
      <p class="foot-line">${ICON.heart}<span${ed('footer.line')}>${esc(c.footer.line)}</span></p>
      ${c.footer.note ? `<p class="foot-note"${ed('footer.note')}>${esc(c.footer.note)}</p>` : ''}
      <p class="foot-links">${visible(c, 'school') ? `<a href="/school">${esc((c.school && c.school.title) || 'Barista School')}</a> · ` : ''}${jobOn(c) ? `<button type="button" class="link-btn foot-job" data-act="job">${esc(c.jobs.title || 'Work at Pick Me')}</button> · ` : ''}${appFootLinks(c)}<a href="/privacy">Privacy</a></p>
      <p class="foot-staff"><button type="button" class="lock-btn" data-act="lock" aria-label="Staff login: tap twice">${ICON.lock}</button></p>
    </footer>
    ${bar.show !== false && (links.length || wa) ? `<div class="float-bar">${links.map((s) => icon(s, 'fb')).join('')}${wa ? waIcon('fb') : ''}</div>` : ''}
    ${dock(c)}`;
  }
  // Phones: a bar along the bottom with the main actions and the order, always in reach of a thumb.
  function dock(c) {
    const link = (id, icon, label) => (visible(c, id) ? `<a class="dk" href="${esc(hrefFor(c, id))}">${ICON[icon]}<span>${label}</span></a>` : '');
    return `<nav class="dock" aria-label="Quick actions">
      ${link('menu', 'book', 'Menu')}${link('cake', 'cake', 'Cake')}${link('booking', 'calendar', 'Book')}
      <button type="button" class="dk" data-act="chat">${ICON.chat}<span>Chat</span></button>
      <button type="button" class="dk dk--order" data-act="cart" aria-label="Order">${ICON.bag}<span class="cart-count" hidden>0</span><span class="dk-text"><span class="dk-label">Order</span><b class="dk-total"></b></span></button>
    </nav>`;
  }
  // WhatsApp, a phone call and the social pages, in one sheet.
  function chatHtml() {
    const c = S.c;
    const links = (c.social || []).filter((x) => x.show !== false && /^https?:\/\//i.test(x.url || ''));
    return `<div class="shade" data-act="close"></div>
      <div class="modal modal--sheet" role="dialog" aria-label="Contact us">
        <header><h2>Talk to us</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${ICON.x}</button></header>
        <div class="chat-list">
          <button type="button" class="chat-row" data-act="cafechat">${ICON.chat}<span><strong>Help (Chat with us)</strong><small>Cafe usually replies in a few minutes</small></span></button>
          <a class="chat-row chat-row--whatsapp" href="${esc(waLink(c, 'Hello ' + c.brand.name))}" target="_blank" rel="noopener">${ICON.whatsapp}<span><strong>WhatsApp</strong><small>${esc(c.brand.phone)}</small></span></a>
          <a class="chat-row" href="tel:${esc(digits(c.brand.phone))}">${ICON.phone}<span><strong>Call us</strong><small>${esc(c.brand.hoursText)}</small></span></a>
          ${links.map((x) => `<a class="chat-row chat-row--${esc(x.type)}" href="${esc(x.url)}" target="_blank" rel="noopener">${ICON[x.type] || ICON.link}<span><strong>${esc(SOCIAL_NAMES[x.type] || x.type)}</strong></span></a>`).join('')}
        </div>
      </div>`;
  }
  const googleReviewUrl = () => safeUrl((S.c.reviews || {}).googleLink) || safeUrl(S.c.visit.mapLink);
  // After someone orders, ask for a Google review once they have had time to enjoy it (the same ask for everyone).
  function reviewLater() {
    clearTimeout(reviewLater.t);
    let last = null;
    let asked = 0;
    try { last = JSON.parse(localStorage.getItem('pm_last_order') || 'null'); asked = Number(localStorage.getItem('pm_review_asked')) || 0; } catch (e) { return; }
    if (!last || !last.at || PREVIEW || !googleReviewUrl() || asked > last.at) return;
    const age = Date.now() - last.at;
    const wait = 25 * 60e3;
    if (age > 14 * 864e5) return;
    if (age < wait) { reviewLater.t = setTimeout(reviewLater, wait - age + 1000); return; }
    showGoogleAsk();
  }
  // Also shown as soon as the guest's order is marked done (version 11).
  function showGoogleAsk() {
    let asked = 0;
    try { asked = Number(localStorage.getItem('pm_review_asked')) || 0; } catch (e) { return; }
    if (PREVIEW || !googleReviewUrl() || Date.now() - asked < 7 * 864e5 || $('#g-ask')) return;
    const r = S.c.reviews || {};
    const box = document.createElement('aside');
    box.id = 'g-ask';
    box.className = 'g-ask';
    box.setAttribute('aria-label', 'Review us on Google');
    box.innerHTML = `${ICON.google}<p>${esc(r.googleAsk || 'Enjoyed it? A Google review helps us a lot.')}</p>
      <a class="btn" href="${esc(googleReviewUrl())}" target="_blank" rel="noopener" data-act="review-later"><span>${esc(r.googleButton || 'Review us on Google')}</span></a>
      <button type="button" class="icon-btn" data-act="review-later" aria-label="Not now">${ICON.x}</button>`;
    document.body.appendChild(box);
  }

  /* ---------- render ---------- */
  let observer = null;
  function setInline() {
    document.documentElement.classList.toggle('inline', S.inline);
    $$('[data-edit]').forEach((el) => { if (S.inline) el.setAttribute('contenteditable', 'plaintext-only'); else el.removeAttribute('contenteditable'); });
  }
  function render() {
    const c = S.c;
    applyTheme(c.theme);
    applySizes(c.sizes);
    document.documentElement.classList.toggle('at-table', Boolean(TABLE && !PREVIEW));
    document.documentElement.classList.toggle('is-closed', Boolean(closure(c)));
    const y = window.scrollY;
    document.documentElement.dataset.page = PAGE;
    $('#app').innerHTML = nav(c) + `<main class="page page--${PAGE}">` + pageSections(c).map((s) => R[s.id](c)).join('') + '</main>' + footer(c);
    initSliders();
    if (window.PMPop) window.PMPop.mount($('#menu-panel'));
    $$('[data-bsp]', $('#app')).forEach((el) => BS.mount(el, { name: el.dataset.bsp, value: el.dataset.value }));
    saveCart();
    cakeTotal();
    if (PREVIEW) { setInline(); markLayout(); }
    if (observer) observer.disconnect();
    if (document.documentElement.classList.contains('anim') && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver((entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('in'); observer.unobserve(e.target); }
      }), { rootMargin: '0px 0px -8% 0px' });
      $$('.rv').forEach((el) => observer.observe(el));
    }
    startSlides();
    if (PREVIEW) window.scrollTo(0, y);
    schoolScroll();
    navHeight();
    applyXmas(c);
    heroGlass(c);
    motion(c);
  }
  // Scroll motion (owner, 17 Dec 2026, /js/motion.js + /css/motion.css): sections move with the scroll. Edit website >
  // Theme > "Scroll motion", or ?motion=1 / ?motion=0 to try it either way. Never with "Animations on" switched off,
  // reduced motion or in the admin preview (no html.anim); motion.js also skips Data saver and phones under 2 GB.
  function motion(c) {
    const q = location.search;
    // ?motion=1 / ?motion=0 is remembered for the visit, so the try-out link keeps working on the menu and other pages.
    let pick = /[?&]motion=1/.test(q) ? '1' : /[?&]motion=0/.test(q) ? '0' : null;
    try { if (pick) sessionStorage.setItem('pm_motion', pick); else pick = sessionStorage.getItem('pm_motion'); } catch (e) {}
    const on = document.documentElement.classList.contains('anim')
      && (pick === '1' || (pick !== '0' && (c.theme || {}).motion !== false));
    if (!on) { if (window.PMMotion) window.PMMotion.unmount(); return; }
    if (window.PMMotion) { window.PMMotion.mount(); return; }
    window.PMMotionWaiting = true;
    // First look at the top of the home page: the big name waits (at most 0.9 s) so motion.js can bring it in letter by letter.
    if (PAGE === 'home' && window.scrollY < 40 && !motion.waited) {
      motion.waited = true;
      document.documentElement.classList.add('mo-wait');
      setTimeout(() => document.documentElement.classList.remove('mo-wait'), 900);
    }
    if (!document.getElementById('motion-js')) {
      const v = window.PM_V || '';
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `/css/motion.css?v=${v}`; document.head.appendChild(l);
      // All in one go: they download side by side and still run in this order (async = false).
      const smooth = matchMedia('(pointer: fine) and (min-width: 1024px)').matches;
      ['/vendor/gsap/gsap.min.js', '/vendor/gsap/ScrollTrigger.min.js', '/vendor/gsap/SplitText.min.js', smooth && '/vendor/lenis/lenis.min.js', '/js/motion.js'].filter(Boolean).forEach((src) => {
        const sc = document.createElement('script'); sc.src = `${src}?v=${v}`; sc.async = false;
        if (src === '/js/motion.js') sc.id = 'motion-js';
        document.head.appendChild(sc);
      });
    }
  }
  // Liquid glass lens over the top photo (16 Dec 2026, /js/glass.js): Edit website > Home > "Liquid glass lens",
  // or ?glass=1 / ?glass=0 to try it either way. Only on the home page, with WebGL2, not with Data saver or on phones
  // with under 2 GB of memory; reduced motion gets one still lens.
  // A greeting on the home photo in place of the glass (owner, 29 Dec 2026: "in place of floating liquid glass, keep
  // happy new year 2027"). hero.greet: show, line (handwritten), big, until (last Nepal day; then the glass is back).
  function heroGreet(c, hero) {
    const g = (c.hero && c.hero.greet) || {};
    const media = hero && $('.hero-media', hero);
    if (!media || !g.show || !(g.line || g.big) || (/^\d{4}-\d{2}-\d{2}$/.test(g.until || '') && BS.todayAD() > g.until)) return false;
    const rays = (n, r1, r2) => Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), out = i % 2 ? r2 : r2 * .78;
      return `<line x1="${(x * r1).toFixed(1)}" y1="${(y * r1).toFixed(1)}" x2="${(x * out).toFixed(1)}" y2="${(y * out).toFixed(1)}" pathLength="1"/>`;
    }).join('');
    const burst = (k, n) => `<svg class="greet-burst greet-burst--${k}" viewBox="-50 -50 100 100" aria-hidden="true">${rays(n, 13, 46)}</svg>`;
    const box = document.createElement('div');
    box.className = 'greet';
    box.innerHTML = `${burst('a', 16)}${burst('b', 12)}${burst('c', 12)}<p>${g.line ? `<span class="greet-line">${esc(g.line)}</span> ` : ''}${g.big ? `<strong class="greet-big">${esc(g.big)}</strong>` : ''}</p>`;
    media.appendChild(box);
    return true;
  }
  function heroGlass(c) {
    const q = location.search;
    const hero = PAGE === 'home' ? $('#hero') : null;
    if (!/[?&]glass=1/.test(q) && heroGreet(c, hero)) { if (window.PMGlass) window.PMGlass.unmount(); return; }
    const mem = navigator.deviceMemory;
    const ok = hero && 'WebGL2RenderingContext' in window && !(navigator.connection && navigator.connection.saveData) && !(mem && mem < 2)
      && (/[?&]glass=1/.test(q) || (!/[?&]glass=0/.test(q) && c.hero && c.hero.glass === true));
    if (!ok) { if (window.PMGlass) window.PMGlass.unmount(); return; }
    // On the glass: the cafe's name, or while the Christmas look is on a Christmas line in red (owner, 16 Dec 2026).
    const h = c.hero || {};
    const xmas = Boolean(xmasLook(c));
    const name = xmas ? (h.glassXmas || 'Merry Christmas') : (h.glassText || (c.brand && c.brand.name) || 'Pick Me Cafe');
    if (window.PMGlass) { window.PMGlass.mount(hero, name, xmas); return; }
    window.PMGlassWaiting = [hero, name, xmas];
    if (!document.getElementById('glass-js')) {
      const sc = document.createElement('script'); sc.id = 'glass-js'; sc.src = `/js/glass.js?v=${window.PM_V || ''}`; sc.defer = true; document.head.appendChild(sc);
    }
  }
  // The top bar is taller when the closed notice or the table bar shows; the menu tabs stick just under it.
  function navHeight() {
    const n = $('.nav');
    if (n) document.documentElement.style.setProperty('--nav-h', n.offsetHeight + 'px');
  }
  window.addEventListener('resize', () => { clearTimeout(navHeight.t); navHeight.t = setTimeout(navHeight, 150); });
  function showSlide(i) {
    const slides = $$('.slide');
    if (!slides.length) return;
    S.slide = (i + slides.length) % slides.length;
    slides.forEach((s, n) => {
      s.classList.toggle('is-on', n === S.slide); s.setAttribute('aria-hidden', n !== S.slide);
      $$('button, a', s).forEach((b) => b.setAttribute('tabindex', n === S.slide ? '0' : '-1'));
    });
    $$('.dots button').forEach((d, n) => d.classList.toggle('is-on', n === S.slide));
    S.slideMs = 0;
    paintBar();
  }
  // The slideshow runs on a timer, so it also moves on phones with "reduce motion" or battery saver on.
  // It keeps going under the mouse. On phones it waits while a finger holds the photo,
  // and while the page is in the background.
  function paintBar() {
    const box = $('#events .slides');
    const bar = box && $('.slide-bar i', box);
    if (bar) bar.style.width = `${Math.min(100, (S.slideMs / slideLength(box)) * 100)}%`;
  }
  const slideLength = (box) => (parseFloat(box.style.getPropertyValue('--secs')) || 5) * 1000;
  function startSlides() {
    clearInterval(S.slideTimer);
    S.slideMs = 0;
    paintBar();
    const box = $('#events .slides');
    if (!box || Number(box.dataset.n) < 2) return;
    const step = 100;
    S.slideTimer = setInterval(() => {
      const b = $('#events .slides');
      if (!b) { clearInterval(S.slideTimer); return; }
      if (b.classList.contains('is-held') || document.hidden) return;
      S.slideMs += step;
      if (S.slideMs >= slideLength(b)) showSlide(S.slide + 1); else paintBar();
    }, step);
  }

  /* ---------- photo viewer: swipe or use the arrows; download when the album allows it ---------- */
  function lightboxHtml() {
    const { list, i } = S.lb;
    const ph = list[i];
    return `<div class="shade shade--dark" data-act="close"></div><figure class="zoom zoom--lb" role="dialog" aria-label="Photo ${i + 1} of ${list.length}">
      <img src="${esc(smallPic(ph.src, 1600))}" alt="${esc(ph.cap || 'Photo')}" id="lb-img">
      <figcaption>${ph.cap ? `<span>${esc(ph.cap)}</span>` : ''}${list.length > 1 ? `<small>${i + 1} / ${list.length}</small>` : ''}
        ${ph.full ? `<a class="btn btn--small" href="${esc(ph.full)}" download="${esc(ph.name || 'Pick-Me-photo')}">${ICON.download}<span>Download</span></a>` : ''}</figcaption>
      ${list.length > 1 ? `<button type="button" class="icon-btn lb-prev" data-act="lb-step" data-d="-1" aria-label="Previous photo">${ICON.left}</button>
      <button type="button" class="icon-btn lb-next" data-act="lb-step" data-d="1" aria-label="Next photo">${ICON.right}</button>` : ''}
      <button type="button" class="icon-btn lb-close" data-act="close" aria-label="Close photo">${ICON.x}</button></figure>`;
  }
  function openLightbox(list, i) { S.lb = { list, i: Math.max(0, Math.min(list.length - 1, i)) }; openLayer(lightboxHtml()); }
  function stepLightbox(d) {
    if (!S.lb || !$('.zoom--lb')) return;
    S.lb.i = (S.lb.i + d + S.lb.list.length) % S.lb.list.length;
    layer().innerHTML = lightboxHtml();
  }
  let swipeX = null;
  document.addEventListener('touchstart', (e) => { swipeX = e.target.closest && e.target.closest('.zoom--lb') ? e.touches[0].clientX : null; }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (swipeX == null) return;
    const dx = e.changedTouches[0].clientX - swipeX;
    swipeX = null;
    if (Math.abs(dx) > 50) stepLightbox(dx < 0 ? 1 : -1);
  });
  document.addEventListener('keydown', (e) => { if (!$('.zoom--lb')) return; if (e.key === 'ArrowRight') stepLightbox(1); if (e.key === 'ArrowLeft') stepLightbox(-1); });

  /* ---------- sliding photo rows ---------- */
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function paintSlider(track) {
    const mid = track.scrollLeft + track.clientWidth / 2;
    const half = Math.max(1, track.clientWidth / 2);
    const still = calm();
    $$('.sl-item', track).forEach((it) => {
      const d = Math.min(1, Math.abs(it.offsetLeft + it.offsetWidth / 2 - mid) / half);
      const e = d * d * (3 - 2 * d);
      it.style.setProperty('--s', still ? 1 : (1 - 0.14 * e).toFixed(3));
      it.style.setProperty('--o', still ? 1 : (1 - 0.42 * e).toFixed(3));
      it.style.setProperty('--b', still ? '0px' : `${(1.6 * e).toFixed(2)}px`);
      it.classList.toggle('is-mid', d < 0.2);
    });
    const sl = track.closest('.slider');
    sl.classList.toggle('at-start', track.scrollLeft < 4);
    sl.classList.toggle('at-end', track.scrollLeft + track.clientWidth > track.scrollWidth - 4);
  }
  function initSliders() {
    $$('.sl-track').forEach((track) => {
      if (track.dataset.ready) return;
      track.dataset.ready = '1';
      let raf = 0;
      const paint = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => paintSlider(track)); };
      track.addEventListener('scroll', paint, { passive: true });
      window.addEventListener('resize', paint);
      $$('img', track).forEach((im) => im.addEventListener('load', paint, { once: true }));
      paint();
      // Mouse: drag to slide. Wheel: slides sideways until the row ends, then the page scrolls on.
      let drag = null;
      track.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || e.button !== 0) return; drag = { x: e.clientX, left: track.scrollLeft, moved: false }; track.classList.add('is-drag'); });
      window.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 4) drag.moved = true; track.scrollLeft = drag.left - dx; });
      window.addEventListener('pointerup', () => {
        if (!drag) return;
        const moved = drag.moved;
        drag = null;
        track.classList.remove('is-drag');
        if (moved) { track.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); }, { capture: true, once: true }); snapNearest(track); }
      });
      track.addEventListener('wheel', (e) => {
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || S.layout) return;
        const atStart = track.scrollLeft <= 0 && e.deltaY < 0;
        const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1 && e.deltaY > 0;
        if (atStart || atEnd) return;
        e.preventDefault();
        track.scrollBy({ left: e.deltaY, behavior: 'auto' });
        clearTimeout(track.snapT);
        track.snapT = setTimeout(() => snapNearest(track), 160);
      }, { passive: false });
    });
  }
  function snapNearest(track) {
    const mid = track.scrollLeft + track.clientWidth / 2;
    let best = null;
    $$('.sl-item', track).forEach((it) => { const d = Math.abs(it.offsetLeft + it.offsetWidth / 2 - mid); if (!best || d < best.d) best = { d, it }; });
    if (best) track.scrollTo({ left: best.it.offsetLeft + best.it.offsetWidth / 2 - track.clientWidth / 2, behavior: calm() ? 'auto' : 'smooth' });
  }

  /* ---------- event page: photos, message and special menu ---------- */
  function openEvent(id) {
    const c = S.c;
    const i = (c.events.items || []).findIndex((e) => e.id === id);
    if (i < 0) return;
    const e = c.events.items[i];
    const items = (e.menu || []).map((it, ii) => (it.hidden ? '' : itemHtml(it, `events.items.${i}.menu.${ii}`, true))).join('');
    const shots = eventPhotos(e);
    const photos = shots.slice(1).map((p) => `<figure class="ev-photo">${deco(pic(p.image, p.caption || e.title, 'ev-pic'), siteBorder(c), 'deco--ev')}${p.caption || p.text ? `<figcaption>${p.caption ? `<b>${esc(p.caption)}</b>` : ''}${p.text ? `<small>${esc(p.text)}</small>` : ''}</figcaption>` : ''}</figure>`).join('');
    openLayer(`<div class="shade" data-act="close"></div>
      <div class="modal modal--event" role="dialog" aria-label="${esc(e.title)}">
        <button type="button" class="icon-btn ev-close" data-act="close" aria-label="Close">${ICON.x}</button>
        <div class="ev-hero">${shots[0] ? pic(shots[0].image, shots[0].caption || e.title, 'ev-hero-pic') : ''}
          <div class="ev-hero-text">${e.tag ? `<span class="tag">${esc(e.tag)}</span>` : ''}<h2>${esc(e.title)}</h2>${e.text ? `<p>${esc(e.text)}</p>` : ''}</div></div>
        ${e.message ? `<p class="ev-message">${esc(e.message)}</p>` : ''}
        ${photos ? `<div class="ev-photos">${photos}</div>` : ''}
        ${items ? `<h3 class="ev-h">${esc(e.menuTitle || 'Specials')}</h3><div class="menu-cards ev-menu">${items}</div>` : ''}
        <div class="row row--center ev-foot">
          ${items ? `<button type="button" class="btn" data-act="cart"><span>See my order</span>${ICON.arrow}</button>` : ''}
          ${PREVIEW ? '' : `<button type="button" class="btn btn--ghost" data-act="share" data-id="${esc(e.id)}">${ICON.share}<span>Share</span></button>`}
          ${safeUrl(e.link) ? `<a class="btn btn--ghost" href="${esc(e.link)}" data-act="close"><span>${esc(e.button || 'More')}</span>${ICON.arrow}</a>` : ''}
          <button type="button" class="btn btn--ghost" data-act="close"><span>Close</span></button>
        </div>
      </div>`);
  }
  // Staff and owner login, opened by tapping the little lock in the footer twice.
  // First a choice (Staff / counter or Admin), then the matching form: Admin asks for the password only.
  function openStaffLogin(kind) {
    const head = `<div class="shade" data-act="close"></div>
      <div class="modal modal--login" role="dialog" aria-label="Staff login">
        <button type="button" class="icon-btn ev-close" data-act="close" aria-label="Close">${ICON.x}</button>
        <span class="login-badge">${ICON.lock}</span>`;
    if (!kind) {
      openLayer(`${head}
        <h2>Who is signing in?</h2>
        <div class="login-pick">
          <button type="button" class="btn btn--ghost" data-act="loginkind" data-id="staff"><span>Staff / counter</span></button>
          <button type="button" class="btn btn--ghost" data-act="loginkind" data-id="admin"><span>Admin</span></button>
        </div>
      </div>`);
      return;
    }
    const staff = kind === 'staff';
    openLayer(`${head}
        <h2>${staff ? 'Staff / counter' : 'Admin'}</h2>
        <form data-form="login" class="login-form">
          ${staff ? '<label class="f"><span>Login ID</span><input name="username" required autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="40" autofocus></label>' : ''}
          <label class="f"><span>Password</span><input name="password" type="password" required autocomplete="current-password"${staff ? '' : ' autofocus'}></label>
          <label class="login-keep"><input type="checkbox" name="remember" checked><span>Keep me signed in on this device</span></label>
          <p class="form-msg" role="status"></p>
          <button type="submit" class="btn">${ICON.lock}<span>Log in</span></button>
          <button type="button" class="link-btn login-back" data-act="loginkind" data-id=""><span>Back</span></button>
        </form>
      </div>`);
  }
  function showClosedNotice() {
    const k = closure(S.c);
    if (!k || PREVIEW) return;
    try { if (sessionStorage.getItem('pm_closed_seen') === (k.title + k.text)) return; sessionStorage.setItem('pm_closed_seen', k.title + k.text); } catch (e) { /* no storage */ }
    openLayer(`<div class="shade" data-act="close"></div>
      <div class="modal modal--done modal--closed" role="dialog" aria-label="${esc(k.title)}">
        ${safeUrl(k.image) ? pic(k.image, k.title, 'closed-pic') : ''}
        <h2>${esc(k.title)}</h2><p>${esc(k.text)}</p>
        ${k.allowLater ? '<p class="hint">You can still order or book for a later day.</p>' : ''}
        <button type="button" class="btn" data-act="close"><span>Okay</span></button>
      </div>`);
  }

  /* ---------- cart drawer and checkout ---------- */
  const layer = () => $('#layer');
  /* The phone's Back button (26 Nov 2026). Every overlay (item options, your order, checkout, account, an event,
     photos, the payment QR, the delivery map) adds a step to the browser history, so Back closes it or goes one
     step back (checkout -> your order -> the page) instead of leaving the page for the home page. */
  const NAV = { stack: [], skip: 0 };
  function navPush(tag, undo) {
    NAV.stack.push({ tag, undo });
    try { history.pushState({ pm: NAV.stack.length }, ''); } catch (e) { /* very old browser */ }
  }
  const navTop = () => NAV.stack[NAV.stack.length - 1];
  // The page closed everything itself (Close, Escape, an order sent): take our steps out of the history again.
  function navDropAll() {
    const n = NAV.stack.length;
    NAV.stack = [];
    if (n) { NAV.skip += 1; history.go(-n); }
  }
  // A Back-like button inside an overlay: use the history step if there is one, so both stay in line.
  function navBack(tag) { const t = navTop(); if (t && (!tag || t.tag === tag)) { history.back(); return true; } return false; }
  window.addEventListener('popstate', (e) => {
    if (NAV.skip) { NAV.skip -= 1; return; }
    const t = NAV.stack.pop();
    if (t) { t.undo(); return; }
    // A step left over from before a reload (for example after the payment app): skip it.
    if (e.state && e.state.pm) history.back();
  });
  function closeLayerRaw() { if ($('form[data-form=checkout]', layer())) saveDraft(false); closeQrRaw(); if (typeof closeMapRaw === 'function') closeMapRaw(); layer().innerHTML = ''; document.body.classList.remove('lock'); }
  function closeLayer() { closeLayerRaw(); navDropAll(); }
  // opts.same: the same view drawn again (no history step). opts.back: how to draw the view Back returns to
  // (default: the view on screen now). opts.reset: a final screen (order sent): Back closes it.
  function openLayer(html, opts) {
    const o = opts || {};
    const t = $('#toast');
    if (t) t.classList.remove('is-on');
    const before = layer().innerHTML;
    const wasOpen = Boolean(before.trim());
    const acct = wasOpen && $('.modal--acct', layer()) ? A.view : null;
    if (wasOpen && $('form[data-form=checkout]', layer())) saveDraft(false);
    layer().innerHTML = html;
    document.body.classList.add('lock');
    if (!wasOpen) navPush('layer', closeLayerRaw);
    else if (o.reset) NAV.stack.forEach((x) => { if (x.tag !== 'layer') { x.tag = 'skip'; x.undo = () => history.back(); } });
    else if (!o.same) navPush('step', o.back || (acct ? () => openAccount(acct, { same: true }) : () => openLayer(before, { same: true })));
    const f = $('[autofocus], button, input', layer());
    if (f) f.focus();
  }
  const extrasLine = (l) => (l.extraNames && l.extraNames.length ? ` · ${l.extraNames.map(esc).join(', ')}` : '');
  // "Goes well with": items from the paired menu groups that are not in the cart yet.
  function upsellHtml(lines) {
    const u = S.c.upsell || {};
    if (u.show === false || !lines.length) return '';
    const have = new Set(lines.map((l) => l.group));
    const inCart = new Set(lines.map((l) => l.itemId));
    const want = [];
    for (const p of u.pairs || []) if (have.has(p.from) && !have.has(p.to) && !want.includes(p.to)) want.push(p.to);
    const picks = [];
    for (const gid of want) {
      const g = (S.c.menu.categories || []).find((x) => x.id === gid);
      if (!g || g.hidden) continue;
      const items = (g.items || []).filter((it) => !it.hidden && it.available !== false && !inCart.has(it.id) && servedNow(hoursOf(it, g)) && (it.prices || []).some((p) => !p.whole && Number(p.price) > 0));
      items.sort((a, b) => Number(Boolean(b.badge)) - Number(Boolean(a.badge)));
      for (const it of items.slice(0, 3)) if (picks.length < 4) picks.push(it);
    }
    if (!picks.length) return '';
    return `<section class="upsell" aria-label="${esc(u.title)}"><h3>${esc(u.title || 'Goes well with your order')}</h3><div class="up-row">${picks.map((it) => {
      const p = it.prices.find((x) => !x.whole && Number(x.price) > 0);
      return `<article class="up">${pic(it.image, it.name, 'up-pic')}<strong>${esc(it.name)}</strong>
        <button type="button" class="pchip" data-act="add" data-item="${esc(it.id)}" data-label="${esc(p.label || '')}" aria-label="Add ${esc(it.name)}, ${rs(p.price)}">${p.label ? `<span>${esc(p.label)}${p.note ? ` <em class="pnote">${esc(p.note)}</em>` : ''}</span>` : ''}<b>${rs(p.price)}</b><i aria-hidden="true">+</i></button></article>`;
    }).join('')}</div></section>`;
  }
  // Delivery is the only way to order and it costs more than the food: say how to make it worth it.
  function smallOrderHint(lines, total) {
    const fee = Number((S.c.payment || {}).deliveryFee) || 0;
    const ow = S.c.ordering || {};
    if (TABLE || ow.delivery === false || S.c.deliveryOff || ow.pickup !== false || ow.dinein !== false || lines.some((l) => l.whole) || total >= fee) return '';
    return `<p class="hint cart-tip">Add a cake slice. Delivery stays ${rs(fee)}.</p>`;
  }
  function cartHtml() {
    const lines = cartLines();
    const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
    return `<div class="shade" data-act="close"></div>
      <aside class="drawer" role="dialog" aria-label="Your order">
        <header><h2>Your order</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${ICON.x}</button></header>
        ${lines.length ? `<div class="drawer-scroll"><ul class="lines">${lines.map((l) => `<li>
            <div><strong>${esc(l.name)}</strong><small>${l.label ? esc(l.label) + ' · ' : ''}${rs(l.price)}${extrasLine(l)}</small></div>
            <div class="qty"><button type="button" data-act="qty" data-key="${esc(l.key)}" data-d="-1" aria-label="One less ${esc(l.name)}">−</button><span>${l.qty}</span><button type="button" data-act="qty" data-key="${esc(l.key)}" data-d="1" aria-label="One more ${esc(l.name)}">+</button></div>
            <b>${rs(l.price * l.qty)}</b></li>`).join('')}</ul>
          ${upsellHtml(lines)}</div>
          <footer><p class="sum"><span>Subtotal</span><b>${rs(total)}</b></p>
            <p class="hint">For delivery (inside Hetauda) a delivery charge of <b>${feeRule()}</b> is added.</p>
            ${smallOrderHint(lines, total)}
            <button type="button" class="btn" data-act="checkout"><span>Continue to order</span>${ICON.arrow}</button>
            <button type="button" class="btn btn--ghost" data-act="close"><span>Keep browsing</span></button></footer>`
        : `<p class="empty">Your order is empty. Add something from the menu.</p>
          <footer><a class="btn" href="${esc(hrefFor(S.c, 'menu'))}" data-act="close"><span>See the menu</span>${ICON.arrow}</a></footer>`}
      </aside>`;
  }
  // Extras for one item: tick what you like, choose how many, add.
  function openExtras(itemId, label, back) {
    const f = findPrice(itemId, label);
    if (!f) return;
    const opts = extrasOf(f.group, f.item.name, label);
    const base = Number(f.price.price);
    openLayer(`<div class="shade" data-act="close"></div>
      <div class="modal modal--sheet" role="dialog" aria-label="${esc(f.item.name)}">
        <header><h2>${esc(f.item.name)}</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${ICON.x}</button></header>
        <form class="xform" data-form="extras" data-item="${esc(itemId)}" data-label="${esc(label)}" data-back="${back ? 'cart' : ''}" novalidate>
          <p class="muted">${label ? esc(label) + (f.price.note ? ' (' + esc(f.price.note) + ')' : '') + ' · ' : ''}${rs(base)}</p>
          <fieldset class="xopts"><legend>${esc((S.c.extras || {}).title || 'Make it yours')} <small>(optional)</small></legend>
            ${opts.map((o) => `<label class="copt"><input type="checkbox" name="x" value="${esc(o.id)}" data-price="${Number(o.price) || 0}"><span><strong>${esc(o.name)}</strong></span><b>${Number(o.price) > 0 ? '+' + rs(o.price) : ''}</b></label>`).join('')}
          </fieldset>
          <div class="xfoot">
            <div class="qty"><button type="button" data-step="-1" aria-label="One less">−</button><span id="x-qty">1</span><button type="button" data-step="1" aria-label="One more">+</button></div>
            <button class="btn" type="submit"><span>Add</span><b id="x-total" data-base="${base}">${rs(base)}</b></button>
          </div>
          <p class="form-msg" role="alert"></p>
        </form>
      </div>`, back ? { back: () => openLayer(cartHtml(), { same: true }) } : undefined);
  }
  function extrasTotal() {
    const t = $('#x-total');
    if (!t) return;
    const qty = Number($('#x-qty').textContent) || 1;
    const add = $$('input[name=x]:checked', layer()).reduce((sum, el) => sum + Number(el.dataset.price || 0), 0);
    t.textContent = rs((Number(t.dataset.base) + add) * qty);
  }
  function sumHtml(type) {
    const lines = cartLines();
    const sub = lines.reduce((s, l) => s + l.price * l.qty, 0);
    const fee = type === 'delivery' ? feeNow() : 0;
    return `<ul class="lines lines--mini">${lines.map((l) => `<li><div><strong>${l.qty} × ${esc(l.name)}</strong>${l.label || l.extraNames.length ? `<small>${esc(l.label)}${l.label && l.extraNames.length ? ' · ' : ''}${l.extraNames.map(esc).join(', ')}</small>` : ''}</div><b>${rs(l.price * l.qty)}</b></li>`).join('')}
      ${lines.length > 1 || fee || S.coPts ? `<li class="sub"><div><strong>Subtotal</strong></div><b>${rs(sub)}</b></li>` : ''}
      ${fee ? `<li><div><strong>Delivery charge</strong></div><b>+${rs(fee)}</b></li>` : ''}
      ${welcomeNow(sub) ? `<li><div><strong>Friend's welcome</strong><small>first order</small></div><b>−${rs(welcomeNow(sub))}</b></li>` : ''}
      ${S.coPts ? `<li><div><strong>Points</strong></div><b>−${rs(S.coPts)}</b></li>` : ''}</ul>
      <p class="sum sum--big"><span>Total to pay</span><b id="co-total">${rs(Math.max(0, sub + fee - (S.coPts || 0) - welcomeNow(sub)))}</b></p>`;
  }
  // Version 16: Rs 100 off a referred account's first order (the server checks it again).
  function welcomeNow(sub) {
    try { return A.me && A.me.me && A.me.me.welcomeDue ? Math.min(A.me.me.welcomeDue, sub) : 0; } catch (e) { return 0; }
  }
  // The QR in checkout. A tap makes it fill the screen, with the steps and the amount under it.
  function qrHtml(method) {
    const p = S.c.payment[method] || {};
    return `${safeUrl(p.qr) ? `<button type="button" class="qr-btn" data-act="qrbig" data-id="${esc(method)}" aria-label="Show the ${esc(p.name)} QR code full screen"><img class="qr" src="${esc(safeUrl(p.qr))}" alt="${esc(p.name)} QR code"><span>Tap the QR to make it big</span></button>` : `<div class="qr qr--empty">The ${esc(p.name)} QR code has not been added yet.</div>`}
      ${p.account ? `<p class="hint">${esc(p.account)}</p>` : ''}`;
  }
  // Version 2.0.1: a payment switched off in admin (eSewa for now, owner 2 Dec 2026) is never named to customers.
  const payOn = (m) => Boolean(S.c && S.c.payment && S.c.payment[m] && S.c.payment[m].enabled !== false);
  const payApps = (first) => [...new Set([first, ...['esewa', 'fonepay'].filter(payOn).map((m) => S.c.payment[m].name || (m === 'esewa' ? 'eSewa' : 'Fonepay'))].filter(Boolean))].join(', ');
  const payTotal = () => { const t = $('#co-total'); return t ? t.textContent.trim() : ''; };
  const paySteps = (name, amount) => `<ol class="pay-steps">
      <li>Take a screenshot of this QR.</li>
      <li>Open ${esc(payApps(name))} or your bank app and scan the QR from your screenshot.</li>
      <li>Pay <b>${esc(amount)}</b>.</li>
      <li>Come back to this page with the payment screenshot and send your order.</li>
    </ol>
    <p class="pay-call">Whether you add the screenshot or not, we will call you on your phone number to confirm the payment.</p>`;
  function openQrFull(method) {
    const p = S.c.payment[method] || {};
    if (!safeUrl(p.qr)) return;
    closeQrRaw();
    const box = document.createElement('div');
    box.id = 'qr-full';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', `${p.name || 'Payment'} QR code`);
    box.innerHTML = `<div class="qrf-in">
        <p class="qrf-name">${esc(p.name || 'Pay')}${p.account ? ` · ${esc(p.account)}` : ''}</p>
        <img src="${esc(safeUrl(p.qr))}" alt="${esc(p.name)} QR code">
        <p class="qrf-amount">Amount to pay <b>${esc(payTotal())}</b></p>
        ${paySteps('', payTotal())}
        <button type="button" class="btn" data-act="qrclose"><span>Back to my order</span></button>
      </div>`;
    document.body.appendChild(box);
    navPush('qr', closeQrRaw);
    $('button', box).focus();
  }
  function closeQrRaw() { const b = $('#qr-full'); if (b) b.remove(); }
  function closeQrFull() { if (!navBack('qr')) closeQrRaw(); }
  // What the guest typed at checkout is kept for this visit, so it survives a trip to the payment app
  // (phones often reload the page on the way back).
  const DRAFT = 'pm_checkout';
  const DRAFT_KEYS = ['type', 'phone', 'name', 'address', 'tableNo', 'notes', 'method', 'txn', 'when', 'change'];
  function saveDraft(open) {
    const f = $('form[data-form=checkout]');
    try {
      if (!f) { if (open === false) sessionStorage.removeItem(DRAFT); return; }
      const d = { open: open !== false };
      for (const k of DRAFT_KEYS) { const el = f.elements[k]; if (el) d[k] = el.value; }
      for (const k of ['type', 'method', 'when']) { const on = $(`input[name=${k}]:checked`, f); if (on) d[k] = on.value; }
      sessionStorage.setItem(DRAFT, JSON.stringify(d));
    } catch (e) { /* no storage */ }
  }
  function readDraft() { try { return JSON.parse(sessionStorage.getItem(DRAFT) || 'null'); } catch (e) { return null; } }
  function dropDraft() { try { sessionStorage.removeItem(DRAFT); } catch (e) { /* no storage */ } }
  function restoreDraft(d) {
    const f = $('form[data-form=checkout]');
    if (!f || !d) return;
    for (const k of ['type', 'when', 'method']) {
      const el = d[k] && $(`input[name=${k}][value="${String(d[k]).replace(/"/g, '')}"]`, f);
      if (el && !el.checked) { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); }
    }
    for (const k of ['phone', 'name', 'address', 'tableNo', 'notes', 'txn', 'change']) { const el = f.elements[k]; if (el && d[k] && !(k === 'tableNo' && TABLE)) el.value = d[k]; }
  }
  function checkoutHtml() {
    const c = S.c;
    const lines = cartLines();
    const hasWhole = lines.some((l) => l.whole);
    const pre = S.preset || {};
    // Every order starts as: at the cafe, now, pay later (a cake pre-order keeps its own choices).
    // 28 Nov 2026: "At the cafe" is preselected only for table-QR guests and for guests whose phone says they are at the cafe.
    // Anyone else (or when the location is not known) chooses At the cafe, Pickup or Delivery themselves.
    // 13 Dec 2026 (owner): admin chooses the ways of ordering online (c.ordering). A table-QR guest can always order
    // to their table and a whole cake can always be picked up. With one way left, it is chosen and the choice hidden.
    const ow = c.ordering || {};
    const ways = ['dinein', 'pickup', 'delivery'].filter((t) => (t === 'dinein' && TABLE) || (t === 'pickup' && hasWhole) || (ow[t] !== false && !(t === 'delivery' && c.deliveryOff && (ow.dinein !== false || ow.pickup !== false || hasWhole || TABLE))));
    let type = TABLE ? 'dinein' : (pre.type || (S.near === true ? 'dinein' : ''));
    if (type === 'delivery' && S.c.deliveryOff) type = '';
    if (type && !ways.includes(type)) type = '';
    if (ways.length === 1) type = ways[0];
    const oneWay = ways.length === 1;
    const wayRadio = (t, label) => (ways.includes(t) ? `<input type="radio" name="type" id="co-${t}" value="${t}"${type === t ? ' checked' : ''}><label for="co-${t}"${t === 'delivery' ? ' id="co-delivery-l"' : ''}>${label}</label>` : '');
    // Version 25: while the cafe is closed there is no "Now"; the next time we can take is chosen and said at the top.
    const shut = !hasWhole && !isOpen(c);
    const later = hasWhole || (!TABLE && pre.when === 'later') || shut;
    // A cake that comes from the cake form already has its words, occasion, day and time: they are shown, not asked again.
    const known = hasWhole && Boolean(pre.fromCake);
    const notice = Math.max(Number(c.cake.noticeHours) || 0, ...lines.map((l) => l.notice || 0));
    const wantsPhoto = lines.some((l) => l.photo);
    const earliest = nextSlot(c, hasWhole ? notice : 0.5);
    const slot = pre.date ? { date: pre.date, time: pre.time } : earliest;
    // A pay-now choice shows only when it is switched on AND its QR picture is uploaded (27 Nov 2026).
    // 9 Dec 2026: with Fonepay checkout on, "Pay now with Fonepay" is the QR with the amount, checked with Fonepay (no screenshot).
    const methods = ['esewa', 'fonepay'].filter((m) => c.payment[m] && c.payment[m].enabled !== false && safeUrl(c.payment[m].qr) && !(m === 'fonepay' && S.fpOn));
    const phoneNeeded = true; // 13 Dec 2026: every online order leaves a phone number
    return `<div class="shade" data-act="close"></div>
      <div class="modal" role="dialog" aria-label="Your order">
        <header><h2>Your order</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${ICON.x}</button></header>
        <form class="form" data-form="checkout" novalidate>
          ${shut ? `<div class="co-shut f--wide">${ICON.clock}<div><p>We are closed ${closure(c) ? 'today' : 'now'}. Your order will come <b data-slot>${slotText(slot.date, slot.time)}</b>.</p><button type="button" class="link-btn" data-act="co-change">Change time</button></div></div>` : ''}
          <div class="f--wide" id="co-sum">${sumHtml(type)}</div>
          <fieldset class="f f--wide seg" id="co-type"${oneWay ? ' hidden' : ''}><legend>How would you like it?</legend>
            ${wayRadio('dinein', 'At the cafe')}${wayRadio('pickup', 'Pickup')}${wayRadio('delivery', `Delivery +${rs(feeNow())}`)}
          </fieldset>
          ${oneWay ? `<p class="co-way f--wide">${ICON.pin}<span>${{ dinein: TABLE ? `At the cafe · table ${esc(TABLE)}` : 'At the cafe', pickup: 'Pickup from the cafe', delivery: `Delivery in Hetauda · +${rs(feeNow())}` }[type]}</span></p>` : ''}
          <p class="field-err f--wide" id="co-type-err" role="alert" hidden>Please choose one: ${ways.map((t) => ({ dinein: 'At the cafe', pickup: 'Pickup', delivery: 'Delivery' }[t])).join(', ')}.</p>
          ${c.deliveryOff && ways.includes('delivery') ? '<p class="hint f--wide">Delivery is not available right now. Please call us or try again later.</p>' : c.deliveryOff && ow.delivery !== false ? '<p class="hint f--wide">Delivery is not available right now.</p>' : ''}
          <p class="deliv-note f--wide" id="co-deliv-note" hidden></p>
          <label class="f" id="co-table"${type === 'dinein' ? '' : ' hidden'}><span>${TABLE ? 'Table number <small>(from the QR on your table)</small>' : 'Table number (optional)'}</span>${TABLE ? `<input name="tableNo" id="co-tableno" maxlength="20" value="${esc(TABLE)}" inputmode="numeric" class="is-table">` : `<select name="tableNo" id="co-tableno"><option value="">Choose your table</option>${Array.from({ length: Number(c.tables) || 5 }, (_, i) => `<option value="${i + 1}">Table ${i + 1}</option>`).join('')}</select>`}</label>
          <label class="f"><span id="co-phone-label">${phoneNeeded ? 'Phone' : 'Phone (optional)'}</span><input name="phone" id="co-phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="20" placeholder="98XXXXXXXX"${phoneNeeded ? ' required' : ''}></label>
          <label class="f"><span>Your name (optional)</span><input name="name" id="co-name" autocomplete="name" maxlength="80"></label>
          <details class="co-else f--wide"><summary>Ordering for someone else?</summary><p class="hint">Write the name and phone of the person who gets the order. You can also order from abroad this way.</p></details>
          <label class="f f--wide" id="co-addr"${type === 'delivery' ? '' : ' hidden'}><span>Delivery address${FEATURE('mapPin') ? ', or pin it on the map (one is needed)' : ''}</span><textarea name="address" id="co-address" rows="2" maxlength="300" placeholder="Tole, landmark, ward" aria-describedby="co-addr-err"></textarea><span class="field-err" id="co-addr-err" role="alert" hidden>Please write your delivery address${FEATURE('mapPin') ? ', or pin it on the map. One of the two is needed' : ''}.</span></label>
          <div class="f f--wide" id="co-pin-wrap"${type === 'delivery' ? '' : ' hidden'}><p class="deliv-fee">${ICON.pin}<span><b id="co-fee-rule">Delivery charge ${feeRule()}</b>, added to your total. ${esc(c.payment.deliveryNote || 'Inside Hetauda only.')}</span></p><div id="co-pin"></div></div>
          ${known ? `<div class="co-cake f--wide">${ICON.cake}<div><p><b>Cake for <span data-slot>${slotText(slot.date, slot.time)}</span></b>${[pre.cakeMessage && `“${esc(pre.cakeMessage)}”`, esc(pre.occasion || '')].filter(Boolean).map((v) => `<br>${v}`).join('')}</p><button type="button" class="link-btn" data-act="co-change">Change</button></div></div>` : ''}
          <fieldset class="f f--wide seg"${hasWhole || shut ? ' hidden' : ''}><legend>When?</legend>
            ${hasWhole || shut ? '' : `<input type="radio" name="when" id="co-now" value="now"${later ? '' : ' checked'}><label for="co-now">Now</label>`}
            <input type="radio" name="when" id="co-later" value="later"${later ? ' checked' : ''}><label for="co-later">Later</label>
          </fieldset>
          <div class="f--wide grid2" id="co-when"${later && !shut && !known ? '' : ' hidden'}>
            <div class="f"><span>Date</span><div data-bsp="date" data-value="${slot.date}"></div></div>
            <label class="f"><span>Time</span><select name="time" id="co-time"${minAttr(earliest)}>${timeOptions(c, slot.time, earliest, slot.date)}</select></label>
            ${hasWhole ? `<p class="hint f--wide">This cake needs at least ${notice} hours notice.</p>` : (shut ? `<p class="hint f--wide">Open ${esc(c.brand.hoursText)}.</p>` : '')}
          </div>
          ${hasWhole ? `<div class="f--wide grid2" id="co-cakebox"${known ? ' hidden' : ''}><label class="f"><span>Name or message on the cake (optional)</span><input name="cakeMessage" id="co-cake" maxlength="120" value="${esc(pre.cakeMessage || '')}"></label>
            <label class="f"><span>Occasion (optional)</span><input name="occasion" id="co-occasion" maxlength="80" value="${esc(pre.occasion || '')}"></label></div>
            ${(pre.refPhoto || S.cakePhoto) && !wantsPhoto ? '<p class="hint f--wide pin-set" id="co-ref-done">✓ Your cake photo is added. We will make one like it. <button type="button" class="link-btn" data-act="cake-photo-clear">Remove</button></p>' : ''}
            <label class="f f--wide"${(known || pre.refPhoto || S.cakePhoto) && !wantsPhoto ? ' hidden' : ''}><span>${wantsPhoto ? 'Photo to print on the cake' : 'Photo of a cake you like (downloaded or made with AI), optional: we make one like it'}</span><input type="file" name="ref" id="co-ref" accept="image/png,image/jpeg,image/webp"></label>` : ''}
          <label class="f f--wide"><span>Notes for us (optional)</span><textarea name="notes" id="co-notes" rows="2" maxlength="500" placeholder="Less sugar, extra ice"></textarea></label>
          <div class="f--wide" id="co-points"></div>
          <fieldset class="f f--wide seg"><legend>Payment</legend>
            <input type="radio" name="method" id="co-later-pay" value="later" checked><label for="co-later-pay">Pay later</label>
            <input type="radio" name="method" id="co-cod" value="cod" hidden><label for="co-cod" hidden>Pay on delivery (cash or QR)</label>
            ${S.fpOn ? '<input type="radio" name="method" id="co-fpapi" value="fonepayapi"><label for="co-fpapi">Pay now with Fonepay</label>' : ''}
            ${methods.map((m) => `<input type="radio" name="method" id="co-${m}" value="${m}"><label for="co-${m}">Pay now with ${esc(c.payment[m].name)}</label>`).join('')}
          </fieldset>
          <label class="f" id="co-change" hidden><span>Bring change for (optional)</span><select name="change" id="co-change-sel"><option value="0">No change needed</option><option value="500">A Rs. 500 note</option><option value="1000">A Rs. 1000 note</option></select></label>
          <p class="hint f--wide" id="co-later-note">Pay at the counter, or when your order arrives.</p>
          <div class="f--wide pay" id="co-pay" hidden>
            <div id="co-qr"></div>
            <div><div id="co-steps"></div>
              <label class="f"><span>Payment screenshot</span><input type="file" name="proof" id="co-proof" accept="image/png,image/jpeg,image/webp"></label>
              <label class="f"><span>Or the transaction code (optional)</span><input name="txn" id="co-txn" maxlength="60" placeholder="e.g. 000ABC9"></label></div>
          </div>
          <p class="form-msg f--wide" role="alert"></p>
          <button class="btn f--wide" type="submit"><span id="co-send">Send order</span>${ICON.arrow}</button>
        </form>
      </div>`;
  }
  const CAFE_NEAR_M = 400;
  function metresBetween(a, b, c, d) {
    const r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r;
    const h = Math.sin(x / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) ** 2;
    return 12742000 * Math.asin(Math.sqrt(h));
  }
  // Is this phone at the cafe? Asked once per visit; no answer (denied, no GPS) means "not known".
  function locateGuest() {
    const seo = S.c.seo || {};
    if (!(Number(seo.lat) && Number(seo.lng)) || !navigator.geolocation) return Promise.resolve(null);
    return new Promise((done) => {
      try {
        navigator.geolocation.getCurrentPosition((p) => done(metresBetween(p.coords.latitude, p.coords.longitude, Number(seo.lat), Number(seo.lng))), () => done(null), { enableHighAccuracy: false, timeout: 8000, maximumAge: 120000 });
      } catch (e) { done(null); }
    });
  }
  // The day and time the order is for, in the line at the top and on the button.
  function paintSlot() {
    const f = $('form[data-form=checkout]');
    if (!f) return;
    const later = ($('input[name=when]:checked', f) || {}).value === 'later';
    const text = later ? slotText((f.elements.date || {}).value, (f.elements.time || {}).value) : '';
    $$('[data-slot]', f).forEach((el) => { el.textContent = text || 'at the time you choose'; });
    const b = $('#co-send');
    if (b) b.textContent = text ? `Send order for ${text}` : 'Send order';
  }
  document.addEventListener('bs-change', (e) => { if (e.target.closest && e.target.closest('form[data-form=checkout]')) setTimeout(paintSlot, 0); });
  function openCheckout() {
    if (!cartLines().length) return toast('Your cart is empty.');
    const fromCart = Boolean($('.drawer', layer()));
    openLayer(checkoutHtml(), fromCart ? { back: () => openLayer(cartHtml(), { same: true }) } : undefined);
    const pre = S.preset || {};
    $$('[data-bsp]', layer()).forEach((el) => BS.mount(el, { name: el.dataset.bsp, value: pre.date || el.dataset.value }));
    restoreDraft(readDraft());
    fillKnown();
    try { S.coLoc = S.coLoc || JSON.parse(sessionStorage.getItem('pm_pin') || 'null'); } catch (e) { /* no storage */ }
    paintPin();
    feePaint(); // version 2.0.1: a pin chosen before sets the delivery charge (Rs 150 / 250) from the start
    paintPay($('form[data-form=checkout]'));
    paintSlot();
    saveDraft(true);
    if (!TABLE && !pre.type && S.near === undefined && !PREVIEW) {
      S.near = null;
      locateGuest().then((m) => {
        S.near = m != null && m <= CAFE_NEAR_M;
        const form = $('form[data-form=checkout]');
        if (!S.near || !form || $('input[name=type]:checked', form)) return;
        const r = $('#co-dinein');
        if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
      });
    }
  }
  // Cancel your own order in the first minute; after that, call the cafe and staff cancel it (28 Nov 2026).
  const callLine = () => `<a href="tel:${esc(digits((S.c.brand || {}).phone))}">call the cafe</a>`;
  function cancelBoxHtml(id, key, left) {
    const until = Date.now() + Math.max(0, left) * 1000;
    const asking = A.cancelAsk === id;
    return `<div class="cancelbox${asking ? ' is-asking' : ''}" data-cancel-until="${until}" data-id="${esc(id)}" data-key="${esc(key)}">
      ${asking ? cancelAskHtml(id, key) : ''}<button type="button" class="btn btn--ghost btn--small" data-act="cancelorder" data-id="${esc(id)}" data-key="${esc(key)}"${asking ? ' hidden' : ''}><span>Cancel this order (<b class="cl">${Math.max(0, Math.ceil(left))}</b>s)</span></button>
      <small class="hint">You can cancel by yourself for 1 minute. After that, please ${callLine()} and our staff will help.</small></div>`;
  }
  const cancelAskHtml = (id, key) => `<div class="cancel-ask" role="group" aria-label="Cancel this order?"><b>Cancel this order?</b><div class="row"><button type="button" class="btn btn--small btn--bad" data-act="cancelyes" data-id="${esc(id)}" data-key="${esc(key)}"><span>Yes, cancel it</span></button><button type="button" class="btn btn--small btn--ghost" data-act="cancelkeep"><span>Keep my order</span></button></div></div>`;
  const lateHtml = () => `<p class="hint cancelbox cancelbox--late">To cancel this order, please ${callLine()} and our staff will help.</p>`;
  function tickCancel() {
    $$('[data-cancel-until]').forEach((el) => {
      const left = Math.ceil((Number(el.dataset.cancelUntil) - Date.now()) / 1000);
      if (left > 0) { const b = $('.cl', el); if (b) b.textContent = left; return; }
      el.outerHTML = lateHtml();
    });
  }
  setInterval(tickCancel, 1000);
  function doneHtml(title, lines, text, cancel) {
    return `<div class="shade" data-act="close"></div>
      <div class="modal modal--done" role="dialog" aria-label="${esc(title)}">
        <p class="script">Thank you</p><h2>${esc(title)}</h2>
        ${lines.filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join('')}
        ${cancel ? cancelBoxHtml(cancel.id, cancel.key, 60) : ''}
        ${myOrders().length && FEATURE('liveStatus') && !PREVIEW ? `<button type="button" class="btn" data-act="account" data-id="orders"><span>Follow my order</span>${ICON.arrow}</button>` : ''}
        ${text ? `<a class="btn btn--ghost" href="${esc(waLink(S.c, text))}" target="_blank" rel="noopener">${ICON.whatsapp}<span>Send it on WhatsApp too</span></a>` : ''}
        <button type="button" class="btn btn--ghost" data-act="close"><span>Close</span></button>
      </div>`;
  }

  /* ---------- forms ---------- */
  async function post(url, body, raw) {
    const r = await fetch(url, raw ? { method: 'POST', headers: { 'Content-Type': raw }, body } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    return data;
  }
  async function sendPicture(file) {
    if (!file) return '';
    const small = await shrink(file, 1400);
    if (small.size > 8 * 1024 * 1024) throw new Error('That picture is too large. Please use one under 8 MB.');
    return (await post('/api/proof', small, small.type || 'image/jpeg')).file;
  }
  /* Version 25: one order, one time. An order keeps its own id until it has gone through: when no answer comes (weak
   * internet) and the customer sends the same order again, the server answers with the first one instead of making two. */
  async function postOnce(url, body) {
    const print = JSON.stringify(Object.assign({}, body, { proof: '', refPhoto: '' }));
    let had = null;
    try { had = JSON.parse(sessionStorage.getItem('pm_once') || 'null'); } catch (e) { had = null; }
    had = had || S.once;
    if (!had || had.print !== print || Date.now() - had.at > 6 * 3600e3) had = { print, at: Date.now(), id: Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => n.toString(16).padStart(2, '0')).join('') };
    S.once = had;
    try { sessionStorage.setItem('pm_once', JSON.stringify(had)); } catch (e) { /* no storage */ }
    let res;
    try { res = await post(url, Object.assign({}, body, { once: had.id })); } catch (e) {
      if (e instanceof TypeError) throw new Error('No connection. Tap Send again; it will not order twice.');
      throw e;
    }
    S.once = null;
    try { sessionStorage.removeItem('pm_once'); } catch (e) { /* no storage */ }
    return res;
  }
  // Somebody who came through the ad's page (/welcome): the order is counted for it.
  const cameVia = () => { try { return sessionStorage.getItem('pm_from') === 'welcome' ? 'welcome' : ''; } catch (e) { return ''; } };
  const FORMS = {
    async login(d) {
      const r = await post('/api/auth/login', { username: (d.username || '').trim(), password: d.password || '', remember: Boolean(d.remember) });
      location.href = r.role === 'driver' ? '/driver' : r.role === 'staff' ? '/counter' : '/admin';
      return 'Signed in. Opening...';
    },
    extras(d, form) {
      const qty = Math.max(1, Math.min(50, Number($('#x-qty').textContent) || 1));
      const ids = $$('input[name=x]:checked', form).map((el) => el.value);
      addToCart(form.dataset.item, form.dataset.label, qty, false, ids);
      const f = findPrice(form.dataset.item, form.dataset.label);
      // Back to where the guest came from (your order, or an event), or close.
      if (!navBack('step')) closeLayer();
      toast(`${f ? f.item.name : 'Item'} added to your order`);
      bump();
    },
    cake(d, form) {
      if (!d.cakeId || d.size === undefined) throw new Error('Please choose a cake and a size.');
      if (!d.date || !d.time) throw new Error('Please choose a date and time.');
      const opts = $$('input[name=opt]:checked', form).map((el) => el.value);
      const addons = {};
      $$('[data-addon]', form).forEach((el) => { const n = Math.round(Number(el.value)); if (n >= 1) addons[el.dataset.addon] = Math.min(20, n); });
      addToCart(d.cakeId, d.size, Math.max(1, Math.min(20, Number(d.qty) || 1)), true, opts, addons);
      S.preset = { fromCake: true, when: 'later', type: 'pickup', date: d.date, time: d.time, cakeMessage: d.cakeMessage, occasion: d.occasion, refPhoto: S.cakePhoto || '' };
      openCheckout();
    },
    async booking(d, form) {
      if (!d.date || !d.time) throw new Error('Please choose a date and time.');
      const res = await postOnce('/api/bookings', { name: d.name, phone: d.phone, people: d.people, date: d.date, dateBs: d.dateBs, time: d.time, seating: d.seating, food: d.food, cakeName: d.cakeName, decoration: d.decoration, remarks: d.remarks });
      form.reset();
      render();
      openLayer(doneHtml('Booking request sent', [`Your booking number is ${res.id}.`, 'We will call or message you to confirm your table.'], res.text), { reset: true });
    },
    async review(d, form) {
      await post('/api/reviews', { name: d.name, rating: d.rating, favorite: d.favorite, text: d.text });
      form.reset();
      return S.c.reviews.thanks;
    },
    message(d, form) {
      if (!d.text) throw new Error('Please write your message.');
      // WhatsApp opens straight away so the browser does not block it; a copy is saved for the cafe too.
      const from = d.name ? `, this is ${d.name}${d.phone ? ` (${d.phone})` : ''}` : (d.phone ? ` (${d.phone})` : '');
      window.open(waLink(S.c, `Hello ${S.c.brand.name}${from}.\n${d.text}`), '_blank', 'noopener');
      post('/api/messages', { name: d.name, phone: d.phone, text: d.text }).catch(() => {});
      form.reset();
      return 'WhatsApp is opening with your message. Press send there.';
    },
    async classask(d, form) {
      const r = sendAsk('class', d, form);
      if (r.wa) { r.sent.catch(() => {}); form.reset(); return 'WhatsApp is opening with your question. Press send there.'; }
      await r.sent;
      form.reset();
      return 'Sent. We will call or message you soon.';
    },
    async job(d, form) {
      const r = sendAsk('job', d, form);
      if (r.wa) { r.sent.catch(() => {}); form.reset(); return 'WhatsApp is opening with your details. Press send there.'; }
      await r.sent;
      form.reset();
      return 'Thank you. We will call you if there is a place for you.';
    },
    async certcheck(d) {
      const no = String(d.no || '').trim();
      if (!no) throw new Error('Please type the certificate number.');
      const r = await fetch(`/api/school/certificate?no=${encodeURIComponent(no)}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Please try again.');
      return `✓ Certificate ${j.no} is real: ${[j.name, j.course, j.date].filter(Boolean).join(', ')}.`;
    },
    async checkout(d, form) {
      const fpApi = d.method === 'fonepayapi';
      const payNow = d.method && !['later', 'cod', 'fonepayapi'].includes(d.method);
      const file = payNow ? form.elements.proof.files[0] : null;
      if (!d.type) {
        // W10: say it where the choice is, mark the choices and bring them into view.
        const fs = $('#co-type', form); const er = $('#co-type-err', form);
        if (fs) { fs.classList.add('is-missing'); fs.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
        if (er) er.hidden = false;
        throw new Error('Please choose how you would like it: At the cafe, Pickup or Delivery.');
      }
      if (!String(d.phone || '').trim()) { const ph = $('#co-phone'); if (ph) ph.focus(); throw new Error('Please enter your phone number so we can reach you.'); }
      if (payNow && !String(d.phone || '').trim()) { const ph = $('#co-phone'); if (ph) ph.focus(); throw new Error('Please enter your phone number: we call you to confirm the payment.'); }
      if (fpApi && !String(d.phone || '').trim()) { const ph = $('#co-phone'); if (ph) ph.focus(); throw new Error('Please enter your phone number so we can reach you about your order.'); }
      if (d.when === 'later' && (!d.date || !d.time)) throw new Error('Please choose a date and time.');
      if (d.type === 'delivery' && !String(d.address || '').trim() && !(FEATURE('mapPin') && S.coLoc)) {
        const er = $('#co-addr-err'); const box = $('#co-address');
        if (er) er.hidden = false;
        if (box) { box.setAttribute('aria-invalid', 'true'); box.focus({ preventScroll: true }); box.closest('label').scrollIntoView({ block: 'center' }); }
        throw new Error(er ? er.textContent : 'Please write your delivery address.');
      }
      const cartSnapshot = cartLines();
      const proof = await sendPicture(file);
      const picked = form.elements.ref && form.elements.ref.files[0];
      const refPhoto = picked ? await sendPicture(picked) : ((S.preset && S.preset.refPhoto) || S.cakePhoto || '');
      const res = await postOnce('/api/orders', {
        via: cameVia(),
        name: d.name, phone: d.phone, type: d.type, address: d.address, tableNo: d.tableNo, fromTable: Boolean(TABLE), when: d.when, date: d.date, dateBs: d.dateBs, time: d.time,
        cakeMessage: d.cakeMessage, occasion: d.occasion, refPhoto, notes: d.notes, method: d.method, proof, txn: payNow ? d.txn : '',
        location: d.type === 'delivery' && S.coLoc ? S.coLoc : null, change: d.method === 'cod' ? Number(d.change) || 0 : 0,
        device: DEVICE, usePoints: form.elements.usePoints && form.elements.usePoints.checked ? Number(form.elements.usePoints.value) || 0 : 0,
        lines: cartLines().map((l) => ({ itemId: l.itemId, label: l.label, qty: l.qty, extras: l.extras, ...(l.addons ? { addons: l.addons } : {}) })),
      });
      // Fonepay: not an order yet. The cart stays until Fonepay confirms the payment (openFonepay -> orderDone).
      if (res.pay === 'fonepay') {
        const pend = { at: Date.now(), res: { id: res.id, key: res.key, total: res.total, points: res.points || null }, ref: res.fonepay.ref, d: { type: d.type, phone: d.phone, when: d.when, date: d.date, time: d.time }, items: cartSnapshot.reduce((n, l) => n + l.price * l.qty, 0), first: (cartSnapshot[0] || {}).name || '' };
        try { localStorage.setItem('pm_fp', JSON.stringify(pend)); } catch (e) { /* no storage */ }
        openFonepay(pend, res.fonepay);
        return;
      }
      orderDone(res, d, cartSnapshot.reduce((n, l) => n + l.price * l.qty, 0), (cartSnapshot[0] || {}).name || '', { payNow, sent: payNow && (proof || d.txn) });
    },
  };
  // An order is made: clear the cart, remember the order, say thank you. Also after a Fonepay payment is confirmed.
  function orderDone(res, d, items, first, how) {
    const payNow = how.payNow;
    S.cart = [];
    S.preset = null;
    saveCart();
    dropDraft();
    try { localStorage.setItem('pm_last_order', JSON.stringify({ id: res.id, at: Date.now(), item: first })); } catch (e) { /* no storage */ }
    rememberOrder(res);
    try { if (A.me && A.me.me) A.me.me.welcomeDue = 0; } catch (e) { /* not signed in */ }
    S.coLoc = null; S.cakePhoto = '';
    try { sessionStorage.removeItem('pm_pin'); } catch (e) { /* no storage */ }
    if (normPhone(d.phone)) store.set('pm_phone', normPhone(d.phone));
    S.coPts = 0;
    startLive();
    if (signedIn()) loadAccount();
    reviewLater();
    const atCafe = d.type === 'dinein';
    const L = LY();
    const earn = pointsOn() && normPhone(d.phone) ? Math.floor((items - ((res.points && res.points.used) || 0)) * (Number(L.percent) || 0) / 100 / (Number(L.rupeesPerPoint) || 1)) : 0;
    openLayer(doneHtml(atCafe ? 'Your order is in' : 'Order received', [
      d.when === 'later' && d.date && d.time ? `For ${slotText(d.date, d.time)}.` : '',
      `Your order number is ${res.id}. Total ${rs(res.total)}.`,
      res.points && res.points.asked && !res.points.used ? `Staff will take your ${res.points.asked} points off at the counter.` : '',
      earn > 0 ? `You get ${earn} points when it is done.` : '',
      how.paidFp ? `Paid ${rs(res.total)} with Fonepay ✓ (checked with Fonepay).` : how.payNow ? `We will call you on ${d.phone} to confirm your payment, then ${atCafe ? 'bring your order to you' : 'start your order'}.` : (atCafe ? (d.when === 'later' ? 'We will have it ready for you at the cafe.' : 'We are preparing it and will bring it to you.') : `We will call you if anything is unclear. ${d.type === 'delivery' ? 'Pay the rider at your door, in cash or by QR.' : d.type === 'pickup' ? 'Pay when you pick it up.' : 'You can pay later.'}`),
    ], atCafe ? '' : res.text, how.sent || how.paidFp ? null : { id: res.id, key: res.key }), { reset: true });
  }

  /* ---------- Fonepay checkout (9 Dec 2026) ----------
   * The order waits on the server until Fonepay itself confirms the payment; this sheet shows the QR with the amount
   * already in it, the bank apps on phones, a 10-minute clock, and asks the server every 3 s. Paid -> orderDone.
   * The pending payment is kept in localStorage (pm_fp), so coming back from the bank app (even in a new tab) opens it again. */
  const FP = { timer: 0, pend: null, v: null, banks: [], qr: '', choose: true, blob: null };
  const fpPending = () => { try { const p = JSON.parse(localStorage.getItem('pm_fp') || 'null'); return p && p.ref && p.res && Date.now() - (p.at || 0) < 2 * 3600e3 ? p : null; } catch (e) { return null; } };
  const fpSave = () => { try { localStorage.setItem('pm_fp', JSON.stringify(FP.pend)); } catch (e) { /* no storage */ } };
  const fpDrop = () => { try { localStorage.removeItem('pm_fp'); } catch (e) { /* no storage */ } };
  const onPhone = () => matchMedia('(pointer: coarse)').matches;
  function fpLeft() {
    const ms = Date.parse((FP.v || {}).expiresAt || 0) - Date.now();
    if (!(ms > 0)) return '0:00';
    const t = Math.ceil(ms / 1000);
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  }
  // The bank app's link with the payment in it: <scheme>://payment/?qrPayload=<QR> (Fonepay's rule). On Android an
  // intent link also names the app's package (Fonepay asks for it) and opens the bank's Play Store page when the app
  // is not on the phone.
  const isAndroid = /Android/i.test(navigator.userAgent);
  function fpBankLink(b) {
    const base = String(b.scheme || '').replace(/\/+$/, '');
    const m = base.match(/^([a-z][a-z0-9+.-]*):\/\/(.*)$/i);
    if (!m || !FP.qr) return '';
    const q = `/?qrPayload=${encodeURIComponent(FP.qr)}`;
    if (isAndroid && b.pkg && /^[a-z][\w.]+$/i.test(b.pkg)) {
      // Not on this phone: Chrome comes back to this page (not the Play Store), the payment screen opens again and
      // that bank is left out from then on (owner, 9 Dec 23:31: list only the apps on my phone).
      const back = `${location.origin}/?fpmiss=${encodeURIComponent(b.code || b.name)}`;
      return `intent://${m[2]}${q}#Intent;scheme=${m[1]};package=${b.pkg};S.browser_fallback_url=${encodeURIComponent(back)};end`;
    }
    return `${base}${q}`;
  }
  function fpHtml() {
    const v = FP.v || {};
    const p = FP.pend;
    const st = v.status || 'waiting';
    const over = ['expired', 'failed', 'cancelled'].includes(st);
    const banks = onPhone() && !over && st === 'waiting' ? FP.banks.filter(fpBankLink) : [];
    const phone = S.c.brand && S.c.brand.phone;
    return `<div class="shade"></div>
      <div class="modal modal--fp" role="dialog" aria-label="Pay with Fonepay" id="fp-modal">
        <p class="script">Pay with Fonepay</p>
        <h2 class="fp-amount">${rs(p.res.total)}</h2>
        <p class="fp-for">Order ${esc(p.res.id)} · it is sent to us once Fonepay confirms the payment</p>
        ${st === 'mismatch' ? `<p class="fp-state fp-state--bad" role="alert">Fonepay shows a different amount for this payment. Please call us${phone ? ` on ${esc(phone)}` : ''}: we will sort it out.</p>${phone ? `<a class="btn" href="tel:${esc(digits(phone))}"><span>Call the cafe</span></a>` : ''}`
        : st === 'paid' ? '<p class="fp-state" aria-live="polite">Paid ✓ Sending your order to the cafe…</p>'
        : over ? `<p class="fp-state fp-state--bad" role="alert">${st === 'failed' ? 'The payment did not go through.' : 'This QR has run out.'} If money did leave your account, your order is made as soon as Fonepay tells us.</p>
          <button type="button" class="btn" data-act="fp-again"><span>Make a new QR</span></button>
          <button type="button" class="btn btn--ghost" data-act="fp-instead"><span>${p.d.type === 'delivery' ? 'Pay the rider at the door instead' : p.d.type === 'pickup' ? 'Pay at pickup instead' : 'Pay at the counter instead'}</span></button>`
        : FP.choose && onPhone() ? fpChooser(banks, p)
        : `<p class="fp-state" id="fp-state" aria-live="polite"><span class="fp-dot" aria-hidden="true"></span>Waiting for your payment · <span id="fp-left">${fpLeft()}</span> left</p>
          ${banks.length ? `<p class="fp-h">Choose the app you pay with</p>
            ${banks.length > 8 ? '<input type="search" class="fp-find" id="fp-find" placeholder="Find your bank" aria-label="Find your bank" autocomplete="off">' : ''}
            <div class="fp-banks" id="fp-banks">${banks.map((b) => `<a class="fp-bank" href="${esc(fpBankLink(b))}" data-name="${esc(b.name.toLowerCase())}">${b.icon ? `<img src="${esc(b.icon)}" alt="" width="28" height="28" loading="lazy">` : '<span class="fp-ini" aria-hidden="true">' + esc(b.name.slice(0, 1)) + '</span>'}<span>${esc(b.name)}</span></a>`).join('')}</div>
            <p class="hint">The app opens with Pick Me Cafe and ${esc(rs(p.res.total))} already filled in: just confirm. Using ${payOn('esewa') ? 'eSewa, ' : ''}Khalti or another wallet? Save the QR below and scan it from your gallery in that app.</p>
            <p class="fp-h">Or scan this QR</p>` : ''}
          <div class="fp-qr"><img src="${esc(v.qrPng || '')}" alt="Fonepay QR for ${esc(rs(p.res.total))}" width="260" height="260"></div>
          ${banks.length ? '' : `<ol class="fp-steps"><li>Open any bank or wallet app that pays with Fonepay QR.</li><li>Scan this QR${onPhone() ? ' (take a screenshot and choose it from your gallery)' : ' with your phone'}. The amount is already filled in.</li><li>Pay. This page changes by itself once Fonepay confirms it.</li></ol>`}
          <a class="btn btn--ghost" href="${esc(v.qrPng || '')}" download="pick-me-fonepay-${esc(p.res.id)}.png"><span>Save the QR</span></a>
          <button type="button" class="link-btn" data-act="fp-instead">${p.d.type === 'delivery' ? 'Pay the rider at the door instead' : p.d.type === 'pickup' ? 'Pay at pickup instead' : 'Pay at the counter instead'}</button>`}
        <button type="button" class="btn btn--ghost" data-act="fp-close"><span>Close</span></button>
      </div>`;
  }
  /* Owner, 9 Dec 2026 23:20: "prompt the user to choose between apps as soon as the QR appears". On phones the pay
   * screen opens on this chooser: every bank app Fonepay lists (opens with the payment filled in), eSewa (it pays
   * Fonepay QR: the QR picture is saved, then eSewa opens to scan it from the gallery) and "Other app" (the phone's own
   * share menu with the QR picture, for Khalti and any other wallet). "Show the QR" goes to the QR. */
  const ESEWA_PKG = 'com.f1soft.esewa';
  const canShareFiles = () => { try { return Boolean(navigator.canShare && navigator.canShare({ files: [new File([new Blob(['x'], { type: 'image/png' })], 'q.png', { type: 'image/png' })] })); } catch (e) { return false; } };
  const fpMissing = () => { try { return JSON.parse(localStorage.getItem('pm_fpmiss') || '[]'); } catch (e) { return []; } };
  const fpMine = () => { try { return localStorage.getItem('pm_fpbank') || ''; } catch (e) { return ''; } };
  function fpChooser(all, p) {
    const share = canShareFiles();
    const miss = fpMissing();
    const mine = fpMine();
    const key = (b) => b.code || b.name;
    // The bank used last comes first; banks found missing on this phone are left out (until "Show all banks").
    let banks = FP.allBanks ? all.slice() : all.filter((b) => !miss.includes(key(b)));
    banks.sort((a, b) => (key(b) === mine) - (key(a) === mine));
    const hidden = all.length - banks.length;
    return `<p class="fp-state" id="fp-state" aria-live="polite"><span class="fp-dot" aria-hidden="true"></span>Waiting for your payment · <span id="fp-left">${fpLeft()}</span> left</p>
      <p class="fp-h">Pay ${esc(rs(p.res.total))} with</p>
      ${banks.length > 8 ? '<input type="search" class="fp-find" id="fp-find" placeholder="Find your bank" aria-label="Find your bank" autocomplete="off">' : ''}
      <div class="fp-banks" id="fp-banks">
        ${payOn('esewa') ? '<button type="button" class="fp-bank fp-bank--esewa" data-act="fp-esewa" data-name="esewa"><span class="fp-ini fp-ini--esewa" aria-hidden="true">e</span><span>eSewa</span></button>' : ''}
        ${banks.map((b) => `<a class="fp-bank${key(b) === mine ? ' fp-bank--mine' : ''}" href="${esc(fpBankLink(b))}" data-fpbank="${esc(key(b))}" data-name="${esc(b.name.toLowerCase())}">${b.icon ? `<img src="${esc(b.icon)}" alt="" width="28" height="28" loading="lazy">` : '<span class="fp-ini" aria-hidden="true">' + esc(b.name.slice(0, 1)) + '</span>'}<span>${esc(b.name)}</span></a>`).join('')}
        ${share ? '<button type="button" class="fp-bank" data-act="fp-share" data-name="other khalti wallet"><span class="fp-ini" aria-hidden="true">⋯</span><span>Other app (Khalti, any wallet)</span></button>' : ''}
      </div>
      ${hidden ? `<button type="button" class="link-btn" data-act="fp-allbanks">Show all banks (${hidden} not found on this phone)</button>` : ''}
      <p class="hint">A bank app opens with Pick Me Cafe and the amount filled in: just confirm. ${payOn('esewa') ? `eSewa${share ? ' and other apps' : ''}` : share ? 'Other apps' : 'Other wallets'}: the QR is saved to your phone, then scan it from your gallery in the app.</p>
      <button type="button" class="btn btn--ghost" data-act="fp-showqr"><span>Show the QR</span></button>
      <button type="button" class="link-btn" data-act="fp-instead">${p.d.type === 'delivery' ? 'Pay the rider at the door instead' : p.d.type === 'pickup' ? 'Pay at pickup instead' : 'Pay at the counter instead'}</button>`;
  }
  async function fpQrBlob() {
    if (FP.blob) return FP.blob;
    const r = await fetch((FP.v || {}).qrPng);
    FP.blob = await r.blob();
    return FP.blob;
  }
  function fpSaveQr(blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pick-me-cafe-fonepay-${FP.pend.res.id}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  // A bank icon that does not load is left out (the bank's name stays).
  const fpIcons = () => {
    $$('.fp-bank img', layer()).forEach((i) => { i.addEventListener('error', () => i.remove(), { once: true }); if (i.complete && !i.naturalWidth) i.remove(); });
    const f = $('#fp-find', layer());
    if (f) f.addEventListener('input', () => { const q = f.value.trim().toLowerCase(); $$('.fp-bank', layer()).forEach((a) => { a.hidden = Boolean(q) && !a.dataset.name.includes(q); }); });
  };
  function fpPaint() { const l = layer(); if (!$('#fp-modal', l)) return false; openLayer(fpHtml(), { same: true }); fpIcons(); return true; }
  function fpStop() { clearInterval(FP.timer); FP.timer = 0; }
  async function fpPoll() {
    if (!FP.pend) return fpStop();
    if (!$('#fp-modal', layer())) return fpStop();
    let v;
    try { const r = await fetch(`/api/pay/fonepay/${encodeURIComponent(FP.pend.ref)}?key=${encodeURIComponent(FP.pend.res.key)}`); if (!r.ok) return; v = await r.json(); } catch (e) { return; }
    const was = (FP.v || {}).status;
    FP.v = Object.assign({}, FP.v, v);
    if (v.status === 'paid' && v.committed) { fpFinish(); return; }
    if (v.status !== was) fpPaint();
    else { const t = $('#fp-left'); if (t) t.textContent = fpLeft(); }
  }
  function fpFinish() {
    fpStop();
    const p = FP.pend;
    fpDrop();
    FP.pend = null;
    orderDone(p.res, p.d, p.items || 0, p.first || '', { paidFp: true });
  }
  function fpStart() {
    fpStop();
    let n = 0;
    FP.timer = setInterval(() => {
      const t = $('#fp-left'); if (t) t.textContent = fpLeft();
      n += 1;
      if (n % 3 === 0) fpPoll();
    }, 1000);
  }
  function openFonepay(pend, view) {
    FP.choose = true; FP.blob = null;
    FP.pend = pend; FP.v = view; FP.banks = (view && view.banks) || pend.banks || []; FP.qr = (view && view.qr) || pend.qr || '';
    FP.pend.banks = FP.banks; FP.pend.qr = FP.qr;
    fpSave();
    openLayer(fpHtml(), { reset: true });
    fpIcons();
    fpStart();
  }
  async function resumeFonepay() {
    const p = fpPending();
    if (!p) return;
    try {
      const r = await fetch(`/api/pay/fonepay/${encodeURIComponent(p.ref)}?key=${encodeURIComponent(p.res.key)}`);
      if (r.status === 404) { fpDrop(); return; }
      if (!r.ok) return; // busy or restarting: try again on the next visit
      const v = await r.json();
      FP.pend = p;
      if (v.status === 'paid' && v.committed) { FP.v = v; fpFinish(); return; }
      if (v.committed) { fpDrop(); return; } // made as "pay later" elsewhere
      openFonepay(p, Object.assign({}, v, { banks: p.banks, qr: p.qr }));
    } catch (e) { /* offline: try on the next visit */ }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && FP.pend && $('#fp-modal', layer())) fpPoll(); });
  // The bank the customer chose is remembered (first next time); a bank whose app was not on the phone comes back as ?fpmiss=.
  document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('[data-fpbank]'); if (a) { try { localStorage.setItem('pm_fpbank', a.dataset.fpbank); } catch (err) { /* no storage */ } } }, true);
  function fpNoteMissing(q) {
    const code = (q.get('fpmiss') || '').slice(0, 60);
    if (!code) return;
    try {
      const miss = fpMissing(); if (!miss.includes(code)) miss.push(code);
      localStorage.setItem('pm_fpmiss', JSON.stringify(miss.slice(-60)));
      if (fpMine() === code) localStorage.removeItem('pm_fpbank');
      history.replaceState(null, '', location.pathname);
    } catch (e) { /* no storage */ }
    setTimeout(() => toast('That bank app is not on this phone. Choose another app.'), 600);
  }
  const FP_ACT = {
    'fp-allbanks'() { FP.allBanks = true; fpPaint(); },
    'fp-showqr'() { FP.choose = false; fpPaint(); },
    async 'fp-esewa'() {
      try {
        const blob = await fpQrBlob();
        if (isAndroid) {
          fpSaveQr(blob);
          toast('QR saved. In eSewa choose Scan, then the gallery picture.');
          // Opens eSewa's own start screen (action MAIN, launcher), not its Play Store page.
          setTimeout(() => { location.href = `intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${ESEWA_PKG};S.browser_fallback_url=${encodeURIComponent(`https://play.google.com/store/apps/details?id=${ESEWA_PKG}`)};end`; }, 700);
        } else if (canShareFiles()) {
          await navigator.share({ files: [new File([blob], `pick-me-cafe-fonepay-${FP.pend.res.id}.png`, { type: 'image/png' })] });
          toast('Choose "Save Image", then open eSewa, Scan, and pick it from your photos.');
        } else { fpSaveQr(blob); toast('QR saved. Open eSewa, Scan, and pick it from your photos.'); }
      } catch (e) { if (!e || e.name !== 'AbortError') toast('Could not save the QR. Take a screenshot instead.'); }
    },
    async 'fp-share'() {
      try {
        const blob = await fpQrBlob();
        await navigator.share({ files: [new File([blob], `pick-me-cafe-fonepay-${FP.pend.res.id}.png`, { type: 'image/png' })], title: `Pay ${rs(FP.pend.res.total)} to Pick Me Cafe` });
      } catch (e) { if (!e || e.name !== 'AbortError') toast('Could not open the share menu. Take a screenshot of the QR instead.'); }
    },
    async 'fp-again'(el) {
      el.disabled = true;
      try {
        const v = await call('POST', '/api/pay/fonepay/again', { ref: FP.pend.ref, key: FP.pend.res.key });
        FP.pend.ref = v.ref; FP.v = v; FP.blob = null; FP.choose = true; FP.banks = v.banks || FP.banks; FP.qr = v.qr || FP.qr; FP.pend.banks = FP.banks; FP.pend.qr = FP.qr;
        fpSave(); fpPaint(); fpStart();
      } catch (e) { el.disabled = false; toast(e.message); }
    },
    async 'fp-instead'(el) {
      el.disabled = true;
      try {
        const v = await call('POST', '/api/pay/fonepay/instead', { ref: FP.pend.ref, key: FP.pend.res.key });
        const p = FP.pend;
        fpStop(); fpDrop(); FP.pend = null;
        orderDone(p.res, p.d, p.items || 0, p.first || '', v.status === 'paid' ? { paidFp: true } : { payNow: false });
      } catch (e) { el.disabled = false; toast(e.message); }
    },
    'fp-close'() {
      fpStop();
      closeLayer();
      if (FP.pend) toast('Not paid yet, so the order is not sent. Open this page again to pay.');
    },
  };
  // Round 2 (8 Dec 2026): a missing or wrong field is said in the page's own words right under that field (the
  // browser's own "Please fill out this field." bubble is never used); the note goes once the field is right.
  function fieldMsg(el) {
    const v = el.validity;
    if (el.type === 'tel' || el.name === 'phone') return 'Please enter your phone number so we can reach you.';
    if (v.valueMissing) return el.tagName === 'SELECT' ? 'Please choose one.' : (el.type === 'radio' || el.type === 'checkbox') ? 'Please choose one.' : 'Please fill this in.';
    if (v.typeMismatch && el.type === 'email') return 'Please check this email address.';
    if (v.rangeUnderflow || v.rangeOverflow) return `Please enter a number from ${el.min || 1} to ${el.max}.`;
    if (v.tooShort) return `Please use at least ${el.minLength} characters.`;
    return 'Please check this.';
  }
  function showInvalid(form) {
    $$('.field-err.is-auto', form).forEach((x) => x.remove());
    let first = null;
    const seen = new Set();
    for (const el of form.elements) {
      if (!el.willValidate) continue;
      if (el.validity.valid) { el.removeAttribute('aria-invalid'); continue; }
      const box = el.closest('.f') || el.parentElement;
      if (seen.has(box)) continue;
      seen.add(box);
      el.setAttribute('aria-invalid', 'true');
      const note = document.createElement('p');
      note.className = 'field-err is-auto';
      note.setAttribute('role', 'alert');
      note.textContent = fieldMsg(el);
      box.appendChild(note);
      if (!first) first = el;
    }
    if (first) {
      first.focus({ preventScroll: true });
      first.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!el || !el.getAttribute || el.getAttribute('aria-invalid') !== 'true' || !el.validity || !el.validity.valid) return;
    el.removeAttribute('aria-invalid');
    const box = el.closest('.f') || el.parentElement;
    const note = box && $('.field-err.is-auto', box);
    if (note) note.remove();
  });
  // Forms with two ways to send (WhatsApp or the website) remember which button was pressed.
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('button[data-way]');
    if (b && b.form && b.form.elements.way) b.form.elements.way.value = b.dataset.way;
  }, true);
  document.addEventListener('submit', async (e) => {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    const msg = $('.form-msg', form);
    const say = (text, ok) => { if (msg) { msg.textContent = text || ''; msg.classList.toggle('is-ok', Boolean(ok)); } };
    if (PREVIEW) return say('This is the preview. Forms work on the real website.');
    if (!form.checkValidity()) { showInvalid(form); return; }
    const d = Object.fromEntries(Array.from(new FormData(form).entries()).filter(([, v]) => typeof v === 'string'));
    const buttons = Array.from(form.querySelectorAll('button[type=submit]'));
    buttons.forEach((x) => { x.disabled = true; });
    say('');
    // Table bookings and orders: the button says what is happening until the answer comes.
    const kind = form.dataset.form;
    const label = kind === 'booking' || kind === 'checkout' ? $('button[type=submit] span', form) : null;
    const was = label && label.textContent;
    if (label) { d.phone = plainPhone(d.phone); label.textContent = 'Sending…'; }
    try {
      const ok = await FORMS[form.dataset.form](d, form);
      if (ok) say(ok, true);
    } catch (err) {
      say(err.message);
    } finally {
      buttons.forEach((x) => { x.disabled = false; });
      if (label) label.textContent = was;
      if (kind === 'checkout') paintSlot();
    }
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'cake-flavour') { $('#cake-sizes').innerHTML = `<legend>Size</legend>${sizeChoices(wholeCakes(S.c).find((x) => x.id === e.target.value))}`; showCakePhoto(e.target.value); }
    if (e.target.closest('form[data-form=cake]')) cakeTotal();
    const form = e.target.closest('form[data-form=checkout]');
    if (!form) return;
    if (e.target.name === 'type') {
      const t = e.target.value;
      const fs = $('#co-type', form); if (fs) fs.classList.remove('is-missing');
      const er = $('#co-type-err', form); if (er) er.hidden = true;
      const bottom = $('.form-msg', form); if (bottom && /choose how you would like it/.test(bottom.textContent)) bottom.textContent = '';
      $('#co-sum').innerHTML = sumHtml(t);
      $('#co-addr').hidden = t !== 'delivery';
      $('#co-table').hidden = t !== 'dinein';
      paintPay(form);
      phoneRule(form);
      deliveryNote(form);
      const m = $('input[name=method]:checked', form);
      if (m && !['later', 'cod', 'fonepayapi'].includes(m.value)) $('#co-steps').innerHTML = paySteps('', payTotal());
      if (m && m.value === 'fonepayapi') $('#co-later-note').textContent = 'Next you get a Fonepay QR with the amount already in it: scan it with your bank or wallet app. Your order is sent to us as soon as Fonepay confirms the payment.';
    }
    if (e.target.name === 'when') $('#co-when').hidden = e.target.value !== 'later';
    if (e.target.name === 'when' || e.target.name === 'time') paintSlot();
    if (e.target.name === 'method') {
      const now = !['later', 'cod', 'fonepayapi'].includes(e.target.value);
      paintPay(form);
      $('#co-pay').hidden = !now;
      $('#co-later-note').hidden = now;
      if (now) { $('#co-qr').innerHTML = qrHtml(e.target.value); $('#co-steps').innerHTML = paySteps('', payTotal()); }
      if (e.target.value === 'fonepayapi') $('#co-later-note').textContent = 'Next you get a Fonepay QR with the amount already in it: scan it with your bank or wallet app. Your order is sent to us as soon as Fonepay confirms the payment.';
      phoneRule(form);
    }
    saveDraft(true);
  });
  // A phone number is needed for pickup and delivery, and whenever the guest pays now (we call to confirm).
  const addrOk = () => { const er = $('#co-addr-err'); if (er) er.hidden = true; const b = $('#co-address'); if (b) b.removeAttribute('aria-invalid'); const m = $('form[data-form=checkout] > .form-msg'); if (m && /delivery address/.test(m.textContent)) m.textContent = ''; };
  document.addEventListener('input', (e) => { if (e.target.id === 'co-address' && e.target.value.trim()) addrOk(); });
  function phoneRule(form) {
    const t = ($('input[name=type]:checked', form) || {}).value;
    const m = ($('input[name=method]:checked', form) || {}).value;
    const payNow = m && !['later', 'cod'].includes(m);
    const need = true; // 13 Dec 2026: every online order leaves a phone number
    $('#co-phone').required = need;
    $('#co-phone-label').textContent = payNow && m !== 'fonepayapi' ? 'Phone (we call to confirm the payment)' : 'Phone';
  }
  let searchTimer = null;
  document.addEventListener('input', (e) => {
    if (e.target.id === 'cake-qty' || (e.target.dataset && e.target.dataset.addon)) cakeTotal();
    if (e.target.id === 'menu-q') { S.q = e.target.value; clearTimeout(searchTimer); searchTimer = setTimeout(redrawMenu, 120); }
    if (e.target.name === 'x') extrasTotal();
    if (e.target.closest && e.target.closest('form[data-form=checkout]')) saveDraft(true);
    const el = S.inline && e.target.closest && e.target.closest('[data-edit]');
    if (el) window.parent.postMessage({ pm: 'edit', path: el.dataset.edit, value: el.textContent.replace(/\s*\n\s*/g, ' ').trim() }, location.origin);
  });

  /* ---------- clicks ---------- */
  // Round 2 (8 Dec 2026): questions in the page's own words and look, never the browser's grey box (window.confirm).
  // askSure(element, question, yes label, on yes, no label) puts the question right under `element`.
  const SURE = {};
  function askSure(after, q, yes, fn, no) {
    $$('.sure-ask').forEach((x) => x.remove());
    const id = `s${Date.now()}`;
    SURE[id] = fn;
    const box = document.createElement('div');
    box.className = 'sure-ask cancel-ask';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', q);
    box.innerHTML = `<b>${esc(q)}</b><div class="row"><button type="button" class="btn btn--small btn--bad" data-act="sureyes" data-id="${id}"><span>${esc(yes)}</span></button><button type="button" class="btn btn--small btn--ghost" data-act="sureno"><span>${esc(no || 'Keep it')}</span></button></div>`;
    after.insertAdjacentElement('afterend', box);
    const b = box.querySelector('button');
    if (b) b.focus();
  }
  const ACT = {
    sureyes(el) { const fn = SURE[el.dataset.id]; delete SURE[el.dataset.id]; const box = el.closest('.sure-ask'); if (box) box.remove(); if (fn) fn(); },
    sureno(el) { const box = el.closest('.sure-ask'); if (box) box.remove(); },
    // A single tap does nothing; two taps close together open the login.
    lock() {
      const now = Date.now();
      if (now - (S.lockTap || 0) < 450) { S.lockTap = 0; openStaffLogin(); } else S.lockTap = now;
    },
    job() { openLayer(jobHtml()); },
    // Barista School page: the quiz and the tools redraw only their own box.
    quiz(el) { S.quiz.a.push(Number(el.dataset.id)); const b = $('#sc-quiz'); if (b) { b.innerHTML = quizHtml(S.c); const f = $('button, a', b); if (f) f.focus({ preventScroll: true }); } },
    quizback() { S.quiz.a.pop(); const b = $('#sc-quiz'); if (b) { b.innerHTML = quizHtml(S.c); const f = $('.sc-quiz-opt', b); if (f) f.focus({ preventScroll: true }); } },
    quizagain() { S.quiz = { a: [] }; const b = $('#sc-quiz'); if (b) { b.innerHTML = quizHtml(S.c); const f = $('.sc-quiz-opt', b); if (f) f.focus({ preventScroll: true }); } },
    look(el) { S.look = Number(el.dataset.id) || 0; const b = $('#lv-looks'); const lv = levelOf(S.c); if (b && lv) { b.innerHTML = looksHtml(lv); const f = $('.lv-look-tab.is-on', b); if (f) f.focus({ preventScroll: true }); } },
    hlmove(el) { const r = $('#lv-hl-row'); const card = r && $('.lv-hl-card', r); if (card) r.scrollBy({ left: Number(el.dataset.id) * (card.offsetWidth + 16), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); },
    tool(el) { S.tool = Number(el.dataset.id) || 0; const b = $('#sc-tools-box'); if (b) { b.innerHTML = toolsHtml(S.c); const f = $('.sc-tool.is-on', b); if (f) f.focus({ preventScroll: true }); } },
    schoolask(el) {
      const f = $('#ask');
      if (!f) return;
      const sel = $('#sa-class', f);
      if (sel && el.dataset.id) sel.value = el.dataset.id;
      f.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      setTimeout(() => { const n = $('#sa-name', f); if (n) n.focus({ preventScroll: true }); }, 500);
    },
    loginkind(el) { if (!el.dataset.id && navBack('step')) return; openStaffLogin(el.dataset.id || ''); },
    qrbig(el) { openQrFull(el.dataset.id); },
    qrclose() { closeQrFull(); },
    tab(el) {
      S.tab = el.dataset.id;
      const swap = () => redrawMenu();
      // the browser may skip the animation (page resized, another one running): that is fine, so its promises are quieted
      if (document.startViewTransition && document.documentElement.classList.contains('anim')) { const vt = document.startViewTransition(swap); [vt.ready, vt.finished, vt.updateCallbackDone].forEach((pr) => pr && pr.catch(() => {})); }
      else swap();
    },
    cat(el) {
      if (S.c.menu.categories.some((x) => x.id === el.dataset.id)) { S.tab = el.dataset.id; S.q = ''; const q = $('#menu-q'); if (q) q.value = ''; redrawMenu(); }
    },
    add(el) {
      const f = findPrice(el.dataset.item, el.dataset.label);
      if (!f) return;
      const inCart = Boolean(el.closest('.drawer'));
      if (extrasOf(f.group, f.item.name, el.dataset.label).length) return openExtras(el.dataset.item, el.dataset.label, inCart);
      addToCart(el.dataset.item, el.dataset.label, 1);
      if (inCart) openLayer(cartHtml(), { same: true });
      toast(`${f.item.name} added to your order`);
      bump();
      if (window.PMPop && !inCart) { try { window.PMPop.added(el); } catch (e) { /* only a flourish */ } }
    },
    filter(el) {
      S.filter = S.filter === el.dataset.id ? '' : el.dataset.id;
      $$('.mfilter').forEach((b) => { const on = b.dataset.id === S.filter; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
      redrawMenu();
    },
    chat() { openLayer(chatHtml()); },
    share(el) {
      const e = (S.c.events.items || []).find((x) => x.id === el.dataset.id);
      if (!e) return;
      const url = `${location.origin}/event/${encodeURIComponent(e.id)}`;
      if (navigator.share) navigator.share({ title: e.title, text: e.text || e.message || '', url }).catch(() => {});
      else window.open(`https://wa.me/?text=${encodeURIComponent(`${e.title}\n${url}`)}`, '_blank', 'noopener');
    },
    'review-later'() { try { localStorage.setItem('pm_review_asked', String(Date.now())); } catch (e) { /* no storage */ } const b = $('#g-ask'); if (b) b.remove(); },
    event(el) { openEvent(el.dataset.id); },
    cake(el) {
      const form = $('form[data-form=cake]');
      const sel = form && form.elements.cakeId;
      if (!sel || !Array.from(sel.options).some((o) => o.value === el.dataset.item)) {
        // Order a Cake is on another page: open it with this cake picked.
        if (!$('#cake') && visible(S.c, 'cake')) {
          const u = new URL(hrefFor(S.c, 'cake'), location.href);
          u.searchParams.set('pick', el.dataset.item);
          u.searchParams.set('size', el.dataset.label);
          if (PREVIEW) u.searchParams.set('preview', '1');
          location.href = u.pathname + u.search + (u.hash || '#cake');
          return;
        }
        addToCart(el.dataset.item, el.dataset.label, 1); return openCheckout();
      }
      closeLayer();
      sel.value = el.dataset.item;
      $('#cake-sizes').innerHTML = `<legend>Size</legend>${sizeChoices(wholeCakes(S.c).find((x) => x.id === sel.value), el.dataset.label)}`;
      cakeTotal();
      showCakePhoto(sel.value);
      $('#cake').scrollIntoView({ behavior: 'smooth' });
    },
    cart(el) {
      // Version 25: an empty order in the bottom bar opens the menu instead of an empty page.
      if (!cartLines().length && el && el.classList && el.classList.contains('dk--order') && visible(S.c, 'menu')) {
        const to = hrefFor(S.c, 'menu');
        if (to.startsWith('#')) { const m = $('#menu'); if (m) m.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); toast('Tap a price to add it to your order.'); } else location.href = to;
        return;
      }
      openLayer(cartHtml(), $('.drawer', layer()) ? { same: true } : undefined); 
    },
    qty(el) {
      const line = S.cart.find((l) => lineKey(l) === el.dataset.key);
      if (line) addToCart(line.itemId, line.label, line.qty + Number(el.dataset.d), true, line.extras);
      openLayer(cartHtml(), { same: true });
    },
    checkout() { openCheckout(); },
    close(el) {
      // A link that leaves for another page: just close (its own navigation follows).
      if (el && el.tagName === 'A' && el.getAttribute('href') && !el.getAttribute('href').startsWith('#')) { closeLayerRaw(); NAV.stack = []; return; }
      closeLayer();
    },
    slide(el) { showSlide(Number(el.dataset.i)); },
    'slide-step'(el) { showSlide(S.slide + Number(el.dataset.d)); },
    nav(el) {
      const open = !$('#nav-links').classList.contains('is-open');
      $('#nav-links').classList.toggle('is-open', open);
      el.setAttribute('aria-expanded', open);
    },
    zoom(el) {
      const list = S.groups[el.dataset.group] || [{ src: el.dataset.src, cap: el.dataset.cap }];
      openLightbox(list, Number(el.dataset.i) || 0);
    },
    'lb-step'(el) { stepLightbox(Number(el.dataset.d)); },
    album(el) { S.album = Number(el.dataset.i) || 0; const sec = $('#moments'); if (sec) { sec.outerHTML = R.moments(S.c); initSliders(); $$('#moments .rv').forEach((x) => x.classList.add('in')); } },
    'addon-step'(el) {
      const inp = el.parentNode.querySelector('[data-addon]');
      inp.value = Math.max(0, Math.min(20, (Number(inp.value) || 0) + Number(el.dataset.d)));
      cakeTotal();
    },
    'sl-step'(el) {
      const track = $('.sl-track', el.closest('.slider'));
      const item = $('.sl-item', track);
      if (track && item) track.scrollBy({ left: Number(el.dataset.d) * (item.offsetWidth + 18), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    },
  };
  document.addEventListener('click', (e) => {
    if (S.inline && e.target.closest('[data-edit]')) { e.preventDefault(); return; }
    // In the admin preview, links to the other pages stay inside the preview.
    const pageLink = PREVIEW && e.target.closest('a[href^="/"]');
    if (pageLink && !/^\/(uploads|api)\//.test(pageLink.getAttribute('href')) && !e.defaultPrevented) {
      const u = new URL(pageLink.getAttribute('href'), location.href);
      if (u.pathname !== location.pathname) { e.preventDefault(); u.searchParams.set('preview', '1'); location.href = u.pathname + u.search + u.hash; return; }
    }
    const step = e.target.closest('[data-step]');
    if (step && $('#x-qty')) { const q = $('#x-qty'); q.textContent = Math.max(1, Math.min(50, (Number(q.textContent) || 1) + Number(step.dataset.step))); extrasTotal(); return; }
    if (S.layout) { if (!e.target.closest('#crop-tools')) e.preventDefault(); return; }
    const el = e.target.closest('[data-act]');
    // After a long hold on an event photo (which only pauses the slideshow), do not open the photo.
    if (el && el.dataset.group === 'event' && Date.now() < (S.noZoomUntil || 0)) { e.preventDefault(); return; }
    if (el && ACT[el.dataset.act]) {
      if (el.tagName === 'BUTTON' || el.classList.contains('shade')) e.preventDefault();
      ACT[el.dataset.act](el);
    }
    if (e.target.closest('.nav-links a')) $('#nav-links').classList.remove('is-open');
  });
  // Phones: holding a finger on an event photo pauses the slideshow until the finger lifts.
  // A quick tap still opens the photo large; a long hold does not.
  let holdAt = 0;
  document.addEventListener('touchstart', (e) => {
    const stage = e.target.closest && e.target.closest('#events .ev-stage');
    if (!stage) return;
    holdAt = Date.now();
    stage.closest('.slides').classList.add('is-held');
  }, { passive: true });
  const letGo = () => {
    const held = $('#events .slides.is-held');
    if (!held) return;
    held.classList.remove('is-held');
    if (Date.now() - holdAt > 450) S.noZoomUntil = Date.now() + 700;
  };
  document.addEventListener('touchend', letGo, { passive: true });
  document.addEventListener('touchcancel', letGo, { passive: true });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#map-pick')) closeMapPicker();
    else if (e.key === 'Escape' && $('#qr-full')) closeQrFull();
    // Build of 9 Dec 2026: Escape closes the chat on a computer (not while a voice message is being recorded: that
    // Escape cancels the recording, handled by the chat box itself).
    else if (e.key === 'Escape' && $('#chatbox') && !(typeof CHAT !== 'undefined' && CHAT.rec)) closeChat();
    else if (e.key === 'Escape' && layer().innerHTML) closeLayer();
    if (e.key === 'Enter' && S.inline && e.target.closest && e.target.closest('[data-edit]')) { e.preventDefault(); e.target.blur(); }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd' && !PREVIEW) { e.preventDefault(); location.hash = '#admin'; }
  });
  document.addEventListener('error', (e) => {
    if (e.target.tagName !== 'IMG') return;
    const box = e.target.closest('.pic');
    if (box) { box.classList.add('pic--empty'); e.target.remove(); } else if (e.target.classList.contains('logo-img')) e.target.remove();
  }, true);
  window.addEventListener('scroll', () => {
    const y = window.scrollY;
    const n = $('.nav');
    if (n) n.classList.toggle('is-stuck', y > 30);
    const media = $('.hero-media img');
    if (media && y < 900 && document.documentElement.classList.contains('anim') && !document.documentElement.classList.contains('mo') && WIDE()) media.style.transform = `translate3d(0, ${y * 0.12}px, 0) scale(calc(1.06 * var(--z, 1)))`;
  }, { passive: true });

  /* ---------- admin preview: drag edges to resize, drag photos to move them ---------- */
  const EDGE = 10;
  let drag = null;
  let tools = null;
  let toolsUrl = '';
  function markLayout() {
    document.documentElement.classList.toggle('layout-mode', S.layout);
    $$('[data-size]').forEach((el) => { delete el.dataset.size; });
    if (!S.layout) { hideTools(); return; }
    for (const [key, d] of Object.entries(SIZES)) $$(d.sel).forEach((el) => { el.dataset.size = key; el.dataset.axes = d.axes; });
  }
  function edgeOf(el, x, y) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const ax = el.dataset.axes || '';
    const inY = y >= r.top - EDGE && y <= r.bottom + EDGE;
    const inX = x >= r.left - EDGE && x <= r.right + EDGE;
    const right = ax.includes('x') && inY && Math.abs(x - r.right) <= EDGE;
    const left = ax.includes('x') && !right && inY && Math.abs(x - r.left) <= EDGE;
    const bottom = ax.includes('y') && inX && Math.abs(y - r.bottom) <= EDGE;
    if (!right && !left && !bottom) return null;
    return { x: right ? 1 : left ? -1 : 0, y: bottom ? 1 : 0, r };
  }
  function findEdge(x, y) {
    let best = null;
    for (const el of $$('[data-size]')) {
      const e = edgeOf(el, x, y);
      if (e && (!best || e.r.width * e.r.height < best.e.r.width * best.e.r.height)) best = { el, e };
    }
    return best;
  }
  function sizeTip(text, x, y) {
    let tip = $('#size-tip');
    if (!tip) { tip = document.createElement('div'); tip.id = 'size-tip'; document.body.appendChild(tip); }
    tip.textContent = text;
    tip.style.left = x + 14 + 'px';
    tip.style.top = y + 14 + 'px';
    tip.hidden = !text;
  }
  const cropOf = (url) => Object.assign({ x: 50, y: 50, z: 1, fit: 'cover' }, (S.c.crops || {})[url] || {});
  function paintCrop(url, k) {
    $$('img').filter((im) => srcOf(im) === url).forEach((im) => {
      im.style.setProperty('--ox', k.x + '%');
      im.style.setProperty('--oy', k.y + '%');
      im.style.setProperty('--z', k.z);
      if (k.fit === 'contain') im.dataset.fit = 'contain'; else delete im.dataset.fit;
      if (im.parentElement && im.parentElement.classList.contains('pic')) setFill(im.parentElement, url, k);
    });
  }
  function sendCrop(url, k) {
    S.c.crops = S.c.crops || {};
    S.c.crops[url] = k;
    window.parent.postMessage({ pm: 'crop', url, crop: k }, location.origin);
  }
  function hideTools() { if (tools) tools.hidden = true; toolsUrl = ''; }
  function showTools(box) {
    const img = $('img', box);
    if (!img) return hideTools();
    if (!tools) {
      tools = document.createElement('div');
      tools.id = 'crop-tools';
      tools.innerHTML = '<button type="button" data-crop="out" aria-label="Zoom out">−</button><button type="button" data-crop="in" aria-label="Zoom in">+</button><button type="button" data-crop="fit">Whole photo</button><button type="button" data-crop="reset">Reset</button>';
      tools.addEventListener('click', (e) => {
        const b = e.target.closest('[data-crop]');
        if (!b || !toolsUrl) return;
        e.preventDefault();
        e.stopPropagation();
        const k = cropOf(toolsUrl);
        if (b.dataset.crop === 'in') k.z = Math.min(4, Math.round((k.z + 0.1) * 10) / 10);
        if (b.dataset.crop === 'out') k.z = Math.max(ZMIN, Math.round((k.z - 0.1) * 10) / 10);
        if (b.dataset.crop === 'fit') k.fit = k.fit === 'contain' ? 'cover' : 'contain';
        if (b.dataset.crop === 'reset') Object.assign(k, { x: 50, y: 50, z: 1, fit: 'cover' });
        paintCrop(toolsUrl, k);
        sendCrop(toolsUrl, k);
        $('[data-crop=fit]', tools).textContent = k.fit === 'contain' ? 'Fill the frame' : 'Whole photo';
      });
      document.body.appendChild(tools);
    }
    toolsUrl = srcOf(img);
    $('[data-crop=fit]', tools).textContent = cropOf(toolsUrl).fit === 'contain' ? 'Fill the frame' : 'Whole photo';
    const r = box.getBoundingClientRect();
    tools.style.left = Math.max(4, r.left + 6) + 'px';
    tools.style.top = Math.max(4, r.top + 6) + 'px';
    tools.hidden = false;
  }
  document.addEventListener('pointermove', (e) => {
    if (!S.layout) return;
    if (drag && drag.kind === 'size') {
      const w = Math.max(24, drag.w + (e.clientX - drag.sx) * drag.e.x);
      const h = Math.max(24, drag.h + (e.clientY - drag.sy) * drag.e.y);
      const st = document.documentElement.style;
      if (drag.e.x) st.setProperty(`--sz-${drag.key}-w`, Math.round(w) + 'px');
      if (drag.e.y) st.setProperty(`--sz-${drag.key}-h`, Math.round(h) + 'px');
      drag.out = { w: drag.e.x ? Math.round(w) : undefined, h: drag.e.y ? Math.round(h) : undefined };
      sizeTip(`${SIZES[drag.key].label}: ${drag.e.x ? Math.round(w) + ' wide' : ''}${drag.e.x && drag.e.y ? ', ' : ''}${drag.e.y ? Math.round(h) + ' tall' : ''}`, e.clientX, e.clientY);
      return;
    }
    if (drag && drag.kind === 'pan') {
      const k = drag.k;
      k.x = Math.round(Math.min(100, Math.max(0, drag.x0 - ((e.clientX - drag.sx) / drag.w) * 100 / k.z)));
      k.y = Math.round(Math.min(100, Math.max(0, drag.y0 - ((e.clientY - drag.sy) / drag.h) * 100 / k.z)));
      paintCrop(drag.url, k);
      return;
    }
    const hit = findEdge(e.clientX, e.clientY);
    $$('.sz-hover').forEach((el) => { if (!hit || el !== hit.el) el.classList.remove('sz-hover'); });
    if (hit) {
      hit.el.classList.add('sz-hover');
      document.documentElement.style.cursor = hit.e.x && hit.e.y ? 'nwse-resize' : hit.e.x ? 'ew-resize' : 'ns-resize';
      sizeTip(`Drag to resize: ${SIZES[hit.el.dataset.size].label}`, e.clientX, e.clientY);
      return;
    }
    sizeTip('', 0, 0);
    const box = e.target.closest && e.target.closest('.pic');
    document.documentElement.style.cursor = box && $('img', box) ? 'grab' : '';
    if (box && $('img', box)) showTools(box);
    else if (!(e.target.closest && e.target.closest('#crop-tools'))) hideTools();
  });
  document.addEventListener('pointerdown', (e) => {
    if (!S.layout || e.button !== 0 || e.target.closest('#crop-tools')) return;
    const hit = findEdge(e.clientX, e.clientY);
    if (hit) {
      e.preventDefault();
      drag = { kind: 'size', key: hit.el.dataset.size, e: hit.e, sx: e.clientX, sy: e.clientY, w: hit.e.r.width, h: hit.e.r.height };
      return;
    }
    const box = e.target.closest('.pic');
    const img = box && $('img', box);
    if (img) {
      e.preventDefault();
      const r = box.getBoundingClientRect();
      const url = srcOf(img);
      const k = cropOf(url);
      drag = { kind: 'pan', url, k, sx: e.clientX, sy: e.clientY, w: r.width, h: r.height, x0: k.x, y0: k.y };
      document.documentElement.style.cursor = 'grabbing';
    }
  });
  document.addEventListener('pointerup', () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    sizeTip('', 0, 0);
    document.documentElement.style.cursor = '';
    if (d.kind === 'size' && d.out) window.parent.postMessage({ pm: 'size', key: d.key, size: d.out }, location.origin);
    if (d.kind === 'pan' && (d.k.x !== d.x0 || d.k.y !== d.y0)) sendCrop(d.url, d.k);
  });
  document.addEventListener('dragstart', (e) => { if (S.layout) e.preventDefault(); });

  /* ---------- version 11: your orders, points, account and settings ----------
     Nobody needs an account. Orders placed on this phone or computer are kept here (pm_orders, with their
     private keys) and followed live. A phone number shows its orders placed from this device, and its points.
     An account (optional) shows every order on any device. */
  const FEATURE = (k) => ((S.c && S.c.features) || {})[k] !== false;
  const DEVICE = (() => {
    const make = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    try { let d = localStorage.getItem('pm_device'); if (!/^[a-f0-9]{32}$/.test(d || '')) { d = make(); localStorage.setItem('pm_device', d); } return d; } catch (e) { return make(); }
  })();
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* no storage */ } },
  };
  const myOrders = () => (store.get('pm_orders', []) || []).filter((o) => o && o.id && o.key);
  function rememberOrder(res) {
    store.set('pm_orders', [{ id: res.id, key: res.key, at: Date.now() }, ...myOrders().filter((o) => o.id !== res.id)].slice(0, 30));
  }
  const normPhone = (p) => { let d = digits(p); if (d.length === 13 && d.startsWith('977')) d = d.slice(3); return d.length >= 7 ? d : ''; };
  async function call(method, url, body) {
    const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    return data;
  }
  Object.assign(ICON, {
    user: svg('<circle cx="12" cy="8.5" r="3.800"/><path d="M4.500 20.500c.9-4 4-6 7.500-6s6.600 2 7.500 6"/>'),
    gift: svg('<rect x="3.500" y="9" width="17" height="11.500" rx="1.500"/><path d="M3.500 13h17M12 9v11.500"/><path d="M12 9c-1.500-3.500-5.500-3.500-5.500-1.200C6.500 9 9 9 12 9zm0 0c1.500-3.500 5.500-3.500 5.500-1.200C17.500 9 15 9 12 9z"/>'),
    bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>'),
    receipt: svg('<path d="M6 3h12v18l-2-1.300-2 1.300-2-1.300-2 1.300-2-1.300L6 21z"/><path d="M9 8h6M9 12h6M9 16h3"/>'),
    drop: svg('<path d="M12 3.500s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>'),
    wifi: svg('<path d="M3 9.500a13 13 0 0 1 18 0M6 13a8.500 8.500 0 0 1 12 0M9 16.500a4 4 0 0 1 6 0"/><circle cx="12" cy="19.500" r=".9" fill="currentColor"/>'),
    gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.400 15a1.700 1.700 0 0 0 .3 1.800l.1.1a2 2 0 1 1-2.800 2.800l-.1-.1a1.700 1.700 0 0 0-1.800-.3 1.700 1.700 0 0 0-1 1.500V21a2 2 0 1 1-4 0v-.1a1.700 1.700 0 0 0-1.100-1.500 1.700 1.700 0 0 0-1.800.3l-.1.1a2 2 0 1 1-2.800-2.800l.1-.1a1.700 1.700 0 0 0 .3-1.800 1.700 1.700 0 0 0-1.500-1H3a2 2 0 1 1 0-4h.1a1.700 1.700 0 0 0 1.500-1.100 1.700 1.700 0 0 0-.3-1.800l-.1-.1a2 2 0 1 1 2.800-2.800l.1.1a1.700 1.700 0 0 0 1.800.3H9a1.700 1.700 0 0 0 1-1.500V3a2 2 0 1 1 4 0v.1a1.700 1.700 0 0 0 1 1.500 1.700 1.700 0 0 0 1.800-.3l.1-.1a2 2 0 1 1 2.800 2.800l-.1.1a1.700 1.700 0 0 0-.3 1.800V9a1.700 1.700 0 0 0 1.500 1H21a2 2 0 1 1 0 4h-.1a1.700 1.700 0 0 0-1.500 1z"/>'),
  });
  const A = { cfg: null, me: null, look: null, live: {}, view: 'orders', su: {}, timer: null };
  const signedIn = () => Boolean(A.me && A.me.me);
  const pointsOn = () => Boolean(A.cfg && A.cfg.points && FEATURE('points'));
  const LY = () => Object.assign({ percent: 5, rupeesPerPoint: 1, minSpend: 50, expiryMonths: 12 }, (S.c && S.c.loyalty) || {});
  const codesOn = () => Boolean(A.cfg && A.cfg.on && (A.cfg.email || A.cfg.sms));
  async function loadAccount() {
    try {
      const [cfg, me] = await Promise.all([call('GET', '/api/account/config'), call('GET', `/api/account/me?device=${DEVICE}`)]);
      A.cfg = cfg;
      A.me = me && me.me ? me : null;
    } catch (e) { /* offline */ }
    paintAccountBtn();
  }
  function paintAccountBtn() {
    $$('.acct-btn').forEach((b) => {
      const n = signedIn() ? (A.me.me.name || A.me.me.username || A.me.me.email || '').trim() : '';
      b.classList.toggle('is-in', signedIn());
      b.innerHTML = signedIn() && A.me.me.photo ? `<img class="acct-pic" src="${esc(A.me.me.photo)}" alt="">` : n ? `<span class="acct-initial">${esc(n.slice(0, 1).toUpperCase())}</span>` : ICON.user;
      b.setAttribute('aria-label', signedIn() ? 'Your account, orders and points' : 'Your orders, points and settings');
    });
  }

  /* order status, live */
  const STEP_TEXT = { pending: 'Placed', acknowledged: 'Received', preparing: 'Preparing', ready: 'Ready', done: 'Done', cancelled: 'Cancelled' };
  const FLOW = ['pending', 'acknowledged', 'preparing', 'ready', 'done'];
  const finished = (s) => s === 'done' || s === 'cancelled';
  // Test round 7 Dec 2026 (W4): a delivery has its own steps, with "On the way" between Ready and Delivered, and the
  // pill follows the server's stage (near, arrived) instead of staying on "Ready".
  const DFLOW = ['pending', 'acknowledged', 'preparing', 'ready', 'onway', 'done'];
  const DSTEP_TEXT = Object.assign({}, STEP_TEXT, { onway: 'On the way', done: 'Delivered' });
  const STAGE_SHORT = { placed: 'Placed', received: 'Received', preparing: 'Preparing', toCafe: 'Preparing', atCafe: 'Preparing', ready: 'Ready', pickup: 'Ready', onway: 'On the way', near: 'Rider is near', arrived: 'Rider has arrived', delivered: 'Delivered' };
  const flowOf = (o) => (o.type === 'delivery' ? DFLOW : FLOW);
  const stepTextOf = (o) => (o.type === 'delivery' ? DSTEP_TEXT : STEP_TEXT);
  const stepNow = (o) => (o.type === 'delivery' && !finished(o.status) && o.delivery && ['picked', 'onway'].includes(o.delivery.status) ? 'onway' : o.status);
  function stepLabel(o) {
    const st = o.type === 'delivery' && o.delivery && o.delivery.stage;
    if (st && STAGE_SHORT[st.key] && !finished(o.status)) return STAGE_SHORT[st.key] + (st.key === 'onway' && o.delivery.etaMin != null ? ` · about ${Math.max(1, o.delivery.etaMin)} min` : '');
    return stepTextOf(o)[stepNow(o)] || o.status;
  }
  async function refreshLive() {
    const list = myOrders().slice(0, 12);
    await Promise.all(list.map(async (o) => {
      const old = A.live[o.id];
      if (old && finished(old.status) && Date.now() - (old.seen || 0) < 30 * 60e3) return;
      try {
        const s = await call('GET', `/api/orders/${encodeURIComponent(o.id)}/status?key=${encodeURIComponent(o.key)}`);
        s.key = o.key;
        s.seen = Date.now();
        if (old && old.status !== s.status) statusChanged(s);
        A.live[o.id] = s;
      } catch (e) { if (/find/.test(e.message)) store.set('pm_orders', myOrders().filter((x) => x.id !== o.id)); }
    }));
    paintLivePill();
    if ($('.modal--acct') && A.view === 'orders') paintAccount();
  }
  function statusChanged(s) {
    if (s.status === 'ready') toast(`Your order ${s.id} is ready${s.type === 'dinein' ? '' : ' for you'}.`);
    else if (s.status === 'acknowledged' || s.status === 'preparing') toast(`Order ${s.id}: ${(s.status === 'acknowledged' ? 'received' : 'being prepared')}.`);
    if (s.status === 'done' && FEATURE('liveStatus')) {
      if (s.pointsEarned) toast(`${s.pointsEarned} points added to your phone number. Thank you!`);
      showGoogleAsk();
    }
  }
  // A small bar under the top bar while an order is on its way: "Order PM-...: Being made".
  function paintLivePill() {
    let pill = $('#os-pill');
    const live = Object.values(A.live).filter((s) => !finished(s.status) && Date.now() - Date.parse(s.createdAt) < 12 * 3600e3)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    if (!FEATURE('liveStatus') || !live.length || PREVIEW) { if (pill) pill.remove(); return; }
    if (!pill) { pill = document.createElement('button'); pill.type = 'button'; pill.id = 'os-pill'; pill.className = 'os-pill'; pill.dataset.act = 'account'; pill.dataset.id = 'orders'; document.body.appendChild(pill); }
    const s = live[0];
    const flow = flowOf(s);
    const i = Math.max(0, flow.indexOf(stepNow(s)));
    const dl = s.type === 'delivery' && s.delivery && ['picked', 'onway'].includes(s.delivery.status) ? '🛵 ' : '';
    pill.innerHTML = `<span class="os-dots" aria-hidden="true">${flow.slice(0, -1).map((x, n) => `<i class="${n <= i ? 'on' : ''}"></i>`).join('')}</span><span>Order ${esc(s.id)}: <b>${dl}${esc(stepLabel(s))}</b>${live.length > 1 ? ` · +${live.length - 1} more` : ''}</span>`;
  }
  function startLive() {
    clearInterval(A.timer);
    if (!myOrders().length || PREVIEW) return;
    refreshLive();
    A.timer = setInterval(() => { if (!document.hidden) refreshLive(); }, 10000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && myOrders().length) refreshLive(); });

  /* the account sheet: Orders, Points, Settings (and Sign in / Create account) */
  function openAccount(view, opts) {
    A.view = view || A.view || 'orders';
    if (['signin', 'signup', 'reset'].includes(A.view) && !codesOn() && A.view !== 'signin') A.view = 'orders';
    openLayer(`<div class="shade" data-act="close"></div><div class="modal modal--sheet modal--acct" role="dialog" aria-label="Your orders and account"><div id="acct-body"></div></div>`, opts || ($('.modal--acct', layer()) ? { same: true } : undefined));
    paintAccount();
    refreshAccount();
  }
  async function refreshAccount() {
    const ph = store.get('pm_phone', '');
    try {
      const jobs = [refreshLive()];
      if (!A.cfg) jobs.push(loadAccount());
      else jobs.push(call('GET', `/api/account/me?device=${DEVICE}`).then((me) => { A.me = me && me.me ? me : null; paintAccountBtn(); }));
      await Promise.all(jobs);
      if (!signedIn() && ph) A.look = await call('POST', '/api/lookup', { phone: ph, device: DEVICE });
    } catch (e) { /* keep what we have */ }
    if ($('.modal--acct')) paintAccount();
  }
  function allOrders() {
    const map = new Map();
    for (const o of Object.values(A.live)) map.set(o.id, o);
    const server = signedIn() ? A.me.orders : (A.look && A.look.orders) || [];
    for (const o of server) map.set(o.id, Object.assign({}, map.get(o.id) || {}, o));
    return [...map.values()].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
  const dateText = (iso) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Kathmandu', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
  const TYPE_TEXT = { dinein: 'At the cafe', pickup: 'Pickup', delivery: 'Delivery' };
  function cancelCardHtml(o) {
    if (finished(o.status)) return o.status === 'cancelled' && o.cancelledBy === 'customer' ? '<p class="hint">You cancelled this order.</p>' : '';
    if (!o.key) return lateHtml();
    const left = (Number(o.cancelLeft) || 0) - (Date.now() - (o.seen || Date.now())) / 1000;
    return left > 0 ? cancelBoxHtml(o.id, o.key, left) : lateHtml();
  }
  function orderCardHtml(o) {
    const flow = flowOf(o);
    const words = stepTextOf(o);
    const i = flow.indexOf(stepNow(o));
    const again = FEATURE('orderAgain') && (o.lines || []).some((l) => l.itemId && !l.whole);
    const pts = o.points && o.points.used ? `<p class="hint">${o.points.used} points used (${rs(o.points.used * (Number(LY().rupeesPerPoint) || 1))} off)</p>` : o.points && o.points.asked && o.points.approved === null ? `<p class="hint">${o.points.asked} points to be taken off at the counter</p>` : '';
    return `<article class="ocard${finished(o.status) ? ' is-old' : ''}">
      <header><strong>${esc(o.id)}</strong><span>${esc(dateText(o.createdAt))}</span><b>${rs(o.total)}</b></header>
      <p class="ocard-type">${esc(TYPE_TEXT[o.type] || '')}${o.tableNo ? ` · table ${esc(o.tableNo)}` : ''}${o.paid ? ' · paid' : ''}</p>
      ${o.status === 'cancelled' ? '<p class="ocard-step is-cancel">Cancelled</p>' : `<ol class="steps${flow.length > 5 ? ' steps--6' : ''}" aria-label="Order status: ${esc(stepLabel(o))}">${flow.map((x, n) => `<li class="${n < i ? 'was' : n === i ? 'now' : ''}"><i></i><span>${words[x]}</span></li>`).join('')}</ol>`}
      ${timeHtml(o)}
      ${trackHtml(o)}
      ${chatBtnHtml(o)}
      <ul class="ocard-lines">${(o.lines || []).map((l) => `<li>${l.qty} × ${esc(l.name)}${l.label ? ` <small>(${esc(l.label)})</small>` : ''}${l.extras && l.extras.length ? ` <small>+ ${esc(l.extras.join(', '))}</small>` : ''}</li>`).join('')}</ul>
      ${pts}${o.pointsEarned ? `<p class="hint ocard-earned">${ICON.gift}<span>${o.pointsEarned} points earned</span></p>` : ''}
      ${cancelCardHtml(o)}
      <div class="row">
        ${again ? `<button type="button" class="btn btn--small" data-act="again" data-id="${esc(o.id)}"><span>Order again</span></button>` : ''}
        ${o.status === 'done' && googleReviewUrl() ? `<a class="btn btn--small btn--ghost" href="${esc(googleReviewUrl())}" target="_blank" rel="noopener">${ICON.google}<span>Review us</span></a>` : ''}
      </div>
    </article>`;
  }
  function pointsCardHtml(p, canSpend) {
    if (!pointsOn()) return '';
    const L = LY();
    const head = `<div class="pts-card"><span class="pts-ic">${ICON.gift}</span><div><p class="pts-t">${esc(L.title || 'Pick Me points')}</p>`;
    if (!p) return `${head}<p class="hint">${esc(L.text || '')}</p></div></div>`;
    const value = p.balance * (Number(L.rupeesPerPoint) || 1);
    return `${head}<p class="pts-n"><b>${p.balance}</b> points <small>= ${rs(value)} off</small></p>
      ${p.next && p.balance ? `<p class="hint">${p.next.amount} of them run out on ${esc(new Date(p.next.exp).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }))}.</p>` : ''}
      <p class="hint">${p.balance >= (Number(L.minSpend) || 0) ? (canSpend ? 'Use them at checkout.' : 'Use them at checkout: staff take them off at the counter.') : `You can use them from ${Number(L.minSpend) || 0} points.`}</p>
      </div></div>`;
  }
  function tabsHtml() {
    const t = (id, label) => `<button type="button" class="${A.view === id ? 'is-on' : ''}" data-act="account" data-id="${id}" aria-pressed="${A.view === id}">${label}</button>`;
    return `<nav class="acct-tabs" aria-label="Your account">${t('orders', 'Orders')}${pointsOn() ? t('points', 'Points') : ''}${refOn() && signedIn() ? t('friends', 'Refer friends') : ''}${t('settings', 'Settings')}</nav>`;
  }
  function paintAccount() {
    const box = $('#acct-body');
    if (!box) return;
    const me = signedIn() ? A.me.me : null;
    const title = me ? `${avatarHtml(me)} Hi${me.name ? ' ' + esc(me.name.split(' ')[0]) : ''}` : 'Your orders';
    const top = `<header><h2>${['signin', 'signup', 'reset', 'codein'].includes(A.view) ? ({ signin: 'Your account', signup: 'Your account', reset: 'Forgot password', codein: 'Sign in with a code' })[A.view] : A.view === 'faq' ? esc((S.c.faq && S.c.faq.title) || 'Questions and answers') : title}</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close">${ICON.x}</button></header>`;
    let body = '';
    // Version 23 (owner, 1 Dec 2026): sign in, create an account and forgot password are one page with a switch on top.
    const sw = ['signin', 'signup', 'reset'].includes(A.view) && codesOn() ? `<div class="acct-switch" role="tablist"><button type="button" role="tab" class="${A.view === 'signup' ? '' : 'on'}" data-act="account" data-id="signin">Sign in</button><button type="button" role="tab" class="${A.view === 'signup' ? 'on' : ''}" data-act="account" data-id="signup">Create account</button></div>` : '';
    if (A.view === 'codein') body = codeinHtml();
    else if (A.view === 'faq') body = tabsHtml() + faqHtml();
    // 13 Dec 2026 (owner: "for login, signup, password, use these codes"): with SMS on, Sign in and Create account are
    // one mobile-number code form (a new number becomes an account); password and email are one tap away (A.alt).
    else if ((A.view === 'signin' || A.view === 'signup') && smsMain() && A.alt !== 'pw' && A.alt !== 'mail') body = phoneinHtml();
    else if (A.view === 'signin') body = signinHtml();
    else if (A.view === 'signup') body = signupHtml();
    else if (A.view === 'reset') body = resetHtml();
    else if (A.view === 'points') body = tabsHtml() + pointsViewHtml();
    else if (A.view === 'settings') body = tabsHtml() + settingsHtml();
    else if (A.view === 'friends') body = tabsHtml() + friendsHtml();
    else body = tabsHtml() + ordersViewHtml();
    box.innerHTML = top + sw + body;
    if (A.view === 'signin' || A.view === 'signup') paintGoogle();
    if (A.view === 'orders') paintTracks();
    if (A.view === 'friends' && !A.ref && signedIn()) loadRef();
  }
  /* ---------- Version 16: refer friends ---------- */
  const refOn = () => !S.c.referral || S.c.referral.on !== false;
  async function loadRef() {
    try { A.ref = await call('GET', '/api/account/referral'); } catch (e) { A.ref = { error: e.message }; }
    if (A.view === 'friends') paintAccount();
  }
  function friendsHtml() {
    const r = A.ref;
    const R = S.c.referral || {};
    if (!r) return '<p class="empty">Loading…</p>';
    if (r.error) return `<p class="empty">${esc(r.error)}</p>`;
    const when = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const st = { waiting: 'waiting for their first order', paid: `${r.reward} points given`, capped: 'no points (you reached the limit)', owed: 'points come when your phone number is on your account', taken: 'points taken back' };
    const link = `${location.origin}/?ref=${encodeURIComponent(r.code)}`;
    return `<div class="ref-card"><p class="ref-t">${esc(R.title || 'Refer friends')}</p>
        <p class="hint">${esc(R.text || '')}</p>
        <div class="ref-code"><b>${esc(r.code)}</b><button type="button" class="btn btn--small" data-act="refshare" data-code="${esc(r.code)}" data-link="${esc(link)}"><span>${navigator.share ? 'Share' : 'Copy'}</span></button></div>
        <p class="ref-left">${r.friendsLeft > 0 ? `<b>${r.friendsLeft} more friend${r.friendsLeft === 1 ? '' : 's'}</b>, ${r.left} points left to earn` : 'You reached the most points from referrals. Thank you!'}</p></div>
      ${r.referredBy ? `<p class="hint ref-by">You were referred by <b>${esc(r.referredBy.name)}</b>${r.referredBy.welcome === 'used' ? ` and got ${rs(r.welcome)} off your first order.` : ` · ${rs(r.welcome)} off your first order.`}</p>` : ''}
      ${r.canEnter ? `<form class="form form--solo" data-form="refcode" novalidate><label class="f"><span>Has a friend given you a code?</span><input name="code" maxlength="12" autocapitalize="characters" autocomplete="off" placeholder="PM…" value="${esc(store.get('pm_ref', ''))}"></label>
        <button class="btn btn--ghost" type="submit"><span>Use the code</span></button><p class="hint">${rs(r.welcome)} off your first order. You can add a code until your first order.</p><p class="form-msg" role="alert"></p></form>` : ''}
      <h3 class="ref-h">Friends you referred</h3>
      ${r.friends.length ? `<ul class="ref-list">${r.friends.map((f) => `<li><span><b>${esc(f.name)}</b> <small>${esc(when(f.at))}</small></span><span class="ref-st is-${esc(f.status)}">${esc(st[f.status] || f.status)}</span></li>`).join('')}</ul>` : '<p class="empty">Nobody yet. Share your code!</p>'}`;
  }
  function avatarHtml(me, big) {
    const pic = me && me.photo ? `<img src="${esc(me.photo)}" alt="">` : `<span>${esc(((me && (me.name || me.username)) || '?').trim().charAt(0).toUpperCase())}</span>`;
    return `<span class="avatar${big ? ' avatar--big' : ''}">${pic}</span>`;
  }
  function ordersViewHtml() {
    const list = allOrders();
    const ph = store.get('pm_phone', '');
    const look = signedIn() ? '' : `<form class="form form--solo acct-look" data-form="lookup" novalidate>
        <label class="f"><span>Your phone number</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="98XXXXXXXX" value="${esc(ph)}" required></label>
        <button class="btn" type="submit"><span>Show my orders</span></button>
        <p class="hint">Shows the orders made with this number on this phone or computer. ${codesOn() ? 'Sign in to see them on any device.' : ''}</p>
        <p class="form-msg" role="alert"></p></form>`;
    const pts = signedIn() ? pointsCardHtml(A.me.points, A.me.canSpend) : (A.look ? pointsCardHtml(A.look.points, false) : '');
    return `${look}${pts}${list.length ? `<div class="ocards">${list.map(orderCardHtml).join('')}</div>` : '<p class="empty">No orders yet on this phone. Orders you send appear here and update by themselves.</p>'}${accountCta()}`;
  }
  function accountCta() {
    if (signedIn() || !A.cfg || !A.cfg.on) return '';
    if (!codesOn()) return `<p class="hint acct-soon">${esc((S.c.accounts || {}).text || '')} Accounts open soon.</p>`;
    return `<div class="acct-cta"><p><b>${esc((S.c.accounts || {}).title || 'Your account')}</b><br><span class="hint">${esc((S.c.accounts || {}).text || '')}</span></p>
      <div class="row"><button type="button" class="btn" data-act="account" data-id="signup"><span>Create an account</span></button><button type="button" class="btn btn--ghost" data-act="account" data-id="signin"><span>Sign in</span></button></div></div>`;
  }
  function pointsViewHtml() {
    const L = LY();
    const p = signedIn() ? A.me.points : A.look && A.look.points;
    // Next build (7 Dec 2026): the admin's own rules (one a line, Loyalty points > Rules), else written from the numbers.
    const own = String(L.rules || '').split('\n').map((x) => x.trim()).filter(Boolean);
    const R = S.c.referral || {};
    const rules = own.length ? own : [`Every finished order gives you ${Number(L.percent) || 0}% back as points.`, `1 point = ${rs(Number(L.rupeesPerPoint) || 1)} off a later order${Number(L.minSpend) ? `, from ${Number(L.minSpend)} points` : ''}.`, 'To spend them, choose your points at checkout.', 'Points on orders paid at your door come once the rider hands the cash to the cafe.', `Points last ${Number(L.expiryMonths) || 12} months.`,
      ...(Number(L.birthdayPoints) ? [`${Number(L.birthdayPoints)} birthday points in your birthday week (with an account and your birthday in Settings).`] : []),
      ...(R.on !== false ? [`Refer a friend: they get ${rs(Number(R.welcome) || 100)} off their first order and you get ${Number(R.reward) || 100} points (up to ${Number(R.cap) || 500}).`] : []),
      'Points belong to your phone number: give it when you order, even at your table.'];
    const how = `<h3 class="pts-h">How points work</h3><ul class="pts-how">${rules.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    const hist = p && Array.isArray(p.history) && p.history.length ? `<h3 class="pts-h">History</h3><ul class="pts-hist">${p.history.map((l) => `<li><span><b>${esc(l.what)}</b>${l.order ? ` <small>${esc(l.order)}</small>` : ''}<small>${esc(new Date(l.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }))}${l.note ? ` · ${esc(l.note)}` : ''}</small></span><b class="${l.amount < 0 ? 'neg' : 'pos'}">${l.amount > 0 ? '+' : ''}${l.amount}</b></li>`).join('')}</ul>` : '';
    const note = signedIn() && A.me.me.phone && !A.me.canSpend ? `<p class="hint acct-warn">Show this screen at the counter once so staff can confirm your phone number ${esc(A.me.me.phone)}. After that you can use your points straight from checkout.</p>` : signedIn() && !A.me.me.phone ? '<p class="hint acct-warn">Add your phone number in Settings: points are kept by phone number.</p>' : '';
    // Test round 7 Dec 2026 (W6): an account whose phone is not confirmed yet sees why there is no total, and how to fix it.
    const wait = signedIn() && !p && A.me.me.phone ? `<div class="pts-card pts-card--wait"><span class="pts-ic">${ICON.gift}</span><div><p class="pts-t">${esc(L.title || 'Pick Me points')}</p>
      <p class="hint">Your points and their history show here once your phone number ${esc(A.me.me.phone)} is confirmed.</p>
      ${A.cfg && A.cfg.sms ? '<button type="button" class="btn btn--small btn--ghost" data-act="account" data-id="settings"><span>Confirm my phone by SMS</span></button>' : '<p class="hint">Show this screen at the counter once and staff will confirm it.</p>'}</div></div>` : '';
    return `${wait || pointsCardHtml(p, signedIn() && A.me.canSpend)}${wait ? '' : note}${!signedIn() && !p ? '<p class="hint">Type your phone number under Orders to see its points.</p>' : ''}${hist}${how}${accountCta()}`;
  }
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function settingsHtml() {
    const me = signedIn() ? A.me.me : null;
    const faq = ((S.c.faq && S.c.faq.items) || []).filter((q) => q && q.show !== false && String(q.q || '').trim());
    const general = `<section class="set-group"><h3>Help and information</h3>
        <button type="button" class="set-row" data-act="cafechat">${ICON.chat}<span>Help (Chat with us)</span></button>
        ${faq.length ? `<button type="button" class="set-row" data-act="account" data-id="faq">${ICON.receipt}<span>${esc((S.c.faq && S.c.faq.title) || 'Questions and answers')}</span></button>` : ''}
        <button type="button" class="set-row" data-act="chat">${ICON.chat}<span>Contact us</span></button>
        <a class="set-row" href="/privacy">${ICON.lock}<span>Privacy policy</span></a>
        ${S.c.appCard && S.c.appCard.show !== false ? `<a class="set-row" href="/#get-app" data-act="close">${ICON.download}<span>Get the app</span></a>` : ''}
        <p class="hint set-about">${esc(S.c.brand.name)} website · version 11</p></section>`;
    if (!me) {
      const ph = store.get('pm_phone', '');
      return `${accountCta()}<section class="set-group"><h3>This device</h3>
          <p class="hint">${ph ? `Phone number kept on this device: <b>${esc(ph)}</b>` : 'No phone number kept on this device.'}</p>
          <div class="row">${ph ? '<button type="button" class="btn btn--small btn--ghost" data-act="forgetphone"><span>Forget my phone number</span></button>' : ''}${myOrders().length ? '<button type="button" class="btn btn--small btn--ghost" data-act="forgetorders"><span>Clear my orders from this device</span></button>' : ''}</div>
        </section>${general}`;
    }
    const [bm, bd] = (me.birthday || '').split('-').map(Number);
    return `<section class="set-group set-photo">${avatarHtml(me, true)}<div><h3>Profile photo</h3>
        <div class="row"><button type="button" class="btn btn--small btn--ghost" data-act="photopick"><span>${me.photo ? 'Change photo' : 'Add a photo'}</span></button>${me.photo ? '<button type="button" class="btn btn--small btn--ghost" data-act="photoremove"><span>Remove</span></button>' : ''}</div>
        <input id="acct-photo" type="file" accept="image/jpeg,image/png" hidden></div></section>
      <form class="form set-group" data-form="profile" novalidate><h3>Your details</h3>
        <label class="f"><span>Name</span><input name="name" maxlength="80" autocomplete="name" value="${esc(me.name)}"></label>
        <label class="f"><span>Phone number ${me.phone ? (me.phoneVerified ? '<small class="ok">confirmed</small>' : '<small>not confirmed yet</small>') : ''}</span><input name="phone" type="tel" inputmode="tel" maxlength="20" autocomplete="tel" value="${esc(me.phone)}" placeholder="98XXXXXXXX"></label>
        <label class="f f--wide"><span>Delivery address</span><textarea name="address" rows="2" maxlength="300" placeholder="Tole, landmark, ward">${esc(me.address)}</textarea></label>
        ${FEATURE('mapPin') ? `<div class="f f--wide" id="acct-pin">${acctPinHtml(me)}</div>` : ''}
        <div class="f"><span>Birthday ${me.birthday ? '<small>(ask us to change it)</small>' : '<small>(for birthday points; can be set once)</small>'}</span>
          <div class="row row--tight"><select name="bmonth" aria-label="Birthday month"${me.birthday ? ' disabled' : ''}><option value="">Month</option>${MONTHS.map((m, i) => `<option value="${i + 1}"${bm === i + 1 ? ' selected' : ''}>${m}</option>`).join('')}</select>
          <select name="bday" aria-label="Birthday day"${me.birthday ? ' disabled' : ''}><option value="">Day</option>${Array.from({ length: 31 }, (x, i) => `<option${bd === i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></div></div>
        <label class="f"><span>Login ID (optional; you can also sign in with your email or phone)</span><input name="username" maxlength="60" autocapitalize="off" autocomplete="username" value="${esc(me.username)}"></label>
        <label class="set-check"><input type="checkbox" name="offers"${me.prefs.offers ? ' checked' : ''}><span>Tell me about offers and new specials</span></label>
        <p class="form-msg" role="alert"></p><button class="btn" type="submit"><span>Save my details</span></button></form>
      ${A.cfg && A.cfg.sms && me.phone && !me.phoneVerified ? `<form class="form set-group" data-form="confirmphone" novalidate><h3>Confirm my phone number</h3>
        <p class="hint">We send a code by SMS to <b>${esc(me.phone)}</b>. With a confirmed phone you can use your points straight from checkout.</p>
        ${A.su.phone ? `<label class="f"><span>The code we sent to <span class="keepcase">${esc(A.su.phone)}</span></span><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label>` : ''}
        <p class="form-msg" role="alert"></p><button class="btn btn--ghost" type="submit"><span>${A.su.phone ? 'Confirm my phone' : 'Send me a code'}</span></button></form>` : ''}
      <form class="form set-group" data-form="password" novalidate><h3>Account and security: password</h3>
        ${me.hasPassword ? '<label class="f"><span>Current password</span><input name="current" type="password" autocomplete="current-password" required></label>' : ''}
        <label class="f"><span>New password</span><input name="password" type="password" autocomplete="new-password" required minlength="4" placeholder="At least 4 characters"></label>
        <p class="form-msg" role="alert"></p><button class="btn btn--ghost" type="submit"><span>Change password</span></button>
        ${codesOn() ? '<button type="button" class="link-btn" data-act="account" data-id="reset"><span>Forgot password?</span></button>' : ''}</form>
      <form class="form set-group" data-form="newemail" novalidate><h3>Email</h3>
        <p class="hint">${me.email ? `Now: <b>${esc(me.email)}</b>` : 'No email yet.'}</p>
        ${A.su.change ? `<label class="f"><span>Code we sent to ${esc(A.su.change)}</span><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label>` : '<label class="f"><span>New email</span><input name="to" type="email" autocomplete="email" maxlength="120" required></label>'}
        <p class="form-msg" role="alert"></p><button class="btn btn--ghost" type="submit"><span>${A.su.change ? 'Confirm the new email' : 'Send me a code'}</span></button></form>
      <section class="set-group"><h3>Account</h3>
        <button type="button" class="set-row" data-act="signout">${ICON.lock}<span>Sign out</span></button>
        <button type="button" class="set-row set-row--bad" data-act="deleteacct">${ICON.x}<span>Delete my account</span></button>
        <p class="hint">Deleting your account removes your login, details and points. Your past orders stay in the cafe's records without your account.</p>
      </section>${general}`;
  }
  // 10 Dec 2026 (15 Dec plan item 1, website part): the saved delivery address can carry a map pin, as in the app.
  // The pin belongs to the first saved address (the one the website shows); checkout starts from it.
  function acctPinOf(me) {
    if (S.acctPin !== undefined && S.acctPinFor === (me && me.id)) return S.acctPin;
    const a = me && Array.isArray(me.addresses) ? me.addresses[0] : null;
    return a && Number.isFinite(Number(a.lat)) && (a.lat || a.lng) ? { lat: Number(a.lat), lng: Number(a.lng) } : null;
  }
  function acctPinHtml(me) {
    const p = acctPinOf(me);
    return p
      ? `<p class="pin-set">${ICON.pin}<span>Pinned on the map · ${kmText(p)} from the cafe</span></p><div class="row"><button type="button" class="btn btn--ghost btn--small" data-act="acct-pin"><span>Move the pin</span></button><button type="button" class="btn btn--ghost btn--small" data-act="acct-unpin"><span>Remove the pin</span></button></div>`
      : `<button type="button" class="btn btn--ghost btn--small" data-act="acct-pin">${ICON.pin}<span>Pin it on the map</span></button><p class="hint">Helps our rider find you. Press Save my details after pinning.</p>`;
  }
  function signinHtml() {
    return `<form class="form" data-form="signin" novalidate>${googleHtml()}
        <label class="f f--wide"><span>Login ID, email or phone</span><input name="id" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="username" maxlength="120" required autofocus></label>
        <label class="f f--wide"><span>Password</span><input name="password" type="password" autocomplete="current-password" required></label>
        <p class="form-msg f--wide" role="alert"></p>
        <button class="btn f--wide" type="submit"><span>Sign in</span></button>
        ${codesOn() ? `<div class="row f--wide"><button type="button" class="link-btn" data-act="account" data-id="reset"><span>Forgot password?</span></button>${A.cfg && A.cfg.sms ? '<button type="button" class="link-btn" data-act="acctalt" data-id=""><span>Sign in with a code by SMS</span></button>' : ''}</div>` : ''}
        <button type="button" class="link-btn f--wide" data-act="account" data-id="orders"><span>Back</span></button>
      </form>`;
  }
  const smsMain = () => Boolean(A.cfg && A.cfg.sms);
  function phoneinHtml() {
    const st = A.su.phonein || {};
    const isUp = A.view === 'signup';
    const first = !st.to ? `<label class="f f--wide"><span>Mobile number</span><input name="to" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="98XXXXXXXX" value="${esc(store.get('pm_phone', ''))}" required autofocus></label>
        <p class="hint f--wide">${isUp ? 'We text you a 6-digit code. Your number is your account.' : 'We text you a 6-digit code. New here? The same code makes your account.'}</p>` : codeSteps('phonein');
    const more = st.to && st.isNew ? `<label class="f"><span>Your name (optional)</span><input name="name" maxlength="80" autocomplete="name"></label>
        ${refOn() ? `<label class="f"><span>Friend's referral code (optional)</span><input name="ref" maxlength="12" autocapitalize="characters" autocomplete="off" placeholder="PM…" value="${esc(store.get('pm_ref', ''))}"></label>` : ''}` : '';
    return `<form class="form" data-form="phonein" novalidate>${!st.to ? googleHtml() : ''}${first}${more}
        <p class="form-msg f--wide" role="alert"></p>
        <button class="btn f--wide" type="submit"><span>${!st.to ? 'Send me a code' : st.isNew ? 'Create my account' : 'Sign in'}</span></button>
        <button type="button" class="link-btn f--wide" data-act="acctalt" data-id="${isUp ? 'mail' : 'pw'}"><span>${isUp ? 'Use my email instead' : 'Sign in with a password or email'}</span></button>
      </form>`;
  }
  // Next build (7 Dec 2026): sign in with a 6-digit code by SMS (or email) instead of the password.
  function codeinHtml() {
    const st = A.su.codein || {};
    return `<form class="form" data-form="codein" novalidate>${codeSteps('codein')}
        <p class="form-msg f--wide" role="alert"></p>
        <button class="btn f--wide" type="submit"><span>${!st.to ? 'Send me a code' : 'Sign in'}</span></button>
        <button type="button" class="link-btn f--wide" data-act="account" data-id="signin"><span>Sign in with my password</span></button>
      </form>`;
  }
  // Next build (7 Dec 2026): questions and answers (admin: Questions and answers (FAQ)).
  function faqHtml() {
    const list = ((S.c.faq && S.c.faq.items) || []).filter((q) => q && q.show !== false && String(q.q || '').trim());
    return `<div class="faq">${list.map((q) => `<details class="faq-q"><summary>${esc(q.q)}</summary><p>${esc(q.a)}</p></details>`).join('') || '<p class="empty">No questions yet.</p>'}</div>
      <p class="hint">Still a question? <button type="button" class="link-btn" data-act="cafechat"><span>Help (Chat with us)</span></button></p>`;
  }
  const toLabel = () => (A.cfg && A.cfg.sms ? 'Email or phone number' : 'Email');
  function codeSteps(kind) {
    const st = A.su[kind] || {};
    if (!st.to) return `<label class="f f--wide"><span>${toLabel()}</span><input name="to" ${A.cfg && A.cfg.sms ? 'inputmode="email"' : 'type="email"'} autocomplete="email" autocapitalize="off" maxlength="120" required autofocus></label>
      <p class="hint f--wide">We send you a 6-digit code.</p>`;
    // W9: the address keeps its own letters (labels are in capitals), and an SMS code gets SMS words.
    const bySms = /^[+0-9\s-]+$/.test(String(st.to || ''));
    if (!st.ticket) return `<label class="f f--wide"><span>The code we sent to <span class="keepcase">${esc(st.to)}</span></span><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required autofocus></label>
      <p class="hint f--wide">${bySms ? 'No SMS after a minute? ' : 'Not there? Check your spam folder, or '}<button type="button" class="link-btn" data-act="restart" data-id="${kind}"><span>${bySms ? 'Use another number' : 'use another address'}</span></button>.</p>`;
    return '';
  }
  function signupHtml() {
    const st = A.su.signup || {};
    const ph = store.get('pm_phone', '');
    const more = st.ticket ? `<p class="hint f--wide">${esc(st.to)} is confirmed. Now choose how you sign in.</p>
        <label class="f"><span>Your name</span><input name="name" maxlength="80" autocomplete="name"></label>
        ${st.kind === 'phone' ? '' : `<label class="f"><span>Phone number (for points)</span><input name="phone" type="tel" inputmode="tel" maxlength="20" autocomplete="tel" value="${esc(ph)}" placeholder="98XXXXXXXX"></label>`}
        <label class="f"><span>Login ID (optional, any name you like)</span><input name="username" maxlength="60" autocapitalize="off" autocomplete="username"></label>
        <label class="f"><span>Password</span><input name="password" type="password" autocomplete="new-password" required minlength="4" placeholder="At least 4 characters"></label>
        <label class="set-check f--wide"><input type="checkbox" name="offers"><span>Tell me about offers and new specials</span></label>
        ${refOn() ? `<label class="f"><span>Friend's referral code (optional)</span><input name="ref" maxlength="12" autocapitalize="characters" autocomplete="off" placeholder="PM…" value="${esc(store.get('pm_ref', ''))}"></label>` : ''}` : '';
    return `<form class="form" data-form="signup" novalidate>${!st.to ? googleHtml() : ''}${codeSteps('signup')}${more}
        <p class="form-msg f--wide" role="alert"></p>
        <button class="btn f--wide" type="submit"><span>${!st.to ? 'Send me a code' : !st.ticket ? 'Check the code' : 'Create my account'}</span></button>
        <button type="button" class="link-btn f--wide" data-act="account" data-id="signin"><span>I already have an account</span></button>
      </form>`;
  }
  function resetHtml() {
    const st = A.su.reset || {};
    return `<form class="form" data-form="reset" novalidate>${codeSteps('reset')}
        ${st.ticket ? '<label class="f f--wide"><span>New password</span><input name="password" type="password" autocomplete="new-password" required minlength="4" placeholder="At least 4 characters" autofocus></label>' : ''}
        <p class="form-msg f--wide" role="alert"></p>
        <button class="btn f--wide" type="submit"><span>${!st.to ? 'Send me a code' : !st.ticket ? 'Check the code' : 'Save the new password'}</span></button>
        <button type="button" class="link-btn f--wide" data-act="account" data-id="signin"><span>Back</span></button>
      </form>`;
  }
  async function codeStep(kind, d, purpose) {
    const st = A.su[kind] = A.su[kind] || {};
    if (!st.to) {
      const r = await call('POST', '/api/account/code', { to: d.to, purpose });
      st.to = r.to; st.kind = r.by === 'sms' ? 'phone' : 'email';
      paintAccount();
      return false;
    }
    if (!st.ticket) {
      const r = await call('POST', '/api/account/verify', { to: st.to, code: d.code, purpose });
      st.ticket = r.ticket;
      paintAccount();
      return false;
    }
    return true;
  }
  async function signedInNow(r) {
    A.me = await call('GET', `/api/account/me?device=${DEVICE}`);
    if (!A.me.me) A.me = null;
    A.su = {};
    paintAccountBtn();
    A.view = 'orders';
    paintAccount();
    toast(r && r.created ? 'Your account is ready.' : 'You are signed in.');
  }
  Object.assign(FORMS, {
    async refcode(d) {
      await call('POST', '/api/account/referral', { code: d.code });
      store.set('pm_ref', '');
      A.ref = null;
      toast(`Done! ${rs((S.c.referral || {}).welcome || 100)} comes off your first order.`);
      paintAccount();
    },
    async lookup(d) {
      const p = normPhone(d.phone);
      if (!p) throw new Error('Please type your phone number.');
      store.set('pm_phone', p);
      A.look = await call('POST', '/api/lookup', { phone: p, device: DEVICE });
      paintAccount();
      if (!A.look.orders.length) toast('No orders with this number from this device yet. If you have an account, sign in to see them all.');
    },
    async signin(d) {
      const r = await call('POST', '/api/account/login', { id: d.id, password: d.password });
      await signedInNow(r);
    },
    async signup(d, form) {
      if (!(await codeStep('signup', d, 'signup'))) return;
      const st = A.su.signup;
      const r = await call('POST', '/api/account/register', { ticket: st.ticket, name: d.name, phone: d.phone, username: d.username, password: d.password, offers: Boolean(form.elements.offers && form.elements.offers.checked), ref: d.ref || '' });
      if (d.phone) store.set('pm_phone', normPhone(d.phone));
      r.created = true;
      if (d.ref && !r.refError) store.set('pm_ref', '');
      await signedInNow(r);
      if (r.refError) toast(r.refError);
    },
    async reset(d) {
      if (!(await codeStep('reset', d, 'reset'))) return;
      const r = await call('POST', '/api/account/reset', { ticket: A.su.reset.ticket, password: d.password });
      await signedInNow(r);
    },
    async profile(d, form) {
      const body = { name: d.name, phone: d.phone, address: d.address, username: d.username, prefs: { orderUpdates: true, offers: Boolean(form.elements.offers.checked) }, device: DEVICE };
      if (FEATURE('mapPin')) {
        // The first saved address follows the box and the pin; the app's other saved addresses stay as they are.
        const list = Array.isArray(A.me.me.addresses) ? A.me.me.addresses.slice() : [];
        const pin = acctPinOf(A.me.me);
        const text = String(d.address || '').trim();
        if (pin && !text) throw new Error('Please also write the address (tole, landmark) that goes with the pin.');
        if (text) list[0] = { ...(list[0] || { label: 'Home' }), text, lat: pin ? pin.lat : undefined, lng: pin ? pin.lng : undefined };
        else if (list.length) list.shift();
        body.addresses = list.map((a) => { const o = { ...a }; if (o.lat === undefined) { delete o.lat; delete o.lng; } return o; });
      }
      if (!A.me.me.birthday && d.bmonth && d.bday) body.birthday = `${String(d.bmonth).padStart(2, '0')}-${String(d.bday).padStart(2, '0')}`;
      A.me = await call('PATCH', '/api/account/me', body);
      S.acctPin = undefined;
      if (d.phone) store.set('pm_phone', normPhone(d.phone));
      paintAccount();
      toast('Saved.');
    },
    async password(d, form) {
      await call('PATCH', '/api/account/me', { current: d.current, password: d.password, device: DEVICE });
      form.reset();
      return 'Your password is changed.';
    },
    async phonein(d) {
      const st = A.su.phonein = A.su.phonein || {};
      if (!st.to) {
        const to = String(d.to || '').replace(/[\s-]/g, '');
        if (!/^(\+?977)?9[678]\d{8}$/.test(to)) throw new Error('Please enter your mobile number (98XXXXXXXX).');
        const r = await call('POST', '/api/account/code', { to, purpose: 'login' });
        st.to = r.to; st.isNew = Boolean(r.isNew); paintAccount(); return;
      }
      const v = await call('POST', '/api/account/verify', { to: st.to, code: d.code, purpose: 'login' });
      const r = await call('POST', '/api/account/code-login', { ticket: v.ticket, ...(st.isNew ? { name: d.name || '', ref: d.ref || '' } : {}) });
      A.su.phonein = {};
      await signedInNow(r);
    },
    async codein(d) {
      const st = A.su.codein = A.su.codein || {};
      if (!st.to) { const r = await call('POST', '/api/account/code', { to: d.to, purpose: 'login' }); st.to = r.to; paintAccount(); return; }
      const v = await call('POST', '/api/account/verify', { to: st.to, code: d.code, purpose: 'login' });
      const r = await call('POST', '/api/account/code-login', { ticket: v.ticket });
      await signedInNow(r);
    },
    async confirmphone(d) {
      const ph = A.me.me.phone;
      if (!A.su.phone) {
        const r = await call('POST', '/api/account/code', { to: ph, purpose: 'change' });
        A.su.phone = r.to;
        paintAccount();
        return;
      }
      const v = await call('POST', '/api/account/verify', { to: A.su.phone, code: d.code, purpose: 'change' });
      A.me = await call('POST', '/api/account/email', { ticket: v.ticket, device: DEVICE });
      A.su.phone = '';
      paintAccount();
      toast('Your phone number is confirmed.');
    },
    async newemail(d) {
      if (!A.su.change) {
        const r = await call('POST', '/api/account/code', { to: d.to, purpose: 'change' });
        A.su.change = r.to;
        paintAccount();
        return;
      }
      const v = await call('POST', '/api/account/verify', { to: A.su.change, code: d.code, purpose: 'change' });
      A.me = await call('POST', '/api/account/email', { ticket: v.ticket, device: DEVICE });
      A.su.change = '';
      paintAccount();
      toast('Your email is changed.');
    },
  });
  Object.assign(ACT, {
    account(el) {
      const v = el.dataset.id || (signedIn() ? 'orders' : 'orders');
      A.alt = '';
      if ($('.modal--acct')) {
        const was = A.view;
        const form = (x) => ['signin', 'signup', 'reset', 'codein', 'faq'].includes(x);
        if (v === was) return;
        // Back from Sign in / Create account / Forgot password returns to the view before it.
        if (form(v)) navPush('step', () => { A.view = was; paintAccount(); });
        else if (form(was) && navTop() && navTop().tag === 'step') NAV.stack[NAV.stack.length - 1] = { tag: 'skip', undo: () => history.back() };
        A.view = v; paintAccount(); const m = $('.modal--acct'); if (m) m.scrollTop = 0;
      } else openAccount(v);
    },
    restart(el) { A.su[el.dataset.id] = {}; paintAccount(); },
    acctalt(el) { A.alt = el.dataset.id || ''; paintAccount(); },
    async fav(el) {
      const on = await toggleFav(el.dataset.id);
      $$(`.fav[data-id="${CSS.escape(el.dataset.id)}"]`).forEach((b) => { b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
      toast(on ? 'Added to your favourites.' : 'Taken off your favourites.');
      if (!S.q.trim()) { const had = $('.tab[data-id="favs"]'); if (!had || S.tab === 'favs' || !favIds().length) redrawMenu(); }
    },
    async refshare(el) {
      const text = `Try Pick Me Cafe in Hetauda! Use my code ${el.dataset.code} for Rs. ${(S.c.referral || {}).welcome || 100} off your first order: ${el.dataset.link}`;
      try {
        if (navigator.share) await navigator.share({ title: 'Pick Me Cafe', text });
        else { await navigator.clipboard.writeText(text); toast('Copied. Paste it to your friend.'); }
      } catch (e) { /* closed the share sheet */ }
    },
    photopick() { const f = $('#acct-photo'); if (f) f.click(); },
    async photoremove() {
      try { await call('DELETE', '/api/account/photo'); A.me.me.photo = ''; paintAccount(); paintAccountBtn(); } catch (e) { toast(e.message); }
    },
    async signout() { await call('POST', '/api/account/logout').catch(() => {}); A.me = null; paintAccountBtn(); A.view = 'orders'; paintAccount(); toast('Signed out.'); },
    deleteacct(el) {
      askSure(el, 'Delete your account? Your login, details and points are removed. This cannot be undone.', 'Yes, delete my account', () => ACT.deleteacctyes(), 'Keep my account');
    },
    async deleteacctyes() {
      try { await call('DELETE', '/api/account/me'); A.me = null; paintAccountBtn(); A.view = 'orders'; paintAccount(); toast('Your account is deleted.'); } catch (e) { toast(e.message); }
    },
    // W13: ask in the page's own words and look (the browser's grey confirm box looked out of place).
    cancelorder(el) {
      const box = el.closest('.cancelbox');
      if (!box) return ACT.cancelyes(el);
      A.cancelAsk = el.dataset.id;
      box.classList.add('is-asking');
      el.hidden = true;
      if (!$('.cancel-ask', box)) box.insertAdjacentHTML('afterbegin', cancelAskHtml(el.dataset.id, el.dataset.key));
      const yes = $('[data-act="cancelyes"]', box); if (yes) yes.focus();
    },
    cancelkeep(el) {
      A.cancelAsk = '';
      const box = el.closest('.cancelbox');
      if (!box) return;
      const ask = $('.cancel-ask', box); if (ask) ask.remove();
      const b = $('[data-act="cancelorder"]', box); if (b) b.hidden = false;
      box.classList.remove('is-asking');
    },
    async cancelyes(el) {
      el.disabled = true;
      try {
        await post(`/api/orders/${encodeURIComponent(el.dataset.id)}/cancel`, { key: el.dataset.key });
        toast('Your order is cancelled.');
        const live = A.live[el.dataset.id];
        if (live) { live.status = 'cancelled'; live.cancelledBy = 'customer'; live.cancelLeft = 0; }
        closeLayer();
        refreshLive();
      } catch (e) {
        el.disabled = false;
        toast(e.message);
        refreshLive();
      }
    },
    forgetphone() { store.set('pm_phone', null); A.look = null; paintAccount(); },
    forgetorders(el) { askSure(el.closest('.row') || el, 'Clear your orders from this device?', 'Yes, clear them', () => { store.set('pm_orders', null); A.live = {}; A.look = null; paintLivePill(); paintAccount(); }, 'Keep them'); },
    again(el) {
      const o = allOrders().find((x) => x.id === el.dataset.id);
      if (!o) return;
      let added = 0;
      let missing = 0;
      for (const l of o.lines || []) {
        if (!l.itemId || l.whole) continue;
        const f = findPrice(l.itemId, l.label);
        if (!f || f.item.available === false || !(Number(f.price.price) > 0)) { missing += 1; continue; }
        addToCart(l.itemId, l.label || '', l.qty, false, l.extraIds || []);
        added += 1;
      }
      if (!added) return toast('These items are not on the menu right now.');
      bump();
      openLayer(cartHtml());
      toast(missing ? `Added. ${missing} item${missing === 1 ? ' is' : 's are'} not on the menu right now.` : 'Added to your order.');
    },
    async tcall(el) {
      if (!TABLE) return;
      try {
        const r = await call('POST', '/api/table-call', { table: TABLE, kind: el.dataset.id });
        toast(r.again ? 'We already got that. Someone is coming.' : ({ staff: 'Someone is coming to your table.', bill: 'We are bringing your bill.', water: 'Water is on its way.' })[el.dataset.id] || 'Sent.');
      } catch (e) { toast(e.message); }
    },
    copywifi(el) {
      const t = el.dataset.id || '';
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => toast('Wi-Fi password copied.')).catch(() => toast(t));
      else toast(t);
    },
  });

  /* checkout: points, and the details we already know */
  const ptsCache = {};
  async function checkoutPoints(force) {
    const box = $('#co-points');
    const form = $('form[data-form=checkout]');
    if (!box || !form) return;
    if (!pointsOn()) { box.innerHTML = ''; return; }
    const phone = normPhone(form.elements.phone.value);
    const L = LY();
    const value = Number(L.rupeesPerPoint) || 1;
    const lines = cartLines();
    const sub = lines.reduce((s, l) => s + l.price * l.qty, 0);
    const earn = Math.floor(sub * (Number(L.percent) || 0) / 100 / value);
    let bal = 0;
    let sure = false;
    if (phone && signedIn() && A.me.me.phone === phone && A.me.points) { bal = A.me.points.balance; sure = A.me.canSpend; }
    else if (phone) {
      if (!(phone in ptsCache) || force) {
        ptsCache[phone] = null;
        try { const r = await call('POST', '/api/lookup', { phone, device: DEVICE }); ptsCache[phone] = r.points ? r.points.balance : 0; } catch (e) { ptsCache[phone] = 0; }
      }
      bal = ptsCache[phone] || 0;
    }
    const method = ($('input[name=method]:checked', form) || {}).value || 'later';
    const use = Math.min(bal, Math.floor(Math.max(0, sub - welcomeNow(sub)) / value));
    const was = $('input[name=usePoints]', box);
    const ticked = was ? was.checked : false;
    const canUse = use >= (Number(L.minSpend) || 0) && use > 0 && (sure || method === 'later' || method === 'cod');
    box.innerHTML = `${canUse ? `<label class="pts-use"><input type="checkbox" name="usePoints" value="${use}"${ticked ? ' checked' : ''}><span>${ICON.gift}<span>Use ${use} of my ${bal} points <b>${rs(use * value)} off</b>${sure ? '' : '<small>Staff take them off at the counter.</small>'}</span></span></label>`
      : bal > 0 ? `<p class="hint">${ICON.gift} This number has ${bal} points.${use < (Number(L.minSpend) || 0) ? ` You can use them from ${Number(L.minSpend) || 0} points.` : ' To use them with Pay now, sign in first, or choose Pay later.'}</p>` : ''}
      ${earn > 0 ? `<p class="hint pts-earn">${phone ? `This order gives ${earn} points to ${esc(phone)} when it is done.` : `Add your phone number to get ${earn} points for this order.`}</p>` : ''}`;
    S.coPts = canUse && sure && ticked ? use * value : 0;
    const type = ($('input[name=type]:checked', form) || {}).value;
    $('#co-sum').innerHTML = sumHtml(type);
  }
  function fillKnown() {
    const form = $('form[data-form=checkout]');
    if (!form) return;
    const me = signedIn() ? A.me.me : null;
    const set = (k, v) => { const el = form.elements[k]; if (el && v && !el.value) el.value = v; };
    set('phone', (me && me.phone) || store.get('pm_phone', ''));
    set('name', me && me.name);
    set('address', me && me.address);
    // A pinned saved address gives the checkout its delivery spot (the customer can still change it).
    if (me && !S.coLoc) { const pin = acctPinOf(me); if (pin) { S.coLoc = { ...pin, acc: 0 }; paintPin(); feePaint(); } }
    S.coPts = 0;
    checkoutPoints();
  }
  document.addEventListener('input', (e) => {
    if (e.target.id === 'co-phone') { clearTimeout(checkoutPoints.t); checkoutPoints.t = setTimeout(() => checkoutPoints(), 600); }
  });
  document.addEventListener('change', (e) => {
    if (e.target.name === 'usePoints' || (e.target.closest && e.target.closest('form[data-form=checkout]') && e.target.name === 'method')) checkoutPoints();
  });

  /* "get the app" card under the map */
  // 13 Dec 2026: the footer names both stores once the app is out (App Store and Google Play links from the
  // Get the app card); while "Launching soon" or without links it keeps the one /app link.
  function appFootLinks(c) {
    const a = c.appCard || {};
    const ok = (u) => (/^https:\/\//.test(u || '') ? u : '');
    const ios = a.soon === false ? ok(a.appStore) : '';
    const play = a.soon === false ? ok(a.googlePlay) : '';
    if (!ios && !play) return '<a href="/app">Get the Pick Me app</a> · ';
    return `Get the app: ${ios ? `<a href="${esc(ios)}" target="_blank" rel="noopener">App Store</a>` : ''}${ios && play ? ' · ' : ''}${play ? `<a href="${esc(play)}" target="_blank" rel="noopener">Google Play</a>` : ''} · `;
  }
  function appCardHtml(c) {
    const a = c.appCard || {};
    const ok = (u) => (/^https:\/\//.test(u || '') ? u : '');
    const ios = ok(a.appStore);
    const play = ok(a.googlePlay);
    const apk = ok(a.apk);
    // "Launching soon" (27 Nov 2026, until the stores approve the app): the QR is blurred and both store
    // buttons show without a link. Switch it off in admin (Get the app card) when the app is out.
    const soon = a.soon !== false;
    if (a.show === false || !(soon || ios || play || apk)) return '';
    const soonBadge = (label, icon) => `<span class="store-badge store-badge--soon" role="img" aria-label="${esc(label)}: launching soon">${icon}<span><small>Launching soon</small>${esc(label)}</span></span>`;
    const APPLE = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.300 1.900-3.400 2-3.500-1.100-1.600-2.800-1.800-3.400-1.800-1.400-.1-2.800.9-3.500.9s-1.800-.9-3-.8c-1.500 0-3 .9-3.800 2.300-1.600 2.800-.4 7 1.200 9.200.8 1.100 1.700 2.400 2.900 2.300 1.200 0 1.600-.7 3-.7s1.800.7 3 .7c1.300 0 2.100-1.100 2.800-2.200.9-1.300 1.300-2.500 1.300-2.600 0 0-2.500-1-2.500-3.800zM14.200 5.800c.6-.8 1.100-1.900 1-3-1 0-2.100.7-2.800 1.500-.6.700-1.200 1.800-1 2.900 1 .1 2.100-.6 2.800-1.400z"/></svg>';
    const PLAY = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M4 2.800v18.400c0 .4.400.6.700.4L20.500 12.600c.3-.2.3-.7 0-.9L4.700 2.400C4.400 2.200 4 2.400 4 2.800z"/></svg>';
    if (soon) {
      return `<div class="get-app get-app--soon rv" id="get-app">
        <h3${ed('appCard.title')}>${esc(a.title || 'Get the app')}</h3>
        ${a.text ? `<p class="hint"${ed('appCard.text')}>${esc(a.text)}</p>` : ''}
        <div class="get-app-card"><div class="get-app-qrbox"><img class="get-app-qr" src="/api/app-qr.svg" alt="" width="120" height="120" loading="lazy"><b>Launching soon</b></div><p>The ${esc(c.brand.name)} app is launching soon on the App Store and Google Play.</p></div>
        <div class="store-badges">${soonBadge('App Store', APPLE)}${soonBadge('Google Play', PLAY)}</div>
        ${a.betaText !== '' ? `<p class="get-app-beta"><span${ed('appCard.betaText')}>${esc(a.betaText || 'Want to try the app before the launch?')}</span> <a href="${esc(waLink(c, 'Hello ' + c.brand.name + ', I would like to be a beta tester of your app. My phone is: iPhone / Android'))}" target="_blank" rel="noopener">${ICON.whatsapp}<span>WhatsApp us to be a beta tester</span></a></p>` : ''}
      </div>`;
    }
    const badge = (url, img, label, icon) => (url ? `<a class="store-badge" href="${esc(url)}" target="_blank" rel="noopener">${safeUrl(img) ? `<img src="${esc(safeUrl(img))}" alt="${esc(label)}">` : `${icon}<span>${esc(label)}</span>`}</a>` : '');
    return `<div class="get-app rv" id="get-app">
        <h3${ed('appCard.title')}>${esc(a.title || 'Get the app')}</h3>
        ${a.text ? `<p class="hint"${ed('appCard.text')}>${esc(a.text)}</p>` : ''}
        <div class="get-app-card"><img class="get-app-qr" src="/api/app-qr.svg" alt="QR code for the ${esc(c.brand.name)} app" width="120" height="120" loading="lazy"><p${ed('appCard.qrText')}>${esc(a.qrText || '')}</p></div>
        <div class="store-badges">${badge(ios, a.appStoreBadge, 'App Store', '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M16.400 12.600c0-2.300 1.900-3.400 2-3.500-1.100-1.600-2.800-1.800-3.400-1.800-1.400-.1-2.800.9-3.500.9s-1.800-.9-3-.8c-1.500 0-3 .9-3.800 2.300-1.600 2.800-.4 7 1.200 9.200.8 1.100 1.700 2.400 2.900 2.300 1.200 0 1.600-.7 3-.7s1.800.7 3 .7c1.300 0 2.100-1.100 2.800-2.200.9-1.300 1.300-2.500 1.300-2.600 0 0-2.500-1-2.500-3.800zM14.200 5.800c.6-.8 1.100-1.900 1-3-1 0-2.100.7-2.800 1.500-.6.700-1.200 1.800-1 2.900 1 .1 2.100-.6 2.800-1.400z"/></svg>')}
          ${badge(play, a.googlePlayBadge, 'Google Play', '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M4 2.800v18.400c0 .4.400.6.700.4L20.500 12.600c.3-.2.3-.7 0-.9L4.700 2.400C4.400 2.200 4 2.400 4 2.800z"/></svg>')}
          ${!play && apk ? badge(apk, '', 'Android app (download)', ICON.download) : ''}</div>
      </div>`;
  }

  /* table guests: Call staff, Bring the bill, Water please, and the Wi-Fi */
  function tableHelpHtml(c) {
    if (!TABLE || PREVIEW) return '';
    const t = c.tableHelp || {};
    const btns = FEATURE('tableButtons') && t.show !== false ? `<div class="tbl-btns">
        <button type="button" data-act="tcall" data-id="staff">${ICON.bell}<span>Call staff</span></button>
        <button type="button" data-act="tcall" data-id="bill">${ICON.receipt}<span>Bring the bill</span></button>
        <button type="button" data-act="tcall" data-id="water">${ICON.drop}<span>Water please</span></button></div>` : '';
    const wifi = t.wifiName ? `<p class="tbl-wifi">${ICON.wifi}<span>Wi-Fi <b>${esc(t.wifiName)}</b>${t.wifiPassword ? ` · password <b>${esc(t.wifiPassword)}</b>` : ''}</span>${t.wifiPassword ? `<button type="button" data-act="copywifi" data-id="${esc(t.wifiPassword)}">Copy</button>` : ''}</p>` : '';
    return btns || wifi ? `<div class="tbl-help">${btns}${wifi}</div>` : '';
  }

  /* menu items sold out today (staff tap it on the counter screen; back the next morning) */
  function markSoldOut(c) {
    const out = new Set(c.soldOut || []);
    if (!out.size) return;
    for (const g of c.menu.categories || []) for (const it of g.items || []) if (out.has(it.id)) { it.available = false; it.soldOut = true; }
  }


  /* ---------- version 12: Google sign-in, map pin, cash on delivery, live driver map ---------- */
  // Leaflet (free map library, copied into /vendor) with OpenStreetMap tiles. Loaded only when a map is needed.
  let leafletReady = null;
  function loadLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    if (leafletReady) return leafletReady;
    const v = window.PM_V || '';
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = `/vendor/leaflet/leaflet.css?v=${v}`;
    document.head.appendChild(css);
    leafletReady = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = `/vendor/leaflet/leaflet.js?v=${v}`;
      s.onload = () => res(window.L);
      s.onerror = () => { leafletReady = null; rej(new Error('The map could not load. Please check your internet.')); };
      document.head.appendChild(s);
    });
    return leafletReady;
  }
  const tiles = (L) => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' });
  const AREA = () => Object.assign({ lat: 27.4287, lng: 85.0322, radiusKm: 9 }, (S.c && S.c.delivery) || {});
  // Version 2.0.1 (owner, 2 Dec 2026): Rs 150 up to 9 km from the cafe, Rs 250 further (payment.farFee / farKm). The
  // server works it out again from the map pin; without a pin it is the near fee.
  const FAR = () => { const p = (S.c && S.c.payment) || {}; return Number(p.farKm) > 0 && Number(p.farFee) > 0 ? { km: Number(p.farKm), fee: Number(p.farFee) } : null; };
  // 4 Dec 2026 (owner): the fee follows the closest ROAD route (GET /api/delivery/quote, server/routes.js); the
  // straight line is only shown until the road answer comes, or when no route could be found.
  const sameSpot = (a, b) => a && b && Math.abs(a.lat - b.lat) < 2e-5 && Math.abs(a.lng - b.lng) < 2e-5;
  const quoteFor = (p) => (S.quote && sameSpot(S.quote, p) ? S.quote : null);
  let quoteTimer = null;
  function askQuote(p, done) {
    clearTimeout(quoteTimer);
    if (!p) return;
    const hit = quoteFor(p); if (hit) { if (done) done(hit); return; }
    quoteTimer = setTimeout(async () => {
      try {
        const r = await fetch(`/api/delivery/quote?lat=${p.lat}&lng=${p.lng}`);
        if (!r.ok) return;
        const j = await r.json();
        S.quote = Object.assign({ lat: p.lat, lng: p.lng }, j);
        if (done) done(S.quote);
      } catch (e) { /* the straight line stays */ }
    }, 450);
  }
  const kmText = (p) => { const q = quoteFor(p); return q && q.road ? `${q.km.toFixed(1)} km by road` : `${kmBetween(p, AREA()).toFixed(1)} km`; };
  function feeNow() {
    const near = Number(((S.c && S.c.payment) || {}).deliveryFee) || 0;
    const far = FAR();
    if (!far || !S.coLoc) return near;
    const q = quoteFor(S.coLoc); if (q && Number.isFinite(Number(q.fee))) return Number(q.fee);
    const km = kmBetween(S.coLoc, AREA());
    return Number.isFinite(km) && km > far.km ? far.fee : near;
  }
  const feeRule = () => { const far = FAR(); const near = Number(((S.c && S.c.payment) || {}).deliveryFee) || 0; return far ? `${rs(near)} up to ${far.km} km by road, ${rs(far.fee)} further`.replace(/Rs\. /g, 'Rs.\u00A0') : rs(near); };
  function kmBetween(a, b) {
    const r = (d) => (d * Math.PI) / 180;
    const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(h));
  }
  const pinIcon = (L, cls, label) => L.divIcon({ className: `pin pin--${cls}`, html: `<span>${label || ''}</span>`, iconSize: [34, 34], iconAnchor: [17, 34] });

  // Version 2.0.1: the Google map (public/js/gmap.js) when the server has a key; the free map below when it has not,
  // or when Google does not load. gmap.js is fetched only the first time a map is opened.
  let gmapReady = null;
  function loadGmap() {
    if (window.PMGoogleMap) return Promise.resolve(window.PMGoogleMap);
    if (!gmapReady) gmapReady = new Promise((res, rej) => { const s = document.createElement('script'); s.src = `/js/gmap.js?v=${window.PM_V || ''}`; s.onload = () => res(window.PMGoogleMap); s.onerror = () => { gmapReady = null; rej(new Error('no gmap')); }; document.head.appendChild(s); });
    return gmapReady;
  }
  async function openGooglePicker() {
    if (S.noGoogle) return false;
    let G;
    try { G = await loadGmap(); if (!(await G.key())) return false; } catch (e) { return false; }
    closeMapRaw();
    const area = AREA();
    const from = mpFrom();
    const start = from || { lat: area.lat, lng: area.lng };
    const box = document.createElement('div');
    box.id = 'map-pick';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Choose the delivery spot');
    box.innerHTML = `<div class="mp-top"><strong>Where should we deliver?</strong><span>Search a place, or move the map so the pin sits on your door. Satellite shows the houses.</span></div>
      <div id="mp-map"></div>
      <div class="mp-foot"><p class="hint" id="mp-info"></p>
        <div class="row"><button type="button" class="btn btn--ghost" data-act="mp-gps" aria-label="Use my location">${ICON.pin}<span>My location</span></button>
        <button type="button" class="btn" data-act="mp-ok"><span>${S.mpFor === 'account' ? 'Pin it here' : 'Deliver here'}</span></button>
        <button type="button" class="btn btn--ghost" data-act="mp-close"><span>Cancel</span></button></div></div>`;
    document.body.appendChild(box);
    navPush('map', closeMapRaw);
    const info = (p) => {
      const km = kmBetween(p, area);
      const out = Number(area.radiusKm) > 0 && km > Number(area.radiusKm);
      const far = FAR();
      const fee = far && km > far.km ? far.fee : Number((S.c.payment || {}).deliveryFee) || 0;
      const el = $('#mp-info'); if (!el) return;
      el.innerHTML = out ? `<b class="bad">${km.toFixed(1)} km away: outside our delivery area (Hetauda, up to ${area.radiusKm} km).</b>` : `${km.toFixed(1)} km from the cafe · delivery ${rs(fee)}.`;
      const ok = $('[data-act=mp-ok]', box); if (ok) ok.disabled = out;
      if (!out) askQuote({ lat: p.lat, lng: p.lng }, (q) => {
        const e2 = $('#mp-info'); if (!e2 || !$('#map-pick')) return;
        if (q.road) e2.innerHTML = `${q.km.toFixed(1)} km by road${q.min ? ` (about ${q.min} min)` : ''} · delivery ${rs(q.fee)}.`;
        if (S.mp && S.mp.google && q.poly && window.PMGoogleMap && window.PMGoogleMap.route) window.PMGoogleMap.route(S.mp.map, q.poly);
      });
    };
    try {
      const h = await G.open($('#mp-map'), { cafe: area, radiusKm: area.radiusKm, start, zoom: from ? 17 : 14, wide: !from, onMove: info, onFail: () => { S.noGoogle = true; if ($('#map-pick')) { closeMapRaw(); openMapPicker(); } } });
      S.mp = { map: h.map, pin: h.pin, acc: 0, google: true };
    } catch (e) {
      S.noGoogle = true; closeMapRaw(); return false; // the free map opens instead
    }
    info(start);
    if (!from) ACT['mp-gps'](true);
    return true;
  }
  // Choose the delivery spot: a full-screen map with a pin that can be dragged, and "Use my location".
  // Where the map starts: the checkout's pin, or the saved address's pin when the account opens it.
  const mpFrom = () => (S.mpFor === 'account' ? acctPinOf(A.me && A.me.me) : S.coLoc);
  async function openMapPicker() {
    if (await openGooglePicker()) return;
    let L;
    try { L = await loadLeaflet(); } catch (e) { return toast(e.message); }
    closeMapRaw();
    const area = AREA();
    const from = mpFrom();
    const start = from || { lat: area.lat, lng: area.lng };
    const box = document.createElement('div');
    box.id = 'map-pick';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Choose the delivery spot');
    box.innerHTML = `<div class="mp-top"><strong>Where should we deliver?</strong><span>Drag the map so the pin sits on your door, or use your location.</span></div>
      <div id="mp-map"></div>
      <div class="mp-foot"><p class="hint" id="mp-info"></p>
        <div class="row"><button type="button" class="btn btn--ghost" data-act="mp-gps" aria-label="Use my location">${ICON.pin}<span>My location</span></button>
        <button type="button" class="btn" data-act="mp-ok"><span>${S.mpFor === 'account' ? 'Pin it here' : 'Deliver here'}</span></button>
        <button type="button" class="btn btn--ghost" data-act="mp-close"><span>Cancel</span></button></div></div>`;
    document.body.appendChild(box);
    navPush('map', closeMapRaw);
    const map = L.map('mp-map', { zoomControl: true }).setView([start.lat, start.lng], from ? 17 : 14);
    tiles(L).addTo(map);
    L.circle([area.lat, area.lng], { radius: (Number(area.radiusKm) || 7) * 1000, color: '#A8843A', weight: 1.5, fillOpacity: 0.04 }).addTo(map);
    // No spot chosen yet: the whole delivery area is in view (29 Dec 2026); a tap goes closer.
    if (!from) map.fitBounds(L.latLng(area.lat, area.lng).toBounds((Number(area.radiusKm) || 7) * 2000), { animate: false });
    L.marker([area.lat, area.lng], { icon: pinIcon(L, 'cafe', '☕'), interactive: false }).addTo(map);
    const pin = L.marker([start.lat, start.lng], { icon: pinIcon(L, 'home', ''), draggable: true, autoPan: true }).addTo(map);
    const info = () => {
      const p = pin.getLatLng();
      const km = kmBetween({ lat: p.lat, lng: p.lng }, area);
      const out = Number(area.radiusKm) > 0 && km > Number(area.radiusKm);
      const far = FAR(); const fee = far && km > far.km ? far.fee : Number((S.c.payment || {}).deliveryFee) || 0;
      $('#mp-info').innerHTML = out ? `<b class="bad">${km.toFixed(1)} km away: outside our delivery area (Hetauda, up to ${area.radiusKm} km).</b>` : `${km.toFixed(1)} km from the cafe · delivery ${rs(fee)}.`;
      $('[data-act=mp-ok]', box).disabled = out;
      if (!out) askQuote({ lat: p.lat, lng: p.lng }, (q) => { const e2 = $('#mp-info'); if (e2 && $('#map-pick') && q.road) e2.innerHTML = `${q.km.toFixed(1)} km by road${q.min ? ` (about ${q.min} min)` : ''} · delivery ${rs(q.fee)}.`; });
    };
    // Tapping the map moves the pin there; moving the map keeps the pin in the middle.
    map.on('click', (e) => { if (map.getZoom() < 15) { map.setView(e.latlng, 16); return; } pin.setLatLng(e.latlng); info(); });
    map.on('move', () => { if (!S.mpDrag) pin.setLatLng(map.getCenter()); });
    map.on('moveend', info);
    pin.on('dragstart', () => { S.mpDrag = true; });
    pin.on('dragend', () => { S.mpDrag = false; map.panTo(pin.getLatLng()); info(); });
    S.mp = { map, pin, acc: 0 };
    info();
    setTimeout(() => map.invalidateSize(), 50);
    if (!from) ACT['mp-gps'](true);
  }
  function closeMapRaw() {
    const b = $('#map-pick');
    if (S.mp && S.mp.map) S.mp.map.remove();
    S.mp = null;
    if (b) b.remove();
  }
  function closeMapPicker() { if (!navBack('map')) closeMapRaw(); }
  // The delivery charge follows the map pin (version 2.0.1): the label, the line under it and the total.
  function feePaint() {
    const f = $('form[data-form=checkout]'); if (!f) return;
    const l = $('#co-delivery-l'); if (l) l.textContent = `Delivery +${rs(feeNow())}`;
    const r = $('#co-fee-rule'); if (r) r.textContent = S.coLoc && FAR() ? `Delivery charge ${rs(feeNow())} (${kmText(S.coLoc)})` : `Delivery charge ${feeRule()}`;
    if (S.coLoc && !quoteFor(S.coLoc)) askQuote(S.coLoc, () => { feePaint(); paintPin(); });
    const type = ($('input[name=type]:checked', f) || {}).value;
    const sum = $('#co-sum'); if (sum) sum.innerHTML = sumHtml(type);
  }
  function paintPin() {
    const box = $('#co-pin');
    if (!box) return;
    const on = FEATURE('mapPin');
    box.hidden = !on;
    if (!on) return;
    const area = AREA();
    box.innerHTML = S.coLoc
      ? `<p class="pin-set">${ICON.pin}<span>Delivery spot set on the map · ${kmText(S.coLoc)} from the cafe</span></p><button type="button" class="btn btn--ghost btn--small" data-act="mp-open"><span>Change the spot</span></button>`
      : `<button type="button" class="btn btn--ghost" data-act="mp-open">${ICON.pin}<span>Pin it on the map</span></button>`;
  }
  // Cash on delivery for deliveries (with change for one note); "Pay later" for the cafe and pickup.
  function paintPay(form) {
    const t = ($('input[name=type]:checked', form) || {}).value;
    const deliver = t === 'delivery' && FEATURE('cod');
    const later = $('#co-later-pay', form);
    const cod = $('#co-cod', form);
    if (!later || !cod) return;
    later.hidden = deliver; $('label[for=co-later-pay]', form).hidden = deliver;
    cod.hidden = !deliver; $('label[for=co-cod]', form).hidden = !deliver;
    if (deliver && later.checked) { cod.checked = true; }
    if (!deliver && cod.checked) { later.checked = true; }
    const m = ($('input[name=method]:checked', form) || {}).value;
    $('#co-change').hidden = m !== 'cod';
    // Version 17: "Pay at pickup" for pickup; the rider takes cash or shows the cafe's QR at the door.
    const ll = $('label[for=co-later-pay]', form); if (ll) ll.textContent = t === 'pickup' ? 'Pay at pickup' : 'Pay later';
    $('#co-later-note').textContent = m === 'cod' ? `Pay the rider when your order arrives: cash, or scan the cafe's ${payApps('').split(', ').join(' / ') || 'payment'} QR on his phone.` : t === 'pickup' ? 'Pay at the counter when you collect it (cash or QR).' : 'Pay at the counter, or when your order arrives.';
    $('#co-pin-wrap').hidden = t !== 'delivery';
  }
  Object.assign(ACT, FP_ACT);
  // Checkout: "Change" on the time line, or on the cake's details.
  ACT['co-change'] = (el) => {
    ['#co-when', '#co-cakebox'].forEach((q) => { const b = $(q); if (b) b.hidden = false; });
    el.hidden = true;
    const b = $('#co-when'); if (b) b.scrollIntoView({ block: 'center' });
  };
  Object.assign(ACT, {
    'mp-open'() { S.mpFor = 'checkout'; openMapPicker(); },
    'acct-pin'() { S.mpFor = 'account'; openMapPicker(); },
    'acct-unpin'() { S.acctPin = null; S.acctPinFor = A.me && A.me.me && A.me.me.id; const b = $('#acct-pin'); if (b) b.innerHTML = acctPinHtml(A.me.me); },
    'mp-close'() { closeMapPicker(); },
    'mp-ok'() {
      if (!S.mp) return;
      const p = S.mp.pin.getLatLng();
      if (S.mpFor === 'account') {
        S.acctPin = { lat: Math.round(p.lat * 1e6) / 1e6, lng: Math.round(p.lng * 1e6) / 1e6 }; S.acctPinFor = A.me && A.me.me && A.me.me.id;
        S.mpFor = 'checkout';
        closeMapPicker();
        const b = $('#acct-pin'); if (b) b.innerHTML = acctPinHtml(A.me.me);
        return;
      }
      S.coLoc = { lat: Math.round(p.lat * 1e6) / 1e6, lng: Math.round(p.lng * 1e6) / 1e6, acc: Math.round(S.mp.acc || 0) };
      setTimeout(() => { const f = $('form[data-form=checkout]', layer()); if (f) deliveryNote(f); }, 400);
      try { sessionStorage.setItem('pm_pin', JSON.stringify(S.coLoc)); } catch (e) { /* no storage */ }
      closeMapPicker();
      paintPin();
      addrOk();
      feePaint();
    },
    'mp-gps'(quiet) {
      if (!navigator.geolocation || !S.mp) { if (quiet !== true) toast('This browser cannot find your location. Move the map instead.'); return; }
      navigator.geolocation.getCurrentPosition((pos) => {
        if (!S.mp) return;
        S.mp.acc = pos.coords.accuracy;
        S.mp.map.setView([pos.coords.latitude, pos.coords.longitude], 17);
        S.mp.pin.setLatLng([pos.coords.latitude, pos.coords.longitude]);
      }, (err) => { if (quiet !== true) toast(err.code === 1 ? 'Location is blocked for this site. Move the map to your door instead.' : 'We could not find your location. Move the map instead.'); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
    },
    async 'cake-photo-clear'() { if (S.preset) S.preset.refPhoto = ''; S.cakePhoto = ''; const b = $('#cake-photo-state'); if (b) b.innerHTML = ''; const i = $('#cake-ref'); if (i) i.value = ''; const c = $('#co-ref-done'); if (c) c.remove(); const f = $('#co-ref'); if (f) f.closest('label').hidden = false; },
  });

  // The cake picture (downloaded or made with AI) is sent as soon as it is chosen on the cake form.
  // Version 16: the customer's profile photo, made small in the browser first (512 px, JPEG).
  document.addEventListener('change', async (e) => {
    if (e.target.id !== 'acct-photo' || !e.target.files[0]) return;
    try {
      const file = e.target.files[0];
      const img = await createImageBitmap(file).catch(() => null);
      let body = file;
      if (img) {
        const k = Math.min(1, 512 / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        body = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.85));
      }
      const r = await fetch('/api/account/photo', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'The photo could not be saved.');
      A.me.me.photo = d.photo; paintAccount(); paintAccountBtn(); toast('Photo saved.');
    } catch (err) { toast(err.message); }
  });
  document.addEventListener('change', async (e) => {
    if (e.target.id !== 'cake-ref' || !e.target.files[0]) return;
    const state = $('#cake-photo-state');
    try {
      if (state) state.textContent = 'Adding your photo...';
      S.cakePhoto = await sendPicture(e.target.files[0]);
      if (state) state.innerHTML = `<span class="ok">Photo added. We will make a cake like it.</span> <button type="button" class="link-btn" data-act="cake-photo-clear">Remove</button>`;
    } catch (err) { if (state) state.textContent = err.message; S.cakePhoto = ''; }
  });

  /* live delivery on the customer's order: driver on a map */
  const liveMaps = new Map();
  // One paint at a time (the sheet can repaint while Leaflet is still loading): a second call waits for the first.
  let tracksRun = null; let tracksAgain = false;
  function paintTracks() {
    if (tracksRun) { tracksAgain = true; return tracksRun; }
    tracksRun = paintTracksNow().catch(() => {}).then(() => { tracksRun = null; if (tracksAgain) { tracksAgain = false; return paintTracks(); } return null; });
    return tracksRun;
  }
  async function paintTracksNow() {
    const boxes = $$('.track-map');
    const drop = (m) => { try { m.map.stop(); m.map.remove(); } catch (e) { /* already gone */ } };
    if (!boxes.length) { liveMaps.forEach(drop); liveMaps.clear(); return; }
    let L;
    try { L = await loadLeaflet(); } catch (e) { return; }
    for (const el of boxes) {
      const o = allOrders().find((x) => x.id === el.dataset.id);
      if (!o || !o.delivery) continue;
      const d = o.delivery;
      let m = liveMaps.get(o.id);
      if (m && m.el !== el) { drop(m); liveMaps.delete(o.id); m = null; }
      if (!m) {
        const map = L.map(el, { zoomControl: false, attributionControl: true, dragging: true, scrollWheelZoom: false });
        tiles(L).addTo(map);
        m = { el, map, driver: null, dest: null };
        if (d.destination) m.dest = L.marker([d.destination.lat, d.destination.lng], { icon: pinIcon(L, 'home', '') }).addTo(map);
        liveMaps.set(o.id, m);
      }
      if (d.where) {
        if (!m.driver) m.driver = L.marker([d.where.lat, d.where.lng], { icon: pinIcon(L, 'bike', '🛵') }).addTo(m.map);
        else m.driver.setLatLng([d.where.lat, d.where.lng]);
      }
      // Test round 7 Dec 2026 (W3): no animated moves. The order sheet repaints every 10 s; an animation still running
      // on a map that was just removed threw "_leaflet_pos" errors.
      const pts = [d.where, d.destination].filter(Boolean).map((p) => [p.lat, p.lng]);
      if (pts.length > 1) m.map.fitBounds(pts, { padding: [36, 36], maxZoom: 17, animate: false });
      else if (pts.length) m.map.setView(pts[0], 16, { animate: false });
      else if (d.cafe && d.cafe.lat) m.map.setView([d.cafe.lat, d.cafe.lng], 14, { animate: false });
      const mm = m;
      setTimeout(() => { if (liveMaps.get(o.id) === mm && document.body.contains(mm.el)) mm.map.invalidateSize({ animate: false }); }, 30);
    }
    for (const [id, m] of liveMaps) if (!document.body.contains(m.el)) { drop(m); liveMaps.delete(id); }
  }
  /* Version 14: times on the order card, and chat with the cafe's staff */
  const clockText = (iso) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Kathmandu', hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\b(am|pm)\b/, (x) => x.toUpperCase());
  function timeHtml(o) {
    if (o.notDelivered) return '<p class="ocard-step is-cancel">Not delivered: we could not reach you at your address. Please call the cafe.</p>';
    if (o.status === 'cancelled' && o.cancelReason) return `<p class="hint">Reason: ${esc(o.cancelReason)}. Questions? Call ${esc((S.c.brand || {}).phone || 'the cafe')}.</p>`;
    if (!o.prep || !o.prep.readyAt || !['acknowledged', 'preparing'].includes(o.status)) return '';
    return `<p class="ocard-time">${o.type === 'delivery' ? 'Leaves the cafe' : 'Ready'} about <b>${esc(clockText(o.prep.readyAt))}</b></p>`;
  }
  function chatBtnHtml(o) {
    if (!o.key || (finished(o.status) && Date.now() - Date.parse(o.createdAt) > 6 * 3600e3)) return '';
    const n = o.chat && o.chat.unread ? o.chat.unread : 0;
    return `<p class="ocard-chat"><button type="button" class="btn btn--ghost btn--small" data-act="cafechat" data-id="${esc(o.id)}">💬 Help (Chat with us)${n ? ` <b class="chat-n">${n}</b>` : ''}</button></p>`;
  }
  /* Next build (owner, 5 Dec 2026: "make every chat work like WhatsApp / Messenger, every feature except chat
   * backgrounds"). The chat with the cafe on the website:
   * - several photos with a caption, a file (PDF, Word, Excel, text), a voice message (hold the microphone; recorded
   *   here with MediaRecorder), your location; the cafe's photos, files and voice messages (1x / 1.5x / 2x);
   * - ticks on your messages (✓ sent, ✓✓ delivered, blue ✓✓ seen), edit (15 minutes), delete (for me / for everyone),
   *   pin, info, copy, react, reply (tap a message for the menu; tap twice for a heart), search, pinned bar, day lines,
   *   big emojis, links (with a small preview) and phone numbers, a button down to the newest;
   * - the outbox: a message shows at once with a clock and is sent again until the cafe has it (`pm_chat_out`).
   * Customers never see who is online or typing: "Cafe usually replies in a few minutes" (owner's choice). */
  const CHAT = { id: '', key: '', timer: 0, count: -1, sig: '', msgs: [], reply: null, edit: null, find: '', findAt: 0, pinAt: 0, view: null, flushing: false, rec: null };
  const CHAT_EMOJI = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
  const OUTBOX = 'pm_chat_out';
  const cdur = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.round((s || 0) % 60)).padStart(2, '0')}`;
  const cday = (iso) => new Date(Date.parse(iso) + 345 * 60e3).toISOString().slice(0, 10);
  const cdayName = (iso) => { const d = cday(iso); if (d === cday(new Date().toISOString())) return 'Today'; if (d === cday(new Date(Date.now() - 86400e3).toISOString())) return 'Yesterday'; return new Date(Date.parse(iso) + 345 * 60e3).toUTCString().slice(0, 11); };
  function chatLine(m) {
    if (!m) return '';
    if (m.deleted) return '🚫 This message was deleted';
    const t = m.text || '';
    if (m.voice) return `🎤 Voice message (${cdur(m.voice.dur)})`;
    const n = (m.photos || []).length || (m.photo ? 1 : 0);
    if (n) return `📷 ${n > 1 ? `${n} photos` : 'Photo'}${t ? ` · ${t}` : ''}`;
    if (m.file) return `📄 ${m.file.name}${t ? ` · ${t}` : ''}`;
    if (m.loc) return '📍 Location';
    return t;
  }
  const BIGEMO = /^(?:\p{Extended_Pictographic}|\p{Emoji_Presentation}|\p{Emoji_Modifier}|️|‍|\s)+$/u;
  const bigEmo = (t) => { const v = String(t || '').trim(); if (!v || v.length > 24 || !BIGEMO.test(v)) return false; const n = [...v.replace(/[️‍\s]|\p{Emoji_Modifier}/gu, '')].length; return n >= 1 && n <= 3; };
  // Links and phone numbers become links (the rest stays plain text).
  function chatText(t) {
    return esc(t).replace(/(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+\.[a-z]{2,}[^\s<>"']*)|((?:\+?977[- ]?)?9[678]\d{8})/g, (m, url, tel) => {
      if (tel) return `<a data-act="chatlink" href="tel:${tel.replace(/[^\d+]/g, '')}">${tel}</a>`;
      const clean = url.replace(/[.,!?)]+$/, ''); const rest = url.slice(clean.length);
      return `<a data-act="chatlink" href="${clean.startsWith('www.') ? `https://${clean}` : clean}" target="_blank" rel="noopener nofollow">${clean}</a>${rest}`;
    });
  }
  const PREV = new Map();
  function linkPrev(id, text) {
    const m = /(https?:\/\/[^\s<>"']+)/.exec(text || ''); if (!m) return;
    const u = m[1].replace(/[.,!?)]+$/, '');
    if (!PREV.has(u)) PREV.set(u, call('GET', `/api/link-preview?u=${encodeURIComponent(u)}`).then((r) => r.preview).catch(() => null));
    PREV.get(u).then((p) => {
      const el = $(`#cm-${CSS.escape(id)} .cm-link`); if (!el || !p) return;
      el.innerHTML = `<a data-act="chatlink" href="${esc(p.url)}" target="_blank" rel="noopener nofollow">${p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy">` : ''}<span><b>${esc(p.title)}</b><small>${esc(p.host)}</small></span></a>`;
    });
  }
  const outbox = () => (store.get(OUTBOX, []) || []).filter((v) => v && v.chat);
  const saveOut = (l) => store.set(OUTBOX, l.slice(-30));
  function msgHtml(m, prev) {
    const mine = m.from !== 'staff';
    const big = !m.deleted && !(m.photos || m.photo || m.file || m.voice || m.loc) && bigEmo(m.text);
    const pics = m.photos || (m.photo ? [{ url: m.photo }] : null);
    const tick = mine && m.tick ? `<i class="cm-t cm-t--${esc(m.tick)}" aria-label="${m.tick === 'seen' ? 'Seen' : m.tick === 'got' ? 'Delivered' : m.tick === 'sent' ? 'Sent' : 'Waiting to send'}">${{ sent: '✓', got: '✓✓', seen: '✓✓', failed: '⚠︎' }[m.tick] || '🕓'}</i>` : '';
    const body = m.deleted ? `<p class="cm-del">🚫 ${mine ? 'You deleted this message' : 'This message was deleted'}</p>` : `
      ${m.fwd ? '<em class="cm-fwd">↪ Forwarded</em>' : ''}
      ${m.reply ? `<q class="cm-q" data-act="chatjump" data-id="${esc(m.reply.id)}"><b>${esc(m.reply.name)}</b>${esc(m.reply.text)}</q>` : ''}
      ${pics ? `<div class="cm-pics cm-pics--${Math.min(pics.length, 4)}">${pics.slice(0, 4).map((p, i) => (p.gone ? '<span class="cm-gone">📷 Removed</span>' : `<button type="button" class="cm-pic" data-act="chatpics" data-id="${esc(m.id)}" data-i="${i}" aria-label="Open the photo"><img src="${esc(p.url)}" alt="Photo" loading="lazy">${i === 3 && pics.length > 4 ? `<b>+${pics.length - 4}</b>` : ''}</button>`)).join('')}</div>` : ''}
      ${m.photoGone ? '<span class="cm-gone">📷 Photo removed after 5 days</span>' : ''}
      ${m.file ? (m.file.gone ? '<span class="cm-gone">📄 File removed</span>' : `<a class="cm-file" data-act="chatlink" href="${esc(m.file.url)}?n=${encodeURIComponent(m.file.name)}" target="_blank" rel="noopener">📄<span><b>${esc(m.file.name)}</b><small>${m.file.size ? `${Math.max(1, Math.round(m.file.size / 1e3))} KB · ` : ''}Open</small></span></a>`) : ''}
      ${m.voice ? (m.voice.gone ? '<span class="cm-gone">🎤 Voice message removed</span>' : `<div class="cm-voice"><button type="button" class="cm-play" data-act="chatplay" data-src="${esc(m.voice.url)}" aria-label="Play the voice message">▶</button><span class="cm-bar"><i></i></span><small>${cdur(m.voice.dur)}</small><button type="button" class="cm-speed" data-act="chatspeed">1x</button></div>`) : ''}
      ${m.loc ? `<a class="cm-file" data-act="chatlink" href="https://www.google.com/maps/search/?api=1&query=${m.loc.lat},${m.loc.lng}" target="_blank" rel="noopener">📍<span><b>${esc(m.loc.label || 'Location')}</b><small>Open in Maps</small></span></a>` : ''}
      ${m.text ? `<p class="${big ? 'cm-big' : ''}">${chatText(m.text)}</p>` : ''}
      ${m.text && !big && /https?:\/\//.test(m.text) ? '<span class="cm-link"></span>' : ''}`;
    return `${!prev || cday(prev.at) !== cday(m.at) ? `<p class="cm-day">${esc(cdayName(m.at))}</p>` : ''}
      <div class="cm cm--${mine ? 'me' : 'them'}${big ? ' cm--big' : ''}${m.out ? ' cm--out' : ''}" id="cm-${esc(m.id)}" data-act="chatmenu" data-id="${esc(m.id)}" role="button" tabindex="0" aria-label="Message: tap for react, reply and more">
        <div class="cm-b">${!mine ? `<b class="cm-by">${esc(m.by || 'Pick Me Cafe')}</b>` : ''}${body}
          <small class="cm-f">${m.pinned ? '📌 ' : ''}${m.edited && !m.deleted ? 'edited · ' : ''}${esc(clockText(m.at))}${tick}</small></div>
        ${(m.reacts || []).length ? `<span class="cm-r" title="${esc(m.reacts.map((x) => `${x.names.join(', ')} ${x.e}`).join(' · '))}">${m.reacts.map((x) => x.e).join(' ')}</span>` : ''}
      </div>`;
  }
  function paintReplyBar() {
    const bar = $('#chat-reply'); if (!bar) return;
    const m = CHAT.edit || CHAT.reply;
    bar.hidden = !m;
    if (m) bar.innerHTML = `<div><b>${CHAT.edit ? 'Edit message' : `Reply to ${m.from === 'staff' ? esc(m.by || 'Pick Me Cafe') : 'yourself'}`}</b><span>${esc(chatLine(m))}</span></div><button type="button" class="icon-btn" data-act="chatreplyx" aria-label="Cancel">${ICON.x}</button>`;
  }
  function chatMenu(id) {
    const m = CHAT.msgs.find((v) => v.id === id); if (!m) return;
    const old = $('#chat-menu'); if (old) old.remove();
    if (m.out) { flushChat(); return; }
    const own = m.from !== 'staff';
    const mineR = (m.reacts || []).find((r) => r.mine);
    const menu = document.createElement('div');
    menu.id = 'chat-menu';
    menu.dataset.for = id;
    const btn = (act, label, extra) => `<button type="button" class="cmenu-i${extra || ''}" data-act="${act}" data-id="${esc(id)}">${label}</button>`;
    menu.innerHTML = m.deleted ? `<div class="cmenu">${btn('chatdel', '🗑 Delete for me', ' is-bad')}</div>` : `
      <div class="cmenu-e">${CHAT_EMOJI.map((e) => `<button type="button" class="cm-e${mineR && mineR.e === e ? ' is-on' : ''}" data-act="chatreact" data-id="${esc(id)}" data-e="${e}" aria-label="React ${e}">${e}</button>`).join('')}</div>
      <div class="cmenu">${btn('chatreply', '↩ Reply')}${m.text ? btn('chatcopy', '⧉ Copy') : ''}${own && !m.voice && !m.file && !m.loc && Date.now() - Date.parse(m.at) < 15 * 60e3 ? btn('chatedit', '✎ Edit') : ''}${btn('chatpin', m.pinned ? '📌 Unpin' : '📌 Pin')}${btn('chatinfo', 'ⓘ Info')}${own && Date.now() - Date.parse(m.at) < 2 * 86400e3 ? btn('chatdelall', '🗑 Delete for everyone', ' is-bad') : ''}${btn('chatdel', '🗑 Delete for me', ' is-bad')}</div>`;
    $('#chat-form').before(menu);
  }
  // Round 2 (8 Dec 2026): the chat is its own layer: a sheet that opened it (account, Talk to us, the order card) is
  // hidden while the chat is up (body.chat-open) and comes back as it was when the chat closes.
  function closeChatRaw() { clearInterval(CHAT.timer); if (CHAT.audio) CHAT.audio.pause(); const b = $('#chatbox'); if (b) b.remove(); CHAT.id = ''; document.body.classList.remove('chat-open'); }
  function closeChat() { if (!navBack('chat')) closeChatRaw(); }
  function paintChat(scroll) {
    const list = $('#chat-list'); if (!list) return;
    const r = CHAT.view || { msgs: [] };
    const waiting = outbox().filter((v) => v.chat === CHAT.id && !r.msgs.some((m) => m.cid === v.cid)).map((v) => ({ id: `out-${v.cid}`, out: true, cid: v.cid, at: v.at, from: 'customer', text: v.body.text || '', tick: v.state, ...(v.body.loc ? { loc: v.body.loc } : {}), ...(v.preview ? { photos: v.preview.map((u) => ({ url: u })) } : {}), ...(v.fileName ? { file: { name: v.fileName, url: '#' } } : {}), ...(v.voiceDur ? { voice: { dur: v.voiceDur, url: '' } } : {}) }));
    const msgs = [...r.msgs, ...waiting];
    const sig = JSON.stringify(msgs.map((m) => [m.id, m.reacts, m.tick, m.edited, m.deleted, m.pinned])) + CHAT.find + CHAT.findAt;
    if (sig === CHAT.sig && !scroll) return;
    const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
    const grew = msgs.length > CHAT.count && CHAT.count >= 0;
    CHAT.count = msgs.length; CHAT.sig = sig; CHAT.msgs = msgs;
    list.innerHTML = msgs.length ? msgs.map((m, i) => msgHtml(m, msgs[i - 1])).join('')
      : !CHAT.view ? '<div class="chat-skel" aria-label="Loading the messages"><i></i><i class="me"></i><i></i><i class="me"></i></div>'
        : '<div class="chat-empty"><span>💬</span><b>Ask us anything</b><p class="hint">A cake style (send a photo), your order, a table. We answer during opening hours. For something urgent, please call us.</p><button type="button" class="btn btn--gold btn--small" data-act="chatplus">📷 Send a photo</button></div>';
    msgs.forEach((m) => { if (m.text && !m.deleted && /https?:\/\//.test(m.text)) linkPrev(m.id, m.text); });
    const pins = r.pins || [];
    const pinBar = $('#chat-pins');
    if (pinBar) { const p = pins[CHAT.pinAt % (pins.length || 1)]; pinBar.hidden = !p; if (p) pinBar.innerHTML = `<button type="button" data-act="chatpinjump" data-id="${esc(p.id)}">📌 <span><b>Pinned${pins.length > 1 ? ` ${(CHAT.pinAt % pins.length) + 1} of ${pins.length}` : ''}</b>${esc(p.text)}</span></button>`; }
    if (CHAT.find) { const hit = searchHits()[CHAT.findAt]; const el = hit && $(`#cm-${CSS.escape(hit)}`); if (el) { el.classList.add('is-hit'); el.scrollIntoView({ block: 'center' }); } }
    else if (scroll || atEnd) list.scrollTop = list.scrollHeight;
    else if (grew) { const d = $('#chat-down'); if (d) { d.hidden = false; d.dataset.n = String((Number(d.dataset.n) || 0) + 1); d.querySelector('b').textContent = d.dataset.n; } }
    if (A.live[CHAT.id] && A.live[CHAT.id].chat) A.live[CHAT.id].chat.unread = 0;
  }
  async function loadChat(scroll) {
    if (!CHAT.id) return;
    try {
      CHAT.view = await call('GET', `/api/chat/${encodeURIComponent(CHAT.id)}?key=${encodeURIComponent(CHAT.key)}&seen=1`);
      const have = new Set(CHAT.view.msgs.map((m) => m.cid).filter(Boolean));
      const out = outbox(); const left = out.filter((v) => !(v.chat === CHAT.id && have.has(v.cid)));
      if (left.length !== out.length) saveOut(left);
      paintChat(scroll);
    } catch (e) { /* try again on the next tick */ }
  }
  // Files for a message: kept in memory until sent (a page reload loses a file that was not sent yet).
  const FILES = new Map();
  async function upload(blob, name) {
    const r = await fetch(`/api/chat/${encodeURIComponent(CHAT.id)}/media?key=${encodeURIComponent(CHAT.key)}&name=${encodeURIComponent(name || '')}`, { method: 'POST', headers: { 'Content-Type': blob.type || 'application/octet-stream' }, body: blob });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || 'Could not send the file.'); e.status = r.status; throw e; }
    return j;
  }
  async function flushChat() {
    if (CHAT.flushing || !CHAT.id) return;
    CHAT.flushing = true;
    try {
      for (const item of outbox().filter((v) => v.chat === CHAT.id)) {
        const set = (f) => saveOut(outbox().map((v) => (v.cid === item.cid ? f(v) : v)));
        try {
          const body = { ...item.body };
          const files = FILES.get(item.cid);
          if (files) {
            if (files.photos) body.photos = await Promise.all(files.photos.map(async (p) => { const u = await upload(p.blob, 'photo.jpg'); return { url: u.url, w: p.w, h: p.h }; }));
            if (files.file) { const u = await upload(files.file, files.file.name); body.file = { url: u.url, name: u.name, size: u.size, mime: u.mime }; }
            if (files.voice) { const u = await upload(files.voice.blob, `voice.${files.voice.ext}`); body.voice = { url: u.url, dur: files.voice.dur, size: u.size }; }
            FILES.delete(item.cid);
            set((v) => ({ ...v, body }));
          } else if (item.needsFiles) { saveOut(outbox().filter((v) => v.cid !== item.cid)); continue; }
          CHAT.view = await call('POST', `/api/chat/${encodeURIComponent(CHAT.id)}`, { key: CHAT.key, ...body, name: store.get('pm_name', '') || '', phone: store.get('pm_phone', '') || '' });
          saveOut(outbox().filter((v) => v.cid !== item.cid));
        } catch (e) {
          const offline = !navigator.onLine || !e.status || e.status >= 500 || e.status === 429 || /internet|network|fetch/i.test(e.message || '');
          if (offline) set((v) => ({ ...v, state: 'wait' }));
          else { saveOut(outbox().filter((v) => v.cid !== item.cid)); toast(e.message); }
        }
      }
    } finally { CHAT.flushing = false; paintChat(true); }
  }
  async function sendChat(text, extra, files) {
    if (CHAT.edit) {
      const m = CHAT.edit; CHAT.edit = null; paintReplyBar();
      try { CHAT.view = await call('POST', `/api/chat/${encodeURIComponent(CHAT.id)}/${encodeURIComponent(m.id)}/edit`, { key: CHAT.key, text }); paintChat(false); } catch (err) { toast(err.message); }
      return;
    }
    const rep = CHAT.reply; CHAT.reply = null; paintReplyBar();
    const cid = `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    const item = { chat: CHAT.id, cid, at: new Date().toISOString(), state: 'sending', body: { cid, ...(text ? { text } : {}), ...(extra || {}), ...(rep && !rep.out ? { replyTo: rep.id } : {}) }, ...(files ? { needsFiles: true } : {}) };
    if (files) {
      FILES.set(cid, files);
      if (files.photos) item.preview = files.photos.map((p) => URL.createObjectURL(p.blob));
      if (files.file) item.fileName = files.file.name;
      if (files.voice) item.voiceDur = files.voice.dur;
    }
    saveOut([...outbox(), item]);
    paintChat(true);
    await flushChat();
  }
  async function smallPhoto(f) {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    return { blob: await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.8)), w: cv.width, h: cv.height };
  }
  const searchHits = () => { const q = CHAT.find.trim().toLowerCase(); return q.length < 2 ? [] : CHAT.msgs.filter((m) => !m.deleted && chatLine(m).toLowerCase().includes(q)).map((m) => m.id); };
  // id = an order's code (needs its key), or nothing: a chat before ordering, kept by this browser.
  function openChat(id) {
    const o = id ? myOrders().find((x) => x.id === id) : null;
    closeChatRaw();
    CHAT.id = o ? o.id : `g-${DEVICE}`;
    CHAT.key = o ? o.key : DEVICE;
    Object.assign(CHAT, { count: -1, sig: '', reply: null, edit: null, find: '', findAt: 0, pinAt: 0, view: null });
    const box = document.createElement('div');
    box.id = 'chatbox';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Help: chat with Pick Me Cafe');
    box.innerHTML = `<div class="chat-in">
        <header><div><strong>Help (Chat with us)</strong><small class="chat-note">${o ? `Order ${esc(o.id)} · ` : ''}Cafe usually replies in a few minutes</small></div><button type="button" class="icon-btn" data-act="chatfind" aria-label="Search in this chat" data-tip="Search in this chat">🔍</button><a class="icon-btn" href="tel:${esc(S.c.brand.phone || '')}" aria-label="Call the cafe" data-tip="Call the cafe">${ICON.phone}</a><button type="button" class="icon-btn" data-act="chatclose" aria-label="Close the chat" data-tip="Close the chat">${ICON.x}</button></header>
        <div id="chat-findbar" class="chat-findbar" hidden><input id="chat-find" placeholder="Search in this chat" aria-label="Search in this chat" autocomplete="off"><span id="chat-findn"></span><button type="button" class="icon-btn" data-act="chatfindstep" data-d="-1" aria-label="Earlier match" data-tip="Earlier match">▲</button><button type="button" class="icon-btn" data-act="chatfindstep" data-d="1" aria-label="Later match" data-tip="Later match">▼</button></div>
        <div id="chat-pins" class="chat-pins" hidden></div>
        <div class="chat-mid"><div id="chat-list" class="cchat-list" aria-live="polite"></div><button type="button" id="chat-down" class="chat-down" data-act="chatdown" hidden aria-label="Go to the newest message" data-tip="Go to the newest message">⌄<b></b></button></div>
        <div id="chat-reply" class="chat-reply" hidden></div>
        <div id="chat-attach" class="chat-attach" hidden>
          <label>🖼<span>Photos</span><input type="file" id="chat-photo" accept="image/*" multiple hidden></label>
          <label>📄<span>File</span><input type="file" id="chat-file" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,application/pdf" hidden></label>
          <button type="button" data-act="chatloc">📍<span>My location</span></button>
        </div>
        <form id="chat-form" class="chat-form"><button type="button" class="icon-btn chat-plus" data-act="chatplus" aria-label="Send photos, a file or your location" data-tip="Send photos, a file or your location">＋</button><textarea id="chat-text" rows="1" maxlength="2000" placeholder="Type a message" autocomplete="off" aria-label="Your message"></textarea><button type="button" class="icon-btn chat-mic" id="chat-mic" aria-label="Record a voice message (hold)" data-tip="Hold to record · let go to send · Esc to cancel">🎤</button><button class="btn btn--gold chat-send" type="submit" aria-label="Send" data-tip="Send · Enter">➤</button></form>
      </div>`;
    document.body.appendChild(box);
    document.body.classList.add('chat-open');
    navPush('chat', closeChatRaw);
    const input = $('#chat-text');
    const fit = () => { input.style.height = 'auto'; input.style.height = `${Math.min(120, input.scrollHeight)}px`; $('#chat-form').classList.toggle('has-text', Boolean(input.value.trim()) || Boolean(CHAT.edit)); };
    input.addEventListener('input', fit);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); $('#chat-form').requestSubmit(); } });
    $('#chat-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text && !CHAT.edit) return;
      input.value = ''; fit();
      await sendChat(text);
    });
    $('#chat-photo').addEventListener('change', async (e) => {
      const list = [...(e.target.files || [])].slice(0, 10); e.target.value = '';
      $('#chat-attach').hidden = true;
      if (!list.length) return;
      try { const photos = await Promise.all(list.map(smallPhoto)); const cap = input.value.trim(); input.value = ''; fit(); await sendChat(cap, null, { photos }); } catch (err) { toast(err.message || 'That photo could not be read.'); }
    });
    $('#chat-file').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0]; e.target.value = '';
      $('#chat-attach').hidden = true;
      if (!f) return;
      if (f.size > 10e6) { toast('That file is too big (10 MB at most).'); return; }
      await sendChat('', null, { file: f });
    });
    $('#chat-find').addEventListener('input', (e) => { CHAT.find = e.target.value; const n = searchHits().length; CHAT.findAt = Math.max(0, n - 1); $('#chat-findn').textContent = n ? `${CHAT.findAt + 1}/${n}` : CHAT.find.trim().length >= 2 ? 'None' : ''; paintChat(false); });
    // Hold the microphone to record; let go to send; slide left (or press Escape) to cancel. 4 minutes at most.
    const mic = $('#chat-mic');
    const stopRec = (send) => { const r = CHAT.rec; if (!r) return; CHAT.rec = null; r.send = send; clearInterval(r.timer); try { r.mr.stop(); } catch (er) { /* stopped */ } box.classList.remove('is-rec'); mic.blur(); };
    // The "Hold to record" tip is for before the first press: hidden from the press until the mouse leaves the button.
    mic.addEventListener('pointerleave', () => mic.classList.remove('tip-off'));
    mic.addEventListener('pointerdown', async (e) => {
      e.preventDefault();
      mic.classList.add('tip-off');
      if (!navigator.mediaDevices || !window.MediaRecorder) { toast('This browser cannot record. Please type, or use the Pick Me app.'); return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
        const mr = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 48000 } : undefined);
        const parts = []; const at = Date.now(); const x0 = e.clientX;
        const r = { mr, at, x0, send: true };
        mr.ondataavailable = (ev) => { if (ev.data && ev.data.size) parts.push(ev.data); };
        mr.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const secs = Math.round((Date.now() - at) / 1000);
          if (!r.send || secs < 1) return;
          const blob = new Blob(parts, { type: (mr.mimeType || 'audio/webm').split(';')[0] });
          await sendChat('', null, { voice: { blob, dur: secs, ext: /mp4/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm' } });
        };
        mr.start(250);
        CHAT.rec = r;
        box.classList.add('is-rec');
        mic.setPointerCapture && mic.setPointerCapture(e.pointerId);
        r.timer = setInterval(() => { const s = Math.round((Date.now() - at) / 1000); input.placeholder = `● ${cdur(s)}  ‹ slide left to cancel`; if (s >= 240) stopRec(true); }, 250);
      } catch (err) { toast('Please allow the microphone to send a voice message.'); }
    });
    mic.addEventListener('pointermove', (e) => { if (CHAT.rec && e.clientX < CHAT.rec.x0 - 80) { input.placeholder = 'Let go to cancel'; CHAT.rec.cancel = true; } else if (CHAT.rec) CHAT.rec.cancel = false; });
    const end = () => { if (!CHAT.rec) return; const c = CHAT.rec.cancel; input.placeholder = 'Type a message'; stopRec(!c); };
    mic.addEventListener('pointerup', end);
    mic.addEventListener('pointercancel', () => { input.placeholder = 'Type a message'; stopRec(false); });
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && CHAT.rec) { input.placeholder = 'Type a message'; stopRec(false); } });
    $('#chat-list').addEventListener('scroll', () => { const l = $('#chat-list'); if (l.scrollHeight - l.scrollTop - l.clientHeight < 80) { const d = $('#chat-down'); if (d) { d.hidden = true; d.dataset.n = '0'; } } });
    // Tap twice on a message: a heart.
    $('#chat-list').addEventListener('dblclick', (e) => { const el = e.target.closest('.cm'); if (el && !el.classList.contains('cm--out')) { const m = $('#chat-menu'); if (m) m.remove(); ACT.chatreact({ dataset: { id: el.dataset.id, e: '❤️' } }); } });
    paintChat(true); // the grey placeholders until the messages come
    loadChat(true);
    flushChat();
    CHAT.timer = setInterval(() => { if (!document.hidden) { loadChat(false); if (outbox().some((v) => v.chat === CHAT.id && v.state === 'wait')) flushChat(); } }, 4000);
  }
  const chatMsg = (el) => CHAT.msgs.find((v) => v.id === el.dataset.id);
  const closeMenu = () => { const m = $('#chat-menu'); if (m) m.remove(); };
  async function chatAct(id, act, body) { closeMenu(); try { CHAT.view = await call('POST', `/api/chat/${encodeURIComponent(CHAT.id)}/${encodeURIComponent(id)}/${act}`, { key: CHAT.key, ...(body || {}) }); paintChat(false); } catch (err) { toast(err.message); } }
  Object.assign(ACT, {
    cafechat(el) { openChat(el.dataset.id || ''); },
    chatclose() { closeChat(); },
    chatlink() { /* a link inside a message: it opens; the menu does not */ },
    chatmenu(el) { const open = $('#chat-menu'); if (open && open.dataset.for === el.dataset.id) { open.remove(); return; } chatMenu(el.dataset.id); },
    chatreply(el) { CHAT.edit = null; CHAT.reply = chatMsg(el) || null; closeMenu(); paintReplyBar(); const i = $('#chat-text'); if (i) i.focus(); },
    chatreplyx() { CHAT.reply = null; if (CHAT.edit) { CHAT.edit = null; const i = $('#chat-text'); if (i) i.value = ''; } paintReplyBar(); },
    chatedit(el) { const m = chatMsg(el); closeMenu(); if (!m) return; CHAT.reply = null; CHAT.edit = m; paintReplyBar(); const i = $('#chat-text'); if (i) { i.value = m.text || ''; i.focus(); i.dispatchEvent(new Event('input')); } },
    async chatcopy(el) { const m = chatMsg(el); closeMenu(); try { await navigator.clipboard.writeText((m && m.text) || ''); toast('Copied'); } catch (err) { toast('Could not copy here.'); } },
    chatpin(el) { const m = chatMsg(el); if (m) chatAct(m.id, 'pin', { on: !m.pinned }); },
    chatdel(el) { const id = el.dataset.id; askSure(el.closest('.cmenu') || el, 'Delete this message for you? The cafe still sees it.', 'Delete for me', () => chatAct(id, 'delete', { everyone: false }), 'Keep it'); },
    chatdelall(el) { const id = el.dataset.id; askSure(el.closest('.cmenu') || el, 'Delete this message for everyone?', 'Delete for everyone', () => chatAct(id, 'delete', { everyone: true }), 'Keep it'); },
    chatinfo(el) { const m = chatMsg(el); closeMenu(); if (!m) return; const own = m.from !== 'staff'; toast(`Sent ${cdayName(m.at)} at ${clockText(m.at)}${own ? ` · ${m.tick === 'seen' ? 'Seen by the cafe' : m.tick === 'got' ? 'Delivered to the cafe' : 'Sent'}` : ` by ${m.by || 'Pick Me Cafe'}`}${m.edited ? ` · edited ${clockText(m.edited)}` : ''}`); },
    chatjump(el) { const t = $(`#cm-${CSS.escape(el.dataset.id)}`); if (t) { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); t.classList.add('is-hit'); setTimeout(() => t.classList.remove('is-hit'), 1200); } else toast('That message is too old to show here.'); },
    chatpinjump(el) { const pins = (CHAT.view && CHAT.view.pins) || []; CHAT.pinAt += 1; ACT.chatjump(el); if (pins.length > 1) setTimeout(() => paintChat(true), 1300); },
    chatdown() { const l = $('#chat-list'); l.scrollTop = l.scrollHeight; const d = $('#chat-down'); d.hidden = true; d.dataset.n = '0'; },
    chatplus() { const a = $('#chat-attach'); a.hidden = !a.hidden; },
    chatfind() { const b = $('#chat-findbar'); b.hidden = !b.hidden; if (!b.hidden) $('#chat-find').focus(); else { CHAT.find = ''; $('#chat-find').value = ''; paintChat(true); } },
    chatfindstep(el) { const n = searchHits().length; if (!n) return; CHAT.findAt = (CHAT.findAt + Number(el.dataset.d) + n) % n; $('#chat-findn').textContent = `${CHAT.findAt + 1}/${n}`; paintChat(false); },
    chatpics(el) { const m = chatMsg(el); if (!m) return; const pics = m.photos || (m.photo ? [{ url: m.photo }] : []); const i = Number(el.dataset.i) || 0; openLayer(`<div class="chat-viewer">${pics.map((p, n) => `<img src="${esc(p.url)}" alt="Photo ${n + 1} of ${pics.length}" id="cv-${n}" loading="lazy">`).join('')}<p class="hint">Pinch or zoom to look closer. <a href="${esc((pics[i] || {}).url || '')}" target="_blank" rel="noopener" download>Save</a></p></div>`, { same: true }); setTimeout(() => { const t = document.getElementById(`cv-${i}`); if (t) t.scrollIntoView({ block: 'start' }); }, 60); },
    chatplay(el) {
      const src = el.dataset.src; if (!src) return;
      const wrap = el.closest('.cm-voice'); const bar = wrap.querySelector('.cm-bar i'); const sp = wrap.querySelector('.cm-speed');
      if (CHAT.audio && CHAT.audioEl === el) { if (CHAT.audio.paused) { CHAT.audio.play(); el.textContent = '❚❚'; } else { CHAT.audio.pause(); el.textContent = '▶'; } return; }
      if (CHAT.audio) { CHAT.audio.pause(); if (CHAT.audioEl) CHAT.audioEl.textContent = '▶'; }
      const a = new Audio(src); a.playbackRate = parseFloat(sp.textContent) || 1;
      a.ontimeupdate = () => { bar.style.width = `${a.duration ? (a.currentTime / a.duration) * 100 : 0}%`; };
      a.onended = () => { el.textContent = '▶'; bar.style.width = '0'; };
      CHAT.audio = a; CHAT.audioEl = el; a.play().catch(() => toast('Could not play it here.')); el.textContent = '❚❚';
    },
    chatspeed(el) { const n = { '1x': '1.5x', '1.5x': '2x', '2x': '1x' }[el.textContent] || '1x'; el.textContent = n; if (CHAT.audio && CHAT.audioEl && CHAT.audioEl.closest('.cm-voice') === el.closest('.cm-voice')) CHAT.audio.playbackRate = parseFloat(n); },
    chatloc() {
      $('#chat-attach').hidden = true;
      if (!navigator.geolocation) { toast('This browser cannot share a location.'); return; }
      navigator.geolocation.getCurrentPosition((p) => sendChat('', { loc: { lat: p.coords.latitude, lng: p.coords.longitude, label: '' } }), () => toast('Please allow the location to share it.'), { enableHighAccuracy: true, timeout: 15000 });
    },
    async chatreact(el) {
      closeMenu();
      try { CHAT.view = await call('POST', `/api/chat/${encodeURIComponent(CHAT.id)}/react`, { key: CHAT.key, msg: el.dataset.id, emoji: el.dataset.e }); paintChat(false); } catch (err) { toast(err.message); }
    },
  });
  // Delivery: switched off (admin, or the driver is on leave), or every driver is out on a delivery.
  async function deliveryNote(form) {
    const box = $('#co-deliv-note', form);
    if (!box) return;
    const t = ($('input[name=type]:checked', form) || {}).value;
    if (t !== 'delivery') { box.hidden = true; return; }
    try {
      const q = S.coLoc ? `?lat=${S.coLoc.lat}&lng=${S.coLoc.lng}` : '';
      const r = await call('GET', `/api/delivery/estimate${q}`);
      if (r.off || r.busy) { box.hidden = false; box.innerHTML = `<span>${esc(r.text)}</span>${r.busy ? ' <button type="button" class="btn btn--ghost btn--small" data-act="cafechat">💬 Help (Chat with us)</button>' : ''}`; } else box.hidden = true;
    } catch (e) { box.hidden = true; }
  }
  const DSTEP = { returned: 'Not delivered', waiting: 'Waiting for a rider', assigned: 'A rider has your order', picked: 'Picked up from the cafe', onway: 'On the way to you', delivered: 'Delivered' };
  function trackHtml(o) {
    const d = o.delivery;
    if (!d || o.type !== 'delivery' || ['done', 'cancelled'].includes(o.status)) return '';
    const moving = ['picked', 'onway'].includes(d.status);
    // Next build (5 Dec 2026): one line saying what has really happened (stage from the server), e.g. "Order received,
    // being prepared · the rider is on his way to the cafe", "On the way, about 8 min", "Your rider is near".
    const st = d.stage && d.stage.text ? d.stage : null;
    const eta = st ? '' : moving && d.etaMin != null ? `<p class="track-eta">Arriving in about <b>${d.etaMin < 1 ? '1 minute' : `${d.etaMin} minutes`}</b>${d.arriveAt ? ` (around ${esc(clockText(d.arriveAt))})` : ''}</p>` : '';
    const knock = d.unreach ? `<p class="track-knock">Our rider is at your address and cannot reach you. Please answer your phone or come to the door. He waits until ${esc(clockText(d.unreach.until))}.</p>` : '';
    const bar = moving ? `<div class="ridebar" role="img" aria-label="Your delivery is ${Math.round((d.progress || 0) * 100)} percent of the way"><span class="rb-end">☕</span><div class="rb-line"><i style="width:${Math.round((d.progress || 0) * 100)}%"></i><b style="left:${Math.round((d.progress || 0) * 100)}%">🛵</b></div><span class="rb-end">🏠</span></div>` : '';
    const head = st ? `${esc(st.text)}${moving && d.arriveAt && !['near', 'arrived'].includes(st.key) ? ` <span class="hint">(around ${esc(clockText(d.arriveAt))})</span>` : ''}` : esc(DSTEP[d.status] || '');
    return `<div class="track">${knock}<p class="track-line" data-stage="${esc(st ? st.key : '')}">🛵 <b>${head}</b>${d.driver ? ` · ${esc(d.driver.name)}` : ''}${d.driver && d.driver.phone ? ` · <a href="tel:${esc(d.driver.phone)}">Call the rider</a>` : ''}</p>${bar}${eta}
      ${moving && FEATURE('driverTracking') ? `<div class="track-map" data-id="${esc(o.id)}" aria-label="Map showing your delivery"></div>${d.where ? `<p class="hint">Updated ${Math.max(0, Math.round((Date.now() - Date.parse(d.where.at)) / 1000))} seconds ago</p>` : '<p class="hint">The rider\'s location shows here once his phone shares it.</p>'}` : ''}</div>`;
  }

  /* Sign in with Google (Google Identity Services: Google's own button and sign-in window) */
  let gisReady = null;
  function loadGis() {
    if (window.google && window.google.accounts) return Promise.resolve();
    if (gisReady) return gisReady;
    gisReady = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = res;
      s.onerror = () => { gisReady = null; rej(new Error('Google sign-in could not load.')); };
      document.head.appendChild(s);
    });
    return gisReady;
  }
  async function paintGoogle() {
    const box = $('#g-signin');
    if (!box || !A.cfg || !A.cfg.google) return;
    try {
      await loadGis();
      window.google.accounts.id.initialize({
        client_id: A.cfg.google,
        ux_mode: 'popup',
        callback: async (r) => {
          try { const res = await call('POST', '/api/account/google', { credential: r.credential }); await signedInNow(res); } catch (e) { toast(e.message); }
        },
      });
      box.innerHTML = '';
      window.google.accounts.id.renderButton(box, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: Math.min(320, box.clientWidth || 320) });
    } catch (e) { box.innerHTML = ''; }
  }
  const googleHtml = () => (A.cfg && A.cfg.google ? '<div class="g-signin-wrap f--wide"><div id="g-signin"></div><p class="or"><span>or</span></p></div>' : '');

  /* ---------- start ---------- */
  async function start() {
    if (ADMIN) {
      document.documentElement.classList.add('is-admin');
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = '/css/admin.css?v=' + (window.PM_V || Date.now());
      document.head.appendChild(css);
      const js = document.createElement('script');
      js.src = '/js/admin.js?v=' + (window.PM_V || Date.now());
      document.body.appendChild(js);
      return;
    }
    try { S.cart = JSON.parse(localStorage.getItem('pm_cart') || '[]').filter((l) => l && l.itemId && l.qty > 0); } catch (e) { S.cart = []; }
    try {
      const [c, r, fpa] = await Promise.all([fetch('/api/content').then((x) => x.json()), fetch('/api/reviews').then((x) => x.json()).catch(() => []), fetch('/api/pay/fonepay/available').then((x) => x.json()).catch(() => ({}))]);
      S.fpOn = Boolean(fpa && fpa.customers);
      S.c = c;
      markSoldOut(S.c);
      S.reviews = Array.isArray(r) ? r : [];
      render();
      const q = new URLSearchParams(location.search);
      // Version 2.0.1: a tracking link from the cafe (/t/<order>/<key>, shared in WhatsApp, Viber, SMS...): the order is
      // kept on this phone like one placed here, and its live card opens (steps, the rider on his way, chat, Call).
      const trackId = (q.get('track') || '').replace(/[^\w-]/g, '').slice(0, 30);
      const trackKey = (q.get('k') || '').replace(/[^a-f0-9]/g, '').slice(0, 40);
      if (trackId && trackKey && !PREVIEW) { rememberOrder({ id: trackId, key: trackKey }); try { history.replaceState(null, '', '/'); } catch (e) { /* old browser */ } }
      if (!PREVIEW) { loadAccount().then(() => { if (location.hash === '#account' || (trackId && trackKey)) openAccount('orders'); }); startLive(); }
      if (/^#tab-/.test(location.hash)) {
        const id = location.hash.slice(5);
        if (S.c.menu.categories.some((x) => x.id === id)) { S.tab = id; redrawMenu(); }
        const m = $('#menu'); if (m) m.scrollIntoView();
      } else if (q.get('pick') && $('#cake')) {
        ACT.cake({ dataset: { item: q.get('pick'), label: q.get('size') || '' } });
      } else if (location.hash && location.hash.length > 1) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
      else if (TABLE && !PREVIEW && $('#menu')) $('#menu').scrollIntoView();
      const evPath = location.pathname.match(/^\/event\/([^/]+)/);
      if (evPath && !PREVIEW) openEvent(decodeURIComponent(evPath[1]));
      else if (/^#event-/.test(location.hash) && !PREVIEW) openEvent(location.hash.slice(7));
      else if (!PREVIEW && fpPending()) { fpNoteMissing(q); resumeFonepay(); } // back from the bank app while paying with Fonepay
      else if (!PREVIEW && (readDraft() || {}).open && cartLines().length) openCheckout(); // back from the payment app
      else showClosedNotice();
      reviewLater();
    } catch (err) {
      $('#app').innerHTML = '<p class="boot">The website could not load. Please refresh the page.</p>';
    }
    if (PREVIEW && window.parent !== window) {
      window.addEventListener('message', (e) => {
        if (e.origin !== location.origin || !e.data) return;
        if (e.data.pm === 'content') { S.c = e.data.content; render(); }
        if (e.data.pm === 'inline') { S.inline = Boolean(e.data.on); setInline(); }
        if (e.data.pm === 'layout') { S.layout = Boolean(e.data.on); markLayout(); }
        if (e.data.pm === 'scroll') {
          const t = document.getElementById(e.data.id);
          if (t) { t.scrollIntoView({ behavior: 'smooth' }); return; }
          // The section is on another page: show that page in the preview.
          const id = e.data.id;
          const path = id in PAGEABLE && placeOf(S.c, id) !== 'home' ? PAGEABLE[id] : '/';
          if (path !== location.pathname) location.href = `${path}?preview=1#${id}`;
        }
      });
      window.parent.postMessage({ pm: 'ready' }, location.origin);
      // A swipe to the left on the preview goes back to the editor (not inside something that slides sideways itself).
      let px = 0; let py = 0;
      document.addEventListener('touchstart', (e) => { px = e.touches[0].clientX; py = e.touches[0].clientY; }, { passive: true });
      document.addEventListener('touchend', (e) => {
        const t = e.changedTouches[0]; const dx = t.clientX - px; const dy = t.clientY - py;
        if (dx > -70 || Math.abs(dy) > 60) return;
        for (let n = e.target; n && n !== document.body; n = n.parentNode) { if (n.scrollWidth > n.clientWidth + 8 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return; }
        window.parent.postMessage({ pm: 'swipe', dir: 'left' }, location.origin);
      }, { passive: true });
    }
  }
  window.addEventListener('hashchange', () => { if (!PREVIEW && !/^\/admin/.test(location.pathname) && (location.hash === '#admin') !== ADMIN) location.reload(); });
  start();
})();
