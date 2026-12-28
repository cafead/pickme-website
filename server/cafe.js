'use strict';
/*
 * Staff app version 1.3 (28 Nov 2026 night): the counter's daily work.
 *
 * - Frequent items: the ten most sold (bills and website/app orders of the last 30 days) + the ones staff added.
 * - Staff add items that are sold at the counter only (never on the website or in the customers' app).
 * - Cash drawer: money in the drawer when opening, money taken out with a reason, the count when closing and the
 *   difference to what should be there.
 * - A list of what was cancelled, taken off an order and discounted, with who did it (desk-log.json).
 * - Cancelling a website or app order with a reason.
 * - The day's summary (in the app, and by email to the owner after closing time).
 * - A takeaway for later rings the staff phones before the pickup time; low stock rings once.
 * - Profile photos of staff.
 *
 * Version 18 (30 Nov 2026): the daily deposit with the community bank (deposits.json), the day's cash match
 * (morning cash + cash sales + cash from the rider - cash taken out - deposit = evening cash), reminders to count the
 * cash, online payments listed apart as "goes to the bank" with the owner's "seen in the bank" tick (bank-seen.json),
 * and the daily summary by email an hour after closing time (Nepal time).
 *
 * Files: cash.json { sessions[] }, desk-log.json { rows[], summaryDay, remind }, deposits.json { rows[] }, bank-seen.json {}.
 * Version 20 (1 Dec 2026): cash handed to the owner at the end of the day (handovers.json { rows[] }): staff enter
 * the amount, the owner confirms "Received" on her phone; it leaves the drawer like a deposit.
 */
const crypto = require('crypto');
const PAID = require('./paid');
const fs = require('fs');
const path = require('path');

module.exports = function cafe(x) {
  const { app, Store, json, str, bad, content, orders, auth, audit, allow, who, BILLS, DELIV, NP_OFFSET, ownerEmail, rawImage, sniffImage, UPLOADS } = x;
  const ALERTS = () => (x.alerts ? x.alerts() : null);
  const cash = new Store('cash.json', { sessions: [] });
  const deposits = new Store('deposits.json', { rows: [] });
  const expenses = new Store('expenses.json', { rows: [] }); // version 19: money spent for the cafe (milk, gas...), in cash or online
  const bankSeen = new Store('bank-seen.json', {});
  const handovers = new Store('handovers.json', { rows: [] }); // version 20: cash staff hand to the owner
  const log = new Store('desk-log.json', { rows: [], summaryDay: '' });
  const desk = allow('admin', 'staff');
  const team = allow('admin', 'staff', 'driver');
  const now = () => new Date().toISOString();
  const ms = (iso) => Date.parse(iso) || 0;
  const day = (iso) => new Date(ms(iso) + NP_OFFSET).toISOString().slice(0, 10);
  const money = (n) => Math.round(Number(n) * 100) / 100;
  const nameOf = (req) => String((req.session && req.session.name) || 'Owner');
  const rs = (n) => { const v = money(n); return `Rs. ${v.toLocaleString('en-IN', Number.isInteger(v) ? {} : { minimumFractionDigits: 2 })}`; }; // half rupees with both paisa

  /* ---------- who did what ---------- */
  async function deskLog(row) {
    const d = log.get();
    d.rows = [...d.rows, Object.assign({ at: now() }, row)].slice(-6000);
    await log.set(d);
  }

  /* ---------- frequent items ---------- */
  let freq = { at: 0, ids: [] };
  function catalogueIds() {
    const ids = new Set();
    (content.get().menu.categories || []).forEach((g) => (g.items || []).forEach((it) => ids.add(it.id)));
    (BILLS.SETUP().items || []).forEach((it) => ids.add(it.id));
    return ids;
  }
  function topSold() {
    if (Date.now() - freq.at < 5 * 60e3) return freq.ids;
    const since = Date.now() - 30 * 86400e3;
    const n = new Map();
    const add = (id, qty) => { if (id) n.set(id, (n.get(id) || 0) + (Number(qty) || 0)); };
    for (const b of BILLS.book.get().bills) { if (b.cancelled || ms(b.at) < since || b.orderId) continue; for (const l of b.lines) add(String(l.key || '').split('|')[0], l.qty); }
    for (const o of orders.get()) { if (o.status === 'cancelled' || ms(o.createdAt) < since) continue; for (const l of o.lines || []) add(l.itemId, l.qty); }
    const have = catalogueIds();
    freq = { at: Date.now(), ids: [...n.entries()].filter(([id]) => have.has(id)).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id]) => id) };
    return freq.ids;
  }
  app.get('/api/desk/frequent', desk, (req, res) => {
    const have = catalogueIds();
    const added = (BILLS.SETUP().frequent || []).filter((id) => have.has(id));
    const top = topSold();
    res.json({ top, added, ids: [...new Set([...top, ...added])] });
  });
  // Staff add an item to Frequent (or take one they added off again). The same list for every phone.
  app.post('/api/desk/frequent', desk, json, async (req, res) => {
    const id = str(req.body && req.body.id, 120);
    if (!catalogueIds().has(id)) return bad(res, 'That item is not on the list any more.');
    const cur = BILLS.setup.get();
    const list = (BILLS.SETUP().frequent || []).filter((v) => v !== id);
    if (req.body.on !== false) list.push(id);
    await BILLS.setup.set(Object.assign({}, cur, { frequent: list.slice(-60) }));
    res.json({ added: list });
  });

  /* ---------- items staff add (counter only) ---------- */
  app.post('/api/desk/items', desk, json, async (req, res) => {
    const name = str(req.body && req.body.name, 80);
    const price = money(req.body && req.body.price);
    const group = str(req.body && req.body.group, 40) || 'Other';
    if (!name) return bad(res, 'Type the name of the item.');
    if (!(price >= 0 && price <= 1e6) || !Number.isFinite(price)) return bad(res, 'Type the price.');
    const cur = BILLS.setup.get();
    const items = (BILLS.SETUP().items || []).slice();
    if (items.length >= 400) return bad(res, 'Too many counter items. Ask the owner to remove some in Set-up.');
    const twin = items.find((it) => it.name.toLowerCase() === name.toLowerCase());
    if (twin) return res.json({ item: twin, items, existed: true });
    const item = { id: 'b_' + crypto.randomBytes(4).toString('hex'), name, group, price, by: nameOf(req), at: now() };
    items.push(item);
    await BILLS.setup.set(Object.assign({}, cur, { items }));
    audit(who(req), 'counter-item-added', `${name} Rs ${price}`);
    res.json({ item, items });
  });

  // One counter-only item changed or taken off by the owner, so an item added at the counter in the same moment stays.
  const oneItem = async (req, res, make) => {
    const cur = BILLS.setup.get(); const items = (BILLS.SETUP().items || []).slice();
    const at = items.findIndex((it) => it.id === req.params.id);
    if (at < 0) return res.status(404).json({ error: 'Someone removed this item meanwhile.' });
    const next = make(items[at]);
    if (typeof next === 'string') return bad(res, next);
    items.splice(at, 1, ...(next ? [next] : []));
    await BILLS.setup.set(Object.assign({}, cur, { items }));
    audit(who(req), next ? 'counter-item-changed' : 'counter-item-removed', `${(next || { name: req.params.id }).name}`);
    res.json(BILLS.SETUP());
  };
  app.patch('/api/admin/items/:id', allow('admin'), json, (req, res) => oneItem(req, res, (it) => {
    const b = req.body || {}; const next = Object.assign({}, it);
    if (b.name !== undefined) next.name = str(b.name, 80);
    if (b.group !== undefined) next.group = str(b.group, 40) || 'Other';
    if (b.price !== undefined) next.price = money(b.price);
    if (!next.name) return 'Type the name of the item.';
    return next.price >= 0 && next.price <= 1e6 ? next : 'Type the price.';
  }));
  app.delete('/api/admin/items/:id', allow('admin'), (req, res) => oneItem(req, res, () => null));

  /* ---------- the cash drawer ---------- */
  const isCash = (p) => /cash/i.test(p || '');
  // Cash the rider was paid at the door comes into the drawer when he hands it over (`drivers`), not with its bill.
  const byRider = (b) => { if (b.cancelled && b.cancelled.back) return Boolean(b.cancelled.back.rider); const o = b.orderId && orders.get().find((v) => v.id === b.orderId); const c = o && o.payment && o.payment.collected; return Boolean(c && c.method === 'cash' && !c.atCounter); };
  // Cash from guests between two moments, and the cash that went back to them. A bill paid and given back in the same time is
  // simply not there; one that was paid earlier (or online, or to the rider) and given back in cash is money out.
  function guestCash(from, end) {
    const inside = (at) => Boolean(at) && ms(at) >= from && ms(at) <= end;
    let sales = 0;
    for (const b of BILLS.book.get().bills) {
      if (b.unpaid || !isCash(b.payment) || !inside(b.paidAt || b.at) || byRider(b)) continue;
      const c = b.cancelled; const how = c && c.back ? c.back.how : '';
      if (!c || how === 'online' || (how === 'cash' && ms(c.at) > end)) sales += b.total;
    }
    for (const o of orders.get()) {
      // Paid in cash at the counter, and its bill was cancelled because only the bill was wrong.
      const c = o.payment && o.payment.collected;
      if (o.paid && !o.billNo && c && c.method === 'cash' && c.atCounter && !c.old && !(o.refund && o.refund.bill) && inside(c.at)) sales += c.amount || o.total;
    }
    return { sales, given: backRows().filter((r) => inside(r.at) && !(r.inDrawer && ms(r.paidAt) >= from)).reduce((n, r) => n + r.amount, 0) };
  }
  // Everything that was ever given back in cash. `inDrawer`: its cash is in the drawer's figure only as long as it is not given back.
  function backRows() {
    const out = [];
    for (const b of BILLS.book.get().bills) {
      const c = b.cancelled;
      if (!b.unpaid && c && c.back && c.back.how === 'cash') out.push({ id: `back_${b.id}`, at: c.at, amount: b.total, paidAt: b.paidAt || b.at, was: isCash(b.payment) ? 'cash' : 'online', inDrawer: isCash(b.payment) && !byRider(b), bill: b.no, orderId: b.orderId || '', name: (b.customer && b.customer.name) || '', by: c.by });
    }
    for (const o of orders.get()) {
      // A cancelled order without a bill. Nobody wrote down how it was paid = its cash was never counted in.
      const r = o.refund; const m = PAID.way(o); const c = (o.payment || {}).collected;
      if (r && !r.need && r.how === 'refunded' && r.way === 'cash' && !r.bill && m && r.doneAt) out.push({ id: `back_${o.id}_${ms(r.doneAt)}`, at: r.doneAt, amount: r.amount, paidAt: PAID.paidAt(o), was: m === 'cash' ? 'cash' : 'online', inDrawer: Boolean(c && c.old && m === 'cash'), bill: '', orderId: o.id, name: o.name || '', by: r.by });
    }
    return out;
  }
  // The same as rows for the lists of money movements: exactly what "Given back to customers" of the drawers is made of.
  function backOf(from, to) {
    const all = cash.get().sessions;
    return backRows().filter((r) => day(r.at) >= from && day(r.at) <= to).filter((r) => {
      if (!r.inDrawer) return true;
      const s = all.filter((v) => ms(v.openedAt) <= ms(r.at)).pop(); // that drawer, or the time after its count
      return ms(r.paidAt) < (!s ? 0 : s.closedAt && ms(s.closedAt) < ms(r.at) ? ms(s.closedAt) + 1 : ms(s.openedAt));
    }).map(({ inDrawer, ...r }) => ({ ...r, day: day(r.at), paidDay: day(r.paidAt) })).sort((a, b) => (a.at < b.at ? 1 : -1));
  }
  app.get('/api/desk/money-back', desk, (req, res) => {
    const ok = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')); const to = ok(req.query.to) ? req.query.to : day(now()); const from = ok(req.query.from) ? req.query.from : to;
    res.json({ from, to, rows: backOf(from, to) });
  });
  // Cash bills of a day that were paid while no drawer was open: they are in no drawer's figure.
  function outsideDrawer(d) {
    const open = cash.get().sessions.map((s) => [ms(s.openedAt), s.closedAt ? ms(s.closedAt) : Date.now()]);
    return money(BILLS.book.get().bills.filter((b) => BILLS.counts(b) && isCash(b.payment) && BILLS.payDay(b) === d && !byRider(b) && !open.some(([a, z]) => ms(b.paidAt || b.at) >= a && ms(b.paidAt || b.at) <= z)).reduce((n, b) => n + b.total, 0));
  }
  function expected(s, until) {
    const end = until ? ms(until) : Date.now();
    const from = ms(s.openedAt);
    const { sales, given } = guestCash(from, end); let drivers = 0;
    for (const o of orders.get()) { const r = o.payment && o.payment.cashReceived; if (r && ms(r.at) >= from && ms(r.at) <= end) drivers += r.amount === undefined ? o.total : r.amount; }
    // Version 19: an expense paid in cash comes out of the drawer, like "cash taken out" (the older way, kept for old pages).
    const spent = expenses.get().rows.filter((r) => !r.void && r.method === 'cash' && ms(r.at) >= from && ms(r.at) <= end).reduce((n, r) => n + r.amount, 0);
    // Money given back to customers out of the drawer is in `out` too, so that every older page adds up; `given` says how much.
    const out = (s.payouts || []).reduce((n, p) => n + p.amount, 0) + spent + given;
    // Version 18: cash handed to the community bank's collector leaves the drawer too.
    const deposit = deposits.get().rows.filter((r) => !r.void && ms(r.at) >= from && ms(r.at) <= end).reduce((n, r) => n + r.amount, 0);
    // Version 20: so does cash handed to the owner while the drawer is open.
    const handed = handovers.get().rows.filter((r) => !r.void && ms(r.at) >= from && ms(r.at) <= end).reduce((n, r) => n + r.amount, 0);
    return { sales: money(sales), drivers: money(drivers), out: money(out), given: money(given), deposit: money(deposit), handed: money(handed), expected: money(s.float + sales + drivers - out - deposit - handed) };
  }
  // What last night's count left in the cafe (less anything deposited after it): the next morning's cash should be this.
  function carry() {
    const last = cash.get().sessions.filter((v) => v.closedAt).sort((a, b) => ms(b.closedAt) - ms(a.closedAt))[0];
    if (!last) return null;
    const after = deposits.get().rows.filter((r) => !r.void && ms(r.at) > ms(last.closedAt)).reduce((n, r) => n + r.amount, 0)
      + expenses.get().rows.filter((r) => !r.void && r.method === 'cash' && ms(r.at) > ms(last.closedAt)).reduce((n, r) => n + r.amount, 0)
      + handovers.get().rows.filter((r) => !r.void && ms(r.at) > ms(last.closedAt)).reduce((n, r) => n + r.amount, 0) // handed to the owner after the count
      + guestCash(ms(last.closedAt) + 1, Date.now()).given; // given back to a customer after the count
    return { expected: money(last.counted - after), at: last.closedAt, by: last.closedBy };
  }
  const openSession = () => cash.get().sessions.find((s) => !s.closedAt) || null;
  const view = (s) => (s ? Object.assign({}, s, s.closedAt ? {} : expected(s)) : null);
  app.get('/api/desk/cash', desk, (req, res) => {
    const all = cash.get().sessions;
    res.json({ open: view(openSession()), last: all.filter((s) => s.closedAt).slice(-60).reverse(), carry: openSession() ? null : carry(), outside: outsideDrawer(day(now())) });
  });
  app.post('/api/desk/cash/open', desk, json, async (req, res) => {
    const float = money(req.body && req.body.float);
    if (!(float >= 0 && float <= 1e7) || !Number.isFinite(float)) return bad(res, 'Type how much cash is in the drawer now.');
    if (openSession()) return bad(res, 'The drawer is already open. Close it first.');
    const d = cash.get();
    const s = { id: 'c_' + crypto.randomBytes(5).toString('hex'), openedAt: now(), openedBy: nameOf(req), float, payouts: [] };
    // Version 18: the morning cash should be what last night's count left.
    const c = carry();
    if (c) s.carry = { expected: c.expected, diff: money(float - c.expected) };
    d.sessions = [...d.sessions, s].slice(-800);
    await cash.set(d);
    audit(who(req), 'cash-open', `Rs ${float}`);
    if (s.carry && Math.abs(s.carry.diff) >= 1) {
      const text = `Morning cash ${rs(float)}: ${s.carry.diff > 0 ? 'over' : 'SHORT'} by ${rs(Math.abs(s.carry.diff))} against last night's count (${rs(c.expected)} left by ${c.by || 'staff'})`;
      await deskLog({ kind: 'cash', by: who(req), name: nameOf(req), text, amount: Math.abs(s.carry.diff) });
      if (ALERTS()) ALERTS().owner('Morning cash does not match last night', `${text}. Counted by ${nameOf(req)}.`, { kind: 'cash', id: s.id });
    }
    res.json({ open: view(s) });
  });
  app.post('/api/desk/cash/out', desk, json, async (req, res) => {
    const amount = money(req.body && req.body.amount);
    const reason = str(req.body && req.body.reason, 120);
    if (!(amount > 0 && amount <= 1e7)) return bad(res, 'Type how much is taken out.');
    if (!reason) return bad(res, 'Write what the money is for.');
    const d = cash.get();
    const s = d.sessions.find((v) => !v.closedAt);
    if (!s) return bad(res, 'Open the drawer first (type the cash that is in it).');
    s.payouts = [...(s.payouts || []), { at: now(), by: nameOf(req), amount, reason }];
    await cash.set(d);
    await deskLog({ kind: 'payout', by: who(req), name: nameOf(req), text: `Cash taken out: ${reason}`, amount });
    res.json({ open: view(s) });
  });
  app.post('/api/desk/cash/close', desk, json, async (req, res) => {
    const counted = money(req.body && req.body.counted);
    if (!(counted >= 0 && counted <= 1e8) || !Number.isFinite(counted)) return bad(res, 'Count the cash in the drawer and type it.');
    const d = cash.get();
    const s = d.sessions.find((v) => !v.closedAt);
    if (!s) return bad(res, 'The drawer is not open.');
    Object.assign(s, expected(s), { closedAt: now(), closedBy: nameOf(req), counted });
    s.diff = money(counted - s.expected);
    await cash.set(d);
    audit(who(req), 'cash-close', `counted ${counted}, expected ${s.expected}`);
    if (Math.abs(s.diff) >= 1) {
      await deskLog({ kind: 'cash', by: who(req), name: nameOf(req), text: `Cash count: ${s.diff > 0 ? 'over' : 'short'} by ${rs(Math.abs(s.diff))}`, amount: Math.abs(s.diff) });
      if (ALERTS()) ALERTS().owner(`Evening cash is ${s.diff > 0 ? 'over' : 'SHORT'} by ${rs(Math.abs(s.diff))}`, `Should be ${rs(s.expected)} (morning ${rs(s.float)} + cash bills ${rs(s.sales)}${s.drivers ? ` + from the rider ${rs(s.drivers)}` : ''} - taken out ${rs(s.out)} - deposit ${rs(s.deposit)}${s.handed ? ` - handed to the owner ${rs(s.handed)}` : ''}), counted ${rs(counted)} by ${nameOf(req)}.`, { kind: 'cash', id: s.id });
    }
    res.json({ closed: s });
  });

  /* ---------- the daily deposit (the community bank's collector takes cash every day) ---------- */
  const depView = (r) => ({ id: r.id, at: r.at, day: day(r.at), amount: r.amount, name: r.name, ref: r.ref || '', note: r.note || '', ...(r.void ? { void: r.void } : {}), ...(r.edits && r.edits.length ? { edits: r.edits } : {}) });
  const depOfDay = (d) => deposits.get().rows.filter((r) => !r.void && day(r.at) === d);
  app.get('/api/desk/deposits', desk, (req, res) => {
    const today = day(now());
    const ok = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
    const from = ok(req.query.from) ? req.query.from : day(new Date(Date.now() - 30 * 86400e3).toISOString());
    const to = ok(req.query.to) ? req.query.to : today;
    const rows = deposits.get().rows.filter((r) => { const k = day(r.at); return k >= from && k <= to; }).reverse();
    const good = rows.filter((r) => !r.void);
    res.json({ from, to, today: money(depOfDay(today).reduce((n, r) => n + r.amount, 0)), total: money(good.reduce((n, r) => n + r.amount, 0)), count: good.length, rows: rows.slice(0, 400).map(depView) });
  });
  app.post('/api/desk/deposits', desk, json, async (req, res) => {
    const amount = money(req.body && req.body.amount);
    if (!(amount > 0 && amount <= 1e7) || !Number.isFinite(amount)) return bad(res, 'Type how much cash was given for the deposit.');
    const d = deposits.get();
    // A double tap is saved once.
    const twin = d.rows.find((r) => !r.void && r.amount === amount && r.by === who(req) && Date.now() - ms(r.at) < 20e3);
    if (twin) return res.json({ deposit: depView(twin) });
    const row = { id: 'd_' + crypto.randomBytes(5).toString('hex'), at: now(), amount, by: who(req), name: nameOf(req), ref: str(req.body.ref, 40), note: str(req.body.note, 120) };
    d.rows = [...d.rows, row].slice(-5000);
    await deposits.set(d);
    await deskLog({ kind: 'deposit', by: who(req), name: nameOf(req), text: `Deposit given to the collector${row.ref ? ` (receipt ${row.ref})` : ''}${row.note ? `: ${row.note}` : ''}`, amount });
    audit(who(req), 'deposit', `Rs ${amount}`);
    res.json({ deposit: depView(row) });
  });
  // Only the owner corrects or removes a deposit, with a reason; the old numbers stay in the log.
  app.post('/api/admin/deposits/:id', allow('admin'), json, async (req, res) => {
    const d = deposits.get();
    const row = d.rows.find((r) => r.id === req.params.id);
    if (!row || row.void) return res.sendStatus(404);
    const reason = str(req.body && req.body.reason, 120);
    if (!reason) return bad(res, 'Write why it is changed.');
    if (req.body.remove) {
      row.void = { at: now(), by: who(req), reason };
      await deposits.set(d);
      await deskLog({ kind: 'deposit', by: who(req), name: nameOf(req), text: `Deposit of ${rs(row.amount)} (${row.name}) removed: ${reason}`, amount: row.amount });
      audit(who(req), 'deposit-removed', `${row.id} ${reason}`);
      return res.json({ deposit: depView(row) });
    }
    const amount = money(req.body.amount);
    if (!(amount > 0 && amount <= 1e7) || !Number.isFinite(amount)) return bad(res, 'Type the right amount.');
    const ref = req.body.ref !== undefined ? str(req.body.ref, 40) : row.ref || ''; const wasRef = row.ref || '';
    row.edits = [...(row.edits || []), { at: now(), by: who(req), was: row.amount, ...(ref !== wasRef ? { wasRef } : {}), reason }];
    const was = row.amount;
    Object.assign(row, { amount, ref });
    await deposits.set(d);
    await deskLog({ kind: 'deposit', by: who(req), name: nameOf(req), text: `Deposit changed${was === amount ? '' : ` from ${rs(was)} to ${rs(amount)}`}${ref !== wasRef ? `${was === amount ? '' : ','} receipt ${ref || 'taken off'}` : ''}: ${reason}`, amount });
    audit(who(req), 'deposit-changed', `${row.id} ${was} -> ${amount}`);
    res.json({ deposit: depView(row) });
  });

  /* ---------- expenses (version 19): what staff spend for the cafe, in cash from the drawer or online ---------- */
  const expView = (r) => ({ id: r.id, at: r.at, day: day(r.at), amount: r.amount, what: r.what, method: r.method, name: r.name, note: r.note || '', ...(r.void ? { void: r.void } : {}), ...(r.edits && r.edits.length ? { edits: r.edits } : {}) });
  const expOfDay = (d) => expenses.get().rows.filter((r) => !r.void && day(r.at) === d);
  const expSum = (rows) => ({ cash: money(rows.filter((r) => r.method === 'cash').reduce((n, r) => n + r.amount, 0)), online: money(rows.filter((r) => r.method !== 'cash').reduce((n, r) => n + r.amount, 0)), count: rows.length });
  app.get('/api/desk/expenses', desk, (req, res) => {
    const today = day(now());
    const ok = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
    const from = ok(req.query.from) ? req.query.from : day(new Date(Date.now() - 30 * 86400e3).toISOString());
    const to = ok(req.query.to) ? req.query.to : today;
    const rows = expenses.get().rows.filter((r) => { const k = day(r.at); return k >= from && k <= to; }).reverse();
    res.json({ from, to, today: expSum(expOfDay(today)), total: expSum(rows.filter((r) => !r.void)), rows: rows.slice(0, 400).map(expView) });
  });
  app.post('/api/desk/expenses', desk, json, async (req, res) => {
    const amount = money(req.body && req.body.amount);
    const what = str(req.body && req.body.what, 120);
    const method = req.body && req.body.method === 'online' ? 'online' : req.body && req.body.method === 'cash' ? 'cash' : '';
    if (!(amount > 0 && amount <= 1e7) || !Number.isFinite(amount)) return bad(res, 'Type how much was spent.');
    if (!what) return bad(res, 'Write what it was for (milk, gas, a supplier…).');
    if (!method) return bad(res, 'Choose how it was paid: cash from the cafe, or online.');
    // Owner, 30 Nov 2026: staff enter what was bought with the cafe's cash; a purchase paid online (Fonepay, the bank) is entered by the owner only.
    if (method === 'online' && req.session.role !== 'admin') return res.status(403).json({ error: 'Only the owner adds a purchase that was paid online. Staff add what was paid with cash from the cafe.', code: 'owner' });
    const d = expenses.get();
    const twin = d.rows.find((r) => !r.void && r.amount === amount && r.what === what && r.by === who(req) && Date.now() - ms(r.at) < 20e3);
    if (twin) return res.json({ expense: expView(twin) });
    const row = { id: 'x_' + crypto.randomBytes(5).toString('hex'), at: now(), amount, what, method, by: who(req), name: nameOf(req), note: str(req.body.note, 120) };
    d.rows = [...d.rows, row].slice(-8000);
    await expenses.set(d);
    await deskLog({ kind: 'expense', by: who(req), name: nameOf(req), text: `${what} (${method === 'cash' ? 'cash from the cafe' : 'paid online'})${row.note ? `: ${row.note}` : ''}`, amount });
    audit(who(req), 'expense', `${method} Rs ${amount} ${what}`);
    res.json({ expense: expView(row) });
  });
  // Only the owner corrects or removes an expense, with a reason.
  app.post('/api/admin/expenses/:id', allow('admin'), json, async (req, res) => {
    const d = expenses.get();
    const row = d.rows.find((r) => r.id === req.params.id);
    if (!row || row.void) return res.sendStatus(404);
    const reason = str(req.body && req.body.reason, 120);
    if (!reason) return bad(res, 'Write why it is changed.');
    if (req.body.remove) {
      row.void = { at: now(), by: who(req), reason };
      await expenses.set(d);
      await deskLog({ kind: 'expense', by: who(req), name: nameOf(req), text: `Expense "${row.what}" of ${rs(row.amount)} (${row.name}) removed: ${reason}`, amount: row.amount });
      if (app.locals.expenseChanged) await app.locals.expenseChanged(row, reason); // a supplier bill that wrote it follows
      return res.json({ expense: expView(row) });
    }
    const amount = money(req.body.amount);
    if (!(amount > 0 && amount <= 1e7) || !Number.isFinite(amount)) return bad(res, 'Type the right amount.');
    // What it was for and how it was paid can be put right too (iPad); older pages send only the amount.
    const what = str(req.body.what, 120) || row.what;
    const method = ['cash', 'online'].includes(req.body.method) ? req.body.method : row.method;
    const was = row.amount; const old = { what: row.what, method: row.method };
    row.edits = [...(row.edits || []), { at: now(), by: who(req), was, ...(what !== old.what ? { wasWhat: old.what } : {}), ...(method !== old.method ? { wasMethod: old.method } : {}), reason }];
    Object.assign(row, { amount, what, method });
    await expenses.set(d);
    const changes = [was !== amount && `${rs(was)} to ${rs(amount)}`, what !== old.what && `now "${what}"`, method !== old.method && `now paid ${method}`].filter(Boolean).join(', ');
    await deskLog({ kind: 'expense', by: who(req), name: nameOf(req), text: `Expense "${old.what}" changed: ${changes || 'nothing'}: ${reason}`, amount });
    if (app.locals.expenseChanged) await app.locals.expenseChanged(row, reason);
    res.json({ expense: expView(row) });
  });

  /* ---------- money that never touches the drawer: paid online, it goes straight to the bank ---------- */
  function onlineOf(d) {
    const by = {}; const kinds = BILLS.SETUP().payments; const bills = BILLS.book.get().bills;
    const add = (name, amount) => { const k = { esewa: 'eSewa', fonepay: 'Fonepay' }[String(name).toLowerCase()] || name; by[k] = by[k] || { payment: k, total: 0, count: 0 }; by[k].total = money(by[k].total + amount); by[k].count += 1; };
    // Paid online and given back in cash: the money did reach the bank, and the drawer has less.
    const inBank = (b) => BILLS.counts(b) || Boolean(b.cancelled && !b.unpaid && b.cancelled.back && b.cancelled.back.how === 'cash');
    for (const b of bills) if (inBank(b) && BILLS.payDay(b) === d && !isCash(b.payment)) add(b.payment, b.total);
    // Website and app orders paid online that never got a counter bill.
    const billed = new Set(bills.filter((b) => BILLS.counts(b) && b.orderId).map((b) => b.orderId));
    for (const o of orders.get()) {
      if (!o.paid || billed.has(o.id) || (o.refund && o.refund.bill) || (o.refund && o.refund.how === 'refunded' && o.refund.way !== 'cash')) continue;
      const m = PAID.way(o);
      if (m && m !== 'cash' && day(PAID.paidAt(o)) === d) add(PAID.label(m, kinds), o.total);
    }
    // The tick covers the money that was there when it was made: when more came in later, only that part was seen.
    const seen = bankSeen.get();
    const look = (r) => { const v = seen[`${d}|${r.payment}`] || null; const more = v && v.total !== undefined && r.total - v.total >= 0.01; return Object.assign(r, { seen: more ? null : v }, more ? { before: v } : {}); };
    return Object.values(by).map(look).sort((a, b) => b.total - a.total);
  }
  app.get('/api/desk/bank', desk, (req, res) => { const d = /^\d{4}-\d{2}-\d{2}$/.test(req.query.day || '') ? req.query.day : day(now()); res.json({ day: d, rows: onlineOf(d) }); });
  app.post('/api/admin/bank-seen', allow('admin'), json, async (req, res) => {
    const d = str(req.body && req.body.day, 10);
    const payment = str(req.body && req.body.payment, 30);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !payment) return bad(res, 'Choose the day and the payment type.');
    const all = Object.assign({}, bankSeen.get());
    if (req.body.on === false) delete all[`${d}|${payment}`]; else {
      // What the page showed when she pressed it (an older page does not say: what is there now).
      const row = onlineOf(d).find((r) => r.payment === payment); const sent = Number(req.body.total);
      all[`${d}|${payment}`] = { at: now(), by: nameOf(req), ...(row ? { total: Number.isFinite(sent) && sent > 0 ? Math.min(sent, row.total) : row.total, count: row.count } : {}) };
    }
    // Old ticks are dropped after about two years.
    const keys = Object.keys(all).sort();
    for (const k of keys.slice(0, Math.max(0, keys.length - 3000))) delete all[k];
    await bankSeen.set(all);
    audit(who(req), 'bank-seen', `${d} ${payment} ${req.body.on === false ? 'off' : 'on'}`);
    res.json({ day: d, rows: onlineOf(d) });
  });

  /* ---------- what the counter still has to do today (cards on the staff app's home and the counter page) ---------- */
  const hhmm = (v, def) => (/^\d{2}:\d{2}$/.test(String(v || '')) ? v : def);
  const openAt = (d) => Date.parse(`${d}T${hhmm((content.get().brand || {}).open, '07:00')}:00+05:45`);
  // When that day's summary email goes out: SUMMARY_AT if set, otherwise an hour after closing time (owner 30 Nov: 8 PM
  // with closing at 7 PM; closing moved to 8 PM on 4 Dec, so the summary follows it to 9 PM).
  const summaryHHMM = () => {
    if (/^\d{2}:\d{2}$/.test(String(process.env.SUMMARY_AT || ''))) return process.env.SUMMARY_AT;
    const [h, m] = hhmm((content.get().brand || {}).close, '20:00').split(':').map(Number);
    return `${String(Math.min(h + 1, 23)).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  };
  const summaryAt = (d) => Date.parse(`${d}T${summaryHHMM()}:00+05:45`);
  /* ---------- version 20: cash handed to the owner ---------- */
  // At the end of the day staff keep some change in the cafe and give the rest of the cash to the owner (owner, 30 Nov
  // 2026). Staff type the amount (it is not a fixed number); the owner's phone gets a notice and she taps "Received",
  // or says what she really got. Only the owner changes or removes an entry, with a reason.
  const handView = (r) => ({ id: r.id, at: r.at, day: day(r.at), amount: r.amount, name: r.name, note: r.note || '', got: r.got || null, ...(r.void ? { void: r.void } : {}), ...(r.edits && r.edits.length ? { edits: r.edits } : {}) });
  const handOfDay = (d) => handovers.get().rows.filter((r) => !r.void && day(r.at) === d);
  const handWaiting = () => handovers.get().rows.filter((r) => !r.void && !r.got).slice(-20);
  // What is left in the cafe now: the drawer's "should hold" while it is open, else last night's count less what left after it.
  const leftNow = () => { const o = openSession(); if (o) return expected(o).expected; const c = carry(); return c ? c.expected : null; };
  app.get('/api/desk/handovers', desk, (req, res) => {
    const today = day(now());
    const ok = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
    const from = ok(req.query.from) ? req.query.from : day(new Date(Date.now() - 30 * 86400e3).toISOString());
    const to = ok(req.query.to) ? req.query.to : today;
    const rows = handovers.get().rows.filter((r) => { const k = day(r.at); return k >= from && k <= to; }).reverse();
    const good = rows.filter((r) => !r.void);
    res.json({ from, to, today: money(handOfDay(today).reduce((n, r) => n + r.amount, 0)), total: money(good.reduce((n, r) => n + r.amount, 0)), count: good.length, waiting: handWaiting().length, left: leftNow(), rows: rows.slice(0, 400).map(handView) });
  });
  app.post('/api/desk/handovers', desk, json, async (req, res) => {
    const amount = money(req.body && req.body.amount);
    if (!(amount > 0 && amount <= 1e7) || !Number.isFinite(amount)) return bad(res, 'Type how much cash was given to the owner.');
    const d = handovers.get();
    const twin = d.rows.find((r) => !r.void && r.amount === amount && r.by === who(req) && Date.now() - ms(r.at) < 20e3); // a double tap is saved once
    if (twin) return res.json({ handover: handView(twin), left: leftNow() });
    const row = { id: 'h_' + crypto.randomBytes(5).toString('hex'), at: now(), amount, by: who(req), name: nameOf(req), note: str(req.body.note, 120) };
    // The owner entering it herself has the money in her hand: no second step.
    if (req.session && req.session.role === 'admin') row.got = { at: row.at, by: nameOf(req), amount };
    d.rows = [...d.rows, row].slice(-5000);
    await handovers.set(d);
    await deskLog({ kind: 'handover', by: who(req), name: nameOf(req), text: `Cash handed to the owner${row.note ? `: ${row.note}` : ''}${row.got ? ' (entered by the owner)' : ''}`, amount });
    audit(who(req), 'handover', `Rs ${amount}`);
    const left = leftNow();
    if (!row.got && ALERTS()) ALERTS().owner(`${row.name} handed you ${rs(amount)}`, `Tap "Received" in the app when you have the cash.${left != null ? ` Change left in the cafe: ${rs(left)}.` : ''}`, { kind: 'handover', id: row.id });
    res.json({ handover: handView(row), left });
  });
  // The owner has the cash: "Received" (or the amount she really got, when it is different).
  app.post('/api/admin/handovers/:id/received', allow('admin'), json, async (req, res) => {
    const d = handovers.get();
    const row = d.rows.find((r) => r.id === req.params.id);
    if (!row || row.void) return res.status(404).json({ error: 'That entry was not found.' });
    const given = req.body && req.body.amount != null && req.body.amount !== '' ? money(req.body.amount) : row.amount;
    if (row.got && Math.abs(row.got.amount - given) >= 0.01) return res.status(409).json({ error: `${row.got.by} has already written ${rs(row.got.amount)} for this.`, code: 'moved' });
    if (row.got) return res.json({ handover: handView(row) });
    if (!(given >= 0 && given <= 1e7) || !Number.isFinite(given)) return bad(res, 'Type how much cash you received.');
    row.got = { at: now(), by: nameOf(req), amount: given };
    await handovers.set(d);
    const diff = money(given - row.amount);
    if (Math.abs(diff) >= 1) {
      const text = `Cash handed to the owner: ${row.name} entered ${rs(row.amount)}, the owner received ${rs(given)} (${diff > 0 ? 'more' : 'LESS'} by ${rs(Math.abs(diff))})`;
      await deskLog({ kind: 'handover', by: who(req), name: nameOf(req), text, amount: Math.abs(diff) });
      if (ALERTS()) ALERTS().owner('Cash handed over does not match', text, { kind: 'handover', id: row.id });
    } else await deskLog({ kind: 'handover', by: who(req), name: nameOf(req), text: `The owner received the cash handed over by ${row.name}`, amount: given });
    audit(who(req), 'handover-received', `${row.id} ${given}`);
    if (ALERTS()) ALERTS().staff('The owner has the cash', `${rs(given)} handed over by ${row.name}: received.`, { kind: 'handover', id: row.id, channel: 'orders' });
    res.json({ handover: handView(row) });
  });
  app.post('/api/admin/handovers/:id', allow('admin'), json, async (req, res) => {
    const d = handovers.get();
    const row = d.rows.find((r) => r.id === req.params.id);
    if (!row || row.void) return res.status(404).json({ error: 'That entry was not found.' });
    const reason = str(req.body && req.body.reason, 160);
    if (!reason) return bad(res, 'Write why it is changed.');
    if (req.body.remove) {
      row.void = { at: now(), by: nameOf(req), reason };
      await handovers.set(d);
      await deskLog({ kind: 'handover', by: who(req), name: nameOf(req), text: `Cash handed to the owner, ${rs(row.amount)} (${row.name}), removed: ${reason}`, amount: row.amount });
      audit(who(req), 'handover-removed', `${row.id} ${reason}`);
      return res.json({ handover: handView(row) });
    }
    const amount = money(req.body.amount);
    // got: true = only what she really received is corrected (the iPad); the amount written at the counter stays beside it.
    const onlyGot = req.body.got === true && row.got;
    if (!((amount > 0 || (onlyGot && amount === 0)) && amount <= 1e7) || !Number.isFinite(amount)) return bad(res, 'Type the right amount.');
    const was = onlyGot ? row.got.amount : row.amount;
    row.edits = [...(row.edits || []), { at: now(), by: nameOf(req), was, ...(onlyGot ? { got: true } : {}), reason }];
    if (!onlyGot) row.amount = amount;
    if (row.got) row.got.amount = amount;
    await handovers.set(d);
    await deskLog({ kind: 'handover', by: who(req), name: nameOf(req), text: `Cash handed to the owner changed from ${rs(was)} to ${rs(amount)}: ${reason}`, amount });
    audit(who(req), 'handover-changed', `${row.id} ${was} -> ${amount}`);
    res.json({ handover: handView(row) });
  });

  const closeAt = (d) => Date.parse(`${d}T${hhmm((content.get().brand || {}).close, '20:00')}:00+05:45`);
  function duties() {
    const today = day(now());
    const t = Date.now();
    const o = openSession();
    const openedToday = cash.get().sessions.some((s) => day(s.openedAt) === today);
    const dep = depOfDay(today);
    return {
      day: today,
      // "Count the morning cash" from opening time until it is done; "count the evening cash" from closing time.
      openCash: !o && !openedToday && t >= openAt(today) && t < closeAt(today),
      staleCash: Boolean(o && day(o.openedAt) < today),
      closeCash: Boolean(o && day(o.openedAt) === today && t >= closeAt(today)),
      drawerOpen: Boolean(o),
      deposit: { today: money(dep.reduce((n, r) => n + r.amount, 0)), count: dep.length },
      expense: expSum(expOfDay(today)),
      // Version 20: cash handed to the owner today, and the entries still waiting for her "Received".
      handover: { today: money(handOfDay(today).reduce((n, r) => n + r.amount, 0)), count: handOfDay(today).length, waiting: handWaiting().map(handView) },
    };
  }
  app.get('/api/desk/duties', desk, (req, res) => res.json(Object.assign(duties(), { unread: ALERTS() ? ALERTS().unreadOf(req) : 0 })));

  /* ---------- cancelling a website or app order, with a reason ---------- */
  const REASONS = { noanswer: 'Customer did not answer', asked: 'Customer asked', nostock: 'Item not available', other: 'Other' };
  app.post('/api/desk/orders/:id/cancel', desk, json, async (req, res) => {
    const list = orders.get();
    const o = list.find((v) => v.id === req.params.id);
    if (!o) return res.sendStatus(404);
    if (o.status === 'cancelled') return res.json(o);
    const key = REASONS[req.body && req.body.reason] ? req.body.reason : '';
    const note = str(req.body && req.body.note, 120);
    if (!key || (key === 'other' && !note)) return bad(res, key === 'other' ? 'Write the reason.' : 'Choose why the order is cancelled.');
    // Money was taken: only the owner cancels, because it has to be given back.
    if (o.paid && req.session.role !== 'admin') return res.status(403).json({ error: 'This order is already paid. Only the owner can cancel it, because the money has to be returned.', code: 'owner' });
    const before = o.status;
    const text = key === 'other' ? note : REASONS[key] + (note ? ` (${note})` : '');
    o.status = 'cancelled';
    o.cancelledBy = 'staff';
    o.cancelReason = text;
    o.updatedAt = now(); o.updatedBy = who(req);
    (o.log = Array.isArray(o.log) ? o.log : []).push({ at: o.updatedAt, by: who(req), what: `Cancelled: ${text}` });
    if (o.paid && x.needRefund) x.needRefund(o, text); // version 17: "Refund needed" until Refunded or Kept as points
    await x.onStatusChange(o, before, who(req));
    await orders.set(orders.get());
    // Counted things go back when it was not made yet.
    if (['pending', 'acknowledged'].includes(before)) await BILLS.returnStock((o.lines || []).map((l) => ({ key: `${l.itemId}|${l.label || ''}`, qty: l.qty }))).catch(() => {});
    await deskLog({ kind: 'cancel', by: who(req), name: nameOf(req), text: `Order ${o.id} cancelled: ${text}`, amount: o.total });
    audit(who(req), 'order-cancelled', `${o.id} ${text}`);
    if (DELIV.smsNote) DELIV.smsNote(o, 'cancelled');
    DELIV.push(DELIV.customerTokens(o), `Order ${o.id} was cancelled`, `${text}. Please call the cafe if you have a question.`, { kind: 'status', id: o.id, channel: 'orders' });
    if (o.driver) DELIV.push(DELIV.driverTokens(o.driver.id), `${o.id} CANCELLED`, 'Do not come for it.', { kind: 'delivery', id: o.id, channel: 'alarm' });
    res.json(o);
  });

  /* ---------- the day's summary ---------- */
  function summary(d) {
    const bills = BILLS.book.get().bills.filter((b) => BILLS.payDay(b) === d || day(b.at) === d);
    const good = bills.filter((b) => BILLS.counts(b) && BILLS.payDay(b) === d);
    const waitingBills = BILLS.book.get().bills.filter((b) => b.unpaid && !b.cancelled);
    const sum = { bills: good.length, total: 0, cash: 0, online: 0, discount: 0, deliveryFees: 0, byPayment: {}, byType: { dinein: 0, pickup: 0, delivery: 0 }, discounts: [], cancelled: bills.filter((b) => b.cancelled && day(b.at) === d).length };
    const by = {};
    const sold = new Map(); // version 2.0: best sellers of the day (bills, and online orders that have no bill)
    const typeOf = (bl) => { if (bl.delivery) return 'delivery'; const o = bl.orderId && orders.get().find((v) => v.id === bl.orderId); return o ? o.type : bl.table ? 'dinein' : 'pickup'; };
    // The delivery charge is not something sold: it never shows among the best sellers (version 2.0.1).
    const addSold = (name, qty) => { const k = String(name || '').trim(); if (k && k !== 'Delivery charge') sold.set(k, (sold.get(k) || 0) + (Number(qty) || 0)); };
    for (const b of good) {
      sum.total = money(sum.total + b.total);
      if (isCash(b.payment)) sum.cash = money(sum.cash + b.total); else sum.online = money(sum.online + b.total);
      const pay = String(b.payment || 'Other');
      sum.byPayment[pay] = money((sum.byPayment[pay] || 0) + b.total);
      const ty = typeOf(b) === 'delivery' ? 'delivery' : typeOf(b) === 'pickup' ? 'pickup' : 'dinein';
      sum.byType[ty] += 1;
      (b.lines || []).forEach((l) => addSold(l.name, l.qty));
      sum.discount = money(sum.discount + ((b.discount && b.discount.amount) || 0));
      // Version 25: every discount with its name, for the 8 PM email.
      if (b.discount && b.discount.amount > 0) sum.discounts.push({ no: b.no, amount: b.discount.amount, reason: b.discount.reason || '', percent: b.discount.kind === 'percent' ? b.discount.value : 0, by: b.byName || String(b.by || '').replace(/^staff:/, '') || 'Owner' });
      // Version 2.0.1: delivery fees as their own number (they are inside the total, not item sales).
      if (BILLS.feeOfBill) sum.deliveryFees = money(sum.deliveryFees + BILLS.feeOfBill(b));
      const n = b.byName || String(b.by || '').replace(/^staff:/, '') || 'Owner';
      by[n] = by[n] || { name: n, bills: 0, total: 0 };
      by[n].bills += 1; by[n].total = money(by[n].total + b.total);
    }
    const online = orders.get().filter((o) => day(o.createdAt) === d);
    online.filter((o) => o.status === 'done' && !o.billNo).forEach((o) => (o.lines || []).forEach((l) => addSold(l.name, l.qty)));
    // Paid website and app orders of the day that have no bill: sold, but not in the bills' total.
    const noBill = PAID.alone(orders.get(), BILLS.book.get().bills, BILLS.counts).filter((o) => o.paid && day(PAID.saleAt(o)) === d);
    sum.noBill = { count: noBill.length, total: money(noBill.reduce((n, o) => n + o.total, 0)) };
    const best = [...sold.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, qty]) => ({ name, qty }));
    const st = BILLS.SETUP().stock || {};
    const names = new Map();
    (content.get().menu.categories || []).forEach((g) => (g.items || []).forEach((it) => (it.prices || []).forEach((p) => names.set(`${it.id}|${p.label || ''}`, it.name + (p.label ? ` (${p.label})` : '')))));
    (BILLS.SETUP().items || []).forEach((it) => names.set(`${it.id}|`, it.name));
    const low = Number(BILLS.SETUP().lowStock);
    const stock = Object.entries(st).filter(([k, v]) => v <= low && names.has(k)).map(([k, v]) => ({ name: names.get(k), left: v })).sort((a, b) => a.left - b.left);
    return {
      day: d, sum, best, byStaff: Object.values(by).sort((a, b) => b.total - a.total),
      waiting: waitingBills.map((b) => ({ no: b.no, total: b.total, payWhen: b.payWhen, orderId: b.orderId, table: b.table, name: b.customer.name })),
      orders: { count: online.length, done: online.filter((o) => o.status === 'done').length, cancelled: online.filter((o) => o.status === 'cancelled').length, total: money(online.filter((o) => o.status !== 'cancelled').reduce((n, o) => n + o.total, 0)) },
      log: log.get().rows.filter((r) => day(r.at) === d).reverse(),
      stock,
      // A drawer still open since an earlier day: that day's page counts only up to its midnight, not today's bills.
      cash: cash.get().sessions.filter((s) => day(s.openedAt) === d).map((s) => (!s.closedAt && d < day(now()) ? Object.assign({}, s, expected(s, new Date(Date.parse(`${d}T23:59:59.999+05:45`)).toISOString())) : view(s))).map((s) => (s && s.closedAt && BILLS.book.get().bills.some((b) => b.cancelled && !b.unpaid && isCash(b.payment) && !byRider(b) && ms(b.cancelled.at) > ms(s.closedAt) && ms(b.paidAt || b.at) >= ms(s.openedAt) && ms(b.paidAt || b.at) <= ms(s.closedAt)) ? Object.assign({}, s, { billsChanged: true }) : s)),
      deposits: depOfDay(d).map(depView),
      expenses: expOfDay(d).map(expView),
      handovers: handOfDay(d).map(handView),
      back: backOf(d, d),
      // Handed over the evening before, after that day's 8 PM summary had gone out.
      handLate: handOfDay(day(new Date(Date.parse(`${d}T12:00:00+05:45`) - 86400e3).toISOString())).filter((r) => ms(r.at) >= summaryAt(day(r.at))).map(handView),
      left: d === day(now()) ? leftNow() : null,
      online: onlineOf(d),
    };
  }
  app.get('/api/desk/summary', desk, (req, res) => res.json(summary(/^\d{4}-\d{2}-\d{2}$/.test(req.query.day || '') ? req.query.day : day(now()))));
  const discountName = (v) => `${v.reason || 'No reason written'}${v.percent ? ` (${v.percent}%)` : ''}`;
  function summaryText(s) {
    const lines = [`Pick Me Cafe: ${s.day}`, '', `Bills: ${s.sum.bills}, total ${rs(s.sum.total)}`, `Cash ${rs(s.sum.cash)} · Online ${rs(s.sum.online)}${s.sum.discount ? ` · Discounts ${rs(s.sum.discount)}` : ''}`, ...(s.sum.deliveryFees ? [`Delivery fees (inside the total): ${rs(s.sum.deliveryFees)}`] : []), ...(s.sum.noBill.count ? [`Paid orders without a bill (not in the total above): ${s.sum.noBill.count}, ${rs(s.sum.noBill.total)}`] : []), `Website and app orders: ${s.orders.count} (${s.orders.done} done, ${s.orders.cancelled} cancelled), ${rs(s.orders.total)}`];
    // Version 18: the day's cash match, the deposit, and the online money that went straight to the bank.
    const dep = (s.deposits || []).reduce((n, r) => n + r.amount, 0);
    lines.push('', 'CASH MATCH');
    if (!s.cash.length) lines.push('  The cash drawer was NOT opened today: the morning cash was not counted, so the cash cannot be matched.');
    for (const c of s.cash) {
      lines.push(`  Morning cash (${c.openedBy || 'staff'}): ${rs(c.float)}${c.carry && Math.abs(c.carry.diff) >= 1 ? `  [last night left ${rs(c.carry.expected)}: ${c.carry.diff > 0 ? 'over' : 'SHORT'} by ${rs(Math.abs(c.carry.diff))}]` : ''}`,
        `  + Cash bills: ${rs(c.sales)}`, ...(c.drivers ? [`  + Cash from the rider: ${rs(c.drivers)}`] : []), `  - Cash taken out (purchases etc.): ${rs(c.out - (c.given || 0))}`, ...(c.given ? [`  - Given back to customers: ${rs(c.given)}`] : []), `  - Deposit to the community bank: ${rs(c.deposit || 0)}`, ...(c.handed ? [`  - Handed to the owner: ${rs(c.handed)}`] : []), `  = Should be in the cafe: ${rs(c.expected)}`,
        c.closedAt ? `  Evening cash counted (${c.closedBy || 'staff'}): ${rs(c.counted)}  ->  ${c.diff === 0 ? 'MATCHES' : c.diff > 0 ? `OVER by ${rs(c.diff)}` : `SHORT by ${rs(-c.diff)}`}` : '  Evening cash: NOT COUNTED YET (the drawer is still open)');
    }
    lines.push('', dep || (s.deposits || []).length ? `Deposit to the community bank: ${rs(dep)}` : 'Deposit to the community bank: NOT ENTERED today', ...(s.deposits || []).map((r) => `  ${rs(r.amount)} by ${r.name}${r.ref ? `, receipt ${r.ref}` : ''}${r.note ? ` (${r.note})` : ''}`));
    // Version 20: cash handed to the owner, and the change that stays in the cafe.
    const hand = s.handovers || [];
    const handLine = (r) => `  ${rs(r.amount)} by ${r.name}${r.note ? ` (${r.note})` : ''} · ${r.got ? (Math.abs(r.got.amount - r.amount) >= 1 ? `the owner received ${rs(r.got.amount)}: DOES NOT MATCH` : `received by ${r.got.by}`) : 'WAITING for the owner to confirm'}`;
    lines.push('', hand.length ? `Handed to the owner: ${rs(hand.reduce((n, r) => n + r.amount, 0))}` : 'Handed to the owner: nothing entered today', ...hand.map(handLine));
    if ((s.handLate || []).length) lines.push(`Handed over after yesterday's summary: ${rs(s.handLate.reduce((n, r) => n + r.amount, 0))}`, ...s.handLate.map(handLine));
    if (s.left != null) lines.push(`Change left in the cafe: ${rs(s.left)}`);
    if ((s.expenses || []).length) { const e = expSum(s.expenses); lines.push('', `Expenses: ${rs(e.cash + e.online)} (cash from the cafe ${rs(e.cash)}, paid online ${rs(e.online)})`, ...s.expenses.map((r) => `  ${rs(r.amount)} ${r.what} · ${r.method === 'cash' ? 'cash' : 'online'} · ${r.name}${r.note ? ` (${r.note})` : ''}`)); } else lines.push('', 'Expenses: none entered today');
    if ((s.online || []).length) lines.push('', 'Paid online (goes straight to the bank, not in the drawer):', ...s.online.map((r) => `  ${r.payment}: ${rs(r.total)} in ${r.count} payment${r.count === 1 ? '' : 's'}${r.seen ? ` · seen in the bank by ${r.seen.by}` : r.before ? ` · ${rs(r.before.total)} seen in the bank, ${rs(r.total - r.before.total)} new` : ' · not yet checked in the bank'}`));
    if ((s.waiting || []).length) lines.push('', `Bills waiting for payment: ${s.waiting.length}, ${rs(s.waiting.reduce((n, b) => n + b.total, 0))}`, ...s.waiting.map((b) => `  ${b.no} ${rs(b.total)} ${b.payWhen === 'delivery' ? 'on delivery' : b.payWhen === 'counter' ? `at the counter${b.table ? ` (table ${b.table})` : ''}` : 'at pickup'}${b.name ? ` (${b.name})` : ''}`));
    if ((s.sum.discounts || []).length) lines.push('', `Discounts given: ${rs(s.sum.discount)}`, ...s.sum.discounts.map((v) => `  ${rs(v.amount)} ${discountName(v)} · ${v.no} · ${v.by}`));
    if (s.byStaff.length) lines.push('', 'By staff:', ...s.byStaff.map((b) => `  ${b.name}: ${b.bills} bills, ${rs(b.total)}`));
    const kinds = { cancel: 'Cancelled', refund: 'Money given back or kept as points', remove: 'Taken off an order', discount: 'Discounts (when they were entered)', payout: 'Cash taken out', expense: 'Expenses (who entered or changed them)', deposit: 'Deposits', handover: 'Cash handed to the owner', cash: 'Cash count', stock: 'Stock changed by staff' };
    for (const [k, title] of Object.entries(kinds)) { const rows = s.log.filter((r) => r.kind === k); if (rows.length) lines.push('', `${title}:`, ...rows.map((r) => `  ${r.name || ''}: ${r.text}${r.amount ? ` (${rs(r.amount)})` : ''}`)); }
    if (s.stock.length) lines.push('', 'Stock that ran out or is low:', ...s.stock.map((v) => `  ${v.name}: ${v.left} left`));
    return lines.join('\n');
  }
  // Version 2.0: the same day as cards (the 8 PM email). Plain HTML with inline styles (mail apps ignore style sheets).
  function summaryHtml(s) {
    const e = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const card = (title, inner) => `<div style="background:#fff;border-radius:14px;padding:14px 16px;margin:0 0 10px"><div style="font-size:12px;color:#7a6650;margin-bottom:6px">${e(title)}</div>${inner}</div>`;
    const row = (a, b, c) => `<tr><td style="padding:3px 0;font-size:14px;color:${c || '#2b2119'}">${a}</td><td style="padding:3px 0;font-size:14px;text-align:right;color:${c || '#2b2119'}">${b}</td></tr>`;
    const tbl = (rows) => `<table style="width:100%;border-collapse:collapse">${rows.join('')}</table>`;
    const pills = (pairs) => `<table style="width:100%;border-collapse:separate;border-spacing:4px 0"><tr>${pairs.map(([k, v]) => `<td style="background:#f6f0e4;border-radius:8px;padding:6px 8px;font-size:11px;color:#7a6650"><b style="display:block;font-size:15px;color:#2b2119">${e(v)}</b>${e(k)}</td>`).join('')}</tr></table>`;
    const out = [];
    out.push(card('Sales', `<div style="font-size:28px;font-weight:bold;color:#2b2119">${e(rs(s.sum.total))}</div><div style="font-size:12px;color:#7a6650;margin:2px 0 8px">${s.sum.bills} bills${s.sum.discount ? ` · discounts ${e(rs(s.sum.discount))}` : ''}${s.sum.deliveryFees ? ` · delivery fees ${e(rs(s.sum.deliveryFees))}` : ''}${s.sum.cancelled ? ` · ${s.sum.cancelled} cancelled` : ''}${s.sum.noBill.count ? `<br>Paid orders without a bill, not in this figure: ${s.sum.noBill.count}, ${e(rs(s.sum.noBill.total))}` : ''}</div>${pills(Object.entries(s.sum.byPayment || {}).map(([k, v]) => [k, money(v).toLocaleString('en-IN')]))}<div style="height:6px"></div>${pills([['Dine-in', s.sum.byType.dinein], ['Pickup', s.sum.byType.pickup], ['Delivery', s.sum.byType.delivery]])}`));
    const c = (s.cash || [])[s.cash.length - 1];
    out.push(card('Cash match', !c ? '<div style="color:#a32d2d;font-size:14px">The drawer was not opened: the cash cannot be matched.</div>' : tbl([row('Should be in the drawer', e(rs(c.expected))), row('Counted', c.closedAt ? e(rs(c.counted)) : 'not counted yet', c.closedAt ? '' : '#a32d2d'), ...(c.closedAt ? [row(c.diff === 0 ? '&#10003; Matches' : c.diff > 0 ? `Over by ${e(rs(c.diff))}` : `SHORT by ${e(rs(-c.diff))}`, e(`${c.closedBy || ''}`), Math.abs(c.diff) >= 1 ? '#a32d2d' : '#3b6d11')] : [])])));
    const ex = expSum(s.expenses || []);
    const dep = (s.deposits || []).reduce((n, r) => n + r.amount, 0);
    const hand = (s.handovers || []);
    out.push(card('Money out', tbl([row('Expenses', e(rs(ex.cash + ex.online))), row('Deposit', dep ? e(rs(dep)) : 'not entered', dep ? '' : '#a32d2d'), row(`Given to the owner${hand.length && hand.every((r) => r.got) ? ' &#10003;' : ''}`, e(rs(hand.reduce((n, r) => n + r.amount, 0)))), ...(s.left != null ? [row('Change left in the cafe', e(rs(s.left)))] : [])])));
    if ((s.online || []).length) out.push(card('Paid online (straight to the bank)', tbl(s.online.map((r) => row(`${e(r.payment)}${r.seen ? ' &#10003;' : ''}`, e(rs(r.total)))))));
    if ((s.sum.discounts || []).length) out.push(card('Discounts given', tbl(s.sum.discounts.map((v) => row(`${e(discountName(v))}<br><span style="font-size:12px;color:#7a6650">${e(v.no)} · ${e(v.by)}</span>`, e(rs(v.amount)))))));
    if ((s.best || []).length) out.push(card('Best sellers', tbl(s.best.map((b) => row(e(b.name), b.qty)))));
    const look = [...s.log.filter((r) => r.kind === 'cancel').map((r) => row(e(r.text), e(r.name || ''), '#a32d2d')), ...(s.stock || []).map((v) => row(e(v.name), `${v.left} left`)), ...((s.waiting || []).length ? [row(`${s.waiting.length} bills waiting for payment`, e(rs(s.waiting.reduce((n, b) => n + b.total, 0))))] : [])];
    if (look.length) out.push(card('To look at', tbl(look)));
    return `<div style="background:#f6f0e4;padding:16px;font-family:Arial,Helvetica,sans-serif"><div style="max-width:460px;margin:0 auto"><div style="font-size:20px;font-weight:bold;color:#2b2119;margin:0 0 12px">Pick Me Cafe · ${e(s.day)}</div>${out.join('')}<div style="font-size:11px;color:#7a6650">Every detail is in the staff app: Billing &gt; Bills and Cash.</div></div></div>`;
  }
  app.get('/api/desk/summary.html', desk, (req, res) => res.type('html').send(summaryHtml(summary(/^\d{4}-\d{2}-\d{2}$/.test(req.query.day || '') ? req.query.day : day(now())))));
  app.get('/api/desk/summary.txt', desk, (req, res) => res.type('text/plain').send(summaryText(summary(/^\d{4}-\d{2}-\d{2}$/.test(req.query.day || '') ? req.query.day : day(now())))));

  /* ---------- profile photos ---------- */
  app.post('/api/desk/me/photo', team, rawImage, async (req, res) => {
    const ext = sniffImage(req.body, false);
    if (!ext) return bad(res, 'Please choose a JPG or PNG photo.');
    const file = `${crypto.randomBytes(10).toString('hex')}.${ext}`;
    await fs.promises.writeFile(path.join(UPLOADS, file), req.body);
    const a = auth.get();
    const url = `/uploads/${file}`;
    if (req.session.staff) { const st = a.staff.find((v) => v.id === req.session.staff.id); if (st) st.photo = url; } else if (req.session.owner) { const o = (a.owners || []).find((v) => v.id === req.session.owner.id); if (o) o.photo = url; } else a.ownerPhoto = url;
    await auth.set(a);
    res.json({ photo: url });
  });
  app.delete('/api/desk/me/photo', team, async (req, res) => {
    const a = auth.get();
    if (req.session.staff) { const st = a.staff.find((v) => v.id === req.session.staff.id); if (st) delete st.photo; } else if (req.session.owner) { const o = (a.owners || []).find((v) => v.id === req.session.owner.id); if (o) delete o.photo; } else delete a.ownerPhoto;
    await auth.set(a);
    res.json({ photo: '' });
  });
  const photoOf = (s) => (s ? (s.staff ? s.staff.photo || '' : s.owner ? (((auth.get().owners || []).find((v) => v.id === s.owner.id) || {}).photo || '') : auth.get().ownerPhoto || '') : '');

  /* ---------- the clock: takeaways for later, the owner's evening email ---------- */
  async function tick() {
    const t = Date.now();
    const list = BILLS.tabs.get();
    let changed = false;
    for (const tab of list) {
      if (tab.kind !== 'later' || !tab.schedule || tab.rang) continue;
      const due = Date.parse(`${tab.schedule.date}T${tab.schedule.time}:00+05:45`);
      if (due - t < 20 * 60e3 && due - t > -60 * 60e3) {
        tab.rang = now(); changed = true;
        DELIV.push(DELIV.staffTokens(), `Takeaway at ${tab.schedule.time}: ${tab.name || tab.title}`, `${tab.lines.map((l) => `${l.qty}× ${l.name}`).join(', ').slice(0, 120)}. Get it ready.`, { kind: 'tab', id: tab.id, channel: 'alarm' });
      }
    }
    if (changed) await BILLS.tabs.set(list);
    // The daily summary by email an hour after closing, Nepal time (owner, 30 Nov 2026), every day, once. SUMMARY_AT can move it.
    const today = day(now());
    const at = summaryAt(today);
    const d = log.get();
    if (t >= at && t < at + 3 * 3600e3 && d.summaryDay !== today) {
      d.summaryDay = today;
      await log.set(d);
      const s = summary(today);
      ownerEmail(`Pick Me Cafe ${today}: ${rs(s.sum.total)} in ${s.sum.bills} bills`, summaryText(s), summaryHtml(s));
    }
    await remind(t, today);
    await workingClock(t, today);
    await staleTabs(t);
  }
  // Build of 9 Dec 2026 (owner: "make all staff working automatically at 7 am and not working automatically at 8 pm";
  // "staff won't be able to switch off"; riders the same; the owner's logins may switch off). Replaces the 1 Dec rule
  // (everyone off at closing or at the evening count, only the cafe phone on at opening). At opening time every staff
  // and rider phone is switched on (and the rider's "on leave" cleared); at closing time every one is switched off.
  // In between, staff and rider phones cannot be switched off (`lockedOn`); after closing anyone may switch on by hand.
  // Billing set-up `autoHours` (default on) turns all of this off again.
  const autoHours = () => BILLS.SETUP().autoHours !== false;
  const inHours = (t = Date.now()) => { const today = day(new Date(t).toISOString()); return t >= openAt(today) && t < closeAt(today); };
  const lockedOn = (s) => Boolean(s && s.staff && autoHours() && inHours());
  async function workingClock(t, today) {
    if (!autoHours()) return;
    const d = log.get();
    const w = d.working && d.working.day === today ? d.working : { day: today };
    const was = JSON.stringify(w);
    const team = (r) => r.kind === 'staff' || r.kind === 'driver';
    // `allOn` (not the old `on`, which the 1 Dec rule set for the cafe phone only): the first day after this build
    // goes live, every phone is switched on at once even though the old rule already ran that morning.
    if (!w.allOn && t >= openAt(today) && t < closeAt(today)) {
      w.allOn = now();
      const list = DELIV.tokens.get();
      let n = 0;
      list.forEach((r) => { if (team(r) && r.off) { r.off = false; delete r.autoOff; n += 1; } });
      if (n) await DELIV.tokens.set(list);
      if (x.riderBack) await Promise.resolve(x.riderBack()).catch((e) => console.error('Rider back on duty:', e.message));
      console.log(`Working hours: ${n} phone(s) switched on at opening time`);
    }
    if (!w.off && t >= closeAt(today)) {
      w.off = now();
      const list = DELIV.tokens.get();
      let n = 0;
      list.forEach((r) => { if (team(r) && !r.off) { r.off = true; r.autoOff = w.off; n += 1; } });
      if (n) await DELIV.tokens.set(list);
      console.log(`Working hours: ${n} phone(s) switched off at closing time`);
    }
    if (JSON.stringify(w) !== was) { d.working = w; await log.set(d); }
  }
  // Version 2.0: a cafe order (table, takeaway, takeaway for later) still open 3 hours after it was taken leaves the
  // counter's open list (it stays in Billing > Orders, marked) and the person who opened it is asked to close it.
  const STALE_MS = 3 * 3600e3;
  const staleStart = (tab) => (tab.kind === 'later' && tab.schedule ? Date.parse(`${tab.schedule.date}T${tab.schedule.time}:00+05:45`) : ms(tab.openedAt || tab.at));
  const isStale = (tab) => Boolean(tab && (tab.lines || []).length && Date.now() - staleStart(tab) > STALE_MS);
  function staffIdOf(by) {
    const m = /^(?:staff|driver):(.+)$/.exec(String(by || ''));
    if (!m) return 'owner';
    const s = (auth.get().staff || []).find((v) => v.username === m[1]);
    return s ? s.id : '';
  }
  async function staleTabs(t) {
    const list = BILLS.tabs.get();
    let changed = false;
    for (const tab of list) {
      if (tab.stale || !isStale(tab) || (tab.kind === 'later' && tab.paid)) continue;
      tab.stale = now(); changed = true;
      const id = staffIdOf(tab.by);
      const hm = new Date(staleStart(tab) + NP_OFFSET).toISOString().slice(11, 16).split(':').map(Number);
      const when = `${((hm[0] + 11) % 12) + 1}:${String(hm[1]).padStart(2, '0')} ${hm[0] < 12 ? 'AM' : 'PM'}`;
      const what = tab.kind === 'table' && tab.table ? `Table ${tab.table}'s order` : `${tab.title || 'An order'}`;
      const title = `${what} from ${when} is still open`;
      const body = 'Please close it or sort it out in Billing > Orders.';
      if (ALERTS()) ALERTS().note({ kind: 'tab', title, body, ref: tab.id, to: id || 'owner' });
      const to = DELIV.tokens.get().filter((r) => r.kind === 'staff' && r.staffId === (id || 'owner'));
      if (to.length) DELIV.push(to, title, body, { kind: 'tab', id: tab.id, channel: 'orders' });
    }
    if (changed) await BILLS.tabs.set(list);
  }
  // The phone asks whether its "Working at the cafe" switch is on (the server may have changed it at closing / opening).
  app.get('/api/push/state', (req, res) => {
    const token = str(req.query.token, 400);
    const row = DELIV.tokens.get().find((r) => r.token === token && r.kind !== 'customer');
    // Build of 9 Dec 2026: `locked` = a staff / rider phone during opening hours (the app shows "On duty until 8 PM").
    const locked = Boolean(row && row.kind !== 'owner' && row.staffId !== 'owner' && autoHours() && inHours());
    res.json(row ? { known: true, on: !row.off || locked, auto: Boolean(row.autoOff), locked, until: locked ? closeAt(day(now())) : 0 } : { known: false });
  });

  /* ---------- version 2.0: pictures for counter items ---------- */
  app.post('/api/desk/items/:id/photo', desk, rawImage, async (req, res) => {
    const ext = sniffImage(req.body, false);
    if (!ext) return bad(res, 'Please choose a JPG or PNG photo.');
    if (!(BILLS.SETUP().items || []).some((v) => v.id === req.params.id)) return res.status(404).json({ error: 'That item is not on the counter list.' });
    const file = `${crypto.randomBytes(10).toString('hex')}.${ext}`;
    await fs.promises.writeFile(path.join(UPLOADS, file), req.body);
    // Read only now: stock counted while the picture was being written stays.
    const cur = BILLS.setup.get();
    const items = (BILLS.SETUP().items || []).slice();
    const it = items.find((v) => v.id === req.params.id);
    if (!it) return res.status(404).json({ error: 'That item is not on the counter list.' });
    it.image = `/uploads/${file}`;
    await BILLS.setup.set(Object.assign({}, cur, { items }));
    audit(who(req), 'counter-item-photo', it.name);
    res.json({ item: it, items });
  });
  app.delete('/api/desk/items/:id/photo', desk, async (req, res) => {
    const cur = BILLS.setup.get();
    const items = (BILLS.SETUP().items || []).slice();
    const it = items.find((v) => v.id === req.params.id);
    if (!it) return res.status(404).json({ error: 'That item is not on the counter list.' });
    delete it.image;
    await BILLS.setup.set(Object.assign({}, cur, { items }));
    res.json({ item: it, items });
  });

  /* ---------- version 2.0: "Report a problem" from the staff app ---------- */
  const PROB_DIR = path.join(path.dirname(UPLOADS), 'problems');
  app.post('/api/desk/problem', team, json, async (req, res) => {
    const b = req.body || {};
    const id = `${day(now())}-${crypto.randomBytes(4).toString('hex')}`;
    const row = { id, at: now(), by: who(req), name: nameOf(req), note: str(b.note, 1000), phone: str(b.phone, 200), app: str(b.app, 40), log: String(b.log || '').slice(-60000) };
    await fs.promises.mkdir(PROB_DIR, { recursive: true });
    const shot = /^data:image\/jpeg;base64,/.test(b.shot || '') ? Buffer.from(String(b.shot).split(',')[1], 'base64') : null;
    if (shot && shot.length < 2.5e6 && sniffImage(shot, false)) { await fs.promises.writeFile(path.join(PROB_DIR, `${id}.jpg`), shot); row.shot = true; }
    await fs.promises.writeFile(path.join(PROB_DIR, `${id}.json`), JSON.stringify(row, null, 1));
    console.log(`Problem report ${id} from ${row.name} (${row.app}, ${row.phone}): ${row.note.slice(0, 300)}`);
    if (ALERTS()) ALERTS().owner(`${row.name} reported a problem`, row.note.slice(0, 140) || 'No note', { kind: 'owner', id });
    res.json({ ok: true, id });
  });
  app.get('/api/admin/problems', allow('admin'), async (req, res) => {
    const files = (await fs.promises.readdir(PROB_DIR).catch(() => [])).filter((f) => f.endsWith('.json')).sort().reverse().slice(0, 50);
    const rows = [];
    for (const f of files) { try { const r = JSON.parse(await fs.promises.readFile(path.join(PROB_DIR, f), 'utf8')); delete r.log; rows.push(r); } catch (e) { /* skip */ } }
    res.json(rows);
  });
  app.get('/api/admin/problems/:id', allow('admin'), async (req, res) => {
    if (!/^[\w-]{6,40}$/.test(req.params.id)) return res.sendStatus(404);
    const p = path.join(PROB_DIR, `${req.params.id}${req.query.shot ? '.jpg' : '.json'}`);
    if (!fs.existsSync(p)) return res.sendStatus(404);
    res.sendFile(p);
  });
  // Reminders (owner, 30 Nov 2026): count the morning cash, count the evening cash, enter the deposit.
  // Each one rings the working staff phones and stays in the bell; the owner is told when a count is skipped.
  async function remind(t, today) {
    const A = ALERTS();
    if (!A) return;
    const d = log.get();
    const r = d.remind && d.remind.day === today ? d.remind : { day: today };
    const was = JSON.stringify(r);
    const again = (k, every, max) => { const n = r[`${k}N`] || 0; if (n >= max || t - (r[k] || 0) < every) return false; r[k] = t; r[`${k}N`] = n + 1; return true; };
    const du = duties();
    if ((du.openCash || du.staleCash) && again('open', 20 * 60e3, 6)) A.staff(du.staleCash ? "Yesterday's cash drawer is still open" : 'Count the morning cash', du.staleCash ? 'Count the cash, close the drawer in Billing > Cash, then open it again for today.' : 'Count the cash in the drawer and type it in Billing > Cash.', { kind: 'remind', id: `cash-open-${today}-${r.openN}`, channel: r.openN === 1 ? 'alarm' : 'orders' });
    if (du.openCash && t - openAt(today) > 60 * 60e3 && !r.ownerOpen) { r.ownerOpen = t; A.owner('Morning cash not counted', 'An hour after opening, nobody has counted the morning cash and opened the drawer.', { kind: 'cash', id: `skip-open-${today}` }); }
    if (du.closeCash && again('close', 15 * 60e3, 6)) A.staff('Count the evening cash', 'Count all the cash in the drawer and type it in Billing > Cash.', { kind: 'remind', id: `cash-close-${today}-${r.closeN}`, channel: r.closeN === 1 ? 'alarm' : 'orders' });
    if (du.closeCash && t - closeAt(today) > 45 * 60e3 && !r.ownerClose) { r.ownerClose = t; A.owner('Evening cash not counted', '45 minutes after closing time the cash drawer is still open: the evening cash was not counted.', { kind: 'cash', id: `skip-close-${today}` }); }
    if (!du.deposit.count && t >= closeAt(today) && t < closeAt(today) + 2 * 3600e3 && again('dep', 30 * 60e3, 2)) A.staff("Enter today's deposit", 'If cash was given to the community bank collector today, enter the amount in Billing > Cash.', { kind: 'remind', id: `deposit-${today}-${r.depN}`, channel: 'orders' });
    if (JSON.stringify(r) !== was) { d.remind = r; await log.set(d); }
  }
  if (process.env.TEAM_CLOCK !== 'off') setInterval(() => tick().catch((e) => console.error('Cafe clock:', e.message)), 30e3).unref();

  // Called by billing.js when a counted item falls to the low number.
  function onLowStock(rows) {
    const names = new Map();
    (content.get().menu.categories || []).forEach((g) => (g.items || []).forEach((it) => (it.prices || []).forEach((p) => names.set(`${it.id}|${p.label || ''}`, it.name + (p.label ? ` (${p.label})` : '')))));
    (BILLS.SETUP().items || []).forEach((it) => names.set(`${it.id}|`, it.name));
    const text = rows.map((r) => `${names.get(r.key) || 'An item'}: ${r.left} left`).join(', ');
    DELIV.push(DELIV.staffTokens(), rows.some((r) => r.left === 0) ? 'Sold out' : 'Running low', text, { kind: 'stock', id: rows[0].key, channel: 'orders' });
  }

  /* ---------- build of 9 Dec 2026: Supplies (milk, juice, coffee beans, cups...) ---------- */
  // Owner: "a lot of items like milk, juice, coffee, etc which are daily used and there is no option to keep track of
  // these in app. make a inventory section specificaly to coordinate between staff and owner". Answers (16:20): Claude
  // makes the first list; staff can add and remove items; the count changes whenever something is used.
  // File supplies.json { items[], needs[], log[], seeded } (in full backups). Menu stock (cake slices...) is separate.
  const supplies = new Store('supplies.json', { items: [], needs: [], log: [], seeded: false });
  const UNITS = ['litre', 'kg', 'packet', 'piece', 'bottle', 'box', 'tray', 'bag', 'roll', 'can', 'jar', 'cylinder', 'bunch', 'loaf', 'pack'];
  const FIRST_LIST = [
    ['Coffee and tea', [['Coffee beans', 'kg'], ['Decaf coffee beans', 'kg'], ['Tea leaves', 'packet'], ['Tea bags', 'box'], ['Green tea', 'box'], ['Hot chocolate powder', 'kg'], ['Matcha powder', 'packet']]],
    ['Milk and dairy', [['Milk', 'litre'], ['Whipping cream', 'litre'], ['Ice cream', 'litre'], ['Butter', 'packet'], ['Cheese', 'packet'], ['Yoghurt', 'kg']]],
    ['Drinks', [['Orange juice', 'litre'], ['Mango juice', 'litre'], ['Apple juice', 'litre'], ['Soft drinks', 'bottle'], ['Mineral water', 'bottle'], ['Soda water', 'bottle'], ['Ice', 'bag']]],
    ['Syrups and sauces', [['Vanilla syrup', 'bottle'], ['Caramel syrup', 'bottle'], ['Hazelnut syrup', 'bottle'], ['Chocolate sauce', 'bottle'], ['Caramel sauce', 'bottle'], ['Honey', 'jar']]],
    ['Dry goods', [['Sugar', 'kg'], ['Sugar sachets', 'packet'], ['Flour', 'kg'], ['Eggs', 'tray'], ['Cocoa powder', 'packet'], ['Bread', 'loaf'], ['Noodles (ramen)', 'packet'], ['Cooking oil', 'litre'], ['Salt', 'packet']]],
    ['Fruit and fresh', [['Lemons', 'piece'], ['Bananas', 'bunch'], ['Seasonal fruit', 'kg'], ['Mint', 'bunch']]],
    ['Packing', [['Hot cups (small)', 'pack'], ['Hot cups (large)', 'pack'], ['Cold cups', 'pack'], ['Cup lids', 'pack'], ['Straws', 'pack'], ['Cup sleeves', 'pack'], ['Takeaway boxes', 'pack'], ['Cake boxes', 'piece'], ['Paper bags', 'pack'], ['Carry bags', 'pack'], ['Tissues and napkins', 'pack'], ['Stirrers', 'pack'], ['Spoons and forks', 'pack']]],
    ['Cleaning and other', [['Dish soap', 'bottle'], ['Hand wash', 'bottle'], ['Cleaning cloths', 'pack'], ['Bin bags', 'roll'], ['Toilet paper', 'roll'], ['Gas cylinder', 'cylinder'], ['Bill printer paper', 'roll']]],
  ];
  const sid = () => 'sp_' + crypto.randomBytes(5).toString('hex');
  const qty = (v) => { const n = Math.round(Number(v) * 100) / 100; return Number.isFinite(n) ? n : NaN; };
  async function seedSupplies() {
    const d = supplies.get();
    if (d.seeded) return;
    const t = now();
    d.items = FIRST_LIST.flatMap(([group, list]) => list.map(([name, unit]) => ({ id: sid(), name, unit, group, left: null, low: null, buy: null, where: '', note: '', at: t, by: 'clock', byName: 'First list' })));
    d.seeded = true;
    await supplies.set(d);
  }
  seedSupplies().catch((e) => console.error('Supplies first list:', e.message));
  const isLow = (it) => Number.isFinite(it.left) && Number.isFinite(it.low) && it.low > 0 && it.left <= it.low;
  const supView = () => {
    const d = supplies.get();
    const open = d.needs.filter((n) => n.status !== 'done');
    return {
      units: UNITS,
      items: d.items.map((it) => Object.assign({}, it, { lowNow: isLow(it), out: Number.isFinite(it.left) && it.left <= 0, ordered: open.some((n) => n.itemId === it.id && n.status === 'ordered') })),
      needs: open.concat(d.needs.filter((n) => n.status === 'done' && Date.now() - ms(n.doneAt) < 2 * 86400e3)).slice(-80),
      shopping: d.items.filter(isLow).map((it) => ({ id: it.id, name: it.name, unit: it.unit, left: it.left, low: it.low, buy: it.buy, where: it.where, ordered: open.some((n) => n.itemId === it.id && n.status === 'ordered') })),
    };
  };
  async function supLog(d, row) { d.log = [...(d.log || []), Object.assign({ at: now() }, row)].slice(-4000); }
  function supNotify(it, was) {
    if (!isLow(it) || (Number.isFinite(was) && Number.isFinite(it.low) && was <= it.low)) return;
    const al = x.alerts && x.alerts();
    const txt = it.left <= 0 ? `${it.name} has run out.` : `${it.name}: ${it.left} ${it.unit} left (low at ${it.low}).`;
    if (al) al.owner(it.left <= 0 ? `Supplies: ${it.name} finished` : `Supplies: ${it.name} running low`, `${txt} It is on the shopping list.`, { kind: 'supply', id: it.id, page: 'supplies' });
  }
  const itemOf = (d, id) => d.items.find((it) => it.id === id);
  app.get('/api/desk/supplies', desk, (req, res) => res.json(supView()));
  app.post('/api/desk/supplies', desk, json, async (req, res) => {
    const b = req.body || {};
    const name = str(b.name, 60);
    if (!name) return bad(res, 'Write the name of the item (for example: Oat milk).');
    const d = supplies.get();
    if (d.items.some((it) => it.name.toLowerCase() === name.toLowerCase())) return bad(res, `${name} is already on the list.`);
    if (d.items.length >= 400) return bad(res, 'The list is full (400 items). Remove some you no longer use.');
    const left = b.left === '' || b.left === null || b.left === undefined ? null : qty(b.left);
    const it = { id: sid(), name, unit: UNITS.includes(b.unit) ? b.unit : 'piece', group: str(b.group, 40) || 'Other', left: Number.isFinite(left) ? Math.max(0, left) : null,
      low: Number.isFinite(qty(b.low)) && qty(b.low) > 0 ? qty(b.low) : null, buy: Number.isFinite(qty(b.buy)) && qty(b.buy) > 0 ? qty(b.buy) : null,
      where: str(b.where, 80), note: str(b.note, 160), at: now(), by: who(req), byName: nameOf(req) };
    d.items.push(it);
    await supLog(d, { id: it.id, kind: 'new', name: it.name, by: who(req), byName: nameOf(req), left: it.left });
    await supplies.set(d);
    res.json(Object.assign(supView(), { added: it.id }));
  });
  app.patch('/api/desk/supplies/:id', desk, json, async (req, res) => {
    const b = req.body || {};
    const d = supplies.get();
    const it = itemOf(d, req.params.id);
    if (!it) return res.status(404).json({ error: 'That item is no longer on the list.' });
    const was = it.left;
    if (b.name !== undefined) { const n = str(b.name, 60); if (!n) return bad(res, 'The name cannot be empty.'); if (d.items.some((o) => o !== it && o.name.toLowerCase() === n.toLowerCase())) return bad(res, `${n} is already on the list.`); it.name = n; }
    if (b.unit !== undefined && UNITS.includes(b.unit)) it.unit = b.unit;
    if (b.group !== undefined) it.group = str(b.group, 40) || 'Other';
    if (b.low !== undefined) it.low = Number.isFinite(qty(b.low)) && qty(b.low) > 0 ? qty(b.low) : null;
    if (b.buy !== undefined) it.buy = Number.isFinite(qty(b.buy)) && qty(b.buy) > 0 ? qty(b.buy) : null;
    if (b.where !== undefined) it.where = str(b.where, 80);
    if (b.note !== undefined) it.note = str(b.note, 160);
    it.at = now(); it.by = who(req); it.byName = nameOf(req);
    await supLog(d, { id: it.id, kind: 'edit', name: it.name, by: who(req), byName: nameOf(req) });
    await supplies.set(d);
    supNotify(it, was === it.left ? Infinity : was);
    res.json(supView());
  });
  app.delete('/api/desk/supplies/:id', desk, async (req, res) => {
    const d = supplies.get();
    const it = itemOf(d, req.params.id);
    if (!it) return res.json(supView());
    d.items = d.items.filter((o) => o !== it);
    await supLog(d, { id: it.id, kind: 'remove', name: it.name, by: who(req), byName: nameOf(req) });
    await supplies.set(d);
    await deskLog({ kind: 'stock', by: who(req), name: nameOf(req), text: `Supplies: removed ${it.name} from the list` });
    res.json(supView());
  });
  // Used something (default 1), counted again (set), or a delivery arrived (adds; can also enter the cash paid).
  app.post('/api/desk/supplies/:id/:act(use|set|arrived)', desk, json, async (req, res) => {
    const b = req.body || {};
    const d = supplies.get();
    const it = itemOf(d, req.params.id);
    if (!it) return res.status(404).json({ error: 'That item is no longer on the list.' });
    const act = req.params.act;
    const n = act === 'use' && (b.qty === undefined || b.qty === '') ? 1 : qty(b.qty !== undefined ? b.qty : b.left);
    if (!Number.isFinite(n) || n < 0 || n > 1e6 || (act !== 'set' && n === 0)) return bad(res, act === 'set' ? 'Type how many are left.' : 'Type how many.');
    const was = it.left;
    // The iPad sends a count made without internet later: anything written here after that count is newer and stays.
    if (act === 'set' && ms(b.at) && Date.now() - ms(b.at) > 60e3 && ms(it.at) > ms(b.at)) return res.json(supView());
    if (act === 'use') {
      if (!Number.isFinite(it.left)) return bad(res, `Count ${it.name} first: type how many are in the cafe now.`);
      it.left = Math.max(0, Math.round((it.left - n) * 100) / 100);
    } else if (act === 'set') it.left = n;
    else it.left = Math.round(((Number.isFinite(it.left) ? it.left : 0) + n) * 100) / 100;
    it.at = now(); it.by = who(req); it.byName = nameOf(req);
    await supLog(d, { id: it.id, kind: act, name: it.name, qty: n, left: it.left, was, by: who(req), byName: nameOf(req), note: str(b.note, 120) });
    if (act === 'arrived') d.needs.forEach((nd) => { if (nd.itemId === it.id && nd.status !== 'done') { nd.status = 'done'; nd.doneAt = now(); nd.doneBy = nameOf(req); } });
    await supplies.set(d);
    // Arrived and paid with the cafe's cash: it becomes a cash expense (comes off the drawer).
    const paid = qty(b.paid);
    if (act === 'arrived' && Number.isFinite(paid) && paid > 0) {
      const ex = expenses.get();
      const row = { id: 'x_' + crypto.randomBytes(5).toString('hex'), at: now(), amount: paid, what: `${it.name} (${n} ${it.unit})`.slice(0, 120), method: 'cash', by: who(req), name: nameOf(req), note: 'Supplies arrived' };
      ex.rows = [...ex.rows, row].slice(-8000);
      await expenses.set(ex);
      await deskLog({ kind: 'expense', by: who(req), name: nameOf(req), text: `${row.what} (cash from the cafe): Supplies arrived`, amount: paid });
    }
    if (act !== 'use') await deskLog({ kind: 'stock', by: who(req), name: nameOf(req), text: `Supplies: ${it.name} ${act === 'set' ? `counted ${it.left}` : `+${n} arrived, now ${it.left}`} ${it.unit}` });
    supNotify(it, was);
    res.json(supView());
  });
  // "We need this": a note from staff to the owner (an item on the list, or something new written in).
  app.post('/api/desk/supplies-need', desk, json, async (req, res) => {
    const b = req.body || {};
    const d = supplies.get();
    const it = b.itemId ? itemOf(d, String(b.itemId)) : null;
    const text = it ? it.name : str(b.text, 80);
    if (!text) return bad(res, 'Write what is needed.');
    const twin = d.needs.find((n) => n.status !== 'done' && (it ? n.itemId === it.id : n.text.toLowerCase() === text.toLowerCase()));
    if (twin) {
      // Asked for again with other words ("the big jar"): they are added to the line that is there.
      const more = str(b.note, 160);
      if (more && !String(twin.note || '').toLowerCase().includes(more.toLowerCase())) { twin.note = str(twin.note ? `${twin.note}. ${more}` : more, 160); await supplies.set(d); }
      return res.json(supView());
    }
    const nd = { id: 'nd_' + crypto.randomBytes(5).toString('hex'), itemId: it ? it.id : '', text, note: str(b.note, 160), at: now(), by: who(req), byName: nameOf(req), status: 'open' };
    d.needs.push(nd);
    d.needs = d.needs.slice(-300);
    await supLog(d, { id: it ? it.id : '', kind: 'need', name: text, by: who(req), byName: nameOf(req), note: nd.note });
    await supplies.set(d);
    const al = x.alerts && x.alerts();
    if (al && req.session.role !== 'admin') al.owner(`${nameOf(req)}: we need ${text}`, nd.note || 'Added to the shopping list.', { kind: 'supply', id: nd.id, page: 'supplies' });
    res.json(supView());
  });
  // The owner (or staff) ticks "Ordered", then it is "done" when it arrives (or is no longer needed).
  app.post('/api/desk/supplies-need/:id', desk, json, async (req, res) => {
    const d = supplies.get();
    const nd = d.needs.find((n) => n.id === req.params.id);
    const it = !nd ? itemOf(d, req.params.id) : null; // an item on the shopping list without a written need
    const st = req.body && ['ordered', 'open', 'done'].includes(req.body.status) ? req.body.status : '';
    if (!st) return bad(res, 'Choose ordered, open or done.');
    if (nd) { nd.status = st; if (st === 'done') { nd.doneAt = now(); nd.doneBy = nameOf(req); } nd.statusBy = nameOf(req); nd.statusAt = now(); }
    else if (it) { if (st !== 'done') d.needs.push({ id: 'nd_' + crypto.randomBytes(5).toString('hex'), itemId: it.id, text: it.name, note: '', at: now(), by: who(req), byName: nameOf(req), status: st, statusBy: nameOf(req), statusAt: now() }); }
    else return res.status(404).json({ error: 'That line is no longer on the shopping list.' });
    await supLog(d, { id: nd ? nd.itemId : it.id, kind: st === 'ordered' ? 'ordered' : st === 'done' ? 'need-done' : 'need-open', name: nd ? nd.text : it.name, by: who(req), byName: nameOf(req) });
    await supplies.set(d);
    res.json(supView());
  });
  app.get('/api/desk/supplies/:id/history', desk, (req, res) => {
    const d = supplies.get();
    const it = itemOf(d, req.params.id);
    const rows = (d.log || []).filter((r) => r.id === req.params.id).slice(-80).reverse();
    // How fast it goes: used in the last 7 days.
    const used7 = rows.filter((r) => r.kind === 'use' && Date.now() - ms(r.at) < 7 * 86400e3).reduce((n, r) => n + (Number(r.qty) || 0), 0);
    res.json({ item: it || null, rows, used7 });
  });

  // Backups: the deposits and the bank ticks travel with a full backup; restoring adds what is missing.
  function addToBackup(zip) {
    zip.addFile('deposits.json', Buffer.from(JSON.stringify(deposits.get(), null, 1)));
    zip.addFile('expenses.json', Buffer.from(JSON.stringify(expenses.get(), null, 1)));
    zip.addFile('handovers.json', Buffer.from(JSON.stringify(handovers.get(), null, 1)));
    zip.addFile('cash.json', Buffer.from(JSON.stringify(cash.get(), null, 1)));
    zip.addFile('bank-seen.json', Buffer.from(JSON.stringify(bankSeen.get(), null, 1)));
    zip.addFile('supplies.json', Buffer.from(JSON.stringify(supplies.get(), null, 1)));
  }
  async function restoreFromBackup(read) {
    const out = {};
    const old = read('deposits.json');
    if (old && Array.isArray(old.rows)) {
      const d = deposits.get();
      const have = new Set(d.rows.map((r) => r.id));
      const add = old.rows.filter((r) => r && r.id && r.at && Number.isFinite(r.amount) && !have.has(r.id));
      if (add.length) { d.rows = d.rows.concat(add).sort((a, b) => String(a.at).localeCompare(String(b.at))); await deposits.set(d); out.deposits = add.length; }
    }
    const ex = read('expenses.json');
    if (ex && Array.isArray(ex.rows)) {
      const d = expenses.get();
      const have = new Set(d.rows.map((r) => r.id));
      const add = ex.rows.filter((r) => r && r.id && r.at && Number.isFinite(r.amount) && !have.has(r.id));
      if (add.length) { d.rows = d.rows.concat(add).sort((a, b) => String(a.at).localeCompare(String(b.at))); await expenses.set(d); out.expenses = add.length; }
    }
    const ho = read('handovers.json');
    if (ho && Array.isArray(ho.rows)) {
      const d = handovers.get();
      const have = new Set(d.rows.map((r) => r.id));
      const add = ho.rows.filter((r) => r && r.id && r.at && Number.isFinite(r.amount) && !have.has(r.id));
      if (add.length) { d.rows = d.rows.concat(add).sort((a, b) => String(a.at).localeCompare(String(b.at))); await handovers.set(d); out.handovers = add.length; }
    }
    const c = read('cash.json');
    if (c && Array.isArray(c.sessions)) {
      const d = cash.get();
      const have = new Set(d.sessions.map((r) => r.id));
      const add = c.sessions.filter((r) => r && r.id && r.openedAt && r.closedAt && !have.has(r.id));
      if (add.length) { d.sessions = d.sessions.concat(add).sort((a, b) => String(a.openedAt).localeCompare(String(b.openedAt))); await cash.set(d); }
    }
    const b = read('bank-seen.json');
    if (b && typeof b === 'object' && !Array.isArray(b)) await bankSeen.set(Object.assign({}, b, bankSeen.get()));
    // Build of 9 Dec 2026: supplies come back only onto a server that has none of its own yet (items are counts, not a log).
    const sp = read('supplies.json');
    if (sp && Array.isArray(sp.items) && sp.items.length) {
      const d = supplies.get();
      const own = d.items.some((it) => it.by !== 'clock') || (d.log || []).length;
      if (!own) { await supplies.set({ items: sp.items, needs: Array.isArray(sp.needs) ? sp.needs : [], log: Array.isArray(sp.log) ? sp.log : [], seeded: true }); out.supplies = sp.items.length; }
    }
    return out;
  }
  return { deskLog, onLowStock, photoOf, summary, summaryText, tick, duties, addToBackup, restoreFromBackup, lockedOn, inHours };
};
