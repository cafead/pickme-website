'use strict';
/*
 * Everything the Sales page of the owner's iPad app shows, in one answer: the days asked for beside the days they are compared
 * with, all items (also those that sold nothing), menu sections, and weekday by hour. What counts as a sale is the same as in
 * /api/admin/summary (server/customers.js): a paid bill on the day it was paid, or a website / app order without a bill.
 * tests/ipad/watch.js checks that the two always agree.
 *
 *   GET /api/admin/sales?from=&to=&vs=before|week|year
 *   GET /api/admin/money/unbilled?from=&to=             paid website / app orders without a bill (Money)
 *   GET /api/admin/sales/item?key=&from=&to=&vs=        one item: its days, hours, sizes and what is bought with it
 */
const fs = require('fs');
const path = require('path');

const NP = 345 * 60e3; const DAY = 864e5;
const day = (iso) => new Date(Date.parse(iso) + NP).toISOString().slice(0, 10);
const plus = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const between = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '2020-01-01' && !Number.isNaN(Date.parse(v)) && plus(v, 0) === v;
const money = (n) => Math.round(Number(n) * 100) / 100;
const HOURS = () => Array.from({ length: 24 }, () => 0);
const PAID = { fonepay: 'Fonepay', fonepayapi: 'Fonepay', esewa: 'eSewa', cash: 'Cash', cod: 'Cash' };

module.exports = function sales({ app, admin, orders, bookings, content, BILLS, CUST, DATA_DIR }) {
  const readFile = (name, none) => { try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8')); } catch { return none; } };

  // Every sale there is, oldest first; `cut` leaves out what came after that moment (a fair comparison with a day not over yet).
  function collect(from, to, cut) {
    const all = orders.get(); const byId = new Map(all.map((o) => [o.id, o]));
    const good = BILLS.book.get().bills.filter((b) => BILLS.counts(b));
    const billed = new Set(good.map((b) => b.orderId).filter(Boolean));
    const out = [];
    const add = (at, d, v) => { if (d >= from && d <= to && !(cut && Date.parse(at) > cut)) out.push({ at, day: d, hour: Number(new Date(Date.parse(at) + NP).toISOString().slice(11, 13)), ...v }); };
    for (const b of good) {
      const o = b.orderId ? byId.get(b.orderId) : null;
      add(b.paidAt || b.at, BILLS.payDay(b), {
        id: b.id, total: Number(b.total) || 0, paid: true, type: b.delivery ? 'delivery' : o ? o.type : b.table ? 'dinein' : 'pickup', source: o ? o.source || 'web' : 'counter',
        payment: String(b.payment || 'Other'), lines: (b.lines || []).filter((l) => l.name !== 'Delivery charge'), phone: (b.customer && b.customer.phone) || (o && o.phone) || '',
        off: Number((b.discount || {}).amount) || 0, points: Number((b.points || {}).value) || 0, fee: BILLS.feeOfBill(b),
      });
    }
    for (const o of all) {
      if (o.status === 'cancelled' || billed.has(o.id)) continue;
      const how = o.payment && ((o.payment.collected && o.payment.collected.method) || o.payment.method);
      add(o.createdAt, day(o.createdAt), {
        id: o.id, total: Number(o.total) || 0, paid: Boolean(o.paid), type: o.type, source: o.source || 'web', payment: !o.paid ? 'Not paid yet' : PAID[how] || 'Cash', lines: o.lines || [], phone: o.phone || '',
        off: Number((o.wheel || {}).amount) || 0, points: Number((o.points || {}).value) || 0, fee: Number(o.deliveryFee) || 0,
      });
    }
    return out;
  }

  // The menu as it is now, to know the section of what was sold and what sold nothing at all.
  function catalogue() {
    const by = new Map(); const names = new Map(); const sections = [];
    const put = (id, name, section, live, image) => { const it = { id, name, section, live, image: image || '' }; by.set(id, it); if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), it); if (!sections.includes(section)) sections.push(section); };
    for (const g of content.get().menu.categories || []) for (const i of g.items || []) put(i.id, String(i.name || ''), String(g.name || g.title || 'Menu'), !g.hidden && !i.hidden && i.show !== false && i.available !== false && (i.prices || []).some((p) => Number(p.price) > 0), i.image || i.photo);
    for (const i of BILLS.SETUP().items || []) put(i.id, i.name, 'Only at the counter', true, i.image);
    const of = (l) => { const id = l.itemId || String(l.key || '').split('|')[0]; const known = by.get(id) || names.get(String(l.name || '').toLowerCase()); return known || { id: id && l.key ? id : `n:${String(l.name || '').toLowerCase()}`, name: String(l.name || 'Typed line'), section: 'Not on the menu now', live: false, image: '' }; };
    return { by, of, sections };
  }
  function itemsOf(list, cat) {
    const m = new Map();
    for (const v of list) for (const l of v.lines) {
      const k = cat.of(l); const qty = Number(l.qty) || 0; const total = qty * (Number(l.price) || 0);
      const it = m.get(k.id) || { key: k.id, name: k.name, section: k.section, image: k.image, live: k.live, qty: 0, total: 0, last: '', sizes: {} };
      it.qty += qty; it.total += total; if (v.day > it.last) it.last = v.day;
      const s = it.sizes[l.label || ''] || (it.sizes[l.label || ''] = { label: l.label || '', qty: 0, total: 0 }); s.qty += qty; s.total += total;
      m.set(k.id, it);
    }
    return m;
  }
  const sum = (list, f = (v) => v.total) => money(list.reduce((n, v) => n + (Number(f(v)) || 0), 0));
  const parts = (list, f, first = []) => { const m = new Map(first.map((k) => [k, { key: k, orders: 0, total: 0 }])); for (const v of list) { const k = f(v); const p = m.get(k) || { key: k, orders: 0, total: 0 }; p.orders += 1; p.total = money(p.total + v.total); m.set(k, p); } return [...m.values()]; };

  function shape(list, from, to) {
    const hours = HOURS(); const hourTotals = HOURS(); const days = {};
    for (const v of list) { hours[v.hour] += 1; hourTotals[v.hour] += v.total; const d = days[v.day] || (days[v.day] = { orders: 0, total: 0 }); d.orders += 1; d.total = money(d.total + v.total); }
    const total = sum(list);
    return {
      from, to, orders: list.length, total, paid: sum(list.filter((v) => v.paid)), average: list.length ? Math.round(total / list.length) : 0,
      discounts: sum(list, (v) => v.off), pointsOff: sum(list, (v) => v.points), fees: sum(list, (v) => v.fee), things: list.reduce((n, v) => n + v.lines.reduce((q, l) => q + (Number(l.qty) || 0), 0), 0),
      byType: parts(list, (v) => v.type, ['dinein', 'pickup', 'delivery']), bySource: parts(list, (v) => v.source, ['counter', 'web', 'app', 'phone']), byPayment: parts(list, (v) => v.payment).sort((a, b) => b.total - a.total),
      hours, hourTotals: hourTotals.map(money), days,
    };
  }
  // Weekday by hour, as an average day: divided by how many such days had sales. A day that is not over would pull it down.
  function week(list, today, many) {
    const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ orders: 0, total: 0 }))); const seen = Array.from({ length: 7 }, () => new Set());
    for (const v of list) { if (many && v.day === today) continue; const w = new Date(`${v.day}T00:00:00Z`).getUTCDay(); seen[w].add(v.day); grid[w][v.hour].orders += 1; grid[w][v.hour].total += v.total; }
    return { days: seen.map((s) => s.size), orders: grid.map((r, w) => r.map((c) => (seen[w].size ? Math.round((c.orders / seen[w].size) * 10) / 10 : 0))), totals: grid.map((r, w) => r.map((c) => (seen[w].size ? Math.round(c.total / seen[w].size) : 0))) };
  }
  // Points and accounts of some days.
  function people(from, to, cut) {
    const inside = (iso) => { const d = day(iso); return d >= from && d <= to && !(cut && Date.parse(iso) > cut); };
    const ledger = readFile('points.json', []).filter((l) => inside(l.at));
    const of = (kinds) => ledger.filter((l) => kinds.includes(l.kind)).reduce((n, l) => n + Number(l.amount || 0), 0);
    return {
      accounts: CUST.people.get().filter((c) => c.createdAt && inside(c.createdAt)).length, bookings: bookings.get().filter((b) => inside(b.createdAt)).length,
      points: { earned: of(['earn', 'birthday']), extra: of(['cashback', 'referral', 'adjust']), spent: -of(['spend']) },
      cancelled: orders.get().filter((o) => o.status === 'cancelled' && inside(o.createdAt)).length + BILLS.book.get().bills.filter((b) => b.cancelled && !b.cancelled.replacedBy && !b.orderId && inside(b.at)).length,
    };
  }
  function owed() {
    let n = 0; for (const p of new Set(readFile('points.json', []).map((l) => l.phone))) n += CUST.pointsOf(p).balance;
    return { owed: n, value: n * (Number(CUST.loyaltyRules().rupeesPerPoint) || 1) };
  }
  // Guests who left a phone number, and how many of them had bought before these days.
  function guests(list, from) {
    const now = new Set(list.map((v) => CUST.normPhone(v.phone)).filter(Boolean)); if (!now.size) return { known: 0, again: 0 };
    const old = new Set(collect('0000-01-01', plus(from, -1)).map((v) => CUST.normPhone(v.phone)).filter(Boolean));
    return { known: now.size, again: [...now].filter((p) => old.has(p)).length };
  }

  function range(q) {
    const today = day(new Date().toISOString());
    let a = isDay(q.from) ? q.from : today; let b = isDay(q.to) ? q.to : today; if (a > b) [a, b] = [b, a];
    const to = b > today ? today : b; const from = a > to ? to : a < plus(to, -1100) ? plus(to, -1100) : a;
    const n = between(from, to) + 1;
    const shift = q.vs === 'week' ? Math.max(7, Math.ceil(n / 7) * 7) : q.vs === 'year' ? 364 : n;
    return { today, from, to, n, shift, vsFrom: plus(from, -shift), vsTo: plus(to, -shift), cut: to === today ? Date.now() - shift * DAY : 0 };
  }

  app.get('/api/admin/sales', admin, (req, res) => {
    const r = range(req.query); const cat = catalogue();
    const list = collect(r.from, r.to); const old = collect(r.vsFrom, r.vsTo, r.cut);
    const mine = itemsOf(list, cat); const was = itemsOf(old, cat);
    for (const [id, it] of cat.by) if (it.live && !mine.has(id)) mine.set(id, { key: id, name: it.name, section: it.section, image: it.image, live: true, qty: 0, total: 0, last: '', sizes: {} });
    const items = [...mine.values()].map((i) => { const w = was.get(i.key); return { ...i, total: money(i.total), sizes: Object.values(i.sizes).sort((a, b) => b.qty - a.qty), wasQty: w ? w.qty : 0, wasTotal: w ? money(w.total) : 0 }; }).sort((a, b) => b.qty - a.qty || b.total - a.total || (a.name < b.name ? -1 : 1));
    const order = [...cat.sections, 'Not on the menu now'];
    const sections = order.map((name) => { const own = items.filter((i) => i.section === name); return { name, qty: own.reduce((n, i) => n + i.qty, 0), total: money(own.reduce((n, i) => n + i.total, 0)), wasTotal: money([...was.values()].filter((i) => i.section === name).reduce((n, i) => n + i.total, 0)) }; }).filter((s) => s.qty || s.wasTotal).sort((a, b) => b.total - a.total);
    const whole = r.cut ? shape(collect(r.vsFrom, r.vsTo), r.vsFrom, r.vsTo) : null;
    res.json({
      from: r.from, to: r.to, days: r.n, today: r.today, cut: Boolean(r.cut),
      now: { ...shape(list, r.from, r.to), ...people(r.from, r.to), guests: guests(list, r.from) },
      was: { ...shape(old, r.vsFrom, r.vsTo), ...people(r.vsFrom, r.vsTo, r.cut), wholeHours: whole ? whole.hourTotals : null, wholeTotal: whole ? whole.total : null },
      week: week(list, r.today, r.n > 1), items, sections, owed: owed(), accounts: CUST.people.get().length,
    });
  });

  // Paid website and app orders that never got a bill. They are in the sales, but the money page counts bills: `counted` says
  // whether server/cafe.js finds the money of each in the bank list or the drawer, '' = in neither.
  app.get('/api/admin/money/unbilled', admin, (req, res) => {
    const today = day(new Date().toISOString()); const to = isDay(req.query.to) ? req.query.to : today; const from = isDay(req.query.from) && req.query.from <= to ? req.query.from : to;
    const billed = new Set(BILLS.book.get().bills.filter((b) => BILLS.counts(b)).map((b) => b.orderId).filter(Boolean));
    const rows = orders.get().filter((o) => o.paid && o.status !== 'cancelled' && !billed.has(o.id)).map((o) => {
      const p = o.payment || {}; const how = [p.method, (p.collected || {}).method].find((m) => ['esewa', 'fonepay'].includes(m)) || '';
      const at = p.cashReceived ? p.cashReceived.at : (p.collected && p.collected.at) || (how ? o.updatedAt : o.paidAt) || o.createdAt;
      return { id: o.id, name: o.name || '', type: o.type, total: Number(o.total) || 0, at, day: day(at), how: how ? PAID[how] : p.cashReceived || p.method === 'cod' || p.method === 'cash' ? 'Cash' : 'At the cafe', counted: how && !o.billNo ? 'bank' : p.cashReceived ? 'drawer' : '' };
    }).filter((o) => o.day >= from && o.day <= to).sort((a, b) => (a.at < b.at ? 1 : -1));
    res.json({ from, to, rows, total: sum(rows), missing: sum(rows.filter((r) => !r.counted)) });
  });

  app.get('/api/admin/sales/item', admin, (req, res) => {
    const key = String(req.query.key || '').slice(0, 200); const r = range(req.query); const cat = catalogue();
    const has = (v) => v.lines.some((l) => cat.of(l).id === key);
    const list = collect(r.from, r.to).filter(has); const old = collect(r.vsFrom, r.vsTo, r.cut).filter(has);
    const only = (l) => l.map((v) => ({ ...v, lines: v.lines.filter((x) => cat.of(x).id === key) })).map((v) => ({ ...v, qty: v.lines.reduce((n, x) => n + (Number(x.qty) || 0), 0), total: v.lines.reduce((n, x) => n + (Number(x.qty) || 0) * (Number(x.price) || 0), 0) }));
    const own = only(list); const before = only(old);
    const days = {}; const hours = HOURS(); for (const v of own) { const d = days[v.day] || (days[v.day] = { orders: 0, total: 0 }); d.orders += v.qty; d.total = money(d.total + v.total); hours[v.hour] += v.qty; }
    const mates = new Map(); for (const v of list) for (const k of new Map(v.lines.map((l) => [cat.of(l).id, cat.of(l).name]))) if (k[0] !== key) mates.set(k[0], { key: k[0], name: k[1], times: ((mates.get(k[0]) || {}).times || 0) + 1 });
    const it = itemsOf(own, cat).get(key); const known = cat.by.get(key);
    if (!it && !known) return res.status(404).json({ error: 'This item was not sold in these days.' });
    res.json({
      key, name: (it || known).name, section: (it || known).section, image: (it || known).image, from: r.from, to: r.to, vsFrom: r.vsFrom, vsTo: r.vsTo,
      qty: own.reduce((n, v) => n + v.qty, 0), total: sum(own), sales: own.length, wasQty: before.reduce((n, v) => n + v.qty, 0), wasTotal: sum(before),
      sizes: it ? Object.values(it.sizes).sort((a, b) => b.qty - a.qty) : [], days, hours, bySource: parts(own, (v) => v.source).filter((p) => p.orders), mates: [...mates.values()].sort((a, b) => b.times - a.times).slice(0, 6),
    });
  });
  return { collect };
};
