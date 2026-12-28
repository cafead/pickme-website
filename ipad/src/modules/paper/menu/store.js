// What she is changing on the paper menu. It stays as she left it when she goes to another part, and is kept on the iPad,
// until she saves it or throws it away. Undo and redo go back through every change.
import { useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { saveContent, useContent } from '../../../core/content';
import { clone, merge, sync } from './model';
import { keeper } from '../../menu/forgotten';
import { sure } from '../../menu/sure';
import { rs } from '../../../core/format';

const KEY = 'paper:menu';
let st = { base: null, draft: null, undo: [], redo: [], dirty: false };
let step = { key: '', at: 0 };
let writing = null;
const subs = new Set();
const same = (a, b) => JSON.stringify([a.menu, a.printMenu]) === JSON.stringify([b.menu, b.printMenu]);
function set(next) {
  st = { ...st, ...next };
  if (st.base && st.draft) st.dirty = st.draft !== st.base && !same(st.draft, st.base);
  subs.forEach((f) => f());
  clearTimeout(writing);
  writing = setTimeout(() => ipad.write(st.dirty ? { base: st.base, draft: st.draft } : null), 700);
}
const ipad = keeper(KEY, () => { step.key = ''; set({ base: null, draft: null, undo: [], redo: [], dirty: false }); if (newest) start(newest); });
let newest = null;
const kept = AsyncStorage.getItem(KEY).then((t) => { if (t && !st.draft) { const o = JSON.parse(t); if (o.base && o.draft) { ipad.found(); set(o); } } }).catch(() => {});
const from = (c) => ({ ...sync(clone({ menu: c.menu, printMenu: c.printMenu })), raw: JSON.stringify(c.printMenu) });

// The newest content from the server becomes the starting point, but never over changes that are not saved.
function start(c) { if (!st.dirty && c.printMenu && c.printMenu.styles) { const b = from(c); if (!st.base || st.base.raw !== b.raw || !same(st.base, b)) set({ base: b, draft: b, undo: [], redo: [] }); } }

// edit((d) => { d.printMenu.page.top = 9; }, 'top');   changes with the same key within 1.5 seconds are one step for Undo
export function edit(fn, key = '') {
  if (!st.draft) return undefined;
  const d = clone(st.draft); const out = fn(d); sync(d);
  const now = Date.now(); const goesOn = key && key === step.key && now - step.at < 1500;
  step = { key, at: now };
  set({ draft: d, undo: goesOn ? st.undo : [...st.undo.slice(-199), st.draft], redo: [] });
  return out;
}
export function undo() { if (st.undo.length) { step.key = ''; set({ draft: st.undo[st.undo.length - 1], undo: st.undo.slice(0, -1), redo: [...st.redo, st.draft] }); } }
export function redo() { if (st.redo.length) { step.key = ''; set({ draft: st.redo[st.redo.length - 1], redo: st.redo.slice(0, -1), undo: [...st.undo, st.draft] }); } }
export function discard() { step.key = ''; set({ draft: st.base, undo: [], redo: [] }); }
export async function save(force = false) {
  const sent = st.draft;
  if (!st.dirty) return;
  const { base } = st;
  const c = await sure((e) => saveContent(e, 'Paper menu'), (x) => { merge(x, base, sent, force); });
  const b = from(c);
  if (st.draft === sent) set({ base: b, draft: b }); else set({ base: b }); // she went on typing meanwhile
  step.key = '';
}
export function useDraft() {
  const live = useContent();
  const s = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => st, () => st);
  useEffect(() => { ipad.check(); }, []);
  useEffect(() => { newest = live.data; if (live.data) kept.then(() => start(live.data)); }, [live.data]);
  return { live, d: s.draft, dirty: s.dirty, canUndo: s.undo.length > 0, canRedo: s.redo.length > 0 };
}
// Website prices this save would take away or change a lot. A touch on the paper is enough to empty one, and an item without a price
// cannot be ordered, so she is asked first. ["Espresso Single: Rs 140 to no price", …]
export function bigPriceChanges() {
  const items = (d) => (d.menu.categories || []).flatMap((c) => c.items || []);
  if (!st.base || !st.draft) return [];
  const now = new Map(items(st.draft).map((x) => [x.id, x]));
  return items(st.base).flatMap((x) => {
    const y = now.get(x.id); if (!y) return []; // deleting an item asks by itself
    return (x.prices || []).flatMap((p, i) => {
      const is = (y.prices || []).find((q) => (q.label || '') === (p.label || '')) || ((y.prices || []).length === x.prices.length ? y.prices[i] : null);
      const a = Number(p.price) || 0; const b = Number(is && is.price) || 0;
      if (!a) return b && b < 30 ? [`${[y.name, p.label].filter(Boolean).join(' ')}: only ${rs(b)}`] : []; // emptied before, and now almost nothing: a digit is missing
      return a === b || (b && b >= a * 0.6 && b <= a * 1.6) ? [] : [`${[y.name, p.label].filter(Boolean).join(' ')}: ${rs(a)} to ${b ? rs(b) : 'no price'}`];
    });
  });
}
