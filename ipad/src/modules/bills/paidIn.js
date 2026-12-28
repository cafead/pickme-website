// Fonepay money that is in while its bill is not saved yet. Kept on the iPad per bill, so closing the panel or the app in that
// moment goes on with the same payment and never asks the customer to pay twice.
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { get } from '../../core/api';

const KEY = 'pm.bills.paidin';
let st = { ready: false, rows: {} };
const subs = new Set();
const set = (next) => { st = next; subs.forEach((f) => f()); };
const store = (rows) => { set({ ...st, rows }); AsyncStorage.setItem(KEY, JSON.stringify(rows)).catch(() => {}); };
AsyncStorage.getItem(KEY).then((t) => set({ ready: true, rows: { ...(t ? JSON.parse(t) : {}), ...st.rows } })).catch(() => set({ ...st, ready: true }));
// A QR that was left before the customer paid, and paid after all: the first of the list whose money is in, else null.
// Asked of the cafe's server, which asks Fonepay. A payment that is on a bill already does not count.
export async function askPaid(list) {
  for (const q of [...list].reverse()) {
    try { const p = await get(`/api/pay/fonepay/${encodeURIComponent(q.ref)}`); if (p.status === 'paid' && !p.used) return q; } catch (e) { /* no answer: asked again next time */ } // eslint-disable-line no-await-in-loop
  }
  return null;
}
// The QRs shown for a printed bill or an online order: rows 'qr:<name>'.
export const noteQrOf = (key, q) => store({ ...st.rows, [`qr:${key}`]: [...(st.rows[`qr:${key}`] || []), { ...q, at: Date.now() }].slice(-3) });
export async function lookQrsOf(key, except) {
  if (st.rows[key]) return true;
  const list = (st.rows[`qr:${key}`] || []).filter((q) => q.at > Date.now() - 86400e3 && q.ref !== except);
  const q = list.length ? await askPaid(list) : null;
  if (!q || st.rows[key]) return Boolean(st.rows[key]);
  keepPaid(key, { ref: q.ref, amount: q.amount, billRef: q.billRef });
  return true;
}
// { ready, rows: { 'bill:<id>' | 'order:<id>': { ref, amount, billRef }, 'qr:…': [{ ref, amount, billRef, at }] } }
export const usePaidIn = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => st, () => st);
export const keepPaid = (key, v) => store({ ...st.rows, [key]: v });
export const dropPaid = (key) => { if (!st.rows[key] && !st.rows[`qr:${key}`]) return; const rows = { ...st.rows }; delete rows[key]; delete rows[`qr:${key}`]; store(rows); };
