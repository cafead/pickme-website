// Changes that are not saved yet belong to the person who made them. Signing out (here or from another iPad) puts them away
// under her name instead of throwing them away, and they come back when the same person signs in on this iPad again.
//   const ipad = keeper('menu:draft', 'Menu and photos', { value: () => {…} or null, load: (value or null) => {…} });
// `value` = what is not saved now, `load` = start again with this (null: with nothing). Drafts that live only on the iPad's
// disk need no keeper; the beginning of their name stands in DISK.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getToken } from './api';

const AWAY = 'away:';
const DISK = [['paper:letter:', 'Letters'], ['draft:offer', 'Offers'], ['pm.recipe.', 'Profit'], ['pm.orders.delivery', 'New delivery'], ['live:stock-round', 'Stock count']];
const keepers = new Map();
let signIns = 0;
export const signInNow = () => signIns; // moves at every signing out: what began before must not be written or sent after
export function keeper(key, name, { value, load }) {
  keepers.set(key, { name, value, load });
  return { write: (v) => { if (getToken()) (v ? AsyncStorage.setItem(key, JSON.stringify(v)) : AsyncStorage.removeItem(key)).catch(() => {}); } }; // signed out: nothing is written again
}
const onDisk = async () => (await AsyncStorage.getAllKeys()).filter((k) => DISK.some(([d]) => k.startsWith(d)));
// A page that does not answer must not hold up signing out.
const soon = (p) => Promise.race([Promise.resolve(p).catch(() => null), new Promise((ok) => { setTimeout(() => ok(null), 1500); })]);

// The parts with something that is not saved: ['Menu and photos', 'Letters'].
export async function unsaved() {
  const mem = [...keepers.values()]; const have = await Promise.all(mem.map((k) => soon(k.value())));
  const disk = await onDisk();
  return [...mem.filter((_, i) => have[i]).map((k) => k.name), ...DISK.filter(([d]) => disk.some((k) => k.startsWith(d))).map(([, name]) => name)];
}
// Signing out. Gives how many were put away.
export async function putAway(who) {
  signIns += 1;
  const rows = [];
  for (const [key, k] of keepers) { const v = await soon(k.value()); if (v) rows.push([`${AWAY}${who}:${key}`, JSON.stringify(v)]); } // eslint-disable-line no-await-in-loop
  for (const key of await onDisk()) rows.push([`${AWAY}${who}:${key}`, await AsyncStorage.getItem(key)]); // eslint-disable-line no-await-in-loop
  if (rows.length) await AsyncStorage.multiSet(rows);
  return rows.length;
}
export const isAway = (key) => key.startsWith(AWAY);
// Signing in, before any page is there: hers come back, and nothing of the person before stays in memory.
export async function bringBack(who) {
  const from = `${AWAY}${who}:`; const mine = new Map();
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(from));
    for (const k of keys) mine.set(k.slice(from.length), await AsyncStorage.getItem(k)); // eslint-disable-line no-await-in-loop
    if (keys.length) { await AsyncStorage.multiSet([...mine]); await AsyncStorage.multiRemove(keys); }
  } catch (e) { /* they stay put away until the next time */ }
  keepers.forEach((k, key) => { let v = null; try { v = JSON.parse(mine.get(key) || 'null'); } catch (e) { /* starts empty */ } k.load(v); });
}
