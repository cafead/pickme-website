// What the customers' side keeps on this iPad: the website as a customer gets it, the basket, the customer's details, orders
// and favourites. All of it is apart from the owner's own sign-in and figures.
import { useContext, useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as secret from '../../core/secret';
import { Active } from '../../core/live';
import * as api from './client';
import { finished } from './logic';

const KEPT = ['content', 'cart', 'profile', 'orders', 'device', 'hidden', 'favs', 'frame', 'offers', 'pay', 'cakeWish'];
const TOKEN = 'pm_ipad_customer';
let state = {
  ready: false, real: false, frame: 'full', xmas: 'auto',
  content: null, contentAt: 0, fault: '', offline: false,
  cart: [], profile: { name: '', phone: '', address: '', addresses: [] }, orders: [], hidden: [], favs: [], device: '', offers: false,
  pay: null, cfg: null, account: null, cakeWish: null, picked: null,
};
const subs = new Set();
export const now = () => state;
export function set(next) {
  const add = typeof next === 'function' ? next(state) : next;
  state = { ...state, ...add };
  Object.keys(add).filter((k) => KEPT.includes(k)).forEach((k) => AsyncStorage.setItem(`shop.${k}`, JSON.stringify(state[k])).catch(() => {}));
  subs.forEach((f) => f());
}
export const useShop = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, now, now);

const hex = () => Array.from({ length: 32 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
let starting = null;
export function start() {
  if (!starting) starting = (async () => {
    const got = {};
    await Promise.all(KEPT.map(async (k) => { try { const v = await AsyncStorage.getItem(`shop.${k}`); if (v) got[k] = JSON.parse(v); } catch (e) { /* starts empty */ } }));
    if (!/^[a-f0-9]{32}$/.test(got.device || '')) { got.device = hex(); AsyncStorage.setItem('shop.device', JSON.stringify(got.device)).catch(() => {}); }
    api.setCustomer(await secret.read(TOKEN).catch(() => ''));
    state = { ...state, ...got, ready: true };
    subs.forEach((f) => f());
    await Promise.all([loadContent(), loadAccount()]);
  })();
  return starting;
}

export async function loadContent() {
  try {
    const c = await api.ask('/api/content');
    set({ content: c, contentAt: Date.now(), fault: '', offline: false });
  } catch (e) { set({ fault: e.message, offline: Boolean(e.offline) }); }
}
export async function loadAccount() {
  try {
    const [cfg, me] = await Promise.all([api.ask('/api/account/config'), api.ask(`/api/account/me?device=${state.device}`)]);
    if (me && me.me) { if (me.token) keepToken(me.token); joinOrders(me.orders); }
    set({ cfg, account: me && me.me ? me : null });
  } catch (e) { /* no internet: what is kept stays */ }
}
function keepToken(t) { api.setCustomer(t); (t ? secret.write(TOKEN, t) : secret.drop(TOKEN)).catch(() => {}); }
// Orders of the account placed on a phone or on the website join the list here.
function joinOrders(list) {
  const have = new Set([...state.orders.map((o) => o.id), ...state.hidden]);
  const add = (list || []).filter((o) => o.key && !have.has(o.id)).map((o) => ({ ...o, kind: 'order' }));
  if (add.length) set({ orders: [...state.orders, ...add].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 60) });
}
export async function signedIn(answer) {
  keepToken(answer.token);
  await loadAccount();
  const me = state.account && state.account.me;
  if (me) set({ profile: { ...state.profile, name: me.name || state.profile.name, phone: me.phone || state.profile.phone, address: state.profile.address || me.address || '' } });
}
export async function signOut() {
  await api.post('/api/account/logout', {}, { always: true }).catch(() => {});
  keepToken('');
  set({ account: null, profile: { ...state.profile, name: '', phone: '' } });
}
export function setMe(me) { if (me) set({ account: { ...state.account, me } }); }
export async function saveMe(body) { const r = await api.patch('/api/account/me', { ...body, device: state.device }); if (r.token) keepToken(r.token); setMe(r.me); return r; }

export const setReal = (v) => { api.setReal(v); set({ real: v }); };

/* ---------- the basket ---------- */
const uid = () => Math.random().toString(36).slice(2);
const same = (a, b) => !a.whole && a.itemId === b.itemId && a.label === b.label && JSON.stringify(a.extras || []) === JSON.stringify(b.extras || []);
export function addToCart(line) {
  const hit = state.cart.find((l) => same(l, line));
  set({ cart: hit ? state.cart.map((l) => (l === hit ? { ...l, qty: Math.min(50, l.qty + (line.qty || 1)) } : l)) : [...state.cart, { ...line, qty: line.qty || 1, uid: uid() }] });
}
export const setQty = (id, qty) => set({ cart: qty <= 0 ? state.cart.filter((l) => l.uid !== id) : state.cart.map((l) => (l.uid === id ? { ...l, qty: Math.min(50, qty) } : l)) });
export const clearCart = () => set({ cart: [], cakeWish: null });

/* ---------- favourites and addresses: the account's when signed in, else this iPad's ---------- */
export const favsOf = (s) => (s.account && s.account.me.favourites) || s.favs;
export async function toggleFav(id) {
  const list = favsOf(state);
  const next = list.includes(id) ? list.filter((x) => x !== id) : [id, ...list].slice(0, 100);
  if (!state.account) { set({ favs: next }); return; }
  await saveMe({ favourites: next });
}
export const addressesOf = (s) => (s.account && s.account.me.addresses) || s.profile.addresses || [];
export async function saveAddresses(list) {
  if (state.account) await saveMe({ addresses: list });
  set({ profile: { ...state.profile, addresses: list, address: list[0] ? list[0].text : state.profile.address } });
}

/* ---------- orders ---------- */
export const addOrder = (o) => set({ orders: [o, ...state.orders].slice(0, 60) });
export const patchOrder = (id, more) => set({ orders: state.orders.map((o) => (o.id === id ? { ...o, ...more } : o)) });
export async function removeOrders(ids) {
  if (state.account) await saveMe({ hide: ids });
  set({ orders: state.orders.filter((o) => !ids.includes(o.id)), hidden: [...new Set([...state.hidden, ...ids])].slice(-300) });
}
export async function checkOrders(only) {
  const open = state.orders.filter((o) => (only ? o.id === only : !finished(o)));
  const got = await Promise.all(open.map((o) => api.ask(`/api/${o.kind === 'booking' ? 'bookings' : 'orders'}/${encodeURIComponent(o.id)}/status?key=${encodeURIComponent(o.key)}`).then((s) => [o.id, s]).catch((e) => [o.id, e.status === 404 ? { gone: true } : null])));
  const by = Object.fromEntries(got.filter(([, s]) => s));
  if (Object.keys(by).length) set({ orders: state.orders.map((o) => (by[o.id] ? { ...o, ...by[o.id], id: o.id, kind: o.kind, key: o.key, checkedAt: Date.now() } : o)) });
}

// Keeps the page in front up to date: the website every minute, open orders every ten seconds.
export function useFresh() {
  const on = useContext(Active);
  useEffect(() => {
    if (!on) return undefined;
    start().then(() => { if (Date.now() - state.contentAt > 5000) loadContent(); checkOrders(); });
    const a = setInterval(loadContent, 60e3);
    const b = setInterval(() => checkOrders(), 10e3);
    return () => { clearInterval(a); clearInterval(b); };
  }, [on]);
}
