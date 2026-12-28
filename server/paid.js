'use strict';
/*
 * How and when a website / app order was paid, asked the same way everywhere (bills, cash drawer, online money, sales, profit),
 * so that every page shows one figure (28 Dec 2026).
 *   o.payment.collected   the money itself: { method, amount, at, by, atCounter | driverId }
 *   o.back                the money of its cancelled bill went back to the customer: not sold until it is paid again
 *   o.refund              a cancelled order: { need } until 'refunded' (way: cash | online) or 'credit' (kept as points)
 */
const NAME = { cash: 'Cash', esewa: 'eSewa', fonepay: 'Fonepay' };
// 'cash', 'fonepay', 'esewa', 'card'…, or '' when nobody wrote it down ("Mark as paid" on an order that is paid later).
function way(o) {
  const p = (o && o.payment) || {};
  const m = String((p.collected && p.collected.method) || p.method || '').toLowerCase();
  return m === 'fonepayapi' ? 'fonepay' : ['', 'cod', 'later', 'none', 'cafe', 'pickup'].includes(m) ? '' : m;
}
// With the name it has in the billing set-up ("Card"). Not written down = cash, as the sales pages always said.
function label(m, payments) {
  if (!m) return 'Cash';
  return (payments || []).find((v) => v.toLowerCase().includes(m === 'fonepay' ? 'fone' : m)) || NAME[m] || m[0].toUpperCase() + m.slice(1);
}
function paidAt(o) {
  const p = o.payment || {};
  const marked = (Array.isArray(o.log) ? o.log : []).filter((l) => l && l.what === 'Marked paid').pop();
  return (p.collected && p.collected.at) || p.paidAt || o.paidAt || (marked && marked.at) || o.createdAt;
}
// An order counts as sold unless it was cancelled or its money went back.
const sold = (o) => o.status !== 'cancelled' && (o.paid || !o.back);
// Orders whose sale stands on its own, because no counted bill carries it.
function alone(orders, bills, counts) {
  const billed = new Set(bills.filter((b) => counts(b) && b.orderId).map((b) => b.orderId));
  return orders.filter((o) => sold(o) && !billed.has(o.id));
}
// The day a sale without a bill belongs to: when it was paid, or when it was placed while nobody has paid yet.
const saleAt = (o) => (o.paid ? paidAt(o) : o.createdAt);
module.exports = { way, label, paidAt, sold, alone, saleAt };
