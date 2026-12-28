import { match } from '../menu/merge';
// Reading and changing one spot of the website's content without touching the rest. A path is 'hero.title' or
// 'events.items.@christmas-week.title': '@x' is the entry with the id x (its place in the list may change while she works).
export const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
export const idOf = (x) => (isObj(x) ? x.id || x.key || '' : '');
const split = (p) => (Array.isArray(p) ? p : String(p).split('.'));
const spot = (o, s) => (Array.isArray(o) && s[0] === '@' ? o.findIndex((x) => String(idOf(x)) === s.slice(1)) : Array.isArray(o) ? Number(s) : s);
export const segment = (list, i) => { const id = idOf(list[i]); return id && !/\./.test(id) && list.filter((x) => idOf(x) === id).length === 1 ? `@${id}` : String(i); };
export const getAt = (o, path) => split(path).reduce((a, s) => (a === null || a === undefined ? undefined : a[spot(a, s)]), o);
export function setAt(o, path, value) {
  const [s, ...rest] = split(path);
  const base = Array.isArray(o) ? o.slice() : isObj(o) ? { ...o } : {};
  const k = spot(base, s);
  if (k === -1) return o; // the entry is gone: nothing to change
  const v = rest.length ? setAt(base[k], rest, value) : value;
  if (v === undefined) delete base[k]; else base[k] = v;
  return base;
}
export function same(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  const k = Object.keys(a);
  return k.length === Object.keys(b).length && k.every((x) => x in b && same(a[x], b[x]));
}
// What she changed (was -> mine), put on top of what is on the server now: the same way as in Menu and photos.
export { merge } from '../menu/merge';
// The way to an entry after somebody else's change came in: an entry without an id is known by its place, and that may be another
// one now. An entry that was deleted there gives 'gone', which leads nowhere.
export function carry(from, to, at) {
  let a = ''; let b = ''; let same0 = true;
  const out = at.map((step) => {
    const l = getAt(from, join(a, step.k)); const m = getAt(to, join(b, step.k)); let { s } = step;
    if (!s.startsWith('@') && Array.isArray(l) && Array.isArray(m)) { const i = match(l, m).indexOf(Number(s)); s = i < 0 ? 'gone' : segment(m, i); }
    a = join(a, step.k, step.s); b = join(b, step.k, s);
    if (s === step.s) return step;
    same0 = false; return { ...step, s };
  });
  return same0 ? at : out;
}
export const join = (...p) => p.filter((x) => x !== '' && x !== undefined).join('.');
