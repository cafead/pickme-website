// Arpana's notes and tasks. They live on the iPad first, so writing never waits for the internet; what changed is sent as
// soon as it can be, and the newer change of a note wins (server/ipad.js).
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as api from './api';
import { newId, today } from './format';

const KEY = 'notes';
let st = { rows: [], dirty: [], loaded: false };
const subs = new Set();
const set = (next) => { st = { ...st, ...next }; subs.forEach((f) => f()); AsyncStorage.setItem(KEY, JSON.stringify({ rows: st.rows, dirty: st.dirty })).catch(() => {}); };
const ready = AsyncStorage.getItem(KEY).then((t) => { const o = t ? JSON.parse(t) : {}; st = { rows: o.rows || [], dirty: o.dirty || [], loaded: true }; subs.forEach((f) => f()); }).catch(() => { st = { ...st, loaded: true }; });
let busy = false;
export async function sync() {
  await ready;
  const me = api.getToken();
  if (busy || !me) return;
  busy = true;
  try {
    const ids = st.dirty.slice();
    const sent = st.rows.filter((r) => ids.includes(r.id));
    const { rows } = await api.post('/api/admin/ipad/notes', { changes: sent });
    if (api.getToken() !== me) return; // signed out meanwhile: these are not the notes of who is here now
    const was = new Map(sent.map((r) => [r.id, r.at]));
    const dirty = st.dirty.filter((id) => { const r = st.rows.find((x) => x.id === id); return r && was.get(id) !== r.at; }); // changed again meanwhile
    const mine = st.rows.filter((r) => dirty.includes(r.id));
    set({ rows: [...mine, ...rows.filter((r) => !dirty.includes(r.id))], dirty });
  } catch (e) { /* sent later */ } finally { busy = false; if (api.getToken() && api.getToken() !== me) sync(); }
}
let timer = null;
const soon = () => { clearTimeout(timer); timer = setTimeout(sync, 900); };
// `seen`: the note as it was when its sheet was opened. Another iPad's words that came in meanwhile are then kept as a copy.
export function saveNote(note, seen) {
  const at = new Date().toISOString();
  const old = note.id && st.rows.find((r) => r.id === note.id);
  // `base` = the state this change was made on: when another iPad changed the note meanwhile, the server keeps both.
  const base = !old ? '' : seen && seen.at && seen.at !== old.at ? seen.at : st.dirty.includes(old.id) ? old.base || '' : old.at;
  const row = { kind: 'note', title: '', text: '', items: [], done: false, pinned: false, color: 'plain', due: '', made: at, ...old, ...note, id: note.id || newId('n'), at, base };
  set({ rows: [row, ...st.rows.filter((r) => r.id !== row.id)], dirty: [...new Set([...st.dirty, row.id])] });
  soon();
  return row;
}
export const dropNote = (id) => saveNote({ id, deleted: true });
export async function forgetNotes() { await ready; set({ rows: [], dirty: [] }); }
setInterval(() => { if (st.dirty.length) sync(); }, 20000);
// What was written on another iPad comes when the app is opened again, and every minute while a page with notes is there.
let front = true;
AppState.addEventListener('change', (s) => { front = s === 'active'; if (front && subs.size) sync(); });
setInterval(() => { if (front && subs.size) sync(); }, 60000);
const snap = () => st;
export function useNotes() {
  const s = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, snap, snap);
  useEffect(() => { sync(); }, []);
  const rows = s.rows.filter((r) => !r.deleted).sort((a, b) => (b.pinned - a.pinned) || (a.at < b.at ? 1 : -1));
  return { rows, notes: rows.filter((r) => r.kind !== 'task'), tasks: rows.filter((r) => r.kind === 'task'), waiting: s.dirty.length, loaded: s.loaded };
}
export const taskOrder = (a, b) => (a.done - b.done) || ((a.due || '9999') < (b.due || '9999') ? -1 : (a.due || '9999') > (b.due || '9999') ? 1 : a.made < b.made ? 1 : -1);
export const late = (t) => !t.done && t.due && t.due < today();
