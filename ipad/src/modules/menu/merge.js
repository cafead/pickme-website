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
// Lists without ids (sizes, photos, cards, links): an entry is known by its size name, title, name or picture; one that got a new
// name in the same place is still the same one. Gives the three lists of names, or null when they cannot be told apart.
const NAMES = ['label', 'title', 'name', 'image', 'url'];
function namesOf(base, mine, theirs) {
  if (![base, mine, theirs].every(Array.isArray)) return null;
  const all = [...base, ...mine, ...theirs];
  const by = all.every((x) => typeof x === 'string') ? (x) => x : all.every(plain) ? (() => { const k = NAMES.find((n) => all.every((x) => typeof x[n] === 'string') && [base, mine, theirs].every((l) => new Set(l.map((x) => x[n])).size === l.length)); return k && ((x) => x[k]); })() : null;
  if (!by) return null;
  const b = base.map(by); const known = new Set(b);
  const ids = (l) => { const n = l.map(by); return n.map((x, i) => (known.has(x) ? `=${x}` : l.length === b.length && !n.includes(b[i]) ? `=${b[i]}` : `+${x}`)); };
  const out = [b.map((x) => `=${x}`), ids(mine), ids(theirs)];
  return out.every((l) => new Set(l).size === l.length) ? out : null;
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
function mergeMap(b, m, t) {
  const out = new Map();
  new Set([...m.keys(), ...t.keys()]).forEach((id) => {
    if (m.has(id) && t.has(id)) out.set(id, merge(b.get(id), m.get(id), t.get(id)));
    else if (m.has(id)) { if (!b.has(id) || !same(b.get(id), m.get(id))) out.set(id, m.get(id)); } // new, or changed by her while the other side deleted it
    else if (!b.has(id)) out.set(id, t.get(id)); // the other side added it
  });
  return out;
}
export function merge(base, mine, theirs) {
  if (same(mine, base) || same(mine, theirs)) return theirs;
  if (same(theirs, base)) return mine;
  if (plain(mine) && plain(theirs)) {
    const b = plain(base) ? base : {}; const out = {};
    new Set([...Object.keys(theirs), ...Object.keys(mine)]).forEach((k) => {
      if (!(k in mine) && k in b) return; // she took it away
      const v = k in mine && !(k in theirs) && k in b && same(b[k], mine[k]) ? undefined : merge(b[k], mine[k], theirs[k]);
      if (v !== undefined) out[k] = v;
    });
    return out;
  }
  if (idsOk(mine, theirs)) {
    const b = Array.isArray(base) && idsOk(base) ? base : [];
    const all = mergeMap(byId(b), byId(mine), byId(theirs));
    return weave(b.map(idOf), mine.map(idOf), theirs.map(idOf), (id) => all.has(id)).map((id) => all.get(id));
  }
  const n = namesOf(base, mine, theirs);
  if (n) {
    const [b, m, t] = [base, mine, theirs].map((l, i) => new Map(l.map((x, k) => [n[i][k], x])));
    const all = mergeMap(b, m, t);
    return weave(n[0], n[1], n[2], (id) => all.has(id)).map((id) => all.get(id));
  }
  if ([base, mine, theirs].every((l) => Array.isArray(l) && l.length === mine.length)) return mine.map((x, i) => merge(base[i], x, theirs[i])); // place by place
  return mine;
}
// The menu: items are matched over all sections, so one that she corrected while it was moved elsewhere is not doubled or lost.
const flat = (cats) => cats.flatMap((c) => (c.items || []).map((x) => ({ ...x, inCat: c.id })));
const bare = (cats) => cats.map(({ items, ...c }) => c); // eslint-disable-line no-unused-vars
export function mergeMenu(base, mine, theirs) {
  const { categories: b = [], ...b1 } = base; const { categories: m = [], ...m1 } = mine; const { categories: t = [], ...t1 } = theirs;
  const rest = merge(b1, m1, t1);
  if (!idsOk(b, m, t) || !idsOk(flat(b), flat(m), flat(t))) return { ...rest, categories: merge(b, m, t) };
  const all = mergeMap(byId(flat(b)), byId(flat(m)), byId(flat(t)));
  const cats = merge(bare(b), bare(m), bare(t)).map((c) => ({ ...c }));
  all.forEach((x) => { if (!cats.some((c) => c.id === x.inCat)) cats.push(bare([...t, ...m].filter((c) => c.id === x.inCat))[0]); }); // never an item without its section
  const ids = (list, id) => ((list.find((c) => c.id === id) || {}).items || []).map((x) => x.id);
  return { ...rest, categories: cats.map((c) => ({ ...c, items: [...new Set([...weave(ids(b, c.id), ids(m, c.id), ids(t, c.id), (id) => all.has(id) && all.get(id).inCat === c.id), ...[...all.values()].filter((x) => x.inCat === c.id).map((x) => x.id)])].map((id) => { const { inCat, ...x } = all.get(id); return x; }) })) }; // eslint-disable-line no-unused-vars
}
