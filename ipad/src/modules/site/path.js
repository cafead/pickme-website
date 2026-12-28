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
// What she changed (was -> mine), put on top of what is on the server now. Two people changing different things both keep
// their change; the same spot changed by both keeps hers.
export function merge(was, mine, now) {
  if (same(was, mine)) return now;
  if (same(was, now)) return mine;
  if (isObj(mine) && isObj(now)) {
    const w = isObj(was) ? was : {};
    const out = {};
    for (const k of new Set([...Object.keys(now), ...Object.keys(mine)])) {
      const v = merge(w[k], mine[k], now[k]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (Array.isArray(mine) && Array.isArray(now) && Array.isArray(was) && [...mine, ...now, ...was].every(idOf)) {
    const at = (l, id) => l.find((x) => idOf(x) === id);
    const order = same(was.map(idOf), mine.map(idOf)) ? now : mine; // her order when she moved, added or removed something
    const ids = [...new Set([...order.map(idOf), ...mine.map(idOf), ...now.map(idOf)])];
    return ids.filter((id) => (at(was, id) ? at(mine, id) && at(now, id) : true)).map((id) => merge(at(was, id), at(mine, id), at(now, id))).filter(Boolean);
  }
  return mine;
}
export const join = (...p) => p.filter((x) => x !== '' && x !== undefined).join('.');
