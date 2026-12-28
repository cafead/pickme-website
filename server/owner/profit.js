'use strict';
/*
 * Profit per dish and the real daily profit (extras 2 and 4 of the owner's iPad app, 28 Dec 2026). Owner only.
 *
 * owner-profit.json: ingredients (each with its prices and the day each began), recipes ("<item id>|<size>" as in Billing),
 * costs (wages, rent...), marks and rules (what kind an expense is) and three settings. The sums are in profit-sums.js.
 *
 * Real profit of a day = sales - ingredients of what was sold - that day's part of wages, rent... - other expenses.
 * - Sales are counted as /api/admin/summary does (server/customers.js): paid bills on the day they are paid, and website / app
 *   orders without a counted bill.
 * - Ingredients come from the recipes. An expense for milk is therefore not taken off again, and the paid rent neither: each
 *   expense is "food", "fixed" or "other", by itself or as the owner says. Only "other" is taken off.
 * - Until one dish that sells has a recipe, what was spent on ingredients stands in for it.
 *
 * Other parts (a supplier's bill with a new price) use app.locals.ownerProfit = { ingredients(), setPrice(id, price, unit, from) }.
 */
const crypto = require('crypto');
const PAID = require('../paid');
const fs = require('fs');
const path = require('path');
const M = require('./profit-sums');

const { paisa, addDays, isDay } = M;
const NP = 345 * 60e3;
const dayOf = (iso) => new Date(Date.parse(iso) + NP).toISOString().slice(0, 10);
const newId = (p) => p + crypto.randomBytes(6).toString('hex');
const COSTS = { wages: 'Wages', rent: 'Rent', electricity: 'Electricity', internet: 'Internet', gas: 'Gas', water: 'Water', other: 'Other' };
const WORDS = { // words in an expense that say which monthly cost it pays (English and Nepali in English letters)
  wages: /\b(salar(y|ies)|wages?|staff pay|talab)\b/, rent: /\b(rent|bhada)\b/, electricity: /\b(electric(ity)?|nea|bijuli|light bill)\b/,
  internet: /\b(internet|wi-?fi|worldlink|wlink|vianet)\b/, gas: /\b(gas|cylinder)\b/, water: /\b(water bill|water tanker|khanepani)\b/,
};
const FOOD = /\b(milk|dudh|sugar|chini|coffee|beans?|tea|chiya|eggs?|anda|bread|butter|cheese|cream|curd|yoghurt|yogurt|paneer|vegetables?|tarkari|fruits?|chicken|meat|masu|buff|sausages?|noodles?|ramen|flour|maida|rice|oil|tel|salt|spices?|masala|lemons?|bananas?|mint|juice|syrup|chocolate|cocoa|matcha|honey|ice|cold drinks?|coke|soda|groceries|grocery|kirana)\b/;
const THINGS = /\b(machines?|repair|service|cups?|mugs?|glass(es)?|jugs?|plates?|box(es)?|tables?|chairs?|fridge|freezer|spoons?)\b/; // "coffee machine repair" is not coffee
const GOODS = /\b(lids?|straws?|napkins?|tissues?|toilet|foil|cling film|wrap|gloves?|detergent|soap|phenyl|harpic|vim|cleaner|cleaning|bleach|sanitizer|brush|broom|mop|garbage|bags?|stirrers?|stickers?|candles?|toothpicks?)\b/; // on a supplier's bill, but in no dish
const NOT_FOOD = ['Packing', 'Cleaning and other']; // groups of the supplies list that are not in a dish

module.exports = function profit(x) {
  const { app, Store, json, str, bad, admin, who, DATA_DIR, content, orders, BILLS } = x;
  const store = new Store('owner-profit.json', { ingredients: [], recipes: {}, costs: [], marks: {}, rules: {}, settings: {} });
  const now = () => new Date().toISOString();
  const today = () => dayOf(now());
  const settings = () => Object.assign({ estimate: true, target: 65, months: 'np' }, store.get().settings);
  // server/cafe.js keeps these two to itself; it writes them whole, so they can be read again whenever they have changed.
  const read = new Map();
  function peek(file, empty) {
    const f = path.join(DATA_DIR, file);
    try {
      const st = fs.statSync(f); const mark = `${st.mtimeMs}:${st.size}`; const was = read.get(file);
      if (!was || was.mark !== mark) read.set(file, { mark, data: JSON.parse(fs.readFileSync(f, 'utf8')) });
    } catch { if (!read.has(file)) return empty; }
    return read.get(file).data;
  }
  const supplies = () => peek('supplies.json', { items: [] }).items || [];
  const expenses = () => (peek('expenses.json', { rows: [] }).rows || []).filter((r) => !r.void);

  /* ---------- what can be sold, and what was ---------- */
  const keyOf = (id, label) => `${id}|${label || ''}`;
  const nameKey = (name, label) => `${String(name || '').trim().toLowerCase()}|${String(label || '').trim().toLowerCase()}`;
  function menu() {
    const out = [];
    for (const g of (content.get().menu || {}).categories || []) for (const it of g.items || []) for (const p of it.prices || []) out.push({ key: keyOf(it.id, p.label), id: it.id, name: it.name, label: p.label || '', group: g.name, image: it.image || '', price: Number(p.price) || 0, kind: 'menu' });
    for (const it of (BILLS.SETUP().items || [])) out.push({ key: keyOf(it.id, ''), id: it.id, name: it.name, label: '', group: 'Only at the counter', image: it.image || '', price: Number(it.price) || 0, kind: 'counter' });
    return out;
  }
  // Every sale between two days, by day. Lines typed by hand find their dish by its name, else they stay without one.
  function sales(from, to, list) {
    const keys = new Set(list.map((d) => d.key)); const names = new Map(list.map((d) => [nameKey(d.name, d.label), d.key]));
    const recipes = store.get().recipes;
    const line = (l) => { const k = l.key || (l.itemId ? keyOf(l.itemId, l.label) : ''); return { key: keys.has(k) || recipes[k] ? k : names.get(nameKey(l.name, l.label)) || k, name: l.name, label: l.label || '', qty: Number(l.qty) || 0, price: Number(l.price) || 0 }; };
    const days = new Map(); let first = '';
    const add = (day, sale) => { if (!first || day < first) first = day; if (day < from || day > to) return; if (!days.has(day)) days.set(day, []); days.get(day).push(sale()); };
    const good = BILLS.book.get().bills.filter((b) => BILLS.counts(b));
    const billed = new Set(good.map((b) => b.orderId).filter(Boolean));
    for (const b of good) add(BILLS.payDay(b), () => ({ total: Number(b.total) || 0, fee: BILLS.feeOfBill(b), lines: (b.lines || []).filter((l) => l.name !== 'Delivery charge').map(line) }));
    for (const o of orders.get()) if (PAID.sold(o) && !billed.has(o.id)) add(dayOf(PAID.saleAt(o)), () => ({ total: Number(o.total) || 0, open: o.paid ? 0 : Number(o.total) || 0, fee: Number(o.deliveryFee) || 0, lines: (o.lines || []).map(line) }));
    return { days, first };
  }
  const ingMap = () => new Map(store.get().ingredients.map((i) => [i.id, i]));
  // Cost of one portion by dish and day, worked out once for each.
  function coster() {
    const ings = ingMap(); const recipes = store.get().recipes; const kept = new Map();
    return (key, day) => { const k = `${day} ${key}`; if (!kept.has(k)) kept.set(k, recipes[key] ? M.recipeCost(recipes[key], ings, day).cost : null); return kept.get(k); };
  }
  // The last 30 days: how much of the money ingredients take on average where the recipe is known.
  function month(book, cost) {
    const t = today(); const sum = { dishes: 0, known: 0, knownCost: 0 }; const items = new Map(); const byDay = [];
    for (let i = 29; i >= 0; i -= 1) {
      const day = addDays(t, -i); const d = M.dayFood(book.days.get(day) || [], (k) => cost(k, day), null, false);
      sum.dishes += d.dishes; sum.known += d.known; sum.knownCost += d.knownCost; byDay.push({ day, items: d.items });
      for (const [k, v] of d.items) { const it = items.get(k) || { ...v, qty: 0, money: 0, cost: 0 }; it.qty += v.qty; it.money += v.money; it.cost += v.cost; it.known = v.known; items.set(k, it); }
    }
    return { share: sum.known > 0 ? sum.knownCost / sum.known : null, items, byDay, ...sum };
  }

  /* ---------- expenses: food, fixed or other ---------- */
  const plainWhat = (s) => String(s || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z\u0900-\u097f ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const one = (s) => plainWhat(s).replace(/s\b/g, '');
  function sorter() {
    const d = store.get();
    const named = (list) => list.map((q) => one(q.name)).filter((n) => n.length > 2);
    const mine = named(d.ingredients); const food = named(supplies().filter((s) => !NOT_FOOD.includes(s.group)));
    // A monthly cost by its words ("gas cylinder"), when that cost is written.
    const cost = (what, day) => { for (const k of Object.keys(WORDS)) if (WORDS[k].test(what)) return d.costs.some((c) => c.kind === k && M.costOn(c, day, settings().months) > 0) ? 'fixed' : 'other'; return ''; };
    const group = new Map(supplies().map((s) => [s.id, s.group]));
    // The payment of a supplier's bill: its own lines say what was bought, and each kind gets its share of the money.
    // A bill without lines is food: that is what the cafe's suppliers bring.
    const shares = (e, day) => {
      const bills = app.locals.ownerBills; const lines = bills && bills.linesOf(e); if (!lines) return null;
      const sums = { food: 0, fixed: 0, other: 0 };
      for (const l of lines) {
        const what = plainWhat(`${l.name} ${l.meaning}`); const g = l.supplyId && group.get(l.supplyId);
        const k = cost(what, day) || (g ? (NOT_FOOD.includes(g) ? 'other' : 'food') : l.ingredientId ? 'food' : THINGS.test(what) || GOODS.test(what) ? 'other' : 'food');
        sums[k] += l.total;
      }
      const all = sums.food + sums.fixed + sums.other; if (!(all > 0)) return { food: e.amount, fixed: 0, other: 0 };
      const fixed = paisa((e.amount * sums.fixed) / all); const other = paisa((e.amount * sums.other) / all);
      return { food: paisa(e.amount - fixed - other), fixed, other };
    };
    return (e) => {
      if (d.marks[e.id]) return { kind: d.marks[e.id], by: 'you' };
      const what = plainWhat(e.what);
      if (d.rules[what]) return { kind: d.rules[what], by: 'rule' };
      const day = dayOf(e.at); const parts = shares(e, day);
      if (parts) { const kind = ['food', 'fixed', 'other'].sort((a, b) => parts[b] - parts[a])[0]; return { kind, by: 'bill', ...(parts[kind] < e.amount ? { parts } : {}) }; }
      const fixed = cost(what, day); if (fixed) return { kind: fixed, by: 'guess' };
      const words = ` ${one(e.what)} `; const has = (names) => names.some((n) => words.includes(` ${n} `));
      return { kind: has(mine) || (!THINGS.test(what) && (has(food) || FOOD.test(what))) ? 'food' : 'other', by: 'guess' };
    };
  }

  /* ---------- the real profit ---------- */
  function report(by, at) {
    const t = today(); const set = settings(); const d = store.get(); const list = menu();
    const span = M.periodOf(at, by, set.months); const until = span.to > t ? t : span.to; const len = M.daysBetween(span.from, until) + 1;
    // Beside it: the same weekday a week ago, or as many days from the start of the week or month before.
    const old = by === 'day' ? M.periodOf(addDays(at, -7), 'day') : M.periodOf(addDays(span.from, -1), by, set.months);
    const oldTo = by === 'day' ? old.to : [addDays(old.from, len - 1), old.to].sort()[0];
    const graph = by === 'day' ? addDays(at, -13) : span.from;
    const book = sales([addDays(t, -29), graph, old.from].sort()[0], t, list); const cost = coster();
    const m = month(book, cost); const kindOf = sorter(); const spent = expenses().flatMap((e) => { const r = { ...e, day: dayOf(e.at), ...kindOf(e) }; return r.parts ? Object.keys(r.parts).filter((k) => r.parts[k] > 0).map((k) => ({ ...r, kind: k, amount: r.parts[k] })) : [r]; });
    const bought = m.share === null; const kept = new Map();
    const oneDay = (day) => {
      if (kept.has(day)) return kept.get(day);
      const f = M.dayFood(book.days.get(day) || [], (k) => cost(k, day), m.share, set.estimate);
      const out = spent.filter((e) => e.day === day); const sum = (k) => paisa(out.filter((e) => e.kind === k).reduce((n, e) => n + e.amount, 0));
      const fixed = paisa(d.costs.reduce((n, c) => n + M.costOn(c, day, set.months), 0));
      const food = bought ? sum('food') : paisa(f.knownCost + f.guessed); const other = sum('other');
      const r = { ...f, open: paisa((book.days.get(day) || []).reduce((n, s) => n + (s.open || 0), 0)), day, food, fixed, other, profit: paisa(f.sales - food - fixed - other) };
      kept.set(day, r); return r;
    };
    const range = (a, b) => { const r = []; for (let x1 = a; x1 <= b; x1 = addDays(x1, 1)) r.push(oneDay(x1)); return r; };
    const total = (rows, k) => paisa(rows.reduce((n, r) => n + r[k], 0));
    const rows = range(span.from, until); const before = range(old.from, oldTo);
    const missing = new Map();
    for (const r of rows) for (const [k, it] of r.items) if (!it.known) { const q = missing.get(k) || { key: it.key, name: it.name, label: it.label, qty: 0, money: 0 }; q.qty += it.qty; q.money += it.money; missing.set(k, q); }
    const sellable = new Set(list.map((q) => q.key)); const dishes = total(rows, 'dishes'); const known = total(rows, 'known');
    const perDay = paisa(d.costs.reduce((n, c) => n + M.costOn(c, until, set.months), 0));
    return {
      by, today: t, first: book.first, from: span.from, to: span.to, until, name: span.name, days: rows.length,
      sums: { count: total(rows, 'count'), sales: total(rows, 'sales'), open: total(rows, 'open'), fees: total(rows, 'fees'), food: total(rows, 'food'), known: total(rows, 'knownCost'), guessed: total(rows, 'guessed'), fixed: total(rows, 'fixed'), other: total(rows, 'other'), profit: total(rows, 'profit') },
      before: { from: old.from, to: oldTo, sales: total(before, 'sales'), profit: total(before, 'profit') },
      sure: { covered: dishes > 0 ? known / dishes : null, share: m.share, estimate: set.estimate, bought, missing: [...missing.values()].sort((a, b) => b.money - a.money).slice(0, 8).map((q) => ({ ...q, money: paisa(q.money), menu: sellable.has(q.key) })) },
      fixed: d.costs.map((c) => ({ id: c.id, name: c.name, kind: c.kind, amount: paisa(rows.reduce((n, r) => n + M.costOn(c, r.day, set.months), 0)) })).filter((c) => c.amount > 0).sort((a, b) => b.amount - a.amount),
      spent: ['food', 'fixed', 'other'].reduce((o, k) => ({ ...o, [k]: paisa(spent.filter((e) => e.kind === k && e.day >= span.from && e.day <= until).reduce((n, e) => n + e.amount, 0)) }), {}),
      others: spent.filter((e) => e.kind === 'other' && e.day >= span.from && e.day <= until).map((e) => ({ id: e.id, what: e.what, amount: e.amount, day: e.day })).sort((a, b) => b.amount - a.amount).slice(0, 12),
      graph: range(graph, until).map((r) => ({ day: r.day, sales: r.sales, food: r.food, fixed: r.fixed, other: r.other, profit: r.profit })),
      even: perDay > 0 && m.share !== null && m.share < 1 ? { fixed: perDay, sales: Math.ceil(perDay / (1 - m.share)) } : null,
      ready: { recipes: Object.keys(d.recipes).length, costs: d.costs.length },
    };
  }
  app.get('/api/admin/profit/report', admin, (req, res) => {
    const by = ['day', 'week', 'month'].includes(req.query.by) ? req.query.by : 'day'; const t = today();
    res.json(report(by, isDay(req.query.at) && req.query.at < t && req.query.at > '2020-01-01' ? req.query.at : t));
  });

  /* ---------- dishes ---------- */
  const nameOf = (d) => d.name + (d.label ? ` (${d.label})` : '');
  function dishes() {
    const list = menu(); const d = store.get(); const t = today(); const ings = ingMap(); const cost = coster();
    const m = month(sales(addDays(t, -29), t, list), cost);
    for (const [key, r] of Object.entries(d.recipes)) if (!list.some((q) => q.key === key)) list.push({ key, id: key.split('|')[0], name: r.name || 'Taken off the menu', label: r.label || '', group: 'No longer on the menu', image: '', price: 0, kind: 'gone' });
    const rows = list.map((q) => {
      const r = d.recipes[q.key]; const c = r ? M.recipeCost(r, ings, t) : null; const s = m.items.get(q.key) || { qty: 0, money: 0, cost: 0 };
      const ok = Boolean(c && c.cost !== null); const price = q.price;
      return { ...q, recipe: r ? { lines: r.lines, makes: r.makes, note: r.note || '', at: r.at } : null, parts: c ? c.lines.map((l) => ({ ing: l.ing, cost: l.cost })) : [], missing: c ? c.missing.map((i) => (ings.get(i) || {}).name || 'An ingredient') : [],
        cost: ok ? c.cost : null, each: ok && price > 0 ? price - c.cost : null, margin: ok && price > 0 ? ((price - c.cost) / price) * 100 : null,
        sold: s.qty, money: paisa(s.money), made: ok ? paisa(s.money - s.cost) : null };
    });
    const best = rows.filter((r) => r.sold > 0 && r.kind !== 'gone').sort((a, b) => b.sold - a.sold || b.money - a.money);
    return { rows, best: best.slice(0, 15).map((r) => r.key), next: best.slice(15).filter((r) => !r.recipe).slice(0, 15).map((r) => r.key), covered: m.dishes > 0 ? m.known / m.dishes : null, share: m.share, target: settings().target, days: 30 };
  }
  app.get('/api/admin/profit/dishes', admin, (req, res) => res.json(dishes()));
  const known = (key) => typeof key === 'string' && (menu().find((q) => q.key === key) || (store.get().recipes[key] && { key, name: store.get().recipes[key].name, label: store.get().recipes[key].label }));
  const keep = async (d, key, q, r, req) => { d.recipes[key] = { name: q.name, label: q.label || '', lines: r.lines, makes: r.makes || 1, note: r.note || '', at: now(), by: who(req) }; await store.set(d); };
  app.put('/api/admin/profit/recipes', admin, json, async (req, res) => {
    const b = req.body; const q = known(b.key); const ings = ingMap();
    if (!q) return res.status(404).json({ error: 'That dish is no longer on the menu.' });
    const lines = (Array.isArray(b.lines) ? b.lines : []).slice(0, 60).map((l) => ({ ing: str(l && l.ing, 40), qty: Math.round(Number(l && l.qty) * 1000) / 1000, loss: Math.round((Number(l && l.loss) || 0) * 10) / 10 }));
    if (!lines.length) return bad(res, 'Add at least one ingredient.');
    for (const l of lines) {
      const i = ings.get(l.ing);
      if (!i) return bad(res, 'One of the ingredients is no longer in the list. Take that line off and add it again.');
      if (!(l.qty > 0 && l.qty <= 1e6)) return bad(res, `Write how much ${i.name} goes in.`);
      if (!(l.loss >= 0 && l.loss <= 90)) return bad(res, `The loss of ${i.name} must be between 0 and 90%.`);
    }
    const makes = b.makes === undefined ? 1 : Number(b.makes);
    if (!(makes > 0 && makes <= 1000)) return bad(res, 'Write how many portions this recipe makes.');
    await keep(store.get(), b.key, q, { lines, makes, note: str(b.note, 1000) }, req);
    res.json({ ok: true });
  });
  // Bought ready, or she knows what one costs: one ingredient with that price stands for the whole dish.
  app.post('/api/admin/profit/recipes/ready', admin, json, async (req, res) => {
    const q = known(req.body.key); if (!q) return res.status(404).json({ error: 'That dish is no longer on the menu.' });
    const p = priceRow({ ...req.body, unit: 'piece' }, req); if (p.error) return bad(res, p.error);
    const d = store.get(); const r = d.recipes[q.key];
    let i = r && r.lines.length === 1 ? d.ingredients.find((v) => v.id === r.lines[0].ing && v.ready === q.key) : d.ingredients.find((v) => v.ready === q.key);
    if (!i) { const n = nameOf(q); i = { id: newId('in_'), name: d.ingredients.some((v) => v.name.toLowerCase() === n.toLowerCase()) ? `${n}, ready` : n, unit: 'piece', supplyId: '', ready: q.key, prices: [], at: now() }; d.ingredients.push(i); }
    putPrice(i, p.row);
    await keep(d, q.key, q, { lines: [{ ing: i.id, qty: 1, loss: 0 }], makes: 1 }, req);
    res.json({ ok: true });
  });
  // The same recipe for another size or dish, bigger or smaller.
  app.post('/api/admin/profit/recipes/copy', admin, json, async (req, res) => {
    const d = store.get(); const r = d.recipes[req.body.from]; const scale = req.body.scale === undefined ? 1 : Number(req.body.scale);
    const to = (Array.isArray(req.body.to) ? req.body.to : []).slice(0, 40).map((k) => known(k)).filter((q) => q && q.key !== req.body.from);
    if (!r) return res.status(404).json({ error: 'That recipe is no longer there.' });
    if (!to.length) return bad(res, 'Choose where the recipe goes.');
    if (!(scale >= 0.01 && scale <= 100)) return bad(res, 'The size must be between 0.01 and 100 times.');
    const there = to.filter((q) => d.recipes[q.key]);
    if (there.length && !req.body.replace) return res.status(409).json({ error: `${there.map(nameOf).join(', ')} already ${there.length === 1 ? 'has' : 'have'} a recipe.`, code: 'exists' });
    for (const q of to) await keep(d, q.key, q, { lines: r.lines.map((l) => ({ ...l, qty: Math.max(0.001, Math.round(l.qty * scale * 1000) / 1000) })), makes: r.makes, note: r.note }, req);
    res.json({ ok: true, count: to.length });
  });
  app.delete('/api/admin/profit/recipes', admin, async (req, res) => { const d = store.get(); delete d.recipes[String(req.query.key || '')]; await store.set(d); res.json({ ok: true }); });

  /* ---------- ingredients and their prices ---------- */
  function priceRow(b, req, source = 'you') {
    const price = paisa(b.price); const amount = b.amount === undefined || b.amount === '' ? 1 : Number(b.amount); const unit = M.unitName(b.unit); const from = b.from ? b.from : today();
    if (!(price > 0 && price <= 1e6)) return { error: 'Write what it costs, in rupees.' };
    if (!(amount > 0 && amount <= 1e6)) return { error: 'Write how much you get for that price.' };
    if (!unit) return { error: 'Choose kg, g, litre, ml, piece or dozen.' };
    if (!isDay(from) || from > addDays(today(), 366)) return { error: 'Choose the day from which this price counts.' };
    return { row: { id: newId('p_'), from, price, amount, unit, at: now(), by: req ? who(req) : 'bill', source } };
  }
  // One price a day: writing it again on the same day corrects it.
  function putPrice(i, row) { i.unit = M.baseOf(row.unit); i.prices = [...i.prices.filter((p) => p.from !== row.from), row].sort((a, b) => (a.from < b.from ? 1 : -1)); }
  const usedIn = (id) => Object.entries(store.get().recipes).filter(([, r]) => r.lines.some((l) => l.ing === id)).map(([key, r]) => ({ key, name: nameOf(r) }));
  const ingView = (i) => { const t = today(); const p = M.onDay(i.prices, t); return { ...i, now: p ? { price: p.price, amount: p.amount, unit: p.unit, from: p.from } : null, cost: M.unitCost(i, t), used: usedIn(i.id) }; };
  app.get('/api/admin/profit/ingredients', admin, (req, res) => {
    const t = today(); const ings = ingMap(); const recipes = store.get().recipes; const use = new Map();
    // How much of each was needed for what was sold in the last 30 days, and its money.
    for (const { day, items } of month(sales(addDays(t, -29), t, menu()), coster()).byDay) for (const it of items.values()) {
      const r = it.key && recipes[it.key]; if (!r) continue;
      for (const l of r.lines) { const q = (M.withLoss(l.qty, l.loss) / r.makes) * it.qty; const u = use.get(l.ing) || { qty: 0, money: 0 }; u.qty += q; u.money += q * (M.unitCost(ings.get(l.ing), day) || 0); use.set(l.ing, u); }
    }
    const linked = new Set(store.get().ingredients.map((i) => i.supplyId).filter(Boolean)); const sup = supplies();
    res.json({
      rows: store.get().ingredients.map((i) => { const u = use.get(i.id) || { qty: 0, money: 0 }; const s = sup.find((q) => q.id === i.supplyId); return { ...ingView(i), supply: s ? { id: s.id, name: s.name, left: s.left, unit: s.unit } : null, use30: { qty: Math.round(u.qty * 100) / 100, money: paisa(u.money) } }; }),
      supplies: sup.filter((s) => !linked.has(s.id)).map((s) => ({ id: s.id, name: s.name, unit: s.unit, group: s.group, food: !NOT_FOOD.includes(s.group) })),
    });
  });
  app.post('/api/admin/profit/ingredients', admin, json, async (req, res) => {
    const b = req.body; const d = store.get(); const s = b.supplyId ? supplies().find((q) => q.id === b.supplyId) : null;
    const name = str(b.name, 60) || (s ? s.name : '');
    if (!name) return bad(res, 'Write the name of the ingredient.');
    if (d.ingredients.some((i) => i.name.toLowerCase() === name.toLowerCase())) return bad(res, `${name} is already in the list.`);
    if (d.ingredients.length >= 600) return bad(res, 'The list is full (600 ingredients).');
    const hasPrice = b.price !== undefined && b.price !== '' && b.price !== null; const p = hasPrice ? priceRow(b, req) : null;
    if (p && p.error) return bad(res, p.error);
    const unit = M.unitName(b.unit); if (!unit) return bad(res, 'Choose kg, g, litre, ml, piece or dozen.');
    const same = s || supplies().find((q) => q.name.toLowerCase() === name.toLowerCase());
    const i = { id: newId('in_'), name, unit: M.baseOf(unit), supplyId: same && !d.ingredients.some((q) => q.supplyId === same.id) ? same.id : '', prices: [], at: now() };
    if (p) putPrice(i, p.row);
    d.ingredients.push(i); await store.set(d);
    res.json({ ok: true, ingredient: ingView(i) });
  });
  const ing = (req, res) => { const i = store.get().ingredients.find((q) => q.id === req.params.id); if (!i) res.status(404).json({ error: 'That ingredient is no longer in the list.' }); return i; };
  app.patch('/api/admin/profit/ingredients/:id', admin, json, async (req, res) => {
    const i = ing(req, res); if (!i) return undefined; const d = store.get(); const b = req.body;
    if (b.name !== undefined) { const n = str(b.name, 60); if (!n) return bad(res, 'Write the name of the ingredient.'); if (d.ingredients.some((q) => q !== i && q.name.toLowerCase() === n.toLowerCase())) return bad(res, `${n} is already in the list.`); i.name = n; }
    if (b.supplyId !== undefined) { const id = str(b.supplyId, 40); if (id && !supplies().some((s) => s.id === id)) return bad(res, 'That thing is no longer in the supplies list.'); if (id && d.ingredients.some((q) => q !== i && q.supplyId === id)) return bad(res, 'Another ingredient is already linked to it.'); i.supplyId = id; }
    await store.set(d); return res.json({ ok: true, ingredient: ingView(i) });
  });
  app.delete('/api/admin/profit/ingredients/:id', admin, async (req, res) => {
    const i = ing(req, res); if (!i) return undefined; const used = usedIn(i.id);
    if (used.length) return res.status(409).json({ error: `${i.name} is in ${used.length} ${used.length === 1 ? 'recipe' : 'recipes'} (${used.slice(0, 3).map((u) => u.name).join(', ')}${used.length > 3 ? '...' : ''}). Take it out of them first.`, code: 'used' });
    const d = store.get(); d.ingredients = d.ingredients.filter((q) => q !== i); await store.set(d); return res.json({ ok: true });
  });
  // A litre can never become a kilo once a recipe counts in ml.
  const fits = (i, unit) => M.baseOf(unit) === i.unit || (!usedIn(i.id).length && !i.prices.length);
  const wrongUnit = (i) => `${i.name} is measured in ${{ g: 'grams or kilos', ml: 'ml or litres', piece: 'pieces' }[i.unit]}. Write the price that way.`;
  app.post('/api/admin/profit/ingredients/:id/price', admin, json, async (req, res) => {
    const i = ing(req, res); if (!i) return undefined; const p = priceRow(req.body, req); if (p.error) return bad(res, p.error);
    if (!fits(i, p.row.unit)) return bad(res, wrongUnit(i));
    putPrice(i, p.row); await store.set(store.get()); return res.json({ ok: true, ingredient: ingView(i) });
  });
  app.delete('/api/admin/profit/ingredients/:id/price/:price', admin, async (req, res) => {
    const i = ing(req, res); if (!i) return undefined; i.prices = i.prices.filter((p) => p.id !== req.params.price); await store.set(store.get()); return res.json({ ok: true, ingredient: ingView(i) });
  });

  /* ---------- wages, rent and the like ---------- */
  const costView = (c) => { const t = today(); const from = c.amounts.reduce((m, a) => (!m || a.from < m ? a.from : m), ''); const a = M.onDay(c.amounts, t); return { ...c, from, amount: a ? a.amount : 0, today: M.costOn(c, t, settings().months), ended: Boolean(c.to && c.to < t) }; };
  app.get('/api/admin/profit/costs', admin, (req, res) => {
    const t = today(); const set = settings(); const m = M.monthOf(t, set.months); const rows = store.get().costs.map(costView); let sum = 0;
    for (let x1 = m.from; x1 <= m.to; x1 = addDays(x1, 1)) sum += store.get().costs.reduce((n, c) => n + M.costOn(c, x1, set.months), 0);
    res.json({ rows, day: paisa(rows.reduce((n, c) => n + c.today, 0)), month: { ...m, amount: paisa(sum) }, first: sales(t, t, []).first, months: set.months, today: t });
  });
  const amountOf = (b) => { const amount = paisa(b.amount); const from = b.from || today(); return !(amount > 0 && amount <= 1e8) ? { error: 'Write the amount in rupees.' } : !isDay(from) ? { error: 'Choose the day it begins.' } : { row: { from, amount, at: now() } }; };
  app.post('/api/admin/profit/costs', admin, json, async (req, res) => {
    const b = req.body; const d = store.get(); if (!COSTS[b.kind]) return bad(res, 'Choose what kind of cost it is.');
    const name = str(b.name, 60) || (b.kind === 'wages' || b.kind === 'other' ? '' : COSTS[b.kind]); if (!name) return bad(res, b.kind === 'wages' ? 'Write whose wages these are.' : 'Write what it is.');
    const a = amountOf(b); if (a.error) return bad(res, a.error); if (d.costs.length >= 200) return bad(res, 'The list is full (200 costs).');
    d.costs.push({ id: newId('c_'), kind: b.kind, name, per: b.per === 'day' ? 'day' : 'month', to: '', amounts: [a.row], at: now() });
    await store.set(d); return res.json({ ok: true });
  });
  const costOf = (req, res) => { const c = store.get().costs.find((q) => q.id === req.params.id); if (!c) res.status(404).json({ error: 'That cost is no longer in the list.' }); return c; };
  app.patch('/api/admin/profit/costs/:id', admin, json, async (req, res) => {
    const c = costOf(req, res); if (!c) return undefined; const b = req.body;
    if (b.to !== undefined) { if (b.to && (!isDay(b.to) || b.to < costView(c).from)) return bad(res, 'The last day must be after the first day.'); c.to = b.to || ''; }
    if (b.name !== undefined) { const n = str(b.name, 60); if (!n) return bad(res, 'Write a name.'); c.name = n; }
    if (b.per !== undefined) c.per = b.per === 'day' ? 'day' : 'month';
    await store.set(store.get()); return res.json({ ok: true });
  });
  // A rise: the new amount counts from its day, the days before keep the old one.
  app.post('/api/admin/profit/costs/:id/amount', admin, json, async (req, res) => {
    const c = costOf(req, res); if (!c) return undefined; const a = amountOf(req.body); if (a.error) return bad(res, a.error);
    c.amounts = [...c.amounts.filter((q) => q.from !== a.row.from), a.row].sort((p, q) => (p.from < q.from ? 1 : -1)); await store.set(store.get()); return res.json({ ok: true });
  });
  app.delete('/api/admin/profit/costs/:id/amount', admin, async (req, res) => {
    const c = costOf(req, res); if (!c) return undefined; const left = c.amounts.filter((q) => q.from !== req.query.from);
    if (!left.length) return bad(res, 'This is the only amount. Delete the whole cost instead.'); c.amounts = left; await store.set(store.get()); return res.json({ ok: true });
  });
  app.delete('/api/admin/profit/costs/:id', admin, async (req, res) => { const d = store.get(); d.costs = d.costs.filter((c) => c.id !== req.params.id); await store.set(d); res.json({ ok: true }); });

  /* ---------- sorting the expenses, settings ---------- */
  app.get('/api/admin/profit/expenses', admin, (req, res) => {
    const t = today(); const to = isDay(req.query.to) ? req.query.to : t; const from = isDay(req.query.from) ? req.query.from : addDays(t, -29); const kindOf = sorter();
    const rows = expenses().map((e) => ({ id: e.id, at: e.at, day: dayOf(e.at), amount: e.amount, what: e.what, method: e.method, name: e.name, note: e.note || '', ...kindOf(e) })).filter((e) => e.day >= from && e.day <= to).reverse();
    res.json({ from, to, rows: rows.slice(0, 1000), sums: ['food', 'fixed', 'other'].reduce((o, k) => ({ ...o, [k]: paisa(rows.reduce((n, r) => n + (r.parts ? r.parts[k] : r.kind === k ? r.amount : 0), 0)) }), {}) });
  });
  app.post('/api/admin/profit/expenses/:id', admin, json, async (req, res) => {
    const e = expenses().find((q) => q.id === req.params.id); const { kind } = req.body;
    if (!e) return res.status(404).json({ error: 'That expense is no longer in the list.' });
    if (!['food', 'fixed', 'other'].includes(kind)) return bad(res, 'Choose ingredients, monthly cost or other.');
    const d = store.get(); const what = plainWhat(e.what); d.marks[e.id] = kind;
    if (req.body.same && what) { d.rules[what] = kind; for (const q of expenses()) if (q.id !== e.id && plainWhat(q.what) === what) delete d.marks[q.id]; }
    await store.set(d); return res.json({ ok: true });
  });
  app.get('/api/admin/profit/settings', admin, (req, res) => res.json(settings()));
  app.put('/api/admin/profit/settings', admin, json, async (req, res) => {
    const b = req.body; const d = store.get(); const s = settings();
    if (b.estimate !== undefined) s.estimate = Boolean(b.estimate);
    if (b.target !== undefined) { const n = Math.round(Number(b.target)); if (!(n >= 5 && n <= 95)) return bad(res, 'The margin must be between 5 and 95%.'); s.target = n; }
    if (b.months !== undefined) s.months = b.months === 'en' ? 'en' : 'np';
    d.settings = s; await store.set(d); return res.json(s);
  });

  /* ---------- for the other parts ---------- */
  const ownerProfit = {
    // [{ id, name, supplyId, unit: 'g' | 'ml' | 'piece', now: { price, amount, unit, from } | null, cost (Rs for one g, ml or piece) }]
    ingredients: () => store.get().ingredients.map(ingView).map(({ id, name, supplyId, unit, now: p, cost }) => ({ id, name, supplyId, unit, now: p, cost })),
    // id = an ingredient or a supply linked to one. price = Rs for `unit`: 'litre', '500 g', { amount: 500, unit: 'g' }, or a word like
    // 'packet' (or nothing) for the same pack as the price before. from = 'YYYY-MM-DD', today when left out.
    // Gives { ok, changed, was, now } or { ok: false, error }.
    // `ref` says which step of a supplier's bill wrote the price, so that step can be taken back.
    async setPrice(id, price, unit, from, ref) {
      const i = store.get().ingredients.find((q) => q.id === id || (id && q.supplyId === id)); if (!i) return { ok: false, error: 'This is not one of the ingredients.' };
      const was = ingView(i).now; let pack = unit && typeof unit === 'object' ? unit : null;
      if (!pack) { const m = String(unit || '').trim().match(/^([\d.]+)?\s*([a-z]+)?$/i); const u = m && M.unitName(m[2]); pack = u ? { amount: m[1] === undefined ? 1 : Number(m[1]), unit: u } : was && { amount: was.amount * (m && m[1] ? Number(m[1]) : 1), unit: was.unit }; }
      if (!pack) return { ok: false, error: `Say how much ${i.name} is in the pack.` };
      const p = priceRow({ price, amount: pack.amount, unit: pack.unit, from: from || undefined }, null, 'bill'); if (p.error) return { ok: false, error: p.error };
      if (!fits(i, p.row.unit)) return { ok: false, error: wrongUnit(i) };
      const before = M.onDay(i.prices, p.row.from); const same = before && before.from <= p.row.from && Math.abs(before.price / M.inBase(before.amount, before.unit) - p.row.price / M.inBase(p.row.amount, p.row.unit)) < 1e-9;
      if (!same) { if (ref) { const old = i.prices.find((q) => q.from === p.row.from); p.row.ref = ref; if (old) p.row.was = old.ref ? old.was : old; } putPrice(i, p.row); await store.set(store.get()); }
      return { ok: true, changed: !same, was, now: ingView(i).now };
    },
    // The bill was deleted or corrected: its price goes, the one before counts again. An only price stays, else the dish has none.
    async dropPrice(ref) {
      const i = store.get().ingredients.find((q) => q.prices.some((p) => p.ref === ref)); if (!i) return { ok: true, changed: false };
      const p = i.prices.find((q) => q.ref === ref); if (!p.was && i.prices.length < 2) return { ok: true, changed: false };
      i.prices = i.prices.flatMap((q) => (q !== p ? [q] : p.was ? [p.was] : [])); await store.set(store.get()); return { ok: true, changed: true };
    },
  };
  app.locals.ownerProfit = ownerProfit;

  /* ---------- backups: what is missing comes back, nothing here is overwritten ---------- */
  return {
    ...ownerProfit,
    async renameKeys(list) {
      const d = store.get(); const recipes = { ...d.recipes }; let n = 0;
      for (const [a, b] of list) if (recipes[a]) { if (!recipes[b]) recipes[b] = { ...recipes[a], label: b.slice(b.indexOf('|') + 1) }; delete recipes[a]; n += 1; }
      if (n) await store.set({ ...d, recipes });
    },
    addToBackup(zip) { zip.addFile('owner-profit.json', Buffer.from(JSON.stringify(store.get(), null, 1))); },
    async restoreFromBackup(readFile) {
      const old = readFile('owner-profit.json'); if (!old || !Array.isArray(old.ingredients)) return {};
      const d = store.get(); const lack = (mine, his) => mine.concat((his || []).filter((r) => r && r.id && !mine.some((m) => m.id === r.id)));
      const n = Object.keys(old.recipes || {}).filter((k) => !d.recipes[k]).length;
      await store.set({ ingredients: lack(d.ingredients, old.ingredients), recipes: { ...old.recipes, ...d.recipes }, costs: lack(d.costs, old.costs), marks: { ...old.marks, ...d.marks }, rules: { ...old.rules, ...d.rules }, settings: { ...old.settings, ...d.settings } });
      return n ? { recipes: n } : {};
    },
  };
};
