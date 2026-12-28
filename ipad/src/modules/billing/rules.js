// The sums and rules of a bill, without any screen or internet: the same rules as the website's /bill page.
import { t12, newId } from '../../core/format';

export const cents = (n) => Math.round((Number(n) || 0) * 100) / 100;
// Bills may have paisa (a % discount), so they are shown to the paisa when there are any.
export const cash = (n) => { const v = cents(n); return `Rs ${v.toLocaleString('en-IN', v % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {})}`; };
export const digits = (p) => String(p || '').replace(/\D/g, '');
export const phone10 = (p) => { const d = digits(p); return d.length >= 10 ? d.slice(-10) : ''; };
const rid = () => newId('').slice(0, 30);
export const tabId = () => `t_${rid().slice(0, 28)}`;

/* ---------- one bill ---------- */
// kind: takeaway (paid now) | table | later | delivery | tab (an order kept open under a name). `ref` stops a double save.
export const fresh = (over) => ({
  ref: rid(), kind: 'takeaway', tableNo: 0, schedule: null, lines: [], dKind: 'amount', dValue: '', dReason: '', dWheel: false,
  name: '', pan: '', phone: '', table: '', note: '', payment: '', received: '', usePoints: '', orderId: '', orderType: '',
  tabId: '', tabTitle: '', tabAt: '', base: [], saved: false, dirty: false, paid: '', openedAt: '', byName: '',
  fee: 0, feeTyped: false, address: '', loc: null, km: null, payBefore: false, ...over,
});
const KINDS = ['table', 'later', 'delivery'];
export const kindOf = (k) => (KINDS.includes(k) ? k : 'tab');
export const copyLines = (list) => (list || []).map((l) => ({ ...l }));

export function fromTab(t) {
  const d = t.bill && t.bill.discount;
  return fresh({
    kind: kindOf(t.kind), tableNo: t.table || 0, table: t.kind === 'table' ? String(t.table) : '', schedule: t.schedule || null, paid: t.paid || '', saved: true,
    lines: copyLines(t.lines), base: copyLines(t.lines), name: t.name || '', pan: t.pan || '', phone: t.phone || '', note: t.note || '',
    tabId: t.id, tabTitle: t.title, tabAt: t.at, openedAt: t.openedAt || t.at, byName: t.byName || '', billAt: (t.bill && t.bill.at) || '',
    fee: t.kind === 'delivery' ? Number(t.fee) || 0 : 0, address: t.address || '', loc: t.loc || null, km: t.km == null ? null : t.km, payBefore: Boolean(t.payBefore), feeTyped: Boolean(t.feeTyped),
    ...(d && d.value ? { dKind: d.kind || 'amount', dValue: String(d.value), dReason: d.reason || '', dWheel: /^Santa's wheel/.test(d.reason || '') } : {}),
    ...(t.bill && t.bill.usePoints ? { usePoints: String(t.bill.usePoints) } : {}),
  });
}
// The bill of a website or app order: its own items and prices, the delivery charge, and what was taken off in the app.
export function fromOrder(o) {
  const lines = (o.lines || []).map((l) => ({ key: '', name: l.name + (l.extras && l.extras.length ? ` + ${l.extras.join(', ')}` : ''), label: l.label || '', price: Number(l.price), qty: Number(l.qty) }));
  if (o.deliveryFee) lines.push({ key: '', name: 'Delivery charge', label: '', price: Number(o.deliveryFee), qty: 1 });
  const used = o.points && Number(o.points.used) > 0 ? Number(o.points.value || o.points.used) : 0;
  const welcome = Number((o.referral || {}).welcome) > 0 ? Number(o.referral.welcome) : 0;
  const wheel = Number((o.wheel || {}).amount) > 0 ? Number(o.wheel.amount) : 0;
  const off = used + welcome + wheel;
  return fresh({
    lines, orderId: o.id, orderType: o.type, name: o.name || '', phone: o.phone || '', table: o.tableNo ? String(o.tableNo) : '',
    ...(off ? { dValue: String(off), dReason: [used && 'Pick Me points', welcome && "Friend's welcome", wheel && `Santa's wheel ${o.wheel.percent}%`].filter(Boolean).join(' + ') } : {}),
  });
}

export function totals(b) {
  const subtotal = cents(b.lines.reduce((n, l) => n + l.price * l.qty, 0));
  const v = Math.max(0, Number(b.dValue) || 0);
  const discount = Math.min(subtotal, cents(b.dKind === 'percent' ? (subtotal * Math.min(v, 100)) / 100 : v));
  const points = Math.min(Math.max(0, Math.floor(Number(b.usePoints) || 0)), Math.floor(subtotal - discount));
  const fee = b.kind === 'delivery' ? Math.max(0, cents(b.fee)) : 0; // never discounted, earns no points
  return { subtotal, discount, points, fee, total: cents(subtotal - discount - points + fee), count: b.lines.reduce((n, l) => n + l.qty, 0) };
}
export const sumOf = (lines) => cents((lines || []).reduce((n, l) => n + l.price * l.qty, 0));
export const earns = (t, percent) => Math.floor(((t.total - t.fee) * Number(percent || 0)) / 100);

export function titleOf(b) {
  if (b.kind === 'table') return `Table ${b.tableNo}`;
  if (b.kind === 'delivery') return b.name ? `Delivery, ${b.name}` : 'Delivery';
  if (b.kind === 'later') return `Takeaway at ${b.schedule ? t12(b.schedule.time) : ''}${b.name ? `, ${b.name}` : ''}`;
  if (b.orderId) return `Order ${b.orderId}`;
  return b.tabId ? b.tabTitle : 'Takeaway';
}
export const TYPE = { dinein: 'At the cafe', pickup: 'Pickup', delivery: 'Delivery' };
export const tabName = (t) => (t.kind === 'table' ? `Table ${t.table}` : t.kind === 'delivery' ? `Delivery${t.name ? `, ${t.name}` : ''}` : t.kind === 'later' && t.schedule ? `Takeaway at ${t12(t.schedule.time)}` : t.title);
// Open for more than three hours (a takeaway for later: three hours after its time).
export const isOld = (t) => Boolean(t.stale) || (t.lines.length > 0 && !(t.kind === 'later' && t.paid) && Date.now() - Date.parse(t.kind === 'later' && t.schedule ? `${t.schedule.date}T${t.schedule.time}:00+05:45` : (t.openedAt || t.at)) > 3 * 3600e3);

/* ---------- lines ---------- */
export const lineKey = (l) => `${l.key || ''}~${l.name}~${l.label || ''}~${l.price}~${l.note || ''}`;
export function addOne(list, add) {
  const at = list.findIndex((v) => lineKey(v) === lineKey(add));
  return at < 0 ? [...list, { ...add, qty: 1 }] : list.map((l, i) => (i === at ? { ...l, qty: l.qty + 1 } : l));
}
// One less of an item from the menu: a line without a note goes first.
export function lessOne(list, key) {
  let at = -1;
  list.forEach((l, i) => { if (l.key === key && (at < 0 || !l.note)) at = i; });
  return at < 0 ? list : setQty(list, at, list[at].qty - 1);
}
export const setQty = (list, i, qty) => (qty < 1 ? list.filter((_, n) => n !== i) : list.map((l, n) => (n === i ? { ...l, qty } : l)));
export function addLines(to, add) {
  const out = copyLines(to);
  add.forEach((l) => { const twin = out.find((v) => lineKey(v) === lineKey(l)); if (twin) twin.qty += l.qty; else out.push({ ...l }); });
  return out;
}

/* ---------- the same order on two devices ---------- */
// What was added on this iPad since the order was last saved or read.
export function newHere(b) {
  const was = new Map();
  (b.saved ? b.base : []).forEach((l) => was.set(lineKey(l), (was.get(lineKey(l)) || 0) + l.qty));
  const out = [];
  b.lines.forEach((l) => { const k = lineKey(l); const old = was.get(k) || 0; was.set(k, Math.max(0, old - l.qty)); if (l.qty > old) out.push({ ...l, qty: l.qty - old }); });
  return out;
}
const flat = (list) => JSON.stringify(list.map((l) => [lineKey(l), l.qty]).sort());
export const takeTab = (b, t) => ({ ...b, paid: t.paid || '', lines: copyLines(t.lines), base: copyLines(t.lines), tabAt: t.at, dirty: false, saved: true, ...(t.kind === 'table' ? { kind: 'table', tableNo: t.table, table: String(t.table), tabTitle: t.title } : {}) });
// Another device saved this order first: its version, plus what was added here, less what was taken off here.
export function joinTab(b, t) {
  const add = newHere(b);
  const now = new Map(); b.lines.forEach((l) => now.set(lineKey(l), (now.get(lineKey(l)) || 0) + l.qty));
  const less = new Map();
  b.base.forEach((l) => { const k = lineKey(l); const have = now.get(k) || 0; if (l.qty > have) less.set(k, (less.get(k) || 0) + l.qty - have); now.set(k, Math.max(0, have - l.qty)); });
  const next = takeTab(b, t);
  const kept = next.lines.map((l) => { const k = lineKey(l); const n = Math.min(l.qty, less.get(k) || 0); less.set(k, (less.get(k) || 0) - n); return { ...l, qty: l.qty - n }; }).filter((l) => l.qty > 0);
  const lines = addLines(kept, add);
  return { ...next, lines, dirty: flat(lines) !== flat(next.base) };
}

/* ---------- payment types ---------- */
export const isCash = (m) => /cash/i.test(m || '');
export const isFonepay = (m) => /fone/i.test(m || '');
const appOf = (m) => (/esewa/i.test(m || '') ? 'esewa' : isFonepay(m) ? 'fonepay' : '');
// eSewa or Fonepay switched off in admin is not offered.
export const payTypes = (setup, content) => ((setup && setup.payments) || []).filter((m) => { const p = ((content && content.payment) || {})[appOf(m)]; return !(p && p.enabled === false); });
// The cafe's printed QR of that app, when its picture is in the website's admin.
export const qrOf = (m, content) => { const p = ((content && content.payment) || {})[appOf(m)]; return p && p.enabled !== false && p.qr ? p : null; };
export const wantsQr = (m) => Boolean(appOf(m));
// What a customer is likely to hand over: the exact sum, or the next round one in notes of 100, 500 and 1,000.
export const quickCash = (total) => [...new Set([total, ...[100, 500, 1000].map((n) => Math.ceil(total / n) * n)])];
export const fees = (content) => { const p = (content && content.payment) || {}; return { near: Number(p.deliveryFee) || 150, far: Number(p.farFee) || 250, km: Number(p.farKm) || 9 }; };
export const badPan = (b) => Boolean(b.pan.trim()) && !/^\d{9}$/.test(b.pan.trim());
