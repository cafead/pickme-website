'use strict';
/*
 * Version 16 (29 Nov 2026): growing the cafe's regulars.
 *
 *  - Referrals: every account has a code. A new account can enter one (at sign-up or later, until its first
 *    order). The new account gets Rs 100 off its first order straight away; the account that referred it gets
 *    100 points once that first order is completed. One account gets at most 500 from referrals in all (the
 *    Rs 100 welcome counts). Nobody can use their own code or the code of someone they referred.
 *  - Offer notifications: the owner writes a short message and picks who gets it (everyone, people who have not
 *    ordered for 30 days, birthdays this week); now or at a set time. Only phones whose "Offers and news" switch
 *    is on get it (Apple and Google need the customer's consent). At most 2 in any 7 days.
 *  - Google review ask: about an hour after a visit at the cafe (dine-in / table order done, or a counter bill
 *    with a table and the guest's phone), the guest's phone gets "How was your visit?". At most 2 asks per
 *    customer, never twice for one visit, at least 3 days apart, and none after they tapped through to Google.
 *  - Profile photo for customer accounts.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

module.exports = function grow(x) {
  const { app, Store, json, str, bad, limit, content, orders, admin, audit, CUST, DELIV, rawImage, sniffImage, UPLOADS, NP_OFFSET } = x;
  const people = CUST.people;
  const refs = new Store('referrals.json', []);
  const offers = new Store('offers.json', []);
  const asks = new Store('review-asks.json', []);
  const now = () => new Date().toISOString();
  const rid = (p) => `${p}${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
  const R = () => Object.assign({ on: true, welcome: 100, reward: 100, cap: 500 }, content.get().referral || {});
  const find = (id) => people.get().find((c) => c.id === id);
  const needCust = (req, res, next) => { const c = CUST.readCust(req); if (!c) return res.status(401).json({ error: 'Please sign in first.' }); req.cust = c; next(); };
  // "Sita Poudel" -> "Sita P." (friends see each other only like this).
  const masked = (c) => { const n = String((c && (c.name || c.username)) || 'A friend').trim().split(/\s+/); return n.length > 1 ? `${n[0]} ${n[n.length - 1][0].toUpperCase()}.` : n[0]; };

  /* ---------- referrals ---------- */
  const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  async function codeOf(c) {
    if (c.refCode) return c.refCode;
    const used = new Set(people.get().map((y) => y.refCode).filter(Boolean));
    let code = '';
    do { code = 'PM' + Array.from(crypto.randomBytes(5), (b) => ALPHA[b % ALPHA.length]).join(''); } while (used.has(code));
    const list = people.get();
    const me = list.find((y) => y.id === c.id);
    if (me) { me.refCode = code; await people.set(list); }
    c.refCode = code;
    return code;
  }
  // The Rs 100 welcome counts toward the 500 from the moment the code is on the account (so 4 more friends).
  const received = (c) => (c.refWelcome ? Number(c.refWelcomeAmount) || R().welcome : c.referredBy ? R().welcome : 0);
  const earnedOf = (c) => refs.get().filter((r) => r.by === c.id && r.status === 'paid').reduce((s, r) => s + (Number(r.points) || 0), 0);
  const totalOf = (c) => received(c) + earnedOf(c);
  // Orders of an account that still count (anything not cancelled).
  const ordersOf = (c) => orders.get().filter((o) => o.customerId === c.id && o.status !== 'cancelled');

  function canLink(c, code) {
    if (!R().on) return 'Referrals are switched off at the moment.';
    if (c.referredBy) return 'A referral code is already on your account.';
    if (ordersOf(c).length) return 'A referral code can only be added before your first order.';
    const want = String(code || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!want) return 'Please type the code.';
    const by = people.get().find((y) => y.refCode === want);
    if (!by) return 'That code is not right. Please check it with your friend.';
    if (by.id === c.id) return 'That is your own code. Share it with your friends instead.';
    if (by.referredBy === c.id) return 'You cannot use the code of a friend you referred.';
    return { by };
  }
  async function link(c, code) {
    const ok = canLink(c, code);
    if (typeof ok === 'string') return ok;
    const list = people.get();
    const me = list.find((y) => y.id === c.id);
    me.referredBy = ok.by.id; me.referredAt = now();
    await people.set(list);
    const all = refs.get();
    all.push({ id: rid('rf'), by: ok.by.id, friend: c.id, at: now(), status: 'waiting', points: 0 });
    await refs.set(all);
    return null;
  }
  // Pays a referral that waited only because the referrer had no phone number yet.
  async function payOwed(c) {
    if (!c.phone) return;
    const all = refs.get();
    let changed = false;
    for (const r of all) if (r.by === c.id && r.status === 'owed' && totalOf(c) + R().reward <= R().cap) {
      await CUST.addPoints(c.phone, R().reward, 'referral', { order: r.orderId, by: 'referral', note: `Friend's first order (${masked(find(r.friend))})` });
      r.status = 'paid'; r.points = R().reward; r.paidAt = now(); changed = true;
    }
    if (changed) await refs.set(all);
  }

  app.get('/api/account/referral', needCust, async (req, res) => {
    const c = req.cust;
    await payOwed(c);
    const code = await codeOf(c);
    const total = totalOf(c);
    const left = Math.max(0, R().cap - total);
    const mine = refs.get().filter((r) => r.by === c.id).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const by = c.referredBy ? find(c.referredBy) : null;
    res.json({
      on: R().on, code, link: `${String(process.env.PUBLIC_URL || 'https://pickmecafe.com.np').replace(/\/$/, '')}/r/${code}`, welcome: R().welcome, reward: R().reward, cap: R().cap, total, left,
      friendsLeft: Math.floor(left / R().reward), canEnter: !c.referredBy && !ordersOf(c).length && R().on,
      referredBy: by ? { name: masked(by), at: c.referredAt, welcome: c.refWelcome ? 'used' : c.refWelcomePending ? 'on your order' : 'waiting' } : null,
      friends: mine.map((r) => ({ name: masked(find(r.friend)), at: r.at, status: r.status, points: r.points || 0 })),
    });
  });
  app.post('/api/account/referral', needCust, limit('refcode', 20, 60 * 60e3), json, async (req, res) => {
    const err = await link(req.cust, req.body && req.body.code);
    if (err) return bad(res, err);
    res.json({ ok: true });
  });

  // Called by customers.onPlace (signed-in orders): the Rs 100 welcome off a referred account's first order.
  async function onPlace(order, c) {
    if (!c || !c.referredBy || c.refWelcome || !R().on) return;
    if (ordersOf(c).length) return; // only the very first order
    const w = Math.min(R().welcome, Math.max(0, order.total), Math.max(0, R().cap));
    if (!w) return;
    order.referral = { welcome: w, by: c.referredBy };
    order.total = Math.max(0, order.total - w);
  }
  async function afterPlace(order) {
    if (!order.referral || !order.customerId) return;
    const list = people.get();
    const me = list.find((y) => y.id === order.customerId);
    if (me) { me.refWelcomePending = order.id; await people.set(list); }
  }
  // Signed-in customers may spend referral points without staff confirming their phone first.
  function refSpendable(c) {
    if (!c || !c.phone) return 0;
    const got = refs.get().filter((r) => r.by === c.id && r.status === 'paid').reduce((s, r) => s + (Number(r.points) || 0), 0);
    return Math.max(0, Math.min(CUST.pointsOf(c.phone).balance, got - (Number(c.refSpent) || 0)));
  }
  async function spentRef(c, n) {
    const list = people.get();
    const me = list.find((y) => y.id === c.id);
    if (me) { me.refSpent = (Number(me.refSpent) || 0) + n; await people.set(list); }
  }

  /* ---------- order status: referral rewards and the review ask ---------- */
  async function onStatus(o, before, by) {
    if (o.referral && o.status === 'done' && before !== 'done' && !o.referral.paid) {
      const list = people.get();
      const friend = list.find((y) => y.id === o.customerId);
      if (friend) { friend.refWelcome = o.id; friend.refWelcomeAmount = o.referral.welcome; delete friend.refWelcomePending; await people.set(list); }
      const all = refs.get();
      const row = all.find((r) => r.friend === o.customerId && r.by === o.referral.by && r.status === 'waiting');
      const r = find(o.referral.by);
      if (row && r) {
        row.orderId = o.id;
        if (totalOf(r) + R().reward > R().cap) row.status = 'capped';
        else if (!r.phone) row.status = 'owed';
        else {
          await CUST.addPoints(r.phone, R().reward, 'referral', { order: o.id, by: by || 'referral', note: `Friend's first order (${masked(friend)})` });
          row.status = 'paid'; row.points = R().reward; row.paidAt = now();
          if (DELIV) DELIV.push(DELIV.tokens.get().filter((t) => t.kind === 'customer' && !t.only && t.customerId === r.id), 'You earned 100 Pick Me points', `${masked(friend)} had their first order with your code. Thank you!`, { kind: 'referral' });
        }
        await refs.set(all);
      }
      o.referral.paid = true;
    }
    if (o.referral && o.status === 'cancelled' && before !== 'cancelled') {
      const list = people.get();
      const friend = list.find((y) => y.id === o.customerId);
      if (friend && friend.refWelcomePending === o.id) { delete friend.refWelcomePending; await people.set(list); } // the welcome waits for the next order
    }
    if (o.status === 'done' && before !== 'done' && o.type === 'dinein') await scheduleAsk({ customerId: o.customerId || '', device: o.device || '', ref: o.id });
  }

  /* ---------- admin: referrals ---------- */
  app.get('/api/admin/referrals', admin, (req, res) => {
    const name = (id) => { const c = find(id); return c ? (c.name || c.username || c.email || c.phone || 'Account') : 'Deleted account'; };
    const rows = refs.get().slice().sort((a, b) => String(b.at).localeCompare(String(a.at))).map((r) => ({ ...r, byName: name(r.by), friendName: name(r.friend), byPhone: (find(r.by) || {}).phone || '' }));
    const per = {};
    for (const r of rows) { const p = per[r.by] || (per[r.by] = { id: r.by, name: r.byName, phone: r.byPhone, friends: 0, paid: 0, waiting: 0, points: 0 }); p.friends += 1; if (r.status === 'paid') { p.paid += 1; p.points += r.points || 0; } if (r.status === 'waiting') p.waiting += 1; }
    const welcomes = people.get().filter((c) => c.refWelcome).length;
    res.json({ rules: R(), rows, accounts: Object.values(per).sort((a, b) => b.points - a.points), welcomes, pointsGiven: rows.reduce((s, r) => s + (r.status === 'paid' ? r.points || 0 : 0), 0) });
  });
  app.post('/api/admin/referrals/:id/take', admin, json, async (req, res) => {
    const all = refs.get();
    const r = all.find((v) => v.id === req.params.id);
    if (!r || r.status !== 'paid') return bad(res, 'Only points that were given can be taken back.');
    const c = find(r.by);
    const reason = str(req.body && req.body.reason, 200);
    if (!reason) return bad(res, 'Please write the reason.');
    if (c && c.phone) await CUST.addPoints(c.phone, -r.points, 'referral', { by: 'owner', note: `Taken back: ${reason}` });
    r.status = 'taken'; r.takenAt = now(); r.reason = reason;
    await refs.set(all);
    audit('owner', 'referral-taken', `${r.points} points from ${c ? c.name || c.id : r.by}: ${reason}`);
    res.json({ ok: true });
  });

  /* ---------- offer notifications ---------- */
  const DAY = 864e5;
  const offerTime = (o) => Date.parse(o.sentAt || o.at || o.created);
  // How many would be in the busiest 7 days if one more went at time t (any 7-day window).
  function weekCount(t, skip) {
    const times = offers.get().filter((o) => !o.deleted && o.id !== skip).map(offerTime).filter(Number.isFinite);
    let most = 0;
    for (const start of [...times, t].map((v) => v - 7 * DAY + 1).concat([...times, t])) {
      const n = times.filter((v) => v >= start && v < start + 7 * DAY).length;
      if (t >= start && t < start + 7 * DAY) most = Math.max(most, n);
    }
    return most;
  }
  const optedIn = () => DELIV.tokens.get().filter((t) => t.kind === 'customer' && !t.only && t.offers === true);
  const mmdd = (d) => new Date(d + NP_OFFSET).toISOString().slice(5, 10);
  function audience(kind) {
    const list = optedIn();
    if (kind === 'lapsed') {
      const last = {};
      for (const o of orders.get()) { const t = Date.parse(o.createdAt); for (const k of [o.customerId, o.device]) if (k) last[k] = Math.max(last[k] || 0, t); }
      return list.filter((t) => { const l = Math.max(last[t.customerId] || 0, last[t.device] || 0); return l && Date.now() - l > 30 * DAY; });
    }
    if (kind === 'birthday') {
      const days = new Set([-3, -2, -1, 0, 1, 2, 3].map((d) => mmdd(Date.now() + d * DAY)));
      const ids = new Set(people.get().filter((c) => c.birthday && days.has(c.birthday)).map((c) => c.id));
      return list.filter((t) => t.customerId && ids.has(t.customerId));
    }
    return list;
  }
  async function sendOffer(o) {
    const list = audience(o.audience);
    const who = [...new Set(list.map((t) => t.customerId || `d:${t.device}`))];
    o.sentAt = now(); o.reached = list.length; o.people = who;
    await DELIV.push(list, o.title, o.body, { kind: 'offer', id: o.id, page: o.page || '', item: o.item || '', channel: 'offers' });
  }
  app.get('/api/admin/offers', admin, (req, res) => {
    const all = orders.get();
    const rows = offers.get().filter((o) => !o.deleted).sort((a, b) => offerTime(b) - offerTime(a)).map((o) => {
      const set = new Set(o.people || []);
      const t = Date.parse(o.sentAt || 0);
      const ordered = o.sentAt ? new Set(all.filter((r) => Date.parse(r.createdAt) >= t && Date.parse(r.createdAt) < t + DAY && (set.has(r.customerId) || set.has(`d:${r.device}`))).map((r) => r.customerId || r.device)).size : 0;
      return { id: o.id, title: o.title, body: o.body, audience: o.audience, page: o.page, item: o.item, at: o.at, sentAt: o.sentAt, reached: o.reached || 0, opened: (o.opened || []).length, ordered };
    });
    res.json({ offers: rows, optedIn: optedIn().length, left: Math.max(0, 2 - weekCount(Date.now())), audiences: { all: audience('all').length, lapsed: audience('lapsed').length, birthday: audience('birthday').length } });
  });
  app.post('/api/admin/offers', admin, json, async (req, res) => {
    const b = req.body || {};
    const title = str(b.title, 60); const body = str(b.body, 160);
    if (!title || !body) return bad(res, 'Please write a title and the message.');
    const at = b.at ? Date.parse(b.at) : Date.now();
    if (!Number.isFinite(at) || at < Date.now() - 60e3) return bad(res, 'Please choose a time from now on.');
    if (weekCount(at) >= 2) return bad(res, 'At most 2 offer notifications in any 7 days, so customers keep them on. Please choose a later day.');
    const o = { id: rid('of'), title, body, audience: ['all', 'lapsed', 'birthday'].includes(b.audience) ? b.audience : 'all', page: str(b.page, 20), item: str(b.item, 60), created: now(), at: new Date(at).toISOString(), opened: [] };
    const all = offers.get();
    all.push(o);
    if (at <= Date.now() + 30e3) await sendOffer(o);
    await offers.set(all);
    audit('owner', 'offer', `${o.title} (${o.audience})`);
    res.json({ ok: true, id: o.id, reached: o.reached || 0, sent: Boolean(o.sentAt) });
  });
  app.delete('/api/admin/offers/:id', admin, async (req, res) => {
    const all = offers.get();
    const o = all.find((v) => v.id === req.params.id);
    if (!o) return res.sendStatus(404);
    if (o.sentAt) return bad(res, 'That one was already sent.');
    o.deleted = true;
    await offers.set(all);
    res.json({ ok: true });
  });
  app.post('/api/offers/:id/open', limit('offeropen', 120, 60 * 60e3), json, async (req, res) => {
    const all = offers.get();
    const o = all.find((v) => v.id === req.params.id);
    const c = CUST.readCust(req);
    const key = c ? c.id : (/^[a-f0-9]{16,64}$/.test((req.body || {}).device || '') ? `d:${req.body.device}` : '');
    if (o && key && !(o.opened || []).includes(key)) { o.opened = [...(o.opened || []), key]; await offers.set(all); }
    res.json({ ok: true });
  });
  // The phone's "Offers and news" switch (off unless the customer turns it on).
  app.post('/api/push/prefs', limit('pushprefs', 60, 60 * 60e3), json, async (req, res) => {
    const b = req.body || {};
    const device = /^[a-f0-9]{16,64}$/.test(b.device || '') ? b.device : '';
    const c = CUST.readCust(req);
    if (!device && !c) return bad(res, 'Unknown phone.');
    const list = DELIV.tokens.get();
    let n = 0;
    // `offers` and (next build, 7 Dec 2026) `updates` (order status notifications); a key left out keeps its value.
    const has = (k) => b[k] !== undefined;
    for (const t of list) if (t.kind === 'customer' && ((device && t.device === device) || (c && t.customerId === c.id))) { if (has('offers')) t.offers = Boolean(b.offers); if (has('updates')) t.updates = b.updates !== false; n += 1; }
    await DELIV.tokens.set(list);
    if (c) { const all = people.get(); const me = all.find((y) => y.id === c.id); if (me) { me.prefs = Object.assign({}, me.prefs, has('offers') ? { offers: Boolean(b.offers) } : {}, has('updates') ? { orderUpdates: b.updates !== false } : {}); await people.set(all); } }
    res.json({ ok: true, phones: n });
  });

  /* ---------- Google review ask after a visit ---------- */
  const keyOf = (v) => (v.customerId ? v.customerId : v.device ? `d:${v.device}` : '');
  async function scheduleAsk(v) {
    const key = keyOf(v);
    if (!key || (content.get().features || {}).reviewAsk === false) return;
    const all = asks.get();
    const mine = all.filter((a) => a.key === key);
    if (mine.some((a) => a.tapped) || mine.some((a) => a.ref === v.ref)) return;
    if (mine.filter((a) => a.sentAt).length >= 2 || mine.some((a) => !a.sentAt && !a.skipped)) return;
    const last = Math.max(0, ...mine.filter((a) => a.sentAt).map((a) => Date.parse(a.sentAt)));
    if (last && Date.now() - last < 3 * DAY) return;
    all.push({ id: rid('ra'), key, customerId: v.customerId || '', device: v.device || '', ref: v.ref, at: now(), due: new Date(Date.now() + 60 * 60e3).toISOString() });
    await asks.set(all.slice(-5000));
  }
  async function onBill(bill) {
    if (!bill || bill.orderId || !bill.table) return; // a bill made from an order: the order has its own ask
    const p = CUST.normPhone(bill.customer && bill.customer.phone);
    if (!p) return;
    const c = people.get().find((y) => y.phone === p && y.hash);
    if (c) await scheduleAsk({ customerId: c.id, ref: bill.id || bill.no });
  }
  const googleLink = () => { const c = content.get(); return ((c.reviews || {}).googleLink) || ((c.visit || {}).mapLink) || ''; };
  async function askTick() {
    const all = asks.get();
    let changed = false;
    for (const a of all) {
      if (a.sentAt || a.skipped || a.tapped || Date.parse(a.due) > Date.now()) continue;
      const list = DELIV.tokens.get().filter((t) => t.kind === 'customer' && !t.only && ((a.customerId && t.customerId === a.customerId) || (a.device && t.device === a.device)));
      if (!list.length) { a.skipped = 'no app'; changed = true; continue; }
      await DELIV.push(list, 'How was your visit to Pick Me Cafe?', 'Tap to rate us on Google. It helps a small cafe a lot.', { kind: 'review', id: a.id, url: googleLink() });
      a.sentAt = now(); changed = true;
    }
    if (changed) await asks.set(asks.get()); // the list may be a new one after the pushes
  }
  app.post('/api/review-ask/tap', limit('asktap', 60, 60 * 60e3), json, async (req, res) => {
    const b = req.body || {};
    const c = CUST.readCust(req);
    const all = asks.get();
    const a = all.find((v) => v.id === b.id);
    const key = a ? a.key : c ? c.id : /^[a-f0-9]{16,64}$/.test(b.device || '') ? `d:${b.device}` : '';
    if (key) {
      for (const v of all) if (v.key === key) v.tapped = v.tapped || now();
      if (!all.some((v) => v.key === key)) all.push({ id: rid('ra'), key, at: now(), tapped: now(), ref: 'app' });
      await asks.set(all);
    }
    res.json({ ok: true, url: googleLink() });
  });
  app.get('/api/admin/review-asks', admin, (req, res) => {
    const all = asks.get();
    res.json({ asked: all.filter((a) => a.sentAt).length, tapped: new Set(all.filter((a) => a.tapped).map((a) => a.key)).size, waiting: all.filter((a) => !a.sentAt && !a.skipped && !a.tapped).length });
  });

  /* ---------- customer profile photo ---------- */
  app.post('/api/account/photo', needCust, limit('custphoto', 20, 60 * 60e3), rawImage, async (req, res) => {
    const ext = sniffImage(req.body, false);
    if (!ext) return bad(res, 'Please choose a JPG or PNG photo.');
    const file = `${crypto.randomBytes(10).toString('hex')}.${ext}`;
    await fs.promises.writeFile(path.join(UPLOADS, file), req.body);
    const list = people.get();
    const me = list.find((y) => y.id === req.cust.id);
    const old = me && me.photo;
    if (me) { me.photo = `/uploads/${file}`; await people.set(list); }
    if (old && /^\/uploads\/[a-f0-9]{20}\.\w+$/.test(old)) fs.promises.unlink(path.join(UPLOADS, path.basename(old))).catch(() => {});
    res.json({ photo: me ? me.photo : '' });
  });
  app.delete('/api/account/photo', needCust, async (req, res) => {
    const list = people.get();
    const me = list.find((y) => y.id === req.cust.id);
    if (me && me.photo) { const old = me.photo; delete me.photo; await people.set(list); if (/^\/uploads\/[a-f0-9]{20}\.\w+$/.test(old)) fs.promises.unlink(path.join(UPLOADS, path.basename(old))).catch(() => {}); }
    res.json({ photo: '' });
  });

  /* ---------- the clock ---------- */
  async function tick() {
    try {
      const all = offers.get();
      let sent = false;
      for (const o of all) if (!o.deleted && !o.sentAt && Date.parse(o.at) <= Date.now()) { await sendOffer(o); sent = true; }
      if (sent) await offers.set(all);
      await askTick();
    } catch (e) { console.error('Grow tick:', e.message); }
  }
  setInterval(tick, 60e3).unref();

  function addToBackup(zip) {
    for (const f of ['referrals.json', 'offers.json', 'review-asks.json']) { const s = { 'referrals.json': refs, 'offers.json': offers, 'review-asks.json': asks }[f]; zip.addFile(f, Buffer.from(JSON.stringify(s.get(), null, 1))); }
  }
  async function restoreFromBackup(read) {
    const out = {};
    for (const [f, s] of [['referrals.json', refs], ['offers.json', offers], ['review-asks.json', asks]]) { const t = read(f); if (t) { try { await s.set(JSON.parse(t)); out[f] = true; } catch (e) { /* skip a broken file */ } } }
    return out;
  }
  const welcomeDue = (c) => (c && c.referredBy && !c.refWelcome && R().on && !ordersOf(c).length ? R().welcome : 0);
  return { welcomeDue, onPlace, afterPlace, onStatus, onBill, refSpendable, spentRef, link, canLink, codeOf, addToBackup, restoreFromBackup, tick };
};
