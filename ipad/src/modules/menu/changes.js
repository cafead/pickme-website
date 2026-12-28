// What is not saved yet, in her words: the list behind "3 changes not saved", and the note in the website's history.
import { rs } from '../../core/format';
import { same } from './merge';

const FIELD = { name: 'name', desc: 'description', badge: 'badge', image: 'photo', available: 'available today', hidden: 'shown or hidden', tags: 'marks', timeFrom: 'serving hours', timeTo: 'serving hours', note: 'note', prices: 'sizes and prices' };
const LOOK = { script: 'handwritten line', title: 'title', text: 'text', note: 'note under the title', layout: 'how items are shown', search: 'search box', marks: 'marks and filters', showEvents: 'events under the menu', image: 'photo', noticeHours: 'hours of notice', button: 'button text', photos: 'photos of the cakes', serveMin: 'how many a pound serves', serveMax: 'how many a pound serves', options: 'cake choices', addons: 'add-ons', images: 'photos', show: 'switched on or off', groups: 'sets of extras', pairs: 'pairs' };
const words = (a, b, names) => [...new Set([...Object.keys(a), ...Object.keys(b)].filter((k) => names[k] && !same(a[k], b[k])).map((k) => names[k]))].join(', ');
const items = (menu) => new Map((menu.categories || []).flatMap((c) => (c.items || []).map((x) => [x.id, { x, cat: c }])));
function prices(a, b) {
  const by = new Map(a.map((p) => [p.label || '', p]));
  if (a.length !== b.length || b.some((p) => !by.has(p.label || ''))) return 'sizes and prices';
  return b.filter((p) => Number(p.price) !== Number(by.get(p.label || '').price)).map((p) => `${p.label ? `${p.label} ` : ''}${rs(by.get(p.label || '').price)} is now ${rs(p.price)}`).join(', ') || 'sizes and prices';
}
export function changesOf(base, now) {
  const out = [];
  const add = (title, what) => { if (what) out.push({ title, what }); };
  if (!same(base.menu, now.menu)) {
    const a = items(base.menu); const b = items(now.menu);
    const ca = base.menu.categories || []; const cb = now.menu.categories || [];
    cb.forEach((c) => { const o = ca.find((y) => y.id === c.id); if (!o) add(c.name, 'new section'); else { add(c.name, words({ ...o, items: 0 }, { ...c, items: 0 }, { name: 'name', note: 'note', hidden: 'shown or hidden', timeFrom: 'serving hours', timeTo: 'serving hours' })); const kept = (l, m) => (l.items || []).map((x) => x.id).filter((id) => (m.items || []).some((y) => y.id === id)).join('|'); if (kept(o, c) !== kept(c, o)) add(c.name, 'order of the items'); } });
    ca.forEach((c) => { if (!cb.some((y) => y.id === c.id)) add(c.name, 'section deleted'); });
    const both = (l, m) => l.map((c) => c.id).filter((id) => m.some((c) => c.id === id)).join('|');
    if (both(ca, cb) !== both(cb, ca)) add('Sections', 'their order');
    b.forEach(({ x, cat }, id) => {
      const o = a.get(id);
      if (!o) { add(x.name || 'New item', `new in ${cat.name}`); return; }
      const w = words({ ...o.x, prices: 0 }, { ...x, prices: 0 }, FIELD);
      add(x.name || 'Item', [o.cat.id !== cat.id ? `moved to ${cat.name}` : '', same(o.x.prices, x.prices) ? '' : prices(o.x.prices || [], x.prices || []), w].filter(Boolean).join(', '));
    });
    a.forEach(({ x }, id) => { if (!b.has(id)) add(x.name || 'Item', 'deleted'); });
    add('Menu page', words({ ...base.menu, categories: 0 }, { ...now.menu, categories: 0 }, LOOK));
  }
  add('Whole cakes', words(base.cake, now.cake, LOOK));
  add('Gallery', words(base.gallery, now.gallery, LOOK));
  add('Extras', words(base.extras, now.extras, LOOK));
  add('Goes well with', words(base.upsell, now.upsell, LOOK));
  const moved = [...new Set([...Object.keys(base.crops), ...Object.keys(now.crops)])].filter((u) => !same(base.crops[u], now.crops[u]));
  if (moved.length) { const names = [...items(now.menu).values()].filter(({ x }) => moved.includes(x.image)).map(({ x }) => x.name); add(names.length ? names.slice(0, 3).join(', ') : 'Photos', 'position and zoom of the photo'); }
  return out;
}
