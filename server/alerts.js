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

const { ringStart } = require('./ringtime');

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
  const ownerTokens = () => DELIV.tokens.get().filter((t) => t.kind === 'staff' && t.staffId === 'owner' && (!t.dev || !x.padIn || x.padIn(t.dev))); // an iPad that was signed out gets nothing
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
    if (!(req.session && req.session.dev)) lastSeen.set(me, Date.now()); // the owner's iPad is no open counter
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
    if (changed) await orders.set(orders.get());
    // The rider is given the delivery (and rung) once the cafe phone has acknowledged, or the wait is over.
    for (const o of late) if (x.onDriverRelease) await Promise.resolve(x.onDriverRelease(o)).catch((e) => console.error('Driver not assigned:', e.message));
  }
  if (process.env.TEAM_CLOCK !== 'off') setInterval(() => tick().catch((e) => console.error('Alerts clock:', e.message)), 5e3).unref();

  // Build of 9 Dec 2026: what the Android "always running" service asks every 10 seconds. It rings a new order at once
  // even when Firebase is slow or the phone put the app to sleep. Same rules as the pushes: the cafe phone first, off
  // duty = nothing, "New orders" switched off in Settings = nothing.
  app.get('/api/team/pulse', allow('admin', 'staff', 'driver'), (req, res) => {
    const me = idOf(req);
    const t = String(req.query.t || '');
    const row = t ? DELIV.tokens.get().find((k) => k.token === t && k.kind !== 'customer') : null;
    if (row && (row.off || (Array.isArray(row.mute) && row.mute.includes('order')))) return res.json({ waiting: 0, ring: [], off: Boolean(row.off) });
    const typeOf = (o) => (o.type === 'delivery' ? 'Delivery' : o.type === 'pickup' ? 'Pickup' : 'At the cafe');
    const list = orders.get().slice(0, 200);
    const ring = req.session.role === 'driver'
      ? list.filter((o) => o.type === 'delivery' && o.driver && o.driver.id === me && !['done', 'cancelled'].includes(o.status) && o.delivery && o.delivery.status === 'assigned' && !o.delivery.eta)
        .map((o) => ({ id: o.id, title: `New delivery ${o.id}`, body: `Tap to say when you can be at the cafe. Rs. ${o.total}` }))
      : list.filter((o) => o.status === 'pending' && Date.now() - ringStart(o, x.brand(), Date.now()) < 20 * 60e3 && !(waiting(o) && o.ring.first !== me))
        .map((o) => ({ id: o.id, title: `New order ${o.id}`, body: `${o.ring && o.ring.all ? 'The cafe phone has not answered. ' : ''}${typeOf(o)}${o.tableNo ? `, table ${o.tableNo}` : ''} · Rs. ${o.total}` }));
    res.json({ waiting: ring.length, ring });
  });

  // Which phones the server can ring: one row per phone that registered for notifications, with its login, the app
  // version and whether it is on duty. The owner sees it under "Which phone rings first" (to find a silent phone).
  // 13 Dec 2026 (owner): only the phones in use now, under the person's name: staff-app phones of logins that still
  // exist, the newest per person and kind of phone, seen in the last 45 days (old phones and the customers' app's old
  // staff mode are left out).
  function phones() {
    const a = auth.get();
    const names = new Map((a.staff || []).filter((s) => s.active !== false).map((s) => [s.id, s.name || s.username]));
    const ownerName = (t) => (t.oid ? (((a.owners || []).find((o) => o.id === t.oid) || {}).name || 'Second owner') : 'Arpana (owner)');
    const per = new Set();
    return DELIV.tokens.get().filter((t) => (t.kind === 'staff' || t.kind === 'driver') && (t.app === 'team' || t.app === 'owner') && (t.staffId === 'owner' || names.has(t.staffId)) && Date.now() - ms(t.at) < 45 * 86400e3)
      .sort((t1, t2) => String(t2.at).localeCompare(String(t1.at)))
      .filter((t) => { const k = `${t.staffId}|${t.oid || ''}|${t.app}|${t.platform || t.type || ''}`; if (per.has(k)) return false; per.add(k); return true; })
      .map((t) => ({
      staffId: t.staffId, login: t.staffId === 'owner' ? ownerName(t) : names.get(t.staffId), kind: t.kind, platform: t.platform || (t.type === 'fcm' ? 'android' : 'ios'),
      app: t.app === 'owner' ? 'iPad app' : t.app === 'team' ? `Staff app ${t.build ? vlabel(t.build) : '?'}` : "Customers' app (old staff mode)", onDuty: !t.off, tone: t.tone || '', at: t.at,
      openNow: Date.now() - (lastSeen.get(t.staffId) || 0) < 25e3,
      // Build of 9 Dec 2026: a short id for "Test ring" and the last answer from Firebase / Expo for this phone.
      id: DELIV.tokId(t.token), lastRing: DELIV.ringStat(t.token) || null,
    })).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }
  // Build of 9 Dec 2026: the owner sends a test ring to one phone and sees at once whether Firebase / Expo took it.
  app.post('/api/admin/phones/test-ring', allow('admin'), json, async (req, res) => {
    const id = String((req.body || {}).id || '');
    const row = DELIV.tokens.get().find((t) => (t.kind === 'staff' || t.kind === 'driver') && DELIV.tokId(t.token) === id);
    if (!row) return res.status(404).json({ error: 'That phone is no longer registered. Open the app on it and look again.' });
    const started = Date.now();
    DELIV.push([row], 'Test ring from Pick Me Cafe', 'If you hear this, this phone rings for new orders.', { kind: 'test', id: String(started), channel: 'alarm' });
    let st = null;
    for (let i = 0; i < 40; i += 1) {
      st = DELIV.ringStat(row.token);
      if (st && ms(st.at) >= started - 1000) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    x.audit('owner', 'test-ring', `${row.staffId} ${row.platform || ''}`);
    if (!st || ms(st.at) < started - 1000) return res.json({ ok: false, error: 'No answer from the push service yet. Look again in a minute.' });
    res.json({ ok: st.ok, error: st.err || '', at: st.at });
  });

  /* ---------- build of 9 Dec 2026: who is online now (owner only) ---------- */
  // Every call to the server from a signed-in staff phone, rider phone or the counter page counts as "seen". The times
  // are kept in presence.json (written at most once a minute) so a restart does not forget them.
  const presence = new Store('presence.json', { seen: {} });
  const seen = new Map(Object.entries(presence.get().seen || {}).map(([k, v]) => [k, Number(v) || 0]));
  let savedAt = 0;
  function touch(ses) {
    if (!ses) return;
    const id = ses.staff ? ses.staff.id : ses.owner ? `owner:${ses.owner.id}` : 'owner';
    const t = Date.now();
    seen.set(id, t);
    if (t - savedAt > 60e3) { savedAt = t; presence.set(Object.assign({}, presence.get(), { seen: Object.fromEntries(seen) })).catch(() => {}); }
  }
  /* ---------- build of 9 Dec 2026: Arpana's good-morning greeting, once a day in total ---------- */
  // Owner: "on website too but once a day". The first owner login (Arpana) sees one kind line the first time she opens
  // the staff app OR the website admin each Nepal day; seen on one = not shown on the other that day. The lines are
  // the staff app's own list (staff/src/quotes.js), read once.
  const QUOTES = (() => {
    try {
      const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'staff', 'src', 'quotes.js'), 'utf8');
      const m = src.match(/export const QUOTES = (\[[\s\S]*?\n\]);/);
      return m ? new Function(`return ${m[1]}`)() : []; // eslint-disable-line no-new-func
    } catch (e) { return []; }
  })();
  const npDay = () => new Date(Date.now() + 5.75 * 3600e3).toISOString().slice(0, 10);
  const quoteFor = (d) => { if (!QUOTES.length) return null; const n = Math.floor(Date.parse(`${d}T00:00:00Z`) / 86400e3); return QUOTES[((n % QUOTES.length) + QUOTES.length) % QUOTES.length]; };
  const isArpana = (req) => req.session && req.session.role === 'admin' && !req.session.owner;
  app.get('/api/admin/greeting', allow('admin'), (req, res) => {
    const d = npDay();
    const g = (presence.get().greet || {});
    res.json({ day: d, show: isArpana(req) && g.day !== d && Boolean(QUOTES.length), quote: quoteFor(d) });
  });
  app.post('/api/admin/greeting/seen', allow('admin'), json, async (req, res) => {
    if (!isArpana(req)) return res.json({ ok: true });
    await presence.set(Object.assign({}, presence.get(), { greet: { day: npDay(), at: now() } }));
    res.json({ ok: true });
  });

  const ONLINE_MS = 45e3;
  app.get('/api/admin/team-now', allow('admin'), (req, res) => {
    const toks = DELIV.tokens.get().filter((t) => t.kind === 'staff' || t.kind === 'driver');
    const a = auth.get();
    const people = [
      ...(a.staff || []).filter((v) => v.active !== false).map((v) => ({ id: v.id, name: v.name || v.username, role: v.role === 'driver' ? 'rider' : 'staff', phone: v.phone || '' })),
      { id: 'owner', name: 'Owner (Arpana)', role: 'owner', phone: '' },
      ...(a.owners || []).map((o) => ({ id: `owner:${o.id}`, name: o.name || o.username || 'Second owner', role: 'owner', phone: '' })),
    ];
    const t = Date.now();
    const rows = people.map((p) => {
      const mine = toks.filter((k) => (p.id.startsWith('owner:') ? k.staffId === 'owner' && k.oid === p.id.slice(6) : p.id === 'owner' ? k.staffId === 'owner' && !k.oid : k.staffId === p.id));
      const last = Math.max(seen.get(p.id) || 0, lastSeen.get(p.id) || 0);
      const newest = mine.slice().sort((m1, m2) => String(m2.at).localeCompare(String(m1.at)))[0];
      return {
        ...p, online: t - last < ONLINE_MS, lastSeen: last ? new Date(last).toISOString() : '',
        working: mine.some((k) => !k.off), canRing: mine.length > 0,
        app: newest ? (newest.app === 'team' ? `${newest.platform === 'ios' ? 'iPhone' : 'Android'} · ${newest.build ? vlabel(newest.build) : '?'}` : 'old app') : '',
        lastRing: newest ? DELIV.ringStat(newest.token) || null : null,
      };
    }).sort((r1, r2) => (r2.online - r1.online) || String(r2.lastSeen).localeCompare(String(r1.lastSeen)));
    res.json({ now: new Date(t).toISOString(), online: rows.filter((r) => r.online).length, rows });
  });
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

  return { quoteToday: () => quoteFor(npDay()), touch, note, onStaffPush, owner, staff, unreadOf, stamp, ringTokens, hush, waiting, tick, first, idOf, seenAt: (id) => lastSeen.get(id) || 0 };
};
