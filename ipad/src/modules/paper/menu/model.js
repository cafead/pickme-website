// The paper menu's rules, the same as the website's Print menu page (public/js/print-menu.js). Items and prices are the
// website menu's own; the paper's layout and looks are in content.printMenu. d = { menu, printMenu }.
import { newId } from '../../../core/format';

export const INK = '#231F20';
export const NONE = '__none'; // a price column that is left empty on purpose
export const LOGO = '/img/print-logo.png';
export const FONTS = ['Rokkitt', 'Jost', 'Arvo', 'Roboto Slab', 'Zilla Slab', 'Bitter', 'Josefin Slab', 'Josefin Sans', 'Montserrat', 'Playfair Display', 'Cormorant Garamond', 'Marcellus', 'Alfa Slab One', 'Oswald', 'DM Serif Display', 'Cinzel', 'Lato', 'Allura'];
export const WEIGHTS = [[100, 'Hairline'], [200, 'Extra light'], [300, 'Light'], [400, 'Regular'], [500, 'Medium'], [600, 'Semi bold'], [700, 'Bold'], [800, 'Extra bold'], [900, 'Black']];
export const ROLES = [
  ['big', 'Big headings', 'Mock, Non, Ice cream'],
  ['bigSub', 'Small word with a big heading', 'Tail, Coffee'],
  ['tagline', 'Line under a heading', 'Thin and spaced'],
  ['small', 'Section headings', 'Hot coffee, Tea, Ramen'],
  ['label', 'Price column names', 'Regular / Single'],
  ['item', 'Item names', 'Espresso, Cappuccino'],
  ['price', 'Prices', '140, 200'],
  ['note', 'Note at the bottom', 'The line under everything'],
];
export const roleName = (role) => (ROLES.find((r) => r[0] === role) || [role, role])[1];
export const SUB_PLACES = [['none', 'Not shown'], ['below', 'Under the heading'], ['dash', 'Under it, after a dash'], ['side', 'Standing up beside it']];

export const lc = (s) => String(s == null ? '' : s).trim().toLowerCase();
export const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
export const clone = (o) => JSON.parse(JSON.stringify(o));
export const uid = (p) => newId(p).slice(0, 18);

export const groupsOf = (d) => d.menu.categories || [];
export const groupOf = (d, id) => groupsOf(d).find((g) => g.id === id);
export function itemOf(d, row) {
  if (!row || !row.item) return null;
  for (const g of groupsOf(d)) for (const it of g.items || []) if (it.id === row.item) return it;
  return null;
}
export const rowName = (d, row) => row.name || (itemOf(d, row) || {}).name || '';
export const sectionOf = (d, id) => d.printMenu.sections.find((s) => s.id === id);
export const sectionOfRow = (d, id) => d.printMenu.sections.find((s) => s.rows.some((r) => r.id === id));
export const sideOf = (s) => (s.column === 'right' ? 'right' : 'left');
export const sectionTitle = (s) => `${s.title}${s.sub && s.subStyle !== 'none' ? ` ${s.sub}` : ''}`.trim() || 'Without a heading';

// Every section's lines follow the website: new items of a linked group get a line, deleted ones go.
export function sync(d) {
  const P = d.printMenu;
  for (const k of ['border', 'dots', 'headingLine', 'rowLine']) P.page[k] = P.page[k] || {};
  P.note = P.note || { text: '', show: false }; P.logo = P.logo || {}; P.over = P.over || {}; P.sections = P.sections || [];
  for (const s of P.sections) {
    if (!Array.isArray(s.rows)) s.rows = [];
    if (!Array.isArray(s.cols) || !s.cols.length) s.cols = [{ label: '', from: ['Regular', 'Single', ''] }];
    if (!Array.isArray(s.groups)) s.groups = [];
    const linked = s.groups.flatMap((id) => (groupOf(d, id) || {}).items || []);
    const ids = new Set(linked.map((it) => it.id));
    s.rows = s.rows.filter((r) => !r.item || ids.has(r.item));
    const have = new Set(s.rows.filter((r) => r.item && !r.extra).map((r) => r.item));
    for (const it of linked) {
      if (have.has(it.id)) continue;
      const last = s.rows.reduce((at, r, i) => (r.item && !r.extra ? i : at), -1);
      s.rows.splice(last + 1, 0, { id: uid('pr'), item: it.id, name: '', prices: [], from: [], hide: false });
      have.add(it.id);
    }
    for (const r of s.rows) { if (!Array.isArray(r.prices)) r.prices = []; if (!Array.isArray(r.from)) r.from = []; }
  }
  return d;
}

// Which website price goes in price column j of a line.
function entry(d, row, sec, j) {
  const it = itemOf(d, row);
  if (!it) return null;
  const prices = it.prices || []; const pick = row.from[j];
  if (pick === NONE) return null;
  if (pick !== undefined && pick !== null && pick !== '') return prices.find((p) => lc(p.label) === lc(pick)) || null;
  if (row.extra) return null;
  const want = ((sec.cols[j] || {}).from || []).map(lc);
  const p = prices.find((x) => want.includes(lc(x.label)));
  if (p || j !== 0) return p || null;
  const taken = new Set(sec.cols.slice(1).flatMap((c) => (c.from || []).map(lc)));
  return prices.find((x) => !taken.has(lc(x.label)) && !x.whole) || null;
}
export function priceText(d, row, sec, j) {
  if (!row.item) return String(row.prices[j] == null ? '' : row.prices[j]);
  const p = entry(d, row, sec, j);
  return p && Number(p.price) ? String(p.price) : '';
}
export function setPrice(d, row, sec, j, text) {
  if (!row.item) { row.prices[j] = text; return; }
  const it = itemOf(d, row);
  if (!it) return;
  const n = Number(String(text).replace(/[^\d.]/g, '')) || 0;
  const p = entry(d, row, sec, j);
  if (p) { p.price = n; return; }
  if (!n) return;
  const pick = row.from[j]; const col = sec.cols[j] || {};
  const label = pick && pick !== NONE ? pick : (col.from || [])[0] || col.label || '';
  if (!Array.isArray(it.prices)) it.prices = [];
  if (it.prices.length === 1 && !it.prices[0].label && !Number(it.prices[0].price)) it.prices[0] = { label, price: n };
  else it.prices.push({ label, price: n });
  if (pick === NONE) row.from[j] = null;
}
// The size names a section's items use on the website.
export function sizesOf(d, sec) {
  const out = new Map();
  for (const id of sec.groups) for (const it of (groupOf(d, id) || {}).items || []) for (const p of it.prices || []) if (!out.has(lc(p.label))) out.set(lc(p.label), p.label || '');
  for (const c of sec.cols) for (const f of c.from || []) if (!out.has(lc(f))) out.set(lc(f), f);
  return [...out.values()];
}

/* ---------- how one text looks ---------- */
export function look(P, role, key) {
  const base = P.styles[role] || {}; const o = (key && P.over[key]) || {};
  const pick = (k) => (o[k] !== undefined && o[k] !== '' ? o[k] : base[k]);
  return { font: pick('font'), weight: pick('weight'), color: pick('color'), italic: pick('italic'), upper: pick('upper'), spacing: pick('spacing'), line: base.line, size: Math.max(2, (Number(base.size) || 8) + (Number(o.size) || 0)) };
}
// Changes one thing of one text; undefined puts it back to what its kind has. The size is kept as a difference.
export function setLook(P, role, key, prop, v) {
  const o = { ...(P.over[key] || {}) };
  const next = prop === 'size' && v !== undefined ? round(v - (Number(P.styles[role].size) || 8)) : v;
  if (next === undefined || next === '' || (prop === 'size' && !next)) delete o[prop]; else o[prop] = next;
  if (Object.keys(o).length) P.over[key] = o; else delete P.over[key];
}
// What a key on the paper is:  s:<section>:title|sub|c<n>,  r:<line>:n|p<n>,  note,  logo
export function keyInfo(d, key) {
  if (key === 'note') return { role: 'note', name: 'Note at the bottom' };
  const m = /^([sr]):([^:]+):(.+)$/.exec(key || '');
  if (!m) return null;
  if (m[1] === 's') {
    const s = sectionOf(d, m[2]); if (!s) return null;
    if (m[3] === 'title') return { role: s.look === 'big' ? 'big' : 'small', sec: s, name: 'Heading' };
    if (m[3] === 'sub') return { role: s.subStyle === 'below' ? 'tagline' : 'bigSub', sec: s, name: 'Second word or line' };
    const j = Number(m[3].slice(1)); return s.cols[j] ? { role: 'label', sec: s, col: j, name: `Name of price column ${j + 1}` } : null;
  }
  const s = sectionOfRow(d, m[2]); const row = s && s.rows.find((r) => r.id === m[2]); if (!row) return null;
  if (m[3] === 'n') return { role: 'item', sec: s, row, name: 'Item name' };
  const j = Number(m[3].slice(1)); return s.cols[j] ? { role: 'price', sec: s, row, col: j, name: s.cols[j].label ? `Price, ${s.cols[j].label}` : 'Price' } : null;
}

/* ---------- adding, moving, taking away ---------- */
export function move(list, i, by) { const j = i + by; if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]]; }
export const newSection = (title, groups = []) => ({ id: uid('p'), title, sub: '', look: 'small', subStyle: 'none', column: 'right', show: true, groups, cols: [{ label: '', from: ['Regular', 'Single', ''] }], rows: groups.length ? [] : [newLine(1)], gap: 0 });
export const newLine = (cols) => ({ id: uid('pr'), item: null, name: 'New item', prices: Array(cols).fill(''), from: [], hide: false });
export function addItem(d, sec, groupId) {
  const g = groupOf(d, groupId); if (!g) return null;
  const prices = sec.cols.length > 1 ? sec.cols.map((c) => ({ label: (c.from || []).find((x) => x) || c.label || '', price: 0 })) : [{ label: '', price: 0 }];
  const it = { id: uid('item'), name: 'New item', desc: '', badge: '', image: '', available: true, hidden: false, tags: [], prices };
  g.items = [...(g.items || []), it]; sync(d);
  return sec.rows.find((r) => r.item === it.id);
}
export function dropRow(d, sec, row) {
  if (row.item && !row.extra) for (const g of groupsOf(d)) g.items = (g.items || []).filter((x) => x.id !== row.item);
  else sec.rows = sec.rows.filter((x) => x.id !== row.id);
}
export function dropColumn(sec, j) { sec.cols.splice(j, 1); for (const r of sec.rows) { r.prices.splice(j, 1); r.from.splice(j, 1); } }

/* ---------- saving ---------- */
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const itemsById = (menu) => new Map((menu.categories || []).flatMap((g) => (g.items || []).map((it) => [it.id, { it, g }])));
// Puts only what was changed here into the newest content, so a price changed meanwhile somewhere else stays.
export function merge(c, base, draft, force) {
  if (!same(base.printMenu, draft.printMenu)) {
    if (!force && JSON.stringify(c.printMenu) !== base.raw) { const e = new Error('The paper menu was changed on another device since you opened it.'); e.code = 'newer'; throw e; }
    c.printMenu = clone(draft.printMenu);
  }
  const was = itemsById(base.menu), now = itemsById(draft.menu), there = itemsById(c.menu);
  for (const g of c.menu.categories || []) g.items = (g.items || []).filter((it) => !(was.has(it.id) && !now.has(it.id)));
  now.forEach(({ it, g }, id) => {
    const old = was.get(id), cur = there.get(id);
    if (!old) { const cg = c.menu.categories.find((x) => x.id === g.id); if (cg && !cur) cg.items = [...(cg.items || []), clone(it)]; return; }
    if (!cur || same(old.it, it)) return;
    for (const k of ['name', 'hidden']) if (old.it[k] !== it[k]) cur.it[k] = it[k];
    (it.prices || []).forEach((p, i) => {
      const o = (old.it.prices || [])[i];
      if (o && o.price === p.price && o.label === p.label) return;
      const q = o && (cur.it.prices || []).find((x) => lc(x.label) === lc(o.label));
      if (q) { q.price = p.price; q.label = p.label; } else cur.it.prices = [...(cur.it.prices || []), { ...p }];
    });
  });
  return c;
}
