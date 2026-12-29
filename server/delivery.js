'use strict';
/*
 * Version 12: delivery drivers, live delivery tracking and push notifications.
 *
 * A driver is a staff login with role "driver" (Admin > Security). The counter or admin gives a delivery order
 * to a driver; the driver marks it Picked up, On the way and Delivered, and his phone sends its location while
 * a delivery is on the way. The customer's order page and app show the driver on a map.
 *
 * Push notifications go through Expo's push service (the phone apps register their Expo push token here).
 * They reach iPhones only once the Apple push key is set up in EAS, and Android once Firebase is set up.
 */
const crypto = require('crypto');

module.exports = function delivery(x) {
  const { app, Store, json, str, bad, limit, content, orders, auth, audit, allow, who, readSession, staffPublic } = x;
  const tokens = new Store('push-tokens.json', []);
  const spots = new Store('driver-spots.json', {});
  const driverOnly = allow('driver', 'admin', 'staff');
  const deskGuard = allow('admin', 'staff');
  const feature = (k) => ((content.get().features || {})[k]) !== false;
  const STEPS = ['assigned', 'picked', 'onway', 'delivered'];
  const STEP_TEXT = { assigned: 'Given to the driver', picked: 'Picked up', onway: 'On the way', delivered: 'Delivered' };

  /* ---------- push ----------
   * Two kinds of phone token: Expo push tokens (the customer app) and Firebase tokens straight from the phone
   * (the staff app, "Pick Me Cafe Staff": rows with type 'fcm'). Firebase needs FCM_SERVICE_ACCOUNT on Railway
   * (the service-account JSON of the Firebase project); without it those phones only ring while the app is open.
   */
  const EXPO = /^Expo(nent)?PushToken\[[\w-]+\]$/;
  const EXPO_URL = process.env.EXPO_PUSH_URL || 'https://exp.host/--/api/v2/push/send'; // another address only in the tests
  const FCM = /^[\w:-]{100,400}$/;
  let fcmAuth = null; // { token, exp, project }
  async function fcmToken() {
    if (!process.env.FCM_SERVICE_ACCOUNT) return null;
    if (fcmAuth && fcmAuth.exp > Date.now() + 60e3) return fcmAuth;
    const sa = JSON.parse(process.env.FCM_SERVICE_ACCOUNT);
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const body = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
    const jwt = `${body}.${crypto.createSign('RSA-SHA256').update(body).sign(sa.private_key).toString('base64url')}`;
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${jwt}` });
    const out = await r.json();
    if (!out.access_token) throw new Error(`Firebase login failed: ${JSON.stringify(out).slice(0, 200)}`);
    fcmAuth = { token: out.access_token, exp: Date.now() + (out.expires_in || 3600) * 1000, project: sa.project_id };
    return fcmAuth;
  }
  // Staff app 1.12: each phone chose its own ringtone; its Android channel is "ring-<tone>" (the old apps only have "alarm").
  const TONE = /^[a-z]{3,12}$/;
  const toneFile = (tone) => (tone === 'classic' ? 'alarm' : tone);
  // Build of 9 Dec 2026 (owner: "none of the phones is ringing"): every push is now recorded per phone (the last
  // answer from Firebase / Expo, shown under Billing > Set-up > "Phones that can ring"), every refusal is logged, and
  // each ring for an order writes one line to the log: how many phones it went to and how many Firebase accepted.
  const stats = new Map(); // token -> { at, ok, err, kind }
  const tokId = (t) => crypto.createHash('sha1').update(String(t)).digest('hex').slice(0, 12);
  const mark = (t, ok, err, kind) => stats.set(t, { at: new Date().toISOString(), ok, err: String(err || '').slice(0, 160), kind: kind || '' });
  // Owner, 9 Dec 2026: every phone rings with sound for orders, also on silent. Phones from 1.12 on have the
  // "ringa-<tone>" channels (alarm volume, ignores silent); billing set-up `loudAll` (default on) sends every alarm
  // push there, whatever the phone's own "Ring on silent" switch says.
  const loudAll = () => { try { return (x.setup ? x.setup() : {}).loudAll !== false; } catch (e) { return true; } };
  async function pushFcm(rows, title, body, data) {
    if (!rows.length) return;
    let a;
    try { a = await fcmToken(); } catch (e) { rows.forEach((r) => mark(r.token, false, e.message, data && data.kind)); throw e; }
    if (!a) { rows.forEach((r) => mark(r.token, false, 'Firebase is not set up on the server', data && data.kind)); return; }
    const all = loudAll();
    const tones = new Map(rows.map((r) => [r.token, r.tone ? `${r.loud || all ? 'ringa' : 'ring'}-${r.tone}` : '']));
    const soft = new Set(rows.filter((r) => r.softChat).map((r) => r.token));
    const replyRows = new Set(rows.filter((r) => r.reply).map((r) => r.token));
    const list = [...tones.keys()];
    const baseChannel = (data && data.channel) || 'orders';
    const flat = {};
    Object.entries(data || {}).forEach(([k, v]) => { flat[k] = String(v); });
    const dead = new Set();
    await Promise.all(list.map(async (t) => {
      const own = baseChannel === 'alarm' ? tones.get(t) : ''; // "ring-bell", "ringa-chime", or '' for an app before 1.12
      const channel = baseChannel === 'chat' && soft.has(t) ? 'chat-soft' : baseChannel; // version 2.0: softer sound for chats
      // Next build: a chat message to a staff app that can answer from the notification (it registered with `reply`)
      // goes as a data message in the form the app's notification library shows by itself, with the "Reply" box
      // (category chat-reply). Everything else, and older apps, as before.
      if (replyRows.has(t) && data && data.reply && ['chat', 'chat-soft'].includes(channel)) {
        const message = { token: t, data: { title: String(title), message: String(body), body: JSON.stringify(Object.assign({}, data, { reply: undefined })), channelId: channel, categoryId: 'chat-reply', sound: channel === 'chat-soft' ? 'soft.wav' : 'chat.wav' }, android: { priority: 'HIGH', ttl: '600s' } };
        await sendOne(a, message, t, flat.kind, dead);
        return;
      }
      const message = { token: t, notification: { title, body }, data: flat, android: { priority: 'HIGH', ttl: '600s', notification: { channel_id: own || channel, sound: channel === 'alarm' ? toneFile(own ? own.split('-')[1] : 'classic') : channel === 'chat-soft' ? 'soft' : 'default', tag: flat.id ? `${flat.kind || 'pm'}-${flat.id}` : undefined, default_vibrate_timings: channel !== 'alarm', ...(channel === 'alarm' ? { vibrate_timings: ['0s', '0.6s', '0.3s', '0.6s', '0.3s', '0.9s'], notification_priority: 'PRIORITY_MAX', visibility: 'PUBLIC' } : {}) } } };
      await sendOne(a, message, t, flat.kind, dead);
    }));
    if (dead.size) await tokens.set(tokens.get().filter((t) => !dead.has(t.token)));
    if (baseChannel === 'alarm') {
      const ok = list.filter((t) => (stats.get(t) || {}).ok).length;
      console.log(`Ring ${flat.kind || ''} ${flat.id || ''}: ${list.length} Android phone(s), ${ok} accepted by Firebase${dead.size ? `, ${dead.size} removed (app gone)` : ''}`);
    }
  }
  // One Firebase message; the answer is kept for the phones list and refusals go to the log.
  async function sendOne(a, message, t, kind, dead) {
    try {
      const r = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project}/messages:send`, { method: 'POST', headers: { Authorization: `Bearer ${a.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ message }) });
      if (r.ok) { mark(t, true, '', kind); return; }
      const e = await r.json().catch(() => ({}));
      const txt = JSON.stringify(e).slice(0, 300);
      mark(t, false, `${r.status} ${(e.error && (e.error.status || e.error.message)) || txt}`, kind);
      if ((r.status === 404 || r.status === 400) && /UNREGISTERED|not a valid FCM|registration token/i.test(txt)) dead.add(t);
      else console.error(`Push (Firebase) refused (${r.status}):`, txt);
    } catch (e) { mark(t, false, e.message, kind); console.error('Push (Firebase) failed:', e.message); }
  }
  // Version 2.0: a staff phone can switch off kinds of alerts in Settings (it sends them as `mute`). Approvals, cash
  // handed to the owner, the owner's own notices and app updates are never muted.
  const NEVER_MUTE = new Set(['approval', 'handover', 'owner', 'update', 'info', 'test']);
  async function push(list, title, body, data) {
    // Tests only (never set on Railway): every push is written to this file, with who it was for.
    if (process.env.PUSH_LOG) { try { require('fs').appendFileSync(process.env.PUSH_LOG, `${JSON.stringify({ to: (list || []).map((t) => `${t.kind}:${t.staffId || t.customerId || t.device || ''}`), title, body, kind: data && data.kind })}\n`); } catch (e) { /* tests only */ } }
    // Version 18: what goes to the staff phones is also kept for the bell (server/alerts.js).
    if (list && list.forStaff && x.onStaffPush) { try { x.onStaffPush(title, body, data); } catch (e) { /* the push still goes out */ } }
    const kind = (data && data.kind) || '';
    if (kind && !NEVER_MUTE.has(kind)) list = list.filter((t) => !(Array.isArray(t.mute) && t.mute.includes(kind)));
    pushFcm(list.filter((t) => t.type === 'fcm'), title, body, data).catch((e) => console.error('Push (Firebase) failed:', e.message));
    const to = [...new Set(list.map((t) => t.token))].filter((t) => EXPO.test(t));
    if (!to.length) return;
    const expoChannel = ['deliveries', 'offers'].includes(data && data.channel) ? data.channel : 'orders';
    // iPhones with the staff app 1.12 or later ring with their chosen ringtone (the sound file is inside the app).
    const iosTone = new Map(list.filter((t) => t.tone && t.platform === 'ios' && t.app === 'team').map((t) => [t.token, t.tone]));
    const canReply = new Set(list.filter((t) => t.reply && t.app === 'team').map((t) => t.token));
    const messages = to.map((t) => ({ to: t, title, body, data: data || {}, ...(data && data.reply && canReply.has(t) ? { categoryId: 'chat-reply' } : {}), sound: data && data.channel === 'alarm' && iosTone.get(t) ? `${toneFile(iosTone.get(t))}.wav` : 'default', priority: 'high', channelId: expoChannel }));
    // Version 25: the staff app and the customers' app are two projects at Expo, and Expo refuses a request that mixes
    // them (PUSH_TOO_MANY_EXPERIENCE_IDS), so nobody's iPhone rang. Each app's phones now go in a request of their own;
    // when Expo still says two projects are mixed, its own answer says which phone belongs to which.
    const team = new Set(list.filter((t) => t.app === 'team').map((t) => t.token));
    let accepted = 0;
    const sendExpo = async (part, split) => {
      try {
        const r = await fetch(EXPO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(part) });
        const out = await r.json().catch(() => ({}));
        const mixed = (out.errors || []).find((e) => e && e.code === 'PUSH_TOO_MANY_EXPERIENCE_IDS');
        if (mixed && !split) {
          const groups = Object.values(mixed.details || {}).filter(Array.isArray).map((ids) => part.filter((m) => ids.includes(m.to))).filter((g) => g.length);
          const known = new Set(groups.flat());
          for (const g of groups.concat(part.filter((m) => !known.has(m)).map((m) => [m]))) await sendExpo(g, true);
          return;
        }
        // Tokens of phones that removed the app are dropped.
        const dead = new Set();
        if (!r.ok || !Array.isArray(out.data)) {
          console.error(`Push (Expo) refused (${r.status}):`, JSON.stringify(out).slice(0, 300));
          part.forEach((m) => mark(m.to, false, ((out.errors || [])[0] || {}).message || `Expo answered ${r.status}`, data && data.kind));
          return;
        }
        out.data.forEach((d, n) => {
          const t = part[n] && part[n].to;
          if (!t) return;
          if (d && d.status === 'ok') { accepted += 1; mark(t, true, '', data && data.kind); return; }
          mark(t, false, (d && (d.message || (d.details && d.details.error))) || `Expo answered ${r.status}`, data && data.kind);
          if (d && d.details && d.details.error === 'DeviceNotRegistered') dead.add(t); else console.error('Push (Expo) refused:', JSON.stringify(d).slice(0, 200));
        });
        if (dead.size) await tokens.set(tokens.get().filter((t) => !dead.has(t.token)));
      } catch (e) { console.error('Push failed:', e.message); part.forEach((m) => mark(m.to, false, e.message, data && data.kind)); }
    };
    const own = new Set(list.filter((t) => t.app === 'owner').map((t) => t.token)); // the owner's iPad app: a third project
    for (const group of [messages.filter((m) => team.has(m.to)), messages.filter((m) => own.has(m.to)), messages.filter((m) => !team.has(m.to) && !own.has(m.to))]) {
      for (let i = 0; i < group.length; i += 90) await sendExpo(group.slice(i, i + 90));
    }
    if (data && data.channel === 'alarm') console.log(`Ring ${data.kind || ''} ${data.id || ''}: ${messages.length} iPhone(s) through Expo, ${accepted} accepted`);
  }
  // A staff phone gets order alerts only while its "Working at the cafe" switch is on.
  const staffTokens = () => { const l = tokens.get().filter((t) => t.kind === 'staff' && !t.off); l.forStaff = true; return l; };
  const driverTokens = (id) => tokens.get().filter((t) => t.kind === 'driver' && t.staffId === id);
  // A customer's Android phone also gives its Firebase address marked only: 'ride': it gets nothing but the rider line (a quiet notice that replaces itself).
  const customerTokens = (o) => tokens.get().filter((t) => t.kind === 'customer' && !t.only && t.updates !== false && ((o.device && t.device === o.device) || (o.customerId && t.customerId === o.customerId)));
  const rideTokens = (o) => tokens.get().filter((t) => t.kind === 'customer' && t.only === 'ride' && ((o.device && t.device === o.device) || (o.customerId && t.customerId === o.customerId)));

  // A phone app sends its push token. Staff and drivers are known from their login; customers by device and account.
  app.post('/api/push/register', limit('pushreg', 60, 15 * 60e3), json, async (req, res) => {
    const token = str(req.body.token, 400);
    const fcm = req.body.type === 'fcm' && FCM.test(token);
    if (!fcm && !EXPO.test(token)) return bad(res, 'That is not a push token.');
    const s = readSession(req);
    const c = x.readCust(req);
    const kind = s && s.role === 'driver' ? 'driver' : s ? 'staff' : 'customer';
    // Build of 9 Dec 2026: during opening hours a staff or rider phone is always on duty (older apps still send
    // their own switch); the owner's logins may be off.
    const forceOn = kind !== 'customer' && x.lockedOn && x.lockedOn(s);
    const row = { token, kind, staffId: s && s.staff ? s.staff.id : (s ? 'owner' : ''), ...(s && s.owner ? { oid: s.owner.id } : {}), ...(s && s.dev ? { dev: s.dev } : {}), customerId: c ? c.id : '', device: /^[a-f0-9]{16,64}$/.test(req.body.device || '') ? req.body.device : '', platform: str(req.body.platform, 10), ...(fcm ? { type: 'fcm' } : {}), ...(fcm && req.body.only === 'ride' && !s ? { only: 'ride' } : {}), ...(req.body.app === 'team' ? { app: 'team', build: Number(req.body.build) || 0 } : {}), ...(req.body.app === 'team' && TONE.test(req.body.tone || '') ? { tone: req.body.tone, loud: req.body.loud === true } : {}), ...(s && s.role === 'admin' && req.body.app === 'owner' ? { app: 'owner' } : {}), ...(['team', 'owner'].includes(req.body.app) && Array.isArray(req.body.mute) ? { mute: req.body.mute.filter((k) => /^[a-z-]{2,12}$/.test(k)).slice(0, 20) } : {}), ...(req.body.app === 'team' && req.body.softChat ? { softChat: true } : {}), ...(req.body.app === 'team' && req.body.reply ? { reply: true } : {}), off: req.body.off === true && !forceOn, at: new Date().toISOString() };
    // Version 16: the customer's "Offers and news" switch stays with the phone when it registers again.
    const prev = tokens.get().find((t) => t.token === token && t.kind === kind);
    if (kind === 'customer') row.offers = req.body.offers !== undefined ? Boolean(req.body.offers) : Boolean(prev && prev.offers);
    // Next build (7 Dec 2026): App settings > "Order updates" off = no status notifications on this phone.
    if (kind === 'customer') row.updates = req.body.updates !== undefined ? req.body.updates !== false : !(prev && prev.updates === false);
    await tokens.set([row, ...tokens.get().filter((t) => !(t.token === token && t.kind === kind))].slice(0, 2000));
    res.json({ ok: true, kind });
  });
  app.post('/api/push/working', json, async (req, res) => {
    const s = readSession(req);
    if (!s) return res.sendStatus(401);
    const token = str(req.body.token, 400);
    const list = tokens.get();
    const row = list.find((t) => t.token === token && t.kind !== 'customer');
    // Build of 9 Dec 2026 (owner: "staff won't be able to switch off"): from opening to closing time staff and the
    // rider stay on duty; the answer says so (`locked`) and the app shows the switch as on.
    if (!req.body.on && x.lockedOn && x.lockedOn(s)) {
      if (row && row.off) { row.off = false; delete row.autoOff; await tokens.set(list); }
      return res.json({ ok: true, on: true, locked: true });
    }
    if (row) { row.off = !req.body.on; if (req.body.on) delete row.autoOff; await tokens.set(list); }
    res.json({ ok: true, on: Boolean(req.body.on) });
  });
  app.post('/api/push/unregister', json, async (req, res) => {
    const token = str(req.body.token, 400);
    await tokens.set(tokens.get().filter((t) => t.token !== token || (req.body.kind && t.kind !== req.body.kind)));
    res.json({ ok: true });
  });

  /* ---------- hooks called from server.js and customers.js ---------- */
  function onNewOrder(o) {
    // Version 18: with a "cafe phone" chosen, only that login rings for the first minute (server/alerts.js).
    const to = x.ringTokens ? x.ringTokens(o) : staffTokens();
    if (!to.forStaff && x.onStaffPush) x.onStaffPush(`New order ${o.id}`, `${o.type === 'delivery' ? 'Delivery' : o.type === 'pickup' ? 'Pickup' : 'At the cafe'}${o.tableNo ? `, table ${o.tableNo}` : ''} · Rs. ${o.total}`, { kind: 'order', id: o.id });
    push(to, `New order ${o.id}`, `${o.type === 'delivery' ? 'Delivery' : o.type === 'pickup' ? 'Pickup' : 'At the cafe'}${o.tableNo ? `, table ${o.tableNo}` : ''} · Rs. ${o.total}`, { kind: 'order', id: o.id, channel: 'alarm' });
  }
  function onCustomerCancel(o) {
    push(staffTokens(), `Order ${o.id} CANCELLED`, 'The customer cancelled it. Do not make it.', { kind: 'cancel', id: o.id, channel: 'alarm' });
    if (o.driver) push(driverTokens(o.driver.id), `${o.id} CANCELLED`, 'The customer cancelled it. Do not come for it.', { kind: 'delivery', id: o.id, channel: 'alarm' });
  }
  function onTableCall(c) {
    push(staffTokens(), `Table ${c.table}: ${c.label}`, 'Tap Done on the counter screen when it is sorted.', { kind: 'call', id: c.id, channel: 'alarm' });
  }
  const STATUS_PUSH = { acknowledged: 'Our staff have seen your order.', preparing: 'We are making your order.', ready: 'Your order is ready.', done: 'Your order is done. Thank you!', cancelled: 'Your order was cancelled. Please call us if this is a surprise.' };
  // Next build (owner, 5 Dec 2026): a delivery's customer gets a notification only for Received, On the way, Rider has
  // arrived and Delivered (and a cancellation); every other step shows live in the order page.
  const DELIVERY_PUSH = { acknowledged: 'Your order is being prepared.', done: 'Delivered. Enjoy your order!', cancelled: STATUS_PUSH.cancelled };
  // 13 Dec 2026: the matching SMS (Sparrow) goes with the push, when SMS is on (server.js: CUST.orderSms).
  const SMS_FOR = { acknowledged: 'received', ready: 'ready', cancelled: 'cancelled' };
  function smsNote(o, ev) { try { if (x.onCustomerNote && ev) Promise.resolve(x.onCustomerNote(o, ev)).catch(() => {}); } catch (e) { /* never stops a step */ } }
  function onStatus(o) {
    smsNote(o, SMS_FOR[o.status]);
    const text = o.type === 'delivery' ? DELIVERY_PUSH[o.status] : STATUS_PUSH[o.status];
    if (text) push(customerTokens(o), o.type === 'delivery' && o.status === 'acknowledged' ? `Order ${o.id} received` : o.type === 'delivery' && o.status === 'done' ? `Order ${o.id} delivered` : `Order ${o.id}`, text, { kind: 'status', id: o.id, channel: 'orders' });
  }

  /* ---------- drivers ---------- */
  const drivers = () => (auth.get().staff || []).filter((s) => s.role === 'driver' && s.active);
  app.get('/api/desk/drivers', deskGuard, (req, res) => {
    const now = Date.now();
    res.json(drivers().map((d) => {
      const at = (spots.get()[d.id] || {}).at;
      return { id: d.id, name: d.name, phone: d.phone || '', lastSeen: at || '', online: Boolean(at && now - Date.parse(at) < 5 * 60e3), busy: orders.get().filter((o) => o.driver && o.driver.id === d.id && !['done', 'cancelled'].includes(o.status)).length };
    }));
  });
  // Give a delivery order to a driver (or take it back with driverId empty).
  app.post('/api/desk/orders/:id/driver', deskGuard, json, async (req, res) => {
    const list = orders.get();
    const o = list.find((y) => y.id === req.params.id);
    if (!o || o.type !== 'delivery') return bad(res, 'Only delivery orders can go to a driver.');
    const by = who(req);
    const d = req.body.driverId ? drivers().find((y) => y.id === req.body.driverId) : null;
    if (req.body.driverId && !d) return bad(res, 'That driver login is switched off or removed.');
    o.log = Array.isArray(o.log) ? o.log : [];
    // Version 17: the rider who had it is told it was taken back (or given to someone else).
    const prev = o.driver;
    if (prev && (!d || prev.id !== d.id)) push(driverTokens(prev.id), `${o.id} was taken back`, 'The counter took this delivery back. Do not come for it.', { kind: 'delivery', id: o.id, channel: 'alarm' });
    if (d) {
      o.driver = { id: d.id, name: d.name, phone: d.phone || '' };
      o.delivery = Object.assign({}, o.delivery, { status: 'assigned', assignedAt: new Date().toISOString() });
      o.log.push({ at: new Date().toISOString(), by, what: `Given to driver ${d.name}` });
      push(driverTokens(d.id), 'New delivery', `${o.id} · ${o.address || 'see the map'} · Rs. ${o.total}${o.payment.method === 'cod' ? ' · pay on delivery' : ['esewa', 'fonepay'].includes(o.payment.method) ? ' · paid online' : ''}`, { kind: 'delivery', id: o.id, channel: 'alarm' });
    } else {
      o.log.push({ at: new Date().toISOString(), by, what: `Taken back from driver ${o.driver ? o.driver.name : ''}` });
      delete o.driver;
      delete o.delivery;
    }
    await orders.set(orders.get());
    audit(by, d ? 'driver-assigned' : 'driver-unassigned', o.id);
    res.json(o);
  });
  const myId = (req) => (req.session.staff ? req.session.staff.id : 'owner');
  const driverView = (o) => ({
    id: o.id, key: o.key, status: o.status, paid: Boolean(o.paid), createdAt: o.createdAt, name: o.name, phone: o.phone, address: o.address, notes: o.notes,
    location: o.location || null, total: o.total, due: x.dueOf ? x.dueOf(o) : o.total, payment: { method: o.payment.method, change: o.payment.change || 0 }, schedule: o.schedule,
    lines: (o.lines || []).map((l) => ({ name: l.name, label: l.label, qty: l.qty, extras: l.extras || [] })),
    delivery: o.delivery || null, driver: o.driver || null, prep: o.prep || null, ack: o.ack || null, type: o.type,
    collected: o.payment.collected || null, cashHeld: Boolean(o.payment.cashHeld),
    prepaid: ['esewa', 'fonepay'].includes(o.payment.method), billNo: o.billNo || '',
    route: o.route ? { km: o.route.km, min: o.route.min } : null, // 4 Dec 2026: the closest road route from the cafe
  });
  // The driver's list: his deliveries still to do, then today's delivered ones.
  app.get('/api/driver/orders', driverOnly, (req, res) => {
    const id = myId(req);
    const day = (iso) => new Date(Date.parse(iso) + 345 * 60e3).toISOString().slice(0, 10);
    const today = day(new Date().toISOString());
    const mine = orders.get().filter((o) => o.driver && (o.driver.id === id || req.session.role !== 'driver'));
    res.json({
      me: req.session.role === 'driver' ? staffPublic(req.session.staff) : { name: req.session.name },
      cafe: content.get().delivery || {},
      active: mine.filter((o) => !['done', 'cancelled'].includes(o.status)).map(driverView),
      done: mine.filter((o) => o.status === 'done' && day(o.createdAt) === today).slice(0, 30).map(driverView),
    });
  });
  app.post('/api/driver/orders/:id/step', driverOnly, json, async (req, res) => {
    const step = STEPS.includes(req.body.step) ? req.body.step : '';
    const list = orders.get();
    const o = list.find((y) => y.id === req.params.id);
    if (!o || !o.driver || !step) return res.sendStatus(404);
    if (req.session.role === 'driver' && o.driver.id !== myId(req)) return res.sendStatus(403);
    if (x.riderOnly && x.riderOnly(o, req)) return res.status(403).json({ error: x.RIDER_ONLY_TEXT, code: 'rider' });
    // 9 Dec 2026: paid at the door with the Fonepay QR with the amount: only a payment Fonepay confirmed, used once.
    if (step === 'delivered' && req.body.method === 'fonepay' && req.body.fonepayRef && !o.paid && x.fonepay && x.fonepay()) {
      const u = await x.fonepay().use(str(req.body.fonepayRef, 40), 'rider', o.id, o.total);
      if (u.error) return bad(res, u.error);
      req.fpChecked = u.p;
    }
    const by = who(req);
    const before = o.status;
    o.delivery = Object.assign({}, o.delivery, { status: step, [`${step}At`]: new Date().toISOString() });
    o.log = Array.isArray(o.log) ? o.log : [];
    o.log.push({ at: new Date().toISOString(), by, what: STEP_TEXT[step] });
    // Next build: starting the ride ("picked" or "onway") means the rider has the food, so it is prepared too.
    if (['picked', 'onway'].includes(step) && !['ready', 'done', 'cancelled'].includes(o.status)) o.status = 'ready';
    if (step === 'delivered') {
      o.status = 'done';
      if (req.body.cash && !o.paid) { o.paid = true; o.log.push({ at: new Date().toISOString(), by, what: 'Cash collected' }); }
    }
    if (x.onDeliveryStep) await x.onDeliveryStep(o, step, req);
    if (o.status !== before) { await x.onStatusChange(o, before, by); onStatus(o); }
    if (step === 'onway') smsNote(o, 'onway');
    if (step === 'onway') push(customerTokens(o), `Order ${o.id}`, `${o.driver.name} is on the way with your order.`, { kind: 'status', id: o.id, channel: 'orders' });
    await orders.set(orders.get());
    audit(by, `delivery-${step}`, o.id);
    res.json(driverView(o));
  });
  // The driver's phone sends where it is, every few seconds while a delivery is picked up or on the way.
  app.post('/api/driver/location', driverOnly, limit('driverloc', 2000, 15 * 60e3), json, async (req, res) => {
    const lat = Number(req.body.lat);
    const lng = Number(req.body.lng);
    if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return bad(res, 'No location.');
    const spot = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, acc: Math.round(Number(req.body.acc) || 0), heading: Number(req.body.heading) || null, speed: Number(req.body.speed) || null, at: new Date().toISOString() };
    const all = spots.get();
    all[myId(req)] = spot;
    await spots.set(all);
    if (x.onSpot) x.onSpot(myId(req), spot);
    res.json({ ok: true });
  });
  app.post('/api/driver/stop', driverOnly, async (req, res) => {
    const all = spots.get();
    delete all[myId(req)];
    await spots.set(all);
    res.json({ ok: true });
  });

  // What the customer sees about the delivery (added to the order status for its owner).
  function trackFor(o) {
    if (o.type !== 'delivery') return null;
    const out = { destination: o.location || null, cafe: content.get().delivery || null, route: o.route ? { km: o.route.km, min: o.route.min, poly: o.route.poly || '' } : null };
    if (!o.driver) return Object.assign(out, { status: 'waiting' });
    out.status = (o.delivery && o.delivery.status) || 'assigned';
    out.driver = { name: o.driver.name, phone: o.driver.phone || '' };
    const spot = spots.get()[o.driver.id];
    // The driver is shown only while this delivery is on its way and the location is fresh.
    if (feature('driverTracking') && spot && ['picked', 'onway'].includes(out.status) && Date.now() - Date.parse(spot.at) < 10 * 60e3) out.where = spot;
    return out;
  }

  // Version 17: say once at start whether Firebase push is set up (never the key itself).
  console.log(`Firebase push for staff phones: ${process.env.FCM_SERVICE_ACCOUNT ? 'set up' : 'NOT set up (phones ring only while the app is open)'}`);
  return { tokId, ringStat: (t) => stats.get(t), push, smsNote, onNewOrder, onCustomerCancel, onTableCall, onStatus, trackFor, drivers, driverView, myId, tokens, spots, staffTokens, driverTokens, customerTokens, rideTokens };
};
