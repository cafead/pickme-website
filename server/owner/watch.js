'use strict';
/*
 * Watch (extra 1, picked by the owner on 28 Dec 2026): cancelled and changed bills, unusual discounts, things taken off saved
 * orders, money entries changed later, cash that does not match and bills made while closed, with who was signed in. It reads
 * what the cafe already keeps and changes none of it; what is listed and why is in watch-rules.js.
 *
 *   GET  /api/admin/watch?from=&to=   entries, people, days, and what is usual (the 60 days before)
 *   GET  /api/admin/watch/count       how many worth a look are not seen yet (the number in the app's list)
 *   POST /api/admin/watch/seen        { ids, on, note }      PUT /api/admin/watch/rules   { amount, cash, after, repeat, phone }
 * Its own file: owner-watch.json { start, seen: { <entry id>: { at, by, note } }, rules } (in full backups).
 */
const fs = require('fs');
const path = require('path');
const { entries, RULES, LIMITS, day } = require('./watch-rules');

const plus = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
// A real day of the cafe's own time: '0000-01-01' or 31 Feb would make the list of days below run without end.
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '2020-01-01' && !Number.isNaN(Date.parse(v)) && plus(v, 0) === v;
const KINDS = ['cancelled', 'changed', 'discount', 'off', 'deleted', 'order', 'refund', 'again', 'money', 'cash', 'closed'];

module.exports = function watch(x) {
  const { app, Store, json, str, bad, admin, audit, who, orders, content, BILLS, CUST, DATA_DIR } = x;
  require('./sales')(x); // the Sales page's figures come from the same bills
  const kept = new Store('owner-watch.json', { start: '', seen: {}, rules: {} });
  const now = () => new Date().toISOString();

  // Files of other parts are only read, and only again when they changed.
  const cache = new Map();
  function rows(name, pick) {
    const f = path.join(DATA_DIR, name);
    try {
      const at = fs.statSync(f); const key = `${at.mtimeMs}|${at.size}`; const c = cache.get(name);
      if (c && c.key === key) return c.list;
      const list = pick(JSON.parse(fs.readFileSync(f, 'utf8'))) || [];
      cache.set(name, { key, list }); return list;
    } catch { return []; }
  }
  const rules = () => ({ ...RULES, ...(kept.get().rules || {}) });
  // `lately`: the number in the app's list is asked for every minute, so it may be up to three minutes old.
  const FILES = ['bills.json', 'bill-setup.json', 'orders.json', 'content.json', 'desk-log.json', 'cash.json', 'expenses.json', 'deposits.json', 'handovers.json', 'spin-wheel.json'];
  const stamp = () => FILES.map((n) => { try { const s = fs.statSync(path.join(DATA_DIR, n)); return `${s.mtimeMs}:${s.size}`; } catch { return ''; } }).join('|') + JSON.stringify(kept.get().rules || {});
  let last = null;
  function all(lately) {
    // The first time it is opened, only the last week counts as new; older things are there to read.
    if (!kept.get().start) kept.set({ ...kept.get(), start: new Date(Date.now() - 7 * 864e5).toISOString() });
    const k = kept.get();
    const mark = stamp();
    const list = last && (last.mark === mark || (lately && Date.now() - last.at < 3 * 60e3)) ? last.list : entries({
      bills: BILLS.book.get().bills, orders: orders.get(), log: rows('desk-log.json', (d) => d.rows), cash: rows('cash.json', (d) => d.sessions),
      expenses: rows('expenses.json', (d) => d.rows), deposits: rows('deposits.json', (d) => d.rows), handovers: rows('handovers.json', (d) => d.rows), spins: rows('spin-wheel.json', (d) => d.spins),
      brand: content.get().brand || {}, maxDiscount: Number(BILLS.SETUP().maxDiscount) || 0, rules: rules(), normPhone: CUST.normPhone,
    });
    if (!last || last.list !== list) last = { mark, list, at: Date.now() };
    return list.map((e) => ({ ...e, seen: k.seen[e.id] || null, isNew: e.look && !k.seen[e.id] && e.at >= k.start }));
  }
  const billsIn = (from, to) => BILLS.book.get().bills.filter((b) => { const d = day(b.at); return d >= from && d <= to; });
  const tally = (list) => Object.fromEntries(KINDS.map((k) => { const l = list.filter((e) => e.kind === k); return [k, { n: l.length, amount: Math.round(l.reduce((s, e) => s + e.amount, 0)) }]; }));
  const by100 = (n, bills) => (bills ? Math.round((n / bills) * 1000) / 10 : 0);

  app.get('/api/admin/watch', admin, (req, res) => {
    const today = day(now()); const to = isDay(req.query.to) && req.query.to <= today ? req.query.to : today; let from = isDay(req.query.from) && req.query.from <= to ? req.query.from : plus(to, -29); if (from < plus(to, -400)) from = plus(to, -400);
    const list = all(); const mine = list.filter((e) => e.day >= from && e.day <= to); const bills = billsIn(from, to);
    // What is usual: the 60 days before, for each 100 bills, so a busy week is not called unusual.
    const oldFrom = plus(from, -60); const oldTo = plus(from, -1); const old = list.filter((e) => e.day >= oldFrom && e.day <= oldTo); const oldBills = billsIn(oldFrom, oldTo); const oldDays = new Set(oldBills.map((b) => day(b.at))).size;
    const usual = oldDays >= 7 && oldBills.length >= 30 ? { days: oldDays, bills: oldBills.length, per100: Object.fromEntries(KINDS.map((k) => [k, by100(old.filter((e) => e.kind === k).length, oldBills.length)])) } : null;
    const people = new Map(); const of = (n) => { if (!people.has(n)) people.set(n, { name: n, bills: 0, sales: 0, n: 0, look: 0, kinds: {}, off: 0 }); return people.get(n); };
    const nameOf = (b) => (b.by === 'owner' ? 'Owner login' : b.byName || String(b.by || '').replace(/^(staff|driver|owner):/, '') || 'Not written down');
    for (const b of bills) { const p = of(nameOf(b)); p.bills += 1; if (!b.cancelled) { p.sales += b.total; p.off += Number((b.discount || {}).amount) || 0; } }
    for (const e of mine) { const p = of(e.name); p.n += 1; if (e.look) p.look += 1; p.kinds[e.kind] = (p.kinds[e.kind] || 0) + 1; }
    const oldBy = {}; for (const b of oldBills) oldBy[nameOf(b)] = (oldBy[nameOf(b)] || 0) + 1;
    const days = {}; for (let d = from, n = 0; d <= to && n < 500; d = plus(d, 1), n += 1) days[d] = { n: 0, look: 0, amount: 0 }; for (const e of mine) { days[e.day].n += 1; days[e.day].amount += e.amount; if (e.look) days[e.day].look += 1; }
    res.json({
      from, to, today, bills: bills.length, sales: Math.round(bills.filter((b) => !b.cancelled).reduce((n, b) => n + b.total, 0)), kinds: tally(mine), usual, per100: Object.fromEntries(KINDS.map((k) => [k, by100(mine.filter((e) => e.kind === k).length, bills.length)])),
      people: [...people.values()].map((p) => ({ ...p, sales: Math.round(p.sales), off: Math.round(p.off), per100: p.bills >= 10 ? by100(p.n, p.bills) : null, usual: (oldBy[p.name] || 0) >= 30 ? by100(old.filter((e) => e.name === p.name).length, oldBy[p.name]) : null })).sort((a, b) => b.look - a.look || b.n - a.n || b.bills - a.bills),
      days, isNew: list.filter((e) => e.isNew).length, total: mine.length, rows: req.query.all === '1' ? mine : mine.slice(0, 600), rules: rules(), staffLimit: Number(BILLS.SETUP().maxDiscount) || 0,
    });
  });
  app.get('/api/admin/watch/count', admin, (req, res) => res.json({ count: all(true).filter((e) => e.isNew).length }));

  app.post('/api/admin/watch/seen', admin, json, async (req, res) => {
    const b = req.body || {}; const ids = (Array.isArray(b.ids) ? b.ids : []).map((v) => str(v, 120)).slice(0, 1000);
    const real = new Set(all().map((e) => e.id)); const good = ids.filter((id) => real.has(id)); if (!good.length) return bad(res, 'That entry was not found. Pull down to refresh the list.');
    const k = kept.get(); const seen = { ...k.seen }; const by = (req.session.owner && req.session.owner.name) || 'Arpana';
    for (const id of good) { if (b.on === false) delete seen[id]; else seen[id] = { at: seen[id] ? seen[id].at : now(), by: seen[id] ? seen[id].by : by, note: b.note === undefined ? (seen[id] || {}).note || '' : str(b.note, 400) }; }
    // Marks of entries that no longer exist are dropped once there are very many.
    const keys = Object.keys(seen); if (keys.length > 8000) for (const id of keys) if (!real.has(id)) delete seen[id];
    await kept.set({ ...k, seen });
    audit(who(req), b.on === false ? 'watch-unseen' : 'watch-seen', `${good.length}`);
    res.json({ ok: true, ids: good, seen: b.on === false ? null : seen[good[0]] });
  });
  app.put('/api/admin/watch/rules', admin, json, async (req, res) => {
    const next = { ...rules() };
    for (const [k, [lo, hi]] of Object.entries(LIMITS)) if (req.body && req.body[k] !== undefined) { const n = Math.round(Number(req.body[k])); if (!(n >= lo && n <= hi)) return bad(res, `Choose a number between ${lo} and ${hi}.`); next[k] = n; }
    await kept.set({ ...kept.get(), rules: next }); audit(who(req), 'watch-rules', JSON.stringify(next));
    res.json({ rules: next });
  });

  return {
    addToBackup(zip) { zip.addFile('owner-watch.json', Buffer.from(JSON.stringify(kept.get(), null, 1))); },
    // Marks and notes that are missing come back; those made since stay.
    async restoreFromBackup(read) {
      const o = read('owner-watch.json'); if (!o || typeof o.seen !== 'object' || !o.seen) return {};
      const k = kept.get(); const start = [k.start, o.start].filter((v) => typeof v === 'string' && v).sort()[0] || '';
      const good = Object.fromEntries(Object.entries(o.seen).filter(([id, v]) => id.length <= 120 && v && typeof v.at === 'string').map(([id, v]) => [id, { at: v.at, by: str(v.by, 60), note: str(v.note, 400) }]));
      const ok = Object.fromEntries(Object.keys(LIMITS).map((n) => [n, Number((o.rules || {})[n])]).filter(([n, v]) => v >= LIMITS[n][0] && v <= LIMITS[n][1]));
      await kept.set({ start, seen: { ...good, ...k.seen }, rules: { ...ok, ...k.rules } });
      return { watch: Object.keys(good).length };
    },
  };
};
