// The bill being worked on. There is one, shared by all pages of Billing, and it is kept on the iPad: when iPadOS closes the
// app in the middle of an order, nothing that was tapped is lost.
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fresh, phone10 } from './rules';
import { get } from '../../core/api';

const KEY = 'billing:open';
const LAST = 'billing:last';
const SIDES = 'billing:sides';
let state = { bill: fresh(), points: null, last: [], ready: false };
const subs = new Set();
const set = (next) => { state = { ...state, ...next }; subs.forEach((f) => f()); };
export const useBill = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
export const bill = () => state.bill;
export const lastBill = () => state.last;

// Something is going on that must not be disturbed (a payment, a save): the order does not follow other devices meanwhile.
export const hands = { busy: false, paying: false };

let keepSoon = 0;
function keep() {
  clearTimeout(keepSoon);
  keepSoon = setTimeout(() => {
    const b = state.bill;
    const worth = b.lines.length && !b.orderId && (b.dirty || !b.tabId);
    (worth ? AsyncStorage.setItem(KEY, JSON.stringify(b)) : AsyncStorage.removeItem(KEY)).catch(() => {});
  }, 300);
}
// The cafe's server keeps the items of an open order, not the discount, the points or a Fonepay payment that has no bill yet.
// Those are kept here per order, so opening another table in between loses nothing and nobody pays twice.
let sides = {};
const OFF = ['dKind', 'dValue', 'dReason', 'dWheel', 'usePoints'];
const sideKey = (b) => b.tabId || (b.orderId ? `order:${b.orderId}` : '');
const keepSides = () => AsyncStorage.setItem(SIDES, JSON.stringify(sides)).catch(() => {});
function noteSide(b) {
  const key = sideKey(b);
  if (!key) return;
  const off = b.tabId ? Object.fromEntries(OFF.map((k) => [k, b[k]])) : {};
  const { [key]: old, ...rest } = sides;
  const worth = b.paidRef || off.dValue || off.usePoints;
  if (!worth && !old) return;
  sides = { ...rest, [key]: { ...off, ...(b.paidRef ? { paidRef: b.paidRef, ref: b.ref } : {}), at: new Date().toISOString() } };
  keepSides();
}
function withSide(b) {
  const x = sides[sideKey(b)];
  if (!x) return b;
  const { at, paidRef, ref, ...off } = x;
  // A bill printed later, maybe on another device, knows the discount better.
  return { ...b, ...(b.billAt && b.billAt > at ? {} : off), ...(paidRef ? { paidRef, ref } : {}) };
}
export function dropSide(b) { const key = sideKey(b); if (!sides[key]) return; const { [key]: gone, ...rest } = sides; sides = rest; keepSides(); }
AsyncStorage.getItem(SIDES).then((t) => {
  const old = new Date(Date.now() - 3 * 86400e3).toISOString();
  sides = { ...Object.fromEntries(Object.entries(t ? JSON.parse(t) : {}).filter(([, v]) => v.at > old)), ...sides };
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
  const add = typeof next === 'function' ? next(b) : next;
  set({ bill: { ...b, ...add, ...(touch && b.tabId ? { dirty: true } : {}) } });
  keep();
  if (add.tabId || add.paidRef || OFF.some((k) => add[k] !== undefined)) noteSide(state.bill);
  if (add.phone !== undefined) lookPoints();
}
export function remember(lines) { set({ last: lines }); AsyncStorage.setItem(LAST, JSON.stringify(lines)).catch(() => {}); }

// The Pick Me points of the customer's phone.
async function lookPoints() {
  const phone = phone10(state.bill.phone);
  if (!phone) { if (state.points) { set({ points: null, bill: { ...state.bill, usePoints: '' } }); } return; }
  if (state.points && state.points.phone === phone) return;
  try {
    const r = await get(`/api/desk/points/${phone}`);
    if (phone10(state.bill.phone) === phone) set({ points: { phone, balance: r.balance, name: (r.account && r.account.name) || '' } });
  } catch (e) { /* no points shown; the bill works without them */ }
}
