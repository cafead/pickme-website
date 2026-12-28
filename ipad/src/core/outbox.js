// Things written without internet are kept here and sent when it is back. Each has its own id, and the server keeps a thing
// sent twice only once.
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as api from './api';
import { newId } from './format';

const KEY = 'outbox';
let rows = [];
let sending = false;
const subs = new Set();
const ready = AsyncStorage.getItem(KEY).then((t) => { if (t) rows = [...JSON.parse(t), ...rows]; tell(); }).catch(() => {});
function tell() { subs.forEach((f) => f()); }
const save = () => { tell(); return AsyncStorage.setItem(KEY, JSON.stringify(rows)).catch(() => {}); };
export const useOutbox = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => rows, () => rows);
// put(path, body): sent now if it can be, otherwise later. Gives { sent, result }.
export async function put(path, body) {
  await ready;
  const row = { id: newId('o'), path, body: { id: newId('x'), ...body }, at: Date.now() };
  rows = [...rows, row]; await save();
  const result = await flush(row.id);
  return { sent: !rows.some((r) => r.id === row.id), result };
}
// What the server will never take: said once, and the words are kept (App.js gives the place to say it).
let onRefused = () => {};
export const whenRefused = (fn) => { onRefused = fn; };
const about = (r) => `${r.path} ${r.body.idea || r.body.id}`; // changes of one thing stay in their order
export async function flush(want) {
  await ready;
  if (sending || !api.getToken()) return null;
  sending = true;
  let got = null; const held = new Set();
  try {
    for (const r of rows.slice()) {
      if (held.has(about(r))) continue;
      try {
        const a = await api.post(r.path, r.body);
        if (r.id === want) got = a;
        rows = rows.filter((q) => q.id !== r.id); await save();
      } catch (e) {
        if (e.offline || e.status === 401) break; // later
        if (e.status === 429 || e.status >= 500) { held.add(about(r)); continue; } // this one later, the next one now
        rows = rows.filter((q) => q.id !== r.id); await save(); // the server will never take it
        if (r.id === want) throw e;
        onRefused(r, e.message);
      }
    }
  } finally { sending = false; }
  return got;
}
// Signed out: nothing written here may be sent under the next sign-in.
export async function forgetOutbox() { await ready; rows = []; await save(); }
setInterval(() => { if (rows.length) flush().catch(() => {}); }, 15000);
