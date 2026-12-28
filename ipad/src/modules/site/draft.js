// The open draft of the website. Every panel writes here; nothing goes live until Save. The draft stays on the iPad (also
// when the app is closed), and a change made elsewhere meanwhile is taken in without losing hers.
import { useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { get } from '../../core/api';
import { saveContent, useContent } from '../../core/content';
import { keeper } from '../menu/forgotten';
import { sure } from '../menu/sure';
import { keepMain } from './events';
import { getAt, isObj, merge, same, setAt } from './path';

const KEY = 'site-draft';
const EXTRA = ['soldOut', 'deliveryOff', 'tables', 'schoolHidden', 'ownerView', '_rev', 'fixes', 'printMenu']; // the server's own
const own = (c) => Object.fromEntries(Object.entries(c).filter(([k]) => !EXTRA.includes(k)));
let st = { base: null, c: null, past: [], next: [], saving: false };
let last = { tag: '', at: 0 };
const subs = new Set();
const set = (x) => { st = { ...st, ...x }; subs.forEach((f) => f()); };
const ipad = keeper(KEY, () => { kept = Promise.resolve(null); last = { tag: '', at: 0 }; sms = null; smsRev = -1; set({ base: null, c: null, past: [], next: [] }); fresh(); });
let kept = AsyncStorage.getItem(KEY).then((t) => { if (t) ipad.found(); return t ? JSON.parse(t) : null; }).catch(() => null);
let fresh = () => {}; // brings the website in again after the draft of another sign-in was dropped

let timer = null;
function keep() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const keys = st.base ? Object.keys(st.c).filter((k) => !same(st.base[k], st.c[k])) : [];
    const pick = (o) => Object.fromEntries(keys.map((k) => [k, o[k]]));
    ipad.write(keys.length ? { was: pick(st.base), mine: pick(st.c) } : null);
  }, 500);
}

/* The SMS texts. /api/content answers `sms` with only true or false (is SMS switched on), which hides the settings, and a
 * save that sends that back puts the texts to their first state. The last saved version in History has them. */
const SMS = {
  orders: false, received: true, ready: true, onway: true, cancelled: true,
  receivedText: 'Pick Me Cafe: we have received your order {id} and are preparing it. Follow it here: {link}',
  readyText: 'Pick Me Cafe: your order {id} is ready for pickup. See you soon!',
  onwayText: 'Pick Me Cafe: your order {id} is on the way. Rider: {rider}. Follow it: {link}',
  cancelledText: 'Pick Me Cafe: your order {id} was cancelled. Questions? Call us on {phone}.',
};
let smsRev = -1;
let sms = null;
async function smsOf(live) {
  if (isObj(live.sms)) return live.sms;
  if (sms && smsRev === live._rev) return sms;
  const list = await get('/api/admin/history');
  const newest = list.map((h) => h.id).sort().pop();
  const old = newest ? await get(`/api/admin/history/${newest}`) : {};
  sms = { ...SMS, ...(isObj(old.sms) ? old.sms : {}) }; smsRev = live._rev;
  return sms;
}

// The draft and its steps back, put on a newer version of the website: a step back never takes away what somebody else changed.
const onto = (now) => ({ base: now, c: merge(st.base, st.c, now), past: st.past.map((p) => merge(st.base, p, now)), next: st.next.map((p) => merge(st.base, p, now)) });
let feeding = Promise.resolve();
function feed(live) {
  feeding = feeding.then(async () => {
    const now = own({ ...live, sms: await smsOf(live).catch(() => null) });
    if (!now.sms) { delete now.sms; if (st.base && st.base.sms) now.sms = st.base.sms; }
    if (st.base) { if (!same(st.base, now)) set(onto(now)); return; }
    const k = await kept;
    set({ base: now, c: k ? merge({ ...now, ...k.was }, { ...now, ...k.mine }, now) : now });
  }).catch(() => {});
}

export function useDraft() {
  const live = useContent(60);
  const s = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => st, () => st);
  useEffect(() => { ipad.check(); }, []);
  useEffect(() => { fresh = () => { if (live.data) feed(live.data); }; fresh(); }, [live.data]);
  return { live, c: s.c, base: s.base, dirty: isDirty(s), canUndo: s.past.length > 0, canRedo: s.next.length > 0, saving: s.saving, flags: live.data || {} };
}
const isDirty = (s) => Boolean(s.base) && s.base !== s.c && !same(s.base, s.c);
export const useUnsaved = () => { useEffect(() => { ipad.check(); }, []); return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => isDirty(st), () => false); };
export const changedAt = (path) => !same(getAt(st.base, path), getAt(st.c, path));

// Typing in one box is one step back, not one a letter.
export function editAll(fn, tag = '') {
  if (!st.c) return;
  const c = keepMain(fn(st.c));
  if (c === st.c || same(c, st.c)) return;
  const join = tag && tag === last.tag && Date.now() - last.at < 1500 && st.past.length;
  last = { tag, at: Date.now() };
  set({ c, past: join ? st.past : [...st.past.slice(-79), st.c], next: [] });
  keep();
}
export const edit = (path, value) => editAll((c) => setAt(c, path, value), String(path));
export const now = (path) => getAt(st.c, path);
export function undo() { const p = st.past[st.past.length - 1]; if (!p) return; last = { tag: '', at: 0 }; set({ c: p, past: st.past.slice(0, -1), next: [st.c, ...st.next] }); keep(); }
export function redo() { const n = st.next[0]; if (!n) return; last = { tag: '', at: 0 }; set({ c: n, past: [...st.past, st.c], next: st.next.slice(1) }); keep(); }
export function dropAll() { editAll(() => st.base); }

// Only what changed is put on the newest version of the website.
async function send(was, mine, note) {
  const live = await get('/api/content');
  const texts = await smsOf(live);
  const put = (c) => { const n = { ...c, sms: isObj(c.sms) ? c.sms : texts }; return merge({ ...n, ...was }, { ...n, ...mine }, n); };
  return sure((edit) => saveContent(edit, note.slice(0, 80)), put);
}
export async function save(note) {
  const { base, c } = st;
  set({ saving: true });
  try {
    const done = await send(base, c, note);
    const live = own(done);
    sms = done.sms; smsRev = -1;
    set({ base: live, c: merge(c, st.c, live), saving: false, past: [], next: [] }); // what was before is in History now
    keep();
  } catch (e) { set({ saving: false }); throw e; }
}
// A quick switch: saved at once, and the open draft keeps its own changes.
export async function saveNow(fn, note) {
  const was = st.base;
  const mine = fn(was);
  const done = await send(was, mine, note);
  sms = done.sms; smsRev = -1;
  set(onto(own(done)));
  keep();
}
