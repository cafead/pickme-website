// Finding and changing things in the menu. `d` is the draft or the website's content; edits are made inside edit((d) => …).
import { rs, t12 } from '../../core/format';

export const uid = (p) => `${p}-${Math.random().toString(36).slice(2, 8)}`;
export const MARKS = [['veg', 'Veg'], ['nonveg', 'Non-veg'], ['eggless', 'Eggless'], ['sugarfree', 'Sugar-free'], ['nuts', 'Contains nuts'], ['spicy', 'Spicy']];
export const LOOKS = [['list', 'Rounded cards'], ['cards', 'Tall cards'], ['pop', 'Colour cards']];
export const cats = (d) => d.menu.categories || [];
export const catOf = (d, id) => cats(d).find((c) => c.id === id);
export const everyItem = (d) => cats(d).flatMap((c) => (c.items || []).map((x) => ({ x, cat: c })));
export const find = (d, id) => everyItem(d).find((r) => r.x.id === id);
export const newItem = (prices) => ({ id: uid('item'), name: '', desc: '', badge: '', image: '', available: true, hidden: false, tags: [], prices: prices || [{ label: '', price: 0 }] });
export const priceLine = (x) => { const l = (x.prices || []).filter((p) => Number(p.price) > 0); return l.length ? l.map((p) => `${p.label ? `${p.label} ` : ''}${rs(p.price)}`).join(', ') : 'No price yet'; };
export const move = (list, from, to) => { if (to < 0 || to >= list.length || from === to) return; list.splice(to, 0, list.splice(from, 1)[0]); };
export const hoursOf = (x, cat) => (x && (x.timeFrom || x.timeTo) ? { from: x.timeFrom || '', to: x.timeTo || '' } : cat && (cat.timeFrom || cat.timeTo) ? { from: cat.timeFrom || '', to: cat.timeTo || '' } : null);
export const hoursText = (h) => (h.from && h.to ? `${t12(h.from)} to ${t12(h.to)}` : h.from ? `after ${t12(h.from)}` : `until ${t12(h.to)}`);
export const wholeCakes = (d) => everyItem(d).filter(({ x }) => (x.prices || []).some((p) => p.whole));

export function changeItem(id, to) { return (d) => { const r = find(d, id); if (r) Object.assign(r.x, typeof to === 'function' ? to(r.x) || {} : to); }; }
export function moveToSection(d, id, catId) { const r = find(d, id); const to = catOf(d, catId); if (!r || !to || r.cat === to) return; r.cat.items.splice(r.cat.items.indexOf(r.x), 1); to.items = [...(to.items || []), r.x]; }
export function copyItem(d, id, newId) { const r = find(d, id); if (!r) return; r.cat.items.splice(r.cat.items.indexOf(r.x) + 1, 0, { ...JSON.parse(JSON.stringify(r.x)), id: newId, name: `${r.x.name} (copy)` }); }
export function deleteItem(d, id) { const r = find(d, id); if (r) r.cat.items.splice(r.cat.items.indexOf(r.x), 1); }

/* Extras: a set covers whole sections, and an extra may be kept to some items ("only") or away from some ("skip"). On the website
   these two are written as words: "Cappuccino | Large, Cafe Latte". */
const low = (s) => String(s || '').trim().toLowerCase();
export const readRule = (text) => String(text || '').split(',').map((e) => { const [n, z] = e.split('|'); return { name: String(n || '').trim(), size: String(z || '').trim() }; }).filter((e) => e.name);
export const writeRule = (list) => list.map((e) => (e.size ? `${e.name} | ${e.size}` : e.name)).join(', ');
export const ruleHit = (text, name, size) => readRule(text).some((e) => low(e.name) === low(name) && (!e.size || low(e.size) === low(size)));
export const setsOf = (d, catId) => ((d.extras || {}).groups || []).filter((g) => g.show !== false && (g.categories || []).includes(catId));
// Is this extra offered with this item (with every size, some, or none)?
export function offered(o, x) {
  const sizes = (x.prices || []).filter((p) => !p.whole).map((p) => p.label || '');
  const n = sizes.filter((z) => !(String(o.only || '').trim() && !ruleHit(o.only, x.name, z)) && !(o.skip && ruleHit(o.skip, x.name, z))).length;
  return !n ? 'no' : n === sizes.length ? 'yes' : 'some';
}
export function setOffered(o, x, on) {
  const off = (text) => writeRule(readRule(text).filter((e) => low(e.name) !== low(x.name)));
  const add = (text) => writeRule([...readRule(off(text)), { name: x.name.trim(), size: '' }]);
  if (o.skip) o.skip = off(o.skip);
  if (String(o.only || '').trim()) o.only = on ? add(o.only) : off(o.only) || o.only;
  if (offered(o, x) !== (on ? 'yes' : 'no') && !on) o.skip = add(o.skip);
}
// The rules go by the item's name, so a new name is written into them too.
export function renameInRules(d, was, is) {
  if (!low(was) || !low(is) || low(was) === low(is)) return;
  if (everyItem(d).some(({ x }) => low(x.name) === low(was))) return; // another item still has the old name
  ((d.extras || {}).groups || []).forEach((g) => (g.options || []).forEach((o) => ['only', 'skip'].forEach((k) => { if (o[k] && ruleHit(o[k], was, readRule(o[k]).map((e) => (low(e.name) === low(was) ? e.size : '')).find(Boolean) || '')) o[k] = writeRule(readRule(o[k]).map((e) => (low(e.name) === low(was) ? { ...e, name: is.trim() } : e))); })));
}
export const pounds = (label) => {
  const t = String(label || '').toLowerCase().replace(/(\d)\s*(?:½|1\/2|and a half|and half|& half)/, '$1.5').replace(/½/, '0.5').replace(/(^|\D)1\/2/, (m, a) => `${a}0.5`);
  if (/half/.test(t)) return 0.5;
  const m = t.match(/(\d+(?:\.\d+)?)\s*(pound|lb|kg)/);
  return !m ? 1 : m[2] === 'kg' ? Number(m[1]) * 2.2 : Number(m[1]);
};
export function serves(cake, label) { const lb = pounds(label); const lo = Math.max(1, Math.round((Number(cake.serveMin) || 4) * lb)); const hi = Math.max(lo, Math.round((Number(cake.serveMax) || 6) * lb)); return lo === hi ? `Serves about ${lo}` : `Serves about ${lo} to ${hi}`; }
