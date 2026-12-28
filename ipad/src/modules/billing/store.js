// The bill being worked on. There is one, shared by all pages of Billing, and it is kept on the iPad: when iPadOS closes the
// app in the middle of an order, nothing that was tapped is lost.
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fresh, fromTab, phone10, totals } from './rules';
import { get } from '../../core/api';
import { keeper } from '../../core/drafts';
import { askPaid } from '../bills/paidIn';

const KEY = 'billing:open';
const LAST = 'billing:last';
const SIDES = 'billing:sides';
let state = { bill: fresh(), points: null, last: [], sides: {}, ready: false };
const subs = new Set();
const set = (next) => { state = { ...state, ...next }; subs.forEach((f) => f()); };
export const useBill = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
export const bill = () => state.bill;
export const lastBill = () => state.last;

// Something is going on that must not be disturbed (a payment, a save): the order does not follow other devices meanwhile.
export const hands = { busy: false, paying: false };

const worth = (b) => b.lines.length && !b.orderId && (b.dirty || !b.tabId);
const ipad = keeper(KEY, 'Billing', { value: () => (worth(state.bill) ? state.bill : null), load: (b) => { set({ bill: fresh(b || undefined), points: null, last: [] }); lookPoints(); } });
let keepSoon = 0;
function keep() {
  clearTimeout(keepSoon);
  keepSoon = setTimeout(() => {
    ipad.write(worth(state.bill) ? state.bill : null);
  }, 300);
}
// The cafe's server keeps the items of an open order, not the discount, the points, a save that got no answer, or Fonepay
// money that has no bill yet (paidRef) and the QRs shown for it (qrs).
// Those are kept here per order, so opening another table in between loses nothing and nobody pays twice.
let sides = {};
const setSides = (next) => { sides = next; set({ sides }); };
const OFF = ['dKind', 'dValue', 'dReason', 'dWheel', 'usePoints'];
const sideKey = (b) => b.tabId || (b.orderId ? `order:${b.orderId}` : '');
const OPEN = ['paidRef', 'sent', 'qrs'];
const some = (v) => Boolean(Array.isArray(v) ? v.length : v);
const keepSides = () => AsyncStorage.setItem(SIDES, JSON.stringify(sides)).catch(() => {});
function noteSide(b) {
  const key = sideKey(b);
  if (!key) return;
  const off = b.tabId ? Object.fromEntries(OFF.map((k) => [k, b[k]])) : {};
  const { [key]: old, ...rest } = sides;
  const open = Object.fromEntries(OPEN.filter((k) => some(b[k])).map((k) => [k, b[k]]));
  const worth = Object.keys(open).length || off.dValue || off.usePoints || (b.tabId && b.printed);
  if (!worth && !old) return;
  setSides({ ...rest, [key]: { ...off, ...open, ...(open.paidRef || open.sent ? { ref: b.ref } : {}), at: new Date().toISOString() } });
  keepSides();
}
function withSide(b) {
  const x = sides[sideKey(b)];
  if (!x) return b;
  const open = Object.fromEntries([...OPEN, 'ref'].filter((k) => x[k]).map((k) => [k, x[k]]));
  const off = Object.fromEntries(OFF.filter((k) => x[k] !== undefined).map((k) => [k, x[k]]));
  // A bill printed later, maybe on another device, knows the discount better.
  return { ...b, ...(b.printed && b.printed.at > x.at ? {} : off), ...open };
}
export function dropSide(b) { const key = sideKey(b); if (!sides[key]) return; const { [key]: gone, ...rest } = sides; setSides(rest); keepSides(); }
// An open order as this iPad knows it, with its discount: what it comes to, and whether its money is in already.
export const asBill = (t) => withSide(fromTab(t));
export const comesTo = (t) => totals(asBill(t)).total;
AsyncStorage.getItem(SIDES).then((t) => {
  const old = new Date(Date.now() - 3 * 86400e3).toISOString();
  setSides({ ...Object.fromEntries(Object.entries(t ? JSON.parse(t) : {}).filter(([, v]) => v.at > old)), ...sides });
}).catch(() => {});

Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(LAST)]).then(([b, l]) => {
  const open = b && !state.bill.lines.length ? { bill: fresh(JSON.parse(b)) } : {};
  set({ ...open, last: l ? JSON.parse(l) : [], ready: true });
}).catch(() => set({ ready: true }));

export function open(b) { set({ bill: withSide(b), points: null }); keep(); lookPoints(); }
export const clear = () => open(fresh());
// A change by hand: change({ note: '…' }) or change((b) => ({ lines: … })). An order kept open is then "not saved yet".
export function change(next, touch = true) {
  const b = state.bill;
  const add = typeof next === 'function' ? next(b) : { ...next };
  // Another customer: the points asked for were the first one's.
  if (add.phone !== undefined && phone10(add.phone) !== phone10(b.phone)) Object.assign(add, { usePoints: '', have: null });
  set({ bill: { ...b, ...add, ...(touch && b.tabId ? { dirty: true } : {}) } });
  keep();
  if (add.tabId || [...OPEN, ...OFF].some((k) => add[k] !== undefined)) noteSide(state.bill);
  if (add.phone !== undefined) lookPoints();
}
export function remember(lines) { set({ last: lines }); AsyncStorage.setItem(LAST, JSON.stringify(lines)).catch(() => {}); }

// The Pick Me points of the customer's phone. Asked again before a payment that uses some.
export async function lookPoints(again) {
  const phone = phone10(state.bill.phone);
  if (!phone) { if (state.points || state.bill.usePoints) set({ points: null, bill: { ...state.bill, usePoints: '', have: null } }); return; }
  if (!again && state.points && state.points.phone === phone) return;
  if (!state.points || state.points.phone !== phone) set({ points: null });
  try {
    const r = await get(`/api/desk/points/${phone}`);
    if (phone10(state.bill.phone) === phone) set({ points: { phone, balance: r.balance, name: (r.account && r.account.name) || '' }, bill: { ...state.bill, have: Number(r.balance) || 0 } });
  } catch (e) { /* no points shown; the bill works without them */ }
}

/* ---------- a Fonepay QR that was left before the customer paid ---------- */
export const noteQr = (q) => change((b) => ({ qrs: [...b.qrs, q].slice(-3) }), false);
// Was one of the QRs shown for this bill paid after all? Then its money belongs to this bill and nobody is asked again.
// except: the QR on the screen right now, which is asked about and saved there.
export async function lookQrs(except) {
  const b = state.bill;
  if (b.paidRef) return true;
  const list = b.qrs.filter((v) => v.ref !== except);
  if (!list.length) return false;
  const q = await askPaid(list);
  if (!q || state.bill.ref !== b.ref) return false;
  change({ paidRef: q, qrs: [] }, false);
  return true;
}
// The same for the orders in the list, so that the first page can say it.
export async function lookSides() {
  for (const [key, x] of Object.entries(sides)) {
    if (x.paidRef || !(x.qrs || []).length || key === sideKey(state.bill)) continue;
    const q = await askPaid(x.qrs); // eslint-disable-line no-await-in-loop
    if (q && sides[key] === x) { setSides({ ...sides, [key]: { ...x, qrs: [], paidRef: q, ref: q.body ? q.body.ref : x.ref } }); keepSides(); }
  }
}
