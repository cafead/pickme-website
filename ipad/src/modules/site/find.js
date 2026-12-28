// "Where do I change the opening hours?" : finds panels, their boxes, entries by name, and things that live in another part of the app.
import { titleOf } from './List';
import { blocksOf } from './f';
import { visible } from './fields';
import { GROUPS } from './panels';
import { getAt, join, segment } from './path';

const ELSEWHERE = [
  ['Menu, prices and food photos', 'menu item price food photo group size drink coffee available sold out today hide', 'menu', 'Menu and photos'],
  ['Colour cards menu', 'menu look layout cards list colour pop search veg marks', 'menu', 'Menu and photos'],
  ['Drink extras and suggestions', 'extras less sugar extra shot goes well with upsell cart', 'menu', 'Menu and photos'],
  ['Cake orders', 'cake pre-order pound notice hours eggless photo print add-on candle', 'menu', 'Menu and photos'],
  ['Gallery photos', 'gallery pictures', 'menu', 'Menu and photos'],
  ['Paper menu and table QR codes', 'print menu paper a4 qr codes tables letters', 'paper', 'Print menu and letters'],
  ['Which guest reviews show', 'approve hide guest reviews messages bookings', 'bookings', 'Bookings and guests'],
  ['Offers and Santa\'s wheel', 'notification offer push spin wheel discount', 'offers', 'Offers and wheel'],
  ['A customer\'s points', 'give take points account referral list', 'customers', 'Customers and points'],
  ['Staff and rider sign-ins', 'login password staff rider owner phones working hours ring', 'team', 'Team'],
  ['Older versions and backups', 'restore backup history undo old version', 'safety', 'Backups and history'],
  ['Bill texts and payment types', 'bill receipt printer header footer tables number', 'bills', 'Bills'],
];
const STOP = new Set('a an the my our your i do does can could how where what which is are be to of in on for and or it its me we you change edit set find see put make website site page please want need with from at when'.split(' '));
export const tokens = (q) => { const all = q.toLowerCase().replace(/[^a-z0-9\u0900-\u097f ]+/g, ' ').split(/\s+/).filter(Boolean); const some = all.filter((x) => !STOP.has(x)); return some.length ? some : all; };
const stem = (x) => (x.length > 4 ? x.replace(/(ings?|es|s)$/, '') : x);
// How well a word stands in a text: a whole word or its beginning, else inside a word.
const hit = (t, text) => { const s = ` ${String(text || '').toLowerCase()}`; const k = stem(t); return s.includes(` ${k}`) ? 1 : k.length > 3 && s.includes(k) ? 0.5 : 0; };
function score(words, parts) { // parts: [[text, weight], …]
  let sum = 0; let met = 0;
  for (const w of words) { const best = Math.max(0, ...parts.map(([t, n]) => hit(w, t) * n)); if (best) met += 1; sum += best; }
  const own = parts.some(([t, n, far]) => !far && n && words.some((w) => hit(w, t))); // not only by the panel it stands in
  return own && met >= Math.ceil(words.length * 0.6) ? sum * (met / words.length) : 0;
}
const plain = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, 600) : '');

export function find(q, c) {
  const words = tokens(q);
  if (!words.length || !c) return [];
  const out = [];
  for (const [group, panels] of GROUPS) for (const p of panels) {
    const name = [p.name, 3]; const more = [[p.words, 2], [group, 1]];
    out.push({ key: p.id, title: p.name, sub: group, icon: p.icon, id: p.id, at: [], s: score(words, [name, ...more]) * 1.15 });
    const walk = (def, trail, base, at, focus, deep) => {
      for (const b of blocksOf(def)) for (const f of b.fields) {
        const item = at ? getAt(c, at) : c;
        if (!visible(f, c, item)) continue;
        const here = focus || f.k || f.l || f.id;
        const path = join(at, f.k);
        const label = f.l || b.title;
        const value = f.type === 'text' || f.type === 'area' || f.type === 'link' ? plain(getAt(c, path)) : '';
        if (label) out.push({ key: `${p.id}/${base.map((x) => x.s).join('/')}/${path || f.l}`, title: label, sub: [...trail, b.title && b.title !== label ? b.title : ''].filter(Boolean).join(' › '), icon: p.icon, id: p.id, at: base, focus: here, s: score(words, [[label, 3], [b.title, 1.5], [f.hint, 0.8], [value, 1.2], [`${trail.join(' ')} ${p.words}`, 1, true]]) - deep });
        if (f.type === 'list') (getAt(c, path) || []).forEach((x, i, l) => {
          const step = [...base, { k: f.k, s: segment(l, i) }];
          const t = titleOf(f, x, c);
          out.push({ key: `${p.id}/${step.map((y) => y.s).join('/')}/${f.k}`, title: t, sub: [...trail, label].filter(Boolean).join(' › '), icon: p.icon, id: p.id, at: step, s: score(words, [[t, 2.6], [`${trail.join(' ')} ${p.words}`, 1, true]]) - deep });
          if (step.length < 2) walk(f, [...trail, t], step, join(path, segment(l, i)), '', deep + 0.2);
        });
      }
    };
    walk(p, [p.name], [], '', '', 0.1);
  }
  for (const [title, w, part, where] of ELSEWHERE) out.push({ key: `go/${title}`, title, sub: `In ${where}`, part, s: score(words, [[title, 3], [w, 2]]) });
  const seen = new Set();
  return out.filter((x) => x.s > 0.9 && !seen.has(x.key) && seen.add(x.key)).sort((a, b) => b.s - a.s).slice(0, 14);
}
