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
 * Files: cash.json { sessions[] }, desk-log.json { rows[], summaryDay }.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

module.exports = function cafe(x) {
  const { app, Store, json, str, bad, content, orders, auth, audit, allow, who, BILLS, DELIV, NP_OFFSET, ownerEmail, rawImage, sniffImage, UPLOADS } = x;
  const cash = new Store('cash.json', { sessions: [] });
  const log = new Store('desk-log.json', { rows: [], summaryDay: '' });
  const desk = allow('admin', 'staff');
  const team = allow('admin', 'staff', 'driver');
  const now = () => new Date().toISOString();
  const ms = (iso) => Date.parse(iso) || 0;
  const day = (iso) => new Date(ms(iso) + NP_OFFSET).toISOString().slice(0, 10);
  const money = (n) => Math.round(Number(n) * 100) / 100;
  const nameOf = (req) => String((req.session && req.session.name) || 'Owner');
  const rs = (n) => `Rs. ${money(n).toLocaleString('en-IN')}`;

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

  /* ---------- the cash drawer ---------- */
  const isCash = (p) => /cash/i.test(p || '');
  function expected(s, until) {
    const end = until ? ms(until) : Date.now();
    const from = ms(s.openedAt);
    let sales = 0; let drivers = 0;
    for (const b of BILLS.book.get().bills) {
      const paidAt = ms(b.paidAt || b.at); // version 17: a pay-later bill counts when it is paid
      if (b.cancelled || b.unpaid || !isCash(b.payment) || paidAt < from || paidAt > end) continue;
      // A bill made for an order the driver was paid for in cash is counted when the driver hands the cash over.
      if (b.orderId) { const o = orders.get().find((v) => v.id === b.orderId); if (o && o.payment && o.payment.collected && o.payment.collected.method === 'cash' && !o.payment.collected.atCounter) continue; }
      sales += b.total;
    }
    for (const o of orders.get()) { const r = o.payment && o.payment.cashReceived; if (r && ms(r.at) >= from && ms(r.at) <= end) drivers += o.total; }
    const out = (s.payouts || []).reduce((n, p) => n + p.amount, 0);
    return { sales: money(sales), drivers: money(drivers), out: money(out), expected: money(s.float + sales + drivers - out) };
  }
  const openSession = () => cash.get().sessions.find((s) => !s.closedAt) || null;
  const view = (s) => (s ? Object.assign({}, s, s.closedAt ? {} : expected(s)) : null);
  app.get('/api/desk/cash', desk, (req, res) => {
    const all = cash.get().sessions;
    res.json({ open: view(openSession()), last: all.filter((s) => s.closedAt).slice(-10).reverse() });
  });
  app.post('/api/desk/cash/open', desk, json, async (req, res) => {
    const float = money(req.body && req.body.float);
    if (!(float >= 0 && float <= 1e7) || !Number.isFinite(float)) return bad(res, 'Type how much cash is in the drawer now.');
    if (openSession()) return bad(res, 'The drawer is already open. Close it first.');
    const d = cash.get();
    const s = { id: 'c_' + crypto.randomBytes(5).toString('hex'), openedAt: now(), openedBy: nameOf(req), float, payouts: [] };
    d.sessions = [...d.sessions, s].slice(-800);
    await cash.set(d);
    audit(who(req), 'cash-open', `Rs ${float}`);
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
    if (Math.abs(s.diff) >= 1) await deskLog({ kind: 'cash', by: who(req), name: nameOf(req), text: `Cash count: ${s.diff > 0 ? 'over' : 'short'} by ${rs(Math.abs(s.diff))}`, amount: Math.abs(s.diff) });
    res.json({ closed: s });
  });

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
    await orders.set(list);
    // Counted things go back when it was not made yet.
    if (['pending', 'acknowledged'].includes(before)) await BILLS.returnStock((o.lines || []).map((l) => ({ key: `${l.itemId}|${l.label || ''}`, qty: l.qty }))).catch(() => {});
    await deskLog({ kind: 'cancel', by: who(req), name: nameOf(req), text: `Order ${o.id} cancelled: ${text}`, amount: o.total });
    audit(who(req), 'order-cancelled', `${o.id} ${text}`);
    DELIV.push(DELIV.customerTokens(o), `Order ${o.id} was cancelled`, `${text}. Please call the cafe if you have a question.`, { kind: 'status', id: o.id, channel: 'orders' });
    if (o.driver) DELIV.push(DELIV.driverTokens(o.driver.id), `${o.id} CANCELLED`, 'Do not come for it.', { kind: 'delivery', id: o.id, channel: 'alarm' });
    res.json(o);
  });

  /* ---------- the day's summary ---------- */
  function summary(d) {
    const bills = BILLS.book.get().bills.filter((b) => BILLS.payDay(b) === d || day(b.at) === d);
    const good = bills.filter((b) => BILLS.counts(b) && BILLS.payDay(b) === d);
    const waitingBills = BILLS.book.get().bills.filter((b) => b.unpaid && !b.cancelled);
    const sum = { bills: good.length, total: 0, cash: 0, online: 0, discount: 0 };
    const by = {};
    for (const b of good) {
      sum.total = money(sum.total + b.total);
      if (isCash(b.payment)) sum.cash = money(sum.cash + b.total); else sum.online = money(sum.online + b.total);
      sum.discount = money(sum.discount + ((b.discount && b.discount.amount) || 0));
      const n = b.byName || String(b.by || '').replace(/^staff:/, '') || 'Owner';
      by[n] = by[n] || { name: n, bills: 0, total: 0 };
      by[n].bills += 1; by[n].total = money(by[n].total + b.total);
    }
    const online = orders.get().filter((o) => day(o.createdAt) === d);
    const st = BILLS.SETUP().stock || {};
    const names = new Map();
    (content.get().menu.categories || []).forEach((g) => (g.items || []).forEach((it) => (it.prices || []).forEach((p) => names.set(`${it.id}|${p.label || ''}`, it.name + (p.label ? ` (${p.label})` : '')))));
    (BILLS.SETUP().items || []).forEach((it) => names.set(`${it.id}|`, it.name));
    const low = Number(BILLS.SETUP().lowStock);
    const stock = Object.entries(st).filter(([k, v]) => v <= low && names.has(k)).map(([k, v]) => ({ name: names.get(k), left: v })).sort((a, b) => a.left - b.left);
    return {
      day: d, sum, byStaff: Object.values(by).sort((a, b) => b.total - a.total),
      waiting: waitingBills.map((b) => ({ no: b.no, total: b.total, payWhen: b.payWhen, orderId: b.orderId, name: b.customer.name })),
      orders: { count: online.length, done: online.filter((o) => o.status === 'done').length, cancelled: online.filter((o) => o.status === 'cancelled').length, total: money(online.filter((o) => o.status !== 'cancelled').reduce((n, o) => n + o.total, 0)) },
      log: log.get().rows.filter((r) => day(r.at) === d).reverse(),
      stock,
      cash: cash.get().sessions.filter((s) => day(s.openedAt) === d).map(view),
    };
  }
  app.get('/api/desk/summary', desk, (req, res) => res.json(summary(/^\d{4}-\d{2}-\d{2}$/.test(req.query.day || '') ? req.query.day : day(now()))));
  function summaryText(s) {
    const lines = [`Pick Me Cafe: ${s.day}`, '', `Bills: ${s.sum.bills}, total ${rs(s.sum.total)}`, `Cash ${rs(s.sum.cash)} · Online ${rs(s.sum.online)}${s.sum.discount ? ` · Discounts ${rs(s.sum.discount)}` : ''}`, `Website and app orders: ${s.orders.count} (${s.orders.done} done, ${s.orders.cancelled} cancelled), ${rs(s.orders.total)}`];
    if ((s.waiting || []).length) lines.push('', `Bills waiting for payment: ${s.waiting.length}, ${rs(s.waiting.reduce((n, b) => n + b.total, 0))}`, ...s.waiting.map((b) => `  ${b.no} ${rs(b.total)} ${b.payWhen === 'delivery' ? 'on delivery' : 'at pickup'}${b.name ? ` (${b.name})` : ''}`));
    if (s.byStaff.length) lines.push('', 'By staff:', ...s.byStaff.map((b) => `  ${b.name}: ${b.bills} bills, ${rs(b.total)}`));
    for (const c of s.cash) lines.push('', c.closedAt ? `Cash drawer: opened with ${rs(c.float)}, should be ${rs(c.expected)}, counted ${rs(c.counted)} (${c.diff === 0 ? 'exact' : c.diff > 0 ? `over by ${rs(c.diff)}` : `SHORT by ${rs(-c.diff)}`})` : `Cash drawer still open: opened with ${rs(c.float)}, should hold ${rs(c.expected)} now`);
    const kinds = { cancel: 'Cancelled', remove: 'Taken off an order', discount: 'Discounts', payout: 'Cash taken out', cash: 'Cash count' };
    for (const [k, title] of Object.entries(kinds)) { const rows = s.log.filter((r) => r.kind === k); if (rows.length) lines.push('', `${title}:`, ...rows.map((r) => `  ${r.name || ''}: ${r.text}${r.amount ? ` (${rs(r.amount)})` : ''}`)); }
    if (s.stock.length) lines.push('', 'Stock that ran out or is low:', ...s.stock.map((v) => `  ${v.name}: ${v.left} left`));
    return lines.join('\n');
  }
  app.get('/api/desk/summary.txt', desk, (req, res) => res.type('text/plain').send(summaryText(summary(/^\d{4}-\d{2}-\d{2}$/.test(req.query.day || '') ? req.query.day : day(now())))));

  /* ---------- profile photos ---------- */
  app.post('/api/desk/me/photo', team, rawImage, async (req, res) => {
    const ext = sniffImage(req.body, false);
    if (!ext) return bad(res, 'Please choose a JPG or PNG photo.');
    const file = `${crypto.randomBytes(10).toString('hex')}.${ext}`;
    await fs.promises.writeFile(path.join(UPLOADS, file), req.body);
    const a = auth.get();
    const url = `/uploads/${file}`;
    if (req.session.staff) { const st = a.staff.find((v) => v.id === req.session.staff.id); if (st) st.photo = url; } else a.ownerPhoto = url;
    await auth.set(a);
    res.json({ photo: url });
  });
  app.delete('/api/desk/me/photo', team, async (req, res) => {
    const a = auth.get();
    if (req.session.staff) { const st = a.staff.find((v) => v.id === req.session.staff.id); if (st) delete st.photo; } else delete a.ownerPhoto;
    await auth.set(a);
    res.json({ photo: '' });
  });
  const photoOf = (s) => (s ? (s.staff ? s.staff.photo || '' : auth.get().ownerPhoto || '') : '');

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
    // The owner's summary, half an hour after closing time, once a day.
    const today = day(now());
    const close = String((content.get().brand || {}).close || '19:00');
    const at = Date.parse(`${today}T${/^\d{2}:\d{2}$/.test(close) ? close : '19:00'}:00+05:45`) + 30 * 60e3;
    const d = log.get();
    if (t > at && t < at + 3 * 3600e3 && d.summaryDay !== today) {
      d.summaryDay = today;
      await log.set(d);
      const s = summary(today);
      if (s.sum.bills || s.orders.count) ownerEmail(`Pick Me Cafe today: ${rs(s.sum.total)} in ${s.sum.bills} bills`, summaryText(s));
    }
  }
  if (process.env.TEAM_CLOCK !== 'off') setInterval(() => tick().catch((e) => console.error('Cafe clock:', e.message)), 60e3).unref();

  // Called by billing.js when a counted item falls to the low number.
  function onLowStock(rows) {
    const names = new Map();
    (content.get().menu.categories || []).forEach((g) => (g.items || []).forEach((it) => (it.prices || []).forEach((p) => names.set(`${it.id}|${p.label || ''}`, it.name + (p.label ? ` (${p.label})` : '')))));
    (BILLS.SETUP().items || []).forEach((it) => names.set(`${it.id}|`, it.name));
    const text = rows.map((r) => `${names.get(r.key) || 'An item'}: ${r.left} left`).join(', ');
    DELIV.push(DELIV.staffTokens(), rows.some((r) => r.left === 0) ? 'Sold out' : 'Running low', text, { kind: 'stock', id: rows[0].key, channel: 'orders' });
  }

  return { deskLog, onLowStock, photoOf, summary, tick };
};
