// What is typed in the set-up and not saved yet. It lives outside the screens, so looking something up in another part of the
// app, or turning the iPad, loses nothing. Only what was changed goes to the server.
import { useSyncExternalStore } from 'react';
import { get, put, upload, BASE } from '../../../core/api';
import { change, refresh } from '../../../core/live';
import { SETUP } from '../data';

let draft = {};
const subs = new Set();
const set = (next) => { draft = next; subs.forEach((f) => f()); };
export const useDraft = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => draft, () => draft);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Typing the old value again takes the change back.
export function edit(setup, key, value) { const next = { ...draft, [key]: value }; if (same(value, setup[key])) delete next[key]; set(next); }
export const forget = () => set({});
export async function saveDraft() { const sent = draft; const r = await saveNow(sent); set(Object.fromEntries(Object.entries(draft).filter(([k, v]) => !same(v, sent[k])))); return r; }
export async function saveNow(fields) { const r = await put('/api/admin/bill-setup', fields); change(SETUP, () => r); refresh(SETUP); return r; }

// Changing or removing a counter-only item sends the whole list. The server leaves the pictures out when it writes that list
// (server/billing.js), so any picture that got lost is put back right after.
export async function saveItems(edited) {
  const fresh = await get(SETUP);
  let r = await put('/api/admin/bill-setup', { items: edited(fresh.items || []) });
  for (const old of (fresh.items || []).filter((it) => it.image)) {
    const it = (r.items || []).find((v) => v.id === old.id);
    if (it && !it.image) { const blob = await (await fetch(BASE + old.image)).blob(); const back = await upload(`/api/desk/items/${old.id}/photo`, blob, blob.type || 'image/jpeg'); r = { ...r, items: back.items }; }
  }
  change(SETUP, () => r); refresh(SETUP);
  return r;
}
