/*
 * Design studio (15 Dec 2026): the owner's own design app inside the admin dashboard, at /admin/studio.
 * Posts, stories, flyers and 10-second reels from ready-made Pick Me Cafe templates; a photo library with
 * Lightroom-style sliders; AI photo edits through the server; headers, footers and themes; download as PNG,
 * JPG, PDF (clickable links) or MP4, or save straight to Google Drive.
 * Uses StudioRender (drawing), StudioTemplates (ready-made designs) and StudioExport (files and Drive).
 */
(function () {
  'use strict';
  const R = window.StudioRender, TP = window.StudioTemplates, X = window.StudioExport;
  const $ = (s, el) => (el || document).querySelector(s);

  /* ---------- tiny DOM helper ---------- */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = Boolean(v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : String(kid));
    return el;
  }
  const uid = (p) => (p || 'l') + Math.random().toString(36).slice(2, 10);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const round = (v, n) => { const k = Math.pow(10, n || 0); return Math.round((Number(v) || 0) * k) / k; };

  async function api(method, url, body, type) {
    const opt = { method, headers: {}, credentials: 'same-origin' };
    if (body !== undefined) {
      if (type) { opt.headers['Content-Type'] = type; opt.body = body; } else { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    }
    const r = await fetch(url, opt).catch(() => { const e = new Error('No connection. Check the internet and try again.'); e.offline = true; throw e; });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401) { login('Please log in again.'); throw new Error('Please log in again.'); }
    if (!r.ok) { const e = new Error(data.error || `Something went wrong (${r.status}).`); e.status = r.status; e.data = data; throw e; }
    return data;
  }
  let flashTimer = null;
  function flash(msg, bad, stay) {
    const f = $('#st-flash');
    f.textContent = msg;
    f.className = 'st-flash is-on' + (bad ? ' is-bad' : '');
    clearTimeout(flashTimer);
    if (!stay) flashTimer = setTimeout(() => { f.className = 'st-flash'; }, bad ? 7000 : 3200);
  }
  // 18 Dec 2026: big files (an 88 MB iPhone video takes a minute or more) go up with a progress number that stays on
  // screen, so nobody thinks nothing is happening and tries again or reloads the page (which stopped the upload).
  function upload(url, file, type, onPct) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', url);
      x.withCredentials = true;
      x.setRequestHeader('Content-Type', type);
      x.upload.onprogress = (e) => { if (e.lengthComputable && onPct) onPct(e.loaded / e.total); };
      x.onload = () => {
        let data = {};
        try { data = JSON.parse(x.responseText || '{}'); } catch { /* not JSON */ }
        if (x.status === 401) { login('Please log in again.'); return reject(new Error('Please log in again.')); }
        if (x.status < 200 || x.status >= 300) return reject(new Error(data.error || (x.status === 413 ? 'That file is too big to upload.' : `Something went wrong (${x.status}).`)));
        resolve(data);
      };
      x.onerror = () => reject(new Error('The upload stopped (the internet connection dropped). Please try again.'));
      x.ontimeout = x.onerror;
      x.send(file);
    });
  }

  /* ---------- state ---------- */
  const S = {
    data: null, kit: null, doc: null,
    meta: { id: '', name: '', store: 'designs', from: '', cat: '' },
    sel: null, clip: -1, zoom: 0.5, tab: 'templates', cat: 'All',
    undo: [], redo: [], lastKey: '', lastAt: 0, dirty: false,
    t: 0, playing: false, editing: null, clipboard: null, drag: null,
    swap: -1, lastLen: 0, sheet: '', pop: 0, sels: [], multi: false,
    view: 'all', step: 0, join: 0, loop: null, loopOf: null, addTo: null,
    more: false, pickBg: false, addOver: null, swapLayer: null, tries: [],
  };
  const resolve = (src) => (!src || src[0] === '@' ? '' : src);
  const layer = (id) => (S.doc.layers || []).find((l) => l.id === id) || null;
  const selLayer = () => (S.sel ? layer(S.sel) : null);
  // Phase 4: several items chosen at once (a block, gid, or a hand-picked set). S.sels holds their ids.
  const selSet = () => (S.sels || []).map(layer).filter(Boolean);
  const members = (gid) => (S.doc.layers || []).filter((l) => l.gid && l.gid === gid);
  // The box around a set of items (rotations included), in design pixels.
  function setBox(ls) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const l of ls) for (const [x, y] of R.corners(l, boxH(l))) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  // Grows or shrinks one item of a set by f about the point (ax, ay), from its saved state o; turns stay as they are.
  function scaleFrom(l, o, f, ax, ay) {
    const oh = boxH(o);
    const cx = ax + (o.x + o.w / 2 - ax) * f, cy = ay + (o.y + oh / 2 - ay) * f;
    l.w = Math.max(4, Math.round(o.w * f));
    if (o.type !== 'line') l.h = Math.max(1, Math.round(o.h * f));
    l.x = Math.round(cx - l.w / 2);
    l.y = Math.round(cy - (o.type === 'line' ? o.h : oh * f) / 2);
    for (const k of ['size', 'strokeW', 'pad', 'radius', 'shadowBlur', 'blur']) if (o[k] != null && typeof o[k] === 'number') l[k] = round(o[k] * f, 1);
  }
  function selectSet(ids) {
    if (S.editing) endEdit();
    S.sels = ids.slice(); S.sel = null; S.clip = -1;
    sheet('props');
    renderProps(); renderTimeline(); draw();
  }
  const isReel = () => S.doc && S.doc.kind === 'reel';
  const measureCtx = document.createElement('canvas').getContext('2d');
  const boxH = (l) => (l.type === 'text' ? Math.max(l.h, R.layoutText(measureCtx, l, S.kit).height) : l.h);
  const visibleAt = (l, t) => {
    if (!isReel() || t == null) return true;
    const a = R.liveTimes(S.doc, l);
    if (!a) return false;
    return (a.t1 == null || a.t0 == null || Number(a.t1) > Number(a.t0)) && ((a.t0 == null || t >= a.t0) && (a.t1 == null || t <= a.t1));
  };
  // An item's start and end on the reel's clock (numbers), for tied and whole-reel items alike.
  const absWin = (l) => { const len = R.reelLength(S.doc); const a = R.liveTimes(S.doc, l); return a ? { a: a.t0 == null ? 0 : Number(a.t0), b: a.t1 == null ? len : Number(a.t1) } : null; };
  // Tie an item to a shot keeping where it is on the reel's clock (the shot under its middle, or under the play line
  // for an item that shows the whole time), and the way back.
  function tie(l, k) {
    if (!isReel() || !S.doc.clips.length) return;
    const tm = R.clipTimes(S.doc), len = R.reelLength(S.doc);
    const w = absWin(l) || { a: 0, b: len };
    if (k == null) k = l.t0 == null && l.t1 == null ? R.shotAt(S.doc, S.t, tm) : R.shotAt(S.doc, (w.a + w.b) / 2, tm);
    const sh = tm[k];
    const t0 = Math.max(0, w.a - sh.s), t1 = w.b - sh.s, d = sh.e - sh.s;
    l.clip = sh.c.id;
    if (t0 > 0.001 && t0 < d - 0.1) l.t0 = round(t0, 2); else delete l.t0;
    if (t1 < d - 0.05 && t1 > (l.t0 || 0) + 0.1) l.t1 = round(t1, 2); else delete l.t1;
  }
  function untie(l) {
    const w = absWin(l), len = R.reelLength(S.doc);
    delete l.clip;
    if (!w) { delete l.t0; delete l.t1; return; }
    if (w.a > 0.001) l.t0 = round(w.a, 2); else delete l.t0;
    if (w.b < len - 0.05) l.t1 = round(w.b, 2); else delete l.t1;
  }
  const plainTimes = (tm) => tm.map((x) => ({ c: { id: x.c.id }, s: x.s, e: x.e }));
  const reelLen = () => R.reelLength(S.doc);

  /* ---------- start ---------- */
  function login(msg) {
    const app = $('#st-app');
    const pw = h('input', { class: 'st-input', type: 'password', autocomplete: 'current-password', required: true, 'aria-label': 'Owner password' });
    const err = h('p', { class: 'st-err' }, msg || '');
    app.replaceChildren(h('form', { class: 'st-login', onsubmit: async (e) => {
      e.preventDefault();
      try { await api('POST', '/api/auth/login', { password: pw.value, remember: true }); start(); } catch (x) { err.textContent = x.message; }
    } }, h('h1', {}, 'Design studio'), h('p', {}, 'Owner password'), pw, err, h('button', { class: 'st-btn st-btn--main', type: 'submit' }, 'Log in')));
    pw.focus();
  }
  async function start() {
    let me;
    try { me = await api('GET', '/api/auth/me'); } catch { me = {}; }
    if (me.role !== 'admin') return login(me.role ? 'Only the owner can open the design studio. Please log in with the owner password.' : '');
    try { S.data = await api('GET', '/api/admin/studio'); } catch (x) { $('#st-app').replaceChildren(h('p', { class: 'st-boot' }, x.message)); return; }
    S.kit = mergeKit(S.data.kit);
    shell();
    const want = /^#(d[a-z0-9]{6,30})$/.exec(location.hash);
    if (want && S.data.designs.some((d) => d.id === want[1])) openSaved('designs', want[1]);
    // A fresh open starts blank (an Instagram post 4:5, no photo or words); ready-made designs are in Templates.
    else newBlank(TP.SIZES.find((x) => x.id === 'post45') || TP.SIZES[0]);
    thumbsLater();
    window.addEventListener('beforeunload', (e) => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });
  }
  function mergeKit(saved) {
    const base = TP.defaultKit(S.data.links);
    const k = Object.assign({}, base, saved || {});
    k.handles = Object.assign({}, base.handles, { name: (S.data.brand && S.data.brand.name) || base.handles.name }, (saved && saved.handles) || {});
    k.links = Object.assign({}, base.links, (saved && saved.links) || {});
    return k;
  }
  /* ---------- Round 2: small copies of photos (360 px), so lists and shot rows show at once ---------- */
  // The library and the shot rows show these; drawing and exports always use the full photo.
  function thumbFor(src) {
    if (!src || !S.data) return src;
    const m = S.data.media.find((x) => x.url === src);
    return (m && m.thumb) || src;
  }
  async function makeThumb(m, from) {
    if (!m || m.kind !== 'image' || m.thumb) return;
    // A throwaway image (not the drawing cache), so a big library is not kept in memory after its thumbs are made.
    const im = await new Promise((res) => { const i = new Image(); i.decoding = 'async'; i.onload = () => res(i); i.onerror = () => res(null); i.src = from || m.url; });
    if (!im || !im.naturalWidth) return;
    const k = Math.min(1, 360 / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(im, 0, 0, c.width, c.height);
    im.src = '';
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
    if (!blob) return;
    try { const r = await api('POST', `/api/admin/studio/media/${m.id}/thumb`, blob, 'image/jpeg'); m.thumb = r.thumb || ''; } catch (x2) { /* the full photo still shows */ }
  }
  // Photos uploaded before small copies existed get one, a few at a time while the page is idle.
  function thumbsLater() {
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 400));
    const next = () => {
      const m = S.data.media.find((x) => x.kind === 'image' && !x.thumb && !x.noThumb);
      if (!m) return;
      makeThumb(m).catch(() => {}).then(() => { if (!m.thumb) m.noThumb = true; idle(next, { timeout: 4000 }); });
    };
    idle(next, { timeout: 4000 });
  }
  // Photos to fill a new template's empty frames with: the studio's own uploads first, then the website's.
  function pool() {
    return S.data.media.filter((m) => m.kind === 'image').map((m) => m.url).concat(S.data.site.map((m) => m.url));
  }
  function fillSlots(doc, photos) {
    const fill = (s) => (s && /^@\d+$/.test(s) ? (photos[(Number(s.slice(1)) - 1) % Math.max(1, photos.length)] || s) : s);
    for (const l of doc.layers || []) if (l.type === 'image') l.src = fill(l.src);
    for (const c of doc.clips || []) c.src = fill(c.src);
    return doc;
  }
  function docFrom(tpl, kind) {
    if (kind === 'reel') {
      return {
        v: 1, kind: 'reel', w: 1080, h: 1920, theme: tpl.theme || 'ivory', bg: '@dark', fx: tpl.fx || 'none', fadeOut: Boolean(tpl.fadeOut),
        clips: tpl.clips.map((c) => Object.assign(clone(c), { id: uid('c') })),
        layers: tpl.layers(S.kit).map((l) => Object.assign(clone(l), { id: uid() })), audio: null,
      };
    }
    const size = TP.SIZES.find((s) => s.id === tpl.size) || TP.SIZES[0];
    return { v: 1, kind: 'photo', w: size.w, h: size.h, theme: tpl.theme || 'ivory', bg: '@bg', fx: tpl.fx || 'none', layers: tpl.layers(S.kit).map((l) => Object.assign(clone(l), { id: uid() })) };
  }
  // With auto-save, moving to another design saves this one first (the save starts now, with this design).
  function leaveOk() {
    if (!S.dirty) return true;
    const empty = !(S.doc.layers || []).length && !(S.doc.clips || []).length;
    if (empty && !S.meta.id) return true;
    if (!saving) { if (S.editing) endEdit(); saveDesign(false, true); return true; }
    return window.confirm('Leave this design without saving it?');
  }
  function today() { const d = new Date(); return `${d.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]}`; }
  function setDoc(doc, meta) {
    closePop();
    stop();
    musicStop();
    clearTimeout(fitTimer); fitTimer = 0;
    const fixed = {};
    R.normalizeDoc(doc, uid, fixed);
    S.doc = doc;
    S.lastLen = doc.kind === 'reel' ? R.reelLength(doc) : 0;
    S.lastTimes = doc.kind === 'reel' ? plainTimes(R.clipTimes(doc)) : null;
    S.swap = -1;
    S.meta = Object.assign({ id: '', name: 'Untitled', store: 'designs', from: '', cat: '' }, meta);
    S.sel = null; S.sels = []; S.multi = false; S.clip = -1; S.t = 0; S.undo = []; S.redo = []; S.dirty = false;
    S.step = 0; S.join = 0; S.addTo = null; S.loop = null; S.loopOf = null; S.more = false; S.pickBg = false; S.addOver = null; S.swapLayer = null; S.tries = [];
    $('#st-name').value = S.meta.name;
    R.clearCache();
    renderAll();
    fit();
    refresh();
    history.replaceState(null, '', S.meta.id && S.meta.store === 'designs' ? `#${S.meta.id}` : location.pathname);
    if (fixed.moved) flash(fixed.moved === 1 ? '1 item started after the end of the reel, so it now shows in the last second.' : `${fixed.moved} items started after the end of the reel, so they now show in the last second.`);
  }
  function newFromTemplate(tpl, kind) {
    if (!leaveOk()) return;
    setDoc(fillSlots(docFrom(tpl, kind), pool()), { name: `${tpl.name} · ${today()}`, from: tpl.id });
  }
  function newBlank(size, reel) {
    if (!leaveOk()) return;
    const doc = reel
      ? { v: 1, kind: 'reel', w: 1080, h: 1920, theme: S.kit.theme || 'ivory', bg: '@dark', fx: 'none', clips: [], layers: [], audio: null }
      : { v: 1, kind: 'photo', w: size.w, h: size.h, theme: S.kit.theme || 'ivory', bg: '@bg', fx: 'none', layers: [] };
    // Short, and with a number when there is one of that name already: "Post · 28 Dec", "Post 2 · 28 Dec".
    const kind = reel ? 'Reel' : { post45: 'Post', square: 'Square post', story: 'Story', wide: 'Wide picture', fbcover: 'Facebook cover', a5: 'Flyer', a4: 'Poster', story4k: 'Story 4K' }[size.id] || size.name;
    const taken = new Set(S.data.designs.map((d) => d.name));
    let name = `${kind} · ${today()}`;
    for (let n = 2; taken.has(name); n += 1) name = `${kind} ${n} · ${today()}`;
    setDoc(doc, { name });
  }
  async function openSaved(store, id, copy) {
    if (!leaveOk()) return;
    try {
      const d = await api('GET', `/api/admin/studio/${store}/${id}`);
      const doc = d.doc;
      if (store === 'templates' || copy) setDoc(doc, { name: copy ? `${d.name} (copy)` : `${d.name} · ${today()}`, from: d.id });
      else setDoc(doc, { id: d.id, name: d.name, from: d.from, cat: d.cat, at: d.updatedAt });
    } catch (x) { flash(x.message, true); }
  }

  /* ---------- changes and undo ---------- */
  let endCompare = null; // puts the adjustments back if a save or Undo happens while comparing
  function snap(key) {
    if (endCompare) endCompare();
    if (fitTimer) flushFit();
    const now = Date.now();
    if (key && key === S.lastKey && now - S.lastAt < 1200) { S.lastAt = now; return; }
    S.undo.push(JSON.stringify(S.doc));
    if (S.undo.length > 100) S.undo.shift();
    S.redo = [];
    S.lastKey = key || ''; S.lastAt = now;
  }
  // After the reel gets longer or shorter, item times are fixed against the length before the change. A slider drag
  // is one change: the fix waits until the length has stopped changing for a moment (saving does it at once).
  let fitTimer = 0;
  function flushFit() {
    clearTimeout(fitTimer); fitTimer = 0;
    if (!S.doc || !isReel()) return;
    const len = R.reelLength(S.doc);
    if (S.lastLen && Math.abs(len - S.lastLen) > 1e-6) {
      const moved = R.fitTimes(S.doc, S.lastLen);
      if (moved) flash(moved === 1 ? '1 item was past the new end of the reel, so it now starts 1 second before the end.' : `${moved} items were past the new end of the reel, so they now start 1 second before the end.`);
      if (S.t > len) S.t = len;
      if (S.sel) renderProps(); else renderLayers();
      draw();
    }
    S.lastLen = len;
  }
  function changed(o) {
    if (isReel()) {
      const tm = R.clipTimes(S.doc);
      const lt = S.lastTimes;
      if (lt && (lt.length !== tm.length || tm.some((x, k) => x.c.id !== lt[k].c.id || Math.abs(x.s - lt[k].s) > 1e-6))) R.followClips(S.doc, lt);
      S.lastTimes = plainTimes(tm);
      const len = R.reelLength(S.doc);
      if (S.t > len) S.t = len;
      if (S.lastLen && Math.abs(len - S.lastLen) > 1e-6) { clearTimeout(fitTimer); fitTimer = setTimeout(flushFit, 400); }
    }
    S.dirty = true; lastEditAt = Date.now();
    $('#st-state').textContent = 'Not saved';
    refresh();
    if (o && o.props) renderProps();
    if (o && o.timeline) renderTimeline();
    if (o && o.layers) renderLayers();
  }
  function undoRedo(back) {
    if (endCompare) endCompare();
    closePop();
    const from = back ? S.undo : S.redo, to = back ? S.redo : S.undo;
    if (!from.length) return;
    to.push(JSON.stringify(S.doc));
    S.doc = JSON.parse(from.pop());
    clearTimeout(fitTimer); fitTimer = 0; S.swap = -1;
    S.lastLen = isReel() ? R.reelLength(S.doc) : 0;
    S.lastTimes = isReel() ? plainTimes(R.clipTimes(S.doc)) : null;
    if (S.sel && !layer(S.sel)) S.sel = null;
    S.sels = (S.sels || []).filter((id) => layer(id));
    if (S.sels.length < 2) S.sels = [];
    if (S.clip >= (S.doc.clips || []).length) S.clip = -1;
    S.lastKey = '';
    S.dirty = true; lastEditAt = Date.now();
    fit(true);
    changed({ props: true, timeline: true, layers: true });
  }

  /* ---------- drawing the stage ---------- */
  let drawQueued = false;
  function draw() {
    if (drawQueued) return;
    drawQueued = true;
    requestAnimationFrame(() => {
      drawQueued = false;
      const c = $('#st-canvas');
      if (!c || !S.doc) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const ctx = c.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      R.renderDoc(ctx, S.doc, { scale: S.zoom * dpr, preview: true, resolve, kit: S.kit, t: isReel() ? S.t : undefined, skip: S.editing, still: isReel() && !S.playing, extra: viewSteps() && stepId() === 'words' ? S.tries : null });
      overlay();
    });
  }
  let loadSeq = 0;
  function refresh() {
    draw();
    const n = ++loadSeq;
    R.preload(S.doc, { resolve, kit: S.kit }).then(() => { if (n === loadSeq) draw(); });
  }
  function fit(keep) {
    const wrap = $('#st-stage-wrap');
    if (!wrap || !S.doc) return;
    if (!keep) {
      const m = wrap.clientWidth < 700 ? 12 : 48;
      const aw = Math.max(120, wrap.clientWidth - m), ah = Math.max(120, wrap.clientHeight - m);
      S.zoom = Math.max(0.05, Math.min(aw / S.doc.w, ah / S.doc.h, 2));
    }
    const c = $('#st-canvas');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(S.doc.w * S.zoom * dpr);
    c.height = Math.round(S.doc.h * S.zoom * dpr);
    c.style.width = `${S.doc.w * S.zoom}px`;
    c.style.height = `${S.doc.h * S.zoom}px`;
    const st = $('#st-stage');
    st.style.width = c.style.width; st.style.height = c.style.height;
    $('#st-zoom').textContent = `${Math.round(S.zoom * 100)}%`;
    draw();
  }
  function zoomBy(k) { S.zoom = Math.max(0.05, Math.min(4, S.zoom * k)); fit(true); }

  // The selection box, its handles and snap guides, drawn as page elements over the canvas.
  function overlay() {
    const ov = $('#st-ov');
    if (!ov) return;
    ov.replaceChildren();
    const l = selLayer();
    const z = S.zoom;
    if (S.drag && S.drag.guides) for (const g of S.drag.guides) ov.append(h('div', { class: `st-guide st-guide--${g.v ? 'v' : 'h'}`, style: g.v ? { left: `${g.at * z}px` } : { top: `${g.at * z}px` } }));
    const set = selSet();
    if (set.length) {
      const b = setBox(set);
      const fr = h('div', { class: 'st-sel st-sel--set', style: { left: `${b.x * z}px`, top: `${b.y * z}px`, width: `${b.w * z}px`, height: `${b.h * z}px` } });
      for (const m of set) { const mh = boxH(m); ov.append(h('div', { class: 'st-sel-m', style: { left: `${m.x * z}px`, top: `${m.y * z}px`, width: `${m.w * z}px`, height: `${mh * z}px`, transform: `rotate(${m.rot || 0}deg)` } })); }
      if (!(S.drag && S.drag.type === 'bmove') && !set.some((m) => m.locked)) for (const k of ['nw', 'ne', 'se', 'sw']) fr.append(h('div', { class: `st-hd st-hd--${k}`, 'data-h': 'b' + k }));
      ov.append(fr);
      return;
    }
    if (!l || l.hidden || S.editing === l.id) return;
    const hh = boxH(l);
    const box = h('div', { class: 'st-sel' + (l.locked ? ' is-locked' : ''), style: { left: `${l.x * z}px`, top: `${l.y * z}px`, width: `${l.w * z}px`, height: `${hh * z}px`, transform: `rotate(${l.rot || 0}deg)` } });
    if (!l.locked && !(S.drag && S.drag.type === 'move')) {
      const corners = ['nw', 'ne', 'se', 'sw'];
      const sides = l.type === 'line' ? ['e', 'w'] : ['n', 'e', 's', 'w'];
      for (const k of (l.type === 'line' ? [] : corners).concat(sides)) box.append(h('div', { class: `st-hd st-hd--${k}`, 'data-h': k }));
      box.append(h('div', { class: 'st-hd st-hd--rot', 'data-h': 'rot', title: 'Turn' }));
    }
    if (l.link) box.append(h('div', { class: 'st-sel-link', title: l.link }, 'link'));
    ov.append(box);
  }

  /* ---------- pointer: select, move, resize, turn ---------- */
  function docPoint(e) {
    const r = $('#st-canvas').getBoundingClientRect();
    return { x: (e.clientX - r.left) / S.zoom, y: (e.clientY - r.top) / S.zoom };
  }
  function inside(l, px, py) {
    const hh = boxH(l);
    const cx = l.x + l.w / 2, cy = l.y + hh / 2, a = -(l.rot || 0) * Math.PI / 180;
    const dx = px - cx, dy = py - cy;
    const x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a);
    const pad = 6 / S.zoom;
    return Math.abs(x) <= l.w / 2 + pad && Math.abs(y) <= Math.max(hh, 12 / S.zoom) / 2 + pad;
  }
  function layerAt(px, py) {
    const ls = S.doc.layers || [];
    for (let i = ls.length - 1; i >= 0; i--) {
      const l = ls[i];
      if (l.hidden || !visibleAt(l, S.t)) continue;
      // A frame's border lines sit round the shots; a click on the shot inside them is not a click on the border.
      if (l.part === 'frame' && l.type === 'rect' && !l.fill) continue;
      if (inside(l, px, py)) return l;
    }
    return null;
  }
  function select(id) {
    if (S.editing) endEdit();
    S.sel = id;
    S.sels = [];
    if (!id) S.multi = false;
    if (id) S.clip = -1;
    const l = id ? layer(id) : null;
    if (l && isReel() && !visibleAt(l, S.t)) {
      const w = absWin(l) || { a: 0, b: reelLen() };
      const t0 = w.a, t1 = w.b;
      stop();
      S.t = round(Math.min(reelLen(), t0 + Math.min(0.5, Math.max(0, (t1 - t0) / 2))), 2);
      R.seekReel(S.doc, S.t, resolve).then(draw);
    }
    if (id) sheet('props'); else if (S.sheet === 'props') sheet('');
    renderProps();
    renderLayers();
    renderTimeline();
    draw();
  }
  function onDown(e) {
    if (e.button !== 0 || !S.doc) return;
    if (S.editing && e.target.closest('.st-edit')) return;
    const hd = e.target.closest('.st-hd');
    const p = docPoint(e);
    let l;
    const sheetWas = S.sheet;
    // A set or block: Shift-click (or "Choose more" on a phone) adds or takes away; a click on a block member chooses
    // the whole block; dragging inside the frame moves it; a corner handle grows or shrinks every member together.
    const set = selSet();
    if (hd && hd.dataset.h[0] === 'b' && set.length) return startSetDrag(e, p, set, hd.dataset.h.slice(1));
    if (!hd) {
      let at = layerAt(p.x, p.y);
      // Round 2: a press on a frame's border (outside its window) takes hold of the whole frame.
      if (!at && S.doc.win && p.x >= 0 && p.y >= 0 && p.x <= S.doc.w && p.y <= S.doc.h) {
        const v = S.doc.win;
        if (p.x < v.x || p.x > v.x + v.w || p.y < v.y || p.y > v.y + v.h) at = (S.doc.layers || []).find((l) => l.part === 'frame' && !l.hidden) || null;
      }
      if (at && (e.shiftKey || S.multi)) {
        const add = at.gid ? members(at.gid).map((m) => m.id) : [at.id];
        let ids = S.sels.length ? S.sels.slice() : (S.sel ? [S.sel] : []);
        if (add.every((id) => ids.includes(id))) ids = ids.filter((id) => !add.includes(id)); else ids = ids.concat(add.filter((id) => !ids.includes(id)));
        if (ids.length === 1) select(ids[0]); else if (ids.length) selectSet(ids); else select(null);
        return;
      }
      if (set.length) {
        const b = setBox(set);
        const inBox = p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
        if ((at && S.sels.includes(at.id)) || (!at && inBox)) { if (S.sheet !== sheetWas) return; return startSetDrag(e, p, set, 'move'); }
      }
      if (at && at.gid && S.sel !== at.id) {
        const ms = members(at.gid);
        if (ms.length > 1) { selectSet(ms.map((m) => m.id)); if (S.sheet !== sheetWas) return; return startSetDrag(e, p, selSet(), 'move'); }
      }
    }
    if (hd) l = selLayer();
    else {
      l = layerAt(p.x, p.y);
      if ((l && l.id) !== S.sel) select(l ? l.id : null);
      if (!l && isReel()) {
        const k = viewSteps() && S.doc.clips.length ? R.shotAt(S.doc, S.t, R.clipTimes(S.doc)) : -1;
        const c = k >= 0 ? S.doc.clips[k] : null;
        if (c && S.clip === k && c.type !== 'color' && !S.multi) {
          e.preventDefault();
          $('#st-stage').setPointerCapture(e.pointerId);
          S.drag = { type: 'crop', k, sx: p.x, sy: p.y, o: Object.assign({ zoom: 1, x: 0.5, y: 0.5 }, c.crop), moved: false };
          return;
        }
        S.clip = c ? k : -1; S.sel = null; S.sels = []; S.more = false;
        renderProps(); renderTimeline(); draw(); stepsSoon();
      }
    }
    if (!l || l.locked) return;
    // On a phone the first tap opens the settings sheet and the picture gets smaller, so that tap only chooses.
    if (S.sheet !== sheetWas) return;
    e.preventDefault();
    $('#st-stage').setPointerCapture(e.pointerId);
    S.drag = { type: hd ? hd.dataset.h : 'move', id: l.id, sx: p.x, sy: p.y, o: clone(l), hh: boxH(l), targets: snapTargets(l), moved: false };
  }
  function startSetDrag(e, p, set, how) {
    if (set.some((m) => m.locked)) return;
    e.preventDefault();
    $('#st-stage').setPointerCapture(e.pointerId);
    const b = setBox(set);
    const ids = set.map((m) => m.id);
    const o = {};
    for (const m of set) o[m.id] = clone(m);
    const ax = how.includes('w') ? b.x + b.w : b.x, ay = how.includes('n') ? b.y + b.h : b.y; // the corner that stays
    const cx0 = how.includes('w') ? b.x : b.x + b.w, cy0 = how.includes('n') ? b.y : b.y + b.h; // the corner pulled
    const me = { id: '__set' };
    const tg = snapTargets(me, ids);
    const win = set.some((m) => m.part === 'frame') && S.doc.win ? clone(S.doc.win) : null;
    S.drag = { type: how === 'move' ? 'bmove' : 'bscale', ids, o, box: b, sx: p.x, sy: p.y, ax, ay, cx0, cy0, targets: tg, moved: false, win };
  }
  function setDragMove(d, p, e) {
    const dx = p.x - d.sx, dy = p.y - d.sy;
    if (!d.moved) {
      if (Math.hypot(dx, dy) * S.zoom < 3) return;
      d.moved = true;
      snap('drag:set:' + Date.now());
    }
    d.guides = [];
    if (d.type === 'bmove') {
      let mx = dx, my = dy;
      if (!e.altKey) {
        const th = 7 / S.zoom, b = d.box;
        const best = (vals, cands) => { let r = null; for (const v of vals) for (const c of cands) { const diff = c - v; if (Math.abs(diff) < th && (!r || Math.abs(diff) < Math.abs(r.diff))) r = { diff, at: c }; } return r; };
        const bx = best([b.x + dx, b.x + b.w / 2 + dx, b.x + b.w + dx], d.targets.xs);
        const by = best([b.y + dy, b.y + b.h / 2 + dy, b.y + b.h + dy], d.targets.ys);
        if (bx) { mx += bx.diff; d.guides.push({ v: true, at: bx.at }); }
        if (by) { my += by.diff; d.guides.push({ v: false, at: by.at }); }
      }
      for (const id of d.ids) { const l = layer(id), o = d.o[id]; if (l) { l.x = Math.round(o.x + mx); l.y = Math.round(o.y + my); } }
      if (d.win) { S.doc.win = Object.assign({}, d.win, { x: Math.round(d.win.x + mx), y: Math.round(d.win.y + my) }); S.doc.frameAuto = false; }
    } else {
      const den = Math.abs(d.cx0 - d.ax) + Math.abs(d.cy0 - d.ay);
      const f = Math.max(0.05, Math.min(20, (Math.abs(p.x - d.ax) + Math.abs(p.y - d.ay)) / Math.max(1, den)));
      for (const id of d.ids) { const l = layer(id); if (l) scaleFrom(l, d.o[id], f, d.ax, d.ay); }
      if (d.win) {
        const o = d.win, cx = d.ax + (o.x + o.w / 2 - d.ax) * f, cy = d.ay + (o.y + o.h / 2 - d.ay) * f;
        const ww = Math.max(40, Math.round(o.w * f)), hh = Math.max(40, Math.round(o.h * f));
        S.doc.win = Object.assign({}, o, { w: ww, h: hh, x: Math.round(cx - ww / 2), y: Math.round(cy - hh / 2), r: o.r ? Math.round(o.r * f) : o.r });
        S.doc.frameAuto = false;
      }
    }
    S.dirty = true; lastEditAt = Date.now();
    draw();
  }
  function snapTargets(me, skip) {
    const xs = [0, S.doc.w / 2, S.doc.w], ys = [0, S.doc.h / 2, S.doc.h];
    for (const l of S.doc.layers || []) {
      if (l.id === me.id || (skip && skip.includes(l.id)) || l.hidden || l.rot) continue;
      const hh = boxH(l);
      xs.push(l.x, l.x + l.w / 2, l.x + l.w);
      ys.push(l.y, l.y + hh / 2, l.y + hh);
    }
    return { xs, ys };
  }
  // Round 2: dragging a chosen shot on the picture moves which part of its photo shows (when zoomed in).
  function cropDragMove(d, p) {
    const c = S.doc.clips[d.k];
    if (!c) return;
    const dx = p.x - d.sx, dy = p.y - d.sy;
    if (!d.moved) { if (Math.hypot(dx, dy) * S.zoom < 3) return; d.moved = true; snap('crop:' + d.k + ':' + Date.now()); }
    const w = S.doc.w, hh = S.doc.h;
    const v = S.doc.win, s = v && v.w > 40 && v.h > 40 ? Math.max(v.w / w, v.h / hh) : 1;
    const src = resolve(c.src);
    const im = c.type === 'video' ? null : R.loaded.get(src);
    const iw = im ? im.naturalWidth || im.width : w, ih = im ? im.naturalHeight || im.height : hh;
    const z = Math.max(0.3, Number(d.o.zoom) || 1);
    const sc = Math.max(w / iw, hh / ih) * z;
    const ew = iw * sc - w, eh = ih * sc - hh; // how far the photo reaches past the shot's sides
    if (ew < 1 && eh < 1) { if (!d.told) { d.told = true; flash('Zoom in first (the Zoom slider), then drag to choose the part that shows.'); } return; }
    c.crop = Object.assign({}, c.crop || {}, { zoom: d.o.zoom,
      x: ew >= 1 ? round(Math.max(0, Math.min(1, d.o.x - dx / s / ew)), 3) : d.o.x,
      y: eh >= 1 ? round(Math.max(0, Math.min(1, d.o.y - dy / s / eh)), 3) : d.o.y });
    S.dirty = true; lastEditAt = Date.now();
    draw();
  }
  function onMove(e) {
    const d = S.drag;
    if (!d) return;
    if (d.type === 'crop') return cropDragMove(d, docPoint(e));
    if (d.ids) return setDragMove(d, docPoint(e), e);
    const l = layer(d.id);
    if (!l) return;
    const p = docPoint(e);
    const dx = p.x - d.sx, dy = p.y - d.sy, o = d.o;
    if (!d.moved) {
      if (Math.hypot(dx, dy) * S.zoom < 3) return;
      d.moved = true;
      snap('drag:' + l.id + ':' + Date.now());
    }
    d.guides = [];
    if (d.type === 'move') {
      let nx = o.x + dx, ny = o.y + dy;
      if (!e.altKey && !o.rot) {
        const th = 7 / S.zoom;
        const best = (vals, cands) => { let b = null; for (const v of vals) for (const c of cands) { const diff = c - v.at; if (Math.abs(diff) < th && (!b || Math.abs(diff) < Math.abs(b.diff))) b = { diff, at: c }; } return b; };
        const bx = best([{ at: nx }, { at: nx + o.w / 2 }, { at: nx + o.w }], d.targets.xs);
        const by = best([{ at: ny }, { at: ny + d.hh / 2 }, { at: ny + d.hh }], d.targets.ys);
        if (bx) { nx += bx.diff; d.guides.push({ v: true, at: bx.at }); }
        if (by) { ny += by.diff; d.guides.push({ v: false, at: by.at }); }
      }
      l.x = Math.round(nx); l.y = Math.round(ny);
    } else if (d.type === 'rot') {
      const cx = o.x + o.w / 2, cy = o.y + d.hh / 2;
      let a = Math.atan2(p.y - cy, p.x - cx) * 180 / Math.PI + 90;
      a = ((a % 360) + 540) % 360 - 180;
      if (e.shiftKey) a = Math.round(a / 15) * 15;
      else for (const s of [-180, -90, 0, 90, 180]) if (Math.abs(a - s) < 4) a = s;
      l.rot = Math.round(a * 10) / 10;
    } else {
      const hx = d.type.includes('e') ? 1 : d.type.includes('w') ? -1 : 0;
      const hy = d.type.includes('s') ? 1 : d.type.includes('n') ? -1 : 0;
      const a = (o.rot || 0) * Math.PI / 180;
      const lx = dx * Math.cos(-a) - dy * Math.sin(-a), ly = dx * Math.sin(-a) + dy * Math.cos(-a);
      let nw = o.w + hx * lx, nh = d.hh + hy * ly;
      const corner = hx && hy;
      const keep = corner && (e.shiftKey || ['image', 'logo', 'qr', 'icon', 'text'].includes(o.type));
      if (keep) { const f = Math.max(nw / o.w, nh / d.hh); nw = o.w * f; nh = d.hh * f; }
      nw = Math.max(8, nw); nh = Math.max(o.type === 'line' ? o.h : 8, nh);
      if (o.type === 'text' && corner) { const f = nw / o.w; l.size = Math.max(4, round(o.size * f, 1)); if (o.pad) l.pad = round(o.pad * f, 1); }
      if (o.type === 'qr') nh = nw;
      const sx = hx * (nw - o.w) / 2, sy = hy * (nh - d.hh) / 2;
      const cx = o.x + o.w / 2 + sx * Math.cos(a) - sy * Math.sin(a), cy = o.y + d.hh / 2 + sx * Math.sin(a) + sy * Math.cos(a);
      l.w = Math.round(nw);
      l.h = o.type === 'line' ? o.h : Math.round(o.type === 'text' && hy === 0 ? o.h : nh);
      l.x = Math.round(cx - nw / 2);
      l.y = Math.round(cy - (o.type === 'line' ? o.h : (o.type === 'text' && hy === 0 ? d.hh : nh)) / 2);
    }
    S.dirty = true; lastEditAt = Date.now();
    draw();
  }
  function onUp() {
    if (!S.drag) return;
    const moved = S.drag.moved;
    S.drag = null;
    if (moved && S.doc.frameAuto && S.doc.layers.some((l) => l.group === 'header' || l.group === 'footer')) refitFrame();
    if (moved) changed({ props: true, layers: true }); else overlay();
  }
  function onDbl(e) {
    const p = docPoint(e);
    const l = layerAt(p.x, p.y);
    if (l && l.gid && S.sels.includes(l.id)) { select(l.id); flash('Only this part is chosen now. Click outside to choose the whole block again.'); return; }
    if (l && l.type === 'text' && !l.locked) startEdit(l);
    else if (l && l.type === 'image') { select(l.id); setTab('photos'); flash('Click a photo on the left to put it in this frame.'); }
  }

  /* ---------- typing on the picture ---------- */
  function startEdit(l) {
    select(l.id);
    snap('edit:' + l.id);
    S.editing = l.id;
    const z = S.zoom;
    const fam = R.fontName(l.font);
    const ta = h('textarea', {
      class: 'st-edit', spellcheck: 'true',
      style: {
        left: `${l.x * z}px`, top: `${l.y * z}px`, width: `${l.w * z}px`, minHeight: `${boxH(l) * z}px`, transform: `rotate(${l.rot || 0}deg)`,
        font: `${l.italic ? 'italic ' : ''}${l.weight || 400} ${(l.size || 48) * z}px "${fam}", Jost, sans-serif`,
        lineHeight: String(l.lh || 1.2), letterSpacing: `${(Number(l.ls) || 0) * (l.size || 48) * z / 100}px`, textAlign: l.align || 'left',
        color: R.color(l.color || '@ink', S.doc), padding: `${(Number(l.pad) || 0) * z}px`, textTransform: l.upper ? 'uppercase' : 'none',
        background: l.bg ? R.color(l.bg, S.doc) : 'rgba(255,255,255,.08)',
      },
      oninput: (e) => { l.text = e.target.value; S.dirty = true; lastEditAt = Date.now(); e.target.style.height = 'auto'; e.target.style.height = `${e.target.scrollHeight}px`; },
      onblur: () => endEdit(),
      onkeydown: (e) => { if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); e.target.blur(); } e.stopPropagation(); },
    });
    ta.value = l.text || '';
    $('#st-stage').append(ta);
    draw();
    ta.focus();
    ta.select();
    ta.style.height = `${ta.scrollHeight}px`;
  }
  function endEdit() {
    if (!S.editing) return;
    S.editing = null;
    const ta = $('.st-edit');
    if (ta) ta.remove();
    changed({ props: true, layers: true });
  }

  /* ---------- adding things ---------- */
  // A new text goes under the texts that are already in the middle, not on top of them.
  function lower(l) {
    if (l.type !== 'text') return;
    const tall = (m) => m.h || (m.size || 60) * 1.4, gap = Math.round(S.doc.h * 0.015);
    let y = l.y;
    const hit = () => S.doc.layers.find((m) => m.type === 'text' && !m.hidden && (m.clip || '') === (l.clip || '') && m.x < l.x + l.w && l.x < m.x + m.w && m.y < y + tall(l) && y < m.y + tall(m));
    for (let m = hit(), n = 0; m && n < 40; m = hit(), n += 1) y = Math.round(m.y + tall(m) + gap);
    if (y + tall(l) <= S.doc.h) l.y = y;
  }
  function addLayer(l, o) {
    snap();
    l = Object.assign(clone(l), { id: uid() });
    if (!o || o.center !== false) {
      l.x = Math.round((S.doc.w - l.w) / 2);
      if (!(o && o.keepY)) l.y = Math.round((S.doc.h - (l.h || 0)) / 2);
    }
    if (isReel() && l.t0 == null && l.t1 == null && !l.clip && viewSteps() && stepId() === 'words' && S.addTo) {
      // Step by step: new words go where the Words step says (one shot or the whole reel).
      if (S.addTo !== 'whole' && S.doc.clips.some((c) => c.id === S.addTo)) l.clip = S.addTo;
      l.anim = l.anim || 'fade';
    } else if (isReel() && l.t0 == null && l.t1 == null && !l.clip) {
      // A new item shows from the play line. With the play line on a shot it belongs to that shot (travels and ends
      // with it); at the very start with no clip chosen it is for the whole reel (Phase 3, decision 3).
      const len = R.reelLength(S.doc);
      const at = round(Math.max(0, Math.min(Number(S.t) || 0, len - 0.5)), 1);
      const cs = S.doc.clips || [];
      if (cs.length && !(o && o.whole) && (at > 0 || S.clip >= 0)) {
        const tm = R.clipTimes(S.doc);
        const k = S.clip >= 0 && S.clip < cs.length && !(at > 0) ? S.clip : R.shotAt(S.doc, at, tm);
        l.clip = tm[k].c.id;
        const rel = round(Math.max(0, at - tm[k].s), 2);
        if (rel > 0.001 && rel < tm[k].e - tm[k].s - 0.3) l.t0 = rel;
      } else if (at > 0) l.t0 = at;
      l.anim = l.anim || 'fade';
    }
    if (l.type === 'text' && S.doc.look) applyLook(l);
    if (!o || (o.center !== false && !o.keepY)) lower(l);
    S.doc.layers.push(l);
    S.sel = l.id;
    sheet('props');
    changed({ props: true, layers: true });
    return l;
  }
  async function addPhoto(url, at) {
    const im = await R.loadImage(url);
    const ar = im ? im.naturalHeight / im.naturalWidth : 1;
    let w = S.doc.w * 0.62, hh = w * ar;
    if (hh > S.doc.h * 0.7) { hh = S.doc.h * 0.7; w = hh / ar; }
    const l = addLayer(TP.I(url, 0, 0, Math.round(w), Math.round(hh)), { center: !at });
    if (at) { l.x = Math.round(at.x - l.w / 2); l.y = Math.round(at.y - l.h / 2); changed({ props: true }); }
  }
  // Clicking a photo or video in the library.
  function usePhoto(m) {
    const l = selLayer();
    if (S.pickBg) {
      if (m.kind !== 'image') return flash('Choose a photo for the background.', true);
      snap(); S.pickBg = false;
      S.doc.bgImage = m.url; S.doc.bgCrop = { zoom: 1, x: 0.5, y: 0.5 };
      R.loadImage(m.url).then(draw);
      flash('The background now uses that photo.');
      if (viewSteps() && stepId() === 'photos') goStep(steps().findIndex((x) => x[0] === (isReel() ? 'look' : 'size')));
      return changed({ props: true });
    }
    if (isReel() && S.addOver && m.kind === 'image') {
      const cid = S.addOver; S.addOver = null;
      if (S.doc.clips.some((c) => c.id === cid)) return addOverPhoto(m.url, cid);
    }
    if (isReel()) {
      if (m.kind === 'audio') return setMusic(m);
      if (S.swap >= 0 && S.doc.clips[S.swap]) {
        const i = S.swap;
        snap();
        Object.assign(S.doc.clips[i], { src: m.url, type: m.kind === 'video' ? 'video' : 'image', vstart: 0 });
        if (m.kind === 'video' && m.dur) S.doc.clips[i].dur = Math.min(round(m.dur, 1), Math.max(1, S.doc.clips[i].dur));
        S.swap = -1; S.clip = i; S.sel = null;
        flash(`Clip ${i + 1} now uses that ${m.kind === 'video' ? 'video' : 'photo'}.`);
        if (S.tab === 'photos') renderPanel();
        return changed({ props: true, timeline: true });
      }
      if (l && l.type === 'image' && m.kind === 'image' && (!viewSteps() || S.swapLayer === l.id)) { snap(); l.src = m.url; S.swapLayer = null; flash('The photo in that frame is changed.'); return changed({ props: true }); }
      snap();
      const at = endAt();
      S.doc.clips.splice(at, 0, { id: uid('c'), src: m.url, type: m.kind === 'video' ? 'video' : 'image', dur: m.kind === 'video' && m.dur ? Math.min(4, round(m.dur, 1)) : 2.5, motion: 'in', trans: 'fade', adj: {}, crop: { zoom: 1, x: 0.5, y: 0.5 }, vstart: 0 });
      // The new clip is not "chosen", so the next click adds another clip instead of replacing this one.
      S.clip = -1; S.sel = null;
      flash(`Added as ${viewSteps() ? shotName(at) : `clip ${at + 1}`}${at < S.doc.clips.length - 1 ? ', before the outro' : ''}. ${phone() ? 'Tap' : 'Click'} more photos to add more.`);
      changed({ props: true, timeline: true, layers: true });
      if (!S.playing) { const tm = R.clipTimes(S.doc); if (tm[at]) seekTo(tm[at].s + 0.05); }
      return;
    }
    if (m.kind === 'video') return reelWithVideo(m);
    if (m.kind === 'audio') return flash('Music goes in reels. Start a reel from Templates.', true);
    if (l && l.type === 'image' && (!viewSteps() || S.swapLayer === l.id)) { snap(); l.src = m.url; S.swapLayer = null; flash('The photo in that frame is changed.'); return changed({ props: true }); }
    addPhoto(m.url);
  }
  // A video tapped while a photo design is open: videos only go in reels, so a new reel starts with it
  // (the photo design is saved first, as when any other design is opened).
  function reelWithVideo(m) {
    if (!leaveOk()) return;
    const doc = { v: 1, kind: 'reel', w: 1080, h: 1920, theme: S.kit.theme || 'ivory', bg: '@dark', fx: 'none', layers: [], audio: null,
      clips: [{ id: uid('c'), src: m.url, type: 'video', dur: m.dur ? Math.max(0.5, round(m.dur, 2)) : 4, motion: 'none', trans: 'fade', adj: {}, crop: { zoom: 1, x: 0.5, y: 0.5 }, vstart: 0 }] };
    setDoc(doc, { name: `Reel · ${today()}` });
    flash('A new reel started with this video. Your post was saved in My designs.');
  }
  // Round 2: a photo on top of one shot (shows with that shot only), chosen at once so it can be moved and sized.
  async function addOverPhoto(url, clipId) {
    const im = await R.loadImage(url);
    const ar = im ? im.naturalHeight / im.naturalWidth : 1;
    let w = S.doc.w * 0.5, hh = w * ar;
    if (hh > S.doc.h * 0.5) { hh = S.doc.h * 0.5; w = hh / ar; }
    const l = addLayer(Object.assign(TP.I(url, 0, 0, Math.round(w), Math.round(hh)), { clip: clipId, anim: 'pop' }));
    const k = S.doc.clips.findIndex((c) => c.id === clipId);
    const tm = R.clipTimes(S.doc);
    if (tm[k] && !S.playing) seekTo(tm[k].s + Math.min(0.8, (tm[k].e - tm[k].s) / 2));
    flash(`Photo added on top of ${shotName(k)}. Drag it to move it; pull a corner to size it.`);
    if (viewSteps()) stepsSoon();
    return l;
  }
  function setMusic(m) {
    if (!isReel()) return flash('Music goes in reels.', true);
    snap();
    S.doc.audio = { src: m.url, name: m.name || 'Music', vol: 1, start: 0 };
    if (m.lic && m.lic.credit) S.doc.audio.credit = String(m.lic.credit).slice(0, 300);
    changed({ timeline: true, props: true });
    flash('Music added to the reel.');
  }
  // Header or footer: for the whole reel (default), for the shot under the play line only, or one editable copy on
  // every shot (Phase 3). Each inserted set is one block that moves and resizes together (Phase 4, gid).
  function applyHeaderFooter(kind, item, scope) {
    scope = isReel() && S.doc.clips.length ? (scope || S.hfScope || 'reel') : 'reel';
    snap();
    const tm = isReel() ? R.clipTimes(S.doc) : [];
    const make = () => (kind === 'header' ? item.make(S.doc.w, S.kit) : item.make(S.doc.w, S.doc.h, S.kit));
    const set = (clipId) => {
      const gid = uid('g');
      return make().map((l) => {
        const c = Object.assign(clone(l), { id: uid(), group: kind, gid });
        if (isReel()) { delete c.t0; delete c.t1; c.anim = c.anim || 'fade'; } // the whole reel (or shot), however long it gets
        if (clipId) c.clip = clipId;
        return c;
      });
    };
    let ls;
    if (scope === 'shot') {
      const k = S.clip >= 0 && S.clip < tm.length ? S.clip : R.shotAt(S.doc, S.t, tm);
      const id = tm[k].c.id;
      // Replaces the whole-reel one and this shot's own; other shots keep theirs.
      S.doc.layers = S.doc.layers.filter((l) => !(l.group === kind && (!l.clip || l.clip === id)));
      ls = set(id);
      flash(`The ${kind} is on clip ${k + 1} only.`);
    } else if (scope === 'every') {
      S.doc.layers = S.doc.layers.filter((l) => l.group !== kind);
      ls = [].concat(...tm.map((x) => set(x.c.id)));
      flash(`One ${kind} on each of the ${tm.length} clips. Click one to change only that shot's.`);
    } else {
      S.doc.layers = S.doc.layers.filter((l) => l.group !== kind);
      ls = set(null);
    }
    S.doc.layers.push(...ls);
    S.sel = null;
    if (refitFrame()) flash(`The ${kind} is on, and the frame now fits round it.`);
    changed({ props: true, layers: true, timeline: true });
  }

  /* ---------- shell ---------- */
  const TABS = [
    ['templates', 'Templates', '<path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z"/>'],
    ['photos', 'Photos', '<path d="M4 6h16v12H4z"/><path d="m4 16 5-5 4 4 3-3 4 4"/><circle cx="15.5" cy="9.5" r="1.5"/>'],
    ['text', 'Text', '<path d="M5 6h14M12 6v13M9 19h6"/>'],
    ['elements', 'Elements', '<circle cx="8" cy="8" r="4"/><path d="M13 13h7v7h-7zM4 20l4-6 4 6z"/>'],
    ['brand', 'Brand', '<path d="M12 3 4 7v6c0 4 3.5 7 8 8 4.5-1 8-4 8-8V7z"/>'],
    ['mine', 'My designs', '<path d="M4 5h6l2 2h8v12H4z"/>'],
    ['claude', 'Ask Claude', '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>'],
  ];
  const svgIcon = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = d; return s; };
  function shell() {
    const app = $('#st-app');
    const menu = (label, cls, items) => h('details', { class: `st-menu ${cls || ''}` }, h('summary', { class: 'st-btn' + (cls === 'is-main' ? ' st-btn--main' : '') }, label), h('div', { class: 'st-menu-list' }, items));
    app.replaceChildren(
      h('header', { class: 'st-top' },
        h('a', { class: 'st-back', href: '/admin' }, '‹ Admin'),
        h('input', { id: 'st-name', class: 'st-name', 'aria-label': 'Design name', maxlength: '120', oninput: (e) => { S.meta.name = e.target.value; S.dirty = true; lastEditAt = Date.now(); $('#st-state').textContent = 'Not saved'; } }),
        h('span', { id: 'st-state', class: 'st-state' }),
        h('div', { id: 'st-viewsw', class: 'st-viewsw', hidden: true }),
        h('div', { class: 'st-top-gap' }),
        h('button', { class: 'st-icon', title: 'Undo (Ctrl+Z)', 'aria-label': 'Undo', onclick: () => undoRedo(true) }, '↶'),
        h('button', { class: 'st-icon', title: 'Redo (Ctrl+Shift+Z)', 'aria-label': 'Redo', onclick: () => undoRedo(false) }, '↷'),
        h('div', { class: 'st-zoombox' },
          h('button', { class: 'st-icon', 'aria-label': 'Zoom out', onclick: () => zoomBy(1 / 1.2) }, '−'),
          h('button', { id: 'st-zoom', class: 'st-zoomval', title: 'Fit to screen', onclick: () => fit() }, '100%'),
          h('button', { class: 'st-icon', 'aria-label': 'Zoom in', onclick: () => zoomBy(1.2) }, '+')),
        menu('Save', 'is-main', [
          h('button', { onclick: (e) => { closeMenus(e); save('designs'); } }, 'Save design'),
          h('button', { onclick: (e) => { closeMenus(e); save('designs', true); } }, 'Save as a new copy'),
          h('button', { onclick: (e) => { closeMenus(e); save('templates'); } }, 'Save as my template'),
        ]),
        h('div', { id: 'st-dl', class: 'st-menu-host' }),
      ),
      h('div', { class: 'st-body' },
        h('nav', { class: 'st-rail', 'aria-label': 'Studio sections' }, TABS.filter(([id]) => id !== 'claude' || (S.data.claude && S.data.claude.on)).map(([id, label, icon]) => h('button', { class: 'st-tab', 'data-tab': id, onclick: () => setTab(id) }, svgIcon(icon), h('span', {}, label))),
          h('button', { class: 'st-tab st-tab--set', 'aria-label': 'Settings and layers', onclick: () => { if (S.sheet === 'props') return sheet(''); if (S.sel) select(null); renderProps(); sheet('props'); } }, svgIcon('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>'), h('span', {}, 'Settings'))),
        h('aside', { id: 'st-panel', class: 'st-panel' }),
        h('main', { class: 'st-main' },
          h('div', { id: 'st-stage-wrap', class: 'st-stage-wrap', ondragover: (e) => e.preventDefault(), ondrop: onDrop },
            h('div', { id: 'st-stage', class: 'st-stage', onpointerdown: onDown, onpointermove: onMove, onpointerup: onUp, onpointercancel: onUp, ondblclick: onDbl },
              h('canvas', { id: 'st-canvas' }), h('div', { id: 'st-ov', class: 'st-ov' }))),
          h('div', { id: 'st-timeline', class: 'st-timeline' })),
        h('aside', { id: 'st-props', class: 'st-props' }),
        h('aside', { id: 'st-steps', class: 'st-steps', 'aria-label': 'Make the reel step by step', onpointerdown: () => { stepsHold = true; }, onfocusout: stepsFlush }),
      ),
      h('div', { id: 'st-modal', class: 'st-modal', hidden: true }),
    );
    S.view = readView();
    document.addEventListener('keydown', onKey);
    const release = () => { if (stepsHold) { stepsHold = false; stepsFlush(); } };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    document.addEventListener('click', (e) => { if (!e.target.closest('.st-menu')) document.querySelectorAll('.st-menu[open]').forEach((m) => m.removeAttribute('open')); });
    window.addEventListener('resize', () => fit());
    window.addEventListener('resize', () => { if (!phone() && S.sheet) sheet(''); });
    setTab('templates', true);
  }
  function closeMenus() { document.querySelectorAll('.st-menu[open]').forEach((m) => m.removeAttribute('open')); }
  function renderAll() { applyView(); renderDownloads(); renderPanel(); renderProps(); renderTimeline(); }
  function setTab(id, quiet) {
    const again = S.tab === id && S.sheet === 'panel';
    if (id !== 'photos') S.swap = -1;
    S.tab = id;
    document.querySelectorAll('.st-tab').forEach((b) => b.classList.toggle('is-on', b.dataset.tab === id));
    renderPanel();
    if (!quiet && phone()) sheet(again ? '' : 'panel');
  }
  // On a phone the left panel and the settings open as sheets from the bottom, one at a time, under the picture.
  const phone = () => window.matchMedia('(max-width: 960px)').matches;
  function sheet(name) {
    if (!phone() || viewSteps()) name = '';
    if ((name || '') === S.sheet) return;
    S.sheet = name || '';
    const p = $('#st-panel'), q = $('#st-props');
    if (p) p.classList.toggle('is-sheet', S.sheet === 'panel');
    if (q) q.classList.toggle('is-sheet', S.sheet === 'props');
    const app = $('#st-app');
    if (app) { app.classList.toggle('has-sheet', Boolean(S.sheet)); app.classList.toggle('sheet-panel', S.sheet === 'panel'); }
    requestAnimationFrame(() => fit());
  }
  const sheetHead = (title, name) => h('div', { class: 'st-sheet-hd' }, h('strong', {}, title), h('button', { class: 'st-btn st-btn--s', onclick: () => sheet('') }, 'Done'));

  /* ---------- keyboard ---------- */
  function onKey(e) {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); save('designs'); return; }
    if (typing) return;
    const l = selLayer();
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); undoRedo(!e.shiftKey); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); undoRedo(false); return; }
    if (mod && e.key.toLowerCase() === 'd' && l) { e.preventDefault(); duplicate(l); return; }
    if (mod && e.key.toLowerCase() === 'c' && l) { S.clipboard = clone(l); return; }
    if (mod && e.key.toLowerCase() === 'v' && S.clipboard) { e.preventDefault(); const c = clone(S.clipboard); c.x += 30; c.y += 30; delete c.t0; delete c.t1; addLayer(c, { center: false }); return; }
    if (e.key === ' ' && isReel()) { e.preventDefault(); togglePlay(); return; }
    if (e.key === 'Escape') { S.multi = false; select(null); return; }
    const set = selSet();
    if (set.length) {
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeSet(set); return; }
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSet(set); return; }
      if (mod && e.key.toLowerCase() === 'g') { e.preventDefault(); if (e.shiftKey) ungroupSet(set); else groupSet(set); return; }
      const st = e.shiftKey ? 10 : 1;
      const mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
      if (mv && !set.some((m) => m.locked)) { e.preventDefault(); snap('nudge:set'); for (const m of set) { m.x += mv[0]; m.y += mv[1]; } changed({ props: true }); }
      return;
    }
    if (!l) {
      if ((e.key === 'Delete' || e.key === 'Backspace') && isReel() && S.clip >= 0) { e.preventDefault(); removeClip(S.clip); }
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeLayer(l); return; }
    if (e.key === 'Enter' && l.type === 'text') { e.preventDefault(); startEdit(l); return; }
    const step = e.shiftKey ? 10 : 1;
    const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (mv && !l.locked) { e.preventDefault(); snap('nudge:' + l.id); l.x += mv[0]; l.y += mv[1]; changed({ props: true }); }
  }
  function duplicate(l) { const c = clone(l); c.x += 30; c.y += 30; delete c.gid; addLayer(c, { center: false }); }
  function removeSet(set) { snap(); const ids = set.map((m) => m.id); S.doc.layers = S.doc.layers.filter((x) => !ids.includes(x.id)); S.sels = []; S.sel = null; if (set.some((m) => m.group === 'header' || m.group === 'footer')) refitFrame(); changed({ props: true, layers: true, timeline: true }); }
  function duplicateSet(set) {
    snap();
    const map = {};
    const copies = set.map((m) => { const c = Object.assign(clone(m), { id: uid() }); c.x += 30; c.y += 30; if (c.gid) c.gid = map[c.gid] || (map[c.gid] = uid('g')); return c; });
    S.doc.layers.push(...copies);
    S.sels = copies.map((c) => c.id); S.sel = null;
    changed({ props: true, layers: true, timeline: true });
  }
  function groupSet(set) {
    if (set.length < 2) return;
    snap();
    const gid = uid('g');
    for (const m of set) m.gid = gid;
    changed({ props: true, layers: true });
    flash('Made into one block: drag it to move everything, pull a corner to change its size. Double-click a part to change only that part.');
  }
  function ungroupSet(set) {
    snap();
    for (const m of set) delete m.gid;
    changed({ props: true, layers: true });
    flash('The block is now separate items. They stay chosen until you click elsewhere.');
  }
  // Settings for several items at once: size, block or not, line up, when they show, remove.
  function setProps(set) {
    const grouped = set[0].gid && set.every((m) => m.gid === set[0].gid);
    const out = [h('h3', { class: 'st-props-h' }, grouped ? 'Block' : 'Several items', h('small', {}, ` · ${set.length} parts`))];
    if (S.multi || phone()) out.push(h('button', { class: 'st-btn st-btn--s st-wide st-more' + (S.multi ? ' is-on' : ''), onclick: () => { S.multi = !S.multi; renderProps(); } }, S.multi ? 'Done choosing' : 'Choose more items'));
    // Size %: grows or shrinks every part together around the block's middle; the slider goes back to 100 % after.
    let base = null, b0 = null;
    const outv = h('output', {}, '100%');
    const sz = h('input', { type: 'range', min: 20, max: 300, step: 1, value: 100,
      oninput: (e) => {
        const f = Number(e.target.value) / 100;
        if (!base) { snap('size:set'); base = {}; for (const m of set) base[m.id] = clone(m); b0 = setBox(set); }
        outv.textContent = `${Math.round(f * 100)}%`;
        for (const m of set) scaleFrom(m, base[m.id], f, b0.x + b0.w / 2, b0.y + b0.h / 2);
        S.dirty = true; draw();
      },
      onchange: () => { base = null; changed({ props: true }); } });
    out.push(sec('Size', [h('label', { class: 'st-slider' }, h('span', {}, 'Size of all parts'), outv, sz),
      h('p', { class: 'st-hint' }, 'Or pull a corner of the frame on the picture. Text size, lines and corners grow with it.')]));
    const al = (how) => () => {
      snap();
      const b = setBox(set);
      for (const m of set) {
        const mb = setBox([m]);
        if (how === 'left') m.x += Math.round(b.x - mb.x);
        if (how === 'center') m.x += Math.round(b.x + b.w / 2 - (mb.x + mb.w / 2));
        if (how === 'right') m.x += Math.round(b.x + b.w - (mb.x + mb.w));
      }
      changed({ props: true });
    };
    const page = (how) => () => {
      snap();
      const b = setBox(set);
      const dx = how === 'center' ? Math.round((S.doc.w - b.w) / 2 - b.x) : 0;
      for (const m of set) m.x += dx;
      changed({ props: true });
    };
    out.push(sec('Place', [
      h('div', { class: 'st-row' }, h('button', { class: 'st-btn st-btn--s', onclick: al('left') }, 'Line up left'), h('button', { class: 'st-btn st-btn--s', onclick: al('center') }, 'Line up middles'), h('button', { class: 'st-btn st-btn--s', onclick: al('right') }, 'Line up right')),
      h('button', { class: 'st-btn st-btn--s st-wide', onclick: page('center') }, 'Put the block in the middle of the page'),
    ]));
    if (isReel()) {
      const at = () => round(Math.max(0, Math.min(Number(S.t) || 0, reelLen())), 1);
      const allT = (fn) => () => { snap(); for (const m of set) fn(m); changed({ props: true, layers: true, timeline: true }); };
      out.push(sec('When it shows', [
        h('p', { class: 'st-hint' }, 'These change every part of the block at once.'),
        h('button', { class: 'st-btn st-wide', onclick: allT((m) => { untie(m); if (at() > 0.001) m.t0 = at(); else delete m.t0; if (m.t1 != null && m.t1 <= (m.t0 || 0) + 0.2) delete m.t1; }) }, 'Start at the play line'),
        h('button', { class: 'st-btn st-wide', onclick: allT((m) => { untie(m); const v = at(); if (v >= reelLen() - 0.05) delete m.t1; else m.t1 = Math.max((m.t0 || 0) + 0.3, v); }) }, 'End at the play line'),
        S.doc.clips.length ? h('button', { class: 'st-btn st-wide', onclick: allT((m) => { delete m.t0; delete m.t1; delete m.clip; tie(m, R.shotAt(S.doc, S.t)); delete m.t0; delete m.t1; }) }, 'Only on the shot under the play line') : null,
        h('button', { class: 'st-link', onclick: allT((m) => { delete m.t0; delete m.t1; delete m.clip; }) }, 'Show it the whole time'),
      ]));
    }
    out.push(h('div', { class: 'st-row' },
      grouped ? h('button', { class: 'st-btn st-btn--s', onclick: () => ungroupSet(set) }, 'Ungroup') : h('button', { class: 'st-btn st-btn--s', onclick: () => groupSet(set) }, 'Group as a block'),
      h('button', { class: 'st-btn st-btn--s', onclick: () => duplicateSet(set) }, 'Duplicate'),
      h('button', { class: 'st-btn st-btn--s st-btn--bad', onclick: () => removeSet(set) }, 'Remove')));
    out.push(h('p', { class: 'st-hint' }, phone() ? 'Double-tap a part to change only that part.' : 'Double-click a part to change only that part. Shift-click adds or takes away an item.'));
    return out;
  }
  function removeLayer(l) { snap(); S.doc.layers = S.doc.layers.filter((x) => x.id !== l.id); S.sel = null; if (l.group === 'header' || l.group === 'footer') refitFrame(); changed({ props: true, layers: true }); }
  function arrange(l, how) {
    snap();
    const ls = S.doc.layers, i = ls.indexOf(l);
    ls.splice(i, 1);
    const j = how === 'front' ? ls.length : how === 'back' ? 0 : how === 'up' ? Math.min(ls.length, i + 1) : Math.max(0, i - 1);
    ls.splice(j, 0, l);
    changed({ layers: true });
  }

  /* ---------- drag a photo from the library onto the picture ---------- */
  function onDrop(e) {
    e.preventDefault();
    const url = e.dataTransfer.getData('text/x-studio');
    if (!url) { if (e.dataTransfer.files && e.dataTransfer.files.length) uploadFiles([...e.dataTransfer.files]); return; }
    const m = JSON.parse(url);
    const p = docPoint(e);
    const l = layerAt(p.x, p.y);
    if (isReel()) return usePhoto(m);
    if (m.kind !== 'image') return usePhoto(m);
    if (l && l.type === 'image') { snap(); l.src = m.url; S.sel = l.id; return changed({ props: true, layers: true }); }
    addPhoto(m.url, p);
  }

  /* ---------- left panel ---------- */
  /* ---------- Phase 6: step-by-step maker for reels ---------- */
  // Two ways to make a reel: everything at once (the panels round the picture) or one step at a time. The steps call
  // the same panel pieces as the full view, so both always edit the same design. The choice is kept on this device.
  const REEL_STEPS = [['intro', 'Intro'], ['look', 'Look'], ['photos', 'Photos'], ['joins', 'Changes'], ['words', 'Words'], ['music', 'Music'], ['outro', 'Outro'], ['check', 'Check']];
  // Round 2: photos and posts get the same one-step-at-a-time way, ending with a full preview and the downloads.
  const PHOTO_STEPS = [['size', 'Size'], ['photos', 'Photos'], ['words', 'Words'], ['frame', 'Header and footer'], ['check', 'Check']];
  const steps = () => (S.doc && !isReel() ? PHOTO_STEPS : REEL_STEPS);
  const STEP_TITLES = { intro: 'Choose how the reel starts', look: 'Header, footer and how words look', photos: 'Photos and clips', joins: 'The change between shots', words: 'Words on each shot', music: 'Music', outro: 'Choose how the reel ends', check: 'Check and download', size: 'Size and background', frame: 'Header and footer' };
  // doc.look: a text style and an entrance for every text not styled by hand (own: true).
  const TEXT_LOOKS = [
    ['classic', 'Classic', {}],
    ['modern', 'Modern', { '@display': 'Montserrat', '@serif': 'Lato', '@body': 'Lato' }],
    ['elegant', 'Elegant', { '@display': 'Playfair Display', '@serif': 'Cormorant Garamond', '@body': 'Cormorant Garamond' }],
    ['bold', 'Bold', { '@display': 'Oswald', '@serif': 'Josefin Sans', '@body': 'Josefin Sans' }],
    ['slab', 'Slab', { '@display': 'Roboto Slab', '@serif': 'Bitter', '@body': 'Bitter' }],
  ];
  const TEXT_ANIMS = [['none', 'None'], ['fade', 'Fade'], ['rise', 'Rise'], ['drop', 'Drop'], ['pop', 'Pop'], ['zoom', 'Zoom'], ['slide', 'Slide'], ['glide', 'Glide'], ['type', 'Typing']];
  const stepTitle = (id) => (!isReel() && id === 'words' ? 'Words on the picture' : !isReel() && id === 'photos' ? 'Photos on the picture' : !isReel() && id === 'check' ? 'Check the picture and download' : STEP_TITLES[id] || '');
  const OWN_KEYS = new Set(['font', 'size', 'weight', 'color', 'italic', 'upper', 'ls', 'lh', 'anim', 'align', 'shadow', 'stroke']);
  const viewSteps = () => Boolean(S.doc && S.view === 'steps');
  const stepId = () => steps()[Math.max(0, Math.min(steps().length - 1, S.step || 0))][0];
  function readView() {
    try { const v = localStorage.getItem('st-view'); if (v === 'steps' || v === 'all') return v; } catch (x) { /* private mode */ }
    return phone() ? 'steps' : 'all';
  }
  function setView(v) {
    if (S.view === v) return;
    stop(); closePop(); musicStop();
    S.pickBg = false; S.addOver = null; S.swapLayer = null;
    S.view = v;
    try { localStorage.setItem('st-view', v); } catch (x) { /* private mode */ }
    if (v === 'steps') sheet('');
    applyView();
    renderAll();
    if (v === 'steps') seekTo(stepRange(stepId()).a);
  }
  // The choice between the step-by-step reel maker and every tool at once. On a computer both show side by side;
  // on a narrow phone only the other choice shows, so it acts as one switch. The choice is remembered.
  function viewChoice(on, small) {
    const b = (v, lg, sm, tip) => h('button', { type: 'button', class: 'st-viewb' + ((v === 'steps') === on ? ' is-on' : ''), 'aria-pressed': String((v === 'steps') === on), title: tip, onclick: () => (S.doc ? setView(v) : pickView(v)) },
      h('span', { class: 'st-lg' }, lg), h('span', { class: 'st-sm' }, sm));
    return h('div', { class: 'st-viewseg' + (small ? ' st-viewseg--panel' : ''), role: 'group', 'aria-label': 'How to make designs' },
      b('steps', 'Step by step', 'Steps', 'Make it one step at a time'),
      b('all', 'All tools', 'All', 'Show every tool at once'));
  }
  // Choosing before a design is open (in Templates): remembered for the next design, reel or photo.
  function pickView(v) {
    S.view = v;
    try { localStorage.setItem('st-view', v); } catch (x) { /* private mode */ }
    if (S.tab === 'templates') renderPanel();
  }
  function applyView() {
    const app = $('#st-app');
    if (!app) return;
    const on = viewSteps();
    app.classList.toggle('is-steps', on);
    const sw = $('#st-viewsw');
    if (sw) {
      sw.hidden = !S.doc;
      sw.replaceChildren(viewChoice(on));
    }
    requestAnimationFrame(() => fit());
  }
  function seekTo(t) {
    if (!S.doc) return;
    if (!isReel()) { draw(); return; }
    S.t = Math.max(0, Math.min(reelLen(), Number(t) || 0));
    R.seekReel(S.doc, S.t, resolve).then(draw);
    draw(); timeUi();
  }
  // The part of the reel a step is about: the preview plays it in a loop.
  function stepRange(id) {
    const len = reelLen(), whole = { a: 0, b: len };
    const tm = R.clipTimes(S.doc);
    if (!tm.length) return whole;
    const span = (list) => (list.length ? { a: list[0].s, b: list[list.length - 1].e } : null);
    const plain = tm.filter((x) => !x.c.role);
    let r = whole;
    if (id === 'intro') r = span(tm.filter((x) => x.c.role === 'intro')) || { a: 0, b: Math.min(len, 2.5) };
    else if (id === 'outro') r = span(tm.filter((x) => x.c.role === 'outro')) || { a: Math.max(0, len - 2.5), b: len };
    else if (id === 'look') r = span(plain.slice(0, 1)) || whole;
    else if (id === 'photos') r = S.clip >= 0 && tm[S.clip] && !tm[S.clip].c.role ? { a: tm[S.clip].s, b: tm[S.clip].e } : span(plain) || whole;
    else if (id === 'joins' && S.join > 0 && tm[S.join]) r = { a: Math.max(0, tm[S.join].s - 1.2), b: Math.min(len, tm[S.join].s + 1.2) };
    else if (id === 'words') { const l = selLayer(); const w = l && absWin(l); if (w) r = { a: w.a, b: Math.min(len, w.b) }; }
    return { a: Math.max(0, Math.min(r.a, len)), b: Math.max(0, Math.min(r.b, len)) };
  }
  // Round 2: "Play this part" loops the step's part and follows every change while it plays (the part is read again
  // on each frame, so a longer shot or a moved text shows at once). "Play whole reel" plays from the start, no loop.
  function playStep() {
    if (S.playing && S.loopOf) { stop(); return; }
    if (S.playing) stop();
    const r = stepRange(stepId());
    S.loopOf = r.b - r.a >= 0.3 ? stepId() : null;
    if (S.loopOf && (S.t < r.a || S.t >= r.b - 0.05)) S.t = r.a;
    play();
  }
  function playWhole() {
    if (S.playing && !S.loopOf && !S.loop) { stop(); return; }
    if (S.playing) stop();
    S.t = 0;
    play();
  }
  function stepPlayUi() {
    const looping = S.playing && S.loopOf;
    const a = $('#st-sb-part'), b = $('#st-sb-whole'), pp = $('#st-sb-pp');
    if (a) { a.textContent = looping ? '❚❚ Pause' : '▶ Play this part'; a.classList.toggle('is-on', Boolean(looping)); }
    if (b) { b.textContent = S.playing && !S.loopOf ? '❚❚ Pause' : '▶ Play whole reel'; b.classList.toggle('is-on', Boolean(S.playing && !S.loopOf)); }
    if (pp) { pp.textContent = S.playing ? '❚❚' : '▶'; pp.setAttribute('aria-label', S.playing ? 'Pause' : 'Play'); }
  }
  // The bar under the step title: play or pause, a slider over the whole reel (the step's part is marked on it),
  // the time, and the two play buttons. On a phone it stays in view above the step's tools.
  function stepBar() {
    if (!isReel() || !S.doc.clips.length) return null;
    const len = reelLen(), r = stepRange(stepId());
    const scrub = h('input', { id: 'st-step-scrub', class: 'st-scrub', type: 'range', min: 0, max: len, step: 0.01, value: S.t, 'aria-label': 'Time in the reel',
      oninput: (e) => { if (S.playing) stop(); seekTo(Number(e.target.value)); } });
    const mark = h('i', { class: 'st-sb-part', style: { left: `${(r.a / len) * 100}%`, width: `${Math.max(0.5, ((r.b - r.a) / len) * 100)}%` } });
    return h('div', { class: 'st-stepbar' },
      h('div', { class: 'st-sb-row' },
        h('button', { id: 'st-sb-pp', class: 'st-play', 'aria-label': S.playing ? 'Pause' : 'Play', onclick: togglePlay }, S.playing ? '❚❚' : '▶'),
        h('div', { class: 'st-sb-track' }, mark, scrub),
        h('span', { id: 'st-step-time', class: 'st-time' }, `${S.t.toFixed(1)} / ${len.toFixed(1)} s`)),
      h('div', { class: 'st-sb-row st-sb-row--btns' },
        h('button', { id: 'st-sb-part', class: 'st-btn st-btn--s', onclick: playStep }, '▶ Play this part'),
        h('button', { id: 'st-sb-whole', class: 'st-btn st-btn--s', onclick: playWhole }, '▶ Play whole reel')));
  }
  function goStep(i) {
    i = Math.max(0, Math.min(steps().length - 1, i));
    stop(); closePop(); musicStop();
    if (steps()[i][0] !== 'photos') { S.pickBg = false; S.addOver = null; S.swapLayer = null; }
    S.step = i; S.swap = -1; S.tries = []; S.more = false;
    renderSteps(true);
    seekTo(stepRange(steps()[i][0]).a + 0.05);
  }
  function stepOk(id) { return id !== 'photos' || !isReel() || S.doc.clips.some((c) => !c.role); }
  // A step re-draws after a change, but not while a finger or the mouse is on one of its sliders or a box is being
  // typed in: it waits for the release, so the drag or the typing is never cut off.
  let stepsQ = false, stepsHold = false, stepsWait = false;
  function stepBusy() {
    const box = $('#st-steps'), a = document.activeElement;
    return stepsHold || Boolean(box && a && box.contains(a) && (/^(TEXTAREA|SELECT)$/.test(a.tagName) || (a.tagName === 'INPUT' && /^(text|number|color|search|url|email|tel)$/.test(a.type))));
  }
  function stepsSoon() {
    if (!viewSteps()) return;
    if (stepBusy()) { stepsWait = true; return; }
    if (stepsQ) return;
    stepsQ = true;
    queueMicrotask(() => { stepsQ = false; if (stepBusy()) stepsWait = true; else renderSteps(); });
  }
  const stepsFlush = () => setTimeout(() => { if (stepsWait && !stepBusy()) { stepsWait = false; renderSteps(); } }, 0);
  function shotName(i) {
    const c = S.doc.clips[i];
    if (!c) return '';
    if (c.role) return c.role === 'intro' ? 'Intro' : 'Outro';
    return `Shot ${S.doc.clips.slice(0, i).filter((x) => !x.role).length + 1}`;
  }
  function safeStep(fn) {
    try { return fn(); } catch (e) { console.error(e); return h('p', { class: 'st-hint st-hint--bad' }, 'Something went wrong in this step. Try Back and Next, or switch to All tools.'); }
  }
  function renderSteps(top) {
    const box = $('#st-steps');
    if (!box || !viewSteps()) return;
    const k = Math.max(0, Math.min(steps().length - 1, S.step || 0));
    S.step = k;
    const id = steps()[k][0];
    const old = box.querySelector('.st-steps-body');
    const keep = !top && old && old.dataset.step === id ? old.scrollTop : 0;
    box.replaceChildren(); // first, so photo tiles can be reused in the new body
    const body = h('div', { class: 'st-steps-body', 'data-step': id },
      S.askOpen && askOn() ? h('div', { class: 'st-askdrawer st-steps-sub' }, h('div', { class: 'st-row st-card-hd' }, h('strong', {}, `Ask Claude about ${stepId() === 'check' ? 'the reel' : `this step${S.clip >= 0 ? ` and ${shotName(S.clip)}` : selLayer() ? ' and the chosen item' : ''}`}`), h('button', { class: 'st-link', onclick: () => { S.askOpen = false; renderSteps(); } }, 'Close')), panelAssistant().slice(1)) : null,
      safeStep(() => (id === 'check' ? null : itemCard(id))), safeStep(() => stepBody(id)));
    const ok = stepOk(id);
    box.replaceChildren(
      h('div', { class: 'st-steps-hd' },
        h('ol', { class: 'st-steps-names' }, steps().map(([, name], i) => h('li', {}, h('button', { class: 'st-stepname' + (i === k ? ' is-on' : '') + (i < k ? ' is-done' : ''), 'aria-current': i === k ? 'step' : null, onclick: () => goStep(i) }, h('b', {}, String(i + 1)), h('span', {}, name))))),
        h('div', { class: 'st-steps-title' }, h('h2', {}, `${k + 1}. ${stepTitle(id)}`),
          askOn() ? h('button', { class: 'st-btn st-btn--s st-askbtn' + (S.askOpen ? ' is-on' : ''), 'aria-expanded': String(Boolean(S.askOpen)), onclick: () => { S.askOpen = !S.askOpen; renderSteps(); } }, '✦ Ask Claude') : null),
        stepBar()),
      body,
      h('div', { class: 'st-steps-ft' },
        h('button', { class: 'st-btn', disabled: k === 0 ? true : null, onclick: () => goStep(k - 1) }, '‹ Back'),
        h('span', { class: 'st-dots', role: 'img', 'aria-label': `Step ${k + 1} of ${steps().length}` }, steps().map((s, i) => h('i', { class: i === k ? 'is-on' : i < k ? 'is-done' : '' }))),
        k < steps().length - 1
          ? h('button', { class: 'st-btn st-btn--main st-next', disabled: ok ? null : true, title: ok ? null : 'Add at least one photo or clip first', onclick: () => goStep(k + 1) }, 'Next ›')
          : h('button', { class: 'st-btn st-btn--main', onclick: () => save('designs') }, 'Save')),
    );
    body.scrollTop = keep;
    stepPlayUi();
  }
  function stepBody(id) {
    const d = S.doc;
    if (id === 'size') {
      const resize = (s) => {
        if (s.w === d.w && s.h === d.h) return;
        snap();
        const nd = resizedDoc(d, s);
        d.w = nd.w; d.h = nd.h; d.layers = nd.layers;
        fit();
        changed({ props: true, layers: true });
        stepsSoon();
      };
      const b = brandBits();
      const empty = !(d.layers || []).length && !d.bgImage;
      return [
        empty ? h('div', { class: 'st-field' }, h('p', { class: 'st-hint' }, 'This design starts blank. You add photos in step 2, or you can start from a ready-made design instead.'),
          h('button', { class: 'st-btn st-btn--s', onclick: () => { setView('all'); setTab('templates'); } }, 'Use a ready-made design')) : null,
        H2('Size'),
        h('div', { class: 'st-chips' }, TP.SIZES.map((s) => h('button', { class: 'st-chip' + (s.w === d.w && s.h === d.h ? ' is-on' : ''), title: `${s.w} × ${s.h}`, onclick: () => resize(s) }, s.name))),
        h('p', { class: 'st-hint' }, `${d.w} × ${d.h}. Changing the size moves everything to fit.`),
        bgBlock(), b.themes, b.fx,
      ];
    }
    if (id === 'frame') {
      const b = brandBits();
      return [b.headers, b.footers, h('p', { class: 'st-hint' }, 'Drag a header or footer on the picture to move it; pull a corner to size it.')];
    }
    if (id === 'photos' && !isReel()) {
      const imgs = d.layers.filter((l) => l.type === 'image');
      return [
        S.swapLayer ? h('div', { class: 'st-modebar' }, h('span', {}, 'Choose a photo below to put in the chosen frame.'), h('button', { class: 'st-link', onclick: () => { S.swapLayer = null; stepsSoon(); } }, 'Cancel'))
          : S.pickBg ? h('div', { class: 'st-modebar' }, h('span', {}, 'Choose a photo below for the background.'), h('button', { class: 'st-link', onclick: () => { S.pickBg = false; stepsSoon(); } }, 'Cancel')) : null,
        h('p', { class: 'st-hint' }, `${phone() ? 'Tap' : 'Click'} a photo below to put it on the picture. To swap a photo already there, choose it on the picture, then Change the photo.`),
        imgs.length ? [H2(`Photos on the picture (${imgs.length})`), h('div', { class: 'st-addlist' }, imgs.map((l) => h('div', { class: 'st-row' },
          h('span', {}, layerName(l)),
          h('button', { class: 'st-link', onclick: () => select(l.id) }, 'Change'),
          h('button', { class: 'st-link st-link--bad', onclick: () => removeLayer(l) }, 'Remove'))))] : null,
        panelPhotos(true),
      ];
    }
    if (id === 'check' && !isReel()) {
      const texts = d.layers.filter((l) => l.type === 'text').length, imgs = d.layers.filter((l) => l.type === 'image').length;
      const hf = d.layers.some((l) => l.group === 'header' || l.group === 'footer');
      const row = (ok, text, step) => h('button', { class: 'st-checkrow' + (ok ? ' is-ok' : ''), onclick: () => goStep(steps().findIndex((x) => x[0] === step)) }, h('b', {}, ok ? '✓' : '–'), h('span', {}, text));
      return [
        h('p', { class: 'st-hint' }, 'The picture is shown exactly as it will download.'),
        h('div', { class: 'st-checklist' },
          row(true, `Size ${d.w} × ${d.h}`, 'size'),
          row(imgs > 0, imgs ? `${imgs} photo${imgs === 1 ? '' : 's'}` : 'No photos', 'photos'),
          row(texts > 0, texts ? `${texts} text${texts === 1 ? '' : 's'}` : 'No words', 'words'),
          row(hf, hf ? 'Header or footer' : 'No header or footer', 'frame')),
        H2('Download'),
        h('div', { class: 'st-row st-row--wrap' },
          h('button', { class: 'st-btn st-btn--main', onclick: () => exportPic('png', 1, false) }, 'PNG picture'),
          h('button', { class: 'st-btn', onclick: () => exportPic('png', 2, false) }, 'PNG, double size'),
          h('button', { class: 'st-btn', onclick: () => exportPic('jpg', 1, false) }, 'JPG picture'),
          h('button', { class: 'st-btn', onclick: () => exportPdf(false) }, 'PDF with clickable links'),
          canShare('image/png') ? h('button', { class: 'st-btn', onclick: () => exportPic('png', 1, false, true) }, 'Share') : null),
      ];
    }
    if (id === 'intro') return [h('p', { class: 'st-hint' }, phone() ? 'Tap one to see it move, tap it again to use it. Its words come from your details.' : 'Point at one to see it move, click to use it. Its words come from your details.'), partShelves('intro')];
    if (id === 'outro') return [h('p', { class: 'st-hint' }, 'The last shot: how people find and order from the cafe.'), partShelves('outro')];
    if (id === 'look') {
      const lk = d.look || {};
      const b = brandBits();
      return [
        H2('How the words look'),
        h('div', { class: 'st-chips' }, TEXT_LOOKS.map(([v, n, map]) => h('button', { class: 'st-chip' + ((lk.preset || 'classic') === v ? ' is-on' : ''), style: { fontFamily: `"${map['@display'] || 'Marcellus'}", serif` }, onclick: () => setLook({ preset: v }) }, n))),
        H2('How the words come in'),
        h('div', { class: 'st-chips' }, TEXT_ANIMS.map(([v, n]) => h('button', { class: 'st-chip' + (lk.anim === v ? ' is-on' : ''), onclick: () => setLook({ anim: v }) }, n))),
        h('p', { class: 'st-hint' }, 'These change every text you have not styled by hand. Text you style yourself keeps its own look.'),
        bgBlock(),
        b.themes, b.scope, b.headers, b.footers, partShelves('frame'),
      ];
    }
    if (id === 'photos') {
      const rows = d.clips.map((c, i) => (c.role ? null : clipRow(c, i))).filter(Boolean);
      const mode = S.pickBg ? 'Choose a photo below for the background.'
        : S.addOver ? `Choose a photo below to put on top of ${shotName(d.clips.findIndex((c) => c.id === S.addOver))}.`
          : S.swapLayer ? 'Choose a photo below to put in the chosen frame.' : '';
      return [
        mode ? h('div', { class: 'st-modebar' }, h('span', {}, mode), h('button', { class: 'st-link', onclick: () => { S.pickBg = false; S.addOver = null; S.swapLayer = null; stepsSoon(); } }, 'Cancel')) : null,
        rows.length
          ? [H2(`Your shots (${rows.length})`, h('span', { class: 'st-hint' }, `${round(reelLen(), 1)} s in all`)), h('div', { class: 'st-shots' }, rows),
            h('button', { class: 'st-btn st-btn--s', onclick: fitTen }, 'Fit the reel to 10 seconds')]
          : h('p', { class: 'st-hint st-hint--tip' }, 'Add at least one photo or clip to go on.'),
        panelPhotos(true),
      ];
    }
    if (id === 'joins') {
      if (d.clips.length < 2) return h('p', { class: 'st-hint' }, 'Add two or more shots to choose how one changes into the next.');
      return [
        h('p', { class: 'st-hint' }, 'Tap a change to see the choices moving.'),
        h('div', { class: 'st-joins' }, d.clips.map((c, i) => (i > 0 ? h('button', { class: 'st-join' + (S.pop === i ? ' is-on' : ''), 'data-i': i, onclick: (e) => { S.join = i; transPicker(i, e.currentTarget); } },
          h('span', {}, `${shotName(i - 1)} → ${shotName(i)}`), h('b', {}, transName(c.trans))) : null))),
      ];
    }
    if (id === 'words') return wordsStep();
    if (id === 'music') {
      const music = S.data.media.filter((m) => m.kind === 'audio');
      return [
        h('div', { class: 'st-tl-music st-tl-music--step' }, musicCtl()),
        musicWindow(),
        musicLibrary(),
        H2('Your music'),
        music.length ? h('div', { class: 'st-tiles' }, music.map((m) => mediaTile(m, true))) : h('p', { class: 'st-hint' }, 'No music kept yet.'),
        uploadBox('Upload music', 'audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/ogg,.mp3,.m4a', 'MP3 or M4A. Use music you have the right to use.'),
      ];
    }
    // check (reel): every shot as a small picture (tap one to see it), the whole reel with its own play bar above,
    // the music credit, anything worth a second look, then Make video.
    const cs = d.clips, plain = cs.filter((c) => !c.role);
    const texts = d.layers.filter((l) => l.type === 'text' && l.part !== 'frame').length;
    const row = (ok, text, step) => h('button', { class: 'st-checkrow' + (ok ? ' is-ok' : ''), onclick: () => goStep(step) }, h('b', {}, ok ? '✓' : '–'), h('span', {}, text));
    const tm = R.clipTimes(d), len = reelLen();
    const warn = [];
    if (!plain.length) warn.push('There are no photos or clips yet.');
    if (len > 60) warn.push(`The reel is ${round(len, 1)} seconds. Most reels work best under 30.`);
    if (d.audio && d.audio.src && d.audio.credit) warn.push('This music needs a credit: copy it into your post caption.');
    const late = d.layers.filter((l) => l.t1 != null && l.t1 > len + 0.05).length;
    if (late) warn.push(`${late} item${late === 1 ? '' : 's'} are set to show past the end of the reel.`);
    const strip = h('div', { class: 'st-checkstrip' }, cs.map((c, i) => {
      const src = c.type === 'image' && resolve(c.src) ? thumbFor(resolve(c.src)) : '';
      return h('button', { class: 'st-checkshot', style: src ? { backgroundImage: `url("${src}")` } : c.type === 'color' ? { background: R.color(c.fill || '@bg', d) } : {}, title: shotName(i), onclick: () => { stop(); seekTo(tm[i].s + Math.min(1, (tm[i].e - tm[i].s) / 2)); } },
        h('span', {}, shotName(i)), h('small', {}, `${round(c.dur, 1)} s`));
    }));
    return [
      h('p', { class: 'st-hint' }, 'Press Play whole reel above to watch everything together, or tap a shot to jump to it.'),
      cs.length ? strip : null,
      h('div', { class: 'st-checklist' },
        row(cs.some((c) => c.role === 'intro'), cs.some((c) => c.role === 'intro') ? 'Intro' : 'No intro', 0),
        row(plain.length > 0, `${plain.length} shot${plain.length === 1 ? '' : 's'}, ${round(len, 1)} seconds in all`, 2),
        row(texts > 0, texts ? `${texts} text${texts === 1 ? '' : 's'}` : 'No words', 4),
        row(Boolean(d.audio && d.audio.src), d.audio && d.audio.src ? `Music: ${d.audio.name || 'Music'}` : 'No music', 5),
        row(cs.some((c) => c.role === 'outro'), cs.some((c) => c.role === 'outro') ? 'Outro' : 'No outro', 6)),
      warn.length ? h('ul', { class: 'st-warns' }, warn.map((w) => h('li', {}, w))) : null,
      d.audio && d.audio.credit ? h('div', { class: 'st-credit' }, h('span', {}, d.audio.credit),
        h('button', { class: 'st-btn st-btn--s', onclick: () => { navigator.clipboard && navigator.clipboard.writeText(d.audio.credit).then(() => flash('Credit copied.'), () => flash('Could not copy. Select the words and copy them.', true)); } }, 'Copy credit')) : null,
      H2('Make video'),
      h('div', { class: 'st-row st-row--wrap' },
        h('button', { class: 'st-btn st-btn--main', onclick: () => exportReel(1920, false) }, 'MP4 video, 1080p'),
        h('button', { class: 'st-btn', onclick: () => exportReel(3840, false) }, 'MP4 video, 4K'),
        canShare('video/mp4') ? h('button', { class: 'st-btn', onclick: () => exportReel(1920, false, true) }, 'Share video') : null),
    ];
  }
  /* ---------- Round 2: the Words step ---------- */
  // One click only tries a text on the picture (several can be tried at once); "Add these" puts them on the reel in
  // one step. Tries are not saved and cannot be undone: they are a preview. Everything already on the reel is listed
  // with Change and Remove. Logo, QR codes and icons can be tried the same way.
  const tryKey = (k) => (S.tries || []).find((t) => t.tryKey === k);
  function tryPlace(l) {
    const n = (S.tries || []).length;
    const hh = l.type === 'text' ? R.layoutText(measureCtx, l, S.kit).height : (l.h || l.w);
    l.x = Math.round((S.doc.w - l.w) / 2);
    l.y = Math.round(Math.max(20, Math.min(S.doc.h - hh - 20, S.doc.h * 0.3 + n * (hh + 30))));
  }
  function tryItem(key, l0) {
    if (tryKey(key)) { S.tries = S.tries.filter((t) => t.tryKey !== key); draw(); stepsSoon(); return; }
    const l = Object.assign(clone(l0), { id: uid(), tryKey: key });
    if (S.addTo && S.addTo !== 'whole' && (S.doc.clips || []).some((c) => c.id === S.addTo)) l.clip = S.addTo;
    l.anim = l.anim || (S.doc.look && S.doc.look.anim) || 'fade';
    if (l.type === 'text' && S.doc.look) applyLook(l);
    tryPlace(l);
    S.tries = (S.tries || []).concat(l);
    // Show the moment the tries are on screen.
    const k = l.clip ? (S.doc.clips || []).findIndex((c) => c.id === l.clip) : -1;
    const tm = isReel() ? R.clipTimes(S.doc) : [];
    if (!S.playing) seekTo(k >= 0 && tm[k] ? tm[k].s + Math.min(1, (tm[k].e - tm[k].s) / 2) : Math.min(reelLen() - 0.1, Math.max(S.t, 1)));
    draw(); stepsSoon();
  }
  function clearTries() { if (!S.tries || !S.tries.length) return; S.tries = []; draw(); stepsSoon(); }
  function addTries() {
    const ts = S.tries || [];
    if (!ts.length) return;
    snap();
    const ids = [];
    for (const t of ts) { const l = clone(t); delete l.tryKey; l.id = uid(); S.doc.layers.push(l); ids.push(l.id); }
    S.tries = [];
    if (ids.length === 1) { S.sel = ids[0]; S.sels = []; } else { S.sel = null; S.sels = ids; }
    S.clip = -1;
    changed({ props: true, layers: true, timeline: true });
    flash(`Added ${ids.length} item${ids.length === 1 ? '' : 's'}. Drag on the picture to move${ids.length > 1 ? ' them' : ' it'}.`);
    stepsSoon();
  }
  function wordsStep() {
    const d = S.doc, clips = d.clips || [];
    const tm = isReel() ? R.clipTimes(d) : [];
    if (S.addTo !== 'whole' && !clips.some((c) => c.id === S.addTo)) { const p = clips.find((c) => !c.role) || clips[0]; S.addTo = p ? p.id : 'whole'; }
    const onto = (v, name, k) => h('button', { class: 'st-chip' + (S.addTo === v ? ' is-on' : ''), onclick: () => {
      S.addTo = v;
      for (const t of S.tries || []) { if (v === 'whole') delete t.clip; else t.clip = v; }
      if (k >= 0 && tm[k] && !S.playing) seekTo(tm[k].s + Math.min(0.8, (tm[k].e - tm[k].s) / 2));
      draw(); stepsSoon();
    } }, name);
    const ts = S.tries || [];
    const mini = (t) => {
      const l = Object.assign(clone(t.l), { x: 20, y: 20, w: 520 });
      l.size = Math.min(l.size, 90);
      fitSample(l);
      const hh = R.layoutText(measureCtx, l, S.kit).height;
      return preview({ w: 560, h: Math.max(80, hh + 40), theme: d.theme, bg: '@surface', layers: [Object.assign(l, { h: hh })] }, 200);
    };
    let own = '';
    const ownBox = h('input', { class: 'st-input', placeholder: 'Type your own words', 'aria-label': 'Type your own words', oninput: (e) => { own = e.target.value; },
      onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); tryOwn(); } } });
    const tryOwn = () => { const v = own.trim(); if (!v) return flash('Type some words first.', true); tryItem(`own:${Date.now()}`, Object.assign(clone(TP.TEXTS[0].l), { text: v })); };
    const W = d.w;
    const more = [
      ['logo-gold', 'Logo, gold', TP.Lg(0, 0, Math.round(W * 0.16), Math.round(W * 0.166), { color: '@gold' })],
      ['logo-white', 'Logo, white', TP.Lg(0, 0, Math.round(W * 0.16), Math.round(W * 0.166), { color: '#FFFFFF' })],
      ['logo-full', 'Full logo', TP.Lg(0, 0, Math.round(W * 0.5), Math.round(W * 0.3), { variant: 'full', color: '@gold' })],
      ['qr-web', 'QR: website', TP.Q(S.kit.links.website, 0, 0, Math.round(W * 0.24), { link: S.kit.links.website })],
      ['qr-ig', 'QR: Instagram', TP.Q(S.kit.links.instagram || S.kit.links.website, 0, 0, Math.round(W * 0.24), { link: S.kit.links.instagram || S.kit.links.website })],
      ['glass', 'Glass panel', TP.G(0, 0, Math.round(W * 0.72), Math.round(W * 0.23))],
      ['fade', 'Dark fade', TP.R(0, 0, W, Math.round(d.h * 0.35), { fill: 'rgba(36,18,15,0)', grad: { c2: 'rgba(36,18,15,0.8)', angle: 180 } })],
    ];
    const items = d.layers.filter((l) => l.part !== 'frame' && l.group !== 'header' && l.group !== 'footer');
    const label = (l) => (l.type === 'text' ? String(R.fillText ? R.fillText(l.text || '', S.kit) : l.text || '').replace(/\s+/g, ' ').slice(0, 30) || 'Text' : layerName(l));
    return [
      isReel() && clips.length ? h('div', { class: 'st-field' }, h('span', {}, 'Where do the words go?'), h('div', { class: 'st-chips' }, onto('whole', 'Whole reel', -1), clips.map((c, k) => onto(c.id, shotName(k), k)))) : null,
      S.addTo === 'whole' ? h('p', { class: 'st-hint' }, 'Whole reel words come in with their own animation and go before the outro starts.') : null,
      ts.length ? h('div', { class: 'st-trybar' },
        h('span', {}, `Trying ${ts.length}`),
        h('button', { class: 'st-btn st-btn--main st-btn--s', onclick: addTries }, `Add ${ts.length === 1 ? 'it' : `these (${ts.length})`}`),
        h('button', { class: 'st-btn st-btn--s', onclick: clearTries }, 'Clear')) : null,
      H2('Pick words to try', h('span', { class: 'st-hint' }, phone() ? 'Tap to try, tap again to drop' : 'Click to try, click again to drop')),
      h('div', { class: 'st-row st-row--own' }, ownBox, h('button', { class: 'st-btn st-btn--s', onclick: tryOwn }, 'Try it')),
      ts.filter((t) => String(t.tryKey).startsWith('own:')).map((t) => h('button', { class: 'st-chip is-on', onclick: () => tryItem(t.tryKey) }, `“${String(t.text).slice(0, 24)}” ×`)),
      h('div', { class: 'st-list st-list--try' }, TP.TEXTS.map((t, i) => h('button', { class: 'st-textcard' + (tryKey(`tpl:${i}`) ? ' is-on' : ''), 'aria-pressed': String(Boolean(tryKey(`tpl:${i}`))), onclick: () => tryItem(`tpl:${i}`, t.l) }, mini(t), h('span', {}, t.name)))),
      H2('More to try'),
      h('div', { class: 'st-chips' }, more.map(([k, n, l]) => h('button', { class: 'st-chip' + (tryKey(k) ? ' is-on' : ''), onclick: () => tryItem(k, l) }, n))),
      H2(`${isReel() ? 'On your reel' : 'On the picture'} (${items.length})`),
      items.length ? h('div', { class: 'st-addlist' }, items.map((l) => h('div', { class: 'st-additem' + (S.sel === l.id || S.sels.includes(l.id) ? ' is-on' : '') },
        h('span', {}, h('b', {}, label(l)), isReel() ? h('small', {}, ` · ${whereOf(l)}`) : null),
        h('button', { class: 'st-link', onclick: () => { select(l.id); stepsSoon(); } }, 'Change'),
        h('button', { class: 'st-link st-link--bad', onclick: () => removeLayer(l) }, 'Remove')))) : h('p', { class: 'st-hint' }, 'Nothing added yet.'),
      h('p', { class: 'st-hint' }, '{website}, {instagram}, {tiktok}, {phone}, {address} and {hours} fill in from your details. All tools has every shape and icon.'),
    ];
  }
  // One shot in the Photos step: its picture, how long it lasts, and buttons to move, swap or remove it.
  function clipRow(c, i) {
    const id = c.id || `clip${i}`;
    const cs = S.doc.clips;
    const med = c.type === 'video' ? S.data.media.find((m) => m.url === c.src) : null;
    const vlen = med && med.dur ? Number(med.dur) : 0;
    const name = shotName(i);
    const can = (dd) => { const j = i + dd; return j >= 0 && j < cs.length && !cs[j].role; };
    const pic = c.type === 'color' ? h('span', { class: 'st-shot-c', style: { background: R.color(c.fill || '@bg', S.doc) } })
      : c.type === 'video' ? h('span', { class: 'st-shot-c st-shot-v' }, '▶') : h('img', { class: 'st-shot-c', src: thumbFor(resolve(c.src)) || '', alt: '', decoding: 'async' });
    return h('div', { class: 'st-shot' + (S.swap === i ? ' is-swap' : '') + (S.clip === i ? ' is-open' : '') },
      pic,
      h('div', { class: 'st-shot-hd' }, h('strong', {}, name),
        h('span', { class: 'st-shot-btns' },
          h('button', { class: 'st-icon', title: 'Earlier', 'aria-label': `Move ${name} earlier`, disabled: can(-1) ? null : true, onclick: () => moveClip(i, -1) }, '↑'),
          h('button', { class: 'st-icon', title: 'Later', 'aria-label': `Move ${name} later`, disabled: can(1) ? null : true, onclick: () => moveClip(i, 1) }, '↓'),
          h('button', { class: 'st-icon', title: 'Swap the photo', 'aria-label': `Swap the photo in ${name}`, onclick: () => { S.swap = i; S.clip = i; renderSteps(); } }, '⇄'),
          h('button', { class: 'st-icon', title: 'Remove', 'aria-label': `Remove ${name}`, onclick: () => removeClip(i) }, '×'))),
      S.clip === i
        ? h('div', { class: 'st-shot-open' }, shotTools(c, i), h('div', { class: 'st-row st-row--wrap' },
          h('button', { class: 'st-btn st-btn--s', onclick: () => { S.more = !S.more; stepsSoon(); } }, S.more ? 'Fewer options' : 'More options'),
          h('button', { class: 'st-link', onclick: () => { S.clip = -1; S.more = false; renderTimeline(); stepsSoon(); } }, 'Done')),
          S.more ? h('div', { class: 'st-card-more' }, clipProps(c, i)) : null)
        : h('div', { class: 'st-shot-len' }, slider('Seconds', c.dur || 2, 0.5, vlen ? Math.max(0.5, round(vlen - (c.vstart || 0), 1)) : 10, 0.1, setter(c, 'dur', id, { timeline: true }), ' s'),
          c.type === 'video' && vlen && (Number(c.dur) || 2) < vlen - (c.vstart || 0) - 0.05
            ? h('button', { class: 'st-btn st-btn--s', onclick: () => { snap(); c.dur = round(Math.max(0.5, vlen - (c.vstart || 0)), 2); c.motion = 'none'; changed({ props: true, timeline: true }); stepsSoon(); } }, `Use the whole video (${round(vlen - (c.vstart || 0), 1)} s)`) : null,
          h('button', { class: 'st-btn st-btn--s st-shot-edit', onclick: () => { S.clip = i; S.sel = null; S.sels = []; S.more = false; const tm = R.clipTimes(S.doc); if (tm[i] && !S.playing) seekTo(tm[i].s + 0.05); renderTimeline(); stepsSoon(); } }, 'Change this shot')));
  }
  /* ---------- Round 2: one card for whatever is chosen, in every step ---------- */
  // A text, photo, logo or other item; several items at once; or a shot. Simple controls first (words, size, colour,
  // see-through, how it comes in, when it shows), and "More options" opens every setting the full view has.
  const whereOf = (l) => { const k = l.clip ? S.doc.clips.findIndex((c) => c.id === l.clip) : -1; return k >= 0 ? shotName(k) : 'Whole reel'; };
  // Puts each item on one shot (for the whole shot) or on the whole reel (the whole time, ending before an outro
  // that covers the screen).
  function placeOn(ls, clipId) {
    snap();
    for (const m of ls) { delete m.t0; delete m.t1; if (clipId) m.clip = clipId; else delete m.clip; }
    changed({ props: true, layers: true, timeline: true });
    const k = clipId ? S.doc.clips.findIndex((c) => c.id === clipId) : -1;
    const tm = R.clipTimes(S.doc);
    if (k >= 0 && tm[k] && !S.playing) seekTo(tm[k].s + Math.min(0.6, (tm[k].e - tm[k].s) / 2));
  }
  function onChips(ls) {
    if (!isReel() || !S.doc.clips.length) return null;
    const cur = ls.every((m) => (m.clip || '') === (ls[0].clip || '')) ? (ls[0].clip || '') : '?';
    return h('div', { class: 'st-field' }, h('span', {}, 'Shows on'), h('div', { class: 'st-chips' },
      h('button', { class: 'st-chip' + (cur === '' ? ' is-on' : ''), onclick: () => placeOn(ls, null) }, 'Whole reel'),
      S.doc.clips.map((c, k) => h('button', { class: 'st-chip' + (cur === c.id ? ' is-on' : ''), onclick: () => placeOn(ls, c.id) }, shotName(k)))));
  }
  // From and Until on the item's own clock: seconds into its shot, or into the reel.
  function timeSliders(l) {
    if (!isReel()) return null;
    const tm = R.clipTimes(S.doc);
    const ki = l.clip ? tm.findIndex((x) => x.c.id === l.clip) : -1;
    const len = round(ki >= 0 ? tm[ki].e - tm[ki].s : reelLen(), 2);
    const base = ki >= 0 ? tm[ki].s : 0;
    const peek = (v) => { if (!S.playing) seekTo(base + Math.min(len - 0.02, v + 0.05)); };
    const setT = (k) => (v) => {
      snap(`p:${l.id}:${k}`);
      if (k === 't0') { v = Math.max(0, Math.min(len - 0.2, v)); if (v <= 0.001) delete l.t0; else l.t0 = round(v, 2); if (l.t1 != null && l.t1 < (l.t0 || 0) + 0.2) delete l.t1; peek(l.t0 || 0); }
      else { v = Math.max((l.t0 || 0) + 0.2, Math.min(len, v)); if (v >= len - 0.05) delete l.t1; else l.t1 = round(v, 2); peek(Math.max(l.t0 || 0, (l.t1 == null ? len : l.t1) - 0.3)); }
      changed({ layers: true, timeline: true });
    };
    return h('div', { class: 'st-card-times' },
      slider(ki >= 0 ? 'Comes in (s into the shot)' : 'Comes in (s)', l.t0 || 0, 0, len, 0.1, setT('t0'), ' s'),
      slider(ki >= 0 ? 'Goes at (s into the shot)' : 'Goes at (s)', l.t1 == null ? len : l.t1, 0, len, 0.1, setT('t1'), ' s'));
  }
  function animChips(ls) {
    if (!isReel()) return null;
    const cur = ls[0].anim || 'fade';
    return h('div', { class: 'st-field' }, h('span', {}, 'How it comes in'), h('div', { class: 'st-chips' }, TEXT_ANIMS.map(([v, n]) => h('button', { class: 'st-chip' + (cur === v ? ' is-on' : ''),
      onclick: () => { snap(); for (const m of ls) { m.anim = v; if (m.type === 'text') m.own = true; } changed({ props: true }); const w = absWin(ls[0]); if (w && !S.playing) seekTo(w.a); } }, n))));
  }
  function seeThrough(ls) {
    const o = ls[0].opacity == null ? 1 : ls[0].opacity;
    return slider('See-through', 100 - Math.round(o * 100), 0, 95, 1, (v) => { snap(`p:${ls.map((m) => m.id).join(',')}:op`); for (const m of ls) { const a = round(1 - v / 100, 2); if (a >= 1) delete m.opacity; else m.opacity = a; } changed(); }, '%');
  }
  // Size: text by its letter size, anything else by its width (keeping its shape), around its middle.
  function sizeSlider(l) {
    if (l.type === 'text') return slider('Size', l.size || 48, 8, 400, 1, (v) => { snap(`p:${l.id}:size`); l.size = v; l.own = true; changed(); });
    const r = l.w ? (l.h || l.w) / l.w : 1;
    return slider('Size', l.w, 20, Math.round(S.doc.w * 1.6), 1, (v) => {
      snap(`p:${l.id}:wsize`);
      const cx = l.x + l.w / 2, cy = l.y + (l.h || 0) / 2;
      l.w = Math.round(v); if (l.type !== 'line') l.h = Math.max(4, Math.round(v * r));
      l.x = Math.round(cx - l.w / 2); l.y = Math.round(cy - (l.h || 0) / 2);
      changed();
    });
  }
  function itemCard(where) {
    const set = selSet(), l = set.length ? null : selLayer();
    const c = !l && !set.length && isReel() && S.clip >= 0 ? S.doc.clips[S.clip] : null;
    if (!set.length && !l && !c) return null;
    if (c && where === 'photos') return null; // the shot's own row opens instead
    const done = () => { S.more = false; S.multi = false; S.sels = []; S.sel = null; S.clip = -1; renderProps(); renderTimeline(); draw(); stepsSoon(); };
    const moreBtn = (open) => h('button', { class: 'st-btn st-btn--s', onclick: () => { S.more = !S.more; stepsSoon(); } }, open ? 'Fewer options' : 'More options');
    const chooseMore = h('button', { class: 'st-btn st-btn--s' + (S.multi ? ' is-on' : ''), onclick: () => { S.multi = !S.multi; stepsSoon(); flash(S.multi ? `${phone() ? 'Tap' : 'Click'} more items on the picture to add them.` : 'Choosing more is off.'); } }, S.multi ? 'Done choosing' : 'Choose more items');
    let title, kids;
    if (c) {
      const i = S.clip;
      title = `${shotName(i)}`;
      kids = [shotTools(c, i), S.more ? h('div', { class: 'st-card-more' }, clipProps(c, i)) : null, h('div', { class: 'st-row st-row--wrap' }, moreBtn(S.more))];
    } else if (set.length) {
      title = `${set.length} items chosen`;
      let base = null, b0 = null;
      const outv = h('output', {}, '100%');
      const sz = h('input', { type: 'range', min: 20, max: 300, step: 1, value: 100, oninput: (e) => {
        const f = Number(e.target.value) / 100;
        if (!base) { snap('size:set'); base = {}; for (const m of set) base[m.id] = clone(m); b0 = setBox(set); }
        outv.textContent = `${Math.round(f * 100)}%`;
        for (const m of set) scaleFrom(m, base[m.id], f, b0.x + b0.w / 2, b0.y + b0.h / 2);
        S.dirty = true; draw();
      }, onchange: () => { base = null; changed({ props: true }); } });
      kids = [
        h('p', { class: 'st-hint' }, set.map(layerName).join(', ')),
        h('label', { class: 'st-slider' }, h('span', {}, 'Size of all'), outv, sz),
        seeThrough(set), animChips(set), onChips(set),
        h('p', { class: 'st-hint' }, 'Drag them on the picture to move them together, or pull a corner to change their size.'),
        S.more ? h('div', { class: 'st-card-more' }, setProps(set)) : null,
        h('div', { class: 'st-row st-row--wrap' }, chooseMore, moreBtn(S.more), h('button', { class: 'st-btn st-btn--s st-btn--bad', onclick: () => removeSet(set) }, 'Remove all')),
      ];
    } else {
      title = `${layerName(l)}${isReel() ? ` · ${whereOf(l)}` : ''}`;
      kids = [
        l.type === 'text' ? h('textarea', { class: 'st-input st-area', rows: 2, value: l.text || '', 'aria-label': 'The words', oninput: (e) => { snap(`p:${l.id}:text`); l.text = e.target.value; changed(); } }) : null,
        l.type === 'image' ? h('div', { class: 'st-row st-row--wrap' },
          h('button', { class: 'st-btn st-btn--s', onclick: () => { S.swapLayer = l.id; if (stepId() !== 'photos') goStep(steps().findIndex((x) => x[0] === 'photos')); else stepsSoon(); flash(`${phone() ? 'Tap' : 'Click'} a photo below to put it in this frame.`); } }, 'Change the photo')) : null,
        l.locked ? h('p', { class: 'st-hint' }, 'This item is locked. Unlock it in More options to move it.') : null,
        sizeSlider(l),
        l.type === 'text' ? colorCtl('Colour', l.color || '@ink', (v) => { snap(`p:${l.id}:color`); l.color = v; l.own = true; changed(); }) : null,
        l.type === 'image' ? slider('Zoom inside the frame', (l.crop && l.crop.zoom) || 1, 1, 4, 0.01, (v) => { snap(`p:${l.id}:czoom`); l.crop = Object.assign({ zoom: 1, x: 0.5, y: 0.5 }, l.crop, { zoom: v }); changed(); }) : null,
        seeThrough([l]), animChips([l]), onChips([l]), timeSliders(l),
        h('p', { class: 'st-hint' }, phone() ? 'Drag it on the picture to move it; pull a corner to change its size.' : 'Drag it on the picture to move it; pull a corner or side to change its size.'),
        S.more ? h('div', { class: 'st-card-more' }, layerProps(l)) : null,
        h('div', { class: 'st-row st-row--wrap' }, chooseMore, moreBtn(S.more),
          h('button', { class: 'st-btn st-btn--s', onclick: () => duplicate(l) }, 'Copy'),
          h('button', { class: 'st-btn st-btn--s st-btn--bad', onclick: () => removeLayer(l) }, 'Remove')),
      ];
    }
    return h('div', { class: 'st-icard st-steps-sub' },
      h('div', { class: 'st-row st-card-hd' }, h('strong', {}, title), h('button', { class: 'st-link', onclick: done }, 'Done')),
      kids);
  }
  // A new text on one shot (or the whole reel), chosen at once so its words can be typed.
  // Round 2: the background behind everything: a colour, or a photo with its zoom, place and see-through.
  function bgBlock() {
    const d = S.doc;
    const bc = Object.assign({ zoom: 1, x: 0.5, y: 0.5 }, d.bgCrop);
    const setBg = (k, key) => (v) => { snap(`bg:${key}`); d.bgCrop = Object.assign({}, bc, d.bgCrop, { [k]: v }); changed(); };
    return h('div', { class: 'st-bgblock' },
      H2('Background'),
      colorCtl('Colour', d.bg || '@bg', (v) => { snap('bg:color'); d.bg = v; changed(); }),
      d.bgImage
        ? [h('div', { class: 'st-row st-row--wrap' },
            h('img', { class: 'st-bg-thumb', src: thumbFor(resolve(d.bgImage)), alt: 'Background photo', decoding: 'async' }),
            h('button', { class: 'st-btn st-btn--s', onclick: pickBgPhoto }, 'Change the photo'),
            h('button', { class: 'st-btn st-btn--s st-btn--bad', onclick: () => { snap(); delete d.bgImage; delete d.bgCrop; delete d.bgAdj; delete d.bgOpacity; changed({ props: true }); stepsSoon(); } }, 'Remove the photo')),
          slider('See-through', 100 - Math.round((d.bgOpacity == null ? 1 : d.bgOpacity) * 100), 0, 95, 1, (v) => { snap('bg:op'); const a = round(1 - v / 100, 2); if (a >= 1) delete d.bgOpacity; else d.bgOpacity = a; changed(); }, '%'),
          slider('Zoom', bc.zoom, 1, 4, 0.01, setBg('zoom', 'z')),
          slider('Left and right', Math.round(bc.x * 100), 0, 100, 1, (v) => setBg('x', 'x')(v / 100), '%'),
          slider('Up and down', Math.round(bc.y * 100), 0, 100, 1, (v) => setBg('y', 'y')(v / 100), '%'),
          h('p', { class: 'st-hint' }, isReel() ? 'The background shows round the frame and behind words. Shots cover it unless a frame leaves room.' : 'The background sits behind everything else.')]
        : h('button', { class: 'st-btn st-btn--s', onclick: pickBgPhoto }, 'Use a photo'),
      isReel() ? h('p', { class: 'st-hint' }, `The whole reel is ${round(reelLen(), 1)} seconds.`, ' ', h('button', { class: 'st-link', onclick: fitTen }, 'Fit it to 10 seconds')) : null);
  }
  function pickBgPhoto() {
    S.pickBg = true; S.addOver = null; S.swap = -1;
    if (viewSteps()) { if (stepId() !== 'photos') goStep(steps().findIndex((x) => x[0] === 'photos')); else stepsSoon(); }
    else setTab('photos');
    flash(`${phone() ? 'Tap' : 'Click'} a photo in your library to use it as the background.`);
  }
  function addTextOn(clipId, tpl) {
    snap();
    const l = Object.assign(clone((tpl || TP.TEXTS[0]).l), { id: uid() });
    l.x = Math.round((S.doc.w - l.w) / 2); l.y = Math.round((S.doc.h - (l.h || 0)) / 2);
    if (clipId) l.clip = clipId;
    l.anim = l.anim || 'fade';
    if (S.doc.look) applyLook(l);
    lower(l);
    S.doc.layers.push(l);
    S.sel = l.id; S.sels = []; S.clip = -1;
    changed({ props: true, layers: true, timeline: true });
    const k = clipId ? S.doc.clips.findIndex((c) => c.id === clipId) : -1;
    const tm = R.clipTimes(S.doc);
    if (k >= 0 && tm[k] && !S.playing) seekTo(tm[k].s + Math.min(0.8, (tm[k].e - tm[k].s) / 2));
    draw();
    return l;
  }
  // A shot's own tools: still or moving (and which move), the change into it, crop, words and photos on top of it,
  // and the items it already has.
  const MOVES = [['none', 'Still'], ['in', 'Zoom in'], ['out', 'Zoom out'], ['left', 'Pan left'], ['right', 'Pan right'], ['up', 'Pan up'], ['down', 'Pan down']];
  function shotTools(c, i) {
    const id = c.id || `clip${i}`;
    const med = c.type === 'video' ? S.data.media.find((m) => m.url === c.src) : null;
    const vlen = med && med.dur ? Number(med.dur) : 0;
    const items = S.doc.layers.filter((l) => l.clip === c.id && l.part !== 'frame');
    const tm = R.clipTimes(S.doc);
    const seeShot = () => { if (!S.playing && tm[i]) seekTo(tm[i].s + Math.min(0.6, (tm[i].e - tm[i].s) / 2)); };
    return h('div', { class: 'st-shot-tools' },
      slider('Seconds', c.dur || 2, 0.5, vlen ? Math.max(0.5, round(vlen - (c.vstart || 0), 1)) : 10, 0.1, setter(c, 'dur', id, { timeline: true }), ' s'),
      c.type === 'color' ? null : h('div', { class: 'st-field' }, h('span', {}, 'Still or moving'), h('div', { class: 'st-chips' },
        MOVES.map(([v, n]) => h('button', { class: 'st-chip' + ((c.motion || 'in') === v ? ' is-on' : ''), onclick: () => { snap(); c.motion = v; changed(); stepsSoon(); if (!S.playing) { S.loopOf = null; seekTo(tm[i].s); playStepPart(i); } } }, n)))),
      i > 0 ? h('div', { class: 'st-field' }, h('span', {}, 'Change into it'), h('div', { class: 'st-chips' },
        TRANS_LIST.map(([v, n]) => h('button', { class: 'st-chip' + ((c.trans || 'fade') === v ? ' is-on' : ''), onclick: () => { snap(); c.trans = v; changed({ timeline: true }); stepsSoon(); if (!S.playing) { seekTo(Math.max(0, tm[i].s - 1)); playStepPart(i, true); } } }, n)),
        h('button', { class: 'st-chip st-chip--soft', onclick: (e) => { S.join = i; transPicker(i, e.currentTarget); } }, 'See them move'))) : null,
      c.type === 'color' ? null : [
        slider('Zoom', (c.crop && c.crop.zoom) || 1, 1, 4, 0.01, (v) => { snap(`p:${id}:czoom`); c.crop = Object.assign({ zoom: 1, x: 0.5, y: 0.5 }, c.crop, { zoom: v }); changed(); seeShot(); }),
        h('p', { class: 'st-hint' }, 'Zoom in, then drag the picture on the preview to choose the part that shows.'),
        S.more ? null : cropBlock(c, id)],
      h('div', { class: 'st-row st-row--wrap' },
        h('button', { class: 'st-btn st-btn--s', onclick: () => addTextOn(c.id) }, '+ Add words here'),
        h('button', { class: 'st-btn st-btn--s', onclick: () => { S.addOver = c.id; S.swap = -1; if (stepId() !== 'photos') goStep(steps().findIndex((x) => x[0] === 'photos')); else stepsSoon(); flash(`${phone() ? 'Tap' : 'Click'} a photo below to put it on top of ${shotName(i)}.`); } }, '+ Add a photo on top')),
      items.length ? h('div', { class: 'st-shot-items' }, h('span', { class: 'st-label' }, `On this shot (${items.length})`),
        items.map((l) => h('div', { class: 'st-additem' }, h('span', {}, layerName(l)),
          h('button', { class: 'st-link', onclick: () => { select(l.id); stepsSoon(); } }, 'Change'),
          h('button', { class: 'st-link st-link--bad', onclick: () => removeLayer(l) }, 'Remove')))) : null);
  }
  // Plays just one shot (or the change into it) once, so a new move or change can be seen at once.
  function playStepPart(i, join) {
    const tm = R.clipTimes(S.doc);
    if (!tm[i]) return;
    S.loop = join ? { a: Math.max(0, tm[i].s - 1.2), b: Math.min(reelLen(), tm[i].s + 1.2) } : { a: tm[i].s, b: tm[i].e };
    S.t = S.loop.a;
    play();
  }
  function lookFont(l, preset) {
    const base = l.lookBase || l.font;
    const map = (TEXT_LOOKS.find((x) => x[0] === preset) || [])[2] || {};
    if (!map[base]) { l.font = base; delete l.lookBase; } else { l.lookBase = base; l.font = map[base]; }
  }
  function applyLook(l, look) {
    look = look || S.doc.look;
    if (!look || l.type !== 'text' || l.own || l.part === 'frame') return;
    if (look.preset) lookFont(l, look.preset);
    if (look.anim && isReel()) l.anim = look.anim;
  }
  function setLook(part) {
    snap();
    S.doc.look = Object.assign({}, S.doc.look, part);
    for (const l of S.doc.layers) applyLook(l, part);
    changed({ props: true, layers: true });
  }
  function renderPanel() {
    const p = $('#st-panel');
    if (!p || !S.data) return;
    const fn = { templates: panelTemplates, photos: panelPhotos, text: panelText, elements: panelElements, brand: panelBrand, mine: panelMine, claude: panelAssistant }[S.tab];
    const name = (TABS.find((t) => t[0] === S.tab) || [])[1] || '';
    const top = p.scrollTop;
    p.replaceChildren(); // first, so photo tiles can be reused
    p.replaceChildren(sheetHead(name, 'panel'), ...[].concat(fn()).flat(Infinity).filter((k) => k != null && k !== false));
    p.scrollTop = top;
    stepsSoon();
  }
  const H2 = (t, extra) => h('div', { class: 'st-h2' }, h('h2', {}, t), extra || null);
  // A small rendered preview of a design (templates, headers, footers).
  function preview(doc, width, t) {
    const c = h('canvas', { class: 'st-thumb-c' });
    const k = width / doc.w;
    c.width = Math.round(doc.w * k * 2); c.height = Math.round(doc.h * k * 2);
    c.style.aspectRatio = `${doc.w} / ${doc.h}`;
    const paint = () => R.renderDoc(c.getContext('2d'), doc, { scale: k * 2, preview: false, resolve, kit: S.kit, t, still: true });
    paint();
    R.preload(doc, { resolve, kit: S.kit }).then(paint);
    return c;
  }
  /* ---------- Phase 8: Ask Claude (shown only when the owner has switched it on with a key on the server) ---------- */
  const askS = { text: '', see: false, busy: false, last: null, used: null };
  async function frameJpeg() {
    const d = S.doc, k = Math.min(1, 768 / Math.max(d.w, d.h));
    const c = document.createElement('canvas'); c.width = Math.round(d.w * k); c.height = Math.round(d.h * k);
    await R.preload(d, { resolve, kit: S.kit });
    R.renderDoc(c.getContext('2d'), d, { scale: k, preview: false, resolve, kit: S.kit, t: isReel() ? S.t : undefined, still: true });
    return c.toDataURL('image/jpeg', 0.8);
  }
  async function askClaude() {
    const ask = askS.text.trim();
    if (!ask || askS.busy) return;
    askS.busy = true; askS.last = null; renderPanel();
    const before = JSON.stringify(S.doc);
    try {
      const image = askS.see ? await frameJpeg() : undefined;
      const r = await api('POST', '/api/admin/studio/assistant', { ask, doc: JSON.parse(before), image, ctx: askCtx() });
      askS.used = r.used || askS.used;
      if (JSON.stringify(S.doc) !== before) { askS.last = { bad: 'The design changed while Claude was working, so nothing was applied. Please ask again.' }; return; }
      if (!r.changes.length) { askS.last = { summary: r.summary, changes: [], skipped: r.skipped }; return; }
      snap();
      const doc = r.doc;
      R.normalizeDoc(doc, uid, {});
      const lookWas = JSON.stringify(S.doc.look || {});
      S.doc = doc;
      // A new look from Claude restyles every text not styled by hand, as the Look step does.
      if (JSON.stringify(doc.look || {}) !== lookWas) for (const l of doc.layers) applyLook(l, doc.look);
      if (S.sel && !layer(S.sel)) S.sel = null;
      S.sels = (S.sels || []).filter((id) => layer(id)); if (S.sels.length < 2) S.sels = [];
      if (S.clip >= (S.doc.clips || []).length) S.clip = -1;
      R.clearCache();
      changed({ props: true, timeline: true, layers: true });
      askS.last = { summary: r.summary, changes: r.changes, skipped: r.skipped, undo: S.undo.length };
      askS.text = '';
    } catch (x) {
      if (x.data && x.data.used) askS.used = x.data.used;
      askS.last = { bad: x.message };
    } finally { askS.busy = false; renderPanel(); }
  }
  // Round 2: what the owner is looking at, so "this", "here" and "it" mean the right thing to Claude.
  function askCtx() {
    const l = selLayer();
    let shot = S.clip >= 0 ? S.clip + 1 : 0;
    if (!shot && l && l.clip) shot = S.doc.clips.findIndex((c) => c.id === l.clip) + 1;
    if (!shot && isReel() && viewSteps() && S.doc.clips.length) shot = R.shotAt(S.doc, S.t, R.clipTimes(S.doc)) + 1;
    return { view: viewSteps() ? 'steps' : 'all', step: viewSteps() ? stepId() : '', shot: shot || 0, t: isReel() ? round(S.t, 1) : 0,
      sel: S.sels.length ? S.sels.slice(0, 50) : S.sel ? [S.sel] : [] };
  }
  const askOn = () => Boolean(S.data && S.data.claude && S.data.claude.on);
  function panelAssistant() {
    const used = askS.used || S.data.claude || {};
    const box = h('textarea', { class: 'st-input st-area', rows: '4', maxlength: '1500', placeholder: 'For example: make the title bigger and gold, move the address under the logo, show the offer from second 3' });
    box.value = askS.text;
    const send = h('button', { class: 'st-btn st-btn--main st-wide', disabled: askS.busy || !askS.text.trim() ? true : null, onclick: askClaude }, askS.busy ? 'Claude is working…' : 'Send to Claude');
    box.addEventListener('input', () => { askS.text = box.value; send.disabled = askS.busy || !box.value.trim(); });
    const L = askS.last;
    const canUndo = L && L.undo && L.undo === S.undo.length;
    const money = (v) => '$' + Number(v || 0).toFixed(2);
    return [
      H2('Ask Claude'),
      h('p', { class: 'st-note' }, "Say what to change in the open design. Claude changes this design only, and one Undo takes it all back. Each request costs a little from the cafe's Claude credit. The design's words and layout are sent to Claude (designs hold no customer details)."),
      box,
      h('label', { class: 'st-check' }, h('input', { type: 'checkbox', checked: askS.see ? true : null, onchange: (e) => { askS.see = e.target.checked; } }), h('span', {}, 'Let Claude see the picture')),
      send,
      L && L.bad ? h('p', { class: 'st-note st-bad', role: 'alert' }, L.bad) : null,
      L && !L.bad ? h('div', { class: 'st-ask-out', role: 'status' },
        L.summary ? h('p', {}, L.summary) : null,
        L.changes.length ? h('ul', { class: 'st-ask-list' }, L.changes.map((c) => h('li', {}, c))) : h('p', { class: 'st-note' }, 'Nothing was changed.'),
        L.skipped && L.skipped.length ? [h('p', { class: 'st-note' }, 'Skipped:'), h('ul', { class: 'st-ask-list st-ask-skip' }, L.skipped.map((c) => h('li', {}, c)))] : null,
        canUndo ? h('button', { class: 'st-btn', onclick: () => { undoRedo(true); askS.last = null; renderPanel(); } }, 'Undo these changes') : null) : null,
      h('p', { class: 'st-note st-ask-used' }, `Used this month: ${money(used.usd)} of ${money(used.limit)}`),
    ];
  }
  function panelTemplates() {
    const photos = pool();
    const cats = ['All'].concat([...new Set(TP.PHOTO.map((t) => t.cat))]);
    const card = (tpl, kind) => {
      const doc = fillSlots(docFrom(tpl, kind), photos);
      return h('button', { class: 'st-card', title: tpl.name, onclick: () => newFromTemplate(tpl, kind) }, preview(doc, 150, kind === 'reel' ? 1.6 : undefined), h('span', {}, tpl.name), kind === 'reel' ? h('b', { class: 'st-badge' }, '10 s') : null);
    };
    const mine = S.data.templates;
    return [
      isReel() ? partShelves() : null,
      H2('Start blank'),
      h('div', { class: 'st-chips' },
        TP.SIZES.map((s) => h('button', { class: 'st-chip', title: `${s.w} × ${s.h}`, onclick: () => newBlank(s) }, s.name)),
        h('button', { class: 'st-chip is-accent', onclick: () => newBlank(null, true) }, 'Blank 10-second reel')),
      mine.length ? [H2('My templates'), h('div', { class: 'st-grid' }, mine.map((t) => h('div', { class: 'st-card st-card--mine' },
        h('button', { class: 'st-card-open', onclick: () => openSaved('templates', t.id) }, t.thumb ? h('img', { src: t.thumb, alt: '', loading: 'lazy' }) : h('div', { class: 'st-noimg' }, t.kind === 'reel' ? 'Reel' : 'Design'), h('span', {}, t.name)),
        h('button', { class: 'st-x', title: 'Delete this template', 'aria-label': `Delete ${t.name}`, onclick: () => delSaved('templates', t) }, '×'))))] : null,
      fromPictureBlock(),
      h('div', { class: 'st-field' }, h('span', {}, 'Reels, posts and posters'), viewChoice(S.view === 'steps', true)),
      h('p', { class: 'st-hint' }, 'Step by step works for photo posts, stories and posters too: Size, Photos, Words, Header and footer, then Check and download.'),
      H2('Reels (10 seconds)'),
      h('div', { class: 'st-grid st-grid--tall' }, TP.REELS.map((t) => card(t, 'reel'))),
      H2('Posts, stories and print'),
      h('div', { class: 'st-chips' }, cats.map((c) => h('button', { class: 'st-chip' + (S.cat === c ? ' is-on' : ''), onclick: () => { S.cat = c; renderPanel(); } }, c))),
      h('div', { class: 'st-grid' }, TP.PHOTO.filter((t) => S.cat === 'All' || t.cat === S.cat).map((t) => card(t, 'photo'))),
      !photos.length ? h('p', { class: 'st-hint' }, 'Upload photos in Photos and the templates fill with them.') : null,
    ];
  }

  /* ---------- Phase 5: intros, outros and frames ---------- */
  // Where a new clip goes: at the end, or just before the outro so the outro stays last.
  function endAt() { const cs = S.doc.clips; return cs.length && cs[cs.length - 1].role === 'outro' ? cs.length - 1 : cs.length; }
  // A one-shot reel of a part, for its preview and its picture on the shelf.
  function partDoc(p) {
    const c = Object.assign(clone(p.clip), { id: 'pv' });
    return { v: 1, kind: 'reel', w: 1080, h: 1920, theme: S.doc.theme, bg: '@dark', fx: 'none', clips: [c], layers: clone(p.layers || []).map((l) => Object.assign(l, { clip: 'pv' })) };
  }
  // A small phone-shaped card that plays on hover (computer) or on the first tap (phone; the second tap uses it).
  function partCard(name, doc, use, extra, thumb) {
    if (!doc) {
      const btn = h('button', { class: 'st-part', title: name, onclick: use }, thumb ? h('img', { src: thumb, alt: '', loading: 'lazy' }) : h('div', { class: 'st-noimg' }, 'Mine'), h('span', {}, name), h('b', { class: 'st-part-mine' }, 'Mine'));
      return extra ? h('div', { class: 'st-part-wrap' }, btn, extra) : btn;
    }
    const c = preview(doc, 84, Math.min(1.4, R.reelLength(doc) * 0.6));
    const k = 84 * 2 / doc.w;
    let raf = 0, t0 = 0;
    const loop = (now) => {
      if (!c.isConnected) { raf = 0; return; } // the shelf was drawn again: stop this card's loop
      if (!t0) t0 = now;
      const t = ((now - t0) / 1000) % Math.max(0.5, R.reelLength(doc));
      R.renderDoc(c.getContext('2d'), doc, { scale: k, resolve, kit: S.kit, t });
      raf = requestAnimationFrame(loop);
    };
    const playOn = () => { if (!raf) { t0 = 0; raf = requestAnimationFrame(loop); } };
    const playOff = () => { cancelAnimationFrame(raf); raf = 0; R.renderDoc(c.getContext('2d'), doc, { scale: k, resolve, kit: S.kit, t: Math.min(1.4, R.reelLength(doc) * 0.6), still: true }); };
    const btn = h('button', { class: 'st-part', title: name, onpointerenter: () => { if (!phone()) playOn(); }, onpointerleave: () => { if (!phone()) playOff(); },
      onclick: () => {
        if (phone() && !btn.classList.contains('is-armed')) {
          document.querySelectorAll('.st-part.is-armed').forEach((b) => b.classList.remove('is-armed'));
          btn.classList.add('is-armed'); playOn();
          return;
        }
        playOff(); use();
      } }, c, h('span', {}, name), h('b', { class: 'st-part-use' }, 'Use this'));
    return extra ? h('div', { class: 'st-part-wrap' }, btn, extra) : btn;
  }
  function partShelves(only) {
    const d = S.doc;
    const has = (role) => d.clips.find((c) => c.role === role);
    const mine = (role) => (S.data.parts || []).filter((p) => p.cat === role);
    const shelf = (role, list) => h('div', { class: 'st-shelf' },
      list.map((p) => partCard(p.name, partDoc(p.make(S.kit)), () => insertPart(role, p.make(S.kit), p.name))),
      mine(role).map((p) => partCard(p.name, null, () => insertMine(role, p),
        h('button', { class: 'st-x', title: `Delete ${p.name}`, 'aria-label': `Delete ${p.name}`, onclick: () => delSaved('parts', p) }, '×'), p.thumb)));
    const frame = d.layers.some((l) => l.part === 'frame') || R.winOf(d);
    const want = (k) => !only || only === k;
    return [
      want('intro') ? [H2('Intros', has('intro') ? h('button', { class: 'st-link', onclick: () => removeRole('intro') }, 'Remove intro') : null),
      has('intro') || !only ? h('p', { class: 'st-hint' }, has('intro') ? 'Choose another to swap it. Change its words and colours on the page.' : 'Choose one to put it at the start of the reel. Words come from the Brand tab.') : null,
      shelf('intro', TP.INTROS)] : null,
      want('outro') ? [H2('Outros', has('outro') ? h('button', { class: 'st-link', onclick: () => removeRole('outro') }, 'Remove outro') : null),
      has('outro') ? (() => { const oc = d.clips.find((c) => c.role === 'outro'); return [
        check('Cover the whole screen', Boolean(oc.cover), (v) => { snap(); if (v) oc.cover = true; else delete oc.cover; changed({ timeline: true }); if (!S.playing) seekTo(R.clipTimes(d).slice(-1)[0].s + 0.3); }),
        h('p', { class: 'st-hint' }, oc.cover ? 'The outro fills the screen: the frame, header and footer go when it starts.' : 'Words for the whole reel always go before the outro starts. Tick this to hide the frame, header and footer too.')]; })() : null,
      shelf('outro', TP.OUTROS)] : null,
      want('frame') ? [H2('Frames', frame ? h('button', { class: 'st-link', onclick: removeFrame }, 'Remove frame') : null),
      h('p', { class: 'st-hint' }, 'A frame goes round every shot: the shots play inside its window. It fits between the header and footer, and you can drag it or pull a corner to change it.'),
      frame && d.frameId && !d.frameAuto ? h('button', { class: 'st-btn st-btn--s', onclick: () => { snap(); refitFrame(true); changed({ props: true, layers: true }); flash('The frame fits round the header and footer again.'); } }, 'Fit round header and footer again') : null,
      h('div', { class: 'st-shelf' }, TP.FRAMES.map((f) => {
        const fr = f.make(S.kit, 1080, 1920);
        const doc = { v: 1, kind: 'reel', w: 1080, h: 1920, theme: d.theme, bg: fr.bg, bgGrad: fr.bgGrad, win: fr.win, fx: 'none', clips: d.clips.length ? [clone(d.clips[0])] : [], layers: fr.layers };
        return partCard(f.name, doc, () => insertFrame(f));
      }))] : null,
    ];
  }
  // Puts an intro or outro in the reel (or swaps the one that is there): one shot with role, and its items tied to it.
  function insertPart(role, p, name) {
    closePop(); S.swap = -1; snap();
    const d = S.doc;
    const c = Object.assign(clone(p.clip), { id: uid('c'), role });
    if (!c.adj) c.adj = {};
    if (!c.crop) c.crop = { zoom: 1, x: 0.5, y: 0.5 };
    if (c.type === 'image' && /^@\d+$/.test(c.src || '')) c.src = pool()[0] || '';
    const old = d.clips.findIndex((x) => x.role === role);
    let at;
    if (old >= 0) {
      const oc = d.clips[old];
      d.layers = d.layers.filter((l) => l.clip !== oc.id);
      d.clips.splice(old, 1);
      at = old;
    } else at = role === 'intro' ? 0 : d.clips.length;
    d.clips.splice(at, 0, c);
    const gid = uid('g');
    const items = clone(p.layers || []).map((l) => {
      R.normalizeLayer(l, uid);
      return Object.assign(l, { id: uid(), clip: c.id, gid: (p.layers || []).length > 1 ? gid : undefined });
    });
    for (const l of items) if (!l.gid) delete l.gid;
    d.layers.push(...items);
    S.clip = at; S.sel = null; S.sels = [];
    const len = R.reelLength(d), ts = R.clipTimes(d);
    S.t = Math.min(len, ts[at].s + 0.05);
    changed({ props: true, timeline: true, layers: true });
    if (S.tab === 'templates') renderPanel();
    flash(`${old >= 0 ? 'Swapped the' : 'Added the'} ${role}${name ? ` “${name}”` : ''}. Click its words on the page to change them.`);
  }
  async function insertMine(role, p) {
    try {
      const v = await api('GET', `/api/admin/studio/parts/${p.id}`);
      const doc = v.doc || {};
      const c = (doc.clips || [])[0];
      if (!c) throw new Error('That saved part is empty.');
      insertPart(role, { clip: c, layers: (doc.layers || []).filter((l) => l.clip === c.id) }, p.name);
    } catch (x) { flash(x.message, true); }
  }
  function removeRole(role) {
    const i = S.doc.clips.findIndex((c) => c.role === role);
    if (i >= 0) removeClip(i);
    renderPanel();
  }
  // Saves a shot and its items as one of the owner's own intros or outros (Templates, Mine on the shelf).
  async function savePart(role, i) {
    const c = S.doc.clips[i];
    if (!c) return;
    const n = window.prompt(`Name for this ${role} (it shows on the ${role === 'intro' ? 'Intros' : 'Outros'} shelf in Templates):`, `My ${role}`);
    if (n === null) return;
    const doc = { v: 1, kind: 'reel', w: S.doc.w, h: S.doc.h, theme: S.doc.theme, bg: S.doc.bg, clips: [Object.assign(clone(c), { role })], layers: clone(S.doc.layers.filter((l) => l.clip === c.id)) };
    try {
      const v = await api('POST', '/api/admin/studio/parts', { name: n.trim() || `My ${role}`, kind: 'reel', cat: role, doc });
      await api('POST', `/api/admin/studio/parts/${v.id}/thumb`, await thumbBlob(doc), 'image/jpeg').then((r) => { v.thumb = r.thumb; }).catch(() => {});
      S.data.parts = [v].concat((S.data.parts || []).filter((x) => x.id !== v.id));
      flash(`Saved to your ${role === 'intro' ? 'intros' : 'outros'} in Templates.`);
      if (S.tab === 'templates') renderPanel();
    } catch (x) { flash(x.message, true); }
  }
  // A frame: the shots play inside its window; its items are whole-reel items marked part: 'frame'.
  // Round 2: the space a frame can use: below every whole-reel header and above every whole-reel footer.
  function freeBand() {
    const d = S.doc;
    let top = 0, bot = d.h;
    for (const l of d.layers) {
      if (l.hidden || l.clip || (l.group !== 'header' && l.group !== 'footer')) continue;
      const hh = boxH(l);
      if (l.group === 'header') top = Math.max(top, l.y + hh); else bot = Math.min(bot, l.y);
    }
    top = Math.max(0, Math.min(d.h * 0.4, top)); bot = Math.min(d.h, Math.max(d.h * 0.6, bot));
    if (top > 0) top += 12;
    if (bot < d.h) bot -= 12;
    return { top, bot };
  }
  // Fits a frame's window and items into the free band, keeping their shape (smaller and centred).
  function fitFrameTo(fr, band) {
    const d = S.doc;
    const f = (band.bot - band.top) / d.h;
    if (f > 0.995) return;
    const cx = d.w / 2;
    const map = (o) => { o.x = Math.round(cx + (o.x - cx) * f); o.y = Math.round(band.top + o.y * f); o.w = Math.round(o.w * f); if (o.h != null) o.h = Math.round(o.h * f); };
    map(fr.win); if (fr.win.r) fr.win.r = Math.round(fr.win.r * f);
    for (const l of fr.layers) { map(l); for (const k of ['size', 'strokeW', 'radius', 'pad', 'shadowBlur', 'blur']) if (typeof l[k] === 'number') l[k] = round(l[k] * f, 1); }
  }
  function placeFrame(f, keepBg) {
    const d = S.doc;
    const fr = f.make(S.kit, d.w, d.h);
    fitFrameTo(fr, freeBand());
    d.layers = d.layers.filter((l) => l.part !== 'frame');
    const items = fr.layers.map((l) => { R.normalizeLayer(l, uid); return Object.assign(l, { id: uid(), part: 'frame', gid: 'g-frame' }); });
    // Under everything else, so the owner's own words stay on top.
    d.layers.unshift(...items);
    d.win = fr.win; d.frameOld = d.frameOld || { bg: d.bg, bgGrad: d.bgGrad };
    d.frameId = f.name; d.frameAuto = true;
    if (!keepBg) { d.bg = fr.bg; if (fr.bgGrad) d.bgGrad = fr.bgGrad; else delete d.bgGrad; }
  }
  function insertFrame(f) {
    closePop(); snap();
    placeFrame(f);
    changed({ props: true, layers: true });
    if (S.tab === 'templates') renderPanel();
    const b = freeBand();
    flash(`Added the “${f.name}” frame. The shots now play inside it${b.top > 0 || b.bot < S.doc.h ? ', between the header and footer' : ''}. Drag it to move it.`);
  }
  // After a header or footer changes, a frame that was not moved by hand fits round them again.
  function refitFrame(force) {
    const d = S.doc;
    if (!d.win || !d.frameId || (!d.frameAuto && !force)) return false;
    const f = TP.FRAMES.find((x) => x.name === d.frameId);
    if (!f) return false;
    placeFrame(f, true);
    return true;
  }
  function removeFrame() {
    snap();
    const d = S.doc;
    d.layers = d.layers.filter((l) => l.part !== 'frame');
    delete d.win;
    if (d.frameOld) { d.bg = d.frameOld.bg; if (d.frameOld.bgGrad) d.bgGrad = d.frameOld.bgGrad; else delete d.bgGrad; delete d.frameOld; }
    if (S.sel && !layer(S.sel)) S.sel = null;
    changed({ props: true, layers: true });
    renderPanel();
  }
  // Tiles are made once per photo and reused, so a re-drawn list does not load its pictures again.
  const tileCache = new Map();
  function mediaTile(m, inSteps) {
    const ck = `${inSteps === true ? 's' : 'p'}|${m.id}|${m.thumb || ''}|${m.url}`;
    const old = tileCache.get(ck);
    if (old && !old.isConnected) return old;
    const tile = mediaTileNew(m);
    if (!old) tileCache.set(ck, tile);
    if (tileCache.size > 1500) tileCache.delete(tileCache.keys().next().value);
    return tile;
  }
  function mediaTileNew(m) {
    const kids = [];
    if (m.kind === 'image') kids.push(h('img', { src: m.thumb || m.url, alt: m.name || '', loading: 'lazy', decoding: 'async' }));
    else if (m.kind === 'video') kids.push(h('video', { src: `${m.url}#t=0.5`, muted: true, preload: 'metadata', playsinline: true }), h('b', { class: 'st-badge' }, m.dur ? `${round(m.dur, 1)} s` : 'Video'));
    else kids.push(h('div', { class: 'st-audio' }, '♪', h('small', {}, m.name || 'Music')));
    const tile = h('div', { class: 'st-tile', draggable: 'true', ondragstart: (e) => e.dataTransfer.setData('text/x-studio', JSON.stringify({ url: m.url, kind: m.kind, name: m.name, dur: m.dur })) },
      h('button', { class: 'st-tile-btn', 'data-url': m.url, title: m.name || 'Use this', onpointerdown: (e) => { if (m.kind === 'image' && e.pointerType === 'mouse') R.loadImage(m.url); }, onclick: () => usePhoto(m) }, kids),
      m.site ? null : h('button', { class: 'st-x', title: 'Delete from the studio', 'aria-label': 'Delete', onclick: () => delMedia(m) }, '×'));
    return tile;
  }
  // A promo picture found online becomes a new design: same kind of layout, the cafe's own photos, colours and words.
  let picSize = 'post45';
  // Phase 7: before the picture is read, the owner ticks what to take from it. Layout is always taken.
  let picOpts = { colors: true, text: 'new', logo: 'mine', photos: 'slots', note: '' };
  function fromPictureBlock() {
    const on = S.data.picture && S.data.picture.on;
    const msg = h('p', { class: 'st-hint' }, 'Choose a promo picture you like (a screenshot is fine). Next you choose what to take from it: its layout always, and if you like its colours, words, logo or photos.');
    const inp = h('input', { type: 'file', accept: 'image/*,.heic,.heif', hidden: true, onchange: async (e) => {
      let f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      if (!leaveOk()) return;
      try {
        if (await isHeic(f)) f = await heicToJpeg(f);
        const url = URL.createObjectURL(f);
        const im = await R.loadImage(url);
        if (!im) throw new Error('That picture could not be opened.');
        pictureOptions(im, url, msg);
      } catch (x) { msg.textContent = x.message; }
    } });
    const btn = h('button', { class: 'st-btn st-btn--main st-wide', disabled: on ? null : true, onclick: () => inp.click() }, 'Choose a picture');
    const sizes = TP.SIZES.filter((z) => ['post45', 'square', 'story'].includes(z.id));
    return [
      H2('Make a template from a picture'),
      on ? null : h('p', { class: 'st-note' }, "Not switched on yet. It is free, but Dipendra has to add a free key from Google on the website's server once."),
      h('div', { class: 'st-chips' }, sizes.map((z) => h('button', { class: 'st-chip' + (picSize === z.id ? ' is-on' : ''), onclick: () => { picSize = z.id; renderPanel(); } }, z.name))),
      h('div', { class: 'st-upload' }, inp, btn), msg,
    ];
  }
  function pictureOptions(im, url, msg) {
    const m = $('#st-modal');
    const o = Object.assign({}, picOpts);
    const radios = (key, opts) => h('div', { class: 'st-seg st-seg--col' }, opts.map(([v, n]) => h('label', { class: 'st-radio' },
      h('input', { type: 'radio', name: `pic-${key}`, value: v, checked: o[key] === v, onchange: () => { o[key] = v; } }), h('span', {}, n))));
    const note = h('textarea', { class: 'st-input st-area', maxlength: '300', rows: '2', placeholder: 'For example: keep the price list, drop the phone number' });
    note.value = o.note || '';
    const left = h('p', { class: 'st-hint' }, '300 characters at most.');
    note.addEventListener('input', () => { left.textContent = `${300 - note.value.length} characters left.`; });
    const status = h('p', { class: 'st-hint', role: 'status' });
    const go = h('button', { class: 'st-btn st-btn--main' }, 'Make the template');
    const close = () => { m.hidden = true; m.replaceChildren(); URL.revokeObjectURL(url); };
    go.addEventListener('click', async () => {
      o.note = note.value.trim().slice(0, 300);
      picOpts = Object.assign({}, o);
      go.disabled = true;
      status.textContent = 'Reading the picture… this takes about 10 to 30 seconds.';
      try {
        const doc = await pictureTemplate(im, o, (t) => { status.textContent = t; });
        close();
        setDoc(fillSlots(doc, pool()), { name: `From a picture · ${today()}` });
        msg.textContent = 'Done. It is open on the page: change the photos and words, and it saves by itself.';
      } catch (x) { status.textContent = x.message; go.disabled = false; }
    });
    m.hidden = false;
    m.replaceChildren(h('div', { class: 'st-dialog st-dialog--pic', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'What to take from the picture' },
      h('img', { class: 'st-pic-prev', src: url, alt: 'The picture you chose' }),
      h('div', { class: 'st-pic-opts' },
        h('h3', {}, 'What to take from it'),
        check('Layout (always)', true, () => {}),
        check('Colours', o.colors, (v) => { o.colors = v; }),
        h('div', { class: 'st-field' }, h('span', {}, 'Words'), radios('text', [['new', 'New words for Pick Me'], ['as', 'Its words, as written'], ['off', 'Leave them for me to write']])),
        h('div', { class: 'st-field' }, h('span', {}, 'Logo'), radios('logo', [['mine', 'My logo in its place'], ['cut', 'Cut its logo out of the picture'], ['none', 'No logo']])),
        h('div', { class: 'st-field' }, h('span', {}, 'Photos'), radios('photos', [['slots', 'Empty places for my photos'], ['cut', 'Cut its photos out of the picture']])),
        h('label', { class: 'st-field' }, h('span', {}, 'Anything else?'), note), left,
        h('p', { class: 'st-note' }, 'Cut out only logos and photos that are yours to use, such as your own old posts.'),
        status,
        h('div', { class: 'st-row st-row--end' }, h('button', { class: 'st-btn', onclick: close }, 'Cancel'), go))));
    const lay = m.querySelector('.st-pic-opts input[type=checkbox]');
    if (lay) lay.disabled = true;
    go.focus();
  }
  // Sends the picture with the ticks, then cuts out the logo and photos it was asked to (from the full-size picture,
  // in this browser) and uploads them like any photo. A piece that cannot be cut stays an empty photo place.
  async function pictureTemplate(im, o, say) {
    const k = Math.min(1, 1280 / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const size = TP.SIZES.find((z) => z.id === picSize) || TP.SIZES[0];
    const r = await api('POST', '/api/admin/studio/from-picture', { image: c.toDataURL('image/jpeg', 0.88), w: size.w, h: size.h, copy: { colors: o.colors, text: o.text, logo: o.logo, photos: o.photos }, note: o.note || '' });
    const doc = r.doc;
    const cuts = doc.layers.filter((l) => l.cut);
    let n = 0;
    for (const l of cuts) {
      n++;
      say(`Cutting out ${l.part === 'logo' ? 'the logo' : `photo ${n}`} from your picture…`);
      try { l.src = await cutPiece(im, l.cut, l.part === 'logo' ? 'logo' : `photo ${n}`); } catch (x) { l.src = l.part === 'logo' ? '' : '@1'; }
      delete l.cut;
    }
    doc.layers = doc.layers.filter((l) => !(l.part === 'logo' && !l.src));
    for (const l of doc.layers) if (l.part === 'logo') delete l.part;
    return doc;
  }
  async function cutPiece(im, b, label) {
    const W = im.naturalWidth, H = im.naturalHeight;
    const sx = Math.round(b.x * W), sy = Math.round(b.y * H);
    const sw = Math.max(1, Math.min(W - sx, Math.round(b.w * W))), sh = Math.max(1, Math.min(H - sy, Math.round(b.h * H)));
    const k = Math.min(1, 2400 / Math.max(sw, sh));
    const c = document.createElement('canvas');
    c.width = Math.round(sw * k); c.height = Math.round(sh * k);
    c.getContext('2d').drawImage(im, sx, sy, sw, sh, 0, 0, c.width, c.height);
    const png = label === 'logo';
    const blob = await new Promise((res) => c.toBlob(res, png ? 'image/png' : 'image/jpeg', 0.92));
    if (!blob) throw new Error('cut failed');
    const q = new URLSearchParams({ name: `Cut from a picture, ${label}`.slice(0, 100), w: c.width, h: c.height, dur: 0 });
    const m = await api('POST', `/api/admin/studio/media?${q}`, blob, png ? 'image/png' : 'image/jpeg');
    S.data.media.unshift(m);
    makeThumb(m).catch(() => {});
    return m.url;
  }
  const ACCEPT_ALL = 'image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,.heic,.heif,video/mp4,video/quicktime,video/webm,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/ogg';
  function uploadBox(label, accept, note) {
    const file = h('input', { type: 'file', multiple: true, accept, hidden: true, onchange: (e) => uploadFiles([...e.target.files]) });
    return h('div', { class: 'st-upload' }, file, h('button', { class: 'st-btn st-btn--main st-wide', onclick: () => file.click() }, label), h('p', { class: 'st-hint' }, note));
  }
  function panelPhotos(inSteps) {
    const imgs = S.data.media.filter((m) => m.kind === 'image');
    const vids = S.data.media.filter((m) => m.kind === 'video');
    const music = S.data.media.filter((m) => m.kind === 'audio');
    const l = selLayer();
    const hint = isReel()
      ? (inSteps ? 'Tap a photo or video to add it as the next shot.' : 'Each photo or video you click is added as a new clip at the end of the reel. Click music to use it.')
      : (l && l.type === 'image' ? 'Click a photo to put it in the chosen frame.' : 'Click a photo to add it, or drag it onto a frame.');
    return [
      uploadBox('Upload photos, videos or music', ACCEPT_ALL, 'Full quality is kept. iPhone photos (HEIC) are changed to JPG for you. Videos: MP4 or MOV.'),
      isReel() && S.swap >= 0 && S.doc.clips[S.swap]
        ? h('div', { class: 'st-swapbar' }, h('span', {}, `${inSteps ? 'Tap' : 'Click'} a photo or video to put it in ${inSteps ? shotName(S.swap) : `clip ${S.swap + 1}`}.`), h('button', { class: 'st-btn st-btn--s', onclick: () => { S.swap = -1; renderPanel(); } }, 'Cancel'))
        : h('p', { class: 'st-hint st-hint--tip' }, hint),
      H2(`Your photos (${imgs.length})`),
      imgs.length ? h('div', { class: 'st-tiles' }, imgs.map((m) => mediaTile(m, inSteps))) : h('p', { class: 'st-hint' }, 'No photos yet.'),
      vids.length ? [H2(`Videos (${vids.length})`), isReel() ? null : h('p', { class: 'st-hint' }, `Videos go in reels: ${phone() ? 'tap' : 'click'} one to start a reel with it.`), h('div', { class: 'st-tiles' }, vids.map((m) => mediaTile(m, inSteps)))] : null,
      music.length && !inSteps ? [H2('Music'), h('div', { class: 'st-tiles' }, music.map((m) => mediaTile(m, inSteps)))] : null,
      S.data.site.length ? [H2(`Website photos (${S.data.site.length})`), h('div', { class: 'st-tiles' }, S.data.site.map((m) => mediaTile(m, inSteps)))] : null,
    ];
  }
  async function mediaInfo(f) {
    const url = URL.createObjectURL(f);
    try {
      if (f.type.startsWith('image/')) { const im = await R.loadImage(url); return { w: im ? im.naturalWidth : 0, h: im ? im.naturalHeight : 0 }; }
      const el = document.createElement(f.type.startsWith('video/') ? 'video' : 'audio');
      el.preload = 'metadata'; el.src = url;
      await new Promise((r) => { el.onloadedmetadata = r; el.onerror = r; setTimeout(r, 8000); });
      return { w: el.videoWidth || 0, h: el.videoHeight || 0, dur: el.duration && isFinite(el.duration) ? el.duration : 0 };
    } finally { URL.revokeObjectURL(url); }
  }
  // iPhone photos (HEIC/HEIF) become full-size JPEGs before upload: Safari draws them itself, other browsers use
  // /vendor/heic2any.min.js (MIT, libheif inside), loaded only the first time it is needed.
  async function isHeic(f) {
    if (/\.(heic|heif)$/i.test(f.name || '') || /image\/hei[cf]/i.test(f.type || '')) return true;
    if (f.type && !/^(application\/octet-stream)?$/.test(f.type)) return false;
    const b = new Uint8Array(await f.slice(0, 12).arrayBuffer());
    const s = String.fromCharCode(...b);
    return s.slice(4, 8) === 'ftyp' && /^(heic|heix|hevc|heim|heis|mif1|msf1)/.test(s.slice(8, 12));
  }
  let heicLib = null;
  function loadHeicLib() {
    if (!heicLib) heicLib = new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = '/vendor/heic2any.min.js';
      sc.onload = () => (window.heic2any ? resolve(window.heic2any) : reject(new Error('converter missing')));
      sc.onerror = () => { heicLib = null; reject(new Error('The iPhone photo converter could not load. Please try again.')); };
      document.head.append(sc);
    });
    return heicLib;
  }
  async function heicToJpeg(f) {
    const name = (f.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg';
    let blob = null;
    try {
      const bmp = await createImageBitmap(f); // Safari (iPhone, Mac) reads HEIC itself
      const c = document.createElement('canvas');
      c.width = bmp.width; c.height = bmp.height;
      c.getContext('2d').drawImage(bmp, 0, 0);
      bmp.close && bmp.close();
      blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95));
    } catch { /* this browser cannot read HEIC: use the converter */ }
    if (!blob) {
      const conv = await loadHeicLib();
      const out = await conv({ blob: f, toType: 'image/jpeg', quality: 0.95 });
      blob = Array.isArray(out) ? out[0] : out;
    }
    return new File([blob], name, { type: 'image/jpeg' });
  }
  let uploading = false;
  window.addEventListener('beforeunload', (e) => { if (uploading) { e.preventDefault(); e.returnValue = ''; } });
  async function uploadFiles(files) {
    if (!files.length) return;
    if (uploading) return flash('An upload is still going. Please wait for it to finish.', true);
    uploading = true;
    try { await uploadAll(files); } finally { uploading = false; }
  }
  async function uploadAll(files) {
    let ok = 0, vids = 0;
    for (let i = 0; i < files.length; i++) {
      let f = files[i];
      if (await isHeic(f)) {
        flash(`Changing iPhone photo ${i + 1} of ${files.length} to JPG: ${f.name}`);
        try { f = await heicToJpeg(f); } catch (x) { flash(`${f.name}: ${x.message || 'could not read this iPhone photo.'}`, true); continue; }
      }
      if (f.size > 150e6) { flash(`${f.name} is larger than 150 MB.`, true); continue; }
      const of = files.length > 1 ? ` (${i + 1} of ${files.length})` : '';
      const mb = (n) => Math.round(n / 1e6);
      flash(`Uploading ${f.name}${of}…`, false, true);
      try {
        const info = await mediaInfo(f);
        const q = new URLSearchParams({ name: f.name.replace(/\.[^.]+$/, '').slice(0, 100), w: info.w || 0, h: info.h || 0, dur: info.dur || 0 });
        const m = await upload(`/api/admin/studio/media?${q}`, f, f.type || 'application/octet-stream', (p) => {
          flash(p < 1 ? `Uploading ${f.name}${of}: ${Math.floor(p * 100)}%${f.size > 5e6 ? ` (${mb(f.size * p)} of ${mb(f.size)} MB)` : ''}. Please keep this page open.` : `Saving ${f.name}${of}…`, false, true);
        });
        S.data.media.unshift(m);
        if (m.kind === 'video') vids++;
        if (m.kind === 'image') { const u = URL.createObjectURL(f); await makeThumb(m, u).catch(() => {}); URL.revokeObjectURL(u); }
        ok++;
      } catch (x) { flash(`${f.name}: ${x.message}`, true); }
    }
    if (ok) flash(vids && !isReel() ? `${ok === 1 ? 'Video' : `${ok} files`} uploaded. ${phone() ? 'Tap' : 'Click'} the video under Videos to start a reel with it.` : `${ok} file${ok === 1 ? '' : 's'} uploaded.`);
    else $('#st-flash').className.includes('is-bad') || flash('Nothing was uploaded.', true);
    if (S.tab === 'photos') renderPanel(); else stepsSoon();
  }
  async function delMedia(m) {
    if (!window.confirm(`Delete “${m.name || 'this file'}” from the studio? Designs that use it will show an empty frame.`)) return;
    try { await api('DELETE', `/api/admin/studio/media/${m.id}`); S.data.media = S.data.media.filter((x) => x.id !== m.id); renderPanel(); } catch (x) { flash(x.message, true); }
  }
  // A sample's longest word is made to fit its card (it was cut at the right edge).
  function fitSample(l) {
    const L = R.layoutText(measureCtx, l, S.kit), long = Math.max(1, ...L.lines.map((t) => measureCtx.measureText(t).width + (measureCtx.letterSpacing === undefined ? L.ls * t.length : 0)));
    const room = l.w - L.pad * 2;
    if (long > room) l.size *= room / long;
  }
  function panelText() {
    const mini = (t) => {
      const l = Object.assign(clone(t.l), { x: 20, y: 20, w: 520 });
      l.size = Math.min(l.size, 90);
      fitSample(l);
      const hh = R.layoutText(measureCtx, l, S.kit).height;
      return preview({ w: 560, h: Math.max(80, hh + 40), theme: S.doc ? S.doc.theme : 'ivory', bg: '@surface', layers: [Object.assign(l, { h: hh })] }, 230);
    };
    return [
      H2('Add text'),
      h('div', { class: 'st-list' }, TP.TEXTS.map((t) => h('button', { class: 'st-textcard', onclick: () => addLayer(t.l, { center: true }) }, mini(t), h('span', {}, t.name)))),
      h('p', { class: 'st-hint' }, 'Double-click text on the picture to type. {website}, {instagram}, {tiktok}, {phone}, {address} and {hours} fill in from Brand.'),
    ];
  }
  function panelElements() {
    const iconBtn = (name) => {
      const c = h('canvas', { width: 64, height: 64, class: 'st-ico-c' });
      R.drawIcon(c.getContext('2d'), name, 64, 64, R.color('@accent', S.doc));
      return h('button', { class: 'st-ico', title: name, onclick: () => addLayer(TP.Ic(name, 0, 0, Math.round(S.doc.w * 0.1))) }, c);
    };
    const W = S.doc.w;
    const qr = (label, key) => h('button', { class: 'st-chip', onclick: () => addLayer(TP.Q(S.kit.links[key] || S.kit.links.website, 0, 0, Math.round(W * 0.24), { link: S.kit.links[key] || S.kit.links.website })) }, label);
    return [
      H2('Shapes'),
      h('div', { class: 'st-chips' },
        h('button', { class: 'st-chip', onclick: () => addLayer(TP.R(0, 0, Math.round(W * 0.6), Math.round(W * 0.3), { fill: '@surface' })) }, 'Box'),
        h('button', { class: 'st-chip', onclick: () => addLayer(TP.R(0, 0, Math.round(W * 0.6), Math.round(W * 0.3), { fill: '@surface', radius: 40 })) }, 'Rounded box'),
        h('button', { class: 'st-chip', onclick: () => addLayer(TP.E(0, 0, Math.round(W * 0.3), Math.round(W * 0.3), { fill: '@gold' })) }, 'Circle'),
        h('button', { class: 'st-chip', onclick: () => addLayer(TP.L(0, 0, Math.round(W * 0.5), { strokeW: 3 })) }, 'Line'),
        h('button', { class: 'st-chip', onclick: () => addLayer(TP.L(0, 0, Math.round(W * 0.4), { strokeW: 3, ends: 'diamond' })) }, 'Line with diamonds'),
        h('button', { class: 'st-chip', onclick: () => addLayer(TP.R(0, 0, Math.round(W * 0.8), Math.round(S.doc.h * 0.8), { fill: null, stroke: '@gold', strokeW: 6, radius: 24 })) }, 'Gold frame'),
        h('button', { class: 'st-chip', onclick: () => addLayer(TP.R(0, 0, W, Math.round(S.doc.h * 0.35), { fill: 'rgba(36,18,15,0)', grad: { c2: 'rgba(36,18,15,0.8)', angle: 180 } }), { center: true }) }, 'Dark fade (for text on photos)'),
      ),
      H2('Liquid glass'),
      h('div', { class: 'st-chips' },
        h('button', { class: 'st-chip', onclick: () => addLayer(TP.G(0, 0, Math.round(W * 0.72), Math.round(W * 0.23))) }, 'Glass panel'),
        h('button', { class: 'st-chip', onclick: () => addLayer(TP.G(0, 0, Math.round(W * 0.6), Math.round(W * 0.11), { bend: 40 })) }, 'Glass bar'),
        h('button', { class: 'st-chip', onclick: () => addLayer(TP.G(0, 0, Math.round(W * 0.4), Math.round(W * 0.4), { radius: Math.round(W * 0.2) })) }, 'Glass circle')),
      H2('Photo frames'),
      h('div', { class: 'st-chips' },
        ['rect', 'circle', 'arch', 'pill'].map((mask) => h('button', { class: 'st-chip', onclick: () => addLayer(TP.I('', 0, 0, Math.round(W * 0.5), Math.round(W * (mask === 'circle' ? 0.5 : mask === 'pill' ? 0.3 : 0.62)), { mask, radius: mask === 'rect' ? 24 : 0 })) }, { rect: 'Rounded photo', circle: 'Round photo', arch: 'Arch photo', pill: 'Pill photo' }[mask]))),
      H2('Logo'),
      h('div', { class: 'st-chips' },
        h('button', { class: 'st-chip', onclick: () => addLayer(TP.Lg(0, 0, Math.round(W * 0.16), Math.round(W * 0.166), { color: '@gold' })) }, 'Logo mark, gold'),
        h('button', { class: 'st-chip', onclick: () => addLayer(TP.Lg(0, 0, Math.round(W * 0.16), Math.round(W * 0.166), { color: '@ink' })) }, 'Logo mark, dark'),
        h('button', { class: 'st-chip', onclick: () => addLayer(TP.Lg(0, 0, Math.round(W * 0.16), Math.round(W * 0.166), { color: '#FFFFFF' })) }, 'Logo mark, white'),
        h('button', { class: 'st-chip', onclick: () => addLayer(TP.Lg(0, 0, Math.round(W * 0.5), Math.round(W * 0.3), { variant: 'full', color: '@gold' })) }, 'Full logo')),
      H2('QR codes (clickable in PDFs)'),
      h('div', { class: 'st-chips' }, qr('Website', 'website'), qr('Menu', 'menu'), qr('App', 'app'), qr('Instagram', 'instagram'), qr('TikTok', 'tiktok'), qr('WhatsApp', 'whatsapp'), qr('Google Maps', 'maps')),
      H2('Icons'),
      h('div', { class: 'st-icons' }, R.ICON_NAMES.map(iconBtn)),
    ];
  }
  function brandBits() {
    const th = Object.entries(R.THEMES).map(([id, t]) => h('button', { class: 'st-theme' + (S.doc.theme === id ? ' is-on' : ''), onclick: () => { snap(); S.doc.theme = id; changed(); renderPanel(); } },
      h('span', { class: 'st-sw' }, ['bg', 'ink', 'accent', 'gold', 'red', 'green'].map((k) => h('i', { style: { background: t[k] } }))), h('span', {}, t.name)));
    const hdr = TP.HEADERS.map((it) => h('button', { class: 'st-card st-card--wide', onclick: () => applyHeaderFooter('header', it) }, preview({ w: 1080, h: 260, theme: S.doc.theme, bg: '@bg', layers: it.make(1080, S.kit) }, 240), h('span', {}, it.name)));
    const ftr = TP.FOOTERS.map((it) => h('button', { class: 'st-card st-card--wide', onclick: () => applyHeaderFooter('footer', it) }, preview({ w: 1080, h: 280, theme: S.doc.theme, bg: '@bg', layers: it.make(1080, 280, S.kit) }, 240), h('span', {}, it.name)));
    const fx = [['none', 'None'], ['snow', 'Snow'], ['sparkle', 'Sparkle'], ['lights', 'Warm lights'], ['confetti', 'Confetti']];
    const field = (group, key, label) => h('label', { class: 'st-field' }, h('span', {}, label), h('input', { class: 'st-input', value: S.kit[group][key] || '', oninput: (e) => { S.kit[group][key] = e.target.value.trim(); draw(); } }));
    return {
      themes: [
        H2('Colour theme'), h('div', { class: 'st-themes' }, th),
      ],
      fx: [
        H2('Effect over the picture'), h('div', { class: 'st-chips' }, fx.map(([v, n]) => h('button', { class: 'st-chip' + ((S.doc.fx || 'none') === v ? ' is-on' : ''), onclick: () => { snap(); S.doc.fx = v; changed(); renderPanel(); } }, n))),
      ],
      scope: [
        isReel() && S.doc.clips.length ? [H2('Put headers and footers on'), h('div', { class: 'st-seg st-seg--big' }, [['reel', 'The whole reel'], ['shot', 'This shot only'], ['every', 'Every shot, each its own']].map(([v, n]) =>
          h('button', { class: 'st-chip' + ((S.hfScope || 'reel') === v ? ' is-on' : ''), onclick: () => { S.hfScope = v; renderPanel(); } }, n))),
        h('p', { class: 'st-hint' }, (S.hfScope || 'reel') === 'shot' ? 'Goes on the clip under the play line (or the clip you chose).' : (S.hfScope || 'reel') === 'every' ? 'One copy on each clip, so each shot can say something different.' : 'Stays for the whole reel, however you change the clips.')] : null,
      ],
      headers: [
        H2('Headers'), h('p', { class: 'st-hint' }, 'Click one to put it on the design (it replaces the header already there).'), h('div', { class: 'st-list' }, hdr),
      ],
      footers: [
        H2('Footers'), h('p', { class: 'st-hint' }, 'QR code, Instagram, TikTok and website, all clickable in a PDF.'), h('div', { class: 'st-list' }, ftr),
      ],
      details: [
        H2('Your details'),
        h('div', { class: 'st-fields' },
          field('handles', 'website', 'Website'), field('handles', 'instagram', 'Instagram name'), field('handles', 'tiktok', 'TikTok name'), field('handles', 'phone', 'Phone'),
          field('handles', 'address', 'Address'), field('handles', 'hours', 'Opening hours'), field('handles', 'facebook', 'Facebook name')),
        h('details', { class: 'st-fold' }, h('summary', {}, 'Links that QR codes and footers open'),
          h('div', { class: 'st-fields' }, ['website', 'menu', 'app', 'instagram', 'tiktok', 'facebook', 'whatsapp', 'maps'].map((k) => field('links', k, k[0].toUpperCase() + k.slice(1))))),
        h('button', { class: 'st-btn st-wide', onclick: saveKit }, 'Save my details'),
      ],
    };
  }
  function panelBrand() {
    const b = brandBits();
    return [b.themes, b.fx, b.scope, b.headers, b.footers, b.details];
  }

  async function saveKit() {
    for (const [k, v] of Object.entries(S.kit.links)) if (v && !/^https:\/\//.test(v)) return flash(`The ${k} link must start with https://`, true);
    try { const r = await api('PUT', '/api/admin/studio/kit', S.kit); S.data.kit = r.kit; flash('Your details are saved.'); refresh(); } catch (x) { flash(x.message, true); }
  }
  function panelMine() {
    const imp = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: importFile });
    const rest = h('input', { type: 'file', accept: 'application/zip,.zip', hidden: true, onchange: restoreStudio });
    const list = S.data.designs;
    return [
      h('div', { class: 'st-upload' }, imp, h('button', { class: 'st-btn st-wide', onclick: () => imp.click() }, 'Open a design file (.json)')),
      H2(`Saved designs (${list.length})`),
      list.length ? h('div', { class: 'st-grid' }, list.map((d) => h('div', { class: 'st-card st-card--mine' + (d.id === S.meta.id ? ' is-on' : '') },
        h('button', { class: 'st-card-open', onclick: () => openSaved('designs', d.id) }, d.thumb ? h('img', { src: d.thumb, alt: '', loading: 'lazy' }) : h('div', { class: 'st-noimg' }, d.kind === 'reel' ? 'Reel' : 'Design'), h('span', {}, d.name), h('small', {}, new Date(d.updatedAt).toLocaleDateString())),
        h('div', { class: 'st-card-acts' },
          h('button', { class: 'st-link', onclick: () => openSaved('designs', d.id, true) }, 'Copy'),
          h('button', { class: 'st-link st-link--bad', onclick: () => delSaved('designs', d) }, 'Delete'))))) : h('p', { class: 'st-hint' }, 'Designs you save show here.'),
      H2('Backup of the studio'),
      h('p', { class: 'st-hint' }, 'One ZIP with every design, template, photo, video and music file. The website backups leave videos and music out, so keep this one too. Free: it goes straight to this device.'),
      h('a', { class: 'st-btn st-wide', href: '/api/admin/studio/backup.zip', download: '' }, 'Download studio backup'),
      h('div', { class: 'st-upload' }, rest, h('button', { class: 'st-btn st-wide', onclick: () => rest.click() }, 'Bring back a studio backup')),
      h('p', { class: 'st-hint' }, 'Bringing one back only adds what is missing. Nothing here is deleted.'),
    ];
  }
  async function restoreStudio(e) {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 600 * 1024 * 1024) return flash('That backup is over 600 MB. Please ask Claude to bring it back for you.', true);
    flash('Bringing the backup back…');
    try {
      const r = await api('POST', '/api/admin/studio/restore', f, 'application/zip');
      S.data = await api('GET', '/api/admin/studio');
      renderPanel();
      flash(r.added ? `Added ${r.added} item${r.added === 1 ? '' : 's'} from the backup.` : 'Everything in that backup was already here.');
    } catch (x) { flash(x.message, true); }
  }
  async function importFile(e) {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      const doc = j && j.doc ? j.doc : j;
      if (!doc || !Array.isArray(doc.layers) || !doc.w || !doc.h) throw new Error('That is not a studio design file.');
      if (!leaveOk()) return;
      setDoc(doc, { name: (j.name || f.name.replace(/\.json$/i, '')).slice(0, 120) });
    } catch (x) { flash(x.message || 'That file could not be opened.', true); }
  }
  async function delSaved(store, d) {
    if (!window.confirm(`Delete “${d.name}”? This cannot be undone.`)) return;
    try {
      await api('DELETE', `/api/admin/studio/${store}/${d.id}`);
      S.data[store] = S.data[store].filter((x) => x.id !== d.id);
      if (S.meta.id === d.id && S.meta.store === store) S.meta.id = '';
      renderPanel();
    } catch (x) { flash(x.message, true); }
  }

  /* ---------- right panel: controls ---------- */
  const TOKENS = ['bg', 'surface', 'ink', 'muted', 'accent', 'gold', 'red', 'green', 'light', 'dark'];
  function hexOf(v) {
    const c = R.color(v, S.doc, '#000000');
    if (/^#[0-9a-f]{6}$/i.test(c)) return c;
    if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c.slice(1).split('').map((x) => x + x).join('');
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c);
    return m ? '#' + m.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, '0')).join('') : '#000000';
  }
  function colorCtl(label, value, onSet, o) {
    const row = h('div', { class: 'st-colors' });
    const paint = (v) => row.querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('is-on', b.dataset.v === String(v)));
    for (const t of TOKENS) row.append(h('button', { class: 'st-dot', 'data-v': '@' + t, title: t, style: { background: R.color('@' + t, S.doc) }, onclick: () => { onSet('@' + t); paint('@' + t); pick.value = hexOf('@' + t); } }));
    row.append(h('button', { class: 'st-dot', 'data-v': '#FFFFFF', title: 'White', style: { background: '#fff' }, onclick: () => { onSet('#FFFFFF'); paint('#FFFFFF'); } }));
    const pick = h('input', { type: 'color', class: 'st-pick', value: hexOf(value || '#000000'), title: 'Any colour', oninput: (e) => { onSet(e.target.value); paint(e.target.value); } });
    row.append(pick);
    if (o && o.none) row.append(h('button', { class: 'st-dot st-dot--none', 'data-v': '', title: 'None', onclick: () => { onSet(null); paint(''); } }));
    paint(value == null ? '' : value);
    return h('div', { class: 'st-field' }, h('span', {}, label), row);
  }
  function num(label, value, onSet, o) {
    o = o || {};
    return h('label', { class: 'st-field st-field--num' }, h('span', {}, label), h('input', { class: 'st-input', type: 'number', value: round(value, o.dec == null ? 0 : o.dec), step: o.step || 1, min: o.min, max: o.max, oninput: (e) => { const v = Number(e.target.value); if (!isNaN(v) && e.target.value !== '') onSet(v); }, onchange: o.done ? () => o.done() : null }));
  }
  function slider(label, value, min, max, step, onSet, unit) {
    const out = h('output', {}, `${round(value, step < 1 ? 1 : 0)}${unit || ''}`);
    const inp = h('input', { type: 'range', min, max, step, value: value || 0, oninput: (e) => { out.textContent = `${round(e.target.value, step < 1 ? 1 : 0)}${unit || ''}`; onSet(Number(e.target.value)); } });
    const lab = h('label', { class: 'st-slider', ondblclick: () => { inp.value = 0; out.textContent = `0${unit || ''}`; onSet(0); } }, h('span', {}, label), out, inp);
    return lab;
  }
  function select_(label, value, opts, onSet) {
    return h('label', { class: 'st-field' }, h('span', {}, label), h('select', { class: 'st-input', onchange: (e) => onSet(e.target.value) }, opts.map(([v, n]) => h('option', { value: v, selected: String(v) === String(value) ? true : null }, n))));
  }
  function check(label, value, onSet) {
    return h('label', { class: 'st-check' }, h('input', { type: 'checkbox', checked: value, onchange: (e) => onSet(e.target.checked) }), h('span', {}, label));
  }
  const sec = (title, kids, open) => h('details', { class: 'st-sec', open: open === false ? null : true }, h('summary', {}, title), h('div', { class: 'st-sec-in' }, kids));
  // A setter for one property of one thing, with undo grouped per property.
  const setter = (obj, key, id, o) => (v) => {
    snap(`p:${id}:${key}`);
    if (v === null || v === undefined) delete obj[key]; else obj[key] = v;
    if (obj && obj.type === 'text' && OWN_KEYS.has(key)) obj.own = true; // styled by hand: the reel's look leaves it alone
    changed(o);
  };

  function adjustBlock(target, id) {
    target.adj = target.adj || {};
    const a = target.adj;
    const sl = (k, label, min, max) => slider(label, a[k] || 0, min == null ? -100 : min, max == null ? 100 : max, 1, setter(a, k, id));
    const looks = h('div', { class: 'st-chips st-chips--looks' }, TP.LOOKS.map((lk) => h('button', { class: 'st-chip', onclick: () => { snap(); target.adj = clone(lk.adj); changed({ props: true }); } }, lk.name)));
    // Hold to compare: shows the photo without any adjustments while pressed. Nothing is saved or added to Undo.
    let held = null;
    const show = () => { if (held) return; held = target.adj; target.adj = {}; endCompare = hide; cmp.classList.add('is-on'); draw(); };
    const hide = () => { if (!held) return; target.adj = held; held = null; endCompare = null; cmp.classList.remove('is-on'); draw(); };
    const cmp = h('button', { class: 'st-btn st-wide st-compare', type: 'button', 'aria-label': 'Hold to see the photo before your changes',
      onpointerdown: (e) => { e.preventDefault(); show(); }, onpointerup: hide, onpointerleave: hide, onpointercancel: hide, onblur: hide,
      onkeydown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); show(); } }, onkeyup: hide,
      oncontextmenu: (e) => e.preventDefault() }, 'Hold to compare with the original');
    return [
      cmp,
      sec('Looks', [looks]),
      sec('Light', [sl('exposure', 'Exposure'), sl('brightness', 'Brightness'), sl('contrast', 'Contrast'), sl('highlights', 'Highlights'), sl('shadows', 'Shadows'), sl('whites', 'Whites'), sl('blacks', 'Blacks')]),
      sec('Colour', [sl('warmth', 'Warmth'), sl('tint', 'Tint'), sl('vibrance', 'Vibrance'), sl('saturation', 'Saturation')]),
      sec('Detail and effects', [sl('clarity', 'Clarity'), sl('sharpen', 'Sharpen', 0, 100), sl('fade', 'Fade', 0, 100), sl('vignette', 'Vignette'), sl('grain', 'Grain', 0, 100), sl('blur', 'Blur', 0, 20),
        h('button', { class: 'st-link', onclick: () => { snap(); target.adj = {}; changed({ props: true }); } }, 'Reset all sliders')], false),
      h('p', { class: 'st-hint' }, 'Double-click a slider to set it back to 0.'),
    ];
  }
  function cropBlock(target, id) {
    target.crop = target.crop || { zoom: 1, x: 0.5, y: 0.5 };
    const c = target.crop;
    return sec('Crop and position', [
      slider('Zoom', c.zoom || 1, 1, 4, 0.01, setter(c, 'zoom', id)),
      slider('Left ↔ right', c.x == null ? 0.5 : c.x, 0, 1, 0.01, setter(c, 'x', id)),
      slider('Up ↕ down', c.y == null ? 0.5 : c.y, 0, 1, 0.01, setter(c, 'y', id)),
    ], false);
  }
  function aiBlock(getSrc, setSrc) {
    const on = S.data.ai && S.data.ai.on;
    const ta = h('textarea', { class: 'st-input st-area', rows: 3, placeholder: 'What should change? For example: warmer evening light, remove the bag on the table' });
    const msg = h('p', { class: 'st-hint' });
    const quick = ['Brighter, warm cafe light', 'Make it look like a 4K DSLR photo', 'Remove clutter in the background', 'Add soft Christmas lights behind', 'Make the cake look fresh and glossy'];
    const run = h('button', { class: 'st-btn st-btn--main st-wide', disabled: on ? null : true, onclick: async () => {
      const prompt = ta.value.trim();
      const src = getSrc();
      if (!prompt) return (msg.textContent = 'Write what should change first.');
      if (!src) return (msg.textContent = 'Choose a photo first.');
      run.disabled = true; msg.textContent = 'Editing with AI… this takes about 10 to 40 seconds.';
      try {
        const im = await R.loadImage(src);
        if (!im) throw new Error('The photo could not be read.');
        const k = Math.min(1, 2048 / Math.max(im.naturalWidth, im.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        const r = await api('POST', '/api/admin/studio/ai', { image: c.toDataURL('image/jpeg', 0.92), prompt });
        const blob = await (await fetch(r.image)).blob();
        const out = await R.loadImage(r.image);
        const q = new URLSearchParams({ name: `AI edit: ${prompt.slice(0, 60)}`, w: out ? out.naturalWidth : 0, h: out ? out.naturalHeight : 0, tags: 'ai' });
        const m = await api('POST', `/api/admin/studio/media?${q}`, blob, blob.type || 'image/png');
        S.data.media.unshift(m);
        setSrc(m.url);
        msg.textContent = 'Done. The new photo is in your photos, and Undo brings back the old one.';
        if (S.tab === 'photos') renderPanel();
      } catch (x) { msg.textContent = x.message; }
      run.disabled = !on;
    } }, 'Edit with AI');
    const cmsg = h('p', { class: 'st-hint' }, 'Free. Runs on this device, and the photo never leaves it. Best on one clear subject: a cake, a drink, a person.');
    const cutBtn = h('button', { class: 'st-btn st-btn--main st-wide', onclick: async () => {
      const src = getSrc();
      if (!src) return (cmsg.textContent = 'Choose a photo first.');
      if (!window.StudioCutout) return (cmsg.textContent = 'The background tool did not load. Please reload the page.');
      cutBtn.disabled = true;
      cmsg.textContent = 'Removing the background… the first time takes a little longer while the tool loads.';
      try {
        const im = await R.loadImage(src);
        if (!im) throw new Error('The photo could not be read.');
        const cv = await window.StudioCutout.cut(im);
        const blob = await new Promise((ok) => cv.toBlob(ok, 'image/png'));
        if (!blob) throw new Error('The cut-out could not be saved.');
        const q = new URLSearchParams({ name: 'No background', w: cv.width, h: cv.height, tags: 'cutout' });
        const m = await api('POST', `/api/admin/studio/media?${q}`, blob, 'image/png');
        S.data.media.unshift(m);
        setSrc(m.url);
        cmsg.textContent = 'Done. The cut-out is in your photos, and Undo brings back the old one.';
        if (S.tab === 'photos') renderPanel();
      } catch (x) { cmsg.textContent = x.message || 'That did not work. Please try again.'; }
      cutBtn.disabled = false;
    } }, 'Remove the background');
    return sec('AI tools', [
      h('p', { class: 'st-label' }, 'Remove the background'), cutBtn, cmsg,
      h('p', { class: 'st-label' }, 'Edit with words'),
      on ? null : h('p', { class: 'st-note' }, 'Editing a photo with words is off. Google charges for every AI photo edit (about $0.07 each) and has no free option, so it stays off unless you choose to pay.'),
      on ? h('div', { class: 'st-chips' }, quick.map((t) => h('button', { class: 'st-chip', onclick: () => { ta.value = t; } }, t))) : null,
      on ? ta : null, on ? run : null, on ? msg : null,
    ], false);
  }

  function renderProps() {
    const p = $('#st-props');
    if (!p || !S.doc) return;
    const l = selLayer();
    const set = selSet();
    let body;
    if (set.length > 1) body = setProps(set);
    else if (l) body = layerProps(l);
    else if (isReel() && S.clip >= 0 && S.doc.clips[S.clip]) body = clipProps(S.doc.clips[S.clip], S.clip);
    else body = pageProps();
    p.replaceChildren(sheetHead(set.length > 1 ? 'Block' : l ? 'Settings' : (isReel() && S.clip >= 0 ? `Clip ${S.clip + 1}` : 'Page'), 'props'), ...[].concat(body).filter(Boolean), h('div', { id: 'st-layers', class: 'st-layers' }));
    renderLayers();
    stepsSoon();
  }
  // A copy of a design in another size. Full-page photos and shapes fill the new page, full-width bands stay full
  // width, things near the top or bottom (headers, footers) keep their distance from that edge, the rest keeps its
  // place in the middle. Sizes of text and shapes follow the smaller of the two stretches, so nothing gets squashed.
  function resizedDoc(src, s) {
    const d = clone(src);
    const W = d.w, H = d.h, kx = s.w / W, ky = s.h / H, k = Math.min(kx, ky);
    for (const l of d.layers) {
      const full = l.w >= W * 0.9 && l.h >= H * 0.9 && !l.rot;
      if (full) { l.x = Math.round(l.x * kx); l.y = Math.round(l.y * ky); l.w = Math.round(l.w * kx); l.h = Math.round(l.h * ky); continue; }
      const band = l.w >= W * 0.9 && !l.rot && l.type !== 'text';
      const cy = l.y + l.h / 2;
      const top = l.group === 'header' || (l.group !== 'footer' && cy < H * 0.22);
      const bottom = l.group === 'footer' || (!top && cy > H * 0.78);
      const nw = band ? Math.round(l.w * kx) : Math.round(l.w * k);
      const nh = Math.round(l.h * k);
      const nx = band ? Math.round(l.x * kx) : Math.round((l.x + l.w / 2) * kx - nw / 2);
      let ny;
      if (top) ny = Math.round(l.y * k);
      else if (bottom) ny = Math.round(s.h - (H - (l.y + l.h)) * k - nh);
      else ny = Math.round(cy * ky - nh / 2);
      if (l.size) l.size = round(l.size * k, 1);
      if (l.pad) l.pad = round(l.pad * k, 1);
      if (l.strokeW) l.strokeW = round(l.strokeW * k, 1);
      if (l.dash) l.dash = round(l.dash * k, 1);
      if (l.radius && l.type !== 'image') l.radius = round(l.radius * k, 1);
      l.x = nx; l.y = ny; l.w = nw; l.h = nh;
    }
    d.w = s.w; d.h = s.h;
    return d;
  }
  // Saves copies of this design in the sizes ticked, as new designs in My designs.
  async function saveSizes(ids) {
    const base = ((S.meta.name || '').trim() || 'Untitled').replace(/ · [^·]+$/, '');
    const pg = progress('Making the other sizes');
    let n = 0;
    try {
      for (const id of ids) {
        const sz = TP.SIZES.find((x) => x.id === id);
        if (!sz) continue;
        pg.set(n / ids.length, `${sz.name}…`);
        const doc = resizedDoc(S.doc, sz);
        const v = await api('POST', '/api/admin/studio/designs', { name: `${base} · ${sz.name}`, kind: 'photo', cat: S.meta.cat || '', from: S.meta.from, doc });
        const r = await api('POST', `/api/admin/studio/designs/${v.id}/thumb`, await thumbBlob(doc), 'image/jpeg').catch(() => null);
        if (r) v.thumb = r.thumb;
        S.data.designs = [v].concat(S.data.designs);
        n++;
      }
      pg.done([h('h3', {}, `${n} size${n === 1 ? '' : 's'} saved`), h('p', {}, 'They are in My designs. Open each one to check the layout before you download it.')]);
      if (S.tab === 'mine') renderPanel();
    } catch (x) { pg.done(); flash(x.message, true); }
  }
  function pageProps() {
    const d = S.doc;
    const sizeOpts = [['', `${d.w} × ${d.h}`]].concat(TP.SIZES.filter((s) => !(s.w === d.w && s.h === d.h)).map((s) => [s.id, `${s.name} (${s.w} × ${s.h})`]));
    const resize = (id) => {
      const s = TP.SIZES.find((x) => x.id === id);
      if (!s) return;
      snap();
      const nd = resizedDoc(d, s);
      d.w = nd.w; d.h = nd.h; d.layers = nd.layers;
      fit();
      changed({ props: true, layers: true });
    };
    return [
      h('h3', { class: 'st-props-h' }, isReel() ? 'Reel' : 'Page'),
      sec('Size and colours', [
        isReel() ? h('p', { class: 'st-hint' }, '1080 × 1920 (9:16). Download as 1080p or 4K.') : select_('Size', '', sizeOpts, resize),
        select_('Colour theme', d.theme, Object.entries(R.THEMES).map(([k, t]) => [k, t.name]), (v) => { snap(); d.theme = v; changed({ props: true }); if (S.tab === 'brand') renderPanel(); }),
        colorCtl('Background', d.bg || '@bg', setter(d, 'bg', 'page')),
        colorCtl('Background blend to', d.bgGrad && d.bgGrad.c2, (v) => { snap('p:page:grad'); if (!v) delete d.bgGrad; else d.bgGrad = Object.assign({ angle: 160 }, d.bgGrad, { c2: v }); changed(); }, { none: true }),
        select_('Effect', d.fx || 'none', [['none', 'None'], ['snow', 'Snow'], ['sparkle', 'Sparkle'], ['lights', 'Warm lights'], ['confetti', 'Confetti']], setter(d, 'fx', 'page')),
        isReel() ? check('Fade to dark at the end', d.fadeOut, setter(d, 'fadeOut', 'page')) : null,
      ]),
      isReel() ? null : sec('Other sizes', (() => {
        const pick = new Set(['post45', 'square', 'story'].filter((id) => { const z = TP.SIZES.find((x) => x.id === id); return z && !(z.w === d.w && z.h === d.h); }));
        return [
          h('p', { class: 'st-hint' }, 'Make this design in more sizes at once. Each one is saved as its own design.'),
          h('div', { class: 'st-checks' }, TP.SIZES.filter((z) => !(z.w === d.w && z.h === d.h)).map((z) => h('label', { class: 'st-check' },
            h('input', { type: 'checkbox', checked: pick.has(z.id), onchange: (e) => { if (e.target.checked) pick.add(z.id); else pick.delete(z.id); } }), ` ${z.name}`))),
          h('button', { class: 'st-btn st-wide', onclick: () => (pick.size ? saveSizes([...pick]) : flash('Tick at least one size.', true)) }, 'Save in these sizes'),
        ];
      })(), false),
      isReel() ? sec('Length', [
        h('p', { class: 'st-hint' }, `${round(R.reelLength(d), 1)} seconds, ${d.clips.length} clip${d.clips.length === 1 ? '' : 's'}.`),
        h('button', { class: 'st-btn st-wide', onclick: fitTen }, 'Fit to 10 seconds'),
      ]) : null,
      h('p', { class: 'st-hint' }, 'Click something on the picture to change it. Double-click text to type.'),
    ];
  }
  function layerProps(l) {
    const id = l.id;
    const S_ = (k, o) => setter(l, k, id, o);
    const type = { image: 'Photo', text: 'Text', rect: 'Shape', ellipse: 'Shape', line: 'Line', logo: 'Logo', qr: 'QR code', icon: 'Icon', glass: 'Liquid glass' }[l.type] || 'Layer';
    const out = [h('h3', { class: 'st-props-h' }, type, l.group ? h('small', {}, ` · ${l.group}`) : null)];
    if (l.type === 'text' && l.own && S.doc.look) out.push(h('div', { class: 'st-row' }, h('span', { class: 'st-hint' }, 'Styled by hand.'), h('button', { class: 'st-link', onclick: () => { snap(); delete l.own; applyLook(l); changed({ props: true }); } }, "Use the reel's look")));
    if (l.gid && members(l.gid).length > 1) out.push(h('div', { class: 'st-row' }, h('span', { class: 'st-hint' }, 'Part of a block.'), h('button', { class: 'st-link', onclick: () => selectSet(members(l.gid).map((m) => m.id)) }, 'Choose the whole block')));
    out.push(h('button', { class: 'st-btn st-btn--s st-wide st-more' + (S.multi ? ' is-on' : ''), onclick: () => { S.multi = !S.multi; renderProps(); flash(S.multi ? 'Tap more items on the picture to add them. Tap Done choosing when ready.' : 'Choosing more is off.'); } }, S.multi ? 'Done choosing' : 'Choose more items'));
    if (isReel()) {
      // When it shows comes first in a reel, so it is easy to find. An item can belong to one shot (Phase 3): its
      // times are then seconds into that shot.
      const tm = R.clipTimes(S.doc);
      const ki = l.clip ? tm.findIndex((x) => x.c.id === l.clip) : -1;
      const tied = ki >= 0;
      const base = tied ? tm[ki].s : 0;
      const len = round(tied ? tm[ki].e - tm[ki].s : reelLen(), 2);
      const at = () => round(Math.max(0, Math.min((Number(S.t) || 0) - base, len)), 1);
      const say = () => (tied
        ? `On clip ${ki + 1} only, from ${round(l.t0 || 0, 1)} s ${l.t1 == null ? 'to the end of the shot' : `to ${round(l.t1, 1)} s`} into it. The shot is ${round(len, 1)} s long.`
        : `On the picture from ${round(l.t0 || 0, 1)} s ${l.t1 == null ? 'to the end' : `to ${round(l.t1, 1)} s`}. The reel is ${round(len, 1)} s long.`);
      const hint = h('p', { class: 'st-hint' }, say());
      // From 0 means from the start and Until the reel's (or shot's) length means to the end; both are stored as
      // "no time", so they keep working when clips get longer or shorter.
      const setT = (k, v, typing) => {
        v = Number(v);
        if (!isFinite(v)) return;
        snap(`p:${id}:${k}`);
        if (k === 't0') { v = Math.max(0, Math.min(len - 0.1, v)); if (v <= 0.001) delete l.t0; else l.t0 = round(v, 2); }
        else if (typing) { v = Math.max(Math.min(len, (l.t0 || 0) + 0.3), Math.min(len, v)); if (v >= len - 0.05) delete l.t1; else l.t1 = round(v, 2); }
        else { v = Math.max((l.t0 || 0) + 0.1, Math.min(len, v)); if (v >= len - 0.05) delete l.t1; else l.t1 = round(v, 2); }
        const a = l.t0 || 0;
        if (l.t1 != null && l.t1 < a + 0.2 && !(typing && k === 't1')) {
          if (k === 't0') { const n = a + 0.5; if (n >= len - 0.05) delete l.t1; else l.t1 = round(n, 2); }
          else { const n = l.t1 - 0.5; if (n <= 0.001) delete l.t0; else l.t0 = round(n, 2); }
        }
        hint.textContent = say();
        changed(typing ? { layers: true, timeline: true } : { props: true, timeline: true });
      };
      const done = () => renderProps();
      const unit = tied ? ' into the shot' : '';
      const scope = S.doc.clips.length ? h('div', { class: 'st-field' }, h('span', {}, 'Shows on'), h('div', { class: 'st-seg' },
        h('button', { class: 'st-chip' + (tied ? '' : ' is-on'), onclick: () => { if (tied) { snap(); untie(l); changed({ props: true, layers: true, timeline: true }); } } }, 'Whole reel'),
        h('button', { class: 'st-chip' + (tied ? ' is-on' : ''), onclick: () => { if (!tied) { snap(); tie(l); changed({ props: true, layers: true, timeline: true }); } } }, tied ? `Clip ${ki + 1} only` : 'This shot only'))) : null;
      out.push(sec('When it shows', [
        scope,
        hint,
        h('div', { class: 'st-row' }, num(`From (s${unit})`, l.t0 || 0, (v) => setT('t0', v, true), { step: 0.1, dec: 1, min: 0, max: len, done }), num(`Until (s${unit})`, l.t1 == null ? len : l.t1, (v) => setT('t1', v, true), { step: 0.1, dec: 1, min: 0, max: len, done })),
        h('button', { class: 'st-btn st-wide', onclick: () => setT('t0', at()) }, 'Start at the play line'),
        h('button', { class: 'st-btn st-wide', onclick: () => setT('t1', at()) }, 'End at the play line'),
        h('button', { class: 'st-link', onclick: () => { snap(); delete l.t0; delete l.t1; changed({ props: true, layers: true, timeline: true }); } }, tied ? 'Show it for the whole shot' : 'Show it the whole time'),
        select_('Comes in by', l.anim || 'fade', [['fade', 'Fading in'], ['rise', 'Rising up'], ['drop', 'Dropping down'], ['slide', 'Sliding in'], ['glide', 'Gliding in slowly'], ['pop', 'Popping'], ['zoom', 'Zooming'], ['type', 'Typing'], ['none', 'Just appearing']], S_('anim')),
        h('p', { class: 'st-hint' }, 'Move the play line under the video, then use the buttons. Press play to see it come in.'),
      ]));
    }
    if (l.type === 'text') {
      out.push(sec('Text', [
        h('textarea', { class: 'st-input st-area', rows: 3, value: l.text || '', oninput: (e) => S_('text')(e.target.value) }),
        select_('Font', l.font || '@body', [['@display', 'Marcellus (headings)'], ['@script', 'Allura (script)'], ['@body', 'Jost (body)'], ['@serif', 'Cormorant (serif)']].concat(R.FONTS.filter((f) => !Object.values(R.FONT_TOKENS).includes(f)).map((f) => [f, f])), S_('font')),
        h('div', { class: 'st-row' }, num('Size', l.size || 48, S_('size'), { min: 4, max: 1200 }), select_('Weight', l.weight || 400, [[300, 'Light'], [400, 'Regular'], [500, 'Medium'], [600, 'Semi-bold'], [700, 'Bold']], (v) => S_('weight')(Number(v)))),
        h('div', { class: 'st-seg' }, ['left', 'center', 'right'].map((a) => h('button', { class: 'st-segb' + ((l.align || 'left') === a ? ' is-on' : ''), onclick: () => S_('align', { props: true })(a) }, { left: 'Left', center: 'Centre', right: 'Right' }[a]))),
        h('div', { class: 'st-row' }, check('Italic', l.italic, S_('italic')), check('CAPITALS', l.upper, S_('upper'))),
        colorCtl('Colour', l.color || '@ink', S_('color')),
        slider('Letter spacing', l.ls || 0, -10, 80, 1, S_('ls')),
        slider('Line height', l.lh || 1.2, 0.7, 2.5, 0.05, S_('lh')),
      ]));
      out.push(sec('Background and outline', [
        colorCtl('Background', l.bg, S_('bg'), { none: true }),
        slider('Corner roundness', l.radius || 0, 0, 200, 1, S_('radius')),
        slider('Inner space', l.pad || 0, 0, 120, 1, S_('pad')),
        colorCtl('Outline', l.stroke, S_('stroke'), { none: true }),
        slider('Outline width', l.strokeW || 0, 0, 20, 0.5, S_('strokeW')),
        slider('Shadow', l.shadow || 0, 0, 100, 1, S_('shadow')),
        colorCtl('Colour blend to', l.grad && l.grad.c2, (v) => { snap(`p:${id}:grad`); if (!v) delete l.grad; else l.grad = Object.assign({ angle: 180 }, l.grad, { c2: v }); changed(); }, { none: true }),
      ], false));
    }
    if (l.type === 'image') {
      out.push(sec('Photo', [
        h('p', { class: 'st-hint' }, 'To swap the photo, click one in Photos on the left.'),
        h('button', { class: 'st-btn st-wide', onclick: () => setTab('photos') }, 'Choose a photo'),
        select_('Shape', l.mask || 'rect', [['rect', 'Rectangle'], ['circle', 'Circle'], ['arch', 'Arch'], ['pill', 'Pill']], S_('mask', { props: true })),
        (l.mask || 'rect') === 'rect' ? slider('Corner roundness', l.radius || 0, 0, 400, 1, S_('radius')) : null,
        select_('Fit', l.fit || 'cover', [['cover', 'Fill the frame'], ['contain', 'Show the whole photo']], S_('fit')),
        check('Flip left to right', l.flipX, S_('flipX')),
        colorCtl('Border', l.stroke, S_('stroke'), { none: true }),
        slider('Border width', l.strokeW || 0, 0, 40, 1, S_('strokeW')),
        slider('Shadow', l.shadow || 0, 0, 100, 1, S_('shadow')),
      ]));
      out.push(cropBlock(l, id));
      out.push(...adjustBlock(l, id));
      out.push(sec('Colour wash over the photo', [
        colorCtl('Colour', l.overlay && l.overlay.c, (v) => { snap(`p:${id}:ov`); if (!v) delete l.overlay; else l.overlay = Object.assign({ a: 0.4 }, l.overlay, { c: v }); changed({ props: true }); }, { none: true }),
        l.overlay ? slider('Strength', l.overlay.a == null ? 0.4 : l.overlay.a, 0, 1, 0.01, setter(l.overlay, 'a', id)) : null,
      ], false));
      out.push(aiBlock(() => resolve(l.src), (url) => { snap(); l.src = url; changed({ props: true }); }));
    }
    if (l.type === 'rect' || l.type === 'ellipse') {
      out.push(sec('Shape', [
        colorCtl('Fill', l.fill, S_('fill'), { none: true }),
        colorCtl('Fill blends to', l.grad && l.grad.c2, (v) => { snap(`p:${id}:grad`); if (!v) delete l.grad; else l.grad = Object.assign({ angle: 180 }, l.grad, { c2: v }); changed({ props: true }); }, { none: true }),
        l.grad ? slider('Blend direction', l.grad.angle || 180, 0, 360, 1, setter(l.grad, 'angle', id), '°') : null,
        l.type === 'rect' ? slider('Corner roundness', l.radius || 0, 0, 600, 1, S_('radius')) : null,
        colorCtl('Outline', l.stroke, S_('stroke'), { none: true }),
        slider('Outline width', l.strokeW || 0, 0, 40, 1, S_('strokeW')),
        slider('Dashes', l.dash || 0, 0, 60, 1, S_('dash')),
        slider('Shadow', l.shadow || 0, 0, 100, 1, S_('shadow')),
      ]));
    }
    if (l.type === 'glass') {
      out.push(sec('Liquid glass', [
        slider('Corner roundness', l.radius == null ? Math.round(l.h / 2) : l.radius, 0, Math.round(Math.min(l.w, l.h) / 2), 1, S_('radius')),
        slider('Bend at the edges', l.bend == null ? 50 : l.bend, 0, 100, 1, S_('bend')),
        slider('Frost', l.frost == null ? 50 : l.frost, 0, 100, 1, S_('frost')),
        colorCtl('Glass tint', l.tint || '#FBF6EE', S_('tint')),
        check('Plain glass (no bending)', l.plain, S_('plain')),
        h('p', { class: 'st-hint' }, 'Put text above the glass in Layers. Phones that cannot draw the bending show plain frosted glass instead.'),
      ]));
    }
    if (l.type === 'line') {
      out.push(sec('Line', [
        colorCtl('Colour', l.stroke || '@gold', S_('stroke')),
        slider('Thickness', l.strokeW || 3, 1, 40, 1, S_('strokeW')),
        slider('Dashes', l.dash || 0, 0, 60, 1, S_('dash')),
        select_('Ends', l.ends || '', [['', 'Plain'], ['diamond', 'Diamonds']], S_('ends')),
      ]));
    }
    if (l.type === 'logo') {
      out.push(sec('Logo', [
        select_('Logo', l.variant || 'mark', [['mark', 'Mark'], ['full', 'Full logo']], S_('variant')),
        colorCtl('Colour', l.color || '@gold', S_('color')),
        slider('Shadow', l.shadow || 0, 0, 100, 1, S_('shadow')),
      ]));
    }
    if (l.type === 'qr') {
      const keys = ['website', 'menu', 'app', 'instagram', 'tiktok', 'whatsapp', 'maps'];
      const cur = keys.find((k) => S.kit.links[k] === l.text) || 'custom';
      out.push(sec('QR code', [
        select_('Opens', cur, keys.map((k) => [k, k[0].toUpperCase() + k.slice(1)]).concat([['custom', 'Another link']]), (v) => { if (v === 'custom') return; snap(); l.text = S.kit.links[v]; l.link = S.kit.links[v]; changed({ props: true }); }),
        h('label', { class: 'st-field' }, h('span', {}, 'Link'), h('input', { class: 'st-input', value: l.text || '', onchange: (e) => { const v = e.target.value.trim(); if (!/^https:\/\//.test(v)) return flash('The link must start with https://', true); snap(); l.text = v; l.link = v; changed(); } })),
        colorCtl('Dots', l.dark || '@ink', S_('dark')),
        colorCtl('Background', l.light || '#ffffff', S_('light')),
        colorCtl('Frame', l.frame, S_('frame'), { none: true }),
      ]));
    }
    if (l.type === 'icon') {
      out.push(sec('Icon', [
        select_('Icon', l.name, R.ICON_NAMES.map((n) => [n, n]), S_('name')),
        colorCtl('Colour', l.color || '@accent', S_('color')),
        colorCtl('Circle behind', l.bg, S_('bg'), { none: true }),
        l.bg ? select_('Behind shape', l.bgShape || 'circle', [['circle', 'Circle'], ['square', 'Rounded square']], S_('bgShape')) : null,
      ]));
    }
    out.push(sec('Position', [
      h('div', { class: 'st-row' }, num('Left', l.x, S_('x')), num('Top', l.y, S_('y'))),
      h('div', { class: 'st-row' }, num('Width', l.w, S_('w'), { min: 4 }), l.type === 'line' ? null : num('Height', l.h, S_('h'), { min: 4 })),
      slider('Turn', l.rot || 0, -180, 180, 1, S_('rot'), '°'),
      slider('See-through', 100 - Math.round((l.opacity == null ? 1 : l.opacity) * 100), 0, 100, 1, (v) => S_('opacity')(round(1 - v / 100, 2)), '%'),
      h('div', { class: 'st-row' },
        h('button', { class: 'st-btn st-btn--s', onclick: () => { snap(); l.x = Math.round((S.doc.w - l.w) / 2); changed({ props: true }); } }, 'Centre across'),
        h('button', { class: 'st-btn st-btn--s', onclick: () => { snap(); l.y = Math.round((S.doc.h - boxH(l)) / 2); changed({ props: true }); } }, 'Centre up-down')),
    ], false));
    out.push(sec('Link (clickable in a PDF)', [
      h('input', { class: 'st-input', placeholder: 'https://', value: l.link || '', onchange: (e) => { const v = e.target.value.trim(); if (v && !/^(https:\/\/|mailto:|tel:)/.test(v)) return flash('A link starts with https://', true); setter(l, 'link', id)(v || null); } }),
      h('div', { class: 'st-chips' }, ['website', 'menu', 'instagram', 'tiktok', 'whatsapp'].map((k) => h('button', { class: 'st-chip', onclick: () => { setter(l, 'link', id, { props: true })(S.kit.links[k]); } }, k[0].toUpperCase() + k.slice(1)))),
    ], Boolean(l.link)));
    out.push(h('div', { class: 'st-acts' },
      h('button', { class: 'st-btn st-btn--s', onclick: () => duplicate(l) }, 'Duplicate'),
      h('button', { class: 'st-btn st-btn--s', onclick: () => arrange(l, 'front') }, 'To front'),
      h('button', { class: 'st-btn st-btn--s', onclick: () => arrange(l, 'back') }, 'To back'),
      h('button', { class: 'st-btn st-btn--s', onclick: () => setter(l, 'locked', id, { props: true })(l.locked ? null : true) }, l.locked ? 'Unlock' : 'Lock'),
      h('button', { class: 'st-btn st-btn--s st-btn--bad', onclick: () => removeLayer(l) }, 'Delete')));
    return out;
  }
  function clipProps(c, i) {
    const id = c.id || `clip${i}`;
    const med = c.type === 'video' ? S.data.media.find((m) => m.url === c.src) : null;
    const vlen = med && med.dur ? Number(med.dur) : 0;
    const kindName = c.type === 'video' ? 'video' : c.type === 'color' ? 'colour' : 'photo';
    const out = [h('h3', { class: 'st-props-h' }, c.role ? `${c.role === 'intro' ? 'Intro' : 'Outro'} (clip ${i + 1})` : `Clip ${i + 1}`, h('small', {}, ` · ${kindName}`))];
    if (c.type === 'color') out.push(sec('Colour', [colorCtl('Shot colour', c.fill || '@bg', (v) => { snap(`p:${id}:fill`); c.fill = v || '@bg'; changed(); }), colorCtl('Blend to', c.grad && c.grad.c2, (v) => { snap(`p:${id}:grad`); if (!v) delete c.grad; else c.grad = Object.assign({ angle: 160 }, c.grad, { c2: v }); changed(); })]));
    if (c.role) out.push(h('div', { class: 'st-row' },
      h('button', { class: 'st-btn st-btn--s', onclick: () => savePart(c.role, i) }, `Save as my ${c.role}`),
      h('button', { class: 'st-btn st-btn--s', onclick: () => { S.clip = i; setTab('templates'); } }, `Choose another ${c.role}`)));
    out.push(sec('Clip', [
      h('p', { class: 'st-hint' }, 'Press the button, then click a photo or video in Photos to put it in this clip.'),
      h('button', { class: 'st-btn st-wide', onclick: () => { S.swap = i; S.clip = i; setTab('photos'); } }, c.type === 'color' ? 'Use a photo or video for this shot' : 'Swap this clip\'s photo or video'),
      slider('Length', c.dur || 2, 0.5, vlen ? Math.max(0.5, round(vlen - (c.vstart || 0), 1)) : 10, 0.1, setter(c, 'dur', id, { timeline: true }), ' s'),
      c.type === 'color' ? null : select_('Camera move', c.motion || 'in', [['in', 'Slow zoom in'], ['out', 'Slow zoom out'], ['left', 'Pan left'], ['right', 'Pan right'], ['up', 'Pan up'], ['down', 'Pan down'], ['none', 'Still']], setter(c, 'motion', id)),
      i > 0 ? select_('Change into this clip', c.trans || 'fade', TRANS_LIST, (v) => { snap(); c.trans = v; changed({ props: true, timeline: true }); }) : null,
      i > 0 && (c.trans || 'fade') !== 'cut' ? slider('How long the change takes', Math.min(transMax(i), R.transDur(c)), 0.2, transMax(i), 0.1, (v) => { snap(`p:${id}:transDur`); c.transDur = round(v, 1); changed(); }, ' s') : null,
      i > 0 ? h('button', { class: 'st-btn st-btn--s st-wide', onclick: (e) => transPicker(i, document.querySelector(`.st-trans[data-i="${i}"]`) || e.currentTarget) }, 'See the changes and choose') : null,
      c.type === 'video' ? num('Start the video at (seconds)', c.vstart || 0, (v) => {
        snap(`p:${id}:vstart`);
        c.vstart = round(Math.max(0, vlen ? Math.min(vlen - 0.5, v) : v), 2);
        if (vlen && (Number(c.dur) || 2) > vlen - c.vstart) c.dur = round(Math.max(0.5, vlen - c.vstart), 2);
        changed({ timeline: true });
      }, { step: 0.1, dec: 1, min: 0, max: vlen ? round(vlen - 0.5, 1) : undefined, done: () => renderProps() }) : null,
      c.type === 'video' && vlen ? h('button', { class: 'st-btn st-btn--s st-wide', onclick: () => { snap(); c.dur = round(Math.max(0.5, vlen - (c.vstart || 0)), 2); c.motion = 'none'; changed({ props: true, timeline: true }); } }, `Use the whole video (${round(vlen - (c.vstart || 0), 1)} s)`) : null,
      c.type === 'video' ? h('button', { class: 'st-btn st-btn--s st-wide', title: 'Cuts this clip in two where the play line is, so each shot can get its own colour and sliders', onclick: () => splitClip(i) }, 'Split into two shots at the play line') : null,
      c.type === 'video' ? h('p', { class: 'st-hint' }, 'To fix the colour of one shot in a finished video: use the whole video, play to where a shot starts, press Split, then change that shot\'s sliders.') : null,
      h('div', { class: 'st-row' },
        h('button', { class: 'st-btn st-btn--s', disabled: i === 0 ? true : null, onclick: () => moveClip(i, -1) }, '‹ Earlier'),
        h('button', { class: 'st-btn st-btn--s', disabled: i === S.doc.clips.length - 1 ? true : null, onclick: () => moveClip(i, 1) }, 'Later ›')),
      h('div', { class: 'st-row' },
        h('button', { class: 'st-btn st-btn--s', onclick: () => duplicateClip(i) }, 'Duplicate'),
        h('button', { class: 'st-btn st-btn--s st-btn--bad', onclick: () => removeClip(i) }, 'Remove')),
    ]));
    if (c.type === 'color') return out;
    out.push(cropBlock(c, id));
    if (c.type === 'video') out.push(h('p', { class: 'st-hint' }, 'On videos, Exposure, Contrast, Saturation, Warmth, Blur and Fade apply.'));
    out.push(...adjustBlock(c, id));
    if (c.type !== 'video') out.push(aiBlock(() => resolve(c.src), (url) => { snap(); c.src = url; changed({ props: true, timeline: true }); }));
    return out;
  }
  // Cuts a video clip in two at the play line: both halves play on from the same video, with a straight cut between.
  function splitClip(i) {
    closePop();
    const c = S.doc.clips[i];
    const tm = R.clipTimes(S.doc)[i];
    const at = round(S.t - tm.s, 2);
    if (!(at > 0.3 && at < (Number(c.dur) || 2) - 0.3)) return flash('Move the play line inside this clip first (not right at its start or end).', true);
    S.swap = -1;
    snap();
    const b = Object.assign(clone(c), { id: uid('c'), vstart: round((c.vstart || 0) + at, 2), dur: round((Number(c.dur) || 2) - at, 2), trans: 'cut', motion: 'none' });
    c.dur = at;
    S.doc.clips.splice(i + 1, 0, b);
    // Items of this shot go to the half they start in.
    for (const l of S.doc.layers) {
      if (l.clip !== c.id || !((l.t0 || 0) >= at - 0.001)) continue;
      l.clip = b.id;
      const t0 = (l.t0 || 0) - at;
      if (t0 > 0.001) l.t0 = round(t0, 2); else delete l.t0;
      if (l.t1 != null) { const t1 = l.t1 - at; if (t1 >= b.dur - 0.05) delete l.t1; else l.t1 = round(t1, 2); }
    }
    S.clip = i + 1;
    changed({ props: true, timeline: true });
    flash('Split. The second shot is selected: its sliders change only that shot.');
  }
  function moveClip(i, d) { closePop(); S.swap = -1; snap(); const cs = S.doc.clips; const [c] = cs.splice(i, 1); cs.splice(i + d, 0, c); S.clip = i + d; changed({ props: true, timeline: true }); }
  function removeClip(i) {
    closePop(); S.swap = -1; snap();
    const [c] = S.doc.clips.splice(i, 1);
    const n = S.doc.layers.length;
    S.doc.layers = S.doc.layers.filter((l) => !(c && l.clip === c.id));
    if (S.sel && !layer(S.sel)) S.sel = null;
    S.clip = -1;
    changed({ props: true, timeline: true, layers: n !== S.doc.layers.length });
    if (n !== S.doc.layers.length) flash(`Removed the clip and the ${n - S.doc.layers.length === 1 ? 'item' : `${n - S.doc.layers.length} items`} on it. Undo brings them back.`);
  }
  // A copy of a clip, with copies of the items that belong to it.
  function duplicateClip(i) {
    closePop(); S.swap = -1; snap();
    const c = S.doc.clips[i];
    const nc = Object.assign(clone(c), { id: uid('c') });
    delete nc.role;
    const at = c.role === 'outro' ? i : i + 1;
    S.doc.clips.splice(at, 0, nc);
    const copies = S.doc.layers.filter((l) => l.clip === c.id).map((l) => Object.assign(clone(l), { id: uid(), clip: nc.id }));
    S.doc.layers.push(...copies);
    S.clip = at;
    changed({ props: true, timeline: true, layers: copies.length > 0 });
  }
  function fitTen() {
    closePop();
    const cs = S.doc.clips;
    if (!cs.length) return;
    snap();
    const total = R.reelLength(S.doc);
    const r20 = (v) => Math.round(v * 20) / 20;
    let acc = 0;
    cs.forEach((c, k) => {
      const d = Math.max(0.3, Number(c.dur) || 2);
      c.dur = k === cs.length - 1 ? Math.max(0.3, round(10 - acc, 2)) : Math.max(0.3, round(d * 10 / total, 2));
      acc += c.dur;
    });
    const len = R.reelLength(S.doc);
    const durs = new Map(cs.map((c) => [c.id, Number(c.dur)]));
    for (const l of S.doc.layers) {
      if (l.clip && durs.has(l.clip)) {
        const d = durs.get(l.clip);
        if (l.t0 != null) { const v = r20(l.t0 * len / total); if (v <= 0 || v >= d - 0.1) delete l.t0; else l.t0 = v; }
        if (l.t1 != null) { const v = r20(l.t1 * len / total); if (v >= d - 0.05) delete l.t1; else l.t1 = Math.max((l.t0 || 0) + 0.3, v); }
        continue;
      }
      if (l.t0 != null) { const v = r20(l.t0 * len / total); if (v <= 0) delete l.t0; else l.t0 = v; }
      if (l.t1 != null) { const v = r20(l.t1 * len / total); if (v >= len - 0.05) delete l.t1; else l.t1 = Math.max((l.t0 || 0) + 0.3, v); }
    }
    clearTimeout(fitTimer); fitTimer = 0;
    S.lastLen = len;
    S.lastTimes = plainTimes(R.clipTimes(S.doc));
    if (S.t > len) S.t = len;
    changed({ props: true, timeline: true, layers: true });
  }

  /* ---------- layers list ---------- */
  function layerWhen(l) {
    if (l.clip) {
      const k = S.doc.clips.findIndex((c) => c.id === l.clip);
      return `Clip ${k + 1} · ${round(l.t0 || 0, 1)} s to ${l.t1 == null ? 'end of shot' : `${round(l.t1, 1)} s`}`;
    }
    return `${round(l.t0 || 0, 1)} s to ${l.t1 == null ? 'end' : `${round(l.t1, 1)} s`}`;
  }
  const layerName = (l) => {
    if (l.name) return l.name;
    if (l.type === 'text') return `“${String(R.fillText(l.text, S.kit)).slice(0, 26)}”`;
    return { image: 'Photo', rect: 'Box', ellipse: 'Circle', line: 'Line', logo: 'Logo', qr: 'QR code', icon: `Icon: ${l.name || ''}` }[l.type] || l.type;
  };
  function renderLayers() {
    const box = $('#st-layers');
    if (!box || !S.doc) return;
    const ls = (S.doc.layers || []).slice().reverse();
    // Blocks (gid) show as one folded row with their parts inside.
    const seen = new Set();
    const rows = [];
    const frame = ls.filter((l) => l.part === 'frame');
    for (const l of ls) {
      if (l.part === 'frame') {
        if (seen.has('frame')) continue;
        seen.add('frame');
        rows.push(h('details', { class: 'st-layer-block', open: frame.some((m) => m.id === S.sel) ? true : null },
          h('summary', {}, h('span', { class: 'st-layer-name' }, 'Frame', h('small', {}, `${frame.length} parts`), h('button', { class: 'st-link', onclick: (e) => { e.preventDefault(); removeFrame(); } }, 'Remove'))),
          frame.map(row)));
        continue;
      }
      if (l.gid && members(l.gid).length > 1) {
        if (seen.has(l.gid)) continue;
        seen.add(l.gid);
        const ms = members(l.gid).slice().reverse();
        const on = S.sels.length && ms.every((m) => S.sels.includes(m.id));
        rows.push(h('details', { class: 'st-layer-block' + (on ? ' is-on' : ''), open: ms.some((m) => m.id === S.sel) ? true : null },
          h('summary', {}, h('button', { class: 'st-layer-name', onclick: (e) => { e.preventDefault(); selectSet(ms.map((m) => m.id)); } }, `Block: ${ms[0].group || layerName(ms[ms.length - 1])}`, h('small', {}, `${ms.length} parts`), isReel() ? h('small', { class: 'st-layer-t' }, layerWhen(ms[0])) : null)),
          ms.map(row)));
      } else rows.push(row(l));
    }
    box.replaceChildren(
      h('h3', { class: 'st-props-h' }, `Layers (${ls.length})`),
      h('div', { class: 'st-layer-list' }, rows));
    function row(l) {
      return h('div', { class: 'st-layer' + (l.id === S.sel ? ' is-on' : '') + (l.hidden ? ' is-hidden' : '') },
        h('button', { class: 'st-layer-name', onclick: () => select(l.id) }, layerName(l), l.group ? h('small', {}, l.group) : null, isReel() ? h('small', { class: 'st-layer-t' }, layerWhen(l)) : null),
        h('button', { class: 'st-mini', title: l.hidden ? 'Show' : 'Hide', 'aria-label': l.hidden ? 'Show' : 'Hide', onclick: () => { snap(); l.hidden = !l.hidden || undefined; changed({ layers: true }); } }, l.hidden ? '◌' : '◉'),
        h('button', { class: 'st-mini', title: 'Move up', 'aria-label': 'Move up', onclick: () => arrange(l, 'up') }, '▲'),
        h('button', { class: 'st-mini', title: 'Move down', 'aria-label': 'Move down', onclick: () => arrange(l, 'down') }, '▼'));
    }
  }

  /* ---------- reel timeline and playback ---------- */
  const audioEl = new Audio();
  audioEl.preload = 'auto';
  let playT0 = 0, playFrom = 0;
  function togglePlay() { if (S.playing) stop(); else play(); }
  function play() {
    if (!isReel() || !S.doc.clips.length) return;
    musicStop();
    const len = R.reelLength(S.doc);
    const last = Math.max(0, len - 1 / 30);
    if (S.t >= last - 0.02) S.t = 0;
    const loopNow = () => (S.loopOf ? (viewSteps() && stepId() === S.loopOf ? stepRange(S.loopOf) : null) : S.loop);
    const lp0 = loopNow();
    if (lp0 && (S.t < lp0.a || S.t >= lp0.b - 0.05)) S.t = lp0.a;
    S.playing = true;
    stepPlayUi();
    playT0 = performance.now(); playFrom = S.t;
    let audioKey = '';
    const audioSync = (force) => {
      const a = S.doc.audio;
      const key = a && a.src ? `${a.src}|${Number(a.start) || 0}` : '';
      if (!force && key === audioKey) return;
      audioKey = key;
      if (!key) { audioEl.pause(); return; }
      if (audioEl.src.indexOf(a.src) < 0) audioEl.src = a.src;
      musicGain(R.reelLength(S.doc));
      audioEl.currentTime = (Number(a.start) || 0) + S.t;
      audioEl.play().catch(() => {});
    };
    audioSync(true);
    const tick = () => {
      if (!S.playing) return;
      S.t = playFrom + (performance.now() - playT0) / 1000;
      const lp = loopNow();
      const lastNow = Math.max(0, R.reelLength(S.doc) - 1 / 30);
      if (lp && (S.t >= lp.b || S.t < lp.a - 0.3)) {
        // Step preview: play the step's part again from its start (the part as it is now, after any change).
        S.t = playFrom = lp.a; playT0 = performance.now();
        audioSync(true);
      }
      if (S.t >= lastNow) { S.t = lastNow; stop(); return; }
      audioSync(false);
      musicGain(R.reelLength(S.doc));
      R.syncVideos(S.doc, S.t, true, resolve);
      draw();
      timeUi();
      requestAnimationFrame(tick);
    };
    renderTimeline();
    requestAnimationFrame(tick);
  }
  // Music plays through Web Audio when it can, so 150% is louder than 100% and the last 1.2 s fade out, as in the MP4.
  let actx = null, gainNode = null;
  function musicGain(len) {
    const a = S.doc.audio;
    const vol = Math.max(0, a && a.vol != null ? Number(a.vol) : 1);
    const fade = S.t > len - 1.2 ? Math.max(0, (len - S.t) / 1.2) : 1;
    try {
      if (!actx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) { actx = new AC(); gainNode = actx.createGain(); actx.createMediaElementSource(audioEl).connect(gainNode); gainNode.connect(actx.destination); }
      }
      if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
    } catch { actx = null; gainNode = null; }
    if (gainNode) { audioEl.volume = 1; gainNode.gain.value = vol * fade; }
    else audioEl.volume = Math.max(0, Math.min(1, vol * fade));
  }
  function stop() {
    S.loop = null; S.loopOf = null;
    if (!S.playing) return;
    S.playing = false;
    stepPlayUi();
    audioEl.pause();
    if (S.doc) R.syncVideos(S.doc, S.t, false, resolve);
    renderTimeline();
    draw();
  }
  function timeUi() {
    const len = R.reelLength(S.doc);
    const t = $('#st-time'), sc = $('#st-scrub'), ph = $('#st-head');
    if (t) t.textContent = `${S.t.toFixed(1)} / ${len.toFixed(1)} s`;
    if (sc) sc.value = S.t;
    const st = $('#st-step-time'), ss = $('#st-step-scrub');
    if (st) st.textContent = `${S.t.toFixed(1)} / ${len.toFixed(1)} s`;
    if (ss) { if (Math.abs(Number(ss.max) - len) > 1e-6) ss.max = len; ss.value = S.t; }
    if (ph) {
      const els = document.querySelectorAll('#st-timeline .st-clip');
      const tm = R.clipTimes(S.doc);
      let x = null;
      if (els.length && els.length === tm.length) {
        let i = tm.findIndex((c) => S.t >= c.s && S.t < c.e);
        if (i < 0) i = S.t <= 0 ? 0 : tm.length - 1;
        const el = els[i], c = tm[i];
        x = el.offsetLeft + Math.max(0, Math.min(1, (S.t - c.s) / Math.max(0.001, c.e - c.s))) * el.offsetWidth;
      }
      ph.style.left = x == null ? `${(S.t / len) * 100}%` : `${x}px`;
    }
    placeChips();
  }
  // The round buttons for the change between two shots sit on the gap between the clips; item bars sit under the
  // clips at their times.
  function placeChips() {
    const els = document.querySelectorAll('#st-timeline .st-clip');
    document.querySelectorAll('#st-timeline .st-trans').forEach((b) => {
      const el = els[Number(b.dataset.i)];
      if (el) b.style.left = `${el.offsetLeft - 1.5}px`;
    });
    if (!els.length) return;
    document.querySelectorAll('#st-lane .st-bar').forEach((b) => {
      const l = layer(b.dataset.layer);
      const w = l && absWin(l);
      if (!w) { b.style.display = 'none'; return; }
      const x0 = xAt(w.a), x1 = xAt(w.b);
      b.style.display = '';
      b.style.left = `${x0}px`;
      b.style.width = `${Math.max(14, x1 - x0)}px`;
    });
  }
  // Reel time to a position under the clip strip and back (the clips have gaps and a smallest width, so the scale is
  // not quite even).
  function xAt(t) {
    const els = document.querySelectorAll('#st-timeline .st-clip');
    const tm = R.clipTimes(S.doc);
    if (!els.length || els.length !== tm.length) return 0;
    if (t >= tm[tm.length - 1].e) { const el = els[els.length - 1]; return el.offsetLeft + el.offsetWidth; }
    const i = R.shotAt(S.doc, t, tm), el = els[i], c = tm[i];
    return el.offsetLeft + Math.max(0, Math.min(1, (t - c.s) / Math.max(0.001, c.e - c.s))) * el.offsetWidth;
  }
  function tAt(clientX) {
    const els = [...document.querySelectorAll('#st-timeline .st-clip')];
    const tm = R.clipTimes(S.doc);
    if (!els.length || els.length !== tm.length) return 0;
    for (let i = 0; i < els.length; i++) {
      const r = els[i].getBoundingClientRect();
      if (clientX < r.left) return tm[i].s;
      if (clientX <= r.right) return tm[i].s + (clientX - r.left) / Math.max(1, r.width) * (tm[i].e - tm[i].s);
    }
    return tm[tm.length - 1].e;
  }
  // A bar for every item under the clips (Phase 3): drag it to move when it shows, drag an end to trim, tap to choose.
  // Items that belong to one shot are drawn inside that shot and stay inside it.
  function itemsLane() {
    const d = S.doc;
    const rows = [];
    const bars = d.layers.map((l) => {
      const w = l.part === 'frame' ? null : absWin(l);
      if (!w) return null;
      let r = rows.findIndex((end) => end <= w.a + 0.01);
      if (r < 0) { rows.push(w.b); r = rows.length - 1; } else rows[r] = w.b;
      return h('div', { class: 'st-bar' + (l.id === S.sel ? ' is-on' : '') + (l.clip ? ' is-shot' : '') + (l.hidden ? ' is-hid' : ''), 'data-layer': l.id, style: { top: `calc(${r} * var(--bar-h))` }, title: `${layerName(l)}: ${layerWhen(l)}. Drag to move, drag an end to trim.`, onpointerdown: (e) => barDown(e, l) },
        h('span', { class: 'st-bar-e', 'data-edge': 'l' }), h('span', { class: 'st-bar-n' }, layerName(l)), h('span', { class: 'st-bar-e', 'data-edge': 'r' }));
    });
    const loose = d.layers.some((l) => !l.clip && (l.t0 != null || l.t1 != null) && !l.group);
    return [
      h('div', { class: 'st-lane-hd' }, h('span', {}, 'Items'),
        loose ? h('button', { class: 'st-link', title: 'Each item with its own times goes to the shot under its middle, so it travels with that shot', onclick: tieAll }, 'Tie items to their shots') : null),
      h('div', { id: 'st-lane', class: 'st-lane', style: { height: `calc(${Math.min(4, Math.max(1, rows.length))} * var(--bar-h) + 2px)`, '--rows': rows.length } },
        h('div', { class: 'st-lane-in', style: { height: `calc(${Math.max(1, rows.length)} * var(--bar-h))` } }, bars)),
    ];
  }
  function tieAll() {
    snap();
    let n = 0;
    for (const l of S.doc.layers) if (!l.clip && (l.t0 != null || l.t1 != null) && !l.group) { tie(l); n++; }
    changed({ props: true, layers: true, timeline: true });
    flash(n === 1 ? '1 item now travels with its shot.' : `${n} items now travel with their shots.`);
  }
  function barDown(e, l) {
    if (e.button) return;
    e.preventDefault();
    const bar = e.currentTarget;
    const edge = (e.target.dataset && e.target.dataset.edge) || '';
    const x0 = e.clientX, from = tAt(x0);
    const tm = R.clipTimes(S.doc), len = R.reelLength(S.doc);
    const ki = l.clip ? tm.findIndex((x) => x.c.id === l.clip) : -1;
    const span = ki >= 0 ? tm[ki].e - tm[ki].s : len;
    const o0 = l.t0 == null ? 0 : Number(l.t0), o1 = l.t1 == null ? span : Number(l.t1), open = l.t1 == null;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    let started = false;
    try { bar.setPointerCapture(e.pointerId); } catch (x) { /* no capture */ }
    const mv = (ev) => {
      if (!started) { if (Math.abs(ev.clientX - x0) < 5) return; started = true; snap(); stop(); }
      const dt = tAt(ev.clientX) - from;
      let a = o0, b = o1;
      if (edge === 'l') a = clamp(o0 + dt, 0, o1 - 0.3);
      else if (edge === 'r') b = clamp(o1 + dt, o0 + 0.3, span);
      else if (open) a = clamp(o0 + dt, 0, span - 0.3);
      else { const wd = o1 - o0; a = clamp(o0 + dt, 0, Math.max(0, span - wd)); b = a + wd; }
      if (a > 0.001) l.t0 = round(a, 2); else delete l.t0;
      if (edge === 'r' || (!open && edge !== 'l') || (!open && edge === 'l')) { if (b >= span - 0.05) delete l.t1; else l.t1 = round(b, 2); }
      placeChips(); draw();
    };
    const up = () => {
      bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up);
      if (!started) { select(l.id); return; }
      S.dirty = true;
      changed({ props: S.sel === l.id, layers: true, timeline: true });
    };
    bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
  }
  /* ---------- Round 2: free music library ---------- */
  // Search a free library (Openverse) for music a business may use: CC0, public domain or CC BY (credit needed, which
  // the studio writes). One tap plays a short preview; "Use this" keeps the track in the studio and puts it on the reel.
  const MOODS = [['upbeat', 'Upbeat'], ['lofi', 'Lo-fi chill'], ['acoustic', 'Acoustic cafe'], ['christmas', 'Christmas'], ['cinematic', 'Cinematic'], ['jazz', 'Jazz cafe'], ['piano', 'Calm piano'], ['pop', 'Pop dance']];
  var M = { q: '', mood: '', results: null, busy: false, err: '', playing: '', audio: null, keeping: '', durs: {} };
  function musicStop() { if (!M) return; if (M.audio) { M.audio.pause(); M.audio = null; } if (M.playing) { M.playing = ''; stepsSoon(); } }
  function musicPlay(id, src, from, secs) {
    const was = M.playing;
    musicStop();
    if (was === id) return;
    if (S.playing) stop();
    const a = new Audio(src);
    a.preload = 'auto';
    M.audio = a; M.playing = id;
    a.addEventListener('loadedmetadata', () => { if (from) a.currentTime = Math.min(from, Math.max(0, a.duration - 1)); });
    a.addEventListener('timeupdate', () => { if (secs && a.currentTime >= (from || 0) + secs) musicStop(); });
    a.addEventListener('ended', musicStop);
    a.addEventListener('error', () => { if (M.audio === a) { musicStop(); flash('That track could not be played. Please try another.', true); } });
    a.play().catch(() => {});
    stepsSoon();
  }
  async function musicSearch(q, mood) {
    M.q = q || ''; M.mood = mood || ''; M.busy = true; M.err = ''; stepsSoon();
    try {
      const r = await api('GET', `/api/admin/studio/music/search?${new URLSearchParams({ q: M.q, mood: M.mood })}`);
      M.results = r.results || [];
    } catch (e) { M.err = e.message; M.results = null; }
    M.busy = false; stepsSoon();
  }
  async function musicKeep(t) {
    if (M.keeping) return;
    M.keeping = t.id; stepsSoon();
    try {
      const m = await api('POST', `/api/admin/studio/music/keep/${encodeURIComponent(t.id)}`);
      if (!S.data.media.some((x) => x.id === m.id)) S.data.media.unshift(m);
      musicStop();
      setMusic(m);
    } catch (e) { flash(e.message, true); }
    M.keeping = ''; stepsSoon();
  }
  function musicLibrary() {
    const row = (t) => h('div', { class: 'st-track' },
      h('button', { class: 'st-track-play', 'aria-label': M.playing === t.id ? 'Stop' : `Listen to ${t.title}`, onclick: () => musicPlay(t.id, `/api/admin/studio/music/preview/${encodeURIComponent(t.id)}`, Math.min(30, Math.max(0, t.dur / 3)), 12) }, M.playing === t.id ? '■' : '▶'),
      h('div', { class: 'st-track-txt' }, h('b', {}, t.title), h('small', {}, `${t.by} · ${fmtDur(t.dur)}`), h('span', { class: 'st-lic st-lic--' + t.lic }, t.licName)),
      h('button', { class: 'st-btn st-btn--s', disabled: Boolean(M.keeping), onclick: () => musicKeep(t) }, M.keeping === t.id ? 'Adding…' : 'Use this'));
    const go = () => { const v = ($('#st-music-q') || {}).value || ''; if (v.trim()) musicSearch(v.trim(), ''); };
    return h('div', { class: 'st-musiclib' },
      H2('Free music library'),
      h('div', { class: 'st-row st-row--own' },
        h('input', { id: 'st-music-q', class: 'st-input', type: 'search', placeholder: 'Search, for example: happy guitar', value: M.mood ? '' : M.q, maxlength: 60, 'aria-label': 'Search music', onkeydown: (e) => { if (e.key === 'Enter') go(); } }),
        h('button', { class: 'st-btn st-btn--s', onclick: go }, 'Search')),
      h('p', { class: 'st-hint' }, 'Common reel music:'),
      h('div', { class: 'st-chips' }, MOODS.map(([v, n]) => h('button', { class: 'st-chip' + (M.mood === v ? ' is-on' : ''), onclick: () => musicSearch('', v) }, n))),
      M.busy ? h('p', { class: 'st-hint' }, 'Looking…')
        : M.err ? h('p', { class: 'st-hint st-hint--bad' }, M.err)
          : M.results ? (M.results.length ? h('div', { class: 'st-tracks' }, M.results.map(row)) : h('p', { class: 'st-hint' }, 'Nothing found. Try other words or a mood above.'))
            : null,
      h('p', { class: 'st-hint st-hint--small' }, 'Only music marked free for business use is shown (CC0, public domain or CC BY). Tracks marked CC BY need a credit, which the studio writes for you in Check. Current hit songs are not free to use, so they are not here.'));
  }
  const fmtDur = (s) => { s = Math.round(Number(s) || 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  // Length of the reel's song, read once from the file.
  function songDur(src) {
    if (M.durs[src] != null) return M.durs[src];
    M.durs[src] = 0;
    const a = new Audio();
    a.preload = 'metadata';
    a.addEventListener('loadedmetadata', () => { M.durs[src] = a.duration || 0; if (viewSteps()) stepsSoon(); });
    a.src = resolve(src) || src;
    return 0;
  }
  // Which part of the song plays under the reel.
  function musicWindow() {
    const d = S.doc;
    if (!d.audio || !d.audio.src) return null;
    const len = Math.max(1, round(reelLen(), 1));
    const dur = songDur(d.audio.src);
    const max = Math.max(0, Math.floor((dur || 600) - len));
    const st = Math.min(d.audio.start || 0, max || 600);
    return h('div', { class: 'st-musicwin' },
      H2(`Which ${len} seconds of the song?`),
      slider('Start at', round(st, 1), 0, max || 600, 0.5, (v) => { snap('music:start'); S.doc.audio.start = v; changed(); }, ' s'),
      h('button', { class: 'st-btn st-btn--s', onclick: () => musicPlay('win', resolve(d.audio.src) || d.audio.src, S.doc.audio.start || 0, len) }, M.playing === 'win' ? '■ Stop' : `▶ Listen to these ${len} seconds`),
      d.audio.credit ? h('p', { class: 'st-hint st-hint--small' }, `Credit needed: ${d.audio.credit}`) : null);
  }
  // Music settings, in the timeline and in the Music step.
  function musicCtl() {
    const d = S.doc;
    return (
      d.audio && d.audio.src
        ? [h('span', {}, `♪ ${d.audio.name || 'Music'}`),
          slider('Volume', Math.round((d.audio.vol == null ? 1 : d.audio.vol) * 100), 0, 150, 1, (v) => { snap('music:vol'); S.doc.audio.vol = v / 100; if (S.playing) musicGain(R.reelLength(S.doc)); changed(); }, '%'),
          viewSteps() ? null : num('Start the song at (s)', d.audio.start || 0, (v) => { snap('music:start'); S.doc.audio.start = Math.max(0, v); changed(); }, { step: 0.5, dec: 1, min: 0 }),
          h('button', { class: 'st-link st-link--bad', onclick: () => { snap(); S.doc.audio = null; stop(); changed({ timeline: true }); } }, 'Remove music')]
        : h('span', { class: 'st-hint' }, viewSteps() ? 'No music yet. Search the free library below, or upload an MP3 or M4A.' : 'Music: upload an MP3 or M4A in Photos, then click it. Use music you have the right to use.'));
  }
  function renderTimeline() {
    const tl = $('#st-timeline');
    if (!tl) return;
    if (!isReel()) { tl.hidden = true; tl.replaceChildren(); return; }
    tl.hidden = false;
    const d = S.doc, len = R.reelLength(d);
    const seek = (t) => { S.t = Math.max(0, Math.min(len, t)); R.seekReel(d, S.t, resolve).then(draw); draw(); timeUi(); };
    const strip = h('div', { class: 'st-strip' },
      d.clips.map((c, i) => {
        const bg = c.type === 'image' && resolve(c.src) ? { backgroundImage: `url("${thumbFor(resolve(c.src))}")` } : c.type === 'color' ? { background: R.color(c.fill || '@bg', d) } : {};
        return h('button', { class: 'st-clip' + (i === S.clip ? ' is-on' : ''), style: Object.assign({ flex: `${Number(c.dur) || 2} 1 0` }, bg), title: `Clip ${i + 1}`, onclick: () => { if (S.swap !== i) S.swap = -1; S.clip = i; S.sel = null; seek(R.clipTimes(d)[i].s + 0.05); renderProps(); renderTimeline(); sheet('props'); } },
          h('span', {}, c.role ? `${c.role === 'intro' ? 'Intro' : 'Outro'} · ` : '', c.type === 'video' ? '▶ ' : '', `${round(c.dur, 1)} s`));
      }),
      d.clips.map((c, i) => i > 0 ? h('button', { class: 'st-trans' + (S.pop === i ? ' is-on' : ''), 'data-i': i, title: `Change into clip ${i + 1}: ${transName(c.trans)}. Click to choose.`, 'aria-label': `Change between clip ${i} and clip ${i + 1}: ${transName(c.trans)}`, onclick: (e) => { e.stopPropagation(); transPicker(i, e.currentTarget); } }, TRANS_ICON[c.trans || 'fade'] || '◇') : null),
      h('div', { id: 'st-head', class: 'st-head' }));
    tl.replaceChildren(
      h('div', { class: 'st-tl-bar' },
        h('button', { class: 'st-play', 'aria-label': S.playing ? 'Pause' : 'Play', onclick: togglePlay }, S.playing ? '❚❚' : '▶'),
        h('span', { id: 'st-time', class: 'st-time' }),
        h('input', { id: 'st-scrub', class: 'st-scrub', type: 'range', min: 0, max: len, step: 0.01, value: S.t, 'aria-label': 'Time', oninput: (e) => { stop(); seek(Number(e.target.value)); } }),
        h('button', { class: 'st-btn st-btn--s', onclick: fitTen }, 'Fit to 10 s'),
        h('button', { class: 'st-btn st-btn--s', onclick: () => { S.swap = -1; S.clip = -1; S.sel = null; setTab('photos'); renderProps(); renderTimeline(); } }, '+ Add photos or videos')),
      d.clips.length ? strip : h('p', { class: 'st-hint st-tl-empty' }, 'No clips yet. Open Photos and click photos or videos to add them.'),
      d.clips.length && d.layers.some((l) => l.part !== 'frame') ? h('div', { class: 'st-lane-wrap' }, itemsLane()) : '',
      h('div', { class: 'st-tl-music' }, musicCtl()),
    );
    timeUi();
    stepsSoon();
  }

  /* ---------- the change between two shots (Phase 2) ---------- */
  const TRANS_LIST = [['fade', 'Soft fade'], ['slide', 'Slide across'], ['slideup', 'Slide up'], ['zoom', 'Zoom through'], ['wipe', 'Gold wipe'], ['flash', 'Bright flash'], ['cut', 'Straight cut']];
  const TRANS_ICON = { fade: '◐', slide: '⇢', slideup: '⇡', zoom: '⊕', wipe: '▌', flash: '✦', cut: '│' };
  const transName = (v) => (TRANS_LIST.find((x) => x[0] === (v || 'fade')) || TRANS_LIST[0])[1];
  // The longest change allowed into clip i: half of the shorter of the two clips, at most 1.5 s.
  const transMax = (i) => { const cs = S.doc.clips, d = (c) => Math.max(0.3, Number(c.dur) || 2); return round(Math.max(0.2, Math.min(1.5, d(cs[i]) / 2, d(cs[i - 1]) / 2)), 1); };
  let popAnim = 0;
  function closePop() {
    cancelAnimationFrame(popAnim); popAnim = 0;
    const p = $('#st-pop');
    if (p) p.remove();
    document.removeEventListener('pointerdown', popOutside, true);
    if (S.pop) { S.pop = 0; document.querySelectorAll('.st-trans.is-on, .st-join.is-on').forEach((b) => b.classList.remove('is-on')); }
  }
  function popOutside(e) { const p = $('#st-pop'); if (p && !p.contains(e.target) && !(e.target.closest && e.target.closest('.st-trans, .st-join'))) closePop(); }
  // Seven small pictures of the change, made with this reel's own two shots. The one under the pointer (or the one in
  // use) plays 1.5 s around the join; the others show the middle of the change, so a phone draws one picture at a time.
  function transPicker(i, anchor) {
    if (S.pop === i) { closePop(); return; }
    closePop();
    const d = S.doc;
    if (!d.clips[i] || i < 1) return;
    stop();
    S.pop = i;
    if (anchor) anchor.classList.add('is-on');
    const c = d.clips[i];
    const tw = phone() ? Math.floor((Math.min(window.innerWidth, 600) - 52) / 2) : 120;
    const k = tw / d.w;
    let hot = Math.max(0, TRANS_LIST.findIndex((x) => x[0] === (c.trans || 'fade')));
    const tiles = TRANS_LIST.map(([v, n], idx) => {
      const cv = h('canvas', { class: 'st-thumb-c' });
      cv.width = Math.round(d.w * k * 1.5); cv.height = Math.round(d.h * k * 1.5);
      cv.style.aspectRatio = `${d.w} / ${d.h}`;
      const btn = h('button', { class: 'st-tt' + ((c.trans || 'fade') === v ? ' is-on' : ''), title: n, onclick: () => pick(v), onpointerenter: () => { if (!phone()) setHot(idx); }, onfocus: () => setHot(idx) }, cv, h('span', {}, n));
      return { v, cv, btn };
    });
    const docFor = (v) => Object.assign({}, S.doc, { clips: S.doc.clips.map((x, j) => (j === i ? Object.assign({}, x, { trans: v }) : x)) });
    const paint = (tile, t) => R.renderDoc(tile.cv.getContext('2d'), docFor(tile.v), { scale: k * 1.5, preview: false, resolve, kit: S.kit, t, still: true });
    const join = () => { const tm = R.clipTimes(docFor(tiles[hot].v))[i]; return { s: tm.s, pre: tm.pre }; };
    const stills = () => tiles.forEach((tile, idx) => { if (idx === hot) return; const tm = R.clipTimes(docFor(tile.v))[i]; paint(tile, tile.v === 'cut' ? tm.s : tm.s - tm.pre / 2); });
    function setHot(idx) { if (idx === hot) return; hot = idx; stills(); }
    const t0 = performance.now();
    const loop = (now) => {
      if (!$('#st-pop')) return;
      const j = join(), span = 1.5, lead = Math.max(0.5, j.pre) + 0.25;
      const t = Math.max(0, j.s - lead + (((now - t0) / 1000) % span));
      paint(tiles[hot], t);
      popAnim = requestAnimationFrame(loop);
    };
    const durRow = h('div', { class: 'st-pop-dur' });
    const fillDur = () => {
      const cur = S.doc.clips[i];
      const mx = transMax(i);
      durRow.replaceChildren(
        (cur.trans || 'fade') === 'cut' ? h('p', { class: 'st-hint' }, 'A straight cut has no length.')
          : slider('How long the change takes', Math.min(mx, R.transDur(cur)), 0.2, mx, 0.1, (v) => { snap(`p:${cur.id}:transDur`); cur.transDur = round(v, 1); changed({ props: S.clip === i }); }, ' s'),
        mx < 1.5 && (cur.trans || 'fade') !== 'cut' ? h('p', { class: 'st-hint' }, `At most ${mx} s here: half of the shorter of the two shots.`) : null);
    };
    function pick(v) {
      const cur = S.doc.clips[i];
      if ((cur.trans || 'fade') !== v) { snap(); cur.trans = v; changed({ timeline: true, props: S.clip === i }); }
      tiles.forEach((tile, idx) => { tile.btn.classList.toggle('is-on', tile.v === v); if (tile.v === v) hot = idx; });
      stills(); fillDur();
      document.querySelectorAll('.st-trans').forEach((b) => b.classList.toggle('is-on', Number(b.dataset.i) === i));
    }
    const all = () => {
      const cur = S.doc.clips[i];
      snap();
      S.doc.clips.forEach((x, j) => {
        if (j === 0) return;
        x.trans = cur.trans || 'fade';
        if (cur.transDur != null) x.transDur = cur.transDur; else delete x.transDur;
      });
      changed({ timeline: true, props: S.clip > 0 });
      flash(`Every change between shots is now: ${transName(cur.trans)}.`);
    };
    const pop = h('div', { id: 'st-pop', class: 'st-pop', role: 'dialog', 'aria-label': `Change into clip ${i + 1}` },
      h('div', { class: 'st-pop-hd' }, h('strong', {}, `Change into clip ${i + 1}`), h('button', { class: 'st-btn st-btn--s', onclick: closePop }, 'Done')),
      h('div', { class: 'st-tt-grid' }, tiles.map((t) => t.btn)),
      durRow,
      h('button', { class: 'st-btn st-btn--s st-wide', onclick: all }, 'Use for every change'));
    fillDur();
    document.body.appendChild(pop);
    if (!phone() && anchor) {
      const r = anchor.getBoundingClientRect(), pw = pop.offsetWidth;
      pop.style.left = `${Math.max(8, Math.min(window.innerWidth - pw - 8, r.left + r.width / 2 - pw / 2))}px`;
      pop.style.bottom = `${Math.max(8, window.innerHeight - r.top + 10)}px`;
      if (anchor.classList.contains('st-join')) {
        // Step by step: the choices open beside the step panel, next to the picture.
        pop.style.left = `${Math.max(8, r.left - pw - 12)}px`;
        pop.style.bottom = 'auto';
        pop.style.top = `${Math.max(8, Math.min(window.innerHeight - pop.offsetHeight - 8, r.top - 40))}px`;
      }
    }
    stills();
    R.preload(S.doc, { resolve, kit: S.kit }).then(stills);
    popAnim = requestAnimationFrame(loop);
    setTimeout(() => document.addEventListener('pointerdown', popOutside, true), 0);
  }

  /* ---------- saving ---------- */
  async function thumbBlob(doc) {
    doc = doc || S.doc;
    const k = Math.min(1, 520 / Math.max(doc.w, doc.h));
    const c = await X.render(doc, { mult: k, resolve, kit: S.kit, t: doc.kind === 'reel' ? Math.min(1.6, R.reelLength(doc) / 2) : 0, still: true });
    return X.blobOf(c, 'image/jpeg', 0.85);
  }
  async function save(store, asCopy) {
    if (S.editing) endEdit();
    flushFit();
    const name = (S.meta.name || '').trim() || 'Untitled';
    let cat = S.meta.cat || '';
    if (store === 'templates') {
      const n = window.prompt('Name for this template (it shows in Templates under My templates):', name.replace(/ · \d+ \w+$/, ''));
      if (n === null) return;
      cat = 'Mine';
      try {
        const v = await api('POST', '/api/admin/studio/templates', { name: n.trim() || name, kind: S.doc.kind, cat, from: S.meta.from, doc: S.doc });
        await api('POST', `/api/admin/studio/templates/${v.id}/thumb`, await thumbBlob(), 'image/jpeg').then((r) => { v.thumb = r.thumb; }).catch(() => {});
        S.data.templates = [v].concat(S.data.templates.filter((x) => x.id !== v.id));
        flash('Saved to My templates.');
        if (S.tab === 'templates') renderPanel();
      } catch (x) { flash(x.message, true); }
      return;
    }
    return saveDesign(asCopy, false);
  }
  // Saves the open design to My designs. Auto-save calls this too (quiet: no messages, thumbnail at most every 30 s).
  // What was sent is remembered, so a change made while the save is on its way still counts as not saved.
  let saving = null, thumbAt = 0;
  const DEV = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`; // this open page
  // The same design was saved on another device after this page opened it: the owner says which one stays.
  function askNewer(name) {
    return new Promise((ok) => {
      const m = $('#st-modal');
      const pick = (v) => () => { m.hidden = true; m.replaceChildren(); ok(v); };
      m.hidden = false;
      m.replaceChildren(h('div', { class: 'st-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Changed on another device' },
        h('h3', {}, 'Changed on another device'), h('p', {}, `"${name}" was changed on another device while it was open here. What do you want to keep?`),
        h('button', { class: 'st-btn st-btn--main st-wide', onclick: pick('copy') }, 'Keep both: save mine as a copy'),
        h('button', { class: 'st-btn st-wide', onclick: pick('mine') }, 'Keep mine only'),
        h('button', { class: 'st-btn st-wide', onclick: pick('other') }, 'Show the other one, drop my changes')));
    });
  }
  async function saveDesign(asCopy, quiet) {
    if (endCompare) endCompare();
    if (saving) { await saving.catch(() => {}); if (quiet && !S.dirty) return; }
    const meta = S.meta, doc = S.doc;
    const name = (meta.name || '').trim() || 'Untitled';
    const sent = JSON.stringify(doc) + '\n';
    const mine = () => S.meta === meta;
    $('#st-state').textContent = 'Saving…';
    const job = (async () => {
      const body = { id: asCopy ? undefined : meta.id || undefined, name: asCopy ? `${name} (copy)` : name, kind: doc.kind, cat: meta.cat || '', from: meta.from, doc, base: meta.at || undefined, dev: DEV };
      let v = null;
      while (!v) {
        try { v = await api('POST', '/api/admin/studio/designs', body); } catch (x) {
          if (!x.data || x.data.code !== 'newer') throw x;
          const keep = mine() ? await askNewer(name) : 'copy'; // already left: nothing is lost, and nothing is asked
          if (keep === 'mine') body.base = x.data.updatedAt;
          else if (keep === 'copy') { delete body.id; body.name = `${name.slice(0, 105)} (my changes)`; flash(`Your changes are kept as "${body.name}".`); } else {
            const d = await api('GET', `/api/admin/studio/designs/${meta.id}`);
            setDoc(d.doc, { id: d.id, name: d.name, from: d.from, cat: d.cat, at: d.updatedAt });
            $('#st-state').textContent = 'Saved';
            flash('This is the design from the other device.');
            return;
          }
        }
      }
      const named = ((meta.name || '').trim() || 'Untitled') !== name; // another name was typed while this one was being saved
      if (!asCopy || mine()) { meta.id = v.id; meta.store = 'designs'; if (!named) meta.name = v.name; meta.at = v.updatedAt; }
      if (mine()) {
        if (!named && $('#st-name').value !== v.name && !quiet) $('#st-name').value = v.name;
        S.dirty = named || JSON.stringify(S.doc) + '\n' !== sent; // a copy gets a new name from here: that is no change
        $('#st-state').textContent = S.dirty ? 'Not saved' : (quiet ? 'Saved automatically' : 'Saved');
        if (S.meta.store === 'designs') history.replaceState(null, '', `#${v.id}`);
      }
      const old = S.data.designs.find((x) => x.id === v.id);
      if (old && old.thumb && !v.thumb) v.thumb = old.thumb;
      if (!quiet || !v.thumb || Date.now() - thumbAt > 30000) {
        thumbAt = Date.now();
        const r = await api('POST', `/api/admin/studio/designs/${v.id}/thumb`, await thumbBlob(doc), 'image/jpeg').catch(() => null);
        if (r) v.thumb = r.thumb;
      }
      S.data.designs = [v].concat(S.data.designs.filter((x) => x.id !== v.id));
      if (S.tab === 'mine' && !quiet) renderPanel();
    })();
    saving = job;
    try { await job; } catch (x) {
      if (mine()) $('#st-state').textContent = 'Not saved';
      if (!quiet || x.status === 401) flash(x.offline ? `No connection. Your design is still here; press ${asCopy ? 'Save a copy' : 'Save'} again.` : x.message, true);
      else if (!mine()) flash(`"${name}" could not be saved before you left it. Open it from My designs to check your last changes.`, true);
      else autoFails += 1;
    } finally { if (saving === job) saving = null; }
  }
  // Auto-save: a few seconds after the last change, the design is saved to My designs on its own.
  let autoFails = 0, lastEditAt = 0;
  function autoSaveTick() {
    if (!S.doc || !S.dirty || saving || S.editing || !$('#st-modal').hidden) return;
    if (Date.now() - lastEditAt < 2500) return;
    const empty = !(S.doc.layers || []).length && !(S.doc.clips || []).length;
    if (empty && !S.meta.id) return; // a blank page is not worth a saved design yet
    if (autoFails >= 3) { if (autoFails === 3) { autoFails += 1; flash('Auto-save stopped working. Please press Save.', true); } return; }
    saveDesign(false, true).then(() => { if (!S.dirty) autoFails = 0; });
  }
  setInterval(autoSaveTick, 1500);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { lastEditAt = 0; autoSaveTick(); } });

  /* ---------- downloads and Google Drive ---------- */
  const fileBase = () => (S.meta.name || 'Pick Me Cafe design').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'design';
  // Owner, 15 Dec 2026: no Save to Drive for now (Download only). The Drive code stays; set true to bring the button back.
  const DRIVE_ON = false;
  function renderDownloads() {
    const host = $('#st-dl');
    if (!host || !S.doc) return;
    const item = (label, fn, note) => h('button', { onclick: (e) => { closeMenus(e); fn(); } }, label, note ? h('small', {}, note) : null);
    const reel = isReel();
    const dl = reel
      ? [item('MP4 video, 1080p', () => exportReel(1920, false), 'Instagram and TikTok size'), item('MP4 video, 4K', () => exportReel(3840, false), 'Sharper, takes longer'), item('Cover picture (PNG)', () => exportPic('png', 1, false), 'What shows at the play line'), item('Design file (.json)', () => X.download(X.designFile(S.doc, S.meta.name), `${fileBase()}.json`))]
      : [item('PNG picture', () => exportPic('png', 1, false), 'Best quality'), item('PNG picture, double size', () => exportPic('png', 2, false), 'For big screens and print'), item('JPG picture', () => exportPic('jpg', 1, false), 'Smaller file'), item('PDF with clickable links', () => exportPdf(false)), item('Design file (.json)', () => X.download(X.designFile(S.doc, S.meta.name), `${fileBase()}.json`))];
    const dr = reel
      ? [item('MP4 1080p and the design file', () => exportReel(1920, true)), item('MP4 4K and the design file', () => exportReel(3840, true))]
      : [item('PNG and the design file', () => exportPic('png', 1, true)), item('PDF and the design file', () => exportPdf(true)), item('JPG and the design file', () => exportPic('jpg', 1, true))];
    const menu = (label, items, cls) => h('details', { class: 'st-menu st-menu--right' }, h('summary', { class: `st-btn ${cls || ''}` }, label), h('div', { class: 'st-menu-list' }, items));
    const share = reel
      ? (canShare('video/mp4') ? [item('Video, 1080p', () => exportReel(1920, false, true), 'Instagram, TikTok, WhatsApp…'), item('Video, 4K', () => exportReel(3840, false, true))] : [])
      : (canShare('image/png') ? [item('Picture (PNG)', () => exportPic('png', 1, false, true), 'Instagram, TikTok, WhatsApp…'), item('Picture (JPG)', () => exportPic('jpg', 1, false, true), 'Smaller file')] : []);
    if (!DRIVE_ON) return host.replaceChildren(menu('Download', dl), share.length ? menu('Share', share) : '');
    host.replaceChildren(menu('Download', dl), share.length ? menu('Share', share) : '', menu('Save to Drive', dr.concat([h('p', { class: 'st-menu-note' }, `Saves in your Google Drive, in a folder called “${(S.kit.drive && S.kit.drive.folder) || 'Pick Me Cafe Studio'}”.`)]), 'st-btn--drive'));
  }
  // Share straight to Instagram, TikTok, WhatsApp... through the phone's own share sheet (phones, Safari on a Mac).
  const mimeOf = (name) => ({ png: 'image/png', jpg: 'image/jpeg', pdf: 'application/pdf', mp4: 'video/mp4', webm: 'video/webm' })[name.split('.').pop()] || 'application/octet-stream';
  function canShare(type) {
    try { return Boolean(navigator.canShare && navigator.canShare({ files: [new File([new Blob(['x'], { type })], type === 'video/mp4' ? 'x.mp4' : 'x.png', { type })] })); } catch { return false; }
  }
  // The share sheet only opens from a tap, and the tap that started a long export no longer counts, so the
  // finished file waits behind a Share button.
  function shareReady(pg, blob, name, info) {
    const file = new File([blob], name, { type: blob.type || mimeOf(name) });
    pg.done([h('h3', {}, 'Ready to share'), h('p', {}, info || name),
      h('button', { class: 'st-btn st-btn--main st-wide', onclick: async () => {
        try { await navigator.share({ files: [file], title: S.meta.name || 'Pick Me Cafe' }); $('#st-modal').hidden = true; } catch (x) { if (x && x.name !== 'AbortError') flash('This phone could not share the file. Use Download instead.', true); }
      } }, 'Share'),
      h('button', { class: 'st-btn st-wide', onclick: () => X.download(blob, name) }, 'Download instead')]);
  }
  function progress(title) {
    const m = $('#st-modal');
    const ctrl = new AbortController();
    const bar = h('div', { class: 'st-bar-in' });
    const txt = h('p', { class: 'st-hint' }, 'Starting…');
    m.hidden = false;
    m.replaceChildren(h('div', { class: 'st-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('h3', {}, title), h('div', { class: 'st-prog' }, bar), txt, h('button', { class: 'st-btn', onclick: () => ctrl.abort() }, 'Stop')));
    return {
      signal: ctrl.signal,
      set: (p, t) => { bar.style.width = `${Math.round(p * 100)}%`; if (t) txt.textContent = t; },
      done: (kids) => { if (!kids) { m.hidden = true; return; } m.replaceChildren(h('div', { class: 'st-dialog' }, kids, h('button', { class: 'st-btn st-btn--main', onclick: () => { m.hidden = true; } }, 'Close'))); },
    };
  }
  // Google's sign-in window has to open straight from the click, so Drive is asked first, before the slow part.
  async function driveFirst() {
    try { await X.driveAuth(S.data.google && S.data.google.clientId); return true; } catch (x) { flash(x.message, true); return false; }
  }
  async function toDrive(files, pg) {
    pg.set(0.96, 'Saving to Google Drive…');
    const r = await X.drive(S.data.google && S.data.google.clientId, files, (S.kit.drive && S.kit.drive.folder) || 'Pick Me Cafe Studio');
    pg.done([h('h3', {}, 'Saved to Google Drive'), h('ul', { class: 'st-done' }, r.files.map((f) => h('li', {}, h('a', { href: f.link, target: '_blank', rel: 'noopener' }, f.name)))), h('p', {}, h('a', { href: r.folder, target: '_blank', rel: 'noopener' }, 'Open the folder in Drive'))]);
  }
  const designJson = () => ({ name: `${fileBase()}.json`, blob: X.designFile(S.doc, S.meta.name), sub: 'Designs' });
  async function exportPic(format, mult, drive, toShare) {
    if (drive && !(await driveFirst())) return;
    const pg = progress(drive ? 'Saving to Google Drive' : 'Making the picture');
    try {
      pg.set(0.3, 'Drawing at full size…');
      const blob = await X.picture(S.doc, { format, mult, resolve, kit: S.kit, t: isReel() ? S.t : 0, still: true });
      const name = `${fileBase()}${mult > 1 ? ' @2x' : ''}.${format}`;
      if (drive) await toDrive([{ name, blob, sub: 'Photos' }, designJson()], pg);
      else if (toShare) shareReady(pg, blob, name);
      else { X.download(blob, name); pg.done(); flash(`Downloaded ${name}`); }
    } catch (x) { pg.done(); flash(x.message, true); }
  }
  async function exportPdf(drive) {
    if (drive && !(await driveFirst())) return;
    const pg = progress(drive ? 'Saving to Google Drive' : 'Making the PDF');
    try {
      pg.set(0.3, 'Drawing at full size…');
      const blob = await X.pdf(S.doc, { resolve, kit: S.kit });
      const name = `${fileBase()}.pdf`;
      if (drive) await toDrive([{ name, blob, sub: 'Designs' }, designJson()], pg);
      else { X.download(blob, name); pg.done(); flash(`Downloaded ${name}`); }
    } catch (x) { pg.done(); flash(x.message, true); }
  }
  async function exportReel(height, drive, toShare) {
    if (!S.doc.clips.length) return flash('Add photos or videos to the reel first.', true);
    if (drive && !(await driveFirst())) return;
    stop();
    const pg = progress(`Making the ${height > 2000 ? '4K' : '1080p'} video`);
    try {
      const r = await X.reel(S.doc, { height, fps: 30, resolve, kit: S.kit, signal: pg.signal, onProgress: (p, t) => pg.set(p * (drive ? 0.9 : 1), t) });
      const name = `${fileBase()} ${r.height}p.${r.ext}`;
      if (drive) await toDrive([{ name, blob: r.blob, sub: 'Reels' }, designJson()], pg);
      else if (toShare && r.ext === 'mp4') shareReady(pg, r.blob, name, `${name} (${r.width} × ${r.height}, ${(r.blob.size / 1e6).toFixed(1)} MB)`);
      else {
        X.download(r.blob, name);
        pg.done([h('h3', {}, 'Video ready'), h('p', {}, `${name} (${r.width} × ${r.height}, ${(r.blob.size / 1e6).toFixed(1)} MB) is in your downloads.`), r.ext !== 'mp4' ? h('p', { class: 'st-hint' }, 'This browser could only make a WEBM video. Chrome or Edge on a computer makes MP4.') : null]);
      }
    } catch (x) { pg.done(); flash(x.message, true); }
    R.seekReel(S.doc, S.t, resolve).then(draw);
  }

  start();
})();
