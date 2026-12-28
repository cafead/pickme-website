'use strict';
/*
 * Next build (owner, 5 Dec 2026: "make every chat work like WhatsApp / Messenger, every feature except chat
 * backgrounds"). The parts every chat shares: the customers' chats (chats.json), the team room (team-chat.json) and
 * the private chats (team-dm.json). server/team.js keeps the routes; this file keeps the rules.
 *
 * - Media: photos (several in one message, with a caption), files (PDF, Word, Excel, text) and voice messages are
 *   uploaded first (raw body, POST .../media) and sent as links in the message. Kept in DATA_DIR/chat-media:
 *   names starting with "c" belong to customers' chats and go after CUST_DAYS (5, the rule since 1 Dec 2026), "t" to
 *   the team's chats and go after TEAM_DAYS (60). Never more than MAX_TOTAL on the disk: the oldest go first.
 *   Photos are made smaller on the phone or in the browser before they are sent; the server only checks the type
 *   and the size.
 * - A message can carry: text, photos [{ url, w, h }], file { url, name, size, mime }, voice { url, dur, size },
 *   loc { lat, lng, label }, reply, reacts, fwd (forwarded), mentions (team room), edited (time), deleted
 *   ({ at, by }: "deleted for everyone", nothing else is kept), hide [viewer keys] ("deleted for me"), cid (the
 *   phone's own id for the message, so a message sent again after a lost connection is kept once).
 * - Pins: a chat keeps up to PIN_MAX pinned messages (`pins`, newest first).
 * - Typing and online / last seen: kept in memory (staff among themselves only; customers see "Cafe usually
 *   replies in a few minutes" instead).
 * - Link previews: GET /api/link-preview?u= reads the page's title, description and picture (a day's cache, no
 *   private addresses, 4 seconds, 300 KB at most).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dns = require('dns');
const net = require('net');

module.exports = function chatkit(x) {
  const { app, str, limit, DATA_DIR } = x;
  const DIR = path.join(DATA_DIR || '.', 'chat-media');
  const CUST_DAYS = 5;
  const TEAM_DAYS = 60;
  const MAX_TOTAL = 1.5e9;
  const PIN_MAX = 3;
  const EDIT_MIN = 15;
  const LIMIT = { photo: 6e6, file: 10e6, voice: 4e6 };
  const TYPES = {
    jpg: ['image/jpeg', 'photo'], png: ['image/png', 'photo'], webp: ['image/webp', 'photo'], gif: ['image/gif', 'photo'],
    pdf: ['application/pdf', 'file'], doc: ['application/msword', 'file'], xls: ['application/vnd.ms-excel', 'file'],
    docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'file'],
    xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'file'],
    txt: ['text/plain; charset=utf-8', 'file'], csv: ['text/csv; charset=utf-8', 'file'],
    m4a: ['audio/mp4', 'voice'], aac: ['audio/aac', 'voice'], mp3: ['audio/mpeg', 'voice'], ogg: ['audio/ogg', 'voice'], webm: ['audio/webm', 'voice'], wav: ['audio/wav', 'voice'],
  };
  const FILE_RE = /^[ct][a-f0-9]{24}\.(jpg|png|webp|gif|pdf|docx?|xlsx?|txt|csv|m4a|aac|mp3|ogg|webm|wav)$/;
  const extOfName = (n) => { const m = /\.([a-z0-9]{2,5})$/i.exec(String(n || '')); return m ? m[1].toLowerCase() : ''; };

  // What the bytes really are (never what the phone says). `hint` = the file's name or type, for the kinds that
  // cannot be told apart by their first bytes (Word and Excel; text).
  function sniff(buf, hint, mime) {
    if (!Buffer.isBuffer(buf) || buf.length < 4) return null;
    const head = buf.toString('latin1', 0, 16);
    if (buf[0] === 0x89 && head.slice(1, 4) === 'PNG') return 'png';
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
    if (head.slice(0, 4) === 'RIFF' && head.slice(8, 12) === 'WEBP') return 'webp';
    if (head.slice(0, 4) === 'RIFF' && head.slice(8, 12) === 'WAVE') return 'wav';
    if (head.slice(0, 4) === 'GIF8') return 'gif';
    if (head.slice(0, 5) === '%PDF-') return 'pdf';
    if (head.slice(4, 8) === 'ftyp' && /^(hei|hev|mif|msf|avi)/.test(head.slice(8, 12))) return null; // a photo in Apple's own form, not a voice
    if (head.slice(4, 8) === 'ftyp') return 'm4a'; // also .mp4 / .3gp voice from phones (audio only is played)
    if (head.slice(0, 4) === 'OggS') return 'ogg';
    if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return 'webm';
    if (head.slice(0, 3) === 'ID3') return 'mp3';
    if (buf[0] === 0xff && (buf[1] & 0xf6) === 0xf0) return 'aac'; // ADTS
    if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return 'mp3';
    const e = extOfName(hint);
    if (head.slice(0, 2) === 'PK') return e === 'xlsx' || /sheet/.test(mime || '') ? 'xlsx' : e === 'docx' || /word/.test(mime || '') ? 'docx' : null;
    if (buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0) return e === 'xls' || /excel/.test(mime || '') ? 'xls' : 'doc';
    if ((e === 'txt' || e === 'csv') && !buf.includes(0) && !/<(html|script|svg|iframe)/i.test(buf.toString('utf8', 0, 4000))) return e;
    return null;
  }

  // Upload: `side` 'c' (a customer's chat) or 't' (the team). Answers { url, kind, size, mime, name } or { error }.
  async function save(buf, side, name, mime) {
    const ext = sniff(buf, name, mime);
    if (!ext) return { error: 'That kind of file cannot be sent here. Photos, PDF, Word, Excel, text and voice messages can.' };
    const [type, kind] = TYPES[ext];
    if (buf.length > LIMIT[kind]) return { error: kind === 'photo' ? 'That photo is too big (6 MB at most).' : kind === 'voice' ? 'That voice message is too long.' : 'That file is too big (10 MB at most).' };
    await fs.promises.mkdir(DIR, { recursive: true });
    const file = `${side === 't' ? 't' : 'c'}${crypto.randomBytes(12).toString('hex')}.${ext}`;
    await fs.promises.writeFile(path.join(DIR, file), buf);
    sweepSoon();
    return { url: `/api/chat-media/${file}`, kind, size: buf.length, mime: type.split(';')[0], name: str(name, 120).replace(/[\\/:*?"<>|]/g, '') || `file.${ext}` };
  }
  const mediaFile = (url) => { const m = /^\/api\/chat-media\/([^/?#]+)$/.exec(String(url || '')); return m && FILE_RE.test(m[1]) ? m[1] : ''; };
  const OLD_PHOTO = /^\/api\/chat-photo\/[a-f0-9]{24}\.(jpg|png)$/;
  const known = (url, side) => { const f = mediaFile(url); return f ? (f[0] === side || side === '*') && fs.existsSync(path.join(DIR, f)) : OLD_PHOTO.test(String(url || '')); };
  // A copy for another chat (forwarding): the copy follows the rules of the chat it goes to.
  async function copyFor(url, side) {
    const f = mediaFile(url);
    if (!f) return url;
    if (f[0] === side) return url;
    const to = `${side}${crypto.randomBytes(12).toString('hex')}${path.extname(f)}`;
    try { await fs.promises.copyFile(path.join(DIR, f), path.join(DIR, to)); return `/api/chat-media/${to}`; } catch (e) { return ''; }
  }

  app.get('/api/chat-media/:file', (req, res) => {
    const f = req.params.file;
    if (!FILE_RE.test(f)) return res.sendStatus(404);
    const p = path.join(DIR, f);
    if (!fs.existsSync(p)) return res.status(404).send('This file was removed.');
    const ext = path.extname(f).slice(1);
    res.set('Content-Type', TYPES[ext][0]);
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Cache-Control', 'private, max-age=604800');
    if (TYPES[ext][1] === 'file') {
      const n = str(req.query.n, 120).replace(/[^\w .()-]/g, '_') || f;
      res.set('Content-Disposition', `${ext === 'pdf' ? 'inline' : 'attachment'}; filename="${n}"`);
    }
    res.sendFile(p);
  });

  // Old files go (customers' after 5 days, the team's after 60), and the folder never grows past MAX_TOTAL.
  let sweepTimer = null;
  function sweepSoon() { if (!sweepTimer) sweepTimer = setTimeout(() => { sweepTimer = null; sweep().catch(() => {}); }, 30e3); if (sweepTimer.unref) sweepTimer.unref(); }
  async function sweep() {
    const files = await fs.promises.readdir(DIR).catch(() => []);
    const list = [];
    for (const f of files) {
      if (!FILE_RE.test(f)) continue;
      try {
        const st = await fs.promises.stat(path.join(DIR, f));
        const days = f[0] === 'c' ? CUST_DAYS : TEAM_DAYS;
        if (st.mtimeMs < Date.now() - days * 86400e3) await fs.promises.unlink(path.join(DIR, f)); else list.push({ f, t: st.mtimeMs, n: st.size });
      } catch (e) { /* next time */ }
    }
    let total = list.reduce((s, v) => s + v.n, 0);
    for (const v of list.sort((a, b) => a.t - b.t)) { if (total <= MAX_TOTAL) break; await fs.promises.unlink(path.join(DIR, v.f)).catch(() => {}); total -= v.n; }
  }
  if (process.env.TEAM_CLOCK !== 'off') setInterval(() => sweep().catch(() => {}), 3600e3).unref();
  const exists = (url) => { const f = mediaFile(url); return f ? fs.existsSync(path.join(DIR, f)) : true; };

  /* ---------- what a message carries ---------- */
  const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
  // The parts of a new message from the phone or the browser. `side` = where its files must come from ('c' or 't').
  function input(body, side) {
    const b = body || {};
    const out = { text: str(b.text, 2000) };
    const photos = (Array.isArray(b.photos) ? b.photos : []).slice(0, 10).map((p) => (typeof p === 'string' ? { url: p } : p || {}))
      .filter((p) => known(p.url, side)).map((p) => ({ url: p.url, ...(num(p.w, 1, 20000) ? { w: num(p.w, 1, 20000) } : {}), ...(num(p.h, 1, 20000) ? { h: num(p.h, 1, 20000) } : {}) }));
    if (photos.length) out.photos = photos;
    if (b.file && known(b.file.url, side)) out.file = { url: b.file.url, name: str(b.file.name, 120) || 'File', size: num(b.file.size, 0, 2e7) || 0, mime: str(b.file.mime, 100) };
    if (b.voice && known(b.voice.url, side)) out.voice = { url: b.voice.url, dur: Math.round(num(b.voice.dur, 0, 900) || 0), size: num(b.voice.size, 0, 2e7) || 0 };
    if (b.loc && num(b.loc.lat, -90, 90) !== null && num(b.loc.lng, -180, 180) !== null) out.loc = { lat: Math.round(num(b.loc.lat, -90, 90) * 1e6) / 1e6, lng: Math.round(num(b.loc.lng, -180, 180) * 1e6) / 1e6, label: str(b.loc.label, 120) };
    if (/^[\w-]{6,40}$/.test(b.cid || '')) out.cid = b.cid;
    const has = out.text || out.photos || out.file || out.voice || out.loc;
    return has ? out : null;
  }
  // A short line for lists, notifications and quotes.
  function line(m) {
    if (!m) return '';
    if (m.deleted) return '🚫 This message was deleted';
    const t = String(m.text || '').replace(/\s+/g, ' ');
    if (m.voice) return `🎤 Voice message${m.voice.dur ? ` (${dur(m.voice.dur)})` : ''}`;
    if (m.photos && m.photos.length) return `📷 ${m.photos.length > 1 ? `${m.photos.length} photos` : 'Photo'}${t ? ` · ${t}` : ''}`;
    if (m.photo) return `📷 Photo${t ? ` · ${t}` : ''}`;
    if (m.photoGone && !t) return '📷 Photo (removed after 5 days)';
    if (m.file) return `📄 ${m.file.name}${t ? ` · ${t}` : ''}`;
    if (m.loc) return `📍 Location${m.loc.label ? `: ${m.loc.label}` : ''}`;
    return t;
  }
  const dur = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  // The parts of a stored message every view shows (the quote, reactions and who it is from are each chat's own).
  function rich(m, viewer) {
    if (m.deleted) return { deleted: true, text: '' };
    const gone = (u) => !exists(u);
    return {
      ...(m.photos ? { photos: m.photos.map((p) => (gone(p.url) ? { gone: true } : p)) } : {}),
      ...(m.file ? (gone(m.file.url) ? { file: { name: m.file.name, gone: true } } : { file: m.file }) : {}),
      ...(m.voice ? (gone(m.voice.url) ? { voice: { dur: m.voice.dur, gone: true } } : { voice: m.voice }) : {}),
      ...(m.loc ? { loc: m.loc } : {}),
      ...(m.fwd ? { fwd: true } : {}),
      ...(m.edited ? { edited: m.edited } : {}),
      ...(m.mentions && m.mentions.length ? { mentions: m.mentions } : {}),
      ...(m.cid ? { cid: m.cid } : {}),
      ...(viewer && (m.hide || []).includes(viewer) ? { hidden: true } : {}),
    };
  }
  // Rules for changing a message after it was sent.
  function edit(m, text, mineOk) {
    if (!m || m.deleted) return 'That message is gone.';
    if (!mineOk) return 'You can only change your own messages.';
    if (Date.now() - Date.parse(m.at) > EDIT_MIN * 60e3) return `A message can be changed for ${EDIT_MIN} minutes after it is sent.`;
    const t = str(text, 2000);
    if (!t && !(m.photos || m.file || m.voice || m.loc || m.photo)) return 'Please type the message.';
    m.text = t; m.edited = new Date().toISOString();
    return '';
  }
  function remove(m, by) {
    if (!m) return;
    const keep = { id: m.id, at: m.at, by: m.by, from: m.from, name: m.name, role: m.role, oid: m.oid, photo: undefined, cid: m.cid };
    Object.keys(m).forEach((k) => { delete m[k]; });
    Object.assign(m, Object.fromEntries(Object.entries(keep).filter(([, v]) => v !== undefined)), { text: '', deleted: { at: new Date().toISOString(), by } });
  }
  function hide(m, viewer) { if (m) m.hide = [...new Set([...(m.hide || []), viewer])].slice(-50); }
  function pin(t, id, on) {
    t.pins = (t.pins || []).filter((p) => p !== id);
    if (on) t.pins = [id, ...t.pins].slice(0, PIN_MAX);
  }
  const pinsView = (t) => (t.pins || []).map((id) => t.msgs.find((m) => m.id === id)).filter((m) => m && !m.deleted).map((m) => ({ id: m.id, text: line(m).slice(0, 120) }));
  // The same message sent twice (a phone that lost its connection and sent again) is kept once.
  const dupe = (list, who, cid) => (cid ? list.find((m) => m.cid === cid && (m.by === who || m.from === who)) : null);

  /* ---------- typing, online, last seen (staff among themselves) ---------- */
  const typing = new Map(); // room -> Map(login -> { name, until })
  const lastSeen = new Map(); // login -> ms
  function setTyping(room, who, name, on) {
    const r = typing.get(room) || new Map();
    if (on) r.set(who, { name, until: Date.now() + 6000 }); else r.delete(who);
    typing.set(room, r);
  }
  const typingOf = (room, me) => { const r = typing.get(room); if (!r) return []; const t = Date.now(); return [...r.entries()].filter(([k, v]) => k !== me && v.until > t).map(([, v]) => v.name); };
  const touch = (who) => { if (who) lastSeen.set(who, Date.now()); };
  const presence = (who) => { const t = lastSeen.get(who); return t ? { online: Date.now() - t < 70e3, at: new Date(t).toISOString() } : { online: false, at: '' }; };

  /* ---------- link previews ---------- */
  const cache = new Map();
  const privateIp = (ip) => {
    if (net.isIPv6(ip)) { const v = ip.toLowerCase(); if (v.startsWith('::ffff:')) return privateIp(v.slice(7)); return v === '::1' || v === '::' || /^f[cd]/.test(v) || /^fe[89ab]/.test(v); }
    const p = ip.split('.').map(Number);
    return p[0] === 10 || p[0] === 127 || p[0] === 0 || (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127) || p[0] >= 224;
  };
  async function safeUrl(u) {
    let url;
    try { url = new URL(u); } catch (e) { return null; }
    if (!['http:', 'https:'].includes(url.protocol) || (url.port && !['80', '443'].includes(url.port)) || url.username || url.password) return null;
    const host = url.hostname.replace(/^\[|\]$/g, '');
    const addrs = net.isIP(host) ? [host] : await new Promise((ok) => dns.lookup(host, { all: true }, (e, a) => ok(e ? [] : a.map((v) => v.address))));
    if (!addrs.length || addrs.some(privateIp)) return null;
    return url;
  }
  const meta = (html, re) => { const m = re.exec(html); return m ? m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim() : ''; };
  const og = (html, k) => meta(html, new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]+content=["']([^"']{1,400})`, 'i')) || meta(html, new RegExp(`<meta[^>]+content=["']([^"']{1,400})["'][^>]+(?:property|name)=["']${k}["']`, 'i'));
  async function preview(u) {
    const hit = cache.get(u);
    if (hit && hit.exp > Date.now()) return hit.v;
    let v = null;
    try {
      let url = await safeUrl(u);
      for (let hop = 0; url && hop < 4; hop += 1) {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 4000);
        const r = await fetch(url, { redirect: 'manual', signal: ctl.signal, headers: { 'User-Agent': 'PickMeCafe-LinkPreview/1.0 (+https://pickmecafe.com.np)', Accept: 'text/html' } }).finally(() => clearTimeout(timer));
        if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { url = await safeUrl(new URL(r.headers.get('location'), url).href); continue; }
        if (!r.ok || !/text\/html/i.test(r.headers.get('content-type') || '')) break;
        const reader = r.body.getReader();
        let size = 0; const parts = [];
        while (size < 300e3) { const { done, value } = await reader.read(); if (done) break; parts.push(value); size += value.length; }
        reader.cancel().catch(() => {});
        const html = Buffer.concat(parts.map((p) => Buffer.from(p))).toString('utf8');
        const title = og(html, 'og:title') || meta(html, /<title[^>]*>([^<]{1,300})/i);
        const desc = og(html, 'og:description') || og(html, 'description');
        let image = og(html, 'og:image');
        try { image = image ? new URL(image, url).href : ''; } catch (e) { image = ''; }
        if (!/^https:/.test(image)) image = '';
        if (title) v = { url: url.href, host: url.hostname.replace(/^www\./, ''), title: title.slice(0, 140), desc: desc.slice(0, 220), image };
        break;
      }
    } catch (e) { v = null; }
    cache.set(u, { v, exp: Date.now() + (v ? 86400e3 : 3600e3) });
    if (cache.size > 600) cache.delete(cache.keys().next().value);
    return v;
  }
  app.get('/api/link-preview', limit('linkprev', 300, 15 * 60e3), async (req, res) => {
    const u = str(req.query.u, 600);
    if (!/^https?:\/\//i.test(u)) return res.json({ preview: null });
    res.set('Cache-Control', 'private, max-age=3600');
    res.json({ preview: await preview(u) });
  });

  return { save, input, line, rich, edit, remove, hide, pin, pinsView, dupe, copyFor, setTyping, typingOf, touch, presence, known, sniff, EDIT_MIN, CUST_DAYS, TEAM_DAYS, sweep, privateIp };
};
