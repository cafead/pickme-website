'use strict';
/*
 * Version 14 (28 Nov 2026): the cafe team's work on deliveries, for the "Pick Me Cafe Staff" Android app and the website.
 *
 * - Delivery on/off: the admin switch (content.delivery.on) and the driver's own "on leave". Off = customers cannot
 *   choose delivery. With no driver login at all, delivery stays as before (staff deliver).
 * - A new delivery goes to the driver by itself (one driver; with more, the one with the fewest deliveries).
 * - The driver answers with his time to reach the cafe; the counter acknowledges with the time the order takes;
 *   the server works out when to start making it, and rings the counter then.
 * - Rings again every 30 seconds while nobody acknowledges; the owner gets an email after 3 minutes.
 * - Chat between a customer and the cafe staff (per order, or before ordering by the browser's device id).
 * - At the door: cash, eSewa or Fonepay collected by the driver; cash stays "with the driver" until the counter
 *   takes it. Customer not reachable: 10 minutes, then back to the cafe as "Not delivered".
 * - Road times from the free OSRM service (straight line x 1.4 at 22 km/h when it does not answer).
 * - Driver record (deliveries, km, cash) and the staff app's "new version" notice (GitHub releases "staff-N").
 */
// Version names (owner, 1 Dec 2026: the new version is 2.0): builds before v2From are 1.<build>, then 2.<build - v2From>.
// Staff app version names (2.0 from GitHub build 17); a default when the staff folder is not deployed.
const { v2From, names = {} } = (() => { try { return require('../staff/version.json'); } catch (e) { return { v2From: 17, names: { 18: '2.0' } }; } })();
const vlabel = (b) => names[String(Number(b))] || (Number(b) >= v2From ? `2.${Number(b) - v2From}` : `1.${b}`);

const { ringStart } = require('./ringtime');
const PAID = require('./paid');

module.exports = function team(x) {
  const { app, Store, json, str, bad, limit, content, orders, auth, audit, allow, who, notify, DELIV, NP_OFFSET } = x;
  const state = new Store('team.json', { leave: {}, latest: null });
  const chats = new Store('chats.json', {});
  const deskGuard = allow('admin', 'staff');
  const driverGuard = allow('driver', 'admin', 'staff');
  const teamGuard = allow('admin', 'staff', 'driver');
  const adminGuard = allow('admin');
  const now = () => new Date().toISOString();
  const ms = (iso) => Date.parse(iso) || 0;
  const open = (o) => !['done', 'cancelled'].includes(o.status);
  const logLine = (o, by, what) => { o.log = Array.isArray(o.log) ? o.log : []; o.log.push({ at: now(), by, what }); };
  const t12 = (iso) => {
    const d = new Date(ms(iso) + NP_OFFSET);
    const h = d.getUTCHours();
    return `${((h + 11) % 12) + 1}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  };
  // When the order is wanted: now, or the day and time the guest chose (Nepal time).
  const dueAt = (o) => (o.schedule && o.schedule.date && o.schedule.time ? Date.parse(`${o.schedule.date}T${o.schedule.time}:00+05:45`) || ms(o.createdAt) : ms(o.createdAt));

  /* ---------- delivery on / off ---------- */
  const drivers = () => DELIV.drivers();
  const onLeave = (id) => Boolean((state.get().leave || {})[id]);
  const freeDrivers = () => drivers().filter((d) => !onLeave(d.id));
  function deliveryOff() {
    const d = content.get().delivery || {};
    if (d.on === false) return 'off';
    if (drivers().length && !freeDrivers().length) return 'leave';
    return '';
  }
  const OFF_TEXT = 'Delivery is not available right now. You can still order for pickup or at the cafe.';

  /* ---------- road times ---------- */
  const cafe = () => { const d = content.get().delivery || {}; return Number(d.lat) && Number(d.lng) ? { lat: Number(d.lat), lng: Number(d.lng) } : null; };
  const flat = (a, b) => {
    const r = (v) => (v * Math.PI) / 180;
    const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(h));
  };
  const routes = new Map(); // "lat,lng>lat,lng" (3 decimals) -> { min, km, at }
  async function route(a, b) {
    if (!a || !b) return { min: 12, km: 3, guess: true };
    const key = `${a.lat.toFixed(3)},${a.lng.toFixed(3)}>${b.lat.toFixed(3)},${b.lng.toFixed(3)}`;
    const hit = routes.get(key);
    if (hit && Date.now() - hit.at < 6 * 3600e3) return hit;
    const km = flat(a, b) * 1.4;
    let out = { min: Math.max(1, Math.round((km / 22) * 60)), km: Math.round(km * 10) / 10, guess: true, at: Date.now() };
    if (process.env.ROUTES !== 'off') {
      try {
        const c = new AbortController();
        const timer = setTimeout(() => c.abort(), 2500);
        const r = await fetch(`${process.env.OSRM_URL || 'https://router.project-osrm.org'}/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=false`, { signal: c.signal, headers: { 'User-Agent': 'pickmecafe.com.np' } });
        clearTimeout(timer);
        const j = await r.json();
        const leg = j && j.routes && j.routes[0];
        // A motorbike in town is a little slower than the map's car time.
        if (leg && leg.distance >= 0) out = { min: Math.max(1, Math.round((leg.duration * 1.25) / 60)), km: Math.round(leg.distance / 100) / 10, at: Date.now() };
      } catch (e) { /* keeps the straight-line guess */ }
    }
    if (routes.size > 3000) routes.clear();
    routes.set(key, out);
    return out;
  }
  // Version 17: an order paid online before it left (eSewa / Fonepay at checkout): the rider never takes money for it.
  const prepaid = (o) => Boolean(o && o.payment && ['esewa', 'fonepay'].includes(o.payment.method));
  const paidHook = (o, method, by) => { if (x.onPaid) Promise.resolve(x.onPaid(o, method, by)).catch((e) => console.error('Bill settle:', e.message)); };
  // A paid order that did not reach the customer: the money has to go back (or stay as Pick Me points).
  function needRefund(o, why) {
    if (!o || !o.paid || o.refund) return;
    o.refund = { amount: o.total, why, at: now(), need: true };
    DELIV.push(DELIV.staffTokens(), `${o.id}: refund needed`, `The customer paid Rs. ${o.total}. Give it back, or keep it as Pick Me points.`, { kind: 'order', id: o.id, channel: 'orders' });
  }
  const noAnswerMin = () => { const v = Number((content.get().delivery || {}).noAnswerMin); return [1, 2, 3].includes(v) ? v : 1; };
  const spotOf = (id) => {
    const s = DELIV.spots.get()[id];
    return s && Date.now() - ms(s.at) < 10 * 60e3 ? s : null;
  };
  const activeOf = (driverId) => orders.get().filter((o) => o.type === 'delivery' && o.driver && o.driver.id === driverId && open(o) && !(o.delivery && o.delivery.status === 'returned'))
    .sort((a, b) => dueAt(a) - dueAt(b));

  // How long until a driver could be at a new customer's door, when he is already out (owner's rule, 28 Nov 2026):
  // the rest of the current trip + 5 minutes to hand over + the ride back + the ride to the new customer.
  async function busyEstimate(dest) {
    const free = freeDrivers();
    if (!free.length) return null;
    let best = null;
    for (const d of free) {
      const mine = activeOf(d.id).filter((o) => dueAt(o) - Date.now() < 60 * 60e3);
      if (!mine.length) return null; // somebody is free
      let min = 0;
      let at = spotOf(d.id) || cafe();
      for (const o of mine) {
        const st = (o.delivery && o.delivery.status) || 'assigned';
        if (o.location) {
          if (!['picked', 'onway'].includes(st)) { min += (await route(at, cafe())).min; at = cafe(); }
          min += (await route(at, o.location)).min + 5;
          at = o.location;
        } else min += 15;
      }
      min += (await route(at, cafe())).min;
      if (dest) min += (await route(cafe(), dest)).min;
      if (best === null || min < best) best = min;
    }
    return best;
  }
  app.get('/api/delivery/estimate', limit('estimate', 300, 15 * 60e3), async (req, res) => {
    const off = deliveryOff();
    if (off) return res.json({ off: true, text: OFF_TEXT });
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const dest = Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? { lat, lng } : null;
    const busy = await busyEstimate(dest).catch(() => null);
    if (busy === null) {
      const ride = dest && cafe() ? (await route(cafe(), dest)).min : null;
      return res.json({ off: false, busy: false, rideMin: ride });
    }
    const minutes = Math.ceil(busy / 5) * 5;
    res.json({ off: false, busy: true, minutes, text: `Taking longer than usual: all delivery drivers are busy. Your order would reach you in about ${minutes} minutes. You can chat with our staff for more information.` });
  });

  /* ---------- a new order ---------- */
  async function assign(o, d, by) {
    o.driver = { id: d.id, name: d.name, phone: d.phone || '' };
    o.delivery = Object.assign({}, o.delivery, { status: 'assigned', assignedAt: now() });
    logLine(o, by, `Given to driver ${d.name}`);
  }
  // Called right after an order is stored. Gives a delivery to the driver and rings his phone.
  async function onNewOrder(order) {
    if (order.type !== 'delivery') return;
    const free = freeDrivers();
    if (!free.length) return;
    const d = free.map((y) => ({ y, n: activeOf(y.id).length })).sort((a, b) => a.n - b.n)[0].y;
    const list = orders.get();
    const o = list.find((y) => y.id === order.id);
    if (!o || o.driver) return;
    await assign(o, d, 'auto');
    await orders.set(orders.get());
    if (o.driver && dueAt(o) - Date.now() < 60 * 60e3) ringDriver(o); // taken off him again meanwhile: nobody to ring
  }
  const ringDriver = (o) => DELIV.push(DELIV.driverTokens(o.driver.id), `New delivery ${o.id}`, `${o.address || 'See the map'} · Rs. ${o.total}${o.payment.method === 'cod' ? ' cash' : ''}. Tap to say when you can be at the cafe.`, { kind: 'delivery', id: o.id, channel: 'alarm' });

  /* ---------- the driver's time, the counter's time ---------- */
  function plan(o) {
    const p = o.prep;
    if (!p || !p.min) return;
    const eta = o.type === 'delivery' && o.delivery && o.delivery.eta ? ms(o.delivery.eta.at) + o.delivery.eta.min * 60e3 : 0;
    const base = Math.max(Date.now(), dueAt(o) - p.min * 60e3);
    const earliest = (['preparing', 'ready'].includes(o.status) ? ms(p.at) : base) + p.min * 60e3;
    const readyAt = Math.max(earliest, ['preparing', 'ready'].includes(o.status) ? 0 : eta);
    p.readyAt = new Date(readyAt).toISOString();
    p.startAt = new Date(readyAt - p.min * 60e3).toISOString();
    if (ms(p.startAt) - Date.now() < 60e3) p.rang = true; else delete p.rang;
  }
  const mine = (req) => DELIV.myId(req);
  // What a delivery's customer is told when the cafe receives it (never that the rider is coming before he said so).
  const receivedText = (o) => `Your order is being prepared${o.delivery && o.delivery.eta ? ' and the rider is on his way to the cafe' : ''}.`;
  const firstName = (req) => String((req.session && req.session.name) || 'Owner').split(' ')[0];

  app.post('/api/driver/orders/:id/eta', driverGuard, json, async (req, res) => {
    const min = Math.round(Number(req.body.minutes));
    if (!(min >= 0 && min <= 180)) return bad(res, 'Please give the minutes you need to reach the cafe.');
    const list = orders.get();
    const o = list.find((y) => y.id === req.params.id);
    if (!o || !o.driver) return res.sendStatus(404);
    if (req.session.role === 'driver' && o.driver.id !== mine(req)) return res.sendStatus(403);
    const again = Boolean(o.delivery && o.delivery.eta);
    o.delivery = Object.assign({}, o.delivery, { eta: { min, at: now() } });
    delete o.delivery.noAnswer;
    logLine(o, who(req), `Driver: ${min} min to the cafe`);
    if (o.status === 'acknowledged') plan(o);
    await orders.set(orders.get());
    DELIV.push(DELIV.staffTokens(), `${o.driver.name}: ${min ? `${min} min to the cafe` : 'at the cafe'}`, `${again ? 'New time for' : 'Delivery'} ${o.id}.${o.status === 'pending' ? ' Acknowledge it and enter the time it takes.' : o.prep && !o.prep.rang ? ` Start making it at ${t12(o.prep.startAt)}.` : ''}`, { kind: 'eta', id: o.id, channel: again ? 'orders' : 'alarm' });
    res.json(DELIV.driverView(o));
  });

  // The counter acknowledges an order and says how long it takes. One person acknowledges; the others see who did.
  app.post('/api/desk/orders/:id/accept', deskGuard, json, async (req, res) => {
    const min = Math.round(Number(req.body.readyMin));
    const list = orders.get();
    const o = list.find((y) => y.id === req.params.id);
    if (!o) return res.sendStatus(404);
    if (o.status !== 'pending') return res.status(409).json({ error: o.ack ? `Already received by ${o.ack.name}.` : 'This order is already received.', order: o });
    if (!(min >= 1 && min <= 600)) return bad(res, 'Please enter how many minutes the order takes.');
    const before = o.status;
    o.status = 'acknowledged';
    o.ack = { by: who(req), name: firstName(req), at: now() };
    o.prep = { min, at: now(), by: who(req) };
    plan(o);
    o.updatedAt = now(); o.updatedBy = who(req);
    logLine(o, who(req), `Acknowledged, takes ${min} min (ready about ${t12(o.prep.readyAt)})`);
    await x.onStatusChange(o, before, who(req));
    await orders.set(orders.get());
    audit(who(req), 'order-accepted', o.id);
    // Next build (owner, 5 Dec 2026): a delivery's customer hears only what has really happened. The barista's
    // "Receive" = "Order received, being prepared"; the rider's own answer adds "the rider is on his way to the cafe".
    if (DELIV.smsNote) DELIV.smsNote(o, 'received');
    if (o.type === 'delivery') DELIV.push(DELIV.customerTokens(o), `Order ${o.id} received`, receivedText(o), { kind: 'status', id: o.id, channel: 'orders' });
    else DELIV.push(DELIV.customerTokens(o), `Order ${o.id} accepted`, `It will be ready about ${t12(o.prep.readyAt)}.`, { kind: 'status', id: o.id, channel: 'orders' });
    // The other staff phones stop ringing.
    DELIV.push(DELIV.staffTokens(), `${o.id}: acknowledged by ${o.ack.name}`, o.prep.rang ? `Ready about ${t12(o.prep.readyAt)}.` : `Start making it at ${t12(o.prep.startAt)}.`, { kind: 'order', id: o.id, channel: 'orders' });
    res.json(o);
  });
  // More (or less) time, at any stage before it is ready.
  app.post('/api/desk/orders/:id/time', deskGuard, json, async (req, res) => {
    const min = Math.round(Number(req.body.readyMin));
    const list = orders.get();
    const o = list.find((y) => y.id === req.params.id);
    if (!o || !open(o)) return res.sendStatus(404);
    if (!(min >= 1 && min <= 600)) return bad(res, 'Please enter how many minutes from now.');
    o.prep = { min, at: now(), by: who(req) };
    if (['preparing', 'ready'].includes(o.status)) { o.prep.readyAt = new Date(Date.now() + min * 60e3).toISOString(); o.prep.startAt = now(); o.prep.rang = true; } else plan(o);
    logLine(o, who(req), `New time: ready about ${t12(o.prep.readyAt)}`);
    await orders.set(orders.get());
    if (o.type !== 'delivery') DELIV.push(DELIV.customerTokens(o), `Order ${o.id}`, `New time: it will be ready about ${t12(o.prep.readyAt)}.`, { kind: 'status', id: o.id, channel: 'orders' });
    if (o.driver) DELIV.push(DELIV.driverTokens(o.driver.id), `${o.id}: ready about ${t12(o.prep.readyAt)}`, 'The cafe changed the time.', { kind: 'delivery', id: o.id, channel: 'orders' });
    res.json(o);
  });

  /* ---------- at the customer's door ---------- */
  const driverOrder = (req, res) => {
    const list = orders.get();
    const o = list.find((y) => y.id === req.params.id);
    if (!o || !o.driver) { res.sendStatus(404); return {}; }
    if (req.session.role === 'driver' && o.driver.id !== mine(req)) { res.sendStatus(403); return {}; }
    return { list, o };
  };
  // What the driver shows the customer: the cafe's eSewa and Fonepay QR codes.
  app.get('/api/driver/pay', driverGuard, (req, res) => {
    const p = content.get().payment || {};
    const one = (k) => (p[k] && p[k].enabled !== false && p[k].qr ? { name: p[k].name || k, qr: p[k].qr, account: p[k].account || '' } : null);
    res.json({ esewa: one('esewa'), fonepay: one('fonepay') });
  });
  app.post('/api/driver/orders/:id/collect', driverGuard, json, async (req, res) => {
    const method = ['cash', 'esewa', 'fonepay'].includes(req.body.method) ? req.body.method : '';
    const { list, o } = driverOrder(req, res);
    if (!o) return;
    if (!method) return bad(res, 'Choose cash, eSewa or Fonepay.');
    if (x.riderOnly && x.riderOnly(o, req)) return res.status(403).json({ error: x.RIDER_ONLY_TEXT, code: 'rider' });
    if (prepaid(o)) return bad(res, `${o.id} was paid online. Do not take money for it.`);
    let fp = null;
    if (!o.paid && method === 'fonepay' && req.body.fonepayRef && x.fonepay && x.fonepay()) {
      const u = await x.fonepay().use(str(req.body.fonepayRef, 40), 'rider', o.id, o.total);
      if (u.error) return bad(res, u.error);
      fp = u.p;
    }
    if (!o.paid) {
      o.paid = true;
      o.payment.collected = { method, amount: o.total, at: now(), by: who(req), driverId: o.driver.id, ...(fp ? { api: true, ref: fp.ref, trace: fp.trace || '' } : {}) };
      if (method === 'cash') o.payment.cashHeld = true; else if (!fp) o.payment.toCheck = true;
      paidHook(o, method, who(req));
      logLine(o, who(req), method === 'cash' ? `Cash collected by the driver: Rs. ${o.total}` : `Paid to the cafe's ${method === 'esewa' ? 'eSewa' : 'Fonepay'} QR at the door (driver saw the customer's success screen)`);
      await orders.set(orders.get());
      audit(who(req), `collected-${method}`, o.id);
    }
    res.json(DELIV.driverView(o));
  });
  app.post('/api/driver/orders/:id/unreachable', driverGuard, json, async (req, res) => {
    const { list, o } = driverOrder(req, res);
    if (!o) return;
    if (req.body.reached) {
      if (o.delivery) delete o.delivery.unreach;
      logLine(o, who(req), 'Customer reached');
    } else if (!(o.delivery && o.delivery.unreach)) {
      o.delivery = Object.assign({}, o.delivery, { unreach: { at: now() } });
      logLine(o, who(req), 'Driver cannot reach the customer (10 minutes to wait)');
      DELIV.push(DELIV.staffTokens(), `${o.id}: driver cannot reach the customer`, `Please call ${o.name || 'the customer'} on ${o.phone}. ${o.driver.name} waits 10 minutes, then brings the order back.`, { kind: 'unreach', id: o.id, channel: 'alarm' });
      DELIV.push(DELIV.customerTokens(o), 'Your delivery is at your door', `${o.driver.name} is at your address and cannot reach you. Please answer your phone or come to the door.`, { kind: 'status', id: o.id, channel: 'orders' });
    }
    await orders.set(orders.get());
    res.json(DELIV.driverView(o));
  });
  app.post('/api/driver/orders/:id/return', driverGuard, async (req, res) => {
    const { list, o } = driverOrder(req, res);
    if (!o) return;
    const u = o.delivery && o.delivery.unreach;
    if (!u) return bad(res, 'Tap "Can\'t reach customer" first.');
    const left = Math.ceil((ms(u.at) + 10 * 60e3 - Date.now()) / 1000);
    if (left > 5 && req.session.role === 'driver') return bad(res, `Please wait ${Math.ceil(left / 60)} more minute${left > 60 ? 's' : ''}, and keep trying to call.`);
    const before = o.status;
    o.delivery = Object.assign({}, o.delivery, { status: 'returned', returnedAt: now() });
    o.status = 'cancelled';
    o.notDelivered = true;
    o.cancelledBy = 'undelivered';
    needRefund(o, 'Not delivered');
    logLine(o, who(req), 'Not delivered: the customer could not be reached. Order brought back to the cafe.');
    await x.onStatusChange(o, before, who(req));
    await orders.set(orders.get());
    audit(who(req), 'delivery-returned', o.id);
    DELIV.push(DELIV.staffTokens(), `${o.id}: NOT delivered`, `${o.driver.name} is bringing it back. The customer could not be reached.`, { kind: 'order', id: o.id, channel: 'orders' });
    DELIV.push(DELIV.customerTokens(o), `Order ${o.id} was not delivered`, 'We could not reach you at your address. Please call the cafe.', { kind: 'status', id: o.id, channel: 'orders' });
    notify(`Order ${o.id} NOT delivered`, `The driver (${o.driver.name}) waited 10 minutes and could not reach ${o.name || 'the customer'} (${o.phone}). The order (Rs. ${o.total}) came back to the cafe.`);
    res.json(DELIV.driverView(o));
  });
  // Cash the driver is carrying, and the counter taking it.
  app.get('/api/desk/driver-cash', teamGuard, (req, res) => {
    const id = req.session.role === 'driver' ? mine(req) : '';
    const rows = orders.get().filter((o) => o.payment && o.payment.cashHeld && (!id || (o.driver && o.driver.id === id)))
      .map((o) => ({ id: o.id, total: o.total, at: o.payment.collected.at, driver: o.driver ? o.driver.name : '', driverId: o.driver ? o.driver.id : '', name: o.name }));
    res.json({ total: rows.reduce((s, r) => s + r.total, 0), rows });
  });
  // Next build (owner, 5 Dec 2026): two closings. The customer sees "Delivered" at the door; inside the cafe a
  // cash order is closed only when the counter takes the rider's cash (`payment.cashReceived`, `closedAt`).
  async function takeCash(o, req) {
    delete o.payment.cashHeld;
    o.payment.cashReceived = { at: now(), by: who(req), name: firstName(req), amount: o.payment.collected && !o.payment.collected.atCounter && o.payment.collected.amount > 0 ? o.payment.collected.amount : o.total };
    o.closedAt = now();
    logLine(o, who(req), `Cash received from the driver: Rs. ${o.total} (order closed)`);
    if (x.onCashReceived) await x.onCashReceived(o, who(req)); // version 17: cash-on-delivery points are earned now
    audit(who(req), 'driver-cash-received', o.id);
  }
  // Somebody did this step a moment before: say so (it was "not found", which helps nobody).
  const already = (res, o, text) => (o ? res.status(409).json({ error: text, code: 'moved' }) : res.sendStatus(404));
  const byWhom = (v) => (v && v.name) || 'Somebody';
  app.post('/api/desk/orders/:id/cash-received', deskGuard, async (req, res) => {
    const list = orders.get();
    const o = list.find((y) => y.id === req.params.id);
    if (!o || !o.payment || !o.payment.cashHeld) return already(res, o, o && o.payment && o.payment.cashReceived ? `${byWhom(o.payment.cashReceived)} has already taken this cash.` : 'No cash is waiting for this order.');
    await takeCash(o, req);
    await orders.set(orders.get());
    res.json(o);
  });
  // Several at once: every order whose cash one rider carries (or the ids given).
  app.post('/api/desk/driver-cash/received', deskGuard, json, async (req, res) => {
    const ids = Array.isArray(req.body.ids) ? req.body.ids.map((v) => str(v, 40)) : null;
    const rider = str(req.body.driverId, 60);
    const list = orders.get();
    const rows = list.filter((o) => o.payment && o.payment.cashHeld && (ids ? ids.includes(o.id) : !rider || (o.driver && o.driver.id === rider)));
    if (!rows.length) return bad(res, 'No cash is waiting.');
    for (const o of rows) await takeCash(o, req);
    await orders.set(orders.get());
    const total = rows.reduce((a, o) => a + o.total, 0);
    res.json({ ok: true, count: rows.length, total, ids: rows.map((o) => o.id) });
  });
  // Version 17: a QR payment taken at the door is seen in the cafe's eSewa / Fonepay statement.
  app.post('/api/desk/orders/:id/qr-seen', deskGuard, async (req, res) => {
    const list = orders.get();
    const o = list.find((y) => y.id === req.params.id);
    if (!o || !o.payment || !o.payment.toCheck) return already(res, o, o && o.payment && o.payment.checked ? `${byWhom(o.payment.checked)} has already seen this payment.` : 'No payment of this order waits to be checked.');
    delete o.payment.toCheck;
    o.payment.checked = { at: now(), by: who(req), name: firstName(req) };
    logLine(o, who(req), `Door payment seen in the statement (${o.payment.collected ? o.payment.collected.method : 'QR'})`);
    await orders.set(orders.get());
    audit(who(req), 'door-qr-seen', o.id);
    res.json(o);
  });
  // A paid order that was not delivered or was cancelled: "Refunded" or "Kept as Pick Me points".
  app.post('/api/desk/orders/:id/refund', deskGuard, json, async (req, res) => {
    const list = orders.get();
    const o = list.find((y) => y.id === req.params.id);
    if (!o || !o.refund || !o.refund.need) return already(res, o, o && o.refund && o.refund.how ? `${byWhom(o.refund)} has already done this: ${o.refund.how === 'credit' ? 'kept as Pick Me points' : 'the money was given back'}.` : 'This order needs no refund.');
    if (o.status !== 'cancelled') return res.status(409).json({ error: `Order ${o.id} is not cancelled, so its money stays. Cancel the order first.`, code: 'open' });
    const how = req.body.how === 'credit' ? 'credit' : req.body.how === 'refunded' ? 'refunded' : '';
    if (!how) return bad(res, 'Choose Refunded or Kept as points.');
    if (how === 'credit' && !x.onCredit) return bad(res, 'Pick Me points are switched off.');
    // Taken before the first wait: a second press, or another phone, at the same moment finds it done.
    const asked = o.refund; const undo = () => { if (!o.refund.doneAt) o.refund = asked; };
    o.refund = Object.assign({}, asked, { need: false, how, by: who(req), name: firstName(req) });
    let bill = '';
    // Given back in cash or online: the page asks; an older page means the way it was paid. Its bill is cancelled with it.
    const way = how === 'refunded' ? (['cash', 'online'].includes(req.body.way) ? req.body.way : PAID.way(o) === 'cash' ? 'cash' : PAID.way(o) ? 'online' : '') : '';
    try {
      if (how === 'credit') { const why = await x.onCredit(o, who(req)); if (why) { undo(); return bad(res, why); } }
      if (how === 'refunded' && x.onRefunded) bill = await x.onRefunded(o, way, req);
    } catch (e) { undo(); throw e; }
    o.refund = Object.assign({}, o.refund, { ...(way ? { way } : {}), ...(bill ? { bill } : {}), need: false, how, doneAt: now(), by: who(req), name: firstName(req) });
    logLine(o, who(req), how === 'credit' ? `Rs. ${o.refund.amount} kept as ${o.refund.amount} Pick Me points` : `Rs. ${o.refund.amount} given back${way ? ` (${way === 'cash' ? 'cash' : 'online'})` : ''}`);
    await orders.set(orders.get());
    audit(who(req), `refund-${how}`, o.id);
    // With a bill, "Bill … cancelled" is in the day's log already.
    if (x.deskLog && !bill) await x.deskLog({ kind: 'refund', by: who(req), name: String((req.session && req.session.name) || 'Owner'), text: how === 'credit' ? `Order ${o.id}: its money was kept as Pick Me points` : `Order ${o.id}: its money was given back${way ? (way === 'cash' ? ' in cash' : ' online') : ''}`, amount: o.refund.amount });
    res.json(o);
  });
  // The rider did not answer in the app; the counter called him and types what he said.
  app.post('/api/desk/orders/:id/rider-phone', deskGuard, json, async (req, res) => {
    const riderMin = Math.round(Number(req.body.riderMin));
    const readyMin = Math.round(Number(req.body.readyMin));
    const list = orders.get();
    const o = list.find((y) => y.id === req.params.id);
    if (!o || !o.driver || !open(o)) return res.sendStatus(404);
    if (!(riderMin >= 0 && riderMin <= 180)) return bad(res, 'How many minutes does he need to reach the cafe?');
    if (!(readyMin >= 1 && readyMin <= 600)) return bad(res, 'How many minutes does the food take?');
    const before = o.status;
    o.delivery = Object.assign({}, o.delivery, { eta: { min: riderMin, at: now(), byPhone: { by: who(req), name: firstName(req) } } });
    delete o.delivery.noAnswer; delete o.delivery.late;
    if (o.status === 'pending') { o.status = 'acknowledged'; o.ack = { by: who(req), name: firstName(req), at: now() }; }
    o.prep = { min: readyMin, at: now(), by: who(req) };
    if (['preparing', 'ready'].includes(o.status)) { o.prep.readyAt = new Date(Date.now() + readyMin * 60e3).toISOString(); o.prep.startAt = now(); o.prep.rang = true; } else plan(o);
    o.updatedAt = now(); o.updatedBy = who(req);
    logLine(o, who(req), `${firstName(req)} called ${o.driver.name}: ${riderMin} min to the cafe; food ready about ${t12(o.prep.readyAt)}`);
    if (o.status !== before) await x.onStatusChange(o, before, who(req));
    await orders.set(orders.get());
    audit(who(req), 'rider-by-phone', o.id);
    DELIV.push(DELIV.driverTokens(o.driver.id), `${o.id}: noted ${riderMin} min`, `${firstName(req)} wrote down what you said on the phone. Food ready about ${t12(o.prep.readyAt)}.`, { kind: 'delivery', id: o.id, channel: 'orders' });
    DELIV.push(DELIV.staffTokens(), `${o.id}: ${firstName(req)} called ${o.driver.name}`, `${riderMin} min to the cafe, ready about ${t12(o.prep.readyAt)}.`, { kind: 'order', id: o.id, channel: 'orders' });
    res.json(o);
  });
  // Where each rider is, for the delivery cards: at the cafe, how far away, on the road, or not seen for a while.
  app.get('/api/desk/rider-status', deskGuard, (req, res) => {
    const out = {};
    const c = cafe();
    const t = Date.now();
    for (const o of orders.get().slice(0, 300)) {
      if (!o.driver || !open(o) || o.type !== 'delivery') continue;
      const s = DELIV.spots.get()[o.driver.id];
      const d = o.delivery || {};
      const r = { driver: o.driver.name, phone: (DELIV.drivers().find((v) => v.id === o.driver.id) || {}).phone || '', step: d.status || 'assigned', noAnswer: Boolean(d.noAnswer), late: Boolean(d.late) };
      if (s) {
        r.seenSec = Math.max(0, Math.round((t - ms(s.at)) / 1000));
        r.where = { lat: s.lat, lng: s.lng };
        if (c) { r.km = Math.round(flat(c, s) * 10) / 10; r.atCafe = r.km < 0.15; }
      }
      const tr = trips.get(o.id);
      if (tr && tr.progress != null) r.progress = Math.round(tr.progress * 100) / 100;
      out[o.id] = r;
    }
    res.json(out);
  });
  // Called by delivery.js on each step of the driver.
  const trips = new Map(); // order id -> km ridden with it (kept in memory; a restart falls back to the road distance)
  const returning = new Map(); // driver id -> { at, total (km), orderId, progress }: riding back to the cafe after a delivery
  const lastBar = new Map(); // order id -> { at, p }: the last "where is the scooter" notice sent to staff phones
  const clamp = (v) => Math.max(0, Math.min(1, v));
  // The ride as one line: cafe on the left, the customer on the right, the scooter in between (for the lock screen).
  function barText(p, back) {
    const n = 12; const at = Math.round(clamp(p) * (n - 1));
    let out = '';
    for (let i = 0; i < n; i += 1) out += i === at ? '🛵' : i < at ? '━' : '┄';
    return `☕${out}🏠${back ? '  (coming back)' : ''}`;
  }
  function pushBar(o, p, back, extra) {
    const k = back ? `back-${o.driver.id}` : o.id;
    const last = lastBar.get(k);
    if (last && Date.now() - last.at < 50e3 && Math.abs(last.p - p) < 0.2) return;
    if (last && Math.abs(last.p - p) < 0.05 && Date.now() - last.at < 5 * 60e3) return;
    lastBar.set(k, { at: Date.now(), p });
    DELIV.push(DELIV.staffTokens().filter((t) => t.type === 'fcm'), `${o.driver.name}: ${back ? 'coming back to the cafe' : `on the way with ${o.id}`}`, `${barText(p, back)}${extra ? `  ${extra}` : ''}`, { kind: 'ride', id: k, channel: 'ride' });
    // The customer's own phone (customers' app, Android): the same line on the lock screen.
    if (!back && o.key && DELIV.rideTokens) DELIV.push(DELIV.rideTokens(o), `${o.driver.name} is on the way with your order`, `${barText(p, false)}${extra ? `  ${extra}` : ''}`, { kind: 'ride', id: o.id, channel: 'ride' });
  }
  async function onDeliveryStep(o, step, req) {
    if ((step === 'picked' || step === 'onway') && prepaid(o) && !o.paid && !(o.alerts && o.alerts.prepaidLeft)) {
      o.alerts = Object.assign({}, o.alerts, { prepaidLeft: now() });
      DELIV.push(DELIV.staffTokens(), `${o.id}: payment not confirmed`, `${o.driver.name} has the food, but the online payment of Rs. ${o.total} is not confirmed yet. Check eSewa / Fonepay now.`, { kind: 'order', id: o.id, channel: 'alarm' });
    }
    if (step === 'picked' || step === 'onway') {
      if (o.delivery) delete o.delivery.late;
      if (!trips.has(o.id)) trips.set(o.id, { km: 0, last: spotOf(o.driver.id) });
      if (o.delivery) delete o.delivery.unreach;
      returning.delete(o.driver.id);
      if (o.location && cafe()) route(cafe(), o.location).then((r) => { const t = trips.get(o.id); if (t) t.total = Math.max(0.2, r.km); }).catch(() => {});
    }
    if (step === 'delivered') {
      const t = trips.get(o.id);
      trips.delete(o.id);
      arrive.delete(o.id);
      // He now rides back: the counter sees the scooter come back along the same line.
      if (o.location && cafe() && !activeOf(o.driver.id).some((v) => v.id !== o.id && v.delivery && ['picked', 'onway'].includes(v.delivery.status))) returning.set(o.driver.id, { at: Date.now(), total: (t && t.total) || Math.max(0.2, flat(cafe(), o.location) * 1.4), orderId: o.id, name: o.driver.name, progress: 1 });
      let km = t && t.km > 0.2 ? t.km : 0;
      if (!km && o.location && cafe()) km = (await route(cafe(), o.location)).km;
      // There and back.
      o.delivery.km = Math.round(km * 2 * 10) / 10;
      if (o.delivery) delete o.delivery.unreach;
      const m = req && req.body && req.body.method;
      if (!o.paid && !prepaid(o) && ['cash', 'esewa', 'fonepay'].includes(m)) {
        o.paid = true;
        o.payment.collected = { method: m, amount: o.total, at: now(), by: who(req), driverId: o.driver.id };
        // Cash stays "with the rider" until the counter takes it; a QR payment waits for staff to see it in the statement.
        if (m === 'cash') o.payment.cashHeld = true;
        else if (req.fpChecked) Object.assign(o.payment.collected, { api: true, ref: req.fpChecked.ref, trace: req.fpChecked.trace || '' });
        else o.payment.toCheck = true;
        paidHook(o, m, who(req));
      } else if (o.paid && req && req.body && req.body.cash && !o.payment.collected) {
        // The older driver page: "cash collected" ticked on Delivered.
        o.payment.collected = { method: 'cash', amount: o.total, at: now(), by: who(req), driverId: o.driver.id };
        o.payment.cashHeld = true;
        paidHook(o, 'cash', who(req)); // the bill printed for it is paid too, as at the staff app's door step
      }
    }
  }
  // The driver's phone sent where it is: add up the ride, and keep the arrival time fresh.
  const arrive = new Map(); // order id -> { min, at }
  const atCafeAt = new Map(); // driver id -> last time his phone was at the cafe (ms)
  async function onSpot(driverId, spot) {
    const c = cafe();
    const list = orders.get();
    let save = false;
    // Next build: the ride starts by itself when the rider's phone leaves the cafe (about 150 m) with a prepared order.
    if (c) {
      if (flat(spot, c) < 0.15) atCafeAt.set(driverId, Date.now());
      else if (Date.now() - (atCafeAt.get(driverId) || 0) < 30 * 60e3) {
        const ready = activeOf(driverId).filter((o) => o.status === 'ready' && !['picked', 'onway', 'delivered', 'returned'].includes((o.delivery || {}).status));
        if (ready.length) {
          atCafeAt.delete(driverId);
          for (const o of ready) {
            await startRide(o, o.driver.name, 'auto');
            audit('server', 'delivery-started-auto', o.id);
            DELIV.push(DELIV.staffTokens(), `${o.driver.name} left with ${o.id}`, 'The ride started by itself when he left the cafe.', { kind: 'order', id: o.id, channel: 'orders' });
            DELIV.push(DELIV.driverTokens(driverId), `${o.id}: ride started`, 'You left the cafe, so the ride started by itself. The customer now sees you on the way.', { kind: 'delivery', id: o.id, channel: 'orders' });
          }
          save = true;
        }
      }
    }
    for (const o of activeOf(driverId)) {
      const d = o.delivery || {};
      if (!['picked', 'onway'].includes(d.status)) continue;
      if (d.locOff) { delete d.locOff; logLine(o, o.driver.name, "Rider's location is on again"); save = true; }
      if (o.location && flat(spot, o.location) <= 0.08 && (await markArrived(o, o.driver.name))) save = true;
    }
    if (save) await orders.set(orders.get());
    const back = returning.get(driverId);
    if (back && cafe()) {
      const left = flat(spot, cafe());
      back.progress = clamp((left * 1.4) / back.total);
      if (left < 0.15 || Date.now() - back.at > 45 * 60e3) { returning.delete(driverId); DELIV.push(DELIV.staffTokens().filter((t) => t.type === 'fcm'), `${back.name} is back at the cafe`, barText(0, true), { kind: 'ride', id: `back-${driverId}`, channel: 'ride' }); }
      else pushBar({ id: back.orderId, driver: { id: driverId, name: back.name } }, back.progress, true);
    }
    for (const o of activeOf(driverId)) {
      const st = o.delivery && o.delivery.status;
      if (!['picked', 'onway'].includes(st)) continue;
      const t = trips.get(o.id) || { km: 0, last: null };
      if (t.last) { const d = flat(t.last, spot); if (d > 0.01 && d < 3) t.km += d; }
      t.last = spot;
      trips.set(o.id, t);
      if (o.location && t.total) { t.progress = clamp(1 - (flat(spot, o.location) * 1.4) / t.total); const a0 = arrive.get(o.id); pushBar(o, t.progress, false, a0 && a0.min != null ? `${a0.min} min` : ''); }
      const a = arrive.get(o.id);
      if (o.location && (!a || Date.now() - a.at > 45e3)) {
        arrive.set(o.id, { min: a ? a.min : null, at: Date.now() });
        route(spot, o.location).then((r) => arrive.set(o.id, { min: r.min, at: Date.now() })).catch(() => {});
      }
    }
  }

  /* ---------- next build (owner, 5 Dec 2026): the delivery flow ---------- */
  // Start the ride: the rider has the food. It also marks the order prepared (he would not leave without it).
  // Used by the counter's "Start the ride for him" (owner and counter staff) and by the server itself
  // when the rider's phone leaves the cafe (about 150 m) with a prepared order.
  async function startRide(o, by, how) {
    const t = now();
    const before = o.status;
    o.delivery = Object.assign({}, o.delivery, { status: 'onway', pickedAt: (o.delivery && o.delivery.pickedAt) || t, onwayAt: t, startedBy: how });
    delete o.delivery.noAnswer; delete o.delivery.late;
    if (!['ready', 'done', 'cancelled'].includes(o.status)) o.status = 'ready';
    o.updatedAt = t; o.updatedBy = by;
    logLine(o, by, how === 'auto' ? 'On the way: ride started by itself (the rider left the cafe with the order)' : how === 'counter' ? 'On the way: ride started by the counter for the rider' : 'On the way');
    await onDeliveryStep(o, 'onway', null);
    if (o.status !== before) await x.onStatusChange(o, before, by);
    if (DELIV.smsNote) DELIV.smsNote(o, 'onway');
    DELIV.push(DELIV.customerTokens(o), `Order ${o.id} is on the way`, `${o.driver.name} is on the way with your order.`, { kind: 'status', id: o.id, channel: 'orders' });
  }
  app.post('/api/desk/orders/:id/start-ride', deskGuard, async (req, res) => {
    const list = orders.get();
    const o = list.find((y) => y.id === req.params.id);
    if (!o || o.type !== 'delivery' || !o.driver || !open(o)) return res.sendStatus(404);
    // Owner, 7 Dec 2026 22:28: counter staff may start the ride for the rider too, also on pay-on-delivery orders
    // (starting the ride moves no money; taking the payment and closing stay with the rider and the owner).
    if (['picked', 'onway', 'delivered', 'returned'].includes((o.delivery || {}).status)) return res.json(o);
    await startRide(o, who(req), 'counter');
    await orders.set(orders.get());
    audit(who(req), 'delivery-started-by-counter', o.id);
    DELIV.push(DELIV.driverTokens(o.driver.id), `${o.id}: ride started for you`, `${firstName(req)} started the ride. The customer now sees you on the way.`, { kind: 'delivery', id: o.id, channel: 'orders' });
    res.json(o);
  });
  // The rider is at the customer's door (his own tap, or his phone within about 80 m of the pin).
  async function markArrived(o, by) {
    if (o.delivery.arrivedAt) return false;
    o.delivery.arrivedAt = now();
    logLine(o, by, 'Rider has arrived at the address');
    DELIV.push(DELIV.customerTokens(o), 'Your rider has arrived', `${o.driver.name} is at your address with order ${o.id}.`, { kind: 'status', id: o.id, channel: 'orders' });
    return true;
  }
  app.post('/api/driver/orders/:id/arrived', driverGuard, async (req, res) => {
    const { list, o } = driverOrder(req, res);
    if (!o) return;
    if (!['picked', 'onway'].includes((o.delivery || {}).status)) return bad(res, 'Start the ride first.');
    await markArrived(o, who(req));
    await orders.set(orders.get());
    res.json(DELIV.driverView(o));
  });
  // The rider's phone says its location is off (or not allowed all the time) during a delivery.
  async function locationOff(o, why) {
    const d = o.delivery;
    if (d.locOff) return false;
    d.locOff = now();
    logLine(o, o.driver.name, `Rider's location off during the ride${why ? ` (${why})` : ''}`);
    DELIV.push(DELIV.driverTokens(o.driver.id), 'Turn your location on', `The customer of ${o.id} cannot see you. Open Pick Me Cafe Staff and turn location on.`, { kind: 'delivery', id: o.id, channel: 'alarm' });
    DELIV.push(DELIV.staffTokens(), `${o.driver.name}'s location is off`, `${o.id} is on the road but his phone does not share where he is. Call him if it stays off.`, { kind: 'order', id: o.id, channel: 'orders' });
    return true;
  }
  app.post('/api/driver/location-off', allow('driver'), json, async (req, res) => {
    const list = orders.get();
    let n = 0;
    for (const o of activeOf(mine(req))) if (['picked', 'onway'].includes((o.delivery || {}).status) && (await locationOff(o, str(req.body.why, 60)))) n += 1;
    if (n) await orders.set(orders.get());
    res.json({ ok: true, told: n });
  });
  // What the customer sees, one line at a time (owner's list g): Order received · Being prepared · Rider going to the
  // cafe · Ready, waiting for rider · Rider at the cafe, order still being prepared · On the way, about N min ·
  // Rider is near (about 300 m) · Rider has arrived · Delivered.
  function stageOf(o, track) {
    const d = o.delivery || {};
    if (o.status === 'cancelled') return null;
    if (o.status === 'done' || d.status === 'delivered') return { key: 'delivered', text: 'Delivered' };
    const spot = o.driver ? spotOf(o.driver.id) : null;
    if (['picked', 'onway'].includes(d.status)) {
      if (d.arrivedAt) return { key: 'arrived', text: 'Your rider has arrived' };
      if (spot && o.location && flat(spot, o.location) <= 0.3) return { key: 'near', text: 'Your rider is near' };
      return { key: 'onway', text: track && track.etaMin != null ? `On the way, about ${Math.max(1, track.etaMin)} min` : 'On the way' };
    }
    const rider = Boolean(o.driver && d.eta);
    const atCafe = Boolean(rider && spot && cafe() && flat(spot, cafe()) < 0.15);
    // Test round 7 Dec 2026: the rider may answer before the cafe receives the order; say so (still honest: placed).
    if (o.status === 'pending') return rider ? { key: 'placed', text: 'Order placed · the rider is on his way to the cafe' } : { key: 'placed', text: 'Order placed · waiting for the cafe' };
    if (o.status === 'ready') return atCafe ? { key: 'pickup', text: 'Ready · the rider is picking it up' } : { key: 'ready', text: 'Ready, waiting for the rider' };
    if (atCafe) return { key: 'atCafe', text: 'The rider is at the cafe · your order is still being prepared' };
    const base = o.status === 'preparing' ? 'Being prepared' : 'Order received, being prepared';
    if (rider) return { key: 'toCafe', text: `${base} · the rider is on his way to the cafe` };
    return { key: o.status === 'preparing' ? 'preparing' : 'received', text: base };
  }

  app.post('/api/driver/back', teamGuard, (req, res) => { returning.delete(mine(req)); res.json({ ok: true }); });

  /* ---------- the driver's own switch ---------- */
  app.get('/api/driver/state', teamGuard, (req, res) => {
    const id = mine(req);
    res.json({ returning: returning.has(id), leave: onLeave(id), deliveryOff: deliveryOff(), adminOff: (content.get().delivery || {}).on === false, drivers: drivers().map((d) => ({ id: d.id, name: d.name, leave: onLeave(d.id) })) });
  });
  app.post('/api/driver/leave', teamGuard, json, async (req, res) => {
    // A driver sets his own; the counter and the owner can set any driver's.
    const id = req.session.role === 'driver' ? mine(req) : str(req.body.driverId, 60);
    if (!drivers().some((d) => d.id === id)) return bad(res, 'That driver login is switched off or removed.');
    // Build of 9 Dec 2026 (owner: riders follow the staff rule): during opening hours the rider cannot put himself on
    // leave; the counter and the owner still can (he is ill, he went home).
    if (req.body.on && req.session.role === 'driver' && x.lockedOn && x.lockedOn(req.session)) return res.status(409).json({ error: 'You are on duty until closing time. Ask the counter or the owner if you must stop.', code: 'locked' });
    const s = state.get();
    s.leave = s.leave || {};
    if (req.body.on) s.leave[id] = { at: now(), by: who(req) }; else delete s.leave[id];
    await state.set(s);
    audit(who(req), req.body.on ? 'driver-on-leave' : 'driver-back', id);
    res.json({ leave: Boolean(req.body.on), deliveryOff: deliveryOff() });
  });

  /* ---------- chat with the cafe ---------- */
  const DEVICE = /^[a-f0-9]{16,64}$/;
  function thread(id, key) {
    // An order's chat needs the order's private key; a chat before ordering is kept by the browser's device id.
    if (/^g-/.test(id)) return DEVICE.test(id.slice(2)) && key === id.slice(2) ? { id, kind: 'guest' } : null;
    const o = orders.get().find((y) => y.id === id);
    return o && typeof key === 'string' && key.length > 0 && key === o.key ? { id, kind: 'order', o } : null;
  }
  // Version 2.0.1 (owner, 2 Dec 2026: "also works with customers"): replies with a quote and emoji reactions in the
  // customers' chats too. A message may carry `reply` { id, from, name, text } and `reacts` { customer: emoji, cafe: emoji }:
  // two sides, one reaction each (any staff member reacts for the cafe).
  //
  // Next build (owner, 5 Dec 2026: "every chat like WhatsApp"): photos (several, with a caption), files, voice
  // messages, a location, edit (15 minutes), delete for me / for everyone, pin, ticks (sent ✓, delivered ✓✓, seen in
  // blue), and the phone's own id for a message (`cid`, so a message sent again after a lost connection is kept
  // once). The rules are in server/chatkit.js. A thread keeps `gotCust` / `gotStaff` (the newest message the other
  // side's phone has fetched: "delivered") next to `seenCust` / `seenStaff` ("seen"). Customers never see who is
  // online or typing: the chat says "Cafe usually replies in a few minutes" (owner's choice).
  const CK = x.CK;
  const NOTE = 'Cafe usually replies in a few minutes';
  const custReply = (r) => (r ? { reply: { id: r.id, mine: r.from === 'customer', name: r.from === 'customer' ? 'You' : r.name || 'Pick Me Cafe', text: r.text } } : {});
  const custReacts = (m) => (m.reacts && Object.keys(m.reacts).length ? { reacts: Object.entries(m.reacts).map(([side, e]) => ({ e, mine: side === 'customer', names: [side === 'customer' ? 'You' : 'Pick Me Cafe'] })) } : {});
  // ✓ sent, ✓✓ delivered (the other side's phone fetched it), seen (blue): for one's own messages.
  const tickOf = (t, m, other) => (m.at <= (t[`seen${other}`] || '') ? 'seen' : m.at <= (t[`got${other}`] || '') ? 'got' : 'sent');
  const view = (t) => ({
    note: NOTE,
    pins: t ? CK.pinsView(t) : [],
    msgs: (t ? t.msgs : []).filter((m) => !(m.hide || []).includes('customer')).map((m) => ({ id: m.id, at: m.at, from: m.from, by: m.from === 'staff' ? m.name || 'Pick Me Cafe' : '', text: m.text, ...(m.photo ? { photo: m.photo } : {}), ...(m.photoGone ? { photoGone: true } : {}), ...(m.deleted ? {} : custReply(m.reply)), ...(m.deleted ? {} : custReacts(m)), ...CK.rich(m), ...(m.from === 'customer' ? { tick: tickOf(t, m, 'Staff') } : {}), ...((t.pins || []).includes(m.id) ? { pinned: true } : {}) })),
  });
  // What staff see: the stored message, with the quote and reactions said from the cafe's side. `me` = the login
  // (a message a staff member deleted for himself is left out of his own view only).
  const staffMsgs = (t, me) => t.msgs.filter((m) => !(m.hide || []).includes(me)).map((m) => Object.assign({}, m, { hide: undefined, cid: undefined }, CK.rich(m),
    m.reply && !m.deleted ? { reply: { id: m.reply.id, mine: false, name: m.reply.from === 'customer' ? (t.name || 'Customer') : m.reply.name || 'Pick Me Cafe', text: m.reply.text } } : { reply: undefined },
    { reacts: !m.deleted && m.reacts && Object.keys(m.reacts).length ? Object.entries(m.reacts).map(([side, e]) => ({ e, mine: side === 'cafe', names: [side === 'cafe' ? 'Pick Me Cafe' : (t.name || 'Customer')] })) : undefined },
    m.from === 'staff' ? { tick: tickOf(t, m, 'Cust'), mine: m.by === me || m.byId === me } : {},
    (t.pins || []).includes(m.id) ? { pinned: true } : {}));
  const staffView = (t, me) => ({ id: t.id, kind: t.kind, name: t.name, phone: t.phone, msgs: staffMsgs(t, me), closed: t.closed || null, pins: CK.pinsView(t), muted: ((t.mute || []).includes(me)) });
  const quoteOf = (t, id) => { const q = t && id && t.msgs.find((v) => v.id === String(id) && !v.deleted); return q ? { id: q.id, from: q.from, name: q.from === 'staff' ? q.name || 'Pick Me Cafe' : '', text: CK.line(q).slice(0, 140) } : null; };
  function reactSide(t, msgId, side, e) {
    const m = t && t.msgs.find((v) => v.id === String(msgId) && !v.deleted);
    if (!m) return null;
    m.reacts = Object.assign({}, m.reacts || {});
    if (m.reacts[side] === e) delete m.reacts[side]; else m.reacts[side] = e;
    return m;
  }
  // Version 2.0 (owner, 1 Dec 2026): a customer can send a photo in the chat (a cake style they want). Photos are
  // deleted from everywhere 5 days after they were sent; the message stays, saying the photo was removed.
  const fs = require('fs');
  const path = require('path');
  const crypto = require('crypto');
  const PHOTO_DIR = path.join(x.DATA_DIR || '.', 'chat-photos');
  const PHOTO_DAYS = 5;
  async function sweepPhotos() {
    const cut = Date.now() - PHOTO_DAYS * 86400e3;
    const files = await fs.promises.readdir(PHOTO_DIR).catch(() => []);
    for (const f of files) { try { const st = await fs.promises.stat(path.join(PHOTO_DIR, f)); if (st.mtimeMs < cut) await fs.promises.unlink(path.join(PHOTO_DIR, f)); } catch (e) { /* next time */ } }
    const all = chats.get();
    let changed = false;
    for (const t of Object.values(all)) for (const m of t.msgs) if (m.photo && ms(m.at) < cut) { delete m.photo; m.text = m.text || ''; m.photoGone = true; changed = true; }
    if (changed) await chats.set(all);
  }
  if (process.env.TEAM_CLOCK !== 'off') setInterval(() => sweepPhotos().catch((e) => console.error('Chat photos:', e.message)), 3600e3).unref();
  app.get('/api/chat-photo/:file', (req, res) => {
    if (!/^[a-f0-9]{24}\.(jpg|png)$/.test(req.params.file)) return res.sendStatus(404);
    const p = path.join(PHOTO_DIR, req.params.file);
    if (!fs.existsSync(p)) return res.sendStatus(404);
    res.set('Cache-Control', 'private, max-age=86400');
    res.sendFile(p);
  });
  async function savePhoto(buf) {
    const ext = x.sniffImage(buf, false);
    if (!ext || !['jpg', 'png'].includes(ext)) return null;
    await fs.promises.mkdir(PHOTO_DIR, { recursive: true });
    const file = `${crypto.randomBytes(12).toString('hex')}.${ext}`;
    await fs.promises.writeFile(path.join(PHOTO_DIR, file), buf);
    return `/api/chat-photo/${file}`;
  }
  async function addMsg(id, base, msg) {
    const all = chats.get();
    const week = Date.now() - 14 * 86400e3;
    for (const k of Object.keys(all)) if (ms(all[k].lastAt) < week) delete all[k];
    const t = all[id] || Object.assign({ id, msgs: [], seenStaff: '', seenCust: '' }, base);
    Object.assign(t, base);
    // The same message sent again (the phone lost its connection before the answer came): kept once.
    if (msg.cid && t.msgs.some((v) => v.cid === msg.cid && v.from === msg.from)) return t;
    const m = Object.assign({ id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, at: now() }, msg);
    t.msgs = [...t.msgs, m].slice(-300);
    t.lastAt = m.at;
    if (m.from === 'staff') { t.seenStaff = m.at; t.gotStaff = m.at; } else { t.seenCust = m.at; t.gotCust = m.at; }
    // Version 2.0: a closed chat comes back to the open list when the customer writes again.
    if (m.from === 'customer' && t.closed) delete t.closed;
    all[id] = t;
    await chats.set(all);
    return t;
  }
  // Staff phones that hear about a customer's message: not those that muted this chat.
  const staffFor = (t) => { const l = DELIV.staffTokens().filter((k) => !(t && (t.mute || []).includes(k.staffId))); l.forStaff = true; return l; };
  const custTokens = (t) => { const o = orders.get().find((y) => y.id === t.id); return o ? DELIV.customerTokens(o) : DELIV.tokens.get().filter((k) => k.kind === 'customer' && t.device && k.device === t.device); };
  app.get('/api/chat/:id', limit('chat', 1500, 15 * 60e3), async (req, res) => {
    const t = thread(req.params.id, str(req.query.key, 64));
    if (!t) return res.status(404).json({ error: 'We could not find that chat.' });
    const all = chats.get();
    const row = all[t.id];
    let changed = false;
    if (row && row.gotCust !== row.lastAt) { row.gotCust = row.lastAt; changed = true; }
    if (row && req.query.seen === '1' && row.seenCust !== row.lastAt) { row.seenCust = row.lastAt; changed = true; }
    if (changed) await chats.set(all);
    res.json(view(row));
  });
  app.post('/api/chat/:id', limit('chatsend', 80, 15 * 60e3), json, async (req, res) => {
    const t = thread(req.params.id, str(req.body.key, 64));
    if (!t) return res.status(404).json({ error: 'We could not find that chat.' });
    const body = CK.input(req.body, 'c');
    if (!body) return bad(res, 'Please type a message.');
    const name = t.o ? t.o.name : str(req.body.name, 60);
    const reply = quoteOf(chats.get()[t.id], req.body.replyTo);
    const row = await addMsg(t.id, { kind: t.kind, name: name || '', phone: t.o ? t.o.phone : str(req.body.phone, 20), device: t.kind === 'guest' ? t.id.slice(2) : (t.o.device || '') }, { from: 'customer', ...body, ...(reply ? { reply } : {}) });
    DELIV.push(staffFor(row), `${name || (t.o ? 'Customer' : 'A guest')}${t.o ? ` · ${t.id}` : ''}`, CK.line(body).slice(0, 140), { kind: 'chat', id: t.id, channel: 'chat', reply: 1 });
    res.json(view(row));
  });
  // A file for the chat (photo, PDF, Word, Excel, text, voice): raw body; ?key= like the messages, ?name= the file's name.
  app.post('/api/chat/:id/media', limit('chatmedia', 40, 15 * 60e3), x.rawMedia, async (req, res) => {
    const t = thread(req.params.id, str(req.query.key, 64));
    if (!t) return res.status(404).json({ error: 'We could not find that chat.' });
    const out = await CK.save(req.body, 'c', str(req.query.name, 120), String(req.headers['content-type'] || ''));
    if (out.error) return bad(res, out.error);
    res.json(out);
  });
  // The customer's emoji on a message (the same emoji again takes it off).
  app.post('/api/chat/:id/react', limit('chatreact', 200, 15 * 60e3), json, async (req, res) => {
    const t = thread(req.params.id, str(req.body.key, 64));
    if (!t) return res.status(404).json({ error: 'We could not find that chat.' });
    const e = req.body.emoji;
    if (!okEmoji(e)) return bad(res, 'Choose an emoji.');
    const all = chats.get();
    const m = reactSide(all[t.id], req.body.msg, 'customer', e);
    if (!m) return res.sendStatus(404);
    await chats.set(all);
    if (m.reacts.customer && m.from === 'staff') DELIV.push(staffFor(all[t.id]), `${all[t.id].name || 'Customer'} reacted ${e}`, CK.line(m).slice(0, 100), { kind: 'chat', id: t.id, channel: 'chat' });
    res.json(view(all[t.id]));
  });
  // Change one's own message (15 minutes), delete it (for me, or for everyone: one's own, up to 2 days), pin it.
  app.post('/api/chat/:id/:msg/:act(edit|delete|pin)', limit('chatedit', 200, 15 * 60e3), json, async (req, res) => {
    const t = thread(req.params.id, str(req.body.key, 64));
    if (!t) return res.status(404).json({ error: 'We could not find that chat.' });
    const all = chats.get();
    const row = all[t.id];
    const m = row && row.msgs.find((v) => v.id === req.params.msg);
    if (!m) return res.sendStatus(404);
    const own = m.from === 'customer';
    if (req.params.act === 'edit') { const err = CK.edit(m, req.body.text, own); if (err) return bad(res, err); }
    if (req.params.act === 'delete') {
      if (req.body.everyone) {
        if (!own) return bad(res, 'You can delete only your own messages for everyone.');
        if (Date.now() - Date.parse(m.at) > 2 * 86400e3) return bad(res, 'A message can be deleted for everyone for 2 days after it is sent.');
        CK.remove(m, 'customer');
      } else CK.hide(m, 'customer');
    }
    if (req.params.act === 'pin') CK.pin(row, m.id, req.body.on !== false);
    await chats.set(all);
    res.json(view(row));
  });
  // A photo from the customer: ?key= like the messages; the photo goes in as a message of its own (website and apps
  // before the next build; newer ones use /media and send the photos with the message).
  app.post('/api/chat/:id/photo', limit('chatphoto', 20, 15 * 60e3), x.rawImage, async (req, res) => {
    const t = thread(req.params.id, str(req.query.key, 64));
    if (!t) return res.status(404).json({ error: 'We could not find that chat.' });
    if (!req.body || req.body.length > 6e6) return bad(res, 'That photo is too big.');
    const photo = await savePhoto(req.body);
    if (!photo) return bad(res, 'Please choose a JPG or PNG photo.');
    const name = t.o ? t.o.name : str(req.query.name, 60);
    const row = await addMsg(t.id, { kind: t.kind, name: name || '', phone: t.o ? t.o.phone : str(req.query.phone, 20), device: t.kind === 'guest' ? t.id.slice(2) : (t.o.device || '') }, { from: 'customer', text: str(req.query.text, 300), photo });
    DELIV.push(staffFor(row), `Photo${t.o ? ` · ${t.id}` : ''}${name ? ` · ${name}` : ''}`, 'The customer sent a photo.', { kind: 'chat', id: t.id, channel: 'chat' });
    res.json(view(row));
  });
  // Staff close a chat once it is sorted out: it leaves the open list (it waits under "Past chats") and comes back
  // by itself when the customer writes again.
  app.post('/api/desk/chats/:id/close', deskGuard, json, async (req, res) => {
    const all = chats.get();
    const t = all[req.params.id];
    if (!t) return res.sendStatus(404);
    if (req.body && req.body.open) delete t.closed; else t.closed = { at: now(), by: firstName(req) };
    t.seenStaff = t.lastAt;
    await chats.set(all);
    res.json({ ok: true, closed: t.closed || null });
  });
  const unreadOf = (t) => t.msgs.filter((m) => m.from === 'customer' && !m.deleted && m.at > (t.seenStaff || '')).length;
  app.get('/api/desk/chats', deskGuard, async (req, res) => {
    const past = req.query.past === '1';
    const since = Date.now() - (past ? 14 : 3) * 86400e3;
    const all = chats.get();
    const list = Object.values(all).filter((t) => ms(t.lastAt) > since && Boolean(t.closed) === past).sort((a, b) => ms(b.lastAt) - ms(a.lastAt)).slice(0, 80);
    // A staff phone fetched the list: the customers' messages are "delivered" (✓✓ on the customer's side).
    let changed = false;
    for (const t of list) if (t.gotStaff !== t.lastAt) { t.gotStaff = t.lastAt; changed = true; }
    if (changed) await chats.set(all);
    const me = mine(req);
    const rows = list.map((t) => { const vis = t.msgs.filter((m) => !(m.hide || []).includes(me)); const last = vis[vis.length - 1]; return { id: t.id, kind: t.kind, name: t.name || '', phone: t.phone || '', lastAt: t.lastAt, last: last ? { from: last.from, text: CK.line(last).slice(0, 90), ...(last.from === 'staff' ? { tick: tickOf(t, last, 'Cust') } : {}) } : null, unread: unreadOf(t), ...((t.mute || []).includes(me) ? { muted: true } : {}), ...(t.closed ? { closed: t.closed } : {}) }; });
    const pastCount = past ? rows.length : Object.values(all).filter((t) => t.closed && ms(t.lastAt) > Date.now() - 14 * 86400e3).length;
    res.json({ unread: past ? 0 : rows.reduce((s, r) => s + (r.muted ? 0 : r.unread), 0), rows, pastCount });
  });
  app.get('/api/desk/chats/:id', deskGuard, async (req, res) => {
    const all = chats.get();
    const t = all[req.params.id];
    if (!t) return res.json({ id: req.params.id, msgs: [], pins: [] });
    if (t.seenStaff !== t.lastAt || t.gotStaff !== t.lastAt) { t.seenStaff = t.lastAt; t.gotStaff = t.lastAt; await chats.set(all); }
    res.json(staffView(t, mine(req)));
  });
  // Staff react for the cafe (2.0.1); the customer's phone hears about it.
  app.post('/api/desk/chats/:id/:msg/react', deskGuard, json, async (req, res) => {
    const e = req.body && req.body.emoji;
    if (!okEmoji(e)) return bad(res, 'Choose an emoji.');
    const all = chats.get();
    const t = all[req.params.id];
    const m = reactSide(t, req.params.msg, 'cafe', e);
    if (!m) return res.sendStatus(404);
    await chats.set(all);
    if (m.reacts.cafe && m.from === 'customer') DELIV.push(custTokens(t), 'Pick Me Cafe', `Reacted ${e} to: ${CK.line(m).slice(0, 100)}`, { kind: 'chat', id: t.id, channel: 'orders' });
    res.json(staffView(t, mine(req)));
  });
  // Next build: change a cafe message (its writer, 15 minutes), delete (for me; for everyone: its writer or the
  // owner, cafe messages only), pin, and message info (sent, delivered, seen).
  app.post('/api/desk/chats/:id/:msg/:act(edit|delete|pin|info)', deskGuard, json, async (req, res) => {
    const all = chats.get();
    const t = all[req.params.id];
    const m = t && t.msgs.find((v) => v.id === req.params.msg);
    if (!m) return res.sendStatus(404);
    const me = mine(req);
    const own = m.from === 'staff' && (m.byId === me || m.by === who(req));
    if (req.params.act === 'info') return res.json({ at: m.at, edited: m.edited || '', tick: m.from === 'staff' ? tickOf(t, m, 'Cust') : '', by: m.from === 'staff' ? m.name || 'Pick Me Cafe' : t.name || 'Customer' });
    if (req.params.act === 'edit') { const err = CK.edit(m, req.body.text, own); if (err) return bad(res, err); }
    if (req.params.act === 'delete') {
      if (req.body.everyone) {
        if (m.from !== 'staff') return bad(res, "A customer's message can only be deleted for you.");
        if (!own && req.session.role !== 'admin') return bad(res, 'Only the person who wrote it (or the owner) can delete it for everyone.');
        CK.remove(m, me);
      } else CK.hide(m, me);
    }
    if (req.params.act === 'pin') CK.pin(t, m.id, req.body.on !== false);
    await chats.set(all);
    res.json(staffView(t, me));
  });
  // Mute one customer's chat on this login (no ring for it; the number on the tab leaves it out).
  app.post('/api/desk/chats/:id/mute', deskGuard, json, async (req, res) => {
    const all = chats.get();
    const t = all[req.params.id];
    if (!t) return res.sendStatus(404);
    const me = mine(req);
    t.mute = (t.mute || []).filter((v) => v !== me);
    if (req.body.on !== false) t.mute.push(me);
    await chats.set(all);
    res.json({ muted: t.mute.includes(me) });
  });
  app.post('/api/desk/chat-media', deskGuard, limit('deskmedia', 200, 15 * 60e3), x.rawMedia, async (req, res) => {
    const out = await CK.save(req.body, 'c', str(req.query.name, 120), String(req.headers['content-type'] || ''));
    if (out.error) return bad(res, out.error);
    res.json(out);
  });
  async function staffSend(req, id, body, extra) {
    const o = orders.get().find((y) => y.id === id);
    const reply = quoteOf(chats.get()[id], req.body && req.body.replyTo);
    const t = await addMsg(id, o ? { kind: 'order', name: o.name || '', phone: o.phone || '', device: o.device || '' } : {}, { from: 'staff', by: who(req), byId: mine(req), name: firstName(req), ...body, ...(reply ? { reply } : {}), ...(extra || {}) });
    DELIV.push(custTokens(t), 'Pick Me Cafe', CK.line(body).slice(0, 140), { kind: 'chat', id, channel: 'orders' });
    return t;
  }
  app.post('/api/desk/chats/:id', deskGuard, json, async (req, res) => {
    const body = CK.input(req.body, 'c');
    if (!body) return bad(res, 'Please type a message.');
    const id = req.params.id;
    const o = orders.get().find((y) => y.id === id);
    if (!o && !chats.get()[id]) return res.sendStatus(404);
    const t = await staffSend(req, id, body);
    res.json(staffView(t, mine(req)));
  });

  /* ---------- the team's own chat (staff app 1.13): every staff member, the rider and the owner in one room ----------
   * Nothing to do with the customers' messages above. File: team-chat.json { msgs[], seen{ <login id>: iso } } (not in backups).
   *
   * Version 2.0.1 (owner, 2 Dec 2026):
   * - Private chats: the owner can write to EACH staff member and the rider on their own; staff and the rider can write
   *   privately ONLY to the owner (never to each other: the server refuses it). File team-dm.json
   *   { threads: { <staff id>: { msgs[], seen{ owner, <staff id> } } } } (not in backups). A thread is named by the staff
   *   member's login id; the owner's own id is 'owner'.
   * - Reply with a quote and emoji reactions, like WhatsApp, in the team room and in the private chats: a message can carry
   *   `reply` { id, name, text } (a short copy of the quoted message) and `reacts` { <emoji>: [login ids] }.
   *
   * Next build (owner, 5 Dec 2026: "every chat like WhatsApp"; rules in server/chatkit.js):
   * - Photos, files, voice messages, a location; edit (15 minutes); delete for me (`hide`) or for everyone (one's own
   *   for 2 days; the owner any message, any time); pin (3 per chat); forward to another chat; message info.
   * - Ticks: `got` { key: iso } next to `seen` { key: iso } (the newest message each login's phone fetched / read).
   *   ✓ sent, ✓✓ delivered to everyone else, blue when everyone else has read it; Info lists each person.
   * - Typing and online / last seen among the team (in memory: after a restart "last seen" starts again).
   * - @mentions in the team room (`mentions`: login ids, 'owner' for the owner's side): a mentioned person's phone
   *   rings even when the room is muted.
   * - Mute a room on one login: team-chat.json `mutes` { <key>: ['team', 'dm:<id>'] } (no push for it; @mentions still).
   * Keys: the main owner 'owner', a second owner 'owner:<his id>', staff and the rider their login id. */
  const room = new Store('team-chat.json', { msgs: [], seen: {} });
  const dms = new Store('team-dm.json', { threads: {} });
  const newId = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  const roleOf = (req) => (req.session.role === 'admin' ? 'owner' : req.session.role === 'driver' ? 'rider' : 'staff');
  const nameOf = (req) => String((req.session && req.session.name) || 'Owner');
  const isOwnerReq = (req) => req.session && req.session.role === 'admin';
  // 2.0.2: a second owner (Dipendra) shares the owner's side of every chat (staff write to "the owner" and both owners
  // see it), but his own messages carry `oid` so each owner sees his own on the right and the other's with a name.
  const subOf = (req) => (req && req.session && req.session.owner ? req.session.owner.id : '');
  const seenK = (req) => (subOf(req) ? `owner:${subOf(req)}` : mine(req));
  const own = (m, me, sub) => Boolean(m) && m.by === me && (me !== 'owner' || (m.oid || '') === (sub || ''));
  const staffLogins = () => ((auth.get() || {}).staff || []).filter((v) => v && v.active !== false);
  const loginName = (id) => { if (id === 'owner' || /^owner:/.test(id)) { const o = ((auth.get() || {}).owners || []).find((v) => `owner:${v.id}` === id); return o ? o.name : 'Owner'; } const st = ((auth.get() || {}).staff || []).find((v) => v.id === id); return st ? st.name || st.username : ''; };
  // Who reacted, by name (the phone shows it when a reaction is tapped).
  const reactView = (m, me) => Object.entries(m.reacts || {}).filter(([, ids]) => ids && ids.length).map(([e, ids]) => ({ e, n: ids.length, mine: ids.includes(me), names: ids.map((id) => (id === me ? 'You' : loginName(id) || 'Someone')) }));
  // The people of a chat, each with the keys that count as them (the owner's side: every owner key).
  const ownerKeys = (map) => Object.keys(map || {}).filter((k) => k === 'owner' || /^owner:/.test(k));
  const people = (ids) => ids.map((id) => ({ id, name: id === 'owner' ? 'Owner' : loginName(id) || 'Someone' }));
  const atOf = (map, p) => (p.id === 'owner' ? ownerKeys(map).map((k) => map[k]).sort().pop() || '' : (map || {})[p.id] || '');
  const personOf = (key) => (key === 'owner' || /^owner:/.test(key) ? 'owner' : key);
  function receipts(t, m, who) {
    const others = who.filter((p) => p.id !== personOf(m.by === 'owner' && m.oid ? `owner:${m.oid}` : m.by));
    const list = others.map((p) => ({ name: p.name, seen: atOf(t.seen, p) >= m.at, got: atOf(t.seen, p) >= m.at || atOf(t.got, p) >= m.at }));
    const tick = !list.length ? 'sent' : list.every((v) => v.seen) ? 'seen' : list.every((v) => v.got) ? 'got' : 'sent';
    return { tick, list };
  }
  const roomPeople = () => people(['owner', ...staffLogins().map((v) => v.id)]);
  const dmPeople = (id) => people(['owner', id]);
  const msgView = (t, m, req, who) => {
    const me = mine(req); const sub = subOf(req); const mineMsg = own(m, me, sub);
    return {
      id: m.id, at: m.at, name: m.name, role: m.role, photo: m.photo || '', text: m.text, mine: mineMsg,
      ...(m.reply && !m.deleted ? { reply: { id: m.reply.id, name: m.reply.name, text: m.reply.text, mine: own(m.reply, me, sub) } } : {}),
      ...(!m.deleted && m.reacts && Object.keys(m.reacts).length ? { reacts: reactView(m, me) } : {}),
      ...CK.rich(m),
      ...(mineMsg ? { tick: receipts(t, m, who).tick } : {}),
      ...((t.pins || []).includes(m.id) ? { pinned: true } : {}),
    };
  };
  const visible = (list, req) => list.filter((m) => !(m.hide || []).includes(seenK(req)));
  // A reply keeps a short copy of the message it quotes, so it still reads right after the original scrolls away.
  const replyOf = (list, id) => { const q = id && list.find((v) => v.id === String(id) && !v.deleted); return q ? { id: q.id, by: q.by, ...(q.oid ? { oid: q.oid } : {}), name: q.name, text: CK.line(q).slice(0, 140) } : null; };
  const EMOJI = /^(?:\p{Extended_Pictographic}|\p{Emoji_Presentation}|[☀-➿])(?:️|‍|\p{Emoji_Modifier}|\p{Extended_Pictographic}|\p{Emoji_Presentation})*$/u;
  const okEmoji = (e) => typeof e === 'string' && e.length <= 16 && EMOJI.test(e);
  function toggleReact(m, me, e) {
    m.reacts = Object.assign({}, m.reacts || {});
    // One reaction per person per message, as on WhatsApp: a new emoji replaces the old one; the same one again takes it off.
    const had = (m.reacts[e] || []).includes(me);
    for (const k of Object.keys(m.reacts)) { m.reacts[k] = (m.reacts[k] || []).filter((id) => id !== me); if (!m.reacts[k].length) delete m.reacts[k]; }
    if (!had) m.reacts[e] = [...(m.reacts[e] || []), me];
    return !had;
  }
  const teamPhones = (filter) => DELIV.tokens.get().filter((t) => (t.kind === 'staff' || t.kind === 'driver') && (t.app === 'team' || t.app === 'owner') && filter(t));
  // The key a phone answers to (its login; a second owner's phone carries his id).
  const tokenKey = (t) => (t.staffId === 'owner' ? (t.oid ? `owner:${t.oid}` : 'owner') : t.staffId);
  const mutedBy = (roomId) => { const m = room.get().mutes || {}; return new Set(Object.keys(m).filter((k) => (m[k] || []).includes(roomId))); };

  // @mentions in the team room: "@Name" (a staff member's first name or full name) or "@Owner" / an owner's name.
  function mentionsIn(text) {
    const words = new Set((String(text || '').match(/@[\p{L}\p{N}_.-]{2,30}/gu) || []).map((w) => w.slice(1).toLowerCase().replace(/[.,!?]+$/, '')));
    if (!words.size) return [];
    const out = new Set();
    const ownerNames = ['owner', 'arpana', ...(((auth.get() || {}).owners) || []).map((o) => String(o.name || '').split(' ')[0].toLowerCase())];
    if (ownerNames.some((n) => n && words.has(n))) out.add('owner');
    for (const st of staffLogins()) {
      const full = String(st.name || st.username || '');
      const names = [full.split(' ')[0], full.replace(/\s+/g, ''), st.username].map((v) => String(v || '').toLowerCase()).filter(Boolean);
      if (names.some((n) => words.has(n))) out.add(st.id);
    }
    if (words.has('all') || words.has('everyone')) return ['all'];
    return [...out];
  }

  // The private chats this login can see: the owner sees one per staff login (and the rider); staff see only the owner's.
  function dmRows(req) {
    const me = mine(req);
    const all = dms.get().threads || {};
    const muted = (room.get().mutes || {})[seenK(req)] || [];
    const row = (id, title, photo) => {
      const t = all[id] || { msgs: [], seen: {} };
      const seenAt = (t.seen || {})[seenK(req)] || '';
      const vis = visible(t.msgs, req);
      const last = vis[vis.length - 1];
      const other = isOwnerReq(req) ? id : 'owner';
      return { id, name: title, photo: photo || '', last: last ? { text: CK.line(last).slice(0, 90), at: last.at, mine: own(last, me, subOf(req)), name: last.name || '' } : null, unread: t.msgs.filter((m) => !own(m, me, subOf(req)) && m.at > seenAt && !m.deleted).length, online: presenceOf(other).online, ...(muted.includes(`dm:${id}`) ? { muted: true } : {}) };
    };
    if (isOwnerReq(req)) return staffLogins().map((st) => Object.assign(row(st.id, st.name || st.username, st.photo), { role: st.role === 'driver' ? 'rider' : 'staff' })).sort((a, b) => String((b.last || {}).at || '').localeCompare(String((a.last || {}).at || '')) || a.name.localeCompare(b.name));
    return [Object.assign(row(me, 'Owner', x.photoOf ? x.photoOf({}) : ''), { role: 'owner' })];
  }
  // Online / last seen: the owner's side is online when either owner is.
  const presenceOf = (id) => (id === 'owner' ? [CK.presence('owner'), ...(((auth.get() || {}).owners) || []).map((o) => CK.presence(`owner:${o.id}`))].sort((a, b) => String(b.at).localeCompare(String(a.at)))[0] : CK.presence(id));
  async function markGot(store, t, req) {
    const k = seenK(req);
    const last = t.msgs.length ? t.msgs[t.msgs.length - 1].at : '';
    CK.touch(k);
    if (last && (t.got || {})[k] !== last) { t.got = Object.assign({}, t.got, { [k]: last }); return true; }
    return false;
  }
  const roomView = (req, d) => {
    d = d || room.get();
    const me = mine(req);
    const seen = (d.seen || {})[seenK(req)] || '';
    const who = roomPeople();
    const msgs = visible(d.msgs, req).slice(-150).map((m) => msgView(d, m, req, who));
    const rows = dmRows(req);
    // `dms`: the private chats (2.0.1). `unread` stays the team room's own number (older apps show it as it is).
    return {
      msgs, unread: d.msgs.filter((m) => !own(m, me, subOf(req)) && m.at > seen && !m.deleted).length, dms: { rows, unread: rows.reduce((n, r) => n + (r.muted ? 0 : r.unread), 0) },
      pins: CK.pinsView(d), typing: CK.typingOf('team', seenK(req)),
      online: who.filter((p) => p.id !== personOf(seenK(req)) && presenceOf(p.id).online).map((p) => p.name),
      members: who.filter((p) => p.id !== personOf(seenK(req))).map((p) => ({ id: p.id, name: p.name })),
      muted: ((d.mutes || {})[seenK(req)] || []).includes('team'),
    };
  };
  app.get('/api/team/chat', teamGuard, async (req, res) => {
    const d = room.get();
    if (await markGot(room, d, req)) await room.set(d);
    res.json(roomView(req, d));
  });
  async function roomSend(req, body, extra) {
    const me = mine(req);
    const d = room.get();
    const dup = CK.dupe(d.msgs, me, body.cid);
    if (dup) return d;
    const name = nameOf(req);
    const reply = replyOf(d.msgs, req.body && req.body.replyTo);
    const mentions = mentionsIn(body.text);
    const m = { id: newId(), at: now(), by: me, ...(subOf(req) ? { oid: subOf(req) } : {}), name, role: roleOf(req), photo: x.photoOf ? x.photoOf(req.session) : '', ...body, ...(reply ? { reply } : {}), ...(mentions.length ? { mentions } : {}), ...(extra || {}) };
    d.msgs = [...d.msgs, m].slice(-1000);
    d.seen = Object.assign({}, d.seen, { [seenK(req)]: m.at });
    d.got = Object.assign({}, d.got, { [seenK(req)]: m.at });
    await room.set(d);
    CK.setTyping('team', seenK(req), '', false);
    // Everyone else's phones (staff, the rider, the owner), also when they are off duty: it is a chat, not an order.
    // Not to those who muted the room, unless they are @mentioned.
    const muted = mutedBy('team');
    const tagged = (t) => mentions.includes('all') || mentions.includes(personOf(tokenKey(t)));
    const notMe = (t) => t.staffId !== me || (me === 'owner' && (t.oid || '') !== subOf(req));
    const text = `${reply ? '↩ ' : ''}${CK.line(m).slice(0, 140)}`;
    DELIV.push(teamPhones((t) => notMe(t) && !muted.has(tokenKey(t)) && !tagged(t)), `Team · ${name.split(' ')[0]}`, text, { kind: 'team', id: 'team', channel: 'chat', reply: 1 });
    if (mentions.length) DELIV.push(teamPhones((t) => notMe(t) && tagged(t)), `${name.split(' ')[0]} mentioned you · Team`, text, { kind: 'mention', id: 'team', channel: 'chat', reply: 1, to: 'team' });
    return d;
  }
  app.post('/api/team/chat', teamGuard, limit('teamchat', 240, 15 * 60e3), json, async (req, res) => {
    const body = CK.input(req.body, 't');
    if (!body) return bad(res, 'Please type a message.');
    res.json(roomView(req, await roomSend(req, body)));
  });
  app.post('/api/team/chat/seen', teamGuard, async (req, res) => {
    const d = room.get();
    const last = d.msgs.length ? d.msgs[d.msgs.length - 1].at : now();
    if ((d.seen || {})[seenK(req)] !== last) { d.seen = Object.assign({}, d.seen, { [seenK(req)]: last }); d.got = Object.assign({}, d.got, { [seenK(req)]: last }); await room.set(d); }
    res.json({ unread: 0 });
  });
  // An emoji on a message of the team room (the same emoji again takes it off).
  app.post('/api/team/chat/:msg/react', teamGuard, limit('teamreact', 400, 15 * 60e3), json, async (req, res) => {
    const e = req.body && req.body.emoji;
    if (!okEmoji(e)) return bad(res, 'Choose an emoji.');
    const d = room.get();
    const m = d.msgs.find((v) => v.id === req.params.msg && !v.deleted);
    if (!m) return res.sendStatus(404);
    const added = toggleReact(m, mine(req), e);
    await room.set(d);
    if (added && m.by !== mine(req)) DELIV.push(teamPhones((t) => t.staffId === m.by), `${nameOf(req).split(' ')[0]} reacted ${e}`, CK.line(m).slice(0, 100), { kind: 'team', id: 'team', channel: 'chat' });
    res.json(roomView(req));
  });
  // Edit, delete (for me / for everyone), pin, info: the same for the team room and the private chats.
  function changeMsg(req, res, t, who) {
    const m = t.msgs.find((v) => v.id === req.params.msg);
    if (!m) { res.sendStatus(404); return false; }
    const mineMsg = own(m, mine(req), subOf(req));
    const act = req.params.act;
    if (act === 'info') {
      const r = receipts(t, m, who);
      res.json({ at: m.at, edited: m.edited || '', by: m.name, mine: mineMsg, tick: mineMsg ? r.tick : '', people: mineMsg ? r.list : [] });
      return false;
    }
    if (act === 'edit') { const err = CK.edit(m, req.body.text, mineMsg); if (err) { bad(res, err); return false; } }
    if (act === 'delete') {
      if (req.body.everyone) {
        if (!(mineMsg || isOwnerReq(req))) { bad(res, 'Only the person who wrote it (or the owner) can delete it for everyone.'); return false; }
        if (mineMsg && !isOwnerReq(req) && Date.now() - Date.parse(m.at) > 2 * 86400e3) { bad(res, 'A message can be deleted for everyone for 2 days after it is sent.'); return false; }
        const avatar = m.photo;
        CK.remove(m, seenK(req));
        if (avatar && !m.from) m.photo = avatar; // the team's messages keep the sender's picture
        if (t.pins) CK.pin(t, m.id, false);
      } else CK.hide(m, seenK(req));
    }
    if (act === 'pin') CK.pin(t, m.id, req.body.on !== false);
    return true;
  }
  app.post('/api/team/chat/:msg/:act(edit|delete|pin|info)', teamGuard, limit('teamedit', 300, 15 * 60e3), json, async (req, res) => {
    const d = room.get();
    if (!changeMsg(req, res, d, roomPeople())) return;
    await room.set(d);
    res.json(roomView(req, d));
  });

  /* Private chats (2.0.1). `:id` is the staff member's login id; staff may also write 'owner' for their own thread. */
  function dmThread(req, res) {
    const me = mine(req);
    let id = String(req.params.id || '');
    if (!isOwnerReq(req)) {
      if (id === 'owner') id = me;
      // Staff and the rider write privately only to the owner (owner, 2 Dec 2026): never to another staff member.
      if (id !== me) { res.status(403).json({ error: 'You can write privately only to the owner. Use the Team chat for everyone.', code: 'owner-only' }); return null; }
    } else if (id === 'owner' || !staffLogins().some((v) => v.id === id)) { res.sendStatus(404); return null; }
    return id;
  }
  const dmView = (req, id) => {
    const me = mine(req);
    const t = (dms.get().threads || {})[id] || { msgs: [], seen: {} };
    const seenAt = (t.seen || {})[seenK(req)] || '';
    const other = isOwnerReq(req) ? id : 'owner';
    const who = dmPeople(id);
    return {
      id, name: isOwnerReq(req) ? loginName(id) : 'Owner', msgs: visible(t.msgs, req).slice(-200).map((m) => msgView(t, m, req, who)),
      unread: t.msgs.filter((m) => !own(m, me, subOf(req)) && m.at > seenAt && !m.deleted).length, dms: { rows: dmRows(req) },
      pins: CK.pinsView(t), typing: CK.typingOf(`dm:${id}`, seenK(req)), other: presenceOf(other),
      muted: ((room.get().mutes || {})[seenK(req)] || []).includes(`dm:${id}`),
    };
  };
  app.get('/api/team/dm', teamGuard, (req, res) => { CK.touch(seenK(req)); const rows = dmRows(req); res.json({ rows, unread: rows.reduce((n, r) => n + (r.muted ? 0 : r.unread), 0) }); });
  app.get('/api/team/dm/:id', teamGuard, async (req, res) => {
    const id = dmThread(req, res); if (!id) return;
    const all = dms.get();
    const t = (all.threads || {})[id];
    if (t && await markGot(dms, t, req)) await dms.set(all);
    else CK.touch(seenK(req));
    res.json(dmView(req, id));
  });
  async function dmSend(req, id, body, extra) {
    const me = mine(req);
    const all = dms.get();
    all.threads = all.threads || {};
    const t = all.threads[id] || (all.threads[id] = { msgs: [], seen: {} });
    if (CK.dupe(t.msgs, me, body.cid)) return;
    const reply = replyOf(t.msgs, req.body && req.body.replyTo);
    const name = nameOf(req);
    const m = { id: newId(), at: now(), by: me, ...(subOf(req) ? { oid: subOf(req) } : {}), name, role: roleOf(req), photo: x.photoOf ? x.photoOf(req.session) : '', ...body, ...(reply ? { reply } : {}), ...(extra || {}) };
    t.msgs = [...t.msgs, m].slice(-600);
    t.seen = Object.assign({}, t.seen, { [seenK(req)]: m.at });
    t.got = Object.assign({}, t.got, { [seenK(req)]: m.at });
    await dms.set(all);
    CK.setTyping(`dm:${id}`, seenK(req), '', false);
    // Only the other side's phones: the staff member's own (written by the owner), or the owner's (written by staff).
    const other = isOwnerReq(req) ? id : 'owner';
    const muted = mutedBy(`dm:${id}`);
    DELIV.push(teamPhones((p) => (p.staffId === other || (isOwnerReq(req) && p.staffId === 'owner' && (p.oid || '') !== subOf(req))) && !muted.has(tokenKey(p))), isOwnerReq(req) ? `${subOf(req) ? name.split(' ')[0] : 'Owner'} (private)` : `${name.split(' ')[0]} (private)`, `${reply ? '↩ ' : ''}${CK.line(m).slice(0, 140)}`, { kind: 'dm', id: isOwnerReq(req) ? 'owner' : id, channel: 'chat', reply: 1 });
  }
  app.post('/api/team/dm/:id', teamGuard, limit('teamdm', 240, 15 * 60e3), json, async (req, res) => {
    const id = dmThread(req, res); if (!id) return;
    const body = CK.input(req.body, 't');
    if (!body) return bad(res, 'Please type a message.');
    await dmSend(req, id, body);
    res.json(dmView(req, id));
  });
  app.post('/api/team/dm/:id/seen', teamGuard, async (req, res) => {
    const id = dmThread(req, res); if (!id) return;
    const all = dms.get();
    const t = (all.threads || {})[id];
    if (t && t.msgs.length && (t.seen || {})[seenK(req)] !== t.msgs[t.msgs.length - 1].at) { const last = t.msgs[t.msgs.length - 1].at; t.seen = Object.assign({}, t.seen, { [seenK(req)]: last }); t.got = Object.assign({}, t.got, { [seenK(req)]: last }); await dms.set(all); }
    res.json({ unread: 0 });
  });
  app.post('/api/team/dm/:id/:msg/react', teamGuard, limit('teamreact', 400, 15 * 60e3), json, async (req, res) => {
    const id = dmThread(req, res); if (!id) return;
    const e = req.body && req.body.emoji;
    if (!okEmoji(e)) return bad(res, 'Choose an emoji.');
    const all = dms.get();
    const t = (all.threads || {})[id];
    const m = t && t.msgs.find((v) => v.id === req.params.msg && !v.deleted);
    if (!m) return res.sendStatus(404);
    const added = toggleReact(m, mine(req), e);
    await dms.set(all);
    if (added && m.by !== mine(req)) DELIV.push(teamPhones((p) => p.staffId === m.by), `${isOwnerReq(req) ? 'Owner' : nameOf(req).split(' ')[0]} reacted ${e}`, CK.line(m).slice(0, 100), { kind: 'dm', id: isOwnerReq(req) ? 'owner' : id, channel: 'chat' });
    res.json(dmView(req, id));
  });
  app.post('/api/team/dm/:id/:msg/:act(edit|delete|pin|info)', teamGuard, limit('teamedit', 300, 15 * 60e3), json, async (req, res) => {
    const id = dmThread(req, res); if (!id) return;
    const all = dms.get();
    const t = (all.threads || {})[id];
    if (!t) return res.sendStatus(404);
    if (!changeMsg(req, res, t, dmPeople(id))) return;
    await dms.set(all);
    res.json(dmView(req, id));
  });

  // Files for the team's chats (photos, PDF, Word, Excel, text, voice): raw body, ?name= the file's name.
  app.post('/api/team/media', teamGuard, limit('teammedia', 200, 15 * 60e3), x.rawMedia, async (req, res) => {
    const out = await CK.save(req.body, 't', str(req.query.name, 120), String(req.headers['content-type'] || ''));
    if (out.error) return bad(res, out.error);
    res.json(out);
  });
  // "Typing…": the phone says so while the box changes (at most every few seconds); it lasts 6 seconds.
  const roomOk = (req, r) => r === 'team' || (/^dm:/.test(r) && (isOwnerReq(req) ? staffLogins().some((v) => `dm:${v.id}` === r) : r === `dm:${mine(req)}`));
  app.post('/api/team/typing', teamGuard, limit('teamtyping', 600, 15 * 60e3), json, (req, res) => {
    let r = String((req.body && req.body.room) || 'team');
    if (r === 'dm:owner' && !isOwnerReq(req)) r = `dm:${mine(req)}`;
    if (!roomOk(req, r)) return res.sendStatus(404);
    CK.touch(seenK(req));
    CK.setTyping(r, seenK(req), nameOf(req).split(' ')[0], req.body.on !== false);
    res.json({ ok: true });
  });
  // Mute a room on this login: 'team' or 'dm:<staff id>' ('dm:owner' for staff).
  app.post('/api/team/mute', teamGuard, json, async (req, res) => {
    let r = String((req.body && req.body.room) || '');
    if (r === 'dm:owner' && !isOwnerReq(req)) r = `dm:${mine(req)}`;
    if (!roomOk(req, r)) return res.sendStatus(404);
    const d = room.get();
    const k = seenK(req);
    d.mutes = Object.assign({}, d.mutes);
    d.mutes[k] = (d.mutes[k] || []).filter((v) => v !== r);
    if (req.body.on !== false) d.mutes[k].push(r);
    await room.set(d);
    res.json({ muted: d.mutes[k].includes(r) });
  });
  // Forward a message to other chats: { from: 'team' | 'dm:<id>' | 'cust:<chat id>', msg, to: [the same kinds] }.
  // Staff and the owner reach the customers' chats; the rider only the team's. A customer's files are copied, so
  // each copy follows the rules of the chat it goes to.
  app.post('/api/team/forward', teamGuard, limit('teamfwd', 120, 15 * 60e3), json, async (req, res) => {
    const desk = req.session.role !== 'driver';
    const where = (r) => {
      if (r === 'team') return { kind: 'team' };
      if (/^dm:/.test(r)) { const id = r === 'dm:owner' && !isOwnerReq(req) ? mine(req) : r.slice(3); return roomOk(req, `dm:${id}`) ? { kind: 'dm', id } : null; }
      if (/^cust:/.test(r) && desk) { const id = r.slice(5); return chats.get()[id] || orders.get().some((o) => o.id === id) ? { kind: 'cust', id } : null; }
      return null;
    };
    const from = where(String((req.body && req.body.from) || ''));
    if (!from) return res.sendStatus(404);
    const list = from.kind === 'team' ? room.get().msgs : from.kind === 'dm' ? (((dms.get().threads || {})[from.id] || {}).msgs || []) : ((chats.get()[from.id] || {}).msgs || []);
    const m = list.find((v) => v.id === String(req.body.msg || '') && !v.deleted);
    if (!m) return res.sendStatus(404);
    const targets = (Array.isArray(req.body.to) ? req.body.to : []).slice(0, 5).map(where).filter(Boolean);
    if (!targets.length) return bad(res, 'Choose where to send it.');
    for (const to of targets) {
      const side = to.kind === 'cust' ? 'c' : 't';
      const body = { text: m.text || '' };
      if (m.photos) body.photos = (await Promise.all(m.photos.map(async (p) => ({ ...p, url: await CK.copyFor(p.url, side) })))).filter((p) => p.url);
      else if (m.photo && from.kind === 'cust') body.photos = [{ url: m.photo }];
      if (m.file) { const u = await CK.copyFor(m.file.url, side); if (u) body.file = { ...m.file, url: u }; }
      if (m.voice) { const u = await CK.copyFor(m.voice.url, side); if (u) body.voice = { ...m.voice, url: u }; }
      if (m.loc) body.loc = m.loc;
      if (!(body.text || body.photos || body.file || body.voice || body.loc)) continue;
      const r0 = req.body.replyTo; req.body.replyTo = undefined; // a forwarded message answers nothing
      if (to.kind === 'team') await roomSend(req, body, { fwd: true });
      else if (to.kind === 'dm') await dmSend(req, to.id, body, { fwd: true });
      else await staffSend(req, to.id, body, { fwd: true });
      req.body.replyTo = r0;
    }
    res.json({ ok: true, sent: targets.length });
  });
  // Where a message can be forwarded (the forward sheet): the team, this login's private chats, and (staff and the
  // owner) the customers' chats of the last 3 days.
  app.get('/api/team/places', teamGuard, (req, res) => {
    const out = [{ id: 'team', name: 'Team · Everyone', icon: '👥' }];
    for (const r of dmRows(req)) out.push({ id: isOwnerReq(req) ? `dm:${r.id}` : 'dm:owner', name: isOwnerReq(req) ? `${r.name} (private)` : 'Owner (private)', icon: '🔒' });
    if (req.session.role !== 'driver') {
      Object.values(chats.get()).filter((t) => ms(t.lastAt) > Date.now() - 3 * 86400e3 && !t.closed).sort((a, b) => ms(b.lastAt) - ms(a.lastAt)).slice(0, 20)
        .forEach((t) => out.push({ id: `cust:${t.id}`, name: `${t.name || (t.kind === 'guest' ? 'A guest' : 'Customer')}${t.kind === 'order' ? ` · ${t.id}` : ''}`, icon: '💬' }));
    }
    res.json({ rows: out });
  });

  /* ---------- what the customer's order page gets ---------- */
  const WHAT = [[/^Acknowledged|^Marked acknowledged/, 'acknowledged'], [/^Marked preparing/, 'preparing'], [/^Marked ready/, 'ready'], [/^Picked up/, 'picked'], [/^On the way/, 'onway'], [/^Delivered|^Marked done/, 'done']];
  function statusExtra(o) {
    const times = { placed: o.createdAt };
    for (const l of o.log || []) for (const [re, k] of WHAT) if (re.test(l.what || '') && !times[k]) times[k] = l.at;
    const t = chats.get()[o.id];
    const out = {
      times,
      prep: o.prep && open(o) ? { min: o.prep.min, readyAt: o.prep.readyAt } : null,
      notDelivered: Boolean(o.notDelivered), cancelReason: o.cancelReason || '',
      chat: { count: t ? t.msgs.length : 0, unread: t ? t.msgs.filter((m) => m.from === 'staff' && m.at > (t.seenCust || '') && !m.deleted).length : 0 },
    };
    return out;
  }
  // Added to the "delivery" part of the status (made by delivery.js).
  function trackExtra(o, track) {
    if (!track) return track;
    const d = o.delivery || {};
    // Test round 7 Dec 2026 (W1): the customer is told only what has really happened, so the rider's name and Call
    // show once he has answered (his minutes to the cafe) or has the food, not the moment the order is given to him.
    if (track.driver && !d.eta && !['picked', 'onway', 'delivered', 'returned'].includes(d.status)) { delete track.driver; track.status = 'waiting'; }
    if (d.eta && !['picked', 'onway', 'delivered', 'returned'].includes(d.status)) track.toCafe = { min: d.eta.min, at: d.eta.at };
    if (d.unreach) track.unreach = { at: d.unreach.at, until: new Date(ms(d.unreach.at) + 10 * 60e3).toISOString() };
    const a = arrive.get(o.id);
    if (['picked', 'onway'].includes(d.status) && a && a.min !== null && Date.now() - a.at < 5 * 60e3) {
      // W2: the minutes LEFT (the estimate may be a few minutes old), so "about N min" and "around HH:MM" agree.
      const at = a.at + a.min * 60e3;
      track.etaMin = Math.max(1, Math.round((at - Date.now()) / 60e3));
      track.arriveAt = new Date(at).toISOString();
    }
    if (d.status === 'picked' || d.status === 'onway') {
      track.startedAt = d.pickedAt || d.onwayAt || '';
      const t = trips.get(o.id);
      track.progress = t && t.progress != null ? Math.round(t.progress * 100) / 100 : 0;
      // No live location (location off, or the counter started the ride): the road time from the cafe, less the
      // minutes since he left, so the customer still reads "On the way, about N min".
      if (track.etaMin == null) {
        const full = o.route && o.route.min ? o.route.min : o.location && cafe() ? Math.max(1, Math.round(((flat(cafe(), o.location) * 1.4) / 22) * 60)) : 12;
        const gone = (Date.now() - ms(d.onwayAt || d.pickedAt)) / 60e3;
        track.etaMin = Math.max(1, Math.round(full - gone));
        track.arriveAt = new Date(Date.now() + track.etaMin * 60e3).toISOString();
        track.noLive = true;
        if (!t || t.progress == null) track.progress = Math.round(Math.max(0, Math.min(0.95, gone / full)) * 100) / 100;
      }
      if (d.arrivedAt) track.arrivedAt = d.arrivedAt;
    }
    track.stage = stageOf(o, track);
    return track;
  }
  // The counter's list: the arrival time of each delivery that is out.
  app.get('/api/desk/rides', deskGuard, (req, res) => {
    const out = {};
    for (const o of orders.get().slice(0, 200)) {
      const st = o.delivery && o.delivery.status;
      if (!o.driver || !open(o) || !['picked', 'onway'].includes(st)) continue;
      const a = arrive.get(o.id);
      const tr = trips.get(o.id);
      out[o.id] = { driver: o.driver.name, progress: tr && tr.progress != null ? Math.round(tr.progress * 100) / 100 : 0, where: spotOf(o.driver.id), destination: o.location || null, etaMin: a && a.min !== null ? a.min : null, arriveAt: a && a.min !== null ? new Date(a.at + a.min * 60e3).toISOString() : '', startedAt: o.delivery.pickedAt || o.delivery.onwayAt || '' };
    }
    for (const [id, b] of returning) out[`back-${id}`] = { back: true, driver: b.name, progress: Math.round(b.progress * 100) / 100, order: b.orderId };
    res.json(out);
  });

  /* ---------- the driver's record (for his pay) ---------- */
  app.get('/api/desk/driver-record', teamGuard, (req, res) => {
    const day = (iso) => new Date(ms(iso) + NP_OFFSET).toISOString().slice(0, 10);
    const today = day(now());
    const from = /^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '') ? req.query.from : `${today.slice(0, 8)}01`;
    const to = /^\d{4}-\d{2}-\d{2}$/.test(req.query.to || '') ? req.query.to : today;
    const only = req.session.role === 'driver' ? mine(req) : str(req.query.driver, 60);
    const days = {};
    const sum = { count: 0, km: 0, cash: 0, online: 0, notDelivered: 0 };
    for (const o of orders.get()) {
      if (o.type !== 'delivery' || !o.driver || (only && o.driver.id !== only)) continue;
      const d = o.delivery || {};
      const at = d.deliveredAt || d.returnedAt;
      if (!at || !(d.status === 'delivered' || d.status === 'returned')) continue;
      const k = day(at);
      if (k < from || k > to) continue;
      const row = days[k] || (days[k] = { day: k, count: 0, km: 0, cash: 0, online: 0, notDelivered: 0 });
      const col = o.payment && o.payment.collected;
      const add = (r) => {
        if (d.status === 'returned') r.notDelivered += 1; else r.count += 1;
        r.km = Math.round((r.km + (d.km || 0)) * 10) / 10;
        if (col && col.method === 'cash') r.cash += col.amount; else if (col) r.online += col.amount;
      };
      add(row); add(sum);
    }
    res.json({ from, to, sum, days: Object.values(days).sort((a, b) => (a.day < b.day ? 1 : -1)) });
  });

  /* ---------- the staff app's own version ---------- */
  const REPO = process.env.GITHUB_REPO || 'cafead/pickme-website';
  async function checkRelease() {
    try {
      const r = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=15`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'pickmecafe.com.np' } });
      if (!r.ok) return;
      const all = await r.json();
      // Version 16: the customers' app (android-N). Its release text says "Runtime: nX": a phone on another runtime needs the new APK,
      // a phone on the same runtime gets the update over the air instead.
      const cr = all.filter((y) => /^android-\d+$/.test(y.tag_name) && !y.draft).sort((a, b) => Number(b.tag_name.slice(8)) - Number(a.tag_name.slice(8)))[0];
      const capk = cr && (cr.assets || []).find((a) => /\.apk$/.test(a.name));
      if (capk) {
        const m = /Runtime:\s*([\w.-]+)/.exec(cr.body || '');
        const s0 = state.get();
        const b = Number(cr.tag_name.slice(8));
        if (!s0.customer || s0.customer.build < b) { s0.customer = { build: b, version: `1.0.${b}`, runtime: m ? m[1] : '', url: capk.browser_download_url, size: capk.size, at: cr.published_at }; await state.set(s0); }
      }
      // The staff app. Version 21 (1 Dec 2026, owner: "why do you release before testing?"): a new build is first
      // offered only to the TEST phones (the logins the owner chose; by default the owner's and the cafe phone's).
      // Everyone else stays on the released build until the owner taps "Release to everyone".
      const rels = all.filter((y) => /^staff-\d+$/.test(y.tag_name) && !y.draft).map((y) => ({ y, build: Number(y.tag_name.slice(6)), apk: (y.assets || []).find((a) => /\.apk$/.test(a.name)) })).filter((r) => r.apk);
      if (!rels.length) return;
      const s = state.get();
      const first = !s.latest;
      const before = s.latest ? s.latest.build : 0;
      s.builds = s.builds || {};
      let changed = false;
      for (const r of rels) if (!s.builds[r.build] && (changed = true)) s.builds[r.build] = { build: r.build, version: vlabel(r.build), url: r.apk.browser_download_url, size: r.apk.size, at: r.y.published_at, notes: String(r.y.body || '').split('\n').filter((l) => /^- /.test(l)).slice(0, 8).map((l) => l.slice(2)) };
      const newest = Math.max(...rels.map((r) => r.build));
      // Only the last builds are kept.
      Object.keys(s.builds).map(Number).sort((x1, x2) => x2 - x1).slice(8).forEach((k) => { if (k !== s.released) delete s.builds[k]; });
      if (s.released == null) { s.released = first ? newest : before; changed = true; } // everything that was out before this rule counts as released
      if (newest <= before) { if (changed) await state.set(s); return; }
      s.latest = s.builds[newest];
      await state.set(s);
      if (first) return;
      announceTest(s.latest);
    } catch (e) { /* GitHub did not answer: next time */ }
  }
  let lastLook = 0;
  /* ---------- version 21: test phones first, then "Release to everyone"; who uses which version ---------- */
  const loginId = (req) => (req.session && req.session.staff ? req.session.staff.id : 'owner');
  const testers = () => { const s = state.get(); if (Array.isArray(s.testers)) return s.testers; const f = x.firstRingId ? x.firstRingId() : ''; return ['owner', ...(f && f !== 'owner' ? [f] : [])]; };
  const releasedOf = (s) => (s.released != null ? s.released : s.latest ? s.latest.build : 0);
  const isTest = (s) => Boolean(s.latest && s.latest.build > releasedOf(s));
  // What a login is offered: the newest build on a test phone, the released one on every other phone.
  const offered = (id) => { const s = state.get(); if (!s.latest) return { build: 0 }; if (!isTest(s) || testers().includes(id)) return s.latest; return (s.builds && s.builds[releasedOf(s)]) || { build: releasedOf(s) }; };
  const names = () => { const m = new Map((auth.get().staff || []).map((v) => [v.id, v])); return (id) => (id === 'owner' ? 'Arpana (owner)' : m.get(id) ? m.get(id).name || m.get(id).username : 'A removed login'); };
  const updateText = (v) => (v.notes || []).slice(0, 2).join('. ') || 'A new version is ready';
  // The "new version" notice to phones on an older build (iPhones update from TestFlight).
  function pushUpdate(tokens, v, test) {
    const to = tokens.filter((t) => t.app === 'team' && t.platform !== 'ios' && (t.build || 0) < v.build);
    // From 1.14 the app installs its update by itself (where Android allows it): those phones are only told to open the app once.
    const self = to.filter((t) => (t.build || 0) >= 14);
    const asks = to.filter((t) => (t.build || 0) < 14);
    const head = test ? `Test version ${v.version} for this phone` : `Pick Me Cafe Staff ${v.version} is ready`;
    const tail = test ? ' Please try it and tell the owner what is wrong.' : '';
    if (asks.length) DELIV.push(asks, head, `${updateText(v)}. Open the app and tap Update.${tail}`.slice(0, 200), { kind: 'update', id: String(v.build), channel: 'orders' });
    if (self.length) DELIV.push(self, test ? head : `Pick Me Cafe Staff ${v.version} is coming`, `${updateText(v)}. It installs by itself; if the app is closed, open it once.${tail}`.slice(0, 200), { kind: 'update', id: String(v.build), channel: 'orders' });
  }
  function announceTest(v) {
    const t = testers();
    const name = names();
    pushUpdate(DELIV.tokens.get().filter((k) => t.includes(k.staffId)), v, true);
    if (x.ownerNote) x.ownerNote(`Version ${v.version} is ready to test`, `It goes only to the test phones (${t.map(name).join(', ') || 'none chosen'}). The other staff phones keep their version until you open Phones and versions and tap "Release to everyone".`, { kind: 'update', id: String(v.build), page: 'phones' });
  }
  // The phones: each app tells its version, phone and Android when it opens (the version check), so the owner can see
  // who uses what. Phones on an app before 1.15 are listed from their alert registration (no phone model).
  async function hello(req) {
    const b = req.body || {};
    const device = str(b.device, 40).replace(/[^\w-]/g, '');
    if (!device || !(Number(b.build) > 0)) return;
    const s = state.get();
    s.phones = s.phones || {};
    const was = s.phones[device] || {};
    const row = { id: loginId(req), role: req.session.role, build: Number(b.build), platform: str(b.platform, 10) || 'android', maker: str(b.maker, 40), model: str(b.model, 60), os: str(b.os, 20), auto: b.auto === true ? 'yes' : b.auto === false ? 'no' : '', why: str(b.why, 200), at: now() };
    // Written at most every 10 minutes for one phone, or at once when something changed.
    if (was.id === row.id && was.build === row.build && was.auto === row.auto && was.os === row.os && ms(row.at) - ms(was.at) < 10 * 60e3) return;
    s.phones[device] = row;
    // One phone, one line (owner, 8 Dec 2026: "a single phone is showing multiple times"): reinstalling the app (the move
    // from the GitHub APK to Google Play, or clearing its data) gives the phone a new random id, so older lines of the
    // same login on the same phone model are removed.
    const same = (v) => v.id === row.id && v.platform === row.platform && v.maker === row.maker && v.model === row.model && (row.model || row.maker);
    for (const [k, v] of Object.entries(s.phones)) if (k !== device && same(v)) delete s.phones[k];
    const keep = Object.entries(s.phones).filter(([, v]) => ms(now()) - ms(v.at) < 90 * 86400e3).sort((p1, p2) => ms(p2[1].at) - ms(p1[1].at)).slice(0, 80);
    s.phones = Object.fromEntries(keep);
    await state.set(s);
  }
  function phoneRows() {
    const s = state.get();
    const name = names();
    const rel = releasedOf(s);
    const t = testers();
    // Newest line first, then drop older lines of the same login on the same phone model (lines saved before 8 Dec).
    const one = new Set();
    const rows = Object.values(s.phones || {}).sort((p1, p2) => ms(p2.at) - ms(p1.at)).filter((v) => {
      const key = (v.model || v.maker) ? `${v.id}|${v.platform}|${v.maker}|${v.model}` : '';
      if (!key) return true;
      if (one.has(key)) return false;
      one.add(key);
      return true;
    }).map((v) => ({ login: name(v.id), id: v.id, role: v.role === 'admin' ? 'owner' : v.role, platform: v.platform, phone: [v.maker, v.model].filter(Boolean).join(' ').replace(/^(\w+) \1\b/i, '$1'), os: v.os, build: v.build, auto: v.auto, why: v.why, at: v.at }));
    const told = new Set(rows.map((r) => r.id));
    // Older apps, known only from their alert registration: one line per login and platform, the newest.
    const seen = new Set();
    for (const k of DELIV.tokens.get().filter((v) => v.app === 'team' && (v.kind === 'staff' || v.kind === 'driver')).sort((a1, a2) => String(a2.at).localeCompare(String(a1.at)))) {
      const key = `${k.staffId}|${k.platform || ''}|${k.build || 0}`;
      if (told.has(k.staffId) || seen.has(key)) continue;
      seen.add(key);
      rows.push({ login: name(k.staffId), id: k.staffId, role: k.kind === 'driver' ? 'driver' : k.staffId === 'owner' ? 'owner' : 'staff', platform: k.platform === 'ios' ? 'ios' : 'android', phone: '', os: '', build: k.build || 0, auto: '', why: '', at: k.at, old: true });
    }
    // 13 Dec 2026 (owner: "only show phone with person name in it"): only logins that still exist, one line per person
    // and kind of phone (the newest), seen in the last 45 days; old phones and removed logins are left out.
    const live = new Set(['owner', ...(auth.get().staff || []).filter((v) => v.active !== false).map((v) => v.id)]);
    const per = new Set();
    const fresh = rows.sort((r1, r2) => String(r2.at).localeCompare(String(r1.at))).filter((r) => {
      if (!live.has(r.id) || Date.now() - ms(r.at) > 45 * 86400e3) return false;
      const k = `${r.id}|${r.platform}`;
      if (per.has(k)) return false;
      per.add(k);
      return true;
    });
    return fresh.map((r) => Object.assign(r, { version: r.build ? vlabel(r.build) : '?', behind: r.platform !== 'ios' && r.build < rel, tester: t.includes(r.id), openNow: x.seenAt ? Date.now() - x.seenAt(r.id) < 25e3 : false }));
  }
  app.get('/api/admin/team/versions', adminGuard, async (req, res) => {
    if (Date.now() - lastLook > 60e3) { lastLook = Date.now(); await checkRelease(); }
    const s = state.get();
    const logins = [{ id: 'owner', name: 'Owner', role: 'owner' }, ...(auth.get().staff || []).filter((v) => v.active !== false).map((v) => ({ id: v.id, name: `${v.name} (${v.username})`, role: v.role === 'driver' ? 'driver' : 'staff' }))];
    res.set('Cache-Control', 'no-store');
    res.json({ released: (s.builds && s.builds[releasedOf(s)]) || { build: releasedOf(s), version: vlabel(releasedOf(s)) }, testing: isTest(s) ? s.latest : null, testers: testers(), logins, phones: phoneRows() });
  });
  app.put('/api/admin/team/testers', adminGuard, json, async (req, res) => {
    const ids = Array.isArray(req.body && req.body.ids) ? req.body.ids.map(String) : null;
    if (!ids) return bad(res, 'Choose the test phones.');
    const ok = new Set(['owner', ...(auth.get().staff || []).map((v) => v.id)]);
    const s = state.get();
    const was = testers();
    s.testers = [...new Set(ids.filter((v) => ok.has(v)))].slice(0, 20);
    await state.set(s);
    audit(who(req), 'test-phones', s.testers.join(',') || 'none');
    // A login that has just become a test phone gets the test build offered now.
    if (isTest(s)) pushUpdate(DELIV.tokens.get().filter((k) => s.testers.includes(k.staffId) && !was.includes(k.staffId)), s.latest, true);
    res.json({ testers: s.testers });
  });
  app.post('/api/admin/team/release', adminGuard, json, async (req, res) => {
    const s = state.get();
    const build = Number(req.body && req.body.build);
    if (!s.latest || build !== s.latest.build) return bad(res, 'That version is not the newest one any more. Open the page again.');
    if (build <= releasedOf(s)) return res.json({ released: releasedOf(s) });
    const t = testers();
    s.released = build;
    await state.set(s);
    audit(who(req), 'staff-app-release', vlabel(build));
    pushUpdate(DELIV.tokens.get().filter((k) => !t.includes(k.staffId)), s.latest, false);
    res.json({ released: build });
  });
  app.get('/api/team/version', (req, res) => { const st = state.get(); res.json((st.builds && st.builds[releasedOf(st)]) || st.latest || { build: 0 }); });
  // Version 16: the customers' app asks which full APK is newest (Settings > Check for updates).
  let lastCustLook = 0;
  app.get('/api/app/version', async (req, res) => {
    if (Date.now() - lastCustLook > 60e3) { lastCustLook = Date.now(); await checkRelease(); }
    res.set('Cache-Control', 'no-store');
    // 4 Dec 2026: the Play build (store builds may not install APKs) is told about the newest Play version instead.
    let stores = {};
    try { stores = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'app-stores.json'), 'utf8')); } catch (e) { /* none */ }
    res.json({ android: state.get().customer || null, play: stores.play || null, ios: { id: '6838835257', url: 'https://apps.apple.com/app/id6838835257' } });
  });
  // Test hooks for the Android emulator tests (TEST_HOOKS=1, never set on the live server): announce a staff build
  // and hand out its APK from a file on the test machine, so the app's own update can be tried end to end.
  if (process.env.TEST_HOOKS === '1') {
    app.post('/api/test/staff-latest', json, async (req, res) => {
      const s = state.get();
      const v = req.body && req.body.build ? { build: Number(req.body.build), version: vlabel(Number(req.body.build)), url: String(req.body.url || ''), size: Number(req.body.size) || 0, at: new Date().toISOString(), notes: ['A test build'] } : null;
      s.builds = s.builds || {};
      if (v) { s.builds[v.build] = v; if (s.released == null) s.released = req.body.released != null ? Number(req.body.released) : (s.latest ? s.latest.build : 0); if (req.body.released != null) s.released = Number(req.body.released); }
      s.latest = v;
      if (!v) { s.released = null; s.builds = {}; }
      await state.set(s);
      if (v && req.body.announce && isTest(s)) announceTest(v);
      res.json(s.latest || {});
    });
    app.get('/api/test/staff.apk', (req, res) => (process.env.TEST_APK ? res.sendFile(process.env.TEST_APK) : res.sendStatus(404)));
  }
  // A short address for installing the staff app: always the newest APK.
  app.get(['/staff-app', '/staff-app/'], (req, res) => { const st = state.get(); const v = (st.builds && st.builds[releasedOf(st)]) || st.latest; // a new phone gets the released version, not one still being tested
    res.set('Cache-Control', 'no-store'); res.set('X-Robots-Tag', 'noindex'); res.redirect(302, v && v.url ? v.url : `https://github.com/${REPO}/releases`); });
  // "Check now" (the app calls it when it opens; at most one look at GitHub a minute).
  app.post('/api/team/version/check', teamGuard, json, async (req, res) => {
    if (Date.now() - lastLook > 60e3) { lastLook = Date.now(); await checkRelease(); }
    await hello(req).catch(() => {});
    const v = offered(loginId(req));
    res.json(Object.assign({}, v, isTest(state.get()) && v.build === state.get().latest.build ? { test: true } : {}));
  });

  /* ---------- the clock: rings again, start times, the owner's email ---------- */
  const rung = new Map(); // "kind:order" -> last ring (ms)
  const due = (k, every) => { const t = rung.get(k) || 0; if (Date.now() - t < every) return false; rung.set(k, Date.now()); return true; };
  async function tick() {
    const list = orders.get();
    let changed = false;
    const t = Date.now();
    for (const o of list.slice(0, 300)) {
      if (!open(o)) continue;
      const age = t - ms(o.createdAt);
      if (age > 6 * 3600e3 && !o.schedule) continue;
      // Nobody at the counter has acknowledged it.
      // Version 25: an order placed while the cafe was closed rings when it opens (server/ringtime.js).
      const from = o.status === 'pending' ? ringStart(o, content.get().brand, t) : 0;
      const waited = from ? t - from : 0;
      if (from && waited > 28e3 && waited < 20 * 60e3 && due(`ack:${o.id}`, 30e3)) {
        const mins = Math.floor(waited / 60e3);
        const slot = o.schedule && o.schedule.time ? ` Wanted ${o.schedule.date} at ${t12(dueAt(o))}.` : '';
        DELIV.push(x.ringTokens ? x.ringTokens(o) : DELIV.staffTokens(), `Order ${o.id} is waiting`, `${mins ? `${mins} min` : 'Half a minute'} and nobody has acknowledged it.${slot} Rs. ${o.total}.`, { kind: 'order', id: o.id, channel: 'alarm' });
      }
      if (from && waited > 3 * 60e3 && waited < 60 * 60e3 && !(o.alerts && o.alerts.owner)) {
        o.alerts = Object.assign({}, o.alerts, { owner: now() });
        changed = true;
        notify(`Nobody has acknowledged order ${o.id} for 3 minutes`, `Order ${o.id} (Rs. ${o.total}, ${o.type}${o.name ? `, ${o.name}` : ''}${o.phone ? `, ${o.phone}` : ''}) was placed at ${t12(o.createdAt)} and no staff member has acknowledged it yet. Please call the cafe.`);
      }
      // The driver has not said when he can be at the cafe (deliveries wanted within the hour).
      const d = o.delivery || {};
      if (o.type === 'delivery' && o.driver && d.status === 'assigned' && !d.eta && dueAt(o) - t < 60 * 60e3) {
        const since = t - Math.max(ms(d.assignedAt), dueAt(o) - 60 * 60e3);
        if (since > 25e3 && since < 10 * 60e3 && due(`eta:${o.id}`, 30e3)) ringDriver(o);
        if (since > noAnswerMin() * 60e3 && !d.noAnswer) {
          o.delivery.noAnswer = now();
          changed = true;
          DELIV.push(DELIV.staffTokens(), `${o.driver.name} hasn't answered order ${o.id}`, `Please call ${o.driver.name}, then tap "He told me on the phone" and enter his minutes and the food time.`, { kind: 'eta', id: o.id, channel: 'alarm' });
        }
        // Still no answer: ring the counter again every 2 minutes for 10 minutes.
        if (d.noAnswer && t - ms(d.noAnswer) < 10 * 60e3 && t - ms(d.noAnswer) > 110e3 && due(`na:${o.id}`, 120e3)) {
          DELIV.push(DELIV.staffTokens(), `${o.driver.name} still hasn't answered ${o.id}`, 'Call him and enter what he says.', { kind: 'eta', id: o.id, channel: 'alarm' });
        }
      }
      // The rider said a time and is 5 minutes past it without picking the food up.
      if (o.type === 'delivery' && o.driver && d.eta && !['picked', 'onway', 'delivered', 'returned'].includes(d.status) && !d.late) {
        const due5 = ms(d.eta.at) + (Number(d.eta.min) + 5) * 60e3;
        if (t > due5 && t - due5 < 60 * 60e3) {
          o.delivery.late = now();
          changed = true;
          DELIV.push(DELIV.staffTokens(), `${o.driver.name} is late for ${o.id}`, `He said ${d.eta.min} min at ${t12(d.eta.at)}. Call him.`, { kind: 'eta', id: o.id, channel: 'alarm' });
          DELIV.push(DELIV.driverTokens(o.driver.id), `${o.id} is waiting for you`, `You said ${d.eta.min} min. The cafe is waiting: come now, or send a new time.`, { kind: 'delivery', id: o.id, channel: 'alarm' });
        }
      }
      // Next build: during a ride the rider's phone must share where he is. Nothing for 3 minutes: ring him, tell the counter.
      if (o.type === 'delivery' && o.driver && ['picked', 'onway'].includes(d.status) && !d.locOff && t - ms(d.onwayAt || d.pickedAt) > 2 * 60e3) {
        const sp = DELIV.spots.get()[o.driver.id];
        if (!sp || t - ms(sp.at) > 3 * 60e3) { await locationOff(o, 'no location for 3 minutes'); changed = true; }
      }
      // Time to start making it.
      if (o.status === 'acknowledged' && o.prep && !o.prep.rang && ms(o.prep.startAt) - t < 30e3) {
        o.prep.rang = true;
        changed = true;
        DELIV.push(DELIV.staffTokens(), `Start making ${o.id} now`, `It should be ready at ${t12(o.prep.readyAt)}${o.driver ? ` when ${o.driver.name} arrives` : ''}.`, { kind: 'start', id: o.id, channel: 'alarm' });
      }
      // The 10 minutes at the door are over.
      if (d.unreach && !d.unreach.told && t - ms(d.unreach.at) > 10 * 60e3) {
        o.delivery.unreach.told = true;
        changed = true;
        if (o.driver) DELIV.push(DELIV.driverTokens(o.driver.id), `${o.id}: 10 minutes are over`, 'You can bring the order back to the cafe now.', { kind: 'delivery', id: o.id, channel: 'alarm' });
      }
    }
    if (changed) await orders.set(orders.get());
    for (const [k, v] of rung) if (t - v > 3600e3) rung.delete(k);
  }
  if (process.env.TEAM_CLOCK !== 'off') {
    setInterval(() => tick().catch((e) => console.error('Team clock:', e.message)), 15e3).unref();
    setInterval(checkRelease, 10 * 60e3).unref();
    setTimeout(checkRelease, 20e3).unref();
  }

  // The counter moved an order on with the plain status buttons.
  function onDeskStatus(o, before) {
    if (o.status === 'preparing' && before !== 'preparing' && o.prep && o.prep.min) {
      o.prep.at = now(); o.prep.startAt = now(); o.prep.rang = true;
      o.prep.readyAt = new Date(Date.now() + o.prep.min * 60e3).toISOString();
    }
    if (o.status === 'ready' && before !== 'ready' && o.type === 'delivery' && o.driver && !['picked', 'onway', 'delivered'].includes((o.delivery || {}).status)) {
      DELIV.push(DELIV.driverTokens(o.driver.id), `${o.id} is ready`, 'The food is ready. Come to the cafe now.', { kind: 'delivery', id: o.id, channel: 'alarm' });
    }
    if (o.status === 'acknowledged' && before === 'pending' && !o.ack) o.ack = { by: o.updatedBy || '', name: String(o.updatedBy || 'owner').replace(/^staff:/, ''), at: now() };
  }

  // Build of 9 Dec 2026: at opening time every rider is back on duty.
  async function riderBack() {
    const s = state.get();
    if (!s.leave || !Object.keys(s.leave).length) return;
    s.leave = {};
    await state.set(s);
    audit('clock', 'driver-back', 'all (opening time)');
  }
  return { riderBack, needRefund, prepaid, noAnswerMin, onDeskStatus, deliveryOff, OFF_TEXT, onNewOrder, onDeliveryStep, onSpot, statusExtra, trackExtra, tick, plan, checkRelease, stageOf, receivedText };
};
