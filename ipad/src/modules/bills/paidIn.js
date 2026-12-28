// Fonepay money that is in while its bill is not saved yet. Kept on the iPad per bill, so closing the panel or the app in that
// moment goes on with the same payment and never asks the customer to pay twice.
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'pm.bills.paidin';
let st = { ready: false, rows: {} };
const subs = new Set();
const set = (next) => { st = next; subs.forEach((f) => f()); };
const store = (rows) => { set({ ...st, rows }); AsyncStorage.setItem(KEY, JSON.stringify(rows)).catch(() => {}); };
AsyncStorage.getItem(KEY).then((t) => set({ ready: true, rows: { ...(t ? JSON.parse(t) : {}), ...st.rows } })).catch(() => set({ ...st, ready: true }));
// { ready, rows: { 'bill:<id>' | 'order:<id>': { ref, amount, billRef } } }
export const usePaidIn = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => st, () => st);
export const keepPaid = (key, v) => store({ ...st.rows, [key]: v });
export const dropPaid = (key) => { if (!st.rows[key]) return; const rows = { ...st.rows }; delete rows[key]; store(rows); };
