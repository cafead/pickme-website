'use strict';
/*
 * The sums behind Profit (server/owner/profit.js), without files or routes, so every rule can be checked with exact numbers
 * (tests/ipad/profit.js). Money is in rupees with paisa; what is added up is rounded to the paisa first, so a week is always
 * exactly its days together.
 */
const paisa = (n) => Math.round((Number(n) || 0) * 100) / 100;
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (d) => typeof d === 'string' && DAY.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && addDays(d, 0) === d;

/* ---------- amounts ---------- */
// What she types -> the small unit a recipe uses. A packet or bottle is written as what is in it (500 g, 750 ml, 12 pieces).
const UNITS = { g: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], litre: ['ml', 1000], piece: ['piece', 1], dozen: ['piece', 12] };
const SAME = { gram: 'g', grams: 'g', gm: 'g', kilo: 'kg', kilogram: 'kg', kgs: 'kg', l: 'litre', ltr: 'litre', liter: 'litre', liters: 'litre', litres: 'litre', pieces: 'piece', pcs: 'piece', pc: 'piece', dozens: 'dozen' };
const unitName = (u) => { const k = String(u || '').trim().toLowerCase(); return UNITS[k] ? k : SAME[k] || ''; };
const baseOf = (u) => (UNITS[u] ? UNITS[u][0] : '');
const inBase = (amount, u) => amount * UNITS[u][1];

/* ---------- prices with dates ---------- */
// The newest row that has begun on `day`; before the first one, the first one (she writes the price after opening the app).
function onDay(rows, day) {
  let hit = null; let first = null;
  for (const r of rows || []) {
    if (!first || r.from < first.from) first = r;
    if (r.from <= day && (!hit || r.from >= hit.from)) hit = r;
  }
  return hit || first;
}
// Rupees for one g, ml or piece on a day; null = no price yet.
function unitCost(ing, day) { const p = ing && onDay(ing.prices, day); return p ? p.price / inBase(p.amount, p.unit) : null; }
// 10% loss: of 100 g bought 90 g reach the cup, so 90 g in the recipe cost as much as 100 g.
const withLoss = (qty, loss) => qty / (1 - Math.min(95, Math.max(0, Number(loss) || 0)) / 100);

// What one portion costs on a day. { cost, lines: [{ ing, cost }], missing: [ingredient ids without a price] }. cost is null while something is missing.
function recipeCost(recipe, ings, day) {
  const missing = []; const lines = []; let sum = 0;
  for (const l of (recipe && recipe.lines) || []) {
    const u = unitCost(ings.get(l.ing), day);
    if (u === null) { missing.push(l.ing); lines.push({ ing: l.ing, cost: null }); continue; }
    const c = (u * withLoss(l.qty, l.loss)) / (recipe.makes || 1);
    sum += c; lines.push({ ing: l.ing, cost: c });
  }
  return { cost: lines.length && !missing.length ? sum : null, lines, missing };
}
// The lowest price, in steps of Rs 5, that keeps `margin` percent.
const priceFor = (cost, margin) => { const p = cost / (1 - margin / 100); return Math.ceil(Math.round(p * 1e6) / 5e6) * 5; };

/* ---------- months ---------- */
// The same table as public/js/bs.js. Rent and wages go by the Nepali month; she can choose English months.
const BS = {
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], 2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], 2084: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30],
  2085: [31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30], 2086: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30], 2087: [31, 31, 32, 31, 31, 31, 30, 30, 29, 30, 30, 30],
  2088: [30, 31, 32, 32, 30, 31, 30, 30, 29, 30, 30, 30], 2089: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30], 2090: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
};
const BS_START = '2025-04-14'; // 1 Baisakh 2082
const BS_NAMES = ['Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];
const AD_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const nepali = (() => {
  const out = []; let at = BS_START;
  for (const y of Object.keys(BS)) BS[y].forEach((n, m) => { out.push({ from: at, to: addDays(at, n - 1), days: n, name: `${BS_NAMES[m]} ${y}` }); at = addDays(at, n); });
  return out;
})();
function monthOf(day, kind) {
  if (kind !== 'en') { const m = nepali.find((x) => x.from <= day && day <= x.to); if (m) return m; }
  const [y, m] = day.split('-').map(Number); const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${day.slice(0, 7)}-01`, to: `${day.slice(0, 7)}-${n}`, days: n, name: `${AD_NAMES[m - 1]} ${y}` };
}
// The week begins on Sunday, as in Nepal.
function periodOf(day, by, kind) {
  if (by === 'day') return { from: day, to: day, days: 1, name: '' };
  if (by === 'month') return monthOf(day, kind);
  const from = addDays(day, -new Date(`${day}T00:00:00Z`).getUTCDay());
  return { from, to: addDays(from, 6), days: 7, name: '' };
}

/* ---------- costs that come every month or every day ---------- */
// A cost: { per: 'month' | 'day', to ('' = goes on), amounts: [{ from, amount }] }; it begins with its first amount. A month's amount is cut into its days so
// that the days together are exactly the amount (30 000 in 31 days: 967.74 and 967.75).
function costOn(c, day, kind) {
  const a = onDay(c.amounts, day);
  if (!a || a.from > day || (c.to && day > c.to)) return 0;
  if (c.per === 'day') return paisa(a.amount);
  const m = monthOf(day, kind); const k = daysBetween(m.from, day); const all = Math.round(a.amount * 100);
  return (Math.round((all * (k + 1)) / m.days) - Math.round((all * k) / m.days)) / 100;
}

/* ---------- a day ---------- */
// sales: [{ total, fee, lines: [{ key, qty, price }] }] of that day. costOfKey(key) = cost of one portion that day or null.
// share = the average part of the money that ingredients take (0 to 1) or null; estimate = use it for what has no recipe.
// A discount or points on a bill is taken off its dishes evenly, so dishes and delivery fees together are exactly the sales.
function dayFood(sales, costOfKey, share, estimate) {
  const d = { sales: 0, fees: 0, dishes: 0, known: 0, knownCost: 0, guessed: 0, count: sales.length, items: new Map() };
  for (const s of sales) {
    const gross = s.lines.reduce((n, l) => n + l.qty * l.price, 0);
    const net = s.total - s.fee;
    d.sales += s.total; d.fees += s.fee; d.dishes += net;
    for (const l of s.lines) {
      const money = gross > 0 ? (l.qty * l.price * net) / gross : 0;
      const cost = costOfKey(l.key);
      const it = d.items.get(l.key || `|${l.name}`) || { key: l.key, name: l.name, label: l.label, qty: 0, money: 0, cost: 0, known: cost !== null };
      it.qty += l.qty; it.money += money; if (cost !== null) it.cost += cost * l.qty;
      d.items.set(l.key || `|${l.name}`, it);
      if (cost !== null) { d.known += money; d.knownCost += cost * l.qty; }
    }
  }
  d.sales = paisa(d.sales); d.fees = paisa(d.fees); d.dishes = paisa(d.dishes); d.known = paisa(d.known); d.knownCost = paisa(d.knownCost);
  d.guessed = estimate && share !== null ? paisa(Math.max(0, d.dishes - d.known) * share) : 0;
  return d;
}

module.exports = { paisa, addDays, daysBetween, isDay, UNITS, unitName, baseOf, inBase, onDay, unitCost, withLoss, recipeCost, priceFor, monthOf, periodOf, costOn, dayFood };
