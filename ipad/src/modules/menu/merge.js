// Putting her changes and somebody else's together. She may edit for an hour while the website's admin page or another iPad
// saves too; on Save only what she changed is written over the newest version (three-way: how it was, hers, the newest).
export const same = (a, b) => {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => same(a[k], b[k]));
};
// The new value, but with every part that did not change kept as the same object, so only changed rows are drawn again.
export function share(old, next) {
  if (old === next || !old || !next || typeof old !== 'object' || typeof next !== 'object' || Array.isArray(old) !== Array.isArray(next)) return next;
  let all = Object.keys(old).length === Object.keys(next).length;
  Object.keys(next).forEach((k) => { next[k] = share(old[k], next[k]); if (next[k] !== old[k]) all = false; });
  return all ? old : next;
}
const plain = (v) => v && typeof v === 'object' && !Array.isArray(v);
const idOf = (x) => (plain(x) ? x.id || x.key || '' : '');
const byId = (l) => new Map((l || []).map((x) => [idOf(x), x]));
const idsOk = (...lists) => lists.every((l) => Array.isArray(l) && l.every(idOf) && new Set(l.map(idOf)).size === l.length);
// What an entry is known by: its id, else its number, size name, title, question, name, pair or picture.
const NAMES = ['no', 'label', 'title', 'q', 'name', 'image', 'url'];
const nameOf = (x) => { if (!plain(x)) return ''; if ('from' in x && 'to' in x) return x.from || x.to ? `${x.from}>${x.to}` : ''; const k = NAMES.find((n) => typeof x[n] === 'string' && x[n].trim()); return k ? `${k}:${x[k].trim()}` : ''; };
const void0 = (v) => v === undefined || v === null || v === '' || typeof v === 'boolean' || (Array.isArray(v) && !v.length);
// How alike two entries are, 0 to 1; only yes/no and empty boxes do not count.
function alike(a, b) {
  if (!plain(a) || !plain(b)) return same(a, b) ? 1 : 0;
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !void0(a[k]) || !void0(b[k]));
  const off = keys.filter((k) => !same(a[k], b[k])).length;
  if (!off) return 1;
  return (off === 1 && keys.length > 1) || off * 2 < keys.length ? 1 - off / keys.length : 0;
}
// Which entry of `base` each entry of `side` is (its place there, -1 = a new one). Lists such as questions, certificates, cards and
// sizes have no ids, and two entries may have one name. Two entries are only called the same when that is sure: taken wrongly, one
// person's new entry would be written over another's.
// `twin`: for the third list, the entries of `mine` with their places: an entry both of them have in the same words is one entry.
export function match(base, side, twin) {
  const out = side.map(() => -1); const free = new Set(base.map((x, i) => i));
  const pair = (i, j) => { out[j] = i; free.delete(i); };
  const near = (j, fits) => [...free].filter((i) => fits(base[i])).sort((x, y) => Math.abs(x - j) - Math.abs(y - j))[0];
  const first = (fits) => side.forEach((x, j) => { if (out[j] >= 0) return; const i = [...free].find((k) => fits(x, base[k])); if (i !== undefined) pair(i, j); }); // equal ones in order, so two people deleting one of two twins delete the same one
  const each = (fits) => side.forEach((x, j) => { if (out[j] !== -1) return; const i = near(j, (y) => fits(x, y)); if (i !== undefined) pair(i, j); });
  first((x, y) => idOf(x) && idOf(x) === idOf(y) && same(x, y));
  each((x, y) => idOf(x) && idOf(x) === idOf(y));
  const odd = (x, y) => idOf(x) && idOf(y); // two ids that differ: never the same entry
  first((x, y) => !odd(x, y) && same(x, y));
  if (twin) { const left = new Set(twin.keys()); side.forEach((x, j) => { if (out[j] >= 0) return; const k = [...left].find((n) => same(twin[n].x, x) && (twin[n].i < 0 || free.has(twin[n].i))); if (k === undefined) return; left.delete(k); if (twin[k].i >= 0) pair(twin[k].i, j); else out[j] = -2 - k; }); }
  const only = (l, n) => l.filter((x) => nameOf(x) === n).length === 1;
  each((x, y) => { const n = nameOf(x); return n && !odd(x, y) && n === nameOf(y) && only(base, n) && only(side, n); });
  const pairs = []; // the rest: the most alike first
  side.forEach((x, j) => { if (out[j] === -1) free.forEach((i) => { const a = odd(x, base[i]) ? 0 : alike(base[i], x); if (a) pairs.push([a + (nameOf(x) && nameOf(x) === nameOf(base[i]) ? 1 : 0), i, j]); }); });
  pairs.sort((p, q) => q[0] - p[0] || Math.abs(p[1] - p[2]) - Math.abs(q[1] - q[2])).forEach(([, i, j]) => { if (free.has(i) && out[j] === -1) pair(i, j); });
  side.forEach((x, j) => { if (out[j] === -1 && plain(x) && 'price' in x && free.has(j) && 'price' in base[j] && !nameOf(base[j])) pair(j, j); }); // the one size without a name
  return out;
}
// Both added it: one entry when nothing would be lost by that (the same words, or one of them left boxes empty).
const oneOf = (a, b) => (!plain(a) || !plain(b) ? same(a, b) : idOf(a) || idOf(b) ? idOf(a) === idOf(b) : nameOf(a) === nameOf(b) && [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => void0(a[k]) || void0(b[k]) || same(a[k], b[k])));
function mergeList(base, mine, theirs, log, at) {
  const at1 = match(base, mine);
  const m = at1.map((i, j) => (i >= 0 ? `=${i}` : `m${j}`));
  const at2 = match(base, theirs, mine.map((x, j) => ({ x, i: at1[j] })));
  const used = new Set(at2.filter((i) => i < -1).map((i) => -2 - i));
  const t = at2.map((i, k) => {
    if (i >= 0) return `=${i}`;
    if (i < -1) return `m${-2 - i}`;
    const j = mine.findIndex((y, n) => at1[n] < 0 && !used.has(n) && oneOf(y, theirs[k]));
    if (j < 0) return `t${k}`;
    used.add(j); return `m${j}`;
  });
  const b = base.map((x, i) => `=${i}`);
  const map = (l, n) => new Map(l.map((x, i) => [n[i], x]));
  const all = mergeMap(map(base, b), map(mine, m), map(theirs, t), log, at);
  return weave(b, m, t, (id) => all.has(id)).map((id) => all.get(id));
}

// The order of a list: hers when she moved something, else the newest; whatever only the other one has goes after its neighbour.
function weave(base, mine, theirs, has) {
  const inAll = (l) => l.filter((id) => base.includes(id) && mine.includes(id));
  const moved = inAll(base).join('|') !== inAll(mine).join('|');
  const [first, other] = moved ? [mine, theirs] : [theirs, mine];
  const out = [...first];
  other.forEach((id, i) => { if (!out.includes(id)) out.splice(i ? out.indexOf(other[i - 1]) + 1 : 0, 0, id); });
  return out.filter(has);
}
// log = what both changed or one deleted, for a word to her (Clash.js). at = the way there: keys, and entries as { x }.
function mergeMap(b, m, t, log, at = []) {
  const say = (kind, x) => { if (log) log.push({ kind, at: [...at, { x }] }); };
  const out = new Map();
  new Set([...m.keys(), ...t.keys()]).forEach((id) => {
    if (m.has(id) && t.has(id)) out.set(id, merge(b.get(id), m.get(id), t.get(id), log, [...at, { x: m.get(id) }]));
    else if (m.has(id)) { if (b.has(id) && same(b.get(id), m.get(id))) return; out.set(id, m.get(id)); if (b.has(id)) say('back', m.get(id)); } // new, or changed by her while the other side deleted it
    else if (!b.has(id)) out.set(id, t.get(id)); // the other side added it
    else if (!same(b.get(id), t.get(id))) { out.set(id, t.get(id)); say('kept', t.get(id)); } // she deleted it while the other side changed it: too much would be lost, so it stays and she is told
  });
  return out;
}
export function merge(base, mine, theirs, log, at = []) {
  if (same(mine, base) || same(mine, theirs)) return theirs;
  if (same(theirs, base)) return mine;
  if (plain(mine) && plain(theirs)) {
    const b = plain(base) ? base : {}; const out = {};
    new Set([...Object.keys(theirs), ...Object.keys(mine)]).forEach((k) => {
      if (!(k in mine) && k in b) return; // she took it away
      const v = k in mine && !(k in theirs) && k in b && same(b[k], mine[k]) ? undefined : merge(b[k], mine[k], theirs[k], log, [...at, k]);
      if (v !== undefined) out[k] = v;
    });
    return out;
  }
  if (Array.isArray(mine) && Array.isArray(theirs)) return mergeList(Array.isArray(base) ? base : [], mine, theirs, log, at);
  if (log) log.push({ kind: 'both', at, mine, theirs });
  return mine;
}
// The menu: items are matched over all sections, so one that she corrected while it was moved elsewhere is not doubled or lost.
const flat = (cats) => cats.flatMap((c) => (c.items || []).map((x) => ({ ...x, inCat: c.id })));
const bare = (cats) => cats.map(({ items, ...c }) => c); // eslint-disable-line no-unused-vars
export function mergeMenu(base, mine, theirs, log) {
  const { categories: b = [], ...b1 } = base; const { categories: m = [], ...m1 } = mine; const { categories: t = [], ...t1 } = theirs;
  const rest = merge(b1, m1, t1, log);
  if (!idsOk(b, m, t) || !idsOk(flat(b), flat(m), flat(t))) return { ...rest, categories: merge(b, m, t, log) };
  const all = mergeMap(byId(flat(b)), byId(flat(m)), byId(flat(t)), log);
  const cats = merge(bare(b), bare(m), bare(t), log).map((c) => ({ ...c }));
  all.forEach((x) => { if (!cats.some((c) => c.id === x.inCat)) cats.push(bare([...t, ...m].filter((c) => c.id === x.inCat))[0]); }); // never an item without its section
  const ids = (list, id) => ((list.find((c) => c.id === id) || {}).items || []).map((x) => x.id);
  return { ...rest, categories: cats.map((c) => ({ ...c, items: [...new Set([...weave(ids(b, c.id), ids(m, c.id), ids(t, c.id), (id) => all.has(id) && all.get(id).inCat === c.id), ...[...all.values()].filter((x) => x.inCat === c.id).map((x) => x.id)])].map((id) => { const { inCat, ...x } = all.get(id); return x; }) })) }; // eslint-disable-line no-unused-vars
}
