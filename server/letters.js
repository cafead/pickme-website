'use strict';
/*
 * Letters (12 Dec 2026, owner): write the cafe's letters on the Pick Me letterhead and keep them.
 *
 * - Page /admin/letters (owner logins only): a list of letters on the left, the A4 letter on the right. Every word on
 *   the page can be changed, the letterhead too. Print or save as PDF from the browser.
 * - Arpana's signature and the cafe's stamp are pictures the owner uploads once (Set-up). They are kept only on the
 *   server (DATA_DIR/letters/), served only to an owner login, and never in this public repository.
 * - Scanned letters (signed paper copies, PDF or photo) are kept next to the written ones.
 *
 * Files: letters.json { letters[] } and the folder letters/ (scans, signature, stamp). Both go into full backups.
 * A letter: { id, kind: 'written' | 'scan', ref, subject, date, to, doc { <part>: html }, opts { sig, stamp, ink },
 *   scan { file, mime, name, size }, createdAt, updatedAt, by, deletedAt }. Deleting keeps the letter for 30 days
 *   (Restore), then the clock removes it.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

module.exports = function letters(x) {
  const { app, Store, json, str, bad, admin, audit, who, DATA_DIR } = x;
  const DIR = path.join(DATA_DIR, 'letters');
  fs.mkdirSync(DIR, { recursive: true });
  const store = new Store('letters.json', { letters: [] });
  const now = () => new Date().toISOString();
  const gone = (res) => res.status(404).json({ error: 'That letter is not here any more.' });
  const KEEP_DELETED = 30 * 86400e3;
  const ASSETS = { signature: 'signature', stamp: 'stamp', stampScan: 'stamp-scan' };
  const PARTS = /^[a-z][a-zA-Z0-9]{0,30}$/;
  const FILE = /^[a-z0-9-]{6,60}\.(pdf|jpg|png|webp|svg)$/;

  // What a file really is, from its first bytes (never from its name).
  function sniff(buf) {
    if (!buf || buf.length < 8) return null;
    if (buf.slice(0, 5).toString() === '%PDF-') return { ext: 'pdf', mime: 'application/pdf' };
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
    if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', mime: 'image/png' };
    if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
    const head = buf.slice(0, 400).toString('utf8').replace(/^﻿/, '').trimStart();
    if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(head)) return { ext: 'svg', mime: 'image/svg+xml' };
    return null;
  }
  // An uploaded SVG may only draw: no scripts, no links out, no event handlers.
  function safeSvg(buf) {
    const s = buf.toString('utf8');
    if (/<script|<foreignObject|\son[a-z]+\s*=|javascript:|<iframe|<embed|<object/i.test(s)) return false;
    if (/(?:href|src)\s*=\s*["'](?!#|data:image\/)/i.test(s)) return false;
    return true;
  }
  // Clean the html of one editable part: only text and simple marks stay.
  function cleanHtml(v) {
    let s = String(v == null ? '' : v).slice(0, 60000);
    s = s.replace(/<(script|style|iframe|object|embed|svg|math|template)[\s\S]*?<\/\1\s*>/gi, '');
    s = s.replace(/<(?!\/?(b|strong|i|em|u|br|p|div|span|ul|ol|li)\b)[^>]*>/gi, '');
    s = s.replace(/<(\/?)(b|strong|i|em|u|br|p|div|span|ul|ol|li)\b[^>]*>/gi, '<$1$2>');
    return s;
  }
  const plain = (html) => String(html || '').replace(/<br\s*\/?>|<\/(p|div|li)>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
  const pub = (l) => ({
    id: l.id, kind: l.kind, ref: l.ref || '', subject: l.subject || '', date: l.date || '', to: l.to || '',
    doc: l.kind === 'written' ? l.doc || {} : undefined, opts: l.opts || undefined,
    scan: l.scan ? { url: `/api/admin/letters/file/${l.scan.file}`, mime: l.scan.mime, name: l.scan.name || '', size: l.scan.size || 0 } : undefined,
    createdAt: l.createdAt, updatedAt: l.updatedAt, by: l.by || '', deletedAt: l.deletedAt || '',
  });
  function fromBody(b, l) {
    if (b.doc && typeof b.doc === 'object' && !Array.isArray(b.doc)) {
      const doc = {};
      for (const [k, v] of Object.entries(b.doc).slice(0, 60)) if (PARTS.test(k)) doc[k] = cleanHtml(v);
      l.doc = Object.assign({}, l.doc || {}, doc);
      // The list shows these, read from the letter itself.
      if (doc.ref !== undefined) l.ref = plain(doc.ref).slice(0, 60);
      if (doc.subject !== undefined) l.subject = plain(doc.subject).slice(0, 200);
      if (doc.date !== undefined) l.date = plain(doc.date).slice(0, 80);
      if (doc.to !== undefined) l.to = plain(doc.to).replace(/^To,?\s*/i, '').slice(0, 160);
    }
    if (b.opts && typeof b.opts === 'object') l.opts = { sig: b.opts.sig !== false, stamp: b.opts.stamp !== false, ink: b.opts.ink === 'black' ? 'black' : 'blue', stampKind: b.opts.stampKind === 'scan' ? 'scan' : 'vector' };
    for (const k of ['ref', 'subject', 'date', 'to']) if (typeof b[k] === 'string' && !(b.doc && b.doc[k] !== undefined)) l[k] = str(b[k], k === 'subject' ? 200 : 160);
  }
  const live = () => store.get().letters.filter((l) => !l.deletedAt);
  const find = (id) => store.get().letters.find((l) => l.id === id);
  async function put(l) {
    const d = store.get();
    const i = d.letters.findIndex((r) => r.id === l.id);
    if (i < 0) d.letters.push(l); else d.letters[i] = l;
    await store.set(d);
  }
  const newId = () => `L${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;

  // The next reference number: <Nepali year>/<number>, one more than the highest of that year.
  function nextRef(year) {
    let max = 0;
    for (const l of store.get().letters) {
      const m = /^(\d{4})\s*\/\s*(\d{1,4})$/.exec(String(l.ref || '').trim());
      if (m && m[1] === String(year)) max = Math.max(max, Number(m[2]));
    }
    return `${year}/${String(max + 1).padStart(2, '0')}`;
  }

  app.get('/api/admin/letters', admin, (req, res) => {
    const d = store.get();
    const year = /^\d{4}$/.test(String(req.query.year || '')) ? req.query.year : '';
    const rows = d.letters.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).map((l) => {
      const p = pub(l); delete p.doc; return p;
    });
    res.json({
      letters: rows.filter((l) => !l.deletedAt),
      deleted: rows.filter((l) => l.deletedAt),
      assets: Object.fromEntries(Object.keys(ASSETS).map((k) => [k, assetOf(k) ? `/api/admin/letters/asset/${k}?v=${assetOf(k).v}` : ''])),
      nextRef: year ? nextRef(year) : '',
    });
  });
  app.get('/api/admin/letters/:id', admin, (req, res) => {
    const l = find(req.params.id);
    if (!l) return gone(res);
    res.json(pub(l));
  });
  app.post('/api/admin/letters', admin, json, async (req, res) => {
    const b = req.body || {};
    if (store.get().letters.length >= 5000) return bad(res, 'There are too many letters.');
    const l = { id: newId(), kind: 'written', doc: {}, opts: { sig: true, stamp: true, ink: 'blue' }, createdAt: now(), updatedAt: now(), by: who(req) };
    fromBody(b, l);
    // Two letters made in the same moment (a second tap, two devices) both came with the same next number: the later one gets the one after it.
    const m = /^(\d{4})\s*\/\s*\d{1,4}$/.exec(String(l.ref || '').trim());
    if (m && store.get().letters.some((o) => String(o.ref || '').trim() === l.ref.trim())) { l.ref = nextRef(m[1]); if (l.doc.ref !== undefined) l.doc.ref = l.ref; }
    await put(l);
    audit(who(req), 'letter-written', `${l.ref || ''} ${l.subject === 'Write the subject here' ? '' : l.subject || ''}`.trim()); // the words a new letter starts with are no subject
    res.json(pub(l));
  });
  app.put('/api/admin/letters/:id', admin, json, async (req, res) => {
    const l = find(req.params.id);
    if (!l || l.deletedAt) return gone(res);
    const b = req.body || {};
    if (l.kind === 'scan') {
      for (const k of ['ref', 'subject', 'date', 'to']) if (typeof b[k] === 'string') l[k] = str(b[k], k === 'subject' ? 200 : 160);
    } else {
      // A save from another device in between: the page decides (409 with the newer time).
      if (b.base && l.updatedAt && b.base !== l.updatedAt && !b.force) return res.status(409).json({ error: 'This letter was changed on another device. Save anyway?', code: 'newer', updatedAt: l.updatedAt });
      fromBody(b, l);
    }
    l.updatedAt = now(); l.editedBy = who(req);
    await put(l);
    res.json(pub(l));
  });
  app.delete('/api/admin/letters/:id', admin, async (req, res) => {
    const l = find(req.params.id);
    if (!l) return gone(res);
    l.deletedAt = now(); l.deletedBy = who(req);
    await put(l);
    audit(who(req), 'letter-deleted', `${l.ref || ''} ${l.subject || ''} (kept 30 days)`.trim());
    res.json({ ok: true });
  });
  app.post('/api/admin/letters/:id/restore', admin, async (req, res) => {
    const l = find(req.params.id);
    if (!l) return gone(res);
    delete l.deletedAt; delete l.deletedBy;
    await put(l);
    res.json(pub(l));
  });

  // A scanned paper letter: the body is the file itself; details in the query.
  const raw = require('express').raw({ type: () => true, limit: '20mb' });
  app.post('/api/admin/letters/scan', admin, raw, async (req, res) => {
    const buf = req.body;
    const t = sniff(buf);
    if (!t || t.ext === 'svg') return bad(res, 'Please choose a PDF or a photo (JPG, PNG).');
    const l = { id: newId(), kind: 'scan', createdAt: now(), updatedAt: now(), by: who(req) };
    const file = `scan-${l.id.toLowerCase()}.${t.ext}`;
    await fs.promises.writeFile(path.join(DIR, file), buf, { mode: 0o600 });
    l.scan = { file, mime: t.mime, name: str(req.query.name || '', 120), size: buf.length };
    for (const k of ['ref', 'subject', 'date', 'to']) l[k] = str(req.query[k] || '', k === 'subject' ? 200 : 160);
    if (req.query.letter && find(String(req.query.letter))) l.of = String(req.query.letter); // the signed copy of a written letter
    await put(l);
    audit(who(req), 'letter-scan-added', `${l.ref || ''} ${l.subject || l.scan.name}`.trim());
    res.json(pub(l));
  });
  app.get('/api/admin/letters/file/:file', admin, (req, res) => {
    const f = String(req.params.file);
    if (!FILE.test(f) || !store.get().letters.some((l) => l.scan && l.scan.file === f)) return res.status(404).end();
    const t = sniff(fs.readFileSync(path.join(DIR, f)).slice(0, 400));
    res.set('Cache-Control', 'private, no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    // A PDF must open in the browser's own viewer, which a sandbox would block; the type comes from the bytes.
    if (!t || t.ext !== 'pdf') res.set('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox");
    if (req.query.dl) res.attachment(f);
    res.type(t ? t.mime : 'application/octet-stream').sendFile(path.join(DIR, f));
  });

  // Arpana's signature and the stamp: one picture each (SVG, PNG or JPG), uploaded by an owner.
  function assetOf(k) {
    for (const ext of ['svg', 'png', 'jpg', 'webp']) {
      const p = path.join(DIR, `${ASSETS[k]}.${ext}`);
      try { const st = fs.statSync(p); return { p, ext, v: Math.round(st.mtimeMs).toString(36) }; } catch { /* next */ }
    }
    return null;
  }
  app.get('/api/admin/letters/asset/:k', admin, (req, res) => {
    const a = ASSETS[req.params.k] && assetOf(req.params.k);
    if (!a) return res.status(404).end();
    res.set('Cache-Control', 'private, max-age=86400');
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    res.type(a.ext === 'svg' ? 'image/svg+xml' : a.ext === 'jpg' ? 'image/jpeg' : `image/${a.ext}`).sendFile(a.p);
  });
  app.post('/api/admin/letters/asset/:k', admin, raw, async (req, res) => {
    const k = req.params.k;
    if (!ASSETS[k]) return res.status(404).json({ error: 'Unknown picture.' });
    const t = sniff(req.body);
    if (!t || t.ext === 'pdf') return bad(res, 'Please choose an SVG, PNG or JPG picture.');
    if (t.ext === 'svg' && !safeSvg(req.body)) return bad(res, 'That SVG has parts that are not allowed (scripts or links).');
    if (req.body.length > 3 * 1024 * 1024) return bad(res, 'Please choose a picture under 3 MB.');
    const old = assetOf(k);
    if (old) await fs.promises.rename(old.p, path.join(DIR, `${ASSETS[k]}-old-${Date.now().toString(36)}.${old.ext}`)).catch(() => {});
    await fs.promises.writeFile(path.join(DIR, `${ASSETS[k]}.${t.ext}`), req.body, { mode: 0o600 });
    audit(who(req), k === 'signature' ? 'letters-signature-changed' : 'letters-stamp-changed', k);
    const a = assetOf(k);
    res.json({ url: `/api/admin/letters/asset/${k}?v=${a.v}` });
  });

  // The clock: deleted letters go for good after 30 days (their scans too).
  async function tick() {
    const d = store.get();
    const gone = d.letters.filter((l) => l.deletedAt && Date.now() - Date.parse(l.deletedAt) > KEEP_DELETED);
    if (!gone.length) return;
    for (const l of gone) if (l.scan) await fs.promises.unlink(path.join(DIR, l.scan.file)).catch(() => {});
    d.letters = d.letters.filter((l) => !gone.includes(l));
    await store.set(d);
  }
  setInterval(() => tick().catch(() => {}), 6 * 3600e3).unref();

  // Full backups carry the letters, their scans, the signature and the stamp. A restore adds what is missing.
  function addToBackup(zip, opts) {
    zip.addFile('letters.json', Buffer.from(JSON.stringify(store.get(), null, 1)));
    // The nightly (light) backup keeps the signature and stamp but leaves the scans out (13 Dec 2026).
    for (const f of fs.readdirSync(DIR)) if ((FILE.test(f) && !(opts && opts.light && /^scan-/.test(f))) || /^(signature|stamp|stamp-scan)\.(svg|png|jpg|webp)$/.test(f)) zip.addLocalFile(path.join(DIR, f), 'letters/');
  }
  async function restoreFromBackup(read, readFile) {
    const old = read('letters.json');
    if (!old || !Array.isArray(old.letters)) return {};
    const d = store.get();
    const have = new Set(d.letters.map((l) => l.id));
    const add = old.letters.filter((l) => l && l.id && !have.has(l.id) && (l.kind === 'written' || l.kind === 'scan'));
    for (const l of add) {
      if (!l.scan) continue;
      if (!FILE.test(l.scan.file)) { l.scan = null; continue; }
      const buf = readFile && readFile(`letters/${l.scan.file}`);
      if (buf) await fs.promises.writeFile(path.join(DIR, l.scan.file), buf, { mode: 0o600 });
    }
    for (const k of Object.keys(ASSETS)) {
      if (assetOf(k) || !readFile) continue;
      for (const ext of ['svg', 'png', 'jpg', 'webp']) {
        const buf = readFile(`letters/${ASSETS[k]}.${ext}`);
        if (buf && sniff(buf)) { await fs.promises.writeFile(path.join(DIR, `${ASSETS[k]}.${ext}`), buf, { mode: 0o600 }); break; }
      }
    }
    if (add.length) { d.letters = d.letters.concat(add); await store.set(d); }
    return add.length ? { letters: add.length } : {};
  }

  return { addToBackup, restoreFromBackup, tick, nextRef };
};
