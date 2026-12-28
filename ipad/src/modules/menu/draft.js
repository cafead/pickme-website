// Her changes to the menu, cakes, gallery and extras before they are saved. She edits freely on every page of this part; one Save
// puts all of it on the website. Until then it can be undone step by step, and it is kept on the iPad: leaving the page, closing
// the app or losing the internet does not lose it.
import { useMemo, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useContent, saveContent } from '../../core/content';
import { toast } from '../../ui';
import { done } from '../../core/haptic';
import { changesOf } from './changes';
import { cats } from './items';
import { merge, mergeMenu, same, share } from './merge';

const PARTS = ['menu', 'cake', 'gallery', 'extras', 'upsell', 'crops'];
const KEEP = 'menu:draft';
const NONE = { base: null, now: null, past: [], next: [], at: 0, saving: false };
let st = NONE; let latest = null; let lastKey = ''; let lastAt = 0; let timer = 0;
const subs = new Set();
const copy = (x) => JSON.parse(JSON.stringify(x));
const pick = (c) => Object.fromEntries(PARTS.map((k) => [k, c[k] || {}]));
const mergeAll = (b, m, t) => Object.fromEntries(PARTS.map((k) => [k, k === 'menu' ? mergeMenu(b.menu, m.menu, t.menu) : merge(b[k], m[k], t[k])]));

function keep() { // a moment after the last touch, not at every letter
  clearTimeout(timer);
  timer = setTimeout(() => { if (st.base) AsyncStorage.setItem(KEEP, JSON.stringify({ base: st.base, now: st.now, at: st.at })).catch(() => {}); else AsyncStorage.removeItem(KEEP).catch(() => {}); }, 400);
}
function set(x) { st = { ...st, ...x }; subs.forEach((f) => f()); keep(); }
AsyncStorage.getItem(KEEP).then((raw) => { if (raw && !st.base) { const d = JSON.parse(raw); if (d.base && d.now) set({ ...d, saving: false }); } }).catch(() => {});

// edit((d) => { d.menu.note = 'New'; }, 'note'): d is the draft, to be changed in place. The same key within two seconds is one step
// back, so Undo takes a word away and not a letter.
export function edit(fn, key = '') {
  if (!st.now && !latest) return;
  const was = st.now || pick(latest);
  const next = copy(was); fn(next);
  const now = share(was, next);
  if (now === was) return;
  const t = Date.now(); const joined = key && key === lastKey && t - lastAt < 2000 && st.past.length;
  lastKey = key; lastAt = t;
  set({ base: st.base || was, now, past: joined ? st.past : [...st.past.slice(-59), was], next: [], at: t });
}
export const undo = () => { if (!st.past.length) return; lastKey = ''; set({ now: st.past[st.past.length - 1], past: st.past.slice(0, -1), next: [st.now, ...st.next] }); };
export const redo = () => { if (!st.next.length) return; lastKey = ''; set({ now: st.next[0], past: [...st.past, st.now], next: st.next.slice(1) }); };
export const throwAway = () => { lastKey = ''; set(NONE); };
export async function save() {
  const { base, now } = st; if (!base || st.saving) return false;
  const list = changesOf(base, now);
  const unnamed = cats(now).find((g) => !String(g.name || '').trim() || (g.items || []).some((x) => !String(x.name || '').trim()));
  if (unnamed) { toast(unnamed.name ? `An item in ${unnamed.name} has no name yet. Name it or delete it, then save.` : 'A section has no name yet. Name it or delete it, then save.', 'bad'); return false; }
  set({ saving: true });
  try {
    let fresh = null;
    await saveContent((c) => { fresh = mergeAll(base, now, pick(c)); Object.assign(c, fresh); }, `iPad: ${[...new Set(list.map((x) => x.title))].join(', ')}`.slice(0, 80));
    // Whatever she typed while it was being sent stays as a new unsaved change.
    if (st.now === now) set(NONE); else set({ base: fresh, now: mergeAll(now, st.now, fresh), past: [], next: [], saving: false });
    lastKey = ''; done(); toast('Saved. It is on the website now.');
    return true;
  } catch (e) { set({ saving: false }); toast(e.offline ? 'No internet connection, so it is not on the website yet. Your changes are safe on this iPad.' : `${e.message} Your changes are still here.`, 'bad'); return false; }
}
// One setting straight to the website (the Colour cards switch). Changes that are not saved yet stay as they are.
export async function saveNow(fn, note) {
  const next = await saveContent((c) => { fn(c); }, note);
  if (st.base) { const b = copy(st.base); const n = copy(st.now); fn(b); fn(n); set({ base: b, now: n, past: [], next: [] }); }
  return next;
}
const read = () => st;
export const useDraftState = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, read, read);
// { c = the website's content with her changes in it (null while loading), live, dirty, changes, canUndo, canRedo, saving, at }
export function useDraft() {
  const live = useContent();
  const s = useDraftState();
  if (live.data) latest = live.data;
  const c = useMemo(() => (live.data ? { ...live.data, ...(s.now || {}) } : null), [live.data, s.now]);
  const changes = useMemo(() => { if (!s.base || same(s.base, s.now)) return []; const l = changesOf(s.base, s.now); return l.length ? l : [{ title: 'Menu and photos', what: 'small changes' }]; }, [s.base, s.now]);
  return { c, live, changes, dirty: changes.length > 0, canUndo: s.past.length > 0, canRedo: s.next.length > 0, saving: s.saving, at: s.at };
}
