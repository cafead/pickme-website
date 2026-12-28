// How fast a supply goes, from its own history: what was written as used, and what a new count shows is gone.
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { get } from '../../core/api';
import { addDays, adLabel, dayOf, today, weekday } from '../../core/format';
import { SUP, counted } from './data';

const DAY = 864e5; const LONG = 28;
const FIX = 15 * 60e3; // a second count within 15 minutes corrects the first one, it is not use
const real = (r) => Number.isFinite(r.left) && ['use', 'set', 'arrived', 'new'].includes(r.kind);
// rows: the server's history (newest first). Gives { from, drops: [{ at, qty }] }.
export function drops(rows) {
  const list = rows.filter(real).slice().reverse(); const out = [];
  list.forEach((r, k) => {
    const before = list[k - 1];
    if (!Number.isFinite(r.was) || r.left >= r.was || r.kind === 'arrived') return;
    if (r.kind === 'set' && before && before.kind === 'set' && Date.parse(r.at) - Date.parse(before.at) < FIX) return;
    out.push({ at: r.at, qty: Math.round((r.was - r.left) * 100) / 100 });
  });
  return { from: list.length ? list[0].at : '', drops: out };
}
// Needs two days of history, otherwise one busy morning would decide it. null = not known yet.
export function speed(use, left) {
  if (!use || !use.from || !use.drops.length) return null;
  const start = Math.max(Date.parse(use.from), Date.now() - LONG * DAY); const days = (Date.now() - start) / DAY;
  const sum = use.drops.reduce((s, d) => s + (Date.parse(d.at) >= start ? d.qty : 0), 0);
  if (days < 2 || sum <= 0) return null;
  const perDay = sum / days;
  return { perDay, days: Number.isFinite(left) ? left / perDay : null };
}
export function lasts(days) {
  if (days === null || days === undefined) return '';
  if (days <= 0) return 'Finished';
  if (days < 1) return 'Runs out today';
  const d = Math.floor(days);
  return d < 14 ? `Lasts about ${d === 1 ? '1 day' : `${d} days`}` : d < 60 ? `Lasts about ${Math.round(d / 7)} weeks` : 'Lasts more than 2 months';
}
export const until = (days) => { const day = addDays(today(), Math.floor(days)); return days < 1 ? 'today' : days < 7 ? weekday(day) : adLabel(day); };
export function byDay(use, n = 14) {
  const sums = {}; for (let i = n - 1; i >= 0; i -= 1) sums[addDays(today(), -i)] = 0;
  use.drops.forEach((d) => { const k = dayOf(d.at); if (sums[k] !== undefined) sums[k] = Math.round((sums[k] + d.qty) * 100) / 100; });
  return sums;
}

// For the whole list: the server gives the history of one thing at a time, so only things that changed since last time are
// asked, one after another, and the answers stay on the iPad ("live:" is wiped when she signs out, like all figures).
const KEEP = 'live:stock-use';
let known = null; let busy = false; let next = null;
const subs = new Set(); const tell = () => subs.forEach((f) => f());
async function learn(items) {
  if (busy) { next = items; return; }
  busy = true;
  try {
    if (!known) { known = JSON.parse((await AsyncStorage.getItem(KEEP).catch(() => null)) || '{}'); tell(); }
    const old = items.filter((i) => counted(i) && (known[i.id] || {}).stamp !== i.at);
    for (const i of old) known[i.id] = { stamp: i.at, ...drops((await get(`${SUP}/${i.id}/history`)).rows) };
    if (old.length) { AsyncStorage.setItem(KEEP, JSON.stringify(known)).catch(() => {}); tell(); }
  } catch (e) { /* no internet: what is known stays */ } finally { busy = false; }
  if (next) { const n = next; next = null; learn(n); }
}
export function useSpeeds(items) {
  const [, draw] = useState(0);
  const stamp = (items || []).filter(counted).map((i) => i.id + i.at).join();
  useEffect(() => { const f = () => draw((x) => x + 1); subs.add(f); return () => subs.delete(f); }, []);
  useEffect(() => { if (items && stamp) learn(items); }, [stamp]); // eslint-disable-line react-hooks/exhaustive-deps
  return (i) => speed(known && known[i.id], i.left);
}
