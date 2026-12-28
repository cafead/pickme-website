// The things that can be put on a phone order: the website's menu and the counter-only items, with what is sold out and the
// extras each one may have. The rules are the billing page's (public/js/bill.js: catalogue, extrasFor).
import { useContent } from '../../core/content';
import { useLive } from '../../core/live';
import { rs } from '../../core/format';

const low = (t) => String(t || '').trim().toLowerCase();
export function useMenu() {
  const web = useContent(); const setup = useLive('/api/desk/bill-setup', 60);
  const c = web.data; const counter = setup.data || {}; const stock = counter.stock || {}; const gone = (c && c.soldOut) || [];
  const size = (id, label, price) => { const key = `${id}|${label}`; const n = Number.isFinite(stock[key]) ? stock[key] : null; return { key, label, price: Number(price), left: n, out: gone.includes(id) || n === 0 }; };
  const groups = [];
  if (c) {
    for (const g of (c.menu || {}).categories || []) {
      const items = (g.items || []).map((it) => ({ id: it.id, name: it.name, image: it.image || '', group: g.id, sizes: (it.prices || []).filter((p) => Number(p.price) > 0 && !p.hidden).map((p) => size(it.id, p.label || '', p.price)) })).filter((it) => it.sizes.length);
      if (items.length) groups.push({ id: g.id, name: g.name, items });
    }
    const more = (counter.items || []).map((it) => ({ id: it.id, name: it.name, image: it.image || '', group: '', sizes: [size(it.id, '', it.price)] }));
    if (more.length) groups.push({ id: 'counter', name: 'Counter only', items: more });
  }
  return { data: c ? groups : null, content: c, error: web.error, offline: web.offline, reload: web.reload };
}
const ruleHit = (list, name, label) => String(list || '').split(',').some((e) => { const [n, z] = e.split('|'); return low(n) && low(n) === low(name) && (!low(z) || low(z) === low(label)); });
export function extrasFor(content, line) {
  const x = (content && content.extras) || {}; const out = [];
  if (x.show === false || !line.group) return out;
  for (const g of x.groups || []) {
    if (g.show === false || !(g.categories || []).includes(line.group)) continue;
    for (const o of g.options || []) {
      if (o.show === false || !o.id || !o.name || out.some((y) => y.id === o.id)) continue;
      if (low(o.only) && !ruleHit(o.only, line.name, line.label)) continue;
      if (o.skip && ruleHit(o.skip, line.name, line.label)) continue;
      out.push(o);
    }
  }
  return out;
}
// A line on the order: { key, group, name, label, price (one, without extras), qty, extras:[{id,name,price}], note }
export const each = (l) => l.price + (l.extras || []).reduce((n, x) => n + (Number(x.price) || 0), 0);
export const sumOf = (lines) => lines.reduce((n, l) => n + each(l) * l.qty, 0);
export const lineSub = (l) => [l.label, ...(l.extras || []).map((x) => `${x.name}${Number(x.price) ? ` ${rs(x.price)}` : ''}`), l.note].filter(Boolean).join(', ');
export function addTo(lines, item, z) {
  const i = lines.findIndex((l) => l.key === z.key && !l.note && !(l.extras || []).length);
  return i < 0 ? [...lines, { key: z.key, group: item.group, name: item.name, label: z.label, price: z.price, qty: 1, extras: [], note: '' }] : lines.map((l, k) => (k === i ? { ...l, qty: Math.min(99, l.qty + 1) } : l));
}
