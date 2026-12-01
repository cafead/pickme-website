'use strict';
/*
 * Version 18 (30 Nov 2026): the notification list behind the bell, and "the cafe phone rings first".
 *
 * - Notices: everything that rings or pings the staff phones (new orders, cancellations, low stock, the rider,
 *   reminders, cash differences) is also kept as a list, so staff and the owner can look back at it. The bell in the
 *   staff app and on the counter page shows the list and how many are unread for that login.
 *   File: notices.json { rows[], seen{ <login id>: iso } } (not in backups: it is only a log of alerts).
 * - Main order phone (Billing > Set-up, owner): one staff login is "the cafe phone". A new website or app order rings
 *   that login first; the other staff phones (and the rider, when the switch is on) ring only when nobody acknowledged
 *   the order within the waiting time (60 seconds unless changed). With no cafe phone chosen, or when the cafe phone
 *   is switched off duty / not signed in anywhere, everyone rings at once as before.
 */
const crypto = require('crypto');
// Staff app version names (2.0 from GitHub build 17); a default when the staff folder is not deployed.
const { v2From, names = {} } = (() => { try { return require('../staff/version.json'); } catch (e) { return { v2From: 17, names: { 18: '2.0' } }; } })();
const vlabel = (b) => names[String(Number(b))] || (Number(b) >= v2From ? `2.${Number(b) - v2From}` : `1.${b}`);

module.exports = function alerts(x) {
  const { app, Store, json, orders, auth, allow, DELIV, BILLS } = x;
  const book = new Store('notices.json', { rows: [], seen: {} });
  const desk = allow('admin', 'staff');
  const now = () => new Date().toISOString();
  const ms = (iso) => Date.parse(iso) || 0;
  const idOf = (req) => (req.session && req.session.staff ? req.session.staff.id : 'owner');

  /* ---------- the list behind the bell ---------- */
  const SKIP = new Set(['ride', 'chat', 'update']); // the scooter line, customer messages (their own tab), app updates
  function note(row) {
    if (!row || !row.title) return;
    const d = book.get();
    const t = Date.now();
    const ref = String(row.ref || '');
    // The same thing ringing again (an order still waiting) is listed once in half an hour.
    if (d.rows.some((r) => r.title === row.title && (r.ref || '') === ref && t - ms(r.at) < 30 * 60e3)) return;
    d.rows = [...d.rows, { id: crypto.randomBytes(6).toString('hex'), at: now(), kind: String(row.kind || 'info'), title: String(row.title).slice(0, 140), body: String(row.body || '').slice(0, 300), ref, ...(row.to ? { to: String(row.to) } : {}) }].slice(-500);
    book.set(d);
  }
  // Called by delivery.js for every push that goes to the staff phones.
  function onStaffPush(title, body, data) {
    const kind = (data && data.kind) || 'info';
    if (SKIP.has(kind)) return;
    note({ kind, title, body, ref: data && data.id });
  }
  const ownerTokens = () => DELIV.tokens.get().filter((t) => t.kind === 'staff' && t.staffId === 'owner');
  // Something only the owner should be told (a cash difference, a count that was skipped).
  function owner(title, body, data) {
    note({ kind: (data && data.kind) || 'owner', title, body, ref: data && data.id, to: 'owner' });
    DELIV.push(ownerTokens(), title, body, Object.assign({ kind: 'owner', channel: 'orders' }, data || {}));
  }
  // Something for every working staff phone (it is listed by onStaffPush).
  const staff = (title, body, data) => DELIV.push(DELIV.staffTokens(), title, body, Object.assign({ kind: 'info', channel: 'orders' }, data || {}));

  // A notice is for everyone, for the owner only (to: 'owner'), or (version 2.0) for one staff login (to: <staff id>).
  const visible = (req) => book.get().rows.filter((r) => !r.to || req.session.role === 'admin' || r.to === idOf(req));
  const unreadOf = (req) => { const seen = (book.get().seen || {})[idOf(req)] || ''; return visible(req).filter((r) => r.at > seen).length; };
  app.get('/api/desk/notices', desk, (req, res) => {
    const seen = (book.get().seen || {})[idOf(req)] || '';
    const since = Date.now() - 4 * 86400e3;
    const rows = visible(req).filter((r) => ms(r.at) > since).slice(-150).reverse().map((r) => Object.assign({}, r, { unread: r.at > seen }));
    res.json({ unread: rows.filter((r) => r.unread).length, rows });
  });
  app.post('/api/desk/notices/seen', desk, async (req, res) => {
    const d = book.get();
    d.seen = Object.assign({}, d.seen, { [idOf(req)]: now() });
    await book.set(d);
    res.json({ unread: 0 });
  });

  /* ---------- the cafe phone rings first ---------- */
  const lastSeen = new Map(); // login id -> when it last asked for the orders (a counter page or the app, open)
  function setting() {
    const f = BILLS.SETUP().firstRing || {};
    const sec = Math.round(Number(f.sec));
    return { staffId: String(f.staffId || ''), sec: sec >= 15 && sec <= 600 ? sec : 60, driver: f.driver !== false };
  }
  function first() {
    const f = setting();
    if (!f.staffId) return null;
    if (f.staffId !== 'owner' && !(auth.get().staff || []).some((s) => s.id === f.staffId && s.active && s.role !== 'driver')) return null;
    const tokens = DELIV.tokens.get().filter((t) => t.kind === 'staff' && t.staffId === f.staffId && !t.off);
    const open = Date.now() - (lastSeen.get(f.staffId) || 0) < 25e3;
    // The cafe phone is off duty or signed in nowhere: nobody should wait for it.
    if (!tokens.length && !open) return null;
    return Object.assign(f, { tokens });
  }
  // A new order, before it is stored: note who rings first and until when.
  function stamp(order) {
    const f = first();
    if (!f) return;
    order.ring = { first: f.staffId, until: new Date(Date.now() + f.sec * 1000).toISOString(), ...(f.driver && order.type === 'delivery' ? { driverHeld: true } : {}) };
  }
  const waiting = (o) => Boolean(o && o.ring && !o.ring.all && o.status === 'pending' && Date.now() < ms(o.ring.until));
  // Who is rung about a new or still-waiting order right now.
  function ringTokens(o) {
    if (!waiting(o)) return DELIV.staffTokens();
    return DELIV.tokens.get().filter((t) => t.kind === 'staff' && t.staffId === o.ring.first && !t.off);
  }
  // The orders as one login sees them: "hush" = this phone does not ring for it yet (the cafe phone has it first).
  function hush(rows, req) {
    const me = idOf(req);
    lastSeen.set(me, Date.now());
    return rows.map((o) => (waiting(o) && o.ring.first !== me ? Object.assign({}, o, { hush: true }) : o));
  }
  async function tick() {
    const list = orders.get();
    let changed = false;
    const late = [];
    for (const o of list.slice(0, 200)) {
      if (!o.ring) continue;
      const over = Date.now() >= ms(o.ring.until);
      if (o.ring.driverHeld && (o.status !== 'pending' || over)) { delete o.ring.driverHeld; changed = true; if (o.status !== 'cancelled') late.push(o); }
      if (!o.ring.all && o.status === 'pending' && over) {
        o.ring.all = now();
        changed = true;
        const to = DELIV.staffTokens().filter((t) => t.staffId !== o.ring.first);
        to.forStaff = true;
        DELIV.push(to, `New order ${o.id}`, `The cafe phone has not answered. ${o.type === 'delivery' ? 'Delivery' : o.type === 'pickup' ? 'Pickup' : 'At the cafe'}${o.tableNo ? `, table ${o.tableNo}` : ''} · Rs. ${o.total}`, { kind: 'order', id: o.id, channel: 'alarm' });
      }
    }
    if (changed) await orders.set(list);
    // The rider is given the delivery (and rung) once the cafe phone has acknowledged, or the wait is over.
    for (const o of late) if (x.onDriverRelease) await Promise.resolve(x.onDriverRelease(o)).catch((e) => console.error('Driver not assigned:', e.message));
  }
  if (process.env.TEAM_CLOCK !== 'off') setInterval(() => tick().catch((e) => console.error('Alerts clock:', e.message)), 5e3).unref();

  // Which phones the server can ring: one row per phone that registered for notifications, with its login, the app
  // version and whether it is on duty. The owner sees it under "Which phone rings first" (to find a silent phone).
  function phones() {
    const names = new Map((auth.get().staff || []).map((s) => [s.id, `${s.name} (${s.username})`]));
    names.set('owner', 'Owner login');
    return DELIV.tokens.get().filter((t) => t.kind === 'staff' || t.kind === 'driver').map((t) => ({
      staffId: t.staffId, login: names.get(t.staffId) || 'A removed login', kind: t.kind, platform: t.platform || (t.type === 'fcm' ? 'android' : 'ios'),
      app: t.app === 'team' ? `Staff app ${t.build ? vlabel(t.build) : '?'}` : "Customers' app (old staff mode)", onDuty: !t.off, tone: t.tone || '', at: t.at,
      openNow: Date.now() - (lastSeen.get(t.staffId) || 0) < 25e3,
    })).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }
  // The owner's choice, saved with the billing set-up (so it travels with the backup).
  app.get('/api/admin/first-ring', allow('admin'), (req, res) => {
    const logins = [{ id: 'owner', name: 'Owner login' }, ...(auth.get().staff || []).filter((s) => s.active && s.role !== 'driver').map((s) => ({ id: s.id, name: `${s.name} (${s.username})` }))];
    const f = setting();
    res.json({ ...f, logins, ringing: Boolean(first()), phones: phones() });
  });
  app.put('/api/admin/first-ring', allow('admin'), json, async (req, res) => {
    const b = req.body || {};
    const id = String(b.staffId || '');
    if (id && id !== 'owner' && !(auth.get().staff || []).some((s) => s.id === id && s.role !== 'driver')) return res.status(400).json({ error: 'Choose one of the staff logins.' });
    const sec = Math.round(Number(b.sec));
    if (!(sec >= 15 && sec <= 600)) return res.status(400).json({ error: 'The waiting time must be between 15 seconds and 10 minutes.' });
    await BILLS.setup.set(Object.assign({}, BILLS.setup.get(), { firstRing: { staffId: id, sec, driver: b.driver !== false } }));
    x.audit('owner', 'first-ring', id || 'off');
    res.json({ ...setting(), logins: [{ id: 'owner', name: 'Owner login' }, ...(auth.get().staff || []).filter((s) => s.active && s.role !== 'driver').map((s) => ({ id: s.id, name: `${s.name} (${s.username})` }))], ringing: Boolean(first()), phones: phones() });
  });

  return { note, onStaffPush, owner, staff, unreadOf, stamp, ringTokens, hush, waiting, tick, first, idOf, seenAt: (id) => lastSeen.get(id) || 0 };
};
