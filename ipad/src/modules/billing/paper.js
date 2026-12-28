// What a bill says on paper. One list of rows makes the screen copy, the AirPrint page, the PDF and the WhatsApp text, so all
// four always say the same (the same rows as the cafe's receipt printer gets from the website's Billing).
import { imageUrl } from '../../core/api';
import { BS } from '../../core/bs';
import { t12 } from '../../core/format';
import { cents } from './rules';

const two = (n) => String(n).padStart(2, '0');
const lines = (s) => String(s || '').split(/\r?\n/).map((v) => v.trim()).filter(Boolean);
const m2 = (n) => cents(n).toFixed(2);
const cafeOf = (content) => (content && content.brand) || {};

function dateRows(setup, iso) {
  const at = new Date(Date.parse(iso) + 345 * 60e3).toISOString(); const day = at.slice(0, 10); const time = t12(at.slice(11, 16));
  const show = setup.show || {}; const b = BS.toBS(day);
  const bs = show.miti !== false && b ? `${b.y}-${two(b.m)}-${two(b.d)}` : '';
  return [...(bs ? [['two', 'Date', `${bs} ${time}`]] : []), ...(show.ad === true || !bs ? [['two', bs ? 'Date (AD)' : 'Date', `${day} ${time}`]] : [])];
}
// Rows: ['logo'] ['title', t] ['c', t] ['b', t] ['rule'] ['two', left, right] ['big', left, right] ['text', t]
export function billRows(b, setup, content, copy) {
  const s = setup || {}; const cafe = cafeOf(content); const out = [['logo']];
  const add = (...r) => out.push(...r);
  if (s.name) add(['title', s.name]);
  const address = s.address !== undefined ? s.address : String(cafe.address || '').replace(/,?\s*Nepal\.?$/i, '');
  const phone = s.phone !== undefined ? s.phone : cafe.phone;
  if (address) add(['c', address]);
  if (phone) add(['c', `Phone ${phone}`]);
  add(...lines(s.header).map((l) => ['c', l]));
  if (b.cancelled) add(['b', '*** CANCELLED BILL ***']);
  add(['rule'], ['two', 'Bill no', b.no], ...dateRows(s, b.at));
  const c = b.customer || {};
  if (b.table) add(['two', 'Table', b.table]);
  if (c.name) add(['two', 'Customer', c.name]);
  if (c.pan) add(['two', 'Customer PAN', c.pan]);
  if (c.phone) add(['two', 'Phone', c.phone]);
  const goes = b.delivery ? 'Delivery' : b.payWhen && b.payWhen !== 'counter' ? (b.payWhen === 'delivery' ? 'Delivery' : 'Pickup') : '';
  const where = (b.delivery && b.delivery.address) || b.address;
  if (goes) add(['two', 'Type', goes], ...(where ? [['text', `Address: ${where}`]] : []));
  add(['rule']);
  b.lines.forEach((l) => add(['text', l.name + (l.label ? ` (${l.label})` : '')], ...(l.note ? [['text', `  (${l.note})`]] : []), ['two', `  ${l.qty} x ${l.price}`, m2(l.price * l.qty)]));
  add(['rule'], ['two', 'Subtotal', m2(b.subtotal)]);
  if (b.discount && b.discount.amount) add(['two', `Discount${b.discount.kind === 'percent' ? ` ${b.discount.value}%` : ''}`, `-${m2(b.discount.amount)}`]);
  if (b.points && b.points.used) add(['two', `Points used (${b.points.used})`, `-${m2(b.points.value)}`]);
  if (b.delivery && b.delivery.fee) add(['two', 'Delivery fee', m2(b.delivery.fee)]);
  if (b.unpaid) add(['big', 'TO PAY Rs', m2(b.total)], ['c', b.payWhen === 'delivery' ? 'Payment on delivery (cash or QR)' : b.payWhen === 'counter' ? 'Please pay at the counter (cash or QR)' : 'Payment at pickup']);
  else {
    add(['big', 'TOTAL Rs', m2(b.total)], ['two', 'Paid by', b.payment]);
    if (b.paidAt && b.payWhen && b.payWhen !== 'counter') add(['two', 'Paid', b.payWhen === 'delivery' && b.paidVia === 'rider' ? 'at the door' : 'at the counter']);
  }
  if (b.received) add(['two', 'Received', m2(b.received)], ['two', 'Change', m2(b.change)]);
  if (b.points && b.points.earned) add(['two', 'Pick Me points earned', String(b.points.earned)]);
  if (b.note) add(['rule'], ['text', b.note]);
  add(['rule'], ...lines(s.footer).map((l) => ['c', l]));
  if (copy) add(['c', '(Copy)']);
  return out;
}
// The logo: the one uploaded in the set-up, else the cafe's round mark (the upper part of the picture) with its words.
const MARK = 690 / 1048;
export function logoOf(setup) {
  const s = setup || {}; const own = !s.logo;
  const wide = Math.max(120, Math.min(480, Number(s.logoWidth) || 320)) / 8; // mm on 80 mm paper
  const w = own ? wide * 0.6 : wide;
  return { uri: imageUrl(s.logo || '/img/print-logo.png'), own, mm: w, words: String(s.logoText || '').trim(), high: own ? w * MARK * (1048 / 1036) : 0 };
}
const esc = (t) => String(t === undefined || t === null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pair = (l, r, big) => `<div class="two${big ? ' big' : ''}"><span>${esc(l)}</span><span>${esc(r)}</span></div>`;
export function billHtml(rows, setup, title) {
  const L = logoOf(setup);
  const logo = `<div class="logo" style="width:${L.mm}mm${L.own ? `;height:${L.high}mm` : ''}"><img src="${esc(L.uri)}" alt=""></div>${L.words ? `<p class="words">${esc(L.words)}</p>` : ''}`;
  const one = (r) => ({ logo, rule: '<hr>', title: `<h1>${esc(r[1])}</h1>`, c: `<p class="c">${esc(r[1])}</p>`, b: `<p class="c"><b>${esc(r[1])}</b></p>`, text: `<p>${esc(r[1])}</p>`, two: pair(r[1], r[2]), big: pair(r[1], r[2], true) }[r[0]]);
  // Black on white: it is paper. The bill is as wide as the receipt paper, in the middle of whatever sheet the printer has.
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
@page{margin:6mm}*{box-sizing:border-box}body{margin:0;background:#fff;color:#000;font:11pt/1.4 -apple-system,"Helvetica Neue",Arial,sans-serif}
main{width:72mm;max-width:100%;margin:0 auto}p{margin:0;white-space:pre-wrap}.c{text-align:center}h1{font-size:15pt;margin:0;text-align:center}hr{border:0;border-top:1px dashed #000;margin:2mm 0}
.logo{margin:0 auto 1mm;overflow:hidden}.logo img{width:100%;display:block}.words{text-align:center;font:600 14pt Georgia,serif;letter-spacing:.06em;margin-bottom:1mm}
.two{display:flex;justify-content:space-between;gap:3mm}.two span:last-child{text-align:right;font-variant-numeric:tabular-nums}.two span:first-child{white-space:pre-wrap}.big{font-size:14pt;font-weight:700;margin:1mm 0}
</style></head><body><main>${rows.map(one).join('')}</main></body></html>`;
}
// The PDF is one strip as long as the bill, like the paper from the receipt printer (points: 72 to an inch).
export const pdfSize = (rows) => ({ width: 238, height: Math.round(150 + rows.length * 17.5 + rows.filter((r) => (r[0] === 'text' || r[0] === 'c') && String(r[1]).length > 34).length * 16) });
export const billText = (rows, content) => rows.map((r) => (r[0] === 'logo' ? String(cafeOf(content).name || 'Pick Me Cafe').toUpperCase() : r[0] === 'rule' ? '----------------' : r[0] === 'two' || r[0] === 'big' ? `${r[1].trim()}: ${r[2]}` : r[1])).join('\n');
