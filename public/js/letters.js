/*
 * Letters (12 Dec 2026, owner only): write letters on the Pick Me letterhead and keep them, with the scanned
 * (signed) paper letters next to them. Every word on the A4 page can be changed, the letterhead too.
 * A new letter starts from the last letter's letterhead, labels, closing and name, so changes carry on.
 * Saves by itself a moment after typing stops. Print = the browser's print of the A4 page (or Save as PDF).
 * The signature and stamp pictures come from the server (owner login only); they are uploaded once in Set-up.
 */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === false || v === null || v === undefined) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = Boolean(v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid === null || kid === undefined || kid === false) continue;
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function flash(msg, bad) {
    const el = $('#lt-flash');
    el.textContent = msg;
    el.classList.toggle('is-bad', Boolean(bad));
    el.classList.add('is-on');
    clearTimeout(flash.t);
    flash.t = setTimeout(() => el.classList.remove('is-on'), bad ? 6000 : 2800);
  }
  async function api(method, url, body, type) {
    const opt = { method, headers: {}, credentials: 'same-origin' };
    if (body !== undefined) {
      if (type) { opt.headers['Content-Type'] = type; opt.body = body; } else { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    }
    const r = await fetch(url, opt);
    const data = await r.json().catch(() => ({}));
    if (r.status === 401) { login('Please log in again.'); throw new Error('Please log in again.'); }
    if (!r.ok) { const e = new Error(data.error || `Something went wrong (${r.status}).`); e.status = r.status; e.data = data; throw e; }
    return data;
  }

  /* ---------- the letter's parts ---------- */
  const AD = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const pad = (n) => (n < 10 ? '0' : '') + n;
  function today() {
    const ad = window.BS ? BS.todayAD() : new Date().toISOString().slice(0, 10);
    const p = ad.split('-').map(Number);
    const en = `${p[2]} ${AD[p[1] - 1]} ${p[0]}`;
    const b = window.BS && BS.toBS(ad);
    return b ? `${b.y}/${pad(b.m)}/${pad(b.d)} (${en})` : en;
  }
  const bsYear = () => { const b = window.BS && BS.toBS(BS.todayAD()); return b ? b.y : new Date().getFullYear() + 57; };
  // What a brand-new letter looks like (the first one; later ones copy the last letter's letterhead and labels).
  const FIRST = {
    lhName: 'PICK ME CAFE',
    lhTag: 'Coffee · Cakes · Ice cream',
    lhContact: 'Sigreni, Hetauda-12, Makawanpur, Nepal<br><b>Phone</b> 9768578666<br>pickme.cafe2026@gmail.com · pickmecafe.com.np<br><b>Reg. No.</b> 10-14827 &nbsp;·&nbsp; <b>PAN</b> 153336241',
    refLabel: 'Ref. No.:', dateLabel: 'Date:', subjectLabel: 'Subject:',
    to: 'To,<br>The Manager<br>Company name<br>Address',
    subject: 'Write the subject here',
    text: '<p>Dear Sir/Madam,</p><p>Write the letter here.</p><p>Thank you.</p>',
    close: 'Yours faithfully,<br>For Pick Me Cafe',
    sigLabel: 'Signature',
    details: 'Name: Arpana Thapa Magar<br>Designation: Proprietor<br>Pick Me Cafe, Sigreni, Hetauda-12, Makawanpur',
    stampLabel: 'Company stamp',
    foot: 'PICK ME CAFE · Coffee · Cakes · Ice cream · pickmecafe.com.np',
  };
  // Parts that carry over from the last letter to a new one.
  const KEEP = ['lhName', 'lhTag', 'lhContact', 'refLabel', 'dateLabel', 'subjectLabel', 'close', 'sigLabel', 'details', 'stampLabel', 'foot'];

  const S = { list: [], deleted: [], assets: {}, cur: null, dirty: false, saving: null, mark: '', showDeleted: false };

  /* ---------- start ---------- */
  function login(msg) {
    const app = $('#lt-app');
    const pw = h('input', { class: 'lt-input', type: 'password', autocomplete: 'current-password', required: true, 'aria-label': 'Owner password' });
    const err = h('p', { class: 'lt-err' }, msg || '');
    app.replaceChildren(h('form', { class: 'lt-login', onsubmit: async (e) => {
      e.preventDefault();
      try { await api('POST', '/api/auth/login', { password: pw.value, remember: true }); start(); } catch (x) { err.textContent = x.message; }
    } }, h('h1', {}, 'Letters'), h('p', {}, 'Owner password'), pw, err, h('button', { class: 'lt-btn lt-btn--main', type: 'submit' }, 'Log in')));
    pw.focus();
  }
  async function start() {
    let me;
    try { me = await api('GET', '/api/auth/me'); } catch { me = {}; }
    if (me.role !== 'admin') return login(me.role ? 'Only the owner can open letters. Please log in with the owner password.' : '');
    try { S.mark = await (await fetch('/img/pickme-mark.svg')).text(); } catch { S.mark = ''; }
    S.mark = S.mark.replace(/fill="#[0-9a-fA-F]{3,8}"/g, 'fill="currentColor"').replace('<svg ', '<svg aria-hidden="true" ');
    await loadList();
    shell();
    const want = /^#(L[a-z0-9]+)$/.exec(location.hash);
    const first = (want && S.list.find((l) => l.id === want[1])) || S.list[0];
    if (first) await open(first.id); else paintMain();
    window.addEventListener('beforeunload', (e) => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });
  }
  async function loadList() {
    const d = await api('GET', `/api/admin/letters?year=${bsYear()}`);
    S.list = d.letters; S.deleted = d.deleted; S.assets = d.assets || {}; S.nextRef = d.nextRef;
  }

  /* ---------- layout ---------- */
  function shell() {
    $('#lt-app').replaceChildren(
      h('header', { class: 'lt-top' },
        h('a', { class: 'lt-back', href: '/admin' }, '‹ Dashboard'),
        h('h1', {}, 'Letters'),
        h('span', { id: 'lt-state', class: 'lt-state', 'aria-live': 'polite' })),
      h('div', { class: 'lt-body' },
        h('aside', { class: 'lt-side', id: 'lt-side' }),
        h('main', { class: 'lt-main', id: 'lt-main' })));
    paintSide();
  }
  function paintSide() {
    const side = $('#lt-side');
    const fileIn = h('input', { type: 'file', accept: 'application/pdf,image/jpeg,image/png', hidden: true, onchange: () => { if (fileIn.files[0]) addScan(fileIn.files[0]); fileIn.value = ''; } });
    const row = (l) => h('button', { type: 'button', class: `lt-item${S.cur && S.cur.id === l.id ? ' is-on' : ''}`, onclick: () => open(l.id) },
      h('span', { class: 'lt-item-top' }, h('b', {}, l.ref || 'No ref.'), h('span', { class: `lt-kind lt-kind--${l.kind}` }, l.kind === 'scan' ? 'Scanned' : 'Written')),
      h('span', { class: 'lt-item-sub' }, l.subject || (l.scan && l.scan.name) || 'No subject'),
      h('span', { class: 'lt-item-date' }, [l.date, l.to].filter(Boolean).join(' · ')));
    side.replaceChildren(...[
      h('div', { class: 'lt-side-btns' },
        h('button', { type: 'button', class: 'lt-btn lt-btn--main', onclick: newLetter }, '+ Write a new letter'),
        h('button', { type: 'button', class: 'lt-btn', onclick: () => fileIn.click() }, 'Add a scanned letter'), fileIn),
      h('h2', {}, `Letters (${S.list.length})`),
      S.list.length ? h('div', { class: 'lt-list' }, S.list.map(row)) : h('p', { class: 'lt-empty' }, 'No letters yet. Write one, or add the scan of a signed letter.'),
      S.deleted.length ? h('details', { class: 'lt-fold' }, h('summary', {}, `Deleted (${S.deleted.length})`),
        h('p', { class: 'lt-hint' }, 'Kept for 30 days, then removed for good.'),
        S.deleted.map((l) => h('div', { class: 'lt-del' }, h('span', {}, `${l.ref || ''} ${l.subject || (l.scan && l.scan.name) || ''}`.trim() || 'Letter'),
          h('button', { type: 'button', class: 'lt-link', onclick: () => restore(l.id) }, 'Restore')))) : null,
      setupBox()].filter(Boolean));
  }
  const NAMES = { signature: 'Signature', stamp: 'Stamp (drawn)', stampScan: 'Stamp (real, from the scan)' };
  // Which stamp a letter uses: the drawn one or the real one cut from the scan (the other when only one is uploaded).
  const stampUrl = (o) => (o.stampKind === 'scan' ? S.assets.stampScan || S.assets.stamp : S.assets.stamp || S.assets.stampScan);
  function setupBox() {
    const pick = (k) => {
      const inp = h('input', { type: 'file', accept: 'image/svg+xml,image/png,image/jpeg', hidden: true, onchange: async () => {
        const f = inp.files[0]; inp.value = '';
        if (!f) return;
        try {
          const r = await api('POST', `/api/admin/letters/asset/${k}`, f, f.type || 'application/octet-stream');
          S.assets[k] = r.url; flash(NAMES[k] + ' saved.');
          paintSide(); if (S.cur && S.cur.kind === 'written') paintMain();
        } catch (e) { flash(e.message, true); }
      } });
      return h('div', { class: 'lt-asset' },
        h('div', { class: 'lt-asset-pic' }, S.assets[k] ? h('img', { src: S.assets[k], alt: NAMES[k] }) : h('span', {}, 'None yet')),
        h('div', {}, h('b', {}, NAMES[k]),
          h('button', { type: 'button', class: 'lt-link', onclick: () => inp.click() }, S.assets[k] ? 'Change' : 'Upload'), inp));
    };
    return h('details', { class: 'lt-fold', open: !(S.assets.signature && S.assets.stamp && S.assets.stampScan) },
      h('summary', {}, 'Signature and stamp'),
      h('p', { class: 'lt-hint' }, 'Pictures with a clear background (SVG or PNG). Kept only on the server and shown only to owners.'),
      pick('signature'), pick('stamp'), pick('stampScan'));
  }

  /* ---------- open, new, save ---------- */
  async function open(id) {
    if (S.dirty) await save();
    try {
      S.cur = await api('GET', `/api/admin/letters/${id}`);
      history.replaceState(null, '', `#${id}`);
      paintSide(); paintMain();
      document.body.classList.remove('lt-list-open');
    } catch (e) { flash(e.message, true); }
  }
  async function newLetter() {
    if (S.dirty) await save();
    // Copy the letterhead and labels from the last written letter.
    const lastW = S.list.find((l) => l.kind === 'written');
    let base = FIRST;
    if (lastW) { try { const full = await api('GET', `/api/admin/letters/${lastW.id}`); base = Object.assign({}, FIRST, full.doc || {}); } catch { /* the first look */ } }
    const doc = {};
    for (const k of Object.keys(FIRST)) doc[k] = KEEP.includes(k) ? base[k] : FIRST[k];
    doc.ref = S.nextRef || `${bsYear()}/01`;
    doc.date = today();
    try {
      const l = await api('POST', '/api/admin/letters', { doc, opts: lastW ? undefined : { sig: true, stamp: true, ink: 'blue' } });
      await loadList();
      await open(l.id);
      flash('New letter. Click any text to change it.');
    } catch (e) { flash(e.message, true); }
  }
  async function copyLetter() {
    if (!S.cur || S.cur.kind !== 'written') return;
    if (S.dirty) await save();
    const doc = Object.assign({}, S.cur.doc, { ref: S.nextRef || S.cur.doc.ref, date: today() });
    const l = await api('POST', '/api/admin/letters', { doc, opts: S.cur.opts });
    await loadList(); await open(l.id);
    flash('Copy made with a new reference number and today\'s date.');
  }
  function readDoc() {
    const doc = {};
    document.querySelectorAll('#lt-page [data-k]').forEach((el) => { doc[el.dataset.k] = el.innerHTML; });
    return doc;
  }
  function setState(t) { const el = $('#lt-state'); if (el) el.textContent = t; }
  function changed() {
    S.dirty = true; setState('Saving…');
    clearTimeout(changed.t);
    changed.t = setTimeout(() => save(), 1200);
  }
  async function save(force) {
    clearTimeout(changed.t);
    if (!S.cur || S.cur.kind !== 'written' || !S.dirty) return;
    if (S.saving) { await S.saving; if (!S.dirty) return; }
    const body = { doc: readDoc(), opts: S.cur.opts, base: S.cur.updatedAt, force: Boolean(force) };
    S.dirty = false;
    S.saving = (async () => {
      try {
        const l = await api('PUT', `/api/admin/letters/${S.cur.id}`, body);
        S.cur.updatedAt = l.updatedAt;
        const row = S.list.find((r) => r.id === l.id);
        if (row) { Object.assign(row, { ref: l.ref, subject: l.subject, date: l.date, to: l.to }); refreshRow(row); }
        setState('Saved');
      } catch (e) {
        S.dirty = true;
        if (e.status === 409) {
          setState('Not saved');
          if (window.confirm(`${e.message}\n\nOK keeps what you see on this page.`)) { S.saving = null; return save(true); }
        } else { setState('Not saved'); flash(e.message, true); }
      } finally { S.saving = null; }
    })();
    return S.saving;
  }
  function refreshRow(row) {
    const btn = $('.lt-item.is-on');
    if (!btn) return;
    btn.querySelector('b').textContent = row.ref || 'No ref.';
    btn.querySelector('.lt-item-sub').textContent = row.subject || 'No subject';
    btn.querySelector('.lt-item-date').textContent = [row.date, row.to].filter(Boolean).join(' · ');
  }
  async function del() {
    const l = S.cur;
    if (!l) return;
    if (!window.confirm(`Delete ${l.ref || 'this letter'}? You can restore it for 30 days.`)) return;
    try {
      S.dirty = false;
      await api('DELETE', `/api/admin/letters/${l.id}`);
      S.cur = null; await loadList(); paintSide();
      if (S.list[0]) await open(S.list[0].id); else paintMain();
      flash('Deleted. Restore it under Deleted.');
    } catch (e) { flash(e.message, true); }
  }
  async function restore(id) {
    try { await api('POST', `/api/admin/letters/${id}/restore`); await loadList(); await open(id); flash('Restored.'); } catch (e) { flash(e.message, true); }
  }
  async function addScan(file, of) {
    if (file.size > 20 * 1024 * 1024) return flash('Please choose a file under 20 MB.', true);
    const base = of ? { ref: of.doc.ref, subject: of.doc.subject, date: of.doc.date, to: of.doc.to } : {};
    const strip = (html) => { const d = document.createElement('div'); d.innerHTML = String(html || '').replace(/<br\s*\/?>/gi, ' '); return d.textContent.replace(/\s+/g, ' ').trim(); };
    const q = new URLSearchParams({ name: file.name });
    for (const [k, v] of Object.entries(base)) q.set(k, k === 'to' ? strip(v).replace(/^To,?\s*/i, '') : strip(v));
    if (of) q.set('letter', of.id);
    setState('Uploading…');
    try {
      const l = await api('POST', `/api/admin/letters/scan?${q}`, file, file.type || 'application/octet-stream');
      await loadList(); await open(l.id);
      setState('Saved');
      flash(of ? 'Signed copy added. Fill in anything that is missing.' : 'Scan added. Type its reference number and subject.');
    } catch (e) { setState(''); flash(e.message, true); }
  }

  /* ---------- the main area ---------- */
  function paintMain() {
    const main = $('#lt-main');
    const listBtn = h('button', { type: 'button', class: 'lt-btn lt-only-phone', onclick: () => document.body.classList.toggle('lt-list-open') }, '☰ All letters');
    if (!S.cur) { main.replaceChildren(listBtn, h('div', { class: 'lt-none' }, h('p', {}, 'Choose a letter, or write a new one.'))); return; }
    if (S.cur.kind === 'scan') return paintScan(main, listBtn);
    const l = S.cur;
    const o = l.opts || (l.opts = { sig: true, stamp: true, ink: 'blue' });
    const setOpt = (k, v) => { o[k] = v; applyOpts(); changed(); };
    const scanIn = h('input', { type: 'file', accept: 'application/pdf,image/jpeg,image/png', hidden: true, onchange: () => { if (scanIn.files[0]) addScan(scanIn.files[0], S.cur); scanIn.value = ''; } });
    const tools = h('div', { class: 'lt-tools' },
      listBtn,
      h('button', { type: 'button', class: 'lt-btn lt-btn--main', onclick: async () => { await save(); window.print(); } }, 'Print or save as PDF'),
      h('label', { class: 'lt-check' }, h('input', { type: 'checkbox', checked: o.sig, onchange: (e) => setOpt('sig', e.target.checked) }), 'Signature'),
      h('label', { class: 'lt-check' }, h('input', { type: 'checkbox', checked: o.stamp, onchange: (e) => setOpt('stamp', e.target.checked) }), 'Stamp'),
      h('label', { class: 'lt-check' }, h('select', { 'aria-label': 'Which stamp', onchange: (e) => setOpt('stampKind', e.target.value) },
        h('option', { value: 'vector', selected: o.stampKind !== 'scan' }, 'Drawn stamp'), h('option', { value: 'scan', selected: o.stampKind === 'scan' }, 'Real stamp'))),
      h('label', { class: 'lt-check' }, 'Ink ', h('select', { onchange: (e) => setOpt('ink', e.target.value) },
        h('option', { value: 'blue', selected: o.ink !== 'black' }, 'Blue'), h('option', { value: 'black', selected: o.ink === 'black' }, 'Black'))),
      h('button', { type: 'button', class: 'lt-btn', onclick: copyLetter }, 'Make a copy'),
      h('button', { type: 'button', class: 'lt-btn', onclick: () => scanIn.click() }, 'Add the signed scan'), scanIn,
      h('button', { type: 'button', class: 'lt-btn lt-btn--quiet', onclick: del }, 'Delete'));
    const d = Object.assign({}, FIRST, l.doc || {});
    const ed = (k, tag, cls) => h(tag || 'div', { class: cls || '', 'data-k': k, contenteditable: 'true', spellcheck: 'true', html: d[k] || '' });
    const sig = S.assets.signature ? h('img', { class: 'lt-sig', src: S.assets.signature, alt: '' }) : h('span', { class: 'lt-noasset' }, 'Upload the signature in Signature and stamp');
    const stamp = stampUrl(o) ? h('img', { class: 'lt-stamp' + (o.stampKind === 'scan' ? ' lt-stamp--scan' : ''), src: stampUrl(o), alt: '' }) : h('span', { class: 'lt-noasset' }, 'Upload the stamp');
    const page = h('div', { class: 'lt-page', id: 'lt-page' },
      h('header', { class: 'lt-head' },
        h('div', { class: 'lt-mark', html: S.mark }),
        h('div', { class: 'lt-div' }),
        h('div', { class: 'lt-name' }, ed('lhName', 'h1'), ed('lhTag', 'div', 'lt-tag')),
        ed('lhContact', 'div', 'lt-contact')),
      h('div', { class: 'lt-rule' }),
      h('div', { class: 'lt-text' },
        h('div', { class: 'lt-meta' },
          h('div', {}, ed('refLabel', 'span'), ' ', ed('ref', 'span')),
          h('div', {}, ed('dateLabel', 'span'), ' ', ed('date', 'span'))),
        ed('to', 'div', 'lt-to'),
        h('div', { class: 'lt-subject' }, ed('subjectLabel', 'span'), ' ', ed('subject', 'span')),
        ed('text', 'div', 'lt-letter'),
        h('div', { class: 'lt-sign' },
          h('div', { class: 'lt-who' },
            ed('close', 'div', 'lt-close'),
            h('div', { class: 'lt-sigbox' }, sig),
            ed('sigLabel', 'div', 'lt-line'),
            ed('details', 'div', 'lt-details')),
          h('div', { class: 'lt-stampbox' }, stamp, ed('stampLabel', 'div', 'lt-line')))),
      ed('foot', 'footer', 'lt-foot'));
    page.addEventListener('input', changed);
    // Pasted text keeps the letter's own look.
    page.addEventListener('paste', (e) => {
      if (!e.target.closest('[contenteditable]')) return;
      e.preventDefault();
      const t = (e.clipboardData || window.clipboardData).getData('text/plain');
      document.execCommand('insertText', false, t);
    });
    const wrap = h('div', { class: 'lt-paper' }, page);
    main.replaceChildren(tools,
      h('p', { class: 'lt-hint lt-tip' }, 'Click any word on the page to change it, the letterhead too. It saves by itself. Ctrl+B or ⌘B makes text bold.'),
      wrap);
    applyOpts();
    fit();
  }
  function applyOpts() {
    const o = (S.cur && S.cur.opts) || {};
    const page = $('#lt-page');
    if (!page) return;
    page.classList.toggle('no-sig', o.sig === false);
    page.classList.toggle('no-stamp', o.stamp === false);
    page.classList.toggle('ink-black', o.ink === 'black');
    const st = page.querySelector('.lt-stamp');
    if (st && stampUrl(o)) { st.src = stampUrl(o); st.classList.toggle('lt-stamp--scan', o.stampKind === 'scan'); }
  }
  function paintScan(main, listBtn) {
    const l = S.cur;
    const field = (k, label, wide) => h('label', { class: `lt-field${wide ? ' is-wide' : ''}` }, h('span', {}, label),
      h('input', { class: 'lt-input', value: l[k] || '', onchange: async (e) => {
        try { const r = await api('PUT', `/api/admin/letters/${l.id}`, { [k]: e.target.value }); Object.assign(l, r); await loadList(); paintSide(); setState('Saved'); } catch (x) { flash(x.message, true); }
      } }));
    const isPdf = l.scan && /pdf/.test(l.scan.mime);
    const of = l.of && S.list.find((r) => r.id === l.of);
    main.replaceChildren(
      h('div', { class: 'lt-tools' }, listBtn,
        h('a', { class: 'lt-btn lt-btn--main', href: `${l.scan.url}?dl=1` }, 'Download'),
        h('a', { class: 'lt-btn', href: l.scan.url, target: '_blank', rel: 'noopener' }, 'Open in a new tab'),
        of ? h('button', { type: 'button', class: 'lt-btn', onclick: () => open(of.id) }, `Open the written letter ${of.ref || ''}`) : '',
        h('button', { type: 'button', class: 'lt-btn lt-btn--quiet', onclick: del }, 'Delete')),
      h('div', { class: 'lt-fields' }, field('ref', 'Ref. No.'), field('date', 'Date'), field('subject', 'Subject', true), field('to', 'To', true)),
      h('div', { class: 'lt-scan' }, isPdf
        ? h('iframe', { src: l.scan.url, title: 'Scanned letter' })
        : h('img', { src: l.scan.url, alt: 'Scanned letter' })),
      h('p', { class: 'lt-hint' }, `${l.scan.name || 'Scan'} · ${Math.round((l.scan.size || 0) / 1024)} KB · added ${new Date(l.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`));
  }
  // The A4 page shrinks to fit a phone screen (printing always uses the real size).
  function fit() {
    const wrap = $('.lt-paper'), page = $('#lt-page');
    if (!wrap || !page) return;
    page.style.transform = ''; wrap.style.height = '';
    const avail = wrap.clientWidth, need = page.offsetWidth;
    if (avail < need) {
      const k = avail / need;
      page.style.transform = `scale(${k})`;
      wrap.style.height = `${page.offsetHeight * k}px`;
    }
  }
  window.addEventListener('resize', fit);
  window.addEventListener('beforeprint', () => { const p = $('#lt-page'); if (p) p.style.transform = ''; const w = $('.lt-paper'); if (w) w.style.height = ''; });
  window.addEventListener('afterprint', fit);
  document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); save(); } });

  start().catch((e) => { $('#lt-app').replaceChildren(h('p', { class: 'lt-boot' }, e.message || 'Could not open letters.')); });
})();
