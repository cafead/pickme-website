'use strict';
/*
 * Garden design (24 Dec 2026, owner): the private 3D garden walkthrough with its notes, inside the admin.
 *
 * - Page /admin/garden/ (owner logins only). The page is a folder of plain files (index.html, css/, js/, lib/, fonts/,
 *   img/, pics/) kept ONLY on the server in DATA_DIR/garden/site/. It is never in public/ and never in this public
 *   repository. Every file is served only to an owner login; anyone else gets "Please log in.".
 * - The bundle is put there from the page /admin/garden/upload (a ZIP of the folder, read with Node's own zlib, no
 *   package needed) or with tools/unpack-garden.js. Until then /admin/garden/ says it is not uploaded yet.
 * - Notes on the design (the page's "review layer", its js/review-store.js) are kept in garden-notes.json:
 *     GET    /api/admin/garden/notes          { notes: [note] }
 *     POST   /api/admin/garden/notes          the whole note with its id (writes it, or writes it again: no doubles)
 *     PATCH  /api/admin/garden/notes/:id      only the fields that changed (404 when the note is gone)
 *     DELETE /api/admin/garden/notes/:id      (fine when it is gone already)
 *     GET    /api/admin/garden/notes.txt      the notes as plain text, to copy and send to the designer
 *     GET    /api/admin/garden/status         is the bundle there, how many files, how many notes
 *     POST   /api/admin/garden/bundle         the ZIP itself as the body (owner only)
 *   A note: { id, n, kind: '3d' | 'pic' | 'section' | 'general', section, detail?, text, by, at, status: 'open' | 'done',
 *     p? [x,y,z], view? { pos [x,z], yaw, pitch, mode?, time?, door? } (kind 3d), pic?, uv? [u,v] (kind pic), updatedAt }.
 *   Notes are text. The server never puts them into HTML; the page shows them as text only.
 * - File: garden-notes.json { notes[], deleted[] }. A deleted note is kept in deleted[] (the newest 500), so nothing
 *   typed is lost by a wrong tap; a deleted id is never written again by a phone that was offline.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

module.exports = function garden(x) {
  const { app, Store, str, bad, admin, audit, who, DATA_DIR } = x;
  const express = x.express || require('express');
  const DIR = path.join(DATA_DIR, 'garden');
  const SITE = path.join(DIR, 'site');
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  // An upload that stopped half way leaves a folder site.new-...: remove it.
  for (const f of fs.readdirSync(DIR)) if (/^site\.new-[a-z0-9]+$/.test(f)) fs.rmSync(path.join(DIR, f), { recursive: true, force: true });
  const store = new Store('garden-notes.json', { notes: [], deleted: [] });
  {
    const d = store.get();
    if (!d || typeof d !== 'object' || !Array.isArray(d.notes)) store.set({ notes: [], deleted: [] });
    else if (!Array.isArray(d.deleted)) d.deleted = [];
  }

  /* ---------- the notes ---------- */
  const MAX_NOTES = 2000;
  const KEEP_DELETED = 500;
  const KINDS = ['3d', 'pic', 'section', 'general'];
  const ID = /^[A-Za-z0-9_-]{1,64}$/;
  const SECTION = /^[a-z0-9][a-z0-9_-]{0,31}$/;
  const LEN = { text: 4000, by: 60, detail: 40, pic: 120 };
  const POST_FIELDS = ['id', 'n', 'kind', 'section', 'detail', 'text', 'by', 'at', 'status', 'p', 'view', 'pic', 'uv', 'updatedAt'];
  const PATCH_FIELDS = ['section', 'detail', 'text', 'by', 'status', 'p', 'view', 'pic', 'uv', 'updatedAt'];
  const VIEW_FIELDS = ['pos', 'yaw', 'pitch', 'mode', 'time', 'door'];
  const ORDER = ['id', 'n', 'kind', 'section', 'detail', 'text', 'by', 'at', 'status', 'p', 'view', 'pic', 'uv', 'updatedAt'];
  const fin = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9;
  const nums = (v, n) => Array.isArray(v) && v.length === n && v.every(fin);
  const now = () => new Date().toISOString();
  // A time the page sent: kept when it reads as a time and is not in the future (a wrong phone clock), else the server's.
  const time = (v) => {
    const t = typeof v === 'string' && v.length <= 40 ? Date.parse(v) : NaN;
    return Number.isFinite(t) && t > 0 && t < Date.now() + 5 * 60e3 ? new Date(t).toISOString() : '';
  };
  // Text as typed: line breaks stay, other control characters go. Never trimmed to fit: too long is refused.
  const text = (v, max) => {
    if (typeof v !== 'string') return null;
    const s = v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '');
    return s.length <= max ? s : null;
  };
  // Checks what came in. Gives { v: the clean fields } or { error: what is wrong }. Only known fields, each of its own kind.
  function check(b, fields, kind) {
    if (!b || typeof b !== 'object' || Array.isArray(b)) return { error: 'Send the note as a JSON object.' };
    const v = {};
    for (const k of Object.keys(b)) if (!fields.includes(k)) return { error: `"${str(k, 30)}" is not a field of a note that can be set here.` };
    const has = (k) => Object.prototype.hasOwnProperty.call(b, k);
    if (has('id')) { if (typeof b.id !== 'string' || !ID.test(b.id)) return { error: 'The note id is not valid.' }; v.id = b.id; }
    if (has('n')) { if (!(Number.isInteger(b.n) && b.n > 0 && b.n < 1e7)) return { error: 'The note number is not valid.' }; v.n = b.n; }
    if (has('kind')) { if (!KINDS.includes(b.kind)) return { error: 'The kind of note is not known.' }; v.kind = b.kind; }
    const k3 = (v.kind || kind) === '3d', kp = (v.kind || kind) === 'pic';
    if (has('section')) { if (typeof b.section !== 'string' || !SECTION.test(b.section)) return { error: 'The section is not valid.' }; v.section = b.section; }
    if (has('status')) { if (b.status !== 'open' && b.status !== 'done') return { error: 'The status must be open or done.' }; v.status = b.status; }
    for (const k of ['text', 'by', 'detail', 'pic']) {
      if (!has(k)) continue;
      const s = text(b[k], LEN[k]);
      if (s == null) return { error: `"${k}" must be text of at most ${LEN[k]} letters.` };
      v[k] = k === 'text' ? s : s.replace(/\s+/g, ' ').trim();
    }
    if (has('text') && !v.text.trim()) return { error: 'The note has no text.' };
    if (has('pic') && !kp) return { error: 'Only a note on a picture has "pic".' };
    for (const k of ['at', 'updatedAt']) {
      if (!has(k)) continue;
      if (typeof b[k] !== 'string' || b[k].length > 40 || !Number.isFinite(Date.parse(b[k]))) return { error: `"${k}" is not a time.` };
      v[k] = time(b[k]) || now();
    }
    if (has('p')) {
      if (!k3) return { error: 'Only a note marked in 3D has "p".' };
      if (!nums(b.p, 3)) return { error: '"p" must be three numbers.' };
      v.p = b.p.slice();
    }
    if (has('uv')) {
      if (!kp) return { error: 'Only a note on a picture has "uv".' };
      if (!nums(b.uv, 2)) return { error: '"uv" must be two numbers.' };
      v.uv = b.uv.map((u) => Math.max(0, Math.min(1, u)));
    }
    if (has('view')) {
      const w = b.view;
      if (!k3) return { error: 'Only a note marked in 3D has "view".' };
      if (!w || typeof w !== 'object' || Array.isArray(w) || Object.keys(w).some((k) => !VIEW_FIELDS.includes(k))) return { error: '"view" is not valid.' };
      if (!nums(w.pos, 2) || (w.yaw !== undefined && !fin(w.yaw)) || (w.pitch !== undefined && !fin(w.pitch))) return { error: '"view" needs finite numbers.' };
      if ((w.mode !== undefined && w.mode !== 'now' && w.mode !== 'new') || (w.time !== undefined && w.time !== 'day' && w.time !== 'evening') || (w.door !== undefined && typeof w.door !== 'boolean')) return { error: '"view" is not valid.' };
      v.view = { pos: w.pos.slice(), yaw: w.yaw || 0, pitch: Math.max(-1.5, Math.min(1.5, w.pitch || 0)) };
      for (const k of ['mode', 'time', 'door']) if (w[k] !== undefined) v.view[k] = w[k];
    }
    return { v };
  }
  // The note as it is kept and sent: the agreed field order, empty optional fields left out.
  function tidy(n) {
    const out = {};
    for (const k of ORDER) {
      if (n[k] === undefined || (k === 'detail' && !n[k])) continue;
      if ((k === 'p' || k === 'view') && n.kind !== '3d') continue;
      if ((k === 'pic' || k === 'uv') && n.kind !== 'pic') continue;
      out[k] = n[k];
    }
    return out;
  }
  const newest = (a, b) => (Date.parse(a) >= Date.parse(b) ? a : b);
  const gone = (res) => res.status(404).json({ error: 'That note is not here any more.' });
  const label = (n) => `#${n.n} ${n.section}`;
  // Small bodies only (a note is a few KB). A body that is not JSON or is too large gets a plain answer.
  const body = express.json({ limit: '64kb' });
  const bodyError = (err, req, res, next) => { // eslint-disable-line no-unused-vars
    const big = err && err.type === 'entity.too.large';
    res.status(big ? 413 : 400).json({ error: big ? 'That is too large.' : 'That could not be read.' });
  };
  // Every change below happens in one go (nothing is awaited between reading and changing the list), so two people
  // saving at the same moment cannot lose each other's note; Store writes the file one write after the other.

  app.get('/api/admin/garden/notes', admin, (req, res) => {
    res.json({ notes: store.get().notes });
  });

  app.post('/api/admin/garden/notes', admin, body, async (req, res) => {
    const c = check(req.body, POST_FIELDS);
    if (c.error) return bad(res, c.error);
    const v = c.v;
    if (!v.id) return bad(res, 'The note needs its id.');
    if (!v.kind) return bad(res, 'The note needs its kind.');
    if (v.text === undefined) return bad(res, 'The note has no text.');
    const d = store.get();
    if (d.deleted.some((n) => n.id === v.id)) return gone(res); // deleted by someone: a phone that was offline lets it go
    const stamp = now();
    const old = d.notes.find((n) => n.id === v.id);
    let note;
    if (old) {
      // The same note sent again (the first answer did not arrive): one note, never two. Number and time stay.
      note = tidy({ ...old, ...v, n: old.n, kind: old.kind, at: old.at, updatedAt: newest(v.updatedAt || stamp, old.updatedAt) });
      d.notes[d.notes.indexOf(old)] = note;
    } else {
      if (d.notes.length >= MAX_NOTES) return bad(res, `There are ${MAX_NOTES} notes already. Delete some first.`);
      // Two people can pick the same number at the same moment: the second one gets the next free number.
      let max = 0; for (const n of d.notes) if (n.n > max) max = n.n;
      const num = v.n && !d.notes.some((n) => n.n === v.n) ? v.n : max + 1;
      const at = v.at || stamp;
      note = tidy({ section: 'other', by: '', status: 'open', ...v, n: num, at, updatedAt: newest(v.updatedAt || at, at) });
      d.notes.push(note);
      audit(who(req), 'garden-note-added', label(note));
    }
    await store.set(d);
    res.json({ ok: true, note });
  }, bodyError);

  app.patch('/api/admin/garden/notes/:id', admin, body, async (req, res) => {
    const id = String(req.params.id);
    if (!ID.test(id)) return bad(res, 'The note id is not valid.');
    const d = store.get();
    const old = d.notes.find((n) => n.id === id);
    if (!old) return gone(res);
    const c = check(req.body, PATCH_FIELDS, old.kind);
    if (c.error) return bad(res, c.error);
    const v = c.v;
    if (!Object.keys(v).some((k) => k !== 'updatedAt')) return bad(res, 'Nothing to change.');
    const note = tidy({ ...old, ...v, updatedAt: newest(v.updatedAt || now(), old.updatedAt) });
    d.notes[d.notes.indexOf(old)] = note;
    await store.set(d);
    if (v.status && v.status !== old.status) audit(who(req), v.status === 'done' ? 'garden-note-done' : 'garden-note-reopened', label(note));
    res.json({ ok: true, note });
  }, bodyError);

  app.delete('/api/admin/garden/notes/:id', admin, async (req, res) => {
    const id = String(req.params.id);
    if (!ID.test(id)) return bad(res, 'The note id is not valid.');
    const d = store.get();
    const old = d.notes.find((n) => n.id === id);
    if (!old) return res.json({ ok: true, gone: true });
    d.notes = d.notes.filter((n) => n !== old);
    d.deleted.push({ ...old, deletedAt: now(), deletedBy: who(req) });
    if (d.deleted.length > KEEP_DELETED) d.deleted = d.deleted.slice(-KEEP_DELETED);
    await store.set(d);
    audit(who(req), 'garden-note-deleted', label(old));
    res.json({ ok: true });
  });

  /* ---------- the notes as plain text, for the designer ---------- */
  // Section names are read from the uploaded page (js/review-data.js: { id: 'fence', label: 'Fence' }); without it the ids are shown.
  let labels = { at: 0, map: {} };
  function sectionNames() {
    try {
      const f = path.join(SITE, 'js', 'review-data.js');
      const m = fs.statSync(f).mtimeMs;
      if (m !== labels.at) {
        const map = {};
        const re = /\{\s*id:\s*'([a-z0-9_-]{1,32})'\s*,\s*label:\s*'([^'\\\n]{1,80})'/g;
        const src = fs.readFileSync(f, 'utf8').slice(0, 200000);
        for (let r = re.exec(src); r; r = re.exec(src)) map[r[1]] = r[2];
        labels = { at: m, map };
      }
    } catch { labels = { at: 0, map: {} }; }
    return labels.map;
  }
  const when = (iso) => {
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return '';
    return new Date(t).toLocaleString('en-GB', { timeZone: 'Asia/Kathmandu', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  };
  const WHERE = { '3d': 'marked in the 3D view', pic: 'on a picture', section: 'about a section', general: 'general' };
  function notesText(only) {
    const names = sectionNames();
    const all = store.get().notes.slice().sort((a, b) => a.n - b.n);
    const one = (n) => {
      const head = [`#${n.n}`, names[n.section] || n.section];
      if (n.detail) head.push(n.detail);
      const where = n.kind === 'pic' && n.pic ? `on the picture ${n.pic}` : WHERE[n.kind] || '';
      const lines = [head.join(' | ')];
      for (const l of String(n.text || '').split(/\r?\n/)) lines.push('    ' + l);
      lines.push(`    (${[n.by ? `by ${n.by}` : 'no name', when(n.at), where].filter(Boolean).join(', ')}${n.status === 'done' && n.updatedAt !== n.at ? `; done ${when(n.updatedAt)}` : ''})`);
      return lines.join('\n');
    };
    const open = all.filter((n) => n.status !== 'done');
    const done = all.filter((n) => n.status === 'done');
    const out = ['Garden design: notes', `Written out ${when(now())} (Nepal time). ${open.length} open, ${done.length} done.`, ''];
    if (only !== 'done') out.push(`OPEN (${open.length})`, '', ...(open.length ? open.map(one).join('\n\n').split('\n') : ['    None.']), '');
    if (only !== 'open') out.push(`DONE (${done.length})`, '', ...(done.length ? done.map(one).join('\n\n').split('\n') : ['    None.']), '');
    return out.join('\n');
  }
  app.get('/api/admin/garden/notes.txt', admin, (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    res.set('X-Robots-Tag', 'noindex, nofollow');
    res.set('X-Content-Type-Options', 'nosniff');
    if (req.query.dl) res.attachment('garden-notes.txt');
    res.type('text/plain; charset=utf-8').send(notesText(req.query.only === 'open' ? 'open' : req.query.only === 'done' ? 'done' : ''));
  });

  /* ---------- the page's files: only for an owner login, only from DATA_DIR/garden/site ---------- */
  const TYPES = {
    html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
    css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8',
    ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2',
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', ico: 'image/x-icon',
  };
  // One part of a path: letters, digits, dot, dash, underscore, space; never starts with a dot (so no "." and no "..").
  const PART = /^[A-Za-z0-9_][A-Za-z0-9._ -]{0,99}$/;
  function safeParts(rel) {
    if (typeof rel !== 'string' || !rel || rel.length > 300) return null;
    const parts = rel.split('/');
    if (parts.length > 8 || parts.some((p) => !PART.test(p))) return null;
    const ext = (/\.([A-Za-z0-9]{1,5})$/.exec(parts[parts.length - 1]) || [])[1];
    if (!ext || !TYPES[ext.toLowerCase()]) return null;
    return { parts, type: TYPES[ext.toLowerCase()] };
  }
  // The page may load only its own files and talk only to this website. GARDEN_CSP=off (a variable) leaves this out.
  const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
  function pageHeaders(req, res, next) {
    res.set('Cache-Control', 'private, no-cache'); // as the other admin pages (no-cache), and never kept by anything in between (private)
    res.set('X-Robots-Tag', 'noindex, nofollow');
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Cross-Origin-Resource-Policy', 'same-origin');
    next();
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // A plain admin page made here (no cafe data, no notes in it). Its one script runs only with this answer's own nonce.
  function plainPage(res, status, title, bodyHtml, script) {
    const nonce = crypto.randomBytes(16).toString('base64');
    res.status(status);
    res.set('Content-Security-Policy', `default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'`);
    res.type('html').send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>${esc(title)}</title><link rel="icon" href="/img/logo.png">
<style>body{margin:0;background:#FBF6EE;color:#3B2A1A;font:16px/1.6 -apple-system,"Segoe UI",Roboto,Arial,sans-serif}main{width:min(640px,100% - 32px);margin:48px auto}h1{font:500 1.7rem Georgia,serif;margin:0 0 8px}a{color:#7A5A22}p{color:#4E3D2C}.b{display:inline-block;margin:8px 8px 0 0;padding:11px 18px;border-radius:10px;border:1px solid #7A5A22;background:#7A5A22;color:#fff;font:inherit;text-decoration:none;cursor:pointer}.b.q{background:transparent;color:#7A5A22}.b[disabled]{opacity:.5}#msg{min-height:1.6em;font-weight:600}input[type=file]{display:block;margin:14px 0;font:inherit;max-width:100%}small{color:#6F5B48}</style></head>
<body><main>${bodyHtml}</main>${script ? `<script nonce="${nonce}">${script}</script>` : ''}</body></html>`);
  }
  // The owner guard answers JSON ("Please log in."). For a page a person opens, the same refusal is a small page with a link to the admin.
  function adminPage(req, res, next) {
    const shim = Object.create(res);
    shim.json = () => plainPage(res, 401, 'Please log in', '<h1>Please log in</h1><p>The garden design is private. Log in to the cafe admin as the owner, then open "Garden design" again.</p><p><a class="b" href="/admin">Go to the admin</a></p>');
    admin(req, shim, next);
  }
  const hasIndex = () => { try { return fs.statSync(path.join(SITE, 'index.html')).isFile(); } catch { return false; } };
  function siteInfo() {
    let files = 0, bytes = 0;
    const walk = (dir, depth) => {
      if (depth > 8) return;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.isDirectory()) walk(path.join(dir, e.name), depth + 1);
        else if (e.isFile()) { files += 1; bytes += fs.statSync(path.join(dir, e.name)).size; }
      }
    };
    if (!hasIndex()) return { uploaded: false, files: 0, bytes: 0, uploadedAt: '', api: false };
    walk(SITE, 0);
    let api = false;
    try { api = /<meta\s+name="garden-api"\s+content="\/api\/admin\/garden"\s*\/?>/.test(fs.readFileSync(path.join(SITE, 'index.html'), 'utf8').slice(0, 20000)); } catch { /* shown as not connected */ }
    return { uploaded: true, files, bytes, uploadedAt: fs.statSync(SITE).mtime.toISOString(), api };
  }
  const UPLOAD_JS = `
var f=document.getElementById('zip'),b=document.getElementById('go'),m=document.getElementById('msg');
b.addEventListener('click',function(){
  var file=f.files&&f.files[0];
  if(!file){m.textContent='Choose the ZIP file first.';return;}
  b.disabled=true;m.textContent='Uploading. Please wait and keep this page open.';
  fetch('/api/admin/garden/bundle',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/zip'},body:file})
    .then(function(r){return r.json().catch(function(){return {};}).then(function(j){return {ok:r.ok,status:r.status,j:j};});})
    .then(function(o){
      b.disabled=false;
      if(o.ok){m.textContent='Done: '+o.j.files+' files are on the server.'+(o.j.warning?' '+o.j.warning:'')+' Opening the garden design.';setTimeout(function(){location.href='/admin/garden/';},o.j.warning?6000:1200);}
      else m.textContent=o.status===401?'Please log in to the admin again, then come back.':(o.j&&o.j.error)||'The upload did not work. Please try again.';
    })
    .catch(function(){b.disabled=false;m.textContent='The upload did not get through. Check the internet and try again.';});
});`;
  function uploadPage(res, first) {
    const i = siteInfo();
    plainPage(res, 200, 'Garden design', `<p><a href="/admin">Admin</a></p><h1>Garden design</h1>
${first ? '<p><strong>The garden design is not uploaded yet.</strong> Choose the file garden-site.zip (the folder of the page as one ZIP) and press Upload. It is kept on the server only and shown only to owner logins.</p>'
    : `<p>The garden design is on the server: ${i.files} files, ${(i.bytes / 1048576).toFixed(1)} MB, put there ${esc(when(i.uploadedAt))}.${i.api ? '' : ' <strong>This copy is not connected to the shared notes</strong> (its index.html has no garden-api line), so notes stay on each device.'} A new ZIP takes the place of all of it; the notes stay.</p>`}
<input type="file" id="zip" accept=".zip,application/zip" aria-label="The ZIP file of the garden design">
<button type="button" class="b" id="go">Upload</button>${first ? '' : '<a class="b q" href="/admin/garden/">Open the garden design</a>'}<a class="b q" href="/api/admin/garden/notes.txt">Notes as text</a>
<p id="msg" role="status" aria-live="polite"></p><p><small>Only upload the ZIP made for this page: what is in it runs inside your owner login.</small></p>`, UPLOAD_JS);
  }

  app.get('/admin/garden/upload', pageHeaders, adminPage, (req, res) => uploadPage(res, !hasIndex()));
  app.get(['/admin/garden', '/admin/garden/index.html'], pageHeaders, adminPage, (req, res) => {
    // The page's own links are relative (css/app.css, js/main.js): the address must end with a slash.
    if (!/^\/admin\/garden\/(index\.html)?$/.test(req.path)) return res.redirect(302, '/admin/garden/');
    if (!hasIndex()) return uploadPage(res, true);
    if (process.env.GARDEN_CSP !== 'off') res.set('Content-Security-Policy', CSP);
    res.type(TYPES.html).sendFile('index.html', { root: SITE, dotfiles: 'deny', cacheControl: false }, (e) => { if (e && !res.headersSent) res.status(404).type('txt').send('Not found.'); });
  });
  app.get('/admin/garden/*', pageHeaders, admin, async (req, res) => {
    const none = () => res.status(404).type('txt').send('Not found.');
    const f = safeParts(req.params[0]);
    if (!f) return none();
    // Also when a link inside the folder points out of it: the real place of the file must be inside the folder.
    let real = '', root = '';
    try { root = await fs.promises.realpath(SITE); real = await fs.promises.realpath(path.join(SITE, ...f.parts)); } catch { return none(); }
    if (!real.startsWith(root + path.sep)) return none();
    if (process.env.GARDEN_CSP !== 'off') res.set('Content-Security-Policy', CSP);
    res.type(f.type).sendFile(path.relative(root, real), { root, dotfiles: 'deny', cacheControl: false }, (e) => { if (e && !res.headersSent) none(); });
  });

  /* ---------- putting the bundle on the server: a ZIP, read here with zlib (stored or deflated files only) ---------- */
  const MAX_FILES = 600, MAX_ONE = 40 * 1048576, MAX_ALL = 150 * 1048576;
  const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i += 1) { let c = i; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
  const crc32 = (buf) => { let c = 0xffffffff; for (let i = 0; i < buf.length; i += 1) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  // The list of files in a ZIP (from its directory at the end). Throws a plain message when the file is not a usable ZIP.
  function zipEntries(buf) {
    const no = (m) => { throw new Error(m || 'That file is not a ZIP that can be read.'); };
    if (!Buffer.isBuffer(buf) || buf.length < 22) no();
    let end = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i -= 1) if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break; }
    if (end < 0) no();
    const count = buf.readUInt16LE(end + 10), size = buf.readUInt32LE(end + 12), start = buf.readUInt32LE(end + 16);
    if (count === 0xffff || start === 0xffffffff || start + size > end) no('That ZIP is of a kind that cannot be read here (too large or split).');
    if (count > MAX_FILES * 3) no('That ZIP has too many files.');
    const list = [];
    let p = start;
    for (let i = 0; i < count; i += 1) {
      if (p + 46 > end || buf.readUInt32LE(p) !== 0x02014b50) no();
      const flags = buf.readUInt16LE(p + 8), method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16);
      const csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24);
      const nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32);
      const mode = buf.readUInt32LE(p + 38) >>> 16, off = buf.readUInt32LE(p + 42);
      if (p + 46 + nl > end) no();
      const name = buf.slice(p + 46, p + 46 + nl).toString('utf8');
      p += 46 + nl + el + cl;
      list.push({ name, flags, method, crc, csize, usize, off, link: (mode & 0o170000) === 0o120000 });
    }
    return list;
  }
  function zipData(buf, e) {
    const no = () => { throw new Error(`"${e.name}" in the ZIP could not be read.`); };
    if (e.off + 30 > buf.length || buf.readUInt32LE(e.off) !== 0x04034b50) no();
    const from = e.off + 30 + buf.readUInt16LE(e.off + 26) + buf.readUInt16LE(e.off + 28);
    if (from + e.csize > buf.length) no();
    const raw = buf.slice(from, from + e.csize);
    let out;
    if (e.method === 0) out = raw;
    else { try { out = zlib.inflateRawSync(raw, { maxOutputLength: e.usize + 1 }); } catch { no(); } }
    if (out.length !== e.usize || crc32(out) !== e.crc) no();
    return out;
  }
  // What goes into the folder: every file checked first (names, kinds, sizes), nothing written before all is well.
  function planBundle(buf) {
    const all = zipEntries(buf);
    // Folders, and the extras a Mac adds (__MACOSX, .DS_Store), are passed over.
    const files = all.filter((e) => !e.name.endsWith('/') && !e.name.split('/').some((s) => s === '.DS_Store' || s.startsWith('._') || s === '__MACOSX'));
    let base = '';
    if (!files.some((e) => e.name === 'index.html')) {
      const tops = [...new Set(files.map((e) => e.name.split('/')[0]))];
      if (tops.length !== 1 || !files.some((e) => e.name === `${tops[0]}/index.html`)) throw new Error('That ZIP has no index.html at its top. Choose the ZIP of the garden design folder.');
      base = `${tops[0]}/`;
    }
    if (files.length > MAX_FILES) throw new Error('That ZIP has too many files.');
    let total = 0;
    const plan = [];
    for (const e of files) {
      const rel = e.name.slice(base.length);
      const f = e.name.startsWith(base) && !e.name.includes('\\') ? safeParts(rel) : null;
      if (!f) throw new Error(`"${str(e.name, 80)}" cannot be part of the page (only html, js, css, fonts and pictures, with plain names).`);
      if (e.link || (e.flags & 1) || (e.method !== 0 && e.method !== 8)) throw new Error(`"${str(e.name, 80)}" is packed in a way that cannot be read here.`);
      if (e.usize > MAX_ONE) throw new Error(`"${str(e.name, 80)}" is too large.`);
      total += e.usize;
      if (total > MAX_ALL) throw new Error('The files in that ZIP are too large together.');
      if (plan.some((q) => q.rel.toLowerCase() === rel.toLowerCase())) throw new Error(`"${str(e.name, 80)}" is in the ZIP twice.`);
      plan.push({ e, rel, parts: f.parts });
    }
    return { plan, total };
  }
  let busy = false;
  async function putBundle(buf) {
    const { plan, total } = planBundle(buf);
    const tmp = path.join(DIR, `site.new-${Date.now().toString(36)}`);
    try {
      for (const q of plan) {
        const data = zipData(buf, q.e);
        const to = path.join(tmp, ...q.parts);
        await fs.promises.mkdir(path.dirname(to), { recursive: true, mode: 0o700 });
        await fs.promises.writeFile(to, data, { mode: 0o600, flag: 'wx' });
      }
      // The old copy steps aside (one is kept as site.old), the new one takes its place.
      const old = path.join(DIR, 'site.old');
      await fs.promises.rm(old, { recursive: true, force: true });
      if (fs.existsSync(SITE)) await fs.promises.rename(SITE, old);
      await fs.promises.rename(tmp, SITE);
    } catch (e) {
      await fs.promises.rm(tmp, { recursive: true, force: true }).catch(() => {});
      throw e;
    }
    return { files: plan.length, bytes: total };
  }
  const rawZip = express.raw({ type: () => true, limit: '60mb' });
  const zipError = (err, req, res, next) => { // eslint-disable-line no-unused-vars
    const big = err && err.type === 'entity.too.large';
    res.status(big ? 413 : 400).json({ error: big ? 'That ZIP is too large (60 MB at most).' : 'The upload could not be read.' });
  };
  app.post('/api/admin/garden/bundle', admin, rawZip, async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) return bad(res, 'Choose the ZIP file of the garden design.');
    if (busy) return res.status(409).json({ error: 'Another upload is going on. Please wait a moment.' });
    busy = true;
    try {
      const out = await putBundle(req.body);
      const i = siteInfo();
      audit(who(req), 'garden-bundle-uploaded', `${out.files} files`);
      res.json({ ok: true, ...out, api: i.api, warning: i.api ? '' : 'This copy has no garden-api line in its index.html, so notes will stay on each device.' });
    } catch (e) {
      bad(res, e && /ZIP|part of the page|could not be read|too large|twice|packed/.test(e.message) ? e.message : 'That ZIP could not be put on the server. Please try again.');
      if (!(e && /ZIP|part of the page|could not be read|too large|twice|packed/.test(e.message))) console.error('Garden bundle upload failed:', e && e.message);
    } finally { busy = false; }
  }, zipError);
  app.get('/api/admin/garden/status', admin, (req, res) => {
    const d = store.get();
    res.json({ ...siteInfo(), notes: d.notes.length, open: d.notes.filter((n) => n.status !== 'done').length });
  });

  /* ---------- backups (the notes only; the page itself is kept by whoever made it) ---------- */
  function addToBackup(zip) {
    zip.addFile('garden-notes.json', Buffer.from(JSON.stringify(store.get(), null, 1)));
  }
  // Adds notes that are missing; never changes or deletes one that is here.
  async function restoreFromBackup(read) {
    const old = read('garden-notes.json');
    if (!old || typeof old !== 'object' || !Array.isArray(old.notes)) return {};
    const d = store.get();
    const have = new Set(d.notes.concat(d.deleted).map((n) => n.id));
    let added = 0;
    for (const raw of old.notes) {
      if (d.notes.length >= MAX_NOTES) break;
      const c = check(raw, POST_FIELDS);
      if (c.error || !c.v.id || !c.v.kind || c.v.text === undefined || have.has(c.v.id)) continue;
      const at = c.v.at || now();
      d.notes.push(tidy({ section: 'other', by: '', status: 'open', n: d.notes.length + 1, ...c.v, at, updatedAt: c.v.updatedAt || at }));
      have.add(c.v.id); added += 1;
    }
    if (added) await store.set(d);
    return { gardenNotes: added };
  }
  return { addToBackup, restoreFromBackup, notesText, DIR, SITE };
};
