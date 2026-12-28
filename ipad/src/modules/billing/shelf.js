// What can be sold: the website's menu, the counter-only items, sizes, what is left, and the extras of each item.
import { cents } from './rules';

let kept = { menu: null, items: null, out: [] };
export function catalogue(content, setup) {
  const menu = content && content.menu; const own = setup && setup.items;
  if (kept.menu === menu && kept.items === own) return kept.out;
  const out = [];
  ((menu || {}).categories || []).forEach((g) => (g.items || []).forEach((it) => {
    const prices = (it.prices || []).filter((p) => Number(p.price) > 0 && !p.hidden).map((p) => ({ label: p.label || '', price: Number(p.price), key: `${it.id}|${p.label || ''}` }));
    if (prices.length) out.push({ id: it.id, name: it.name, group: g.name, groupId: g.id, image: it.image || '', prices });
  }));
  // Counter-only items (added at the counter or in the set-up): never on the website or in the customers' app.
  (own || []).forEach((it) => out.push({ id: it.id, name: it.name, group: it.group || 'Other', counter: true, by: it.by || '', image: it.image || '', prices: [{ label: '', price: Number(it.price), key: `${it.id}|` }] }));
  kept = { menu, items: own, out };
  return out;
}
export const OFTEN = '*often';
// "Often" first (the ten most sold and what staff added), then the menu's own sections.
export function sections(all, often) {
  const byId = new Map(all.map((i) => [i.id, i]));
  const names = [...new Set(all.map((i) => i.group))];
  return [{ id: OFTEN, name: 'Frequent', items: ((often || {}).ids || []).map((id) => byId.get(id)).filter(Boolean) }, ...names.map((g) => ({ id: g, name: g, items: all.filter((i) => i.group === g) }))];
}
export const search = (all, q) => { const words = q.trim().toLowerCase().split(/\s+/); return all.filter((i) => { const t = `${i.name} ${i.group}`.toLowerCase(); return words.every((w) => t.includes(w)); }); };
export const left = (setup, key) => { const n = ((setup || {}).stock || {})[key]; return Number.isFinite(n) ? n : null; };

/* ---------- extras (less sugar, an extra shot) ---------- */
const low = (x) => String(x || '').trim().toLowerCase();
// A rule reads "Item, Other item | Large": the item, or only that size of it.
const hit = (list, name, label) => String(list || '').split(',').some((e) => { const [n, z] = e.split('|'); return low(n) && low(n) === low(name) && (z === undefined || !low(z) || low(z) === low(label)); });
function extrasOf(content, item, label) {
  const x = (content && content.extras) || {};
  if (x.show === false || !item || !item.groupId) return [];
  const out = [];
  (x.groups || []).filter((g) => g.show !== false && (g.categories || []).includes(item.groupId)).forEach((g) => (g.options || []).forEach((o) => {
    if (o.show === false || !o.id || !o.name || out.some((v) => v.id === o.id)) return;
    if ((low(o.only) && !hit(o.only, item.name, label)) || (o.skip && hit(o.skip, item.name, label))) return;
    out.push(o);
  }));
  return out;
}
// An open order comes back from the server with "Latte + Less sugar" as its name only, so the extras are read back from it.
export function lineParts(content, all, l) {
  const item = l.key ? all.find((i) => i.id === l.key.split('|')[0]) : null;
  const size = item && (item.prices.find((p) => p.key === l.key) || item.prices.find((p) => p.label === l.label));
  const options = extrasOf(content, item, l.label);
  const tail = item && l.name.startsWith(`${item.name} + `) ? l.name.slice(item.name.length + 3).split(', ') : [];
  const chosen = options.filter((o) => tail.includes(o.name));
  const base = chosen.length === tail.length && item ? { name: item.name, price: cents(l.price - chosen.reduce((n, o) => n + (Number(o.price) || 0), 0)) } : { name: l.name, price: l.price };
  return { item, size, options, chosen: chosen.length === tail.length ? chosen.map((o) => o.id) : [], base };
}
export function withExtras(l, parts, ids, note) {
  const picked = parts.options.filter((o) => ids.includes(o.id));
  return { ...l, note: note.trim(), name: parts.base.name + (picked.length ? ` + ${picked.map((o) => o.name).join(', ')}` : ''), price: cents(parts.base.price + picked.reduce((n, o) => n + (Number(o.price) || 0), 0)) };
}
