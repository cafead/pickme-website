// Version 2.0 (owner, 1 Dec 2026): this phone's own settings, kept on the phone. Read with get(), changed with set();
// screens that care subscribe with useP(). Loaded once when the app opens (load()).
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'pms.prefs';
const DEF = {
  mute: [], // kinds of alerts this phone does not want (see ALERTS in Settings.js)
  ringUntil: true, // a new order keeps ringing on this phone until someone opens it
  awake: false, // keep the screen on while the app is open (the cafe phone at the counter)
  large: false, // larger text
  autoPrint: true, // print the bill by itself after payment
  copies: 1, // copies of each bill
  night: 'off', // 'off' | 'on' | 'auto' (after 6 PM)
  softChat: true, // a softer sound for chats than for orders
};
let P = { ...DEF };
const subs = new Set();
export const get = (k) => P[k];
export const all = () => ({ ...P });
export async function load() {
  try { const raw = await AsyncStorage.getItem(KEY); if (raw) P = { ...DEF, ...JSON.parse(raw) }; } catch (e) { /* defaults */ }
  subs.forEach((f) => f(P));
  return P;
}
export async function set(k, v) {
  P = { ...P, [k]: v };
  subs.forEach((f) => f(P));
  await AsyncStorage.setItem(KEY, JSON.stringify(P)).catch(() => {});
}
export function useP() {
  const [p, setP] = useState(P);
  useEffect(() => { const f = (x) => setP(x); subs.add(f); return () => { subs.delete(f); }; }, []);
  return p;
}
// Night look now? 'auto' = from 6 PM until 6 AM Nepal time.
export function nightNow(p = P) {
  if (p.night === 'on') return true;
  if (p.night !== 'auto') return false;
  const h = new Date(Date.now() + 345 * 60e3).getUTCHours();
  return h >= 18 || h < 6;
}
