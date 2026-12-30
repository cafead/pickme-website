'use strict';
/*
 * A page kept on the server as a folder of plain files that arrives as one ZIP (26 Dec 2026: taken out of garden.js,
 * so the garden design and the 3D tour share it). Reads the ZIP with Node's own zlib, checks every name, kind and size
 * before anything is written, and makes the small admin pages around it.
 * x: { str, admin, what (its name in messages), kinds (the kinds of file in words), back (the admin tile's name),
 *      locked (said to people who are not logged in), types (more kinds of file: { extension: content type }) }
 */
const crypto = require('crypto');
const zlib = require('zlib');

module.exports = function zipSite(x) {
  const { str, admin } = x;
  const TYPES = {
    html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
    css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8',
    ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2',
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', ico: 'image/x-icon',
    ...(x.types || {}),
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
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // A plain admin page made here (no cafe data, no notes in it). Its one script runs only with this answer's own nonce.
  function plainPage(res, status, title, bodyHtml, script) {
    const nonce = crypto.randomBytes(16).toString('base64');
    res.status(status);
    res.set('Content-Security-Policy', `default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'`);
    res.type('html').send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>${esc(title)}</title><link rel="icon" href="/img/logo.png">
<style>body{margin:0;background:#FBF6EE;color:#3B2A1A;font:16px/1.6 -apple-system,"Segoe UI",Roboto,Arial,sans-serif}main{width:min(640px,100% - 32px);margin:48px auto}h1{font:500 1.7rem Georgia,serif;margin:0 0 8px}a{color:#7A5A22}p{color:#4E3D2C}.b{display:inline-block;margin:8px 8px 0 0;padding:11px 18px;border-radius:10px;border:1px solid #7A5A22;background:#7A5A22;color:#fff;font:inherit;text-decoration:none;cursor:pointer}.b.q{background:transparent;color:#7A5A22}.b[disabled]{opacity:.5}#msg{min-height:1.6em;font-weight:600}input[type=file]{display:block;margin:14px 0;font:inherit;max-width:100%}small{color:#6F5B48}h2{font:500 1.2rem Georgia,serif;margin:0 0 4px}.box{margin:18px 0;padding:16px 18px;border:1px solid #D9C9A8;border-radius:14px;background:#FFFDF9}.box p{margin:0}details{margin:22px 0 0;padding-top:14px;border-top:1px solid #E1D5C0}summary{cursor:pointer;padding:8px 0;font-weight:600}.key{display:block;box-sizing:border-box;width:100%;padding:11px 12px;border:1px solid #C9BBA3;border-radius:10px;font:14px/1.4 ui-monospace,Menlo,monospace}</style></head>
<body><main>${bodyHtml}</main>${script ? `<script nonce="${nonce}">${script}</script>` : ''}</body></html>`);
  }
  // The owner guard answers JSON ("Please log in."). For a page a person opens, the same refusal is a small page with a link to the admin.
  function adminPage(req, res, next) {
    const shim = Object.create(res);
    shim.json = () => plainPage(res, 401, 'Please log in', `<h1>Please log in</h1><p>${esc(x.locked)} Log in to the cafe admin as the owner, then open "${esc(x.back)}" again.</p><p><a class="b" href="/admin">Go to the admin</a></p>`);
    admin(req, shim, next);
  }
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
  // top: the file that must lie at the top (the 3D pages: index.html; the furniture collection: collection.json).
  function planBundle(buf, top = 'index.html', most = MAX_FILES) {
    const all = zipEntries(buf);
    // Folders, and the extras a Mac adds (__MACOSX, .DS_Store), are passed over.
    const files = all.filter((e) => !e.name.endsWith('/') && !e.name.split('/').some((s) => s === '.DS_Store' || s.startsWith('._') || s === '__MACOSX'));
    let base = '';
    if (!files.some((e) => e.name === top)) {
      const tops = [...new Set(files.map((e) => e.name.split('/')[0]))];
      if (tops.length !== 1 || !files.some((e) => e.name === `${tops[0]}/${top}`)) throw new Error('That ZIP has no ' + top + ' at its top. Choose the ZIP of the ' + x.what + ' folder.');
      base = `${tops[0]}/`;
    }
    if (files.length > most) throw new Error('That ZIP has too many files.');
    let total = 0;
    const plan = [];
    for (const e of files) {
      const rel = e.name.slice(base.length);
      const f = e.name.startsWith(base) && !e.name.includes('\\') ? safeParts(rel) : null;
      if (!f) throw new Error(`"${str(e.name, 80)}" cannot be part of the page (only ${x.kinds}, with plain names).`);
      if (e.link || (e.flags & 1) || (e.method !== 0 && e.method !== 8)) throw new Error(`"${str(e.name, 80)}" is packed in a way that cannot be read here.`);
      if (e.usize > MAX_ONE) throw new Error(`"${str(e.name, 80)}" is too large.`);
      total += e.usize;
      if (total > MAX_ALL) throw new Error('The files in that ZIP are too large together.');
      if (plan.some((q) => q.rel.toLowerCase() === rel.toLowerCase())) throw new Error(`"${str(e.name, 80)}" is in the ZIP twice.`);
      plan.push({ e, rel, parts: f.parts });
    }
    return { plan, total };
  }
  return { TYPES, safeParts, esc, plainPage, adminPage, zipData, planBundle };
};
