'use strict';
/*
 * Cashback wheel (14 Dec 2026, owner: "a rotating wheel which customer can rotate after payment ... cashback up to
 * 50% ... 50 once in 100 times, 10% 10 times, 5% 39 times, try again 50 times, all random").
 *
 *  - Only orders placed in the customers' app while the wheel is switched on (Admin > Spin the wheel) get a spin
 *    (`order.spinOk`, stamped when the order is made). The spin opens once the order is paid (`order.paid`, set
 *    by Fonepay, the counter, the bill or the rider) and stays open `days` days. Never for a cancelled order.
 *  - The SERVER picks the result with crypto.randomInt, once per order. Asking again gives the same result, so
 *    the app cannot spin twice or choose its own result; the app's wheel only shows the server's answer.
 *  - Cashback is paid as Pick Me points (1 point = Rs 1 / rupeesPerPoint), ledger kind `cashback`, on the money
 *    paid for the food (subtotal minus points used and the referral welcome, delivery fee left out, never more
 *    than the bill). `maxRs` (0 = no cap) caps one spin. No money goes back through Fonepay or any bank.
 *    With points switched off, or no phone on the order, the cashback is kept as "owed" for the owner to give.
 *  - A paid order that is cancelled later takes its cashback points back (`onCancel`, called by customers.js).
 *  - Records in `spin-wheel.json` { on, maxRs, days, rules, spins[] } (in full backups).
 *
 * Rules "discount" (owner, 15 Dec 2026: "all orders now give minimum 5% discount via wheel ... staff will enter it";
 * Admin > Spin the wheel > Rules; "cashback" above stays until the owner switches):
 *  - Every spin wins: 50% 1 in 100, 10% 10 in 100, 5% 89 in 100 (`ODDS2`). It is a DISCOUNT taken off before paying.
 *  - A spin (`v: 2`) belongs to the phone (device id) or the signed-in account, is good for 30 minutes and is used
 *    once: on an app order (`spinId` at checkout: `order.wheel` { spin, percent, amount }, total lowered, Fonepay asks
 *    the lower amount; used when the order is made) or at the cafe (the customer shows the screen, staff enter the %
 *    in Billing and tap Used on the phone). Asking again while one is open gives the same spin.
 *  - At most `DAY_MAX` new spins a day per phone/account; one cafe spin a day per account (signed in only).
 */
const crypto = require('crypto');

// The odds, out of 100. The app draws the wheel from this same list, so slice sizes match the real chances.
const ODDS = [
  { tier: 'p50', percent: 50, chances: 1, label: '50% cashback' },
  { tier: 'p10', percent: 10, chances: 10, label: '10% cashback' },
  { tier: 'p5', percent: 5, chances: 39, label: '5% cashback' },
  { tier: 'again', percent: 0, chances: 50, label: 'Try again' },
];

module.exports = function spin(x) {
  const { app, Store, json, str, bad, limit, orders, admin, audit, CUST, sameKey, billTotal } = x;
  const box = new Store('spin-wheel.json', { on: false, maxRs: 0, days: 7, spins: [] });
  const S = () => Object.assign({ on: false, maxRs: 0, days: 7, spins: [] }, box.get() || {});
  // Owner, 14 Dec 2026 13:13: "Switch it now". Turned on once at start; Admin > Spin the wheel can turn it off again.
  // Owner, 15 Dec 2026 01:55: "Switch it" (discount rules: every spin wins 5/10/50% off before paying, at the cafe too).
  // Set once at start (flag onceDisc15); Admin > Santa's wheel > Rules can switch back to cashback.
  (async () => {
    if (!S().onceOn14) await box.set({ ...S(), on: true, onceOn14: new Date().toISOString() });
    if (!S().onceDisc15) await box.set({ ...S(), on: true, rules: 'discount', onceDisc15: new Date().toISOString() });
  })().catch(() => {});
  const rid = () => `SP${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`.toUpperCase();
  const spinOf = (id) => S().spins.find((s) => s.order === id) || null;

  // Picks a tier: 0 = 50%, 1..10 = 10%, 11..49 = 5%, 50..99 = try again.
  function draw() {
    let n = crypto.randomInt(100);
    for (const o of ODDS) { if (n < o.chances) return o; n -= o.chances; }
    return ODDS[ODDS.length - 1];
  }
  // The money the customer paid for the food on this order.
  function base(o) {
    const food = Math.max(0, Number(o.subtotal || 0) - Number((o.points && o.points.used) || 0) - Number((o.referral && o.referral.welcome) || 0));
    const paid = Math.max(0, Number(o.total || 0) - Number(o.deliveryFee || 0));
    let b = Math.min(food, paid);
    const bt = billTotal ? billTotal(o) : null; // a discount given on the bill lowers it
    if (bt != null) b = Math.min(b, Math.max(0, bt - Number(o.deliveryFee || 0)));
    return Math.floor(b);
  }
  const lastDay = (o) => {
    const from = Math.max(Date.parse(o.createdAt) || 0, o.schedule && o.schedule.date ? Date.parse(`${o.schedule.date}T23:59:00+05:45`) || 0 : 0, Date.parse(o.paidAt || '') || 0);
    return from + Number(S().days || 7) * 864e5;
  };
  // Where this order's spin stands: off | none | wait (not paid yet) | ready | done | gone (too late / cancelled).
  function stateOf(o) {
    const done = spinOf(o.id);
    if (done) return 'done';
    if (!o.spinOk) return 'none';
    if (!S().on) return 'off';
    if (o.status === 'cancelled') return 'gone';
    if (!o.paid) return 'wait';
    if (Date.now() > lastDay(o)) return 'gone';
    return 'ready';
  }
  const publicSpin = (s) => (s ? { tier: s.tier, percent: s.percent, amount: s.amount, points: s.points, credited: s.credited, reversed: Boolean(s.reversed), capped: Boolean(s.capped), at: s.at } : null);
  const view = (o) => {
    const state = stateOf(o);
    return { state, odds: ODDS.map(({ tier, percent, chances, label }) => ({ tier, percent, chances, label })), result: publicSpin(spinOf(o.id)), maxRs: Number(S().maxRs) || 0, until: state === 'ready' ? new Date(lastDay(o)).toISOString() : null };
  };
  // The short form for /api/orders/:id/status (the app's order list).
  const brief = (o) => (o.spinOk || spinOf(o.id) ? { state: stateOf(o) } : undefined);

  // Called when an order is made: app orders get a spin while the wheel is on.
  function stamp(order) { if (S().on && rulesOf() === 'cashback' && order.source === 'app') order.spinOk = true; }

  const findOrder = (req) => {
    const o = orders.get().find((v) => v.id === req.params.id);
    const key = str((req.body || {}).key || req.query.key, 40);
    return o && sameKey(o.key, key) ? o : null;
  };
  app.get('/api/orders/:id/spin', limit('spin-view', 300, 15 * 60e3), (req, res) => {
    const o = findOrder(req);
    if (!o) return res.status(404).json({ error: 'We could not find that order.' });
    res.json(view(o));
  });
  app.post('/api/orders/:id/spin', limit('spin', 60, 15 * 60e3), json, async (req, res) => {
    const o = findOrder(req);
    if (!o) return res.status(404).json({ error: 'We could not find that order.' });
    const st = stateOf(o);
    if (st === 'done') return res.json({ ok: true, again: true, ...view(o) });
    const why = { none: 'This order has no spin.', off: 'The wheel is resting right now. Please try again later.', wait: 'The wheel opens once your payment is confirmed.', gone: 'The time to spin for this order is over.' }[st];
    if (why) return res.status(409).json({ error: why, code: st, ...view(o) });
    // Decide and keep the result before anything waits, so two taps at once still give one spin.
    const t = draw();
    const b = base(o);
    let amount = Math.floor((b * t.percent) / 100);
    const cap = Math.max(0, Math.floor(Number(S().maxRs) || 0));
    const capped = Boolean(cap && amount > cap);
    if (capped) amount = cap;
    const rules = CUST.loyaltyRules();
    const pts = Math.floor(amount / (Number(rules.rupeesPerPoint) || 1));
    const phone = CUST.normPhone(o.phone);
    const canCredit = pts > 0 && phone && CUST.pointsOn();
    const rec = { id: rid(), order: o.id, phone: phone || '', name: str(o.name, 60), customerId: o.customerId || '', at: new Date().toISOString(), tier: t.tier, percent: t.percent, base: b, amount, capped, points: canCredit ? pts : 0, credited: Boolean(canCredit), owed: amount > 0 && !canCredit };
    const cur = S();
    await box.set({ ...cur, spins: [rec, ...cur.spins].slice(0, 20000) });
    if (canCredit) {
      await CUST.addPoints(phone, pts, 'cashback', { order: o.id, by: 'spin', note: `${t.percent}% cashback from the wheel` });
      const list = orders.get();
      const oo = list.find((v) => v.id === o.id);
      if (oo) { (oo.log = oo.log || []).push({ at: rec.at, by: 'customer', what: `Spun the wheel: ${t.percent}% cashback, ${pts} points` }); oo.spinCashback = pts; await orders.set(list); }
    }
    audit('public', 'spin', `${o.id} ${t.tier} Rs ${amount}${capped ? ' (cap)' : ''}${rec.owed ? ' owed' : ''}`);
    res.json({ ok: true, ...view(o) });
  });

  // customers.js calls this when an order is cancelled: its cashback points go back.
  async function onCancel(o, by) {
    const cur = S();
    const s = cur.spins.find((v) => v.order === o.id);
    if (!s || s.reversed || !(s.amount > 0)) return;
    if (s.credited && s.points > 0) await CUST.addPoints(s.phone, -s.points, 'reverse', { order: o.id, by, note: 'Order cancelled: wheel cashback taken back' });
    s.reversed = true; s.reversedAt = new Date().toISOString(); s.owed = false;
    await box.set({ ...S() }); // read again: somebody may have spun while the points went back
    (o.log = o.log || []).push({ at: s.reversedAt, by, what: `Wheel cashback ${s.credited ? `(${s.points} points) taken back` : 'cancelled'}` });
  }

  /* ---------- rules "discount" (15 Dec 2026) ---------- */
  const ODDS2 = [
    { tier: 'p50', percent: 50, chances: 1, label: '50% off' },
    { tier: 'p10', percent: 10, chances: 10, label: '10% off' },
    { tier: 'p5', percent: 5, chances: 89, label: '5% off' },
  ];
  const GOOD_MS = 30 * 60e3;
  const DAY_MAX = 3;
  const DEV = /^[a-f0-9]{16,64}$/;
  const npDay = (t) => new Date((Date.parse(t || '') || Date.now()) + 5.75 * 3600e3).toISOString().slice(0, 10);
  const rulesOf = () => (S().rules === 'discount' ? 'discount' : 'cashback');
  const discountOn = () => Boolean(S().on) && rulesOf() === 'discount';
  function draw2() {
    let n = crypto.randomInt(100);
    for (const o of ODDS2) { if (n < o.chances) return o; n -= o.chances; }
    return ODDS2[ODDS2.length - 1];
  }
  const whoOf = (req) => {
    const c = CUST.readCust(req);
    const d = str((req.body || {}).device || req.query.device, 64);
    return { c: c || null, device: DEV.test(d) ? d : '' };
  };
  const mine = (s, w) => s.v === 2 && ((w.c && s.customerId && s.customerId === w.c.id) || (w.device && s.device === w.device));
  const openNow = (s) => !s.used && Date.now() - (Date.parse(s.at) || 0) < GOOD_MS;
  const cafeToday = (w) => S().spins.some((s) => mine(s, w) && s.used && s.used.kind === 'cafe' && npDay(s.used.at) === npDay());
  const view2 = (s) => (s ? { id: s.id, tier: s.tier, percent: s.percent, at: s.at, until: new Date((Date.parse(s.at) || 0) + GOOD_MS).toISOString(), used: s.used ? { kind: s.used.kind, at: s.used.at } : null, name: s.name || '' } : null);
  const odds2 = () => ODDS2.map(({ tier, percent, chances, label }) => ({ tier, percent, chances, label }));

  app.get('/api/spin', limit('spin-view', 300, 15 * 60e3), (req, res) => {
    const w = whoOf(req);
    const open = (w.c || w.device) ? S().spins.find((s) => mine(s, w) && openNow(s)) : null;
    res.json({ on: Boolean(S().on), rules: rulesOf(), odds: odds2(), maxRs: Number(S().maxRs) || 0, open: view2(open), cafeToday: w.c ? cafeToday(w) : false, signedIn: Boolean(w.c) });
  });
  app.post('/api/spin', limit('spin', 60, 15 * 60e3), json, async (req, res) => {
    if (!discountOn()) return res.status(409).json({ error: "Santa's wheel is resting right now.", code: 'off' });
    const w = whoOf(req);
    const where = (req.body || {}).where === 'cafe' ? 'cafe' : 'checkout';
    if (!w.device && !w.c) return bad(res, 'Please update the app and try again.');
    if (where === 'cafe' && !w.c) return res.status(401).json({ error: 'Please sign in to spin at the cafe.', code: 'signin' });
    if (where === 'cafe' && cafeToday(w)) return res.status(409).json({ error: "You've used today's cafe spin. Santa's wheel is back tomorrow.", code: 'cafe-today' });
    const cur = S();
    const open = cur.spins.find((s) => mine(s, w) && openNow(s));
    if (open) return res.json({ ok: true, again: true, spin: view2(open) });
    const today = npDay();
    if (cur.spins.filter((s) => mine(s, w) && npDay(s.at) === today).length >= DAY_MAX) return res.status(409).json({ error: "You've had today's spins. Santa's wheel is back tomorrow.", code: 'limit' });
    const t = draw2();
    const rec = { id: rid(), v: 2, where, at: new Date().toISOString(), tier: t.tier, percent: t.percent, device: w.device, customerId: w.c ? w.c.id : '', name: w.c ? str(w.c.name, 60) : '', phone: w.c && w.c.phone ? CUST.normPhone(w.c.phone) : '' };
    await box.set({ ...cur, spins: [rec, ...cur.spins].slice(0, 20000) });
    audit('public', 'spin2', `${rec.id} ${where} ${t.percent}%${rec.customerId ? ` ${rec.customerId}` : ''}`);
    res.json({ ok: true, spin: view2(rec) });
  });
  // Staff tap Used on the customer's phone at the cafe (after entering the % in Billing).
  app.post('/api/spin/:id/used', limit('spin-used', 60, 15 * 60e3), json, async (req, res) => {
    const w = whoOf(req);
    const cur = S();
    const s = cur.spins.find((v) => v.id === req.params.id && mine(v, w));
    if (!s) return res.status(404).json({ error: 'We could not find that spin.' });
    if (s.used) return res.json({ ok: true, spin: view2(s) });
    if (!openNow(s)) return res.status(409).json({ error: 'This spin ran out (30 minutes). Please spin again.', code: 'gone' });
    if (!w.c) return res.status(401).json({ error: 'Please sign in to use a spin at the cafe.', code: 'signin' });
    if (cafeToday(w)) return res.status(409).json({ error: "You've used today's cafe spin.", code: 'cafe-today' });
    s.used = { kind: 'cafe', at: new Date().toISOString() };
    await box.set({ ...cur });
    audit('public', 'spin2-cafe', `${s.id} ${s.percent}% ${s.customerId || s.device}`);
    res.json({ ok: true, spin: view2(s) });
  });
  // The order route calls this after points: the spin's discount comes off the food before paying.
  async function applyToOrder(order, b) {
    const id = str(b && b.spinId, 40);
    if (!id) return null;
    if (!discountOn() || order.source !== 'app') return null;
    const cur = S();
    const s = cur.spins.find((v) => v.id === id && mine(v, { c: order.customerId ? { id: order.customerId } : null, device: order.device || '' }));
    if (!s) return 'We could not find your spin. Please spin again.';
    if (s.used) return 'This spin is already used. Please spin again.';
    if (!openNow(s)) return 'Your spin ran out (30 minutes). Please spin again.';
    const food = Math.max(0, Number(order.subtotal || 0) - Number((order.points && (order.points.value || order.points.used)) || 0) - Number((order.referral && order.referral.welcome) || 0));
    let amount = Math.floor((food * s.percent) / 100);
    const cap = Math.max(0, Math.floor(Number(S().maxRs) || 0));
    if (cap && amount > cap) amount = cap;
    amount = Math.min(amount, Math.max(0, Number(order.total || 0)));
    order.wheel = { spin: s.id, percent: s.percent, amount };
    order.total = Math.max(0, Number(order.total || 0) - amount);
    (order.log = order.log || []).push({ at: new Date().toISOString(), by: 'customer', what: `Santa's wheel: ${s.percent}% off, Rs ${amount}` });
    s.reserved = order.id;
    await box.set({ ...cur });
    return null;
  }
  // The order is really made (now, or when its Fonepay payment arrives): the spin is used.
  async function onCommit(order) {
    if (!order || !order.wheel) return;
    const cur = S();
    const s = cur.spins.find((v) => v.id === order.wheel.spin);
    if (!s || s.used) return;
    s.used = { kind: 'order', id: order.id, at: new Date().toISOString() };
    s.amount = order.wheel.amount;
    await box.set({ ...cur });
  }

  /* ---------- owner ---------- */
  app.get('/api/admin/spin', admin, (req, res) => {
    const s = S();
    const live = s.spins.filter((v) => !v.reversed && v.v !== 2);
    const count = Object.fromEntries(ODDS.map((o) => [o.tier, live.filter((v) => v.tier === o.tier).length]));
    const v2 = s.spins.filter((v) => v.v === 2);
    const used2 = v2.filter((v) => v.used);
    res.json({
      rules: rulesOf(), odds2: ODDS2,
      totals2: { spins: v2.length, used: used2.length, cafe: used2.filter((v) => v.used.kind === 'cafe').length, orders: used2.filter((v) => v.used.kind === 'order').length, count: Object.fromEntries(ODDS2.map((o) => [o.tier, used2.filter((v) => v.tier === o.tier).length])), amount: used2.reduce((n, v) => n + (Number(v.amount) || 0), 0) },
      on: Boolean(s.on), maxRs: Number(s.maxRs) || 0, days: Number(s.days) || 7, odds: ODDS,
      totals: { spins: live.length, count, points: live.reduce((n, v) => n + (v.credited ? v.points : 0), 0), owed: live.reduce((n, v) => n + (v.owed ? v.amount : 0), 0), amount: live.reduce((n, v) => n + v.amount, 0) },
      rows: s.spins.slice(0, 300),
    });
  });
  app.put('/api/admin/spin', admin, json, async (req, res) => {
    const b = req.body || {};
    const cur = S();
    const next = { ...cur };
    if (b.on !== undefined) next.on = b.on === true;
    if (b.rules !== undefined) { if (!['cashback', 'discount'].includes(b.rules)) return bad(res, 'Rules must be cashback or discount.'); next.rules = b.rules; }
    if (b.maxRs !== undefined) { const n = Math.floor(Number(b.maxRs)); if (!(n >= 0 && n <= 100000)) return bad(res, 'The cap must be a number from 0 (no cap) to 100000.'); next.maxRs = n; }
    if (b.days !== undefined) { const n = Math.floor(Number(b.days)); if (!(n >= 1 && n <= 60)) return bad(res, 'Days must be from 1 to 60.'); next.days = n; }
    await box.set(next);
    audit(req.session && req.session.staff ? req.session.staff.id : 'owner', 'spin-settings', `on=${next.on} rules=${next.rules || 'cashback'} cap=${next.maxRs} days=${next.days}`);
    res.json({ ok: true, on: next.on, rules: next.rules === 'discount' ? 'discount' : 'cashback', maxRs: next.maxRs, days: next.days });
  });
  app.post('/api/admin/spin/:id/paid', admin, json, async (req, res) => {
    const cur = S();
    const s = cur.spins.find((v) => v.id === req.params.id);
    if (!s || !s.owed) return bad(res, 'Only owed cashback can be marked as given.');
    s.owed = false; s.givenBy = 'owner'; s.givenAt = new Date().toISOString(); s.givenNote = str((req.body || {}).note, 120);
    await box.set({ ...cur });
    audit('owner', 'spin-given', `${s.order} Rs ${s.amount}`);
    res.json({ ok: true });
  });

  function addToBackup(zip) { zip.addFile('spin-wheel.json', Buffer.from(JSON.stringify(box.get(), null, 1))); }
  async function restoreFromBackup(read) {
    const t = read('spin-wheel.json');
    if (!t) return {};
    try { const d = JSON.parse(t); if (d && Array.isArray(d.spins)) { await box.set(d); return { 'spin-wheel.json': true }; } } catch (e) { /* skip a broken file */ }
    return {};
  }
  return { stamp, view, brief, onCancel, applyToOrder, onCommit, discountOn, addToBackup, restoreFromBackup, ODDS, ODDS2, draw, draw2 };
};
