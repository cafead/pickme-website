'use strict';
/*
 * The sums behind the supplier bills: pure functions, no files and no network (tests/ipad/supplier-bills.js checks them).
 *
 * What a thing costs = its total on the bill with its share of the bill's discount and VAT, divided by how much came. So a
 * bill with VAT and one without can be compared. A line matched to a thing in the supplies is compared over all suppliers, in
 * that thing's own unit (`per` = how many of them are in one of the bill's units). A line without a match is compared only
 * with the same words from the same supplier.
 */
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const has = (n) => typeof n === 'number' && Number.isFinite(n);
const norm = (s) => String(s || '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

// How people write a unit, and the one word the cafe uses for it. Anything else stays as it was written.
const UNIT = {
  kg: 'kg kgs kilo kilos kilogram kilograms केजी किलो किग्रा', g: 'g gm gms gram grams ग्राम ग्रा', litre: 'l lt ltr ltrs liter liters litre litres लिटर लीटर लि', ml: 'ml मिलि मिली', piece: 'piece pieces pc pcs nos no pic वटा गोटा थान', packet: 'packet packets pkt pkts pouch प्याकेट पोका',
  pack: 'pack packs', bottle: 'bottle bottles btl btls बोतल', box: 'box boxes bx बक्स', carton: 'carton cartons ctn ctns case cases cartoon कार्टुन', crate: 'crate crates क्रेट', sack: 'sack sacks bora बोरा', dozen: 'dozen doz dz दर्जन', tray: 'tray trays crt ट्रे', bag: 'bag bags', roll: 'roll rolls',
  can: 'can cans tin tins', jar: 'jar jars', cylinder: 'cylinder cylinders सिलिन्डर', bunch: 'bunch bunches मुठा', loaf: 'loaf loaves',
};
const WORD = new Map(Object.entries(UNIT).flatMap(([u, all]) => all.split(' ').map((w) => [w, u])));
const UNITS = Object.keys(UNIT);
const unitOf = (s) => { const w = norm(s); return WORD.get(w) || WORD.get(w.replace(/ /g, '')) || w.slice(0, 20); }; // "K.G." and "के.जी." too
const TURN = { 'g>kg': 0.001, 'kg>g': 1000, 'ml>litre': 0.001, 'litre>ml': 1000, 'dozen>piece': 12 };
// How many `to` are in one `from`; null when nobody can know (a carton of juice).
const turn = (from, to) => { const a = unitOf(from), b = unitOf(to); return a && a === b ? 1 : TURN[`${a}>${b}`] || null; };

const lineTotal = (l) => (has(l.total) ? l.total : has(l.qty) && has(l.price) ? r2(l.qty * l.price) : 0);
const perOf = (l) => (l.supplyId ? (has(l.per) && l.per > 0 ? l.per : turn(l.unit, l.supplyUnit)) : null);

function sums(b) {
  const lines = b.lines || [];
  const sum = r2(lines.reduce((n, l) => n + lineTotal(l), 0));
  const adds = r2(sum - (b.discount || 0) + (b.vat || 0));
  const diff = has(b.total) && sum > 0 ? r2(b.total - adds) : 0;
  return { sum, adds, diff: Math.abs(diff) <= 1 ? 0 : diff, factor: sum > 0 && adds > 0 ? adds / sum : 1 }; // up to Rs 1: rounding on the bill
}
// "3 × 120 is 360, but the bill says 380": the money that a line should come to, when it does not.
const lineOff = (l) => { if (!has(l.qty) || !has(l.price) || !has(l.total)) return null; const made = r2(l.qty * l.price); return Math.abs(made - l.total) > 1 ? made : null; };

const keyOf = (b, l) => (l.supplyId && perOf(l) ? `s:${l.supplyId}` : `n:${b.supplierId || norm(b.supplier)}|${norm(l.meaning || l.name)}|${unitOf(l.unit)}`);
// What one line says about a price, or null when it says nothing (no amount, no words).
function priceOf(b, l, factor) {
  const total = lineTotal(l);
  if (!has(l.qty) || l.qty <= 0 || total <= 0 || !norm(l.meaning || l.name)) return null;
  const per = perOf(l) || 1; const own = l.supplyId && perOf(l);
  return { key: keyOf(b, l), name: own ? l.supplyName || l.meaning || l.name : l.meaning || l.name, unit: own ? l.supplyUnit : l.unit || 'piece', qty: r2(l.qty * per), price: Math.round((total * factor) / (l.qty * per) * 1e4) / 1e4 };
}
const pct = (now, was) => (was > 0 ? Math.round(((now - was) / was) * 1000) / 10 : 0);
const moved = (now, was) => Math.abs(pct(now, was)) >= 0.5;

// Every price ever paid, by thing: Map key -> { key, name, unit, rows: [{ billId, lineId, date, supplierId, supplier, qty, price }] } from old to new.
function things(bills) {
  const all = new Map();
  const list = bills.filter((b) => b.status === 'saved' && !b.deletedAt).sort((a, b) => a.date.localeCompare(b.date) || String(a.savedAt).localeCompare(String(b.savedAt)));
  for (const b of list) {
    const { factor } = sums(b);
    for (const l of b.lines) {
      const p = priceOf(b, l, factor);
      if (!p) continue;
      const t = all.get(p.key) || { key: p.key, rows: [] };
      t.name = p.name; t.unit = p.unit;
      t.rows.push({ billId: b.id, no: b.no, lineId: l.id, date: b.date, supplierId: b.supplierId, supplier: b.supplier, qty: p.qty, price: p.price });
      all.set(p.key, t);
    }
  }
  return all;
}
// The price before this one: from the same supplier if there is one, else from anybody. Only bills up to its date count.
function before(thing, b, price) {
  const rows = thing ? thing.rows.filter((r) => r.billId !== b.id && r.date <= (b.date || '9999')) : [];
  const own = rows.filter((r) => r.supplierId && r.supplierId === b.supplierId);
  const last = own[own.length - 1] || rows[rows.length - 1];
  return last ? { was: last.price, date: last.date, supplier: last.supplier, same: Boolean(own.length), pct: pct(price, last.price), moved: moved(price, last.price), billId: last.billId } : null;
}
// The last time a thing's price changed: from what, to what, since when.
function lastMove(rows) {
  for (let i = rows.length - 1; i > 0; i -= 1) if (moved(rows[i].price, rows[i - 1].price)) return { was: rows[i - 1].price, now: rows[i].price, pct: pct(rows[i].price, rows[i - 1].price), since: rows[i].date, until: rows[i - 1].date, other: rows[i].supplierId !== rows[i - 1].supplierId };
  return null;
}
module.exports = { r2, has, norm, unitOf, UNITS, turn, lineTotal, perOf, sums, lineOff, keyOf, priceOf, pct, moved, things, before, lastMove };
