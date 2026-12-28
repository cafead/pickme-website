// What stands on a paper of the cafe (a bill, the day's report), as a list of rows. The same rows become the receipt on the
// screen (Paper.js), the printed page and PDF (print.js), the words for WhatsApp, and the picture of what the staff phones
// print on the receipt printer. Same content as public/js/bill.js, so a bill reads the same wherever it was printed.
//   ['logo'] ['title', t] ['c', centred] ['b', bold centred] ['rule'] ['two', left, right] ['big', left, right] ['text', t]
//   ['item', name, qty, price, amount, note]
import { numbersOf } from './data';
import { BS } from '../../core/bs';
import { dayOf, t12 } from '../../core/format';

export const THANKS = 'Thank you for giving us an opportunity to serve you!';
export const cents = (n) => Math.round(Number(n) * 100) / 100;
export const two = (n) => cents(n || 0).toFixed(2);
const splitLines = (s) => String(s || '').split(/\r?\n/).map((v) => v.trim()).filter(Boolean);
const hm = (iso) => t12(new Date(Date.parse(iso) + 345 * 60e3).toISOString().slice(11, 16));

// The cafe's words on the paper: what is typed in the set-up, else the website's (the address without the country).
export function cafeOf(content) { const b = (content && content.brand) || {}; return { name: (b.name || 'Pick Me Cafe').toUpperCase(), address: b.address || '', phone: b.phone || '' }; }
export const paperAddress = (setup, content) => (setup.address !== undefined ? setup.address : cafeOf(content).address.replace(/,?\s*Nepal\.?$/i, ''));
export const paperPhone = (setup, content) => (setup.phone !== undefined ? setup.phone : cafeOf(content).phone);

function head(rows, setup, content) {
  rows.push(['logo']);
  if (setup.name) rows.push(['title', setup.name]);
  if (paperAddress(setup, content)) rows.push(['c', paperAddress(setup, content)]);
  if (paperPhone(setup, content)) rows.push(['c', `Phone ${paperPhone(setup, content)}`]);
  splitLines(setup.header).forEach((l) => rows.push(['c', l]));
}
const bsDay = (ad) => { const v = BS.toBS(ad); return v ? `${v.y}-${String(v.m).padStart(2, '0')}-${String(v.d).padStart(2, '0')}` : ''; };
function dateRows(rows, iso, setup) {
  const ad = dayOf(iso); const bs = bsDay(ad); const show = setup.show || {};
  const nepali = show.miti !== false && bs;
  if (nepali) rows.push(['two', 'Date', `${bs} ${hm(iso)}`]);
  if (show.ad === true || !nepali) rows.push(['two', nepali ? 'Date (AD)' : 'Date', `${ad} ${hm(iso)}`]);
}
// Santa's wheel, points and the friend's welcome are written by the cafe's own system, so the guest may read them. A reason
// typed by staff stays off the paper.
export function discountName(b) {
  const d = b.discount || {};
  if (/^(Santa's wheel|Pick Me points|Friend's welcome)/.test(d.reason || '')) return d.reason.split(': ')[0];
  return `Discount${d.kind === 'percent' ? ` ${d.value}%` : ''}`;
}
export function billRows(b, setup, content, { copy = false, photo = false } = {}) {
  const rows = []; const c = b.customer || {}; const points = b.points || {};
  head(rows, setup, content);
  if (b.cancelled) rows.push(['b', 'CANCELLED BILL']);
  rows.push(['rule'], ['two', 'Bill no', b.no]);
  dateRows(rows, b.at, setup);
  if (b.table) rows.push(['two', 'Table', String(b.table)]);
  if (c.name) rows.push(['two', 'Customer', c.name]);
  if (c.pan) rows.push(['two', 'Customer PAN', c.pan]);
  if (c.phone) rows.push(['two', 'Phone', c.phone]);
  const where = b.delivery ? b.delivery.address : b.address;
  if (b.delivery || (b.payWhen && b.payWhen !== 'counter')) rows.push(['two', 'Type', b.delivery || b.payWhen === 'delivery' ? 'Delivery' : 'Pickup']);
  if (where) rows.push(['text', `Address: ${where}`]);
  rows.push(['rule']);
  (b.lines || []).forEach((l) => rows.push(['item', l.name + (l.label ? ` (${l.label})` : ''), l.qty, l.price, two(l.price * l.qty), l.note || '']));
  rows.push(['rule'], ['two', 'Subtotal', two(b.subtotal)]);
  if (b.discount && b.discount.amount) rows.push(['two', discountName(b), `-${two(b.discount.amount)}`]);
  if (points.used) rows.push(['two', `Points used (${points.used})`, `-${two(points.value)}`]);
  if (b.delivery && b.delivery.fee) rows.push(['two', 'Delivery fee', two(b.delivery.fee)]);
  if (b.unpaid && b.cancelled) rows.push(['big', 'TOTAL Rs', two(b.total)]);
  else if (b.unpaid) rows.push(['big', 'TO PAY Rs', two(b.total)], ['c', b.payWhen === 'delivery' ? 'Payment on delivery (cash or QR)' : b.payWhen === 'counter' ? 'Please pay at the counter (cash or QR)' : 'Payment at pickup']);
  else {
    rows.push(['big', 'TOTAL Rs', two(b.total)], ['two', 'Paid by', b.payment]);
    if (b.paidAt && b.payWhen && b.payWhen !== 'counter') rows.push(['two', 'Paid', b.payWhen === 'delivery' && b.paidVia === 'rider' ? 'at the door' : 'at the counter']);
  }
  if (b.received) rows.push(['two', 'Received', two(b.received)], ['two', 'Change', two(b.change)]);
  if (points.earned) rows.push(['two', 'Pick Me points earned', String(points.earned)]);
  if (b.note) rows.push(['rule'], ['text', b.note]);
  rows.push(['rule']);
  splitLines(setup.footer).forEach((l) => rows.push(['c', l]));
  if (photo) rows.push(['photo'], ['c', setup.thanks || THANKS]);
  if (copy) rows.push(['c', '(Copy)']);
  return rows;
}
export function reportRows(d, setup, content) {
  const s = d.summary; const rows = []; const bs = bsDay(d.date);
  head(rows, setup, content);
  rows.push(['b', "DAY'S REPORT"], ['rule'], ['two', 'Day', (setup.show || {}).miti !== false && bs ? bs : d.date], ['two', 'Printed', hm(new Date().toISOString())]);
  if (numbersOf(d).length) rows.push(['two', 'Bills', numbersOf(d).join(' to ')]);
  rows.push(['two', 'Number of bills', String(s.count)], ['rule']);
  Object.entries(s.byPayment).forEach(([k, v]) => rows.push(['two', k, two(v)]));
  rows.push(['big', 'TOTAL Rs', two(s.total)], ['rule'], ['two', 'Discounts given', two(s.discount)]);
  if (s.deliveryFees) rows.push(['two', 'Delivery fees', two(s.deliveryFees)]);
  if (s.pointsUsed) rows.push(['two', 'Points used', String(s.pointsUsed)]);
  rows.push(['two', 'Cancelled bills', `${s.cancelled} (${two(s.cancelledTotal)})`], ['rule'], ['text', 'Cash counted: ____________'], ['text', ''], ['text', 'Signed: ____________'], ['rule']);
  return rows;
}
// A made-up bill that shows everything a bill can have: for the preview in the set-up and "Print a test bill".
export const testBill = () => ({
  no: 'TEST BILL', at: new Date().toISOString(), table: '3', customer: { name: 'A guest', pan: '', phone: '' }, note: '', payment: 'Cash', received: 1000, change: 145,
  lines: [{ name: 'Cafe Latte', label: 'Regular', price: 170, qty: 2 }, { name: 'Blueberry Cheesecake', label: 'Slice', price: 350, qty: 1, note: 'one plate, two spoons' }, { name: 'Iced Cappuccino', label: 'Regular', price: 260, qty: 1 }],
  subtotal: 950, discount: { kind: 'percent', value: 10, amount: 95, reason: '' }, total: 855,
});

// The bill as plain words, for WhatsApp.
export const rowsText = (rows, name) => rows.map((r) => {
  if (r[0] === 'logo') return name;
  if (r[0] === 'rule') return '----------------';
  if (r[0] === 'item') return `${r[1]}${r[5] ? ` (${r[5]})` : ''}\n  ${r[2]} x ${r[3]}: ${r[4]}`;
  if (r[0] === 'two' || r[0] === 'big') return `${r[1]}: ${r[2]}`;
  return r[1] || '';
}).filter(Boolean).join('\n');

// Letter by letter, as the staff phones send it to the receipt printer: letters per line, empty space at the left.
export function printerLines(rows, setup) {
  const full = setup.paper === 58 ? 32 : 48; const margin = Math.min(Number(setup.margin) || 0, 8);
  const W = Math.max(24, Math.min(Number(setup.cols) || 44, full - margin)); const pad = ' '.repeat(margin); const out = [];
  const wrap = (s, w) => { const res = []; let cur = ''; String(s).split(/\s+/).forEach((word) => { let rest = word; while (rest.length > w) { if (cur) { res.push(cur); cur = ''; } res.push(rest.slice(0, w)); rest = rest.slice(w); } if (`${cur} ${rest}`.trim().length > w) { res.push(cur); cur = rest; } else cur = `${cur} ${rest}`.trim(); }); if (cur) res.push(cur); return res.length ? res : ['']; };
  const middle = (s, w) => ' '.repeat(Math.max(0, Math.floor((w - s.length) / 2))) + s;
  const put = (kind, s) => out.push([kind, pad + s]);
  const sides = (kind, l, r) => { const gap = W - l.length - r.length; if (gap < 1) { wrap(l, W).forEach((x) => put(kind, x)); put(kind, ' '.repeat(Math.max(0, W - r.length)) + r); } else put(kind, l + ' '.repeat(gap) + r); };
  rows.forEach((r) => {
    if (r[0] === 'logo' || r[0] === 'photo') out.push([r[0], '']);
    else if (r[0] === 'title') wrap(r[1], Math.floor(W / 2)).forEach((l) => out.push(['title', l]));
    else if (r[0] === 'c' || r[0] === 'b') wrap(r[1], W).forEach((l) => put(r[0], middle(l, W)));
    else if (r[0] === 'rule') put('c', '-'.repeat(W));
    else if (r[0] === 'two' || r[0] === 'big') sides(r[0], String(r[1]), String(r[2]));
    else if (r[0] === 'item') { wrap(r[1], W).forEach((l) => put('text', l)); if (r[5]) wrap(`  (${r[5]})`, W).forEach((l) => put('text', l)); sides('two', `  ${r[2]} x ${r[3]}`, r[4]); }
    else wrap(r[1], W).forEach((l) => put('text', l));
  });
  return { lines: out, full };
}
