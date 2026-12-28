  /* ====================== the iPad app's side of the studio (ipad/scripts/studio-bridge.js) ======================
     This is placed at the end of public/js/studio.js, inside its function, by studio-bundle.js. It uses the studio's own
     functions; nothing here draws a design or decides how one is saved. */

  /* ---------- words: the website says "click", an iPad is tapped ---------- */
  const SAY = [[/\bDouble-click\b/g, 'Double-tap'], [/\bdouble-click\b/g, 'double-tap'], [/Shift-click adds or takes away an item\./g, ''], [/\bClick\b/g, 'Tap'], [/\bclick\b/g, 'tap'], [/ on the left\b/g, ''],
    [/ under the video\b/g, ' in the timeline'],
    [/Music: upload an MP3 or M4A in Photos, then click it\. /, 'No music on this reel yet. '], [/ writes for you in Check\b/, ' reminds you of when you share'], [/ s to the end of the shot into it/, ' s into it to its end'], [/^Split into two .* at the play line$/, 'Split at the play line'], [/^Use a photo or video for this shot$/, 'Use a photo or video'], [/the Brand tab/g, 'Brand (under Header)'], [/\{website\}, \{instagram\}, .*? fill in from (Brand|your details)\./, 'Write {phone} and your number is put in by itself. {website}, {instagram}, {tiktok}, {address} and {hours} work the same way.'], [/^Background blend to$/, 'Second background colour'], [/^Put the block in the middle of the page$/, 'Put it in the middle'], [/Swap this clip's photo or video/, 'Swap photo or video'], [/\bclip(s?)\b/g, 'shot$1'], [/\bClip(s?)\b/g, 'Shot$1'], [/^AI tools$/, 'Background'], [/^Edit with AI$/, 'Change the photo'], [/[‹›▶■❚♪✦◐]/g, ''], [/ ?↔ ?/g, ' and '], [/ ?↕ ?/g, ' and '], [/Leave without/, 'Leave without'],
    [/Runs on this device, and the photo never leaves it\./, 'Done on this iPad; the photo is not sent anywhere.'], [/ is in your downloads\./, ' is ready.'], [/Click it\b/g, 'Tap it'], [/ \(Zoom slider\)/, ''], [/in the full view/g, ''], [/ before you download it/, ' before you share it'], [/Clickable/g, 'Works'], [/\(clickable in PDFs\)/, ''], [/Google charges for every AI photo edit.*$/, 'Google charges about $0.07 for each one, so it stays off unless you choose to pay.']];
  const say = (t) => SAY.reduce((s, [a, b]) => s.replace(a, b), String(t == null ? '' : t)).replace(/[ \t]{2,}/g, ' ').trim();
  PM.say = say;

  /* ---------- lists and settings: the page's own controls, read as plain data ----------
     { k: 'slider', id, label, value, min, max, step } and so on. The app draws them with its own buttons and sends back
     { id, type, value }; the same control in the page is then used, so every rule of the website's studio holds. */
  const found = { props: new Map(), panel: new Map() };
  // Small drawn pictures (canvas) go to the app once, by a name of their own; the lists only carry the name.
  const picKey = new WeakMap(), ready = new WeakSet();
  const sendPic = (c) => PM.emit('pic', { key: picKey.get(c), url: canvasUrl(c) });
  const canvasUrl = (c) => { try { return c.toDataURL(c.classList.contains('st-ico-c') ? 'image/png' : 'image/jpeg', 0.82); } catch (e) { return ''; } };
  function picOf(el) {
    const c = el.querySelector('canvas');
    if (c) {
      if (!picKey.has(c)) { picKey.set(c, `#${uid('pic')}`); if (ready.has(c) || c.classList.contains('st-ico-c')) sendPic(c); }
      return { pic: picKey.get(c), ar: c.width / Math.max(1, c.height) };
    }
    const im = el.querySelector('img');
    return im ? { pic: im.getAttribute('src'), ar: 0 } : {};
  }
  const COLOURS = { bg: 'Page', surface: 'Card', ink: 'Words', muted: 'Soft words', accent: 'Accent', gold: 'Gold', red: 'Red', green: 'Green', light: 'Light', dark: 'Dark' };
  function read(root, src) {
    const map = found[src] = new Map();
    const count = {};
    const idOf = (el, kind, label) => { const b = `${kind}|${label}`; count[b] = (count[b] || 0) + 1; const id = `${b}|${count[b]}`; map.set(id, el); return id; };
    const label = (el) => { const s = el.querySelector(':scope > span'); return say(s ? s.textContent : ''); };
    const words = (el) => say([...el.childNodes].filter((x) => !(x.matches && x.matches('small, canvas, img, .st-badge, .st-part-use, .st-part-mine, .st-noimg'))).map((x) => x.textContent).join(' '));
    const btn = (el) => ({ k: 'btn', id: idOf(el, 'btn', words(el)), text: words(el), on: el.classList.contains('is-on'), off: el.disabled, look: el.classList.contains('st-btn--bad') || el.classList.contains('st-link--bad') ? 'bad' : el.classList.contains('st-btn--main') ? 'main' : el.classList.contains('st-link') ? 'link' : 'plain', hold: el.classList.contains('st-compare') });
    const CARD = '.st-card, .st-textcard, .st-part, .st-part-wrap, .st-ico, .st-theme, .st-tile';
    function card(el) {
      const b = el.matches('button') ? el : el.querySelector('button.st-card-open, button.st-part, button.st-tile-btn');
      const x = el.matches('.st-part-wrap, .st-card--mine, .st-tile') ? el.querySelector('.st-x') : null;
      const name = say(b.title || words(b));
      const badge = b.querySelector('.st-badge, .st-part-mine');
      return { k: 'card', id: idOf(b, 'card', name), label: name, on: el.classList.contains('is-on'), badge: badge ? badge.textContent : '', ...picOf(b), icon: el.matches('.st-ico'), sound: Boolean(b.querySelector('.st-audio')),
        sw: el.matches('.st-theme') ? [...el.querySelectorAll('i')].map((i) => i.style.background) : undefined, del: x ? idOf(x, 'del', name) : '' };
    }
    function one(el) {
      if (el.nodeType === 3) { const t = say(el.textContent); return t ? { k: 'p', text: t } : null; }
      if (el.nodeType !== 1 || el.hidden || el.id === 'st-layers' || el.matches('.st-sheet-hd, .st-props-h, input[type=file]')) return null;
      if (el.matches('details')) return { k: 'sec', title: say(el.querySelector('summary').textContent), open: el.open, kids: many([...el.childNodes].filter((x) => x.nodeName !== 'SUMMARY')) };
      if (el.matches('.st-h2')) { const b = el.querySelector('button'); return { k: 'h', text: say(el.querySelector('h2').textContent), btn: b ? btn(b) : null }; }
      if (el.matches('h3')) return { k: 'h', text: say(el.textContent) };
      if (el.matches('.st-track')) { const [p, u] = [el.querySelector('.st-track-play'), el.querySelector('.st-btn')]; const t = el.querySelector('b').textContent; return { k: 'track', id: idOf(p, 'play', t), title: t, sub: el.querySelector('small').textContent, note: el.querySelector('.st-lic').textContent, playing: p.textContent === '■', use: idOf(u, 'use', t), busy: u.textContent === 'Adding…', off: u.disabled }; }
      if (el.matches(CARD)) return card(el);
      if (el.matches('.st-shelf, .st-grid, .st-list, .st-icons, .st-themes, .st-tiles')) return { k: 'grid', size: el.matches('.st-icons') ? 'icon' : el.matches('.st-shelf') ? 'part' : el.matches('.st-list') ? 'wide' : el.matches('.st-themes') ? 'theme' : 'card', kids: many(el.childNodes) };
      if (el.matches('.st-slider')) { const r = el.querySelector('input'); const l = label(el); return { k: 'slider', id: idOf(r, 'slider', l), label: l, value: Number(r.value), min: Number(r.min), max: Number(r.max), step: Number(r.step), unit: el.querySelector('output').textContent.replace(/^[-\d.]+/, '') }; }
      const colors = el.matches('.st-field') && el.querySelector('.st-colors');
      if (colors) {
        const l = label(el), dots = [...colors.querySelectorAll('[data-v]')], pick = colors.querySelector('input'), on = dots.find((b) => b.classList.contains('is-on'));
        return { k: 'color', id: idOf(colors, 'color', l), label: l, value: on ? on.dataset.v : pick.value, any: pick.value, dots: dots.map((b) => ({ v: b.dataset.v, c: b.style.background, name: COLOURS[b.title] || b.title })) };
      }
      if (el.matches('.st-check, .st-radio')) { const i = el.querySelector('input'); const l = say(el.textContent); return { k: i.type === 'radio' ? 'radio' : 'check', id: idOf(i, 'check', l), label: l, value: i.checked, off: i.disabled }; }
      if (el.matches('label.st-field, .st-field')) {
        const i = el.querySelector(':scope > select, :scope > input, :scope > textarea');
        if (i) return { ...one(i), label: label(el), id: idOf(i, 'field', label(el)) };
        const l = label(el);
        return { k: 'group', label: l, kids: many([...el.childNodes].slice(l ? 1 : 0)) };
      }
      if (el.matches('select')) return { k: 'select', id: idOf(el, 'select', ''), label: '', value: el.value, opts: [...el.options].map((o) => [o.value, say(o.textContent)]) };
      if (el.matches('input[type=number]')) return { k: 'num', id: idOf(el, 'num', ''), label: '', value: Number(el.value), min: el.min === '' ? null : Number(el.min), max: el.max === '' ? null : Number(el.max), step: Number(el.step) || 1 };
      if (el.matches('input, textarea')) return { k: 'text', id: idOf(el, 'text', el.placeholder), label: '', value: el.value, area: el.nodeName === 'TEXTAREA', ph: say(el.placeholder), search: el.type === 'search', max: Number(el.getAttribute('maxlength')) || 0 };
      if (el.matches('button')) return btn(el);
      if (el.matches('.st-chips, .st-seg')) { const ks = many(el.childNodes); return ks.length ? { k: ks.every((x) => x.k === 'btn') ? 'chips' : 'group', label: '', kids: ks } : null; }
      if (el.matches('.st-row, .st-acts')) { const ks = many(el.childNodes); return ks.length ? { k: 'row', kids: ks } : null; }
      if (el.matches('img')) return { k: 'img', pic: el.getAttribute('src').startsWith('blob:') ? '' : el.getAttribute('src') };
      if (el.matches('p')) { const t = say(el.textContent); return t ? { k: 'p', text: t, bad: el.matches('.st-bad, .st-hint--bad') } : null; }
      if (el.matches('ul')) return { k: 'list', items: [...el.children].map((li) => say(li.textContent)) };
      if (el.matches('span')) { const t = say(el.textContent); return t ? { k: 'p', text: t } : null; }
      return { k: 'group', label: '', kids: many(el.childNodes) };
    }
    const many = (list) => [...list].map(one).filter((x) => x && !((x.k === 'group' || x.k === 'grid') && !x.kids.length)).filter((x, i, all) => !(x.k === 'p' && all[i + 1] && all[i + 1].text === x.text)); // a heading that only says what its button says is left out
    return many(root.childNodes);
  }
  const last = {};
  function tell(type, data) { const t = JSON.stringify(data); if (last[type] === t) return; last[type] = t; PM.emit(type, data); }

  // Where the letters of a text really stand (its box can be larger, or smaller when she wrote more than it was made for).
  function ink(l) {
    if (l.type !== 'text') return [l.x, l.y, l.x + l.w, l.y + l.h];
    const L = R.layoutText(measureCtx, l, S.kit), h = Math.max(l.h, L.height), wide = Math.min(l.w, Math.max(0, ...L.lines.map((t) => measureCtx.measureText(t).width)));
    const x = l.x + (l.align === 'center' ? (l.w - wide) / 2 : l.align === 'right' ? l.w - L.pad - wide : L.pad);
    const y = l.y + (l.valign === 'middle' ? (h - L.height) / 2 : l.valign === 'bottom' ? h - L.height : 0) + L.pad, slack = (L.lh - L.size * 0.7) / 2;
    return [x, y + slack, x + wide, y + L.lines.length * L.lh - slack];
  }
  // Only words that need more room than their place has can be in the way: what a template lays over each other on purpose is left alone.
  function clashes(l) {
    if (l.type !== 'text' || l.hidden || l.rot || R.layoutText(measureCtx, l, S.kit).height <= l.h * 1.05) return false;
    const [x0, y0, x1, y1] = ink(l), d = S.doc, w = isReel() ? absWin(l) : null;
    if (y1 > d.h || y0 < 0) return true;
    return d.layers.some((o) => {
      if (o === l || o.hidden || o.rot || !['text', 'qr', 'logo'].includes(o.type)) return false;
      const v = w && absWin(o); if (isReel() && (!w || !v || v.a >= w.b || w.a >= v.b)) return false;
      const [a0, b0, a1, b1] = ink(o);
      return Math.min(x1, a1) - Math.max(x0, a0) > 4 && Math.min(y1, b1) - Math.max(y0, b0) > 4;
    });
  }
  const wordsOver = () => S.doc.layers.some(clashes);

  // A video from the website's studio may have no still yet: it is made once, the first time its shot shows.
  const asked = new Set();
  function stillOf(c) {
    const url = resolve(c.src), m = S.data.media.find((x) => x.url === url);
    if (!m || m.thumb) return m ? m.thumb : '';
    if (!asked.has(m.id)) { asked.add(m.id); RUN.still(m.id).then(later).catch(() => {}); }
    return '';
  }
  /* ---------- what is open now ---------- */
  function state() {
    const d = S.doc;
    if (!d) return null;
    const reel = isReel(), tm = reel ? R.clipTimes(d) : [];
    const mode = S.pickBg ? 'Choose a photo for the background.' : S.addOver ? `Choose a photo to put on top of ${shotName(d.clips.findIndex((c) => c.id === S.addOver))}.` : S.swap >= 0 ? `Choose a photo or video for ${shotName(S.swap)}.` : '';
    return {
      id: S.meta.id, name: S.meta.name, saved: $('#st-state').textContent, reel, w: d.w, h: d.h, zoom: Math.round(S.zoom * 100), undo: S.undo.length, redo: S.redo.length,
      sel: S.sel, sels: S.sels, multi: S.multi, editing: Boolean(S.editing), clip: S.clip, playing: S.playing, t: S.t, len: reel ? reelLen() : 0, mode,
      frame: d.layers.some((l) => l.part === 'frame'), loose: reel && d.layers.some((l) => !l.clip && (l.t0 != null || l.t1 != null) && !l.group),
      layers: d.layers.slice().reverse().map((l) => { const w = reel && l.part !== 'frame' ? absWin(l) : null; return { id: l.id, name: say(layerName(l)), type: l.type, gid: l.gid && members(l.gid).length > 1 ? l.gid : '', group: l.group || (l.part === 'frame' ? 'frame' : ''), hidden: Boolean(l.hidden), locked: Boolean(l.locked), when: reel ? layerWhen(l) : '', a: w ? w.a : null, b: w ? w.b : null, tied: Boolean(l.clip) }; }),
      clips: reel ? d.clips.map((c, i) => ({ id: c.id, role: c.role || '', type: c.type, name: shotName(i), s: tm[i].s, e: tm[i].e, src: c.type === 'color' ? '' : resolve(c.src), pic: c.type === 'image' ? thumbFor(resolve(c.src)) : c.type === 'video' ? stillOf(c) : '', color: c.type === 'color' ? R.color(c.fill || '@bg', d) : '', trans: transName(c.trans) })) : [],
      audio: d.audio && d.audio.src ? { name: d.audio.name || 'Music' } : null,
    };
  }
  let soon = 0;
  function report() {
    soon = 0;
    if (!S.doc) return;
    tell('state', state());
    const set = selSet(), l = selLayer();
    tell('props', { title: say(set.length > 1 ? 'Several items' : l ? ($('#st-props .st-props-h') || {}).textContent || 'Settings' : isReel() && S.clip >= 0 ? shotName(S.clip) : isReel() ? 'Reel' : 'Page'), what: set.length > 1 ? 'set' : l ? 'layer' : isReel() && S.clip >= 0 ? 'clip' : 'page', key: S.sels.join() || S.sel || (S.clip >= 0 ? `c${S.clip}` : ''), nodes: read($('#st-props'), 'props') });
    tell('panel', { tab: S.tab, nodes: read($('#st-panel'), 'panel') });
  }
  const later = () => { if (!soon) soon = setTimeout(report, 40); };
  // Any change the studio makes to its own lists is a change to send.
  function watch() {
    new MutationObserver((list) => {
      for (const r of list) {
        const t = r.target;
        if (t.nodeType !== 1 || t.closest('#st-stage')) continue;
        if (r.type === 'attributes' && t.closest('#st-timeline')) continue;
        if (t.nodeName === 'OUTPUT') continue;
        return later();
      }
    }).observe($('#st-app'), { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'disabled', 'hidden', 'style'] });
  }
  PM.painted = (c) => { ready.add(c); if (picKey.has(c)) sendPic(c); };
  let panelTimer = 0;
  PM.panelSoon = () => { if (!['music', 'look', 'parts'].includes(S.tab)) return; clearTimeout(panelTimer); panelTimer = setTimeout(renderPanel, 30); };
  let timeAt = 0;
  PM.time = () => { const now = performance.now(); if (S.playing && now - timeAt < 66) return; timeAt = now; PM.emit('time', { t: S.t, playing: S.playing }); };

  /* ---------- lists the website shows only step by step ---------- */
  function panelLook() {
    const b = brandBits(), lk = S.doc.look || {};
    const chip = (on, name, fn) => h('button', { class: 'st-chip' + (on ? ' is-on' : ''), onclick: () => { fn(); renderPanel(); } }, name);
    return [b.themes, b.fx, bgBlock(), isReel() ? [
      H2('How the words look'), h('div', { class: 'st-chips' }, TEXT_LOOKS.map(([v, n]) => chip((lk.preset || 'classic') === v, n, () => setLook({ preset: v })))),
      H2('How the words come in'), h('div', { class: 'st-chips' }, TEXT_ANIMS.map(([v, n]) => chip(lk.anim === v, n, () => setLook({ anim: v })))),
      h('p', { class: 'st-hint' }, 'These change every text you have not styled by hand.')] : null];
  }
  function panelHeads() { const b = brandBits(); return [b.scope, b.headers, b.footers, b.details]; }
  function panelParts() { return isReel() ? partShelves() : [h('p', {}, 'Intros, outros and frames are for reels.')]; }
  function panelMusic() {
    const mine = S.data.media.filter((m) => m.kind === 'audio');
    return [h('div', {}, musicCtl()), musicWindow(), H2('Your music'), mine.length ? h('div', { class: 'st-tiles' }, mine.map((m) => mediaTile(m, true))) : h('p', { class: 'st-hint' }, 'No music kept yet.'), musicLibrary()];
  }

  /* ---------- fingers: two to zoom and move the page, two taps to type ---------- */
  function fingers() {
    const wrap = $('#st-stage-wrap'), on = new Map();
    // Typing on the picture starts and ends with its text box; the app shows Done meanwhile.
    wrap.addEventListener('focusin', later); wrap.addEventListener('focusout', () => setTimeout(later, 0));
    let pinch = null, tap = null, frame = 0, doubled = 0;
    const mid = () => { const [a, b] = [...on.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; };
    // Zooms to z and keeps the design's point (px, py) under the screen's point (x, y).
    const zoomTo = (z, px, py, x, y) => {
      S.zoom = Math.max(0.05, Math.min(4, z)); fit(true);
      const r = $('#st-canvas').getBoundingClientRect();
      wrap.scrollLeft += r.left + px * S.zoom - x; wrap.scrollTop += r.top + py * S.zoom - y;
    };
    wrap.addEventListener('pointerdown', (e) => {
      on.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (on.size === 2 && !S.editing) {
        if (S.drag && !S.drag.moved) S.drag = null;
        const m = mid(), p = docPoint({ clientX: m.x, clientY: m.y });
        pinch = { d: m.d, z: S.zoom, px: p.x, py: p.y };
      }
      if (on.size > 1) { e.stopPropagation(); e.preventDefault(); }
    }, true);
    window.addEventListener('pointermove', (e) => {
      if (!on.has(e.pointerId)) return;
      on.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!pinch) return;
      e.stopPropagation();
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (!pinch || on.size < 2) return; const m = mid(); zoomTo(pinch.z * m.d / pinch.d, pinch.px, pinch.py, m.x, m.y); });
    }, true);
    const up = (e) => {
      const was = on.get(e.pointerId);
      on.delete(e.pointerId);
      if (pinch) { if (!on.size) { pinch = null; later(); } tap = null; return; }
      if (!was || e.pointerType === 'mouse' || e.type !== 'pointerup' || e.target.closest('.st-hd, .st-edit') || !e.target.closest('#st-stage')) return;
      const now = Date.now();
      if (tap && now - tap.at < 350 && Math.hypot(tap.x - e.clientX, tap.y - e.clientY) < 24) { tap = null; doubled = now; if (!S.editing) onDbl(e); } else tap = { at: now, x: e.clientX, y: e.clientY };
    };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    // iPadOS may say "double click" for the same two taps: once is enough.
    wrap.addEventListener('dblclick', (e) => { if (Date.now() - doubled < 700) e.stopPropagation(); }, true);
    // A trackpad's pinch comes as a wheel with Ctrl.
    wrap.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); const p = docPoint(e); zoomTo(S.zoom * Math.exp(-e.deltaY / 200), p.x, p.y, e.clientX, e.clientY); later(); }, { passive: false });
    // A tap beside the page lets go of what is chosen.
    wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap && on.size === 1 && (S.sel || S.sels.length || S.clip >= 0)) { S.clip = -1; select(null); } });
    new ResizeObserver(() => fit()).observe(wrap);
  }

  /* ---------- files on their way out ---------- */
  async function hand(blob, name) {
    if (!PM.app) { X.download(blob, name); return { name, size: blob.size }; }
    const step = 768 * 1024; // a whole video at once would not fit through the line; the app answers after each piece
    const n = Math.max(1, Math.ceil(blob.size / step));
    for (let i = 0; i < n; i++) {
      const b64 = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1] || ''); f.onerror = () => no(new Error('The file could not be read.')); f.readAsDataURL(blob.slice(i * step, (i + 1) * step)); });
      const r = await PM.ask('piece', { name, i, n, b64 });
      if (r && r.error) throw new Error(r.error);
    }
    return { name, size: blob.size };
  }
  let making = null;
  async function make(what) {
    if (S.editing) endEdit();
    const step = (p, t) => PM.emit('making', { p, text: say(t || '') });
    const base = fileBase();
    const pic = async (format, mult) => { step(0.3, 'Drawing at full size'); return hand(await X.picture(S.doc, { format, mult, resolve, kit: S.kit, t: isReel() ? S.t : 0, still: true }), `${base}${mult > 1 ? ' large' : ''}.${format}`); };
    if (what === 'png') return pic('png', 1);
    if (what === 'png2') return pic('png', 2);
    if (what === 'jpg') return pic('jpg', 1);
    if (what === 'pdf') { step(0.3, 'Drawing at full size'); return hand(await X.pdf(S.doc, { resolve, kit: S.kit }), `${base}.pdf`); }
    if (what === 'json') return hand(X.designFile(S.doc, S.meta.name), `${base}.json`);
    if (!S.doc.clips.length) throw new Error('Add photos or videos to the reel first.');
    stop();
    making = new AbortController();
    try {
      const r = await X.reel(S.doc, { height: what === 'mp4-4k' ? 3840 : 1920, fps: 30, resolve, kit: S.kit, signal: making.signal, onProgress: (p, t) => step(p, t) });
      return { ...(await hand(r.blob, `${base} ${r.height}p.${r.ext}`)), w: r.width, h: r.height, webm: r.ext !== 'mp4' };
    } finally { making = null; R.seekReel(S.doc, S.t, resolve).then(draw); }
  }

  /* ---------- what the app may ask for ---------- */
  const byId = (id) => S.data.media.find((m) => m.id === id) || S.data.site.find((m) => m.id === id);
  let bar = null;
  const RUN = {
    // The app's sign-in is swapped for the page's own cookie, so photos, videos and music load by themselves.
    async init(token) {
      const r = await fetch('/api/auth/hand?next=/api/auth/me', { headers: token ? { 'X-PM-Auth': token } : {}, credentials: 'same-origin' });
      const me = await r.json().catch(() => ({}));
      if (me.role !== 'admin') throw new Error('The studio could not sign in. Lock the app, sign in again and come back.');
      if (S.data) return { again: true };
      S.data = await api('GET', '/api/admin/studio');
      S.kit = mergeKit(S.data.kit);
      S.tab = 'none';
      shell();
      S.view = 'all'; S.tab = 'none';
      watch(); fingers(); thumbsLater();
      // The letters of the text styles come first: a list measured without them would cut its pictures.
      R.preload({ w: 9, h: 9, theme: 'ivory', layers: TP.TEXTS.map((t) => t.l) }, { resolve, kit: S.kit }).then(() => { if (S.tab === 'text') renderPanel(); }).catch(() => {});
      return { claude: askOn(), sizes: TP.SIZES, templates: TP.PHOTO.map((t) => ({ id: t.id, name: t.name, cat: t.cat, size: t.size })), reels: TP.REELS.map((t) => ({ id: t.id, name: t.name, cat: t.cat })) };
    },
    async reload() { S.data = await api('GET', '/api/admin/studio'); S.kit = mergeKit(S.data.kit); renderPanel(); },
    // Small pictures of the ready-made templates, filled with the cafe's own photos.
    async thumbs(list, width) {
      for (const [id, kind] of list) {
        const tpl = (kind === 'reel' ? TP.REELS : TP.PHOTO).find((t) => t.id === id);
        const doc = fillSlots(docFrom(tpl, kind), pool()), c = document.createElement('canvas'), k = width / doc.w;
        c.width = Math.round(width); c.height = Math.round(doc.h * k);
        // White words need a darker ground than an empty page while the photos are missing.
        for (const q of doc.clips || []) if (q.type === 'image' && !await R.loadImage(resolve(q.src)).catch(() => null)) { q.type = 'color'; q.fill = '@dark'; delete q.src; }
        await R.preload(doc, { resolve, kit: S.kit });
        R.renderDoc(c.getContext('2d'), doc, { scale: k, preview: false, resolve, kit: S.kit, t: kind === 'reel' ? 1.6 : undefined, still: true });
        PM.emit('thumb', { id, url: canvasUrl(c), ar: doc.w / doc.h });
        await new Promise((ok) => setTimeout(ok, 0));
      }
    },
    async open(store, id, copy) { await RUN.leave(); await openSaved(store, id, copy); return { ok: Boolean(S.doc) && (copy || store === 'templates' ? S.meta.from === id : S.meta.id === id) }; },
    async blank(size) { await RUN.leave(); newBlank(TP.SIZES.find((s) => s.id === size), size === 'reel'); },
    async template(id, kind) { await RUN.leave(); newFromTemplate((kind === 'reel' ? TP.REELS : TP.PHOTO).find((t) => t.id === id), kind); },
    async photo(url, name) { await RUN.leave(); newBlank(TP.SIZES[0]); if (name) RUN.name(name); await addPhoto(url); const l = selLayer(); if (l) { Object.assign(l, { x: 0, y: 0, w: S.doc.w, h: S.doc.h }); S.undo = []; changed({ props: true, layers: true }); } },
    async design(text, name) {
      let j; try { j = JSON.parse(text); } catch (e) { j = null; }
      const doc = j && j.doc ? j.doc : j;
      if (!doc || !Array.isArray(doc.layers) || !doc.w || !doc.h) throw new Error('That is not a studio design file.');
      await RUN.leave();
      setDoc(doc, { name: String(j.name || name || 'Design').slice(0, 120) });
    },
    // Signed out in the middle of a design: the app keeps it (src/core/drafts.js), and it goes on where it was.
    unsaved() {
      if (S.editing) endEdit();
      return S.doc && S.dirty && ((S.doc.layers || []).length || (S.doc.clips || []).length) ? { doc: S.doc, meta: S.meta } : null;
    },
    goOn(d) { setDoc(d.doc, d.meta); S.dirty = true; lastEditAt = Date.now(); $('#st-state').textContent = 'Not saved'; },
    async picture(dataUrl, size, o) {
      const im = await R.loadImage(dataUrl);
      if (!im) throw new Error('That picture could not be opened.');
      await RUN.leave();
      picSize = size;
      const doc = await pictureTemplate(im, o, (t) => PM.emit('making', { p: 0.6, text: say(t) }));
      setDoc(fillSlots(doc, pool()), { name: `From a picture · ${today()}` });
    },
    // Saves what is open, if anything changed. The answer says whether everything is safe.
    async leave() {
      if (S.editing) endEdit();
      stop(); musicStop();
      const empty = !S.doc || (!(S.doc.layers || []).length && !(S.doc.clips || []).length && !S.meta.id);
      if (!empty && (S.dirty || saving)) await saveDesign(false, true);
      if (!empty && S.dirty) throw new Error('This design is not saved yet, because the cafe\'s server could not be reached. Check the internet and try again.');
      return { id: S.doc ? S.meta.id : '' };
    },
    drop() { S.dirty = false; }, // leave without saving, after the app has asked
    async save(copy) { await saveDesign(copy, false); if (S.dirty) throw new Error('The design could not be saved. Check the internet and try again.'); },
    template_save: () => save('templates'),
    name(v) { S.meta.name = v; $('#st-name').value = v; S.dirty = true; lastEditAt = Date.now(); $('#st-state').textContent = 'Not saved'; },
    undo: () => undoRedo(true), redo: () => undoRedo(false),
    zoom(k) { if (k) zoomBy(k); else fit(); later(); },
    typed: () => endEdit(),
    tab(id) { if (id !== 'photos') { S.swap = -1; S.pickBg = false; S.addOver = null; } S.tab = id; renderPanel(); later(); },
    cancelPick() { S.swap = -1; S.pickBg = false; S.addOver = null; later(); },
    use(src, id, type, value) {
      const el = found[src] && found[src].get(id);
      if (!el) return later();
      if (type === 'click') el.click();
      else if (type === 'hold' || type === 'let') el.dispatchEvent(new PointerEvent(type === 'hold' ? 'pointerdown' : 'pointerup', { bubbles: true, cancelable: true }));
      else if (type === 'color') { const dot = value && value[0] !== '#' ? el.querySelector(`[data-v="${value}"]`) : value ? null : el.querySelector('[data-v=""]'); if (dot) dot.click(); else { const i = el.querySelector('input'); i.value = value; i.dispatchEvent(new Event('input')); } }
      else if (type === 'check') { el.checked = value; el.dispatchEvent(new Event('change')); }
      else if (type === 'search') { el.value = value; el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); }
      else { el.value = value; el.dispatchEvent(new Event(type)); }
      if (type === 'click' && src === 'panel') { PM.panelSoon(); renderProps(); } // colours chosen there show in the settings too
      // A new intro or outro starts empty and fills up: show it filled.
      if (type === 'click' && S.tab === 'parts' && src === 'panel' && S.clip >= 0 && S.doc.clips[S.clip].role) { const c = R.clipTimes(S.doc)[S.clip]; seekTo(c.s + (c.e - c.s) * 0.7); }
      // The studio rounds an item's start to a tenth of a second, which can be just after the play line: then she would
      // not see what she has just added.
      const l = type === 'click' && src === 'panel' && isReel() && !S.playing && S.sel && layer(S.sel), w = l && absWin(l);
      if (w && w.a > S.t && w.a - S.t < 0.1) seekTo(w.a + 0.01);
      later();
    },
    // While choosing more items, a tap in the layers adds or takes away, as a tap on the picture does.
    select(id) {
      if (!S.multi) return select(id);
      const had = S.sels.length ? S.sels : S.sel ? [S.sel] : [], ids = had.includes(id) ? had.filter((x) => x !== id) : had.concat(id);
      if (ids.length > 1) selectSet(ids); else select(ids[0] || null);
    },
    block(gid) { selectSet((gid === 'frame' ? S.doc.layers.filter((l) => l.part === 'frame') : members(gid)).map((m) => m.id)); },
    hide(ids) { snap(); const ls = ids.map(layer), v = !ls[0].hidden; for (const l of ls) { if (v) l.hidden = true; else delete l.hidden; } changed({ layers: true, props: true }); },
    lock(id) { const l = layer(id); setter(l, 'locked', id, { props: true })(l.locked ? null : true); },
    order: (id, how) => arrange(layer(id), how), remove: (id) => removeLayer(layer(id)), copyItem: (id) => duplicate(layer(id)), unframe: () => removeFrame(),
    media(id) { const m = byId(id); if (m) usePhoto(m); },
    added(m) { if (!S.data.media.some((x) => x.id === m.id)) S.data.media.unshift(m); if (m.kind === 'image' && !m.thumb) makeThumb(m).catch(() => {}); if (S.tab === 'music') renderPanel(); },
    gone(id) { S.data.media = S.data.media.filter((m) => m.id !== id); },
    // One still of a video, kept on the server as its small picture.
    async still(id) {
      const m = byId(id), v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = m.url;
      await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('no picture')); setTimeout(ok, 8000); });
      await new Promise((ok) => { v.onseeked = ok; v.currentTime = Math.min(0.5, (v.duration || 1) / 2); setTimeout(ok, 3000); });
      const c = document.createElement('canvas'), k = 360 / Math.max(v.videoWidth, v.videoHeight, 1);
      c.width = Math.max(1, Math.round(v.videoWidth * k)); c.height = Math.max(1, Math.round(v.videoHeight * k));
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      const r = await api('POST', `/api/admin/studio/media/${id}/thumb`, await X.blobOf(c, 'image/jpeg', 0.82), 'image/jpeg');
      m.thumb = r.thumb; return { ...r, w: v.videoWidth, h: v.videoHeight, dur: v.duration };
    },
    /* reels */
    play: () => togglePlay(), seek(t) { stop(); seekTo(t); },
    clip(i) { if (S.swap !== i) S.swap = -1; S.clip = i; S.sel = null; S.sels = []; stop(); if (i >= 0) seekTo(R.clipTimes(S.doc)[i].s + 0.05); renderProps(); renderTimeline(); draw(); later(); },
    clipMove(i, to) { if (to === i) return; closePop(); S.swap = -1; snap(); const cs = S.doc.clips, [c] = cs.splice(i, 1); cs.splice(to, 0, c); S.clip = to; changed({ props: true, timeline: true }); },
    fitTen: () => fitTen(), tieAll: () => tieAll(),
    // An item's bar in the timeline: dragged along, or by one end ('l' or 'r'); dt is in seconds from where it was.
    bar(id, edge, phase, dt) {
      const l = layer(id);
      if (!l) return;
      if (phase === 'start') {
        const tm = R.clipTimes(S.doc), k = l.clip ? tm.findIndex((x) => x.c.id === l.clip) : -1, span = k >= 0 ? tm[k].e - tm[k].s : reelLen();
        snap(); stop();
        bar = { span, a: l.t0 == null ? 0 : Number(l.t0), b: l.t1 == null ? span : Number(l.t1), open: l.t1 == null };
      } else if (phase === 'move' && bar) {
        const lim = (v, a, b) => Math.max(a, Math.min(b, v)), { span, open } = bar;
        let { a, b } = bar;
        if (edge === 'l') a = lim(a + dt, 0, b - 0.3); else if (edge === 'r') b = lim(b + dt, a + 0.3, span); else if (open) a = lim(a + dt, 0, span - 0.3); else { const wide = b - a; a = lim(a + dt, 0, Math.max(0, span - wide)); b = a + wide; }
        if (a > 0.001) l.t0 = round(a, 2); else delete l.t0;
        if (edge === 'r' || !open) { if (b >= span - 0.05) delete l.t1; else l.t1 = round(b, 2); }
        draw();
      } else if (phase === 'end' && bar) { bar = null; changed({ props: S.sel === id, layers: true, timeline: true }); }
    },
    // The change into shot i: a still of each kind, made with this reel's own two shots.
    async joins(i) {
      await R.preload(S.doc, { resolve, kit: S.kit });
      const c = S.doc.clips[i], k = 150 / S.doc.w;
      return { now: c.trans || 'fade', dur: Math.min(transMax(i), R.transDur(c)), max: transMax(i), list: TRANS_LIST.map(([v, name]) => {
        const doc = Object.assign({}, S.doc, { clips: S.doc.clips.map((x, j) => (j === i ? Object.assign({}, x, { trans: v }) : x)) }), tm = R.clipTimes(doc)[i], cv = document.createElement('canvas');
        cv.width = 150; cv.height = Math.round(S.doc.h * k);
        R.renderDoc(cv.getContext('2d'), doc, { scale: k, preview: false, resolve, kit: S.kit, t: v === 'cut' ? tm.s : tm.s - tm.pre / 2, still: true });
        return { v, name, pic: canvasUrl(cv) };
      }) };
    },
    join(i, o) {
      const c = S.doc.clips[i];
      if (o.dur) { snap(`p:${c.id}:transDur`); c.transDur = round(o.dur, 1); return changed({ props: S.clip === i }); }
      if (o.trans && o.trans !== (c.trans || 'fade')) { snap(); c.trans = o.trans; changed({ timeline: true, props: S.clip === i }); }
      if (o.all) { snap(); S.doc.clips.forEach((x, j) => { if (!j) return; x.trans = c.trans || 'fade'; if (c.transDur != null) x.transDur = c.transDur; else delete x.transDur; }); changed({ timeline: true, props: S.clip > 0 }); }
      if (o.show) { if (S.playing) stop(); playStepPart(i, true); }
    },
    /* out */
    make, stopMaking() { if (making) making.abort(); },
    // Copies in other sizes, saved in My designs. The website's own window about it stays shut.
    async sizes(ids) { const n = S.data.designs.length, m = $('#st-modal'); PM.emit('making', { p: 0.3, text: 'Making the other sizes' }); await saveSizes(ids); m.hidden = true; m.replaceChildren(); return S.data.designs.length - n; },
    // Things worth a second look before the file is made.
    check() {
      const d = S.doc, out = [], say = (text, fix) => out.push({ text, fix });
      if (wordsOver()) say('Some words lie over each other or run off the page. Make them smaller, or write less.', true);
      if (d.layers.some((l) => l.type === 'image' && !l.hidden && !resolve(l.src))) say('A photo place is still empty.');
      const light = (c) => { const m = /^#(..)(..)(..)/.exec(hexOf(c)); return m ? (0.3 * parseInt(m[1], 16) + 0.59 * parseInt(m[2], 16) + 0.11 * parseInt(m[3], 16)) / 255 : 0; };
      if (d.layers.some((l) => l.type === 'qr' && !l.hidden && light(l.light || '#ffffff') - light(l.dark || '@ink') < 0.4)) say('A QR code has light dots, so phones may not read it. Choose it and give its dots a dark colour.');
      if (!isReel()) return out;
      const len = reelLen();
      if (len > 60) say(`The reel is ${round(len, 1)} seconds. Most reels work best under 30.`);
      if (!d.audio || !d.audio.src) say('There is no music.');
      if (d.audio && d.audio.src && d.audio.credit) say(`This music needs a credit in your post: ${d.audio.credit}`);
      return out;
    },
    // Words that outgrew the place the template gave them become smaller until they stand in it again.
    fitWords() {
      snap();
      for (const l of S.doc.layers) {
        if (l.type !== 'text' || l.hidden || !clashes(l)) continue;
        const least = l.size * 0.35;
        while (l.size > least && R.layoutText(measureCtx, l, S.kit).height > l.h) l.size = Math.round(l.size * 9.6) / 10;
      }
      changed({ layers: true, props: true }); later();
      return RUN.check();
    },
  };
  PM.run = (name, args) => { if (!RUN[name]) throw new Error(`The studio does not know "${name}".`); return RUN[name](...args); };
  PM.emit('ready', {});
