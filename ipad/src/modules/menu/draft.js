// Her changes to the menu, cakes, gallery and extras before they are saved. She edits freely on every page of this part; one Save
// puts all of it on the website. Until then it can be undone step by step, and it is kept on the iPad: leaving the page, closing
// the app or losing the internet does not lose it.
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useContent, saveContent } from '../../core/content';
import { toast } from '../../ui';
import { done } from '../../core/haptic';
import { changesOf } from './changes';
import { cats, tidy } from './items';
import { merge, mergeMenu, same, share } from './merge';
import { keeper } from '../../core/drafts';
import { sure } from './sure';

const PARTS = ['menu', 'cake', 'gallery', 'extras', 'upsell', 'crops'];
const KEEP = 'menu:draft';
const NONE = { base: null, now: null, past: [], next: [], at: 0, saving: false, clash: [], nameless: false };
let st = NONE; let latest = null; let lastKey = ''; let lastAt = 0; let timer = 0;
const subs = new Set();
const copy = (x) => JSON.parse(JSON.stringify(x));
const pick = (c) => Object.fromEntries(PARTS.map((k) => [k, c[k] || {}]));
const mergeAll = (b, m, t, log) => Object.fromEntries(PARTS.map((k) => [k, k === 'menu' ? mergeMenu(b.menu, m.menu, t.menu, log) : merge(b[k], m[k], t[k], log, [k])]));

export const changed = (s) => Boolean(s.base) && s.now !== s.base && !same(s.base, s.now);
function keep() { // a moment after the last touch, not at every letter
  clearTimeout(timer);
  timer = setTimeout(() => ipad.write(open()), 400);
}
const open = () => (changed(st) ? { base: st.base, now: st.now, at: st.at } : null);
const ipad = keeper(KEEP, 'Menu and photos', { value: open, load: (d) => { lastKey = ''; latest = null; set({ ...NONE, ...d }); } });
function set(x) { st = { ...st, ...x }; subs.forEach((f) => f()); keep(); }
AsyncStorage.getItem(KEEP).then((raw) => { if (raw && !st.base) { const d = JSON.parse(raw); if (changed(d)) set({ ...d, saving: false }); } }).catch(() => {});

// Somebody else saved the website meanwhile: her changes, and every step back, are put on top of the newest version, so she sees
// theirs too and a step back never takes it away.
function onto(c) {
  if (!st.base || st.saving) return;
  const now = pick(c); if (same(now, st.base)) return;
  const on = (d) => mergeAll(st.base, d, now); const log = [];
  set({ base: now, now: mergeAll(st.base, st.now, now, log), clash: [...st.clash, ...log], past: st.past.map(on), next: st.next.map(on) });
}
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
export const clashRead = () => set({ clash: [] });
export const throwAway = () => { lastKey = ''; set(NONE); };
export async function save() {
  if (!st.base || st.saving) return false;
  const { d: clean, bad } = tidy(st.now);
  if (bad) { toast(bad, 'bad'); return false; }
  if (!same(clean, st.now)) set({ now: share(st.now, clean) });
  const { base, now } = st;
  const list = changesOf(base, now);
  const unnamed = cats(now).find((g) => !String(g.name || '').trim() || (g.items || []).some((x) => !String(x.name || '').trim()));
  if (unnamed) { set({ nameless: true }); toast(unnamed.name ? `An item in ${unnamed.name} has no name yet. Name it or delete it, then save.` : 'A section has no name yet. Name it or delete it, then save.', 'bad'); return false; }
  set({ saving: true });
  try {
    let fresh = null; let log = [];
    await sure((e) => saveContent(e, `iPad: ${[...new Set(list.map((x) => x.title))].join(', ')}`.slice(0, 80)), (c) => { log = []; fresh = mergeAll(base, now, pick(c), log); Object.assign(c, fresh); });
    if (!st.saving) return true; // signed out meanwhile
    // Whatever she typed while it was being sent stays as a new unsaved change.
    const clash = [...st.clash, ...log];
    if (st.now === now) set({ ...NONE, clash }); else set({ clash, base: fresh, now: mergeAll(now, st.now, fresh), past: [], next: [], saving: false });
    lastKey = ''; done(); toast('Saved. It is on the website now.');
    return true;
  } catch (e) { set({ saving: false }); toast(e.offline ? e.message : `${e.message} Your changes are still here.`, 'bad'); return false; }
}
// One setting straight to the website (the Colour cards switch). Changes that are not saved yet stay as they are.
export async function saveNow(fn, note) {
  const next = await saveContent((c) => { fn(c); }, note);
  const also = (d) => { const x = copy(d); fn(x); return x; }; // in every step back too, so Undo never takes this one away
  if (st.base) set({ base: also(st.base), now: also(st.now), past: st.past.map(also), next: st.next.map(also) });
  return next;
}
const read = () => st;
export const useDraftState = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, read, read);
// { c = the website's content with her changes in it (null while loading), live, dirty, changes, canUndo, canRedo, saving, at }
export function useDraft() {
  const live = useContent();
  const s = useDraftState();
  if (live.data) latest = live.data;
  useEffect(() => { if (live.data) onto(live.data); }, [live.data]);
  const c = useMemo(() => (live.data ? { ...live.data, ...(s.now || {}) } : null), [live.data, s.now]);
  const changes = useMemo(() => { if (!changed(s)) return []; const l = changesOf(s.base, s.now); return l.length ? l : [{ title: 'Menu and photos', what: 'small changes' }]; }, [s.base, s.now]);
  return { c, live, changes, dirty: changes.length > 0, canUndo: s.past.length > 0, canRedo: s.next.length > 0, saving: s.saving, at: s.at, clash: s.clash };
}
