// Live figures. useLive('/api/desk/orders', 8) gives { data, at, error, offline, loading, reload } and asks again every 8
// seconds while its screen is the one in front. Everything asked is kept on the iPad, so without internet the last figures
// show at once (with the time they are from). Many cards may ask for the same address: it is asked only once.
import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as api from './api';
import { isAway } from './drafts';

export const Active = createContext(true); // false while a part of the app is behind another one
const KEEP = 'live:';
const EMPTY = { data: null, at: 0, error: '', offline: false, loading: true };
const all = new Map();
let awake = true;
const net = { offline: false, subs: new Set() };
function setOffline(v) {
  if (net.offline === v) return;
  net.offline = v; net.subs.forEach((f) => f());
  if (!v) setTimeout(() => all.forEach((e) => { if (e.every.size && e.state.offline) load(e); }), 0); // back: every page that got nothing asks at once, not at its own turn
}
export const useOffline = () => useSyncExternalStore((f) => { net.subs.add(f); return () => net.subs.delete(f); }, () => net.offline, () => false);
export const isOffline = () => net.offline;

function entry(path) {
  if (!all.has(path)) {
    const e = { path, state: EMPTY, subs: new Set(), every: new Map(), last: 0, busy: null, turn: 0, text: '' };
    all.set(path, e);
    e.disk = AsyncStorage.getItem(KEEP + path).then((raw) => {
      if (!raw || e.state.data) return;
      const { d, at } = JSON.parse(raw);
      set(e, { data: d, at, loading: false });
    }).catch(() => {});
  }
  return all.get(path);
}
function set(e, next) { e.state = { ...e.state, ...next }; e.subs.forEach((f) => f()); }
async function load(e) {
  if (e.busy) return e.busy;
  e.last = Date.now();
  const turn = e.turn;
  e.busy = (async () => {
    try {
      const data = await api.get(e.path);
      setOffline(false);
      if (turn !== e.turn) return; // changed by hand meanwhile
      const text = JSON.stringify(data);
      const at = Date.now();
      // The same answer keeps the same object, so nothing is drawn again for nothing.
      set(e, text === e.text ? { at, error: '', offline: false, loading: false } : { data, at, error: '', offline: false, loading: false });
      e.text = text;
      if (text.length < 1.5e6) AsyncStorage.setItem(KEEP + e.path, JSON.stringify({ d: data, at })).catch(() => {});
    } catch (err) {
      await e.disk;
      if (err.offline) setOffline(true);
      set(e, { error: err.message, offline: Boolean(err.offline), loading: false });
    } finally { e.busy = null; }
  })();
  return e.busy;
}
// Answers kept for a day long gone (one address for each day) are cleared at the start.
setTimeout(async () => {
  try {
    const old = Date.now() - 40 * 864e5; const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(KEEP) && /\d{4}-\d\d-\d\d/.test(k));
    const gone = []; for (const k of keys) { const m = /"at":(\d+)}$/.exec((await AsyncStorage.getItem(k)) || ''); if (!m || Number(m[1]) < old) gone.push(k); }
    if (gone.length) await AsyncStorage.multiRemove(gone);
  } catch (e) { /* next time */ }
}, 20000);
setInterval(() => {
  if (!awake || !api.getToken()) return;
  const now = Date.now();
  all.forEach((e) => { const sec = Math.min(...e.every.values()); if (e.every.size && now - e.last >= sec * 1000) load(e); });
}, 1000);
AppState.addEventListener('change', (s) => { awake = s !== 'background'; if (s === 'active') all.forEach((e) => { if (e.every.size && Date.now() - e.last > 3000) load(e); }); });

export function useLive(path, seconds = 30) {
  const active = useContext(Active);
  const e = path ? entry(path) : null;
  const state = useSyncExternalStore(
    useCallback((f) => { if (!e) return () => {}; e.subs.add(f); return () => e.subs.delete(f); }, [e]),
    () => (e ? e.state : EMPTY), () => EMPTY,
  );
  useEffect(() => {
    if (!e || !active) return undefined;
    const me = {};
    e.every.set(me, seconds || 1e9);
    if (Date.now() - e.last > Math.min(5000, (seconds || 5) * 1000)) load(e);
    return () => { e.every.delete(me); };
  }, [e, active, seconds]);
  const reload = useCallback(() => (e ? load(e) : Promise.resolve()), [e]);
  return { ...state, reload };
}
// After a change: ask these again now. refresh('/api/desk/orders') also refreshes '/api/desk/orders?x=…'.
export function refresh(...paths) {
  return Promise.all([...all.values()].filter((e) => paths.some((p) => e.path === p || e.path.startsWith(`${p}?`))).map((e) => { if (!e.every.size) { e.last = 0; return null; } e.busy = null; e.turn += 1; return load(e); }));
}
// Shows a change at once, before the server's answer: change('/api/desk/orders', (d) => newD). Follow it with refresh().
export function change(path, fn) { const e = all.get(path); if (!e || e.state.data == null) return; e.turn += 1; e.text = ''; set(e, { data: fn(e.state.data) }); }
// Parts that keep something of the person in memory (unfinished words) clear it here when she signs out.
const alsoForget = new Set();
export const whenForgotten = (fn) => { alsoForget.add(fn); };
export async function forgetAll() {
  alsoForget.forEach((f) => f());
  all.forEach((e) => { e.turn += 1; e.text = ''; e.last = 0; set(e, EMPTY); });
  // Everything kept on the iPad goes, but her look, what is known about money that already came in, and what drafts.js put away.
  const stay = ['look', 'pm.bills.paidin', 'billing:sides'];
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => !stay.includes(k) && !isAway(k));
  await AsyncStorage.multiRemove(keys);
}
