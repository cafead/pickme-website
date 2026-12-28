'use strict';
/*
 * Arpana's iPad app (owner, 28 Dec 2026), folder ipad/. The app talks to the website's own routes like the staff app;
 * this file holds only what no other part had:
 *
 * - Signing in once: POST /api/ipad/login gives a token that lasts 10 years and is renewed each time the app opens
 *   (POST /api/admin/ipad/open). The token carries the iPad's own id (payload.dev). readSession() refuses it as soon as that iPad
 *   is signed out in Admin > Staff and security > "iPads signed in" (a lost iPad), whatever the date in the token.
 * - Notes and tasks (ipad-notes.json): made on the iPad, also without internet. The app gives each one its id and sends it
 *   later; the newer change wins (`at`), a deleted one stays as { deleted: true } for 60 days so it cannot come back.
 * - "Ask for a feature" and the automatic bug reports (ipad-reports.json). A crash is sent by the app itself, the same fault
 *   is one row with a count. Texts are cleaned of phone numbers, emails, tokens before they are kept.
 * - GET /api/admin/ipad/today: the kind line for the top of the homepage (the staff app's list, one a day).
 */
const crypto = require('crypto');

const YEARS10 = 3650 * 864e5;
const ID = /^[A-Za-z0-9_-]{8,40}$/;

// Phone numbers, emails, long secrets and ids after "token"/"key" never belong in a bug report.
const clean = (s) => String(s || '')
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
  .replace(/\+?\d[\d \-]{7,}\d/g, '[number]')
  .replace(/((?:key|token|password|secret)["'=: ]+)[^\s"',&]+/gi, '$1[hidden]')
  .replace(/[A-Za-z0-9_-]{40,}(\.[A-Za-z0-9_-]{20,})?/g, '[hidden]');

module.exports = function ipad(x) {
  const { app, Store, json, str, bad, admin, audit, who, limit, checkOwner, issueFor, loginBlocked, loginFailed, notifyOwner, quote, content, dropPush } = x;
  class Soft extends Store { constructor(name, none) { super(name, none, { soft: true }); } } // a damaged file of this app never stops the server
  const devices = new Soft('ipad-devices.json', { rows: [] });
  const notes = new Soft('ipad-notes.json', { rows: [] });
  const reports = new Soft('ipad-reports.json', { rows: [] });
  const line = (v, max) => str(v, 400).replace(/\s+/g, ' ').slice(0, max); // one line, for the activity log
  const now = () => new Date().toISOString();

  /* ---------- signing in, once ---------- */
  const known = (id) => { const d = devices.get().rows.find((r) => r.id === id); return Boolean(d && !d.outAt); };
  // Asked with every call of an iPad: "last opened" moves at most once an hour, also when the app stays open for weeks.
  const alive = (id) => {
    const d = devices.get(); const row = d.rows.find((r) => r.id === id);
    if (!row || row.outAt) return false;
    if (Date.now() - Date.parse(row.seen || row.at) > 3600e3) { row.seen = now(); Promise.resolve(devices.set(d)).catch(() => {}); }
    return true;
  };
  // Every sign-in was ended (a new password, "Sign out everywhere"), or those of one owner: their iPads leave the list and get no more notices.
  async function outAll(whose) {
    const d = devices.get(); const gone = d.rows.filter((r) => !r.outAt && (!whose || r.who === whose));
    if (!gone.length) return;
    gone.forEach((r) => { r.outAt = now(); });
    await devices.set(d);
    for (const r of gone) if (dropPush) await dropPush(r.id);
  }
  const person = (o) => (o ? o.id : 'owner');
  app.post('/api/ipad/login', limit('ipad-login', 20, 15 * 60e3), json, async (req, res) => {
    const b = req.body || {};
    if (loginBlocked(req)) return res.status(429).json({ error: 'Too many wrong passwords. Please wait 15 minutes.' });
    const found = checkOwner(str(b.username, 40).toLowerCase(), typeof b.password === 'string' ? b.password : '');
    if (!found) { loginFailed(req); audit('owner', 'login-failed', 'iPad app'); return res.status(401).json({ error: 'That login ID or password is not right. Try again.' }); }
    const d = devices.get();
    const row = { id: crypto.randomBytes(12).toString('base64url'), who: person(found.owner), name: found.owner ? found.owner.name : 'Arpana', device: line(b.device, 60) || 'iPad', at: now(), seen: now(), version: str(b.version, 20), outAt: '' };
    // At most 60: the signed-out ones go first, then those that were used longest ago, never one that is in use.
    const seen = (r) => `${r.outAt ? 0 : 1}${r.seen || r.at}`;
    d.rows = [row, ...d.rows.sort((a, b) => (seen(a) < seen(b) ? 1 : -1))].slice(0, 60);
    await devices.set(d);
    audit(found.owner ? `owner:${found.owner.username}` : 'owner', 'login', `iPad app, ${row.device}`);
    res.json({ ok: true, token: issueFor(found.owner, row.id, YEARS10), name: row.name, second: Boolean(found.owner), owner: found.owner ? found.owner.id : '' });
  });
  // The app opens: the token is renewed, so it never runs out while the iPad is used.
  app.post('/api/admin/ipad/open', admin, json, async (req, res) => {
    const s = req.session; const b = req.body || {};
    const d = devices.get();
    const row = s.dev && d.rows.find((r) => r.id === s.dev);
    if (!row) return res.json({ ok: true, name: s.owner ? s.owner.name : 'Arpana', second: Boolean(s.owner), owner: s.owner ? s.owner.id : '' });
    row.seen = now(); row.version = str(b.version, 20) || row.version; row.device = line(b.device, 60) || row.device;
    await devices.set(d);
    res.json({ ok: true, token: issueFor(s.owner || null, row.id, YEARS10), name: row.name, second: Boolean(s.owner), owner: s.owner ? s.owner.id : '' });
  });
  app.get('/api/admin/ipad/devices', admin, (req, res) => res.json({ here: req.session.dev || '', rows: devices.get().rows.filter((r) => !r.outAt) }));
  app.post('/api/admin/ipad/devices/:id/out', admin, json, async (req, res) => {
    const d = devices.get();
    const row = d.rows.find((r) => r.id === req.params.id && !r.outAt);
    if (!row) return res.status(404).json({ error: 'That iPad is already signed out.' });
    row.outAt = now();
    await devices.set(d);
    if (dropPush) await dropPush(row.id); // a lost iPad shows no more messages of the cafe on its lock screen
    audit(who(req), 'ipad-signed-out', row.device);
    res.json({ ok: true });
  });

  /* ---------- the homepage's kind line ---------- */
  // One of the cafe's own menu photos a day; its colour lies behind the heading of the dark homepage.
  const photo = () => {
    const all = (((content() || {}).menu || {}).categories || []).flatMap((g) => g.items || []).filter((x) => x.image && x.available !== false).map((x) => x.image);
    return all.length ? all[Math.floor((Date.now() + 345 * 60e3) / 864e5) % all.length] : '';
  };
  app.get('/api/admin/ipad/today', admin, (req, res) => res.json({ quote: quote(), photo: photo() }));

  /* ---------- notes and tasks ---------- */
  const COLORS = ['gold', 'green', 'rose', 'blue', 'plain'];
  const mine = (req) => person(req.session.owner || null);
  function tidy(n, owner) {
    if (!n || !ID.test(n.id || '') || !Number.isFinite(Date.parse(n.at))) return null;
    const at = new Date(Math.min(Date.parse(n.at), Date.now() + 60e3)).toISOString(); // an iPad clock that runs ahead cannot win forever
    if (n.deleted) return { id: n.id, owner, at, deleted: true };
    return {
      id: n.id, owner, at, made: Number.isFinite(Date.parse(n.made)) ? new Date(Date.parse(n.made)).toISOString() : at,
      kind: n.kind === 'task' ? 'task' : 'note', title: str(n.title, 200), text: String(typeof n.text === 'string' ? n.text : '').slice(0, 100000),
      items: (Array.isArray(n.items) ? n.items : []).slice(0, 500).map((i) => ({ id: str(i && i.id, 40), text: str(i && i.text, 300), done: Boolean(i && i.done) })).filter((i) => i.text),
      done: Boolean(n.done), pinned: Boolean(n.pinned), color: COLORS.includes(n.color) ? n.color : 'gold',
      due: /^\d{4}-\d{2}-\d{2}$/.test(n.due || '') ? n.due : '',
    };
  }
  // Both ways in one call: the app sends what changed on it, and gets every note as it stands now.
  app.post('/api/admin/ipad/notes', admin, json, async (req, res) => {
    const owner = mine(req); const { changes } = req.body || {};
    const d = notes.get();
    let changed = false; let full = false; const dev = req.session.dev || '';
    // Two iPads changed the words of one note without knowing of each other: the newer one stays, the other one is kept as a copy.
    const words = (n) => JSON.stringify([n.title, n.text, n.items.map((i) => i.text)]);
    const keep = (loser, was, n, base) => {
      if (!base || base === was.at || was.deleted || n.deleted || (was.dev || '') === dev || words(was) === words(n)) return;
      const id = `${loser.id.slice(0, 24)}-${Date.parse(loser.at).toString(36)}`;
      if (ID.test(id) && !d.rows.some((r) => r.id === id)) { d.rows.unshift({ ...loser, id, owner, title: `${loser.title || 'Note'} (other iPad)`.slice(0, 200), pinned: false }); changed = true; }
    };
    // 10 MB for one owner. Making a note shorter, ticking or deleting always works.
    const weight = (n) => Buffer.byteLength(JSON.stringify(n)); let room = 10e6 - d.rows.reduce((s, r) => s + (r.owner === owner ? weight(r) : 0), 0);
    for (const raw of (Array.isArray(changes) ? changes : []).slice(0, 2000)) {
      const n = tidy(raw, owner);
      if (!n) continue;
      const i = d.rows.findIndex((r) => r.id === n.id);
      if (i >= 0 && d.rows[i].owner !== owner) continue;
      if (dev) n.dev = dev;
      const was = i >= 0 ? d.rows[i] : null; const base = str(raw.base, 40);
      // An iPad whose clock runs slow: a change made on the very state the server has (or a later one of the same iPad) is newer whatever its time says.
      if (was && Date.parse(was.at) >= Date.parse(n.at) && was.at !== n.at && (base === was.at || (dev && was.dev === dev && was.sent && was.sent < n.at))) { n.sent = n.at; n.at = new Date(Date.parse(was.at) + 1).toISOString(); }
      if (was && Date.parse(was.at) >= Date.parse(n.at)) { if (was.at !== n.at) keep(n, was, n, base); continue; }
      const more = weight(n) - (i >= 0 ? weight(d.rows[i]) : 0);
      if (more > 200 && more > room) { full = true; continue; }
      room -= more;
      if (i >= 0) d.rows[i] = n; else d.rows.unshift(n);
      if (was) keep(was, was, n, base);
      changed = true;
    }
    if (changed) {
      const old = Date.now() - 60 * 864e5;
      d.rows = d.rows.filter((r) => !r.deleted || Date.parse(r.at) > old).slice(0, 3000);
      await notes.set(d);
    }
    // Refused with an error, so the app keeps what was not taken and sends it again later: nothing written is lost.
    if (full) return res.status(413).json({ error: 'Your notes have no more room. Delete an old long note, then the new one is kept here too.', code: 'full' });
    res.json({ rows: d.rows.filter((r) => r.owner === owner) });
  });

  /* ---------- feature requests and bug reports ---------- */
  const pub = (r) => r;
  app.get('/api/admin/ipad/reports', admin, (req, res) => res.json({ rows: reports.get().rows.map(pub) }));
  app.post('/api/admin/ipad/reports', admin, limit('ipad-report', 60, 60 * 60e3), json, async (req, res) => {
    const b = req.body || {};
    const kind = ['feature', 'bug', 'crash'].includes(b.kind) ? b.kind : '';
    if (!kind) return bad(res, 'Please choose what it is.');
    const text = kind === 'crash' ? clean(str(b.text, 600)) : str(b.text, 3000);
    if (!text) return bad(res, 'Please write a few words first.');
    const d = reports.get();
    const once = ID.test(b.id || '') ? b.id : '';
    const before = once && d.rows.find((r) => r.once === once || (r.onces || []).includes(once));
    if (before) return res.json({ ok: true, row: pub(before), again: true });
    const where = str(b.where, 80); const version = str(b.version, 20);
    if (kind === 'crash') {
      const stack = clean(String(typeof b.stack === 'string' ? b.stack : '').slice(0, 4000));
      const mark = crypto.createHash('sha256').update(`${text.replace(/\d+/g, '#')}|${stack.split('\n').slice(0, 3).join('|').replace(/:\d+/g, '')}`).digest('hex').slice(0, 16);
      const same = d.rows.find((r) => r.kind === 'crash' && r.mark === mark);
      if (same) {
        same.count = (same.count || 1) + 1; same.last = now(); same.version = version;
        same.onces = [once, ...(same.onces || [])].filter(Boolean).slice(0, 20);
        // A fault marked as fixed that comes back is new again.
        const back = same.status === 'done';
        if (back) same.status = 'new';
        await reports.set(d);
        if (back) notifyOwner('iPad app: a fixed fault is back', text.slice(0, 120));
        return res.json({ ok: true, row: pub(same) });
      }
      const row = { id: crypto.randomBytes(8).toString('hex'), once, kind, text, stack, mark, where, version, count: 1, status: 'new', at: now(), last: now(), by: who(req) };
      d.rows = [row, ...d.rows].slice(0, 500);
      await reports.set(d);
      notifyOwner('iPad app: a fault was reported', text.slice(0, 120));
      return res.json({ ok: true, row: pub(row) });
    }
    const row = { id: crypto.randomBytes(8).toString('hex'), once, kind, text, where, version, status: 'new', answer: '', at: now(), by: who(req) };
    d.rows = [row, ...d.rows].slice(0, 500);
    await reports.set(d);
    audit(who(req), kind === 'feature' ? 'ipad-feature-asked' : 'ipad-bug-reported', line(text, 80));
    notifyOwner(kind === 'feature' ? 'iPad app: a new wish' : 'iPad app: a problem was reported', text.slice(0, 120));
    res.json({ ok: true, row: pub(row) });
  });
  app.patch('/api/admin/ipad/reports/:id', admin, json, async (req, res) => {
    const b = req.body || {}; const d = reports.get();
    const row = d.rows.find((r) => r.id === req.params.id);
    if (!row) return res.status(404).json({ error: 'That one is no longer in the list.' });
    if (['new', 'planned', 'done', 'no'].includes(b.status)) row.status = b.status;
    if (typeof b.answer === 'string') row.answer = str(b.answer, 600);
    row.changed = now();
    await reports.set(d);
    res.json({ ok: true, row: pub(row) });
  });

  /* ---------- backups: notes and reports, not the sign-ins ---------- */
  function addToBackup(zip) {
    zip.addFile('ipad-notes.json', Buffer.from(JSON.stringify(notes.get(), null, 1)));
    zip.addFile('ipad-reports.json', Buffer.from(JSON.stringify(reports.get(), null, 1)));
  }
  async function restoreFromBackup(read) {
    for (const [file, store] of [['ipad-notes.json', notes], ['ipad-reports.json', reports]]) {
      const old = read(file);
      if (!old || !Array.isArray(old.rows)) continue;
      const d = store.get();
      const have = new Set(d.rows.map((r) => r.id));
      const add = old.rows.filter((r) => r && r.id && !have.has(r.id));
      if (add.length) await store.set({ ...d, rows: d.rows.concat(add) });
    }
    return {};
  }
  return { alive, known, outAll, addToBackup, restoreFromBackup };
};
module.exports.clean = clean;
