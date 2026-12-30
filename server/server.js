'use strict';
/*
 * Pick Me Cafe server.
 * Serves the website (/), the admin editor (/#admin) and the staff counter (/counter).
 * Content, orders, bookings, reviews, messages and logins are JSON files in DATA_DIR.
 */
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const defaults = require('./default-content');
const soon = require('./soon');
const { roadRoute } = require('./routes');

const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, '..');
const DATA_DIR = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(ROOT, 'data');
const MIGRATE = require('./migrate');
MIGRATE.bootImport(DATA_DIR); // moving to another Railway service (13 Dec 2026): unpack copied data before anything reads it
const UPLOADS = path.join(DATA_DIR, 'uploads');
const PROOFS = path.join(DATA_DIR, 'proofs');
const AUDIT_FILE = path.join(DATA_DIR, 'audit.log');
const HISTORY = path.join(DATA_DIR, 'history');
// Pictures of the paper menu, made with Save on the Print menu page (A4 at 300 dpi). Not part of backups.
const PRINTS = path.join(DATA_DIR, 'print-menus');
for (const d of [DATA_DIR, UPLOADS, PROOFS, HISTORY, PRINTS]) fs.mkdirSync(d, { recursive: true });
const QRCode = require('qrcode');
const AdmZip = require('adm-zip');
const SEED_DIR = path.join(ROOT, 'seed');
const FRESH_START = !fs.existsSync(path.join(DATA_DIR, 'content.json'));

/* ---------- tiny JSON file store ---------- */
class Store {
  constructor(name, fallback, opts) {
    this.file = path.join(DATA_DIR, name);
    this.queue = Promise.resolve();
    this.lastPrev = 0;
    let text = null;
    try { text = fs.readFileSync(this.file, 'utf8'); } catch { /* no file yet: a fresh start */ }
    if (text == null) { this.data = fallback; this.fresh = true; return; }
    try {
      this.data = JSON.parse(text);
    } catch (e) {
      // 13 Dec 2026 (review): a damaged file is never started empty and written over. It is kept as
      // <name>.bad-<time>, and the copy made before the last change (<name>.prev) is used when it reads well.
      // With neither, the server stops with a clear message, so nothing is lost and Railway shows why.
      const bad = `${this.file}.bad-${Date.now()}`;
      try { fs.copyFileSync(this.file, bad); } catch { /* keep going */ }
      let prev = null;
      try { prev = JSON.parse(fs.readFileSync(`${this.file}.prev`, 'utf8')); } catch { /* none */ }
      if (prev != null) {
        console.error(`DATA FILE DAMAGED: ${name} could not be read (${e.message}). Kept it as ${path.basename(bad)} and used ${name}.prev.`);
        Store.damaged.push(name);
        this.data = prev;
        return;
      }
      // Files that only the owner's iPad app uses (28 Dec 2026): that part starts empty, the cafe goes on working.
      if (opts && opts.soft) {
        console.error(`DATA FILE DAMAGED: ${name} could not be read (${e.message}) and there is no good copy. Kept it as ${path.basename(bad)}; this part starts empty.`);
        Store.empty.push(name); this.data = fallback; this.fresh = true;
        return;
      }
      console.error(`DATA FILE DAMAGED: ${name} could not be read (${e.message}) and there is no good copy. Kept it as ${path.basename(bad)}. The server will not start: restore a backup or fix the file.`);
      process.exit(1);
    }
  }
  get() { return this.data; }
  // Lists are replaced by new ones (a new order makes a new list). A page that read the list, waited for something and
  // then saves the list it read would wipe what came in meanwhile (28 Dec 2026). So the store remembers what a replaced
  // list held; when such an old list is saved, only what was added to or taken off it is done to the list of now.
  // A copy made of an old list (filter, slice, spread) cannot be seen here: after a wait, always start from get().
  set(data) {
    if (Array.isArray(data) && data !== this.data && Array.isArray(this.data)) {
      const now = this.data; const had = this.old && this.old.get(data);
      if (had) data = Store.onto(now, had, data);
      (this.old = this.old || new WeakMap()).set(now, now.slice());
    }
    this.data = data;
    const text = JSON.stringify(data, null, 1);
    this.queue = this.queue.then(async () => {
      const tmp = `${this.file}.${process.pid}.tmp`;
      // A copy of the file as it was, at most every 10 minutes, for the damaged-file case above.
      if (Date.now() - this.lastPrev > 10 * 60e3) { this.lastPrev = Date.now(); await fs.promises.copyFile(this.file, `${this.file}.prev`).catch(() => {}); }
      await fs.promises.writeFile(tmp, text, { mode: 0o600 });
      await fs.promises.rename(tmp, this.file);
    }).catch((e) => console.error('Could not save', this.file, e.message));
    return this.queue;
  }
  static onto(now, had, mine) {
    const before = new Set(had); const kept = new Set(mine);
    const added = mine.filter((r) => !before.has(r)); const byId = new Map(added.filter((r) => r && r.id).map((r) => [r.id, r]));
    const swap = (r) => (r && r.id && byId.get(r.id)) || null;
    const out = now.filter((r) => swap(r) || kept.has(r) || !before.has(r)).map((r) => swap(r) || r);
    const fresh = added.filter((r) => !out.includes(r));
    return before.has(mine[0]) ? out.concat(fresh) : fresh.concat(out); // new rows go where the page put them
  }
}
Store.damaged = [];
Store.empty = [];
// 13 Dec 2026 (review): one bad request must never stop the server. Errors that nothing caught are written to
// the log and the server goes on.
process.on('unhandledRejection', (e) => console.error('Unhandled error (server kept running):', e && e.stack ? e.stack : e));
process.on('uncaughtException', (e) => {
  // The port in use, or no rights to it: a server that cannot listen must stop, so Railway starts it again.
  if (e && (e.code === 'EADDRINUSE' || e.code === 'EACCES') && e.syscall === 'listen') { console.error('Cannot listen:', e.message); process.exit(1); }
  console.error('Uncaught error (server kept running):', e && e.stack ? e.stack : e);
});

function fillDefaults(saved, def) {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return def;
  for (const k of Object.keys(def)) {
    if (saved[k] === undefined) saved[k] = def[k];
    else if (def[k] && typeof def[k] === 'object' && !Array.isArray(def[k])) saved[k] = fillDefaults(saved[k], def[k]);
  }
  return saved;
}
const freshDefaults = () => JSON.parse(JSON.stringify(defaults));

const content = new Store('content.json', null);
content.data = fillDefaults(content.data, freshDefaults());
if (typeof content.data._rev !== 'number') content.data._rev = 1;
// The website no longer says "Nepali calendar" (the calendar itself is still Nepali).
if (/from the Nepali calendar/.test(content.data.booking.text || '')) {
  content.data.booking.text = content.data.booking.text.replace('Choose a date from the Nepali calendar', 'Choose a date');
  content.set(content.data);
}
// Version 5: items get food marks. Old menus get veg / non-veg marks guessed from item names, once.
function markFood(data) {
  let touched = false;
  for (const g of (data.menu && data.menu.categories) || []) {
    for (const it of g.items || []) {
      if (Array.isArray(it.tags)) continue;
      const n = String(it.name || '');
      it.tags = /\bveg\b/i.test(n) ? ['veg'] : /chicken|sausage|\begg\b|\bmix\b|buff|mutton|pork|\bham\b|fish|prawn|bacon/i.test(n) ? ['nonveg'] : [];
      touched = true;
    }
  }
  return touched;
}
if (markFood(content.data)) content.set(content.data);
// Version 6: new sections (Guest moments) and "where it shows" for menu, cake and gallery.
const PAGEABLE = { menu: '/menu', cake: '/cake', gallery: '/gallery', moments: '/gallery', school: '/school' };
function ensureSections(data) {
  if (!Array.isArray(data.sections)) return false;
  let touched = false;
  const defs = freshDefaults().sections;
  defs.forEach((d, i) => {
    if (data.sections.some((x) => x.id === d.id)) return;
    const prev = i > 0 ? data.sections.findIndex((x) => x.id === defs[i - 1].id) : -1;
    data.sections.splice(prev + 1, 0, Object.assign({}, d));
    touched = true;
  });
  for (const x of data.sections) if (x.id in PAGEABLE && !['page', 'home', 'both'].includes(x.place)) { x.place = 'page'; touched = true; }
  return touched;
}
if (ensureSections(content.data)) content.set(content.data);
// Version 7: one event shows at a time, as a slideshow of its own photos. The first photo is the main photo
// (kept in "image" too, for link previews). Photo borders are chosen once, under Colours, so events lose theirs.
function tidyEvents(data) {
  let touched = false;
  const items = data.events && Array.isArray(data.events.items) ? data.events.items : [];
  for (const e of items) {
    if (!e || typeof e !== 'object') continue;
    if (!Array.isArray(e.photos)) { e.photos = []; touched = true; }
    const keep = e.photos.filter((p) => p && typeof p === 'object' && typeof p.image === 'string' && p.image);
    if (keep.length !== e.photos.length) { e.photos = keep; touched = true; }
    if (e.image && !e.photos.some((p) => p.image === e.image)) { e.photos.unshift({ image: e.image, caption: '' }); touched = true; }
    const main = e.photos[0] ? e.photos[0].image : '';
    if ((e.image || '') !== main) { e.image = main; touched = true; }
    if ('border' in e || 'borderSite' in e) { delete e.border; delete e.borderSite; touched = true; }
  }
  for (const t of data.eventTemplates || []) if (t && 'border' in t) { delete t.border; touched = true; }
  return touched;
}
if (tidyEvents(content.data)) content.set(content.data);
// Version 10: every whole cheesecake is 1½ pounds. Their "1 Pound" size is renamed once (the price stays),
// and the paper menu's columns and lines that took "1 Pound" for a cheesecake follow the new name.
const CHEESE_SIZE = '1½ Pound';
function cheesecakePounds(data) {
  data.fixes = data.fixes && typeof data.fixes === 'object' && !Array.isArray(data.fixes) ? data.fixes : {};
  if (data.fixes.cheese15) return false;
  const renamed = new Set();
  for (const g of (data.menu && data.menu.categories) || []) {
    const group = /cheese/i.test(`${g.id} ${g.name}`);
    for (const it of g.items || []) {
      if (!group && !/cheese\s*cake/i.test(it.name || '')) continue;
      for (const p of it.prices || []) {
        if (p && p.whole && /^\s*(1|one)\s*(pound|lb|lbs|p)\.?\s*$/i.test(p.label || '')) { p.label = CHEESE_SIZE; renamed.add(it.id); }
      }
    }
  }
  const pm = data.printMenu;
  if (renamed.size && pm && Array.isArray(pm.sections)) {
    for (const sec of pm.sections) {
      const touches = (sec.rows || []).some((r) => renamed.has(r.item));
      if (!touches) continue;
      for (const col of sec.cols || []) if (Array.isArray(col.from) && col.from.some((x) => /^1 pound$/i.test(x)) && !col.from.includes(CHEESE_SIZE)) col.from.push(CHEESE_SIZE);
      for (const r of sec.rows || []) if (renamed.has(r.item) && Array.isArray(r.from)) r.from = r.from.map((x) => (typeof x === 'string' && /^1 pound$/i.test(x) ? CHEESE_SIZE : x));
    }
  }
  data.fixes.cheese15 = true;
  return true;
}
if (cheesecakePounds(content.data)) { content.data._rev = (content.data._rev || 1) + 1; content.set(content.data); }
// Version 9: the printable paper menu. On first start its sections are made from the designer's
// November 2026 menu, linked to the website menu groups (found by id or by name). Hookah is paper only.
function ensurePrintMenu(data) {
  const pm = data.printMenu;
  if (!pm || typeof pm !== 'object') return false;
  let touched = false;
  if (!Array.isArray(pm.sections)) { pm.sections = []; touched = true; }
  if (!pm.over || typeof pm.over !== 'object' || Array.isArray(pm.over)) { pm.over = {}; touched = true; }
  if (pm.made) return touched;
  const cats = (data.menu && data.menu.categories) || [];
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
  const group = (...names) => {
    for (const n of names) {
      const g = cats.find((c) => norm(c.id) === norm(n) || norm(c.name) === norm(n));
      if (g) return g.id;
    }
    return null;
  };
  const findItem = (gid, name) => {
    const g = cats.find((c) => c.id === gid);
    return g ? (g.items || []).find((it) => norm(it.name) === norm(name)) : null;
  };
  let n = 0;
  const rid = () => `pr${Date.now().toString(36)}${(n++).toString(36)}`;
  const reg = ['Regular', 'Single', ''];
  const large = ['Large', 'Double'];
  const sec = (id, title, column, groups, more) => Object.assign({
    id, title, sub: '', look: 'small', subStyle: 'none', column, show: true,
    groups: groups.filter(Boolean), cols: [{ label: '', from: reg }], rows: [], gap: 0,
  }, more);
  const hot = group('hot-coffee', 'Hot Coffee', 'Hot');
  const iced = group('iced-coffee', 'Iced Coffee', 'Ice / Cold', 'Cold Coffee');
  const ramen = group('ramen');
  const cheese = group('cheesecake', 'Cheese Cake');
  const cakes = group('cakes-pastries', 'Cakes & Pastries', 'Pastries', 'Cakes');
  const ramenRows = [['Veg Ramen', 'Plain'], ['Egg Ramen', 'Egg'], ['Sausage Ramen', 'Sausage'], ['Mix Ramen', 'Mix Ramen']]
    .map(([web, paper]) => { const it = findItem(ramen, web); return it ? { id: rid(), item: it.id, name: paper, prices: [], from: [], hide: false } : null; })
    .filter(Boolean);
  const halfRows = ['Black Forest Cake', 'White Forest Cake'].map((name) => {
    const it = findItem(cakes, name) || findItem(cheese, name);
    return it && (it.prices || []).some((p) => /half/i.test(p.label || ''))
      ? { id: rid(), item: it.id, name: `${name} (1/2 P)`, prices: [], from: [(it.prices.find((p) => /half/i.test(p.label || ''))).label, ''], hide: false, extra: true }
      : null;
  }).filter(Boolean);
  const hookah = [['Lady Killer', '650'], ['Dejuva', '650'], ['Mix Hookah', '750'], ['Iced Coconut', '']]
    .map(([name, price]) => ({ id: rid(), item: null, name, prices: [price], from: [], hide: false }));
  pm.sections = [
    sec('p-hot', 'Hot Coffee', 'left', [hot], { cols: [{ label: 'Regular / Single', from: reg }, { label: 'Large / Double', from: large }] }),
    sec('p-iced', 'Ice / Cold', 'left', [iced], { cols: [{ label: 'Regular / Single', from: reg }, { label: 'Large / Double', from: large }] }),
    sec('p-tea', 'Tea', 'left', [group('tea')]),
    sec('p-mock', 'Mock', 'left', [group('mocktails', 'Mocktail')], { look: 'big', sub: 'Tail', subStyle: 'side' }),
    sec('p-non', 'Non', 'left', [group('shakes-lattes', 'Non-Coffee', 'Shakes & Lattes')], { look: 'big', sub: 'Coffee', subStyle: 'dash' }),
    sec('p-snacks', 'Snacks', 'left', [group('snacks')]),
    sec('p-ramen', 'Ramen', 'right', [ramen], { rows: ramenRows }),
    sec('p-cakes', 'Pastries & Cakes', 'right', [cheese, cakes], { rows: halfRows, cols: [{ label: 'Pastry / Slice', from: ['Slice', 'Pastry', ''] }, { label: '1 Pound', from: ['1 Pound', 'Pound', '1½ Pound'] }] }),
    sec('p-ice', 'Ice Cream', 'right', [group('ice-cream', 'Icecream')], { look: 'big', cols: [{ label: 'Regular / Single', from: reg }, { label: 'Double', from: ['Double'] }] }),
    sec('p-hookah', 'Hookah', 'right', [], { rows: hookah }),
  ];
  // Every item of the linked groups gets a line, in website order; special lines (renamed ramen, half pounds) keep their place or go last.
  for (const s of pm.sections) {
    if (!s.groups.length) continue;
    const special = s.rows;
    const lines = [];
    for (const gid of s.groups) {
      for (const it of (cats.find((c) => c.id === gid) || {}).items || []) {
        lines.push(special.find((r) => r.item === it.id && !r.extra) || { id: rid(), item: it.id, name: '', prices: [], from: [], hide: false });
      }
    }
    s.rows = lines.concat(special.filter((r) => r.extra));
  }
  pm.made = true;
  return true;
}
if (ensurePrintMenu(content.data)) content.set(content.data);
// Version 12: the delivery area starts at the cafe's map position from "Google and link previews", once.
function deliveryCentre(data) {
  data.fixes = data.fixes && typeof data.fixes === 'object' && !Array.isArray(data.fixes) ? data.fixes : {};
  if (data.fixes.delivery12) return false;
  const seo = data.seo || {};
  if (Number(seo.lat) && Number(seo.lng) && data.delivery) { data.delivery.lat = Number(seo.lat); data.delivery.lng = Number(seo.lng); }
  data.fixes.delivery12 = true;
  return true;
}
if (deliveryCentre(content.data)) content.set(content.data);
// The cafe's own "Ask for reviews" link from its Google Business Profile (27 Nov 2026), set once if still empty.
function googleReviewLink(data) {
  data.fixes = data.fixes && typeof data.fixes === 'object' && !Array.isArray(data.fixes) ? data.fixes : {};
  if (data.fixes.googleLink27) return false;
  if (data.reviews && !data.reviews.googleLink) data.reviews.googleLink = 'https://g.page/r/CckcWxfTyjsMEBM/review';
  data.fixes.googleLink27 = true;
  return true;
}
if (googleReviewLink(content.data)) content.set(content.data);
// 28 Nov 2026: sense checks on drink extras, set once (the owner can change them later in admin).
// No whipped cream on hot coffee, no extra shot where the drink is already a double, no ice choices on hot drinks,
// no sugar choices on water. A large cappuccino is a double shot, so its size says so.
function extraRules(data) {
  data.fixes = data.fixes && typeof data.fixes === 'object' && !Array.isArray(data.fixes) ? data.fixes : {};
  if (data.fixes.extraRules28) return false;
  const rules = {
    'extra-shot': { skip: 'Cappuccino | Large, Espresso | Double, Doppio, Pick Me Double Shot on Ice' },
    'less-ice': { skip: 'Hot Chocolate, Hot Milk' },
    'no-ice': { skip: 'Hot Chocolate, Hot Milk' },
  };
  for (const g of (data.extras && data.extras.groups) || []) {
    for (const o of g.options || []) {
      const r = rules[o.id] || (g.id === 'tea' && /^(less|no)-sugar$/.test(o.id) ? { skip: 'Water' } : null);
      if (!r) continue;
      if (r.only && !o.only) o.only = r.only;
      if (r.skip && !o.skip) o.skip = r.skip;
    }
  }
  for (const grp of (data.menu && data.menu.categories) || []) {
    for (const it of grp.items || []) {
      if (String(it.name || '').trim().toLowerCase() !== 'cappuccino') continue;
      for (const p of it.prices || []) if (p && /^large$/i.test(String(p.label || '').trim()) && !p.note) p.note = 'double shot';
    }
  }
  data.fixes.extraRules28 = true;
  return true;
}
if (extraRules(content.data)) { content.data._rev = (content.data._rev || 1) + 1; content.set(content.data); }
// 28 Nov 2026 (second part): whipped cream belongs to cold coffee, never hot coffee. It moves into a set of its own
// that covers the Iced Coffee group only, so every app and website version agrees without per-item rules.
function creamCold(data) {
  data.fixes = data.fixes && typeof data.fixes === 'object' && !Array.isArray(data.fixes) ? data.fixes : {};
  if (data.fixes.creamCold28) return false;
  const x = data.extras;
  if (x && Array.isArray(x.groups)) {
    for (const g of x.groups) {
      const i = (g.options || []).findIndex((o) => o && o.id === 'whipped-cream');
      if (i < 0 || g.id === 'cream') continue;
      const [o] = g.options.splice(i, 1);
      if (o.only === 'Iced Mocha') delete o.only;
      x.groups.push({ id: 'cream', name: 'Whipped cream (cold coffee only)', categories: ['iced-coffee'], show: g.show !== false, options: [o] });
      break;
    }
  }
  data.fixes.creamCold28 = true;
  return true;
}
if (creamCold(content.data)) { content.data._rev = (content.data._rev || 1) + 1; content.set(content.data); }
// 30 Nov 2026: the cafe has its own phone now. Everything customers see (call, WhatsApp, texts on the website and in
// the app) moves from the owner's personal number to the cafe's number, once. Payment accounts (eSewa, Fonepay) keep
// the number they are registered with, so the "payment" part is left alone.
const OLD_PHONE = '9811847040';
const CAFE_PHONE = '9768578666';
function cafePhone(data) {
  data.fixes = data.fixes && typeof data.fixes === 'object' && !Array.isArray(data.fixes) ? data.fixes : {};
  if (data.fixes.phone30) return false;
  const swap = (v, key) => {
    if (typeof v === 'string') return v.includes(OLD_PHONE) ? v.split(OLD_PHONE).join(CAFE_PHONE) : v;
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i += 1) v[i] = swap(v[i]); return v; }
    if (v && typeof v === 'object') { for (const k of Object.keys(v)) { if (v === data && (k === 'payment' || k === 'fixes')) continue; v[k] = swap(v[k], k); } }
    return v;
  };
  swap(data);
  data.fixes.phone30 = true;
  return true;
}
if (cafePhone(content.data)) { content.data._rev = (content.data._rev || 1) + 1; content.set(content.data); }
// Version 2.0.1 (owner, 2 Dec 2026): delivery is Rs 150 up to 7 km and Rs 250 further. The menu's note said a flat
// Rs. 150, so it is changed once, only if it still has the old words (the owner may have written her own).
function feeNote201(data) {
  data.fixes = data.fixes && typeof data.fixes === 'object' && !Array.isArray(data.fixes) ? data.fixes : {};
  if (data.fixes.fee201) return false;
  const m = data.menu || {};
  if (typeof m.note === 'string') m.note = m.note.replace('Delivery inside Hetauda costs Rs. 150 extra.', 'Delivery inside Hetauda costs Rs. 150 (Rs. 250 over 7 km).');
  data.fixes.fee201 = true;
  return true;
}
if (feeNote201(content.data)) { content.data._rev = (content.data._rev || 1) + 1; content.set(content.data); }
// 4 Dec 2026 (owner: "keep it 7 km by road"): the menu's note says so, once, only if it still has the 2.0.1 words.
function feeNoteRoad(data) {
  data.fixes = data.fixes && typeof data.fixes === 'object' && !Array.isArray(data.fixes) ? data.fixes : {};
  if (data.fixes.feeRoad) return false;
  const m = data.menu || {};
  if (typeof m.note === 'string') m.note = m.note.replace('(Rs. 250 over 7 km).', '(Rs. 250 over 7 km by road).');
  data.fixes.feeRoad = true;
  return true;
}
if (feeNoteRoad(content.data)) { content.data._rev = (content.data._rev || 1) + 1; content.set(content.data); }
// Closing moved from 7 PM to 8 PM (owner, 4 Dec 2026; brand times and hours text changed in admin): the search/link
// description and the "closed today" text still said 7 PM.
function hours8pm(data) {
  data.fixes = data.fixes && typeof data.fixes === 'object' && !Array.isArray(data.fixes) ? data.fixes : {};
  if (data.fixes.hours8pm) return false;
  const b = data.brand || {};
  if (b.close === '20:00') {
    const fix = (v) => (typeof v === 'string' ? v.replace(/7 AM to 7 PM/g, '7 AM to 8 PM') : v);
    if (data.seo) data.seo.description = fix(data.seo.description);
    if (data.closure) data.closure.text = fix(data.closure.text);
  }
  data.fixes.hours8pm = true;
  return true;
}
if (hours8pm(content.data)) { content.data._rev = (content.data._rev || 1) + 1; content.set(content.data); }
// Test round 7 Dec 2026 (W5): whole cakes need 4 hours' notice (owner's FAQ, 5 Dec 2026), not the old default 8. Changed
// once, only where it is still the old default value or the old default words (the owner may have set her own).
function cake4h(data) {
  data.fixes = data.fixes && typeof data.fixes === 'object' && !Array.isArray(data.fixes) ? data.fixes : {};
  if (data.fixes.cake4h) return false;
  if (data.cake && Number(data.cake.noticeHours) === 8) data.cake.noticeHours = 4;
  for (const g of (data.menu && data.menu.categories) || []) {
    if (g && typeof g.note === 'string') g.note = g.note.replace(/^Whole (cheese)?cakes need 8 hours notice\.$/, (x) => x.replace('8 hours', '4 hours'));
  }
  data.fixes.cake4h = true;
  return true;
}
if (cake4h(content.data)) { content.data._rev = (content.data._rev || 1) + 1; content.set(content.data); }
// 13 Dec 2026 (owner: "since app is launched both in ios and android, update website with link to both"): the
// customers' app is on Google Play since 12 Dec, so the Get the app card gets the Play link (once, only while it is
// empty) and leaves "Launching soon".
const PLAY_URL = 'https://play.google.com/store/apps/details?id=np.com.pickmecafe.app';
function playLink13(data) {
  data.fixes = data.fixes && typeof data.fixes === 'object' && !Array.isArray(data.fixes) ? data.fixes : {};
  if (data.fixes.play13) return false;
  data.appCard = data.appCard && typeof data.appCard === 'object' ? data.appCard : {};
  if (!/^https:\/\//.test(data.appCard.googlePlay || '')) data.appCard.googlePlay = PLAY_URL;
  if (!/^https:\/\//.test(data.appCard.appStore || '')) data.appCard.appStore = 'https://apps.apple.com/app/id6838835257';
  data.appCard.soon = false;
  data.fixes.play13 = true;
  return true;
}
if (playLink13(content.data)) { content.data._rev = (content.data._rev || 1) + 1; content.set(content.data); }
// 13 Dec 2026 (owner: "anyone opening site or app to order is automatically an online order requesting delivery; we
// will turn the rest on later from admin"): At the cafe and Pickup are switched off once.
function ways13(data) {
  data.fixes = data.fixes && typeof data.fixes === 'object' && !Array.isArray(data.fixes) ? data.fixes : {};
  if (data.fixes.ways13) return false;
  data.fixes.ways13 = true;
  if (content.fresh) return true; // a new install (and the tests) keeps every way on
  data.ordering = { dinein: false, pickup: false, delivery: true };
  data.fixes.ways13 = true;
  return true;
}
if (ways13(content.data)) { content.data._rev = (content.data._rev || 1) + 1; content.set(content.data); }
// 13 Dec 2026 (owner: "no need to integrate sms for order, on the way or cancelled for now; in-app notification is good"):
// order SMS switched off once (Admin > SMS to customers can turn them on again). SMS stays for sign-in codes.
function smsOff13(data) {
  data.fixes = data.fixes && typeof data.fixes === 'object' && !Array.isArray(data.fixes) ? data.fixes : {};
  if (data.fixes.smsOff13) return false;
  data.fixes.smsOff13 = true;
  data.sms = Object.assign({}, data.sms, { orders: false });
  return true;
}
if (smsOff13(content.data)) { content.data._rev = (content.data._rev || 1) + 1; content.set(content.data); }
// 14 Dec 2026 (owner: "go live"): the Noel Christmas look goes live for everyone from today, once. The dashboard's
// Christmas switch (and Edit website > Christmas look) can change it again.
function noel14(data) {
  data.fixes = data.fixes && typeof data.fixes === 'object' && !Array.isArray(data.fixes) ? data.fixes : {};
  if (data.fixes.noel14) return false;
  data.fixes.noel14 = true;
  if (content.fresh) return true; // a new install (and the tests) keeps the defaults
  const x = Object.assign({}, data.christmas);
  x.on = true;
  x.look = 'noel';
  if (!x.from || x.from > '2026-12-14') x.from = '2026-12-14';
  if (!x.to || x.to < '2027-01-01') x.to = '2027-01-01';
  data.christmas = x;
  return true;
}
if (noel14(content.data)) { content.data._rev = (content.data._rev || 1) + 1; content.set(content.data); }
// Version 25 (owner, 23 Dec 2026: "delivery distance is 9 km"): the menu's note and the FAQ still said 7 km. Changed once,
// only where they speak of the delivery distance; the number itself (payment.farKm) moves only from the old default 7.
function delivery9(data) {
  data.fixes = data.fixes && typeof data.fixes === 'object' && !Array.isArray(data.fixes) ? data.fixes : {};
  if (data.fixes.delivery9) return false;
  data.fixes.delivery9 = true;
  const fix = (v) => (typeof v === 'string' ? v.replace(/\b7 ?km\b/g, '9 km') : v);
  if (data.menu) data.menu.note = fix(data.menu.note);
  for (const q of (data.faq && data.faq.items) || []) if (q && /deliver/i.test(`${q.q} ${q.a}`)) q.a = fix(q.a);
  if (data.payment) { data.payment.deliveryNote = fix(data.payment.deliveryNote); if (Number(data.payment.farKm) === 7) data.payment.farKm = 9; }
  if (data.delivery) data.delivery.note = fix(data.delivery.note);
  return true;
}
if (delivery9(content.data)) { content.data._rev = (content.data._rev || 1) + 1; content.set(content.data); }
// Pick Me points give 2% back (owner, 24 Dec 2026): the FAQ still said 5%, the first rate. Changed once, only where the
// words speak of points (Santa's wheel has its own 5%); the rate itself moves only from the old default 5.
function points2(data) {
  data.fixes = data.fixes && typeof data.fixes === 'object' && !Array.isArray(data.fixes) ? data.fixes : {};
  if (data.fixes.points2) return false;
  data.fixes.points2 = true;
  const fix = (v) => (typeof v === 'string' ? v.replace(/\b5 ?%(?= (?:of|back))/g, '2%') : v);
  for (const q of (data.faq && data.faq.items) || []) if (q && /points/i.test(`${q.q} ${q.a}`)) q.a = fix(q.a);
  if (data.loyalty) {
    data.loyalty.text = fix(data.loyalty.text);
    data.loyalty.rules = fix(data.loyalty.rules);
    if (Number(data.loyalty.percent) === 5) data.loyalty.percent = 2;
  }
  return true;
}
if (points2(content.data)) { content.data._rev = (content.data._rev || 1) + 1; content.set(content.data); }
// Fewer small headings on the website (owner, 27 Dec 2026, "All"): the handwritten line above each section title and the
// moving strip under the top photo repeated the title, so they go; "Welcome to" and the school's line stay. Changed once,
// and only where the words were still the first ones, so anything typed in the editor stays. The events and menu lines
// are kept for the phone app, which shows them (the website leaves them out itself, see onlyTitle in app.js).
// The website as it was is in the admin under History ("Website before the small headings were tidied").
function plain27(data) {
  data.fixes = data.fixes && typeof data.fixes === 'object' && !Array.isArray(data.fixes) ? data.fixes : {};
  if (data.fixes.plain27) return false;
  const old = {
    highlights: 'What we do best', cake: 'For your celebration', booking: 'Save your seat', story: 'Our Story', gallery: 'Our Gallery',
    reviews: 'Kind words', visit: 'Find us', moments: 'Guest moments',
  };
  if (data.story && data.story.script === old.story && data.story.title === 'Pick Me Cafe') data.story.title = 'Our story';
  for (const [id, words] of Object.entries(old)) {
    const s = data[id];
    if (!s || s.script !== words) continue;
    if (!s.title) s.title = words; // a section with no title keeps these words as its heading
    s.script = '';
  }
  if (data.hero && data.hero.marquee === 'Fresh espresso • Baked cheesecake • Handmade mocktails • Ice cream • Celebration cakes') data.hero.marquee = '';
  if (data.cake && data.cake.button === 'Continue') data.cake.button = 'Continue to checkout';
  // The round social buttons covered words on computers; the same links are in the footer (switch: Social links).
  data.socialBar = Object.assign({ whatsapp: true }, data.socialBar, { show: false });
  data.fixes.plain27 = true;
  return true;
}
if (!(content.data.fixes && content.data.fixes.plain27)) {
  const before = JSON.parse(JSON.stringify(content.data));
  if (plain27(content.data)) {
    content.data._rev = (content.data._rev || 1) + 1;
    content.set(content.data);
    addHistory({ at: new Date().toISOString(), by: 'owner', note: 'Website before the small headings were tidied', changes: [] }, before).catch((e) => console.error('history', e.message));
  }
}
const orders = new Store('orders.json', []);
const bookings = new Store('bookings.json', []);
// Order steps: pending -> acknowledged -> preparing -> ready -> done (or cancelled). "Paid" is ticked separately.
const ORDER_STEPS = ['pending', 'acknowledged', 'preparing', 'ready', 'done', 'cancelled'];
const BOOKING_STEPS = ['pending', 'confirmed', 'seated', 'done', 'declined'];
(function renameOldSteps() {
  const map = { new: 'pending', accepted: 'acknowledged', completed: 'done' };
  for (const store of [orders, bookings]) {
    let changed = false;
    for (const x of store.get()) if (map[x.status]) { x.status = map[x.status]; changed = true; }
    if (changed) store.set(store.get());
  }
})();
const reviews = new Store('reviews.json', []);
const messages = new Store('messages.json', []);
const auth = new Store('auth.json', {});
const trash = new Store('trash.json', []);
// Version 11: accounts, points, table calls, sold out, sales, backups (server/customers.js, mounted below).
let CUST = null;
let SPIN = null; // 14 Dec 2026: cashback wheel in the customers' app (server/spin.js)
let GROW = null; // version 16: referrals, offer notifications, Google review asks, profile photos (server/grow.js)
let BILLS = null; // billing and stock (version 13), set further down
// Version 12: drivers, delivery tracking and push notifications (server/delivery.js).
let DELIV = null;
let TEAM = null;
let ALERTS = null; // version 18: the bell's list and "the cafe phone rings first" (server/alerts.js)
let CAFE = null; // staff app 1.3: frequent items, cash drawer, reasons, summaries (server/cafe.js) // version 14: driver times, chat, door payments (server/team.js)
let FP = null; // 9 Dec 2026: Fonepay dynamic QR (server/fonepay.js)
let STUDIO = null; // 15 Dec 2026: design studio for posts, stories, flyers and reels (server/studio.js)
let WELCOME = null; // version 25: the ad's page /welcome and its daily counts (server/welcome.js)
let OWNERAPP = null; // the parts only the owner's app has: profit, supplier bills, Ask Claude (server/owner/)
let IPAD = null; // 28 Dec 2026: Arpana's iPad app, signing in once, notes, wishes and bug reports (server/ipad.js)
let LETTERS = null; // 12 Dec 2026: letters on the letterhead, scanned letters (server/letters.js)

/* ---------- activity log ---------- */
function audit(by, action, ref) {
  fs.appendFile(AUDIT_FILE, `${new Date().toISOString()}\t${by || '-'}\t${action}\t${ref || ''}\n`, () => {});
}
function auditTail(max) {
  try {
    const text = fs.readFileSync(AUDIT_FILE, 'utf8');
    return text.split('\n').filter(Boolean).slice(-max).reverse().map((l) => {
      const [at, by, action, ref] = l.split('\t');
      return { at, by, action, ref: ref || '' };
    });
  } catch { return []; }
}

/* ---------- website version history ---------- */
const SECTION_NAMES = {
  brand: 'Cafe details', theme: 'Colours and fonts', sections: 'Sections', hero: 'Top of page', highlights: 'Specialities',
  events: 'Events', menu: 'Menu', cake: 'Cake pre-order', booking: 'Table booking', story: 'Our story', gallery: 'Gallery',
  reviews: 'Reviews section', visit: 'Map and messages', social: 'Social links', payment: 'Payment', footer: 'Footer',
  sizes: 'Sizes', crops: 'Photo positions', fixes: '', categories: '', items: '', prices: '', cards: '', images: '',
  extras: 'Drink extras', upsell: 'Goes well with', seo: 'Google and link previews', closure: 'Closed notice', socialBar: 'Social buttons',
  groups: '', options: '', pairs: '', printMenu: 'Paper menu',
};
const isPhoto = (v) => typeof v === 'string' && /^(https?:\/\/|\/uploads\/)/.test(v);
function shortValue(v) {
  if (v === undefined || v === null || v === '') return '(empty)';
  if (isPhoto(v)) return 'a photo';
  if (typeof v === 'object') return JSON.stringify(v).slice(0, 40);
  const t = String(v);
  return t.length > 40 ? `"${t.slice(0, 40)}..."` : (typeof v === 'string' ? `"${t}"` : t);
}
// Describes what changed between two versions of the website, in plain words.
function describeChanges(a, b) {
  const out = [];
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const label = (o) => (o && typeof o === 'object' ? (o.name || o.title || o.label || o.caption || o.type || o.id || '') : '');
  function walk(x, y, trail) {
    if (out.length >= 30 || same(x, y)) return;
    const where = trail.filter(Boolean).join(' › ') || 'Website';
    if (Array.isArray(x) && Array.isArray(y)) {
      const key = (o, i) => (o && typeof o === 'object' && (o.id || o.name || o.title)) || `#${i}`;
      const xm = new Map(x.map((o, i) => [key(o, i), o]));
      const ym = new Map(y.map((o, i) => [key(o, i), o]));
      for (const [k, o] of ym) if (!xm.has(k)) out.push(`${where}: added ${label(o) || shortValue(o)}`);
      for (const [k, o] of xm) if (!ym.has(k)) out.push(`${where}: removed ${label(o) || shortValue(o)}`);
      for (const [k, o] of ym) if (xm.has(k)) walk(xm.get(k), o, trail.concat(label(o)));
      const kept = [...ym.keys()].filter((k) => xm.has(k));
      const before = [...xm.keys()].filter((k) => ym.has(k));
      if (kept.join('|') !== before.join('|')) out.push(`${where}: order changed`);
      return;
    }
    if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x) && !Array.isArray(y)) {
      if (trail.length === 1 && trail[0] === SECTION_NAMES.crops) { out.push('Photo positions changed'); return; }
      if (trail.length === 1 && trail[0] === SECTION_NAMES.sizes) { out.push('Sizes changed'); return; }
      if (trail.length === 1 && trail[0] === SECTION_NAMES.printMenu) { out.push('Paper menu design changed'); return; }
      for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
        if (k === '_rev' || k === 'id') continue;
        walk(x[k], y[k], trail.concat(k in SECTION_NAMES ? SECTION_NAMES[k] : k));
      }
      return;
    }
    if (trail[0] === SECTION_NAMES.sizes) { out.push('Sizes changed'); return; }
    if (x === undefined && y && typeof y === 'object') { out.push(`${where}: added`); return; }
    if (y === undefined && x && typeof x === 'object') { out.push(`${where}: removed`); return; }
    out.push(isPhoto(x) || isPhoto(y) ? `${where}: photo changed` : `${where}: ${shortValue(x)} → ${shortValue(y)}`);
  }
  walk(a, b, []);
  return out;
}
function listHistory() {
  return fs.readdirSync(HISTORY).filter((f) => f.endsWith('.json')).sort().reverse();
}
async function addHistory(entry, data) {
  const id = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  await fs.promises.writeFile(path.join(HISTORY, `${id}.json`), JSON.stringify({ id, ...entry, content: data }));
  for (const old of listHistory().slice(150)) fs.unlink(path.join(HISTORY, old), () => {});
  return id;
}
async function moveToBin(kind, item, by) {
  if (!item) return;
  await trash.set([{ key: `${kind}:${item.id}`, kind, at: new Date().toISOString(), by, item }, ...trash.get()].slice(0, 300));
}

/* ---------- passwords and sessions ---------- */
const scrypt = (pw, salt) => crypto.scryptSync(String(pw), salt, 64).toString('hex');
const makeHash = (pw) => { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: scrypt(pw, salt) }; };
function checkHash(rec, pw) {
  if (!rec || !rec.salt || !rec.hash || typeof pw !== 'string' || !pw) return false;
  const a = Buffer.from(scrypt(pw, rec.salt), 'hex');
  const b = Buffer.from(rec.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const envMark = (pw) => crypto.createHash('sha256').update('pm:' + pw).digest('hex');
const newSecret = () => crypto.randomBytes(48).toString('hex');

(function initAuth() {
  const a = auth.get();
  let changed = false;
  if (!a.secret) { a.secret = newSecret(); changed = true; }
  if (!Array.isArray(a.staff)) { a.staff = []; changed = true; }
  // 2.0.2 (owner, 3 Dec 2026): more owner logins (Dipendra) with their own login ID and password, same powers.
  if (!Array.isArray(a.owners)) { a.owners = []; changed = true; }
  const env = process.env.ADMIN_PASSWORD;
  if (env && a.envMark !== envMark(env)) {
    // A new ADMIN_PASSWORD variable always (re)sets the owner password.
    Object.assign(a, makeHash(env), { envMark: envMark(env) });
    changed = true;
  } else if (!a.hash) {
    const temp = crypto.randomBytes(9).toString('base64url');
    Object.assign(a, makeHash(temp));
    changed = true;
    console.log('\n  ADMIN_PASSWORD is not set. Temporary owner password: ' + temp);
    console.log('  Change it in admin under Security, or set the ADMIN_PASSWORD variable.\n');
  }
  if (changed) auth.set(a);
})();

const sign = (body) => crypto.createHmac('sha256', auth.get().secret).update(body).digest('base64url');
function issue(role, remember, staff, owner, ipad) {
  // Staff and drivers both sign in with a staff login; the role decides which screen they get.
  // The phone app keeps a staff login for 5 years (until Log out, a new password, or the login is switched off).
  const payload = { r: role, exp: Date.now() + (remember === 'app' ? 5 * 365 * 864e5 : remember ? 30 * 864e5 : 12 * 3600e3) };
  if (staff) { payload.sid = staff.id; payload.v = staff.v || 0; }
  if (owner) { payload.oid = owner.id; payload.v = owner.v || 0; }
  // Arpana's iPad app (28 Dec 2026): signed in once. The token names the iPad, so it can be signed out from admin.
  if (ipad) { payload.dev = ipad.dev; payload.exp = Date.now() + ipad.ms; }
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(body)}`;
}
function readSession(req) {
  // The website uses the pm_auth cookie; the phone app sends the same token in the X-PM-Auth header.
  const m = /(?:^|;\s*)pm_auth=([^;]+)/.exec(req.headers.cookie || '');
  // The app's own login (header) comes before a cookie left in its web view by an earlier login.
  const raw = String(req.headers['x-pm-auth'] || '') || (m ? m[1] : '');
  if (!raw) return null;
  const [body, sig] = raw.split('.');
  if (!body || !sig) return null;
  const good = Buffer.from(sign(body));
  const given = Buffer.from(sig);
  if (good.length !== given.length || !crypto.timingSafeEqual(good, given)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (!p || !(p.exp > Date.now())) return null;
    if (p.dev && !(IPAD && IPAD.alive(p.dev))) return null; // an iPad that was signed out in admin
    const dev = p.dev || '';
    if (p.r === 'admin' && p.oid) {
      // A second owner (2.0.2): the same powers as the owner, under his own name.
      const o = (auth.get().owners || []).find((x) => x.id === p.oid);
      if (!(o && o.active !== false && (o.v || 0) === (p.v || 0))) return null;
      return { role: 'admin', name: o.name, owner: o, dev };
    }
    if (p.r === 'admin') return { role: 'admin', name: 'Owner', dev };
    const st = auth.get().staff.find((x) => x.id === p.sid);
    if (!(st && st.active && (st.v || 0) === (p.v || 0))) return null;
    return { role: st.role === 'driver' ? 'driver' : 'staff', name: st.name, staff: st };
  } catch { return null; }
}
const allow = (...roles) => (req, res, next) => {
  const s = readSession(req);
  if (s && roles.includes(s.role)) { req.session = s; return next(); }
  res.status(401).json({ error: 'Please log in.' });
};
const admin = allow('admin');
const desk = allow('admin', 'staff');
const who = (req) => (req.session && req.session.staff ? `${req.session.role === 'driver' ? 'driver' : 'staff'}:${req.session.staff.username}` : req.session && req.session.owner ? `owner:${req.session.owner.username}` : 'owner');
const ownerPublic = (o) => ({ id: o.id, username: o.username, name: o.name, active: o.active !== false, createdAt: o.createdAt, lastLoginAt: o.lastLoginAt || '', hasPassword: Boolean(o.hash), setupUntil: o.setup && Date.parse(o.setup.until) > Date.now() ? o.setup.until : '' });
const staffPublic = (s) => ({ photo: s.photo || '', id: s.id, username: s.username, name: s.name, role: s.role === 'driver' ? 'driver' : 'staff', phone: s.phone || '', active: Boolean(s.active), createdAt: s.createdAt, lastLoginAt: s.lastLoginAt || '' });
function setCookie(req, res, token, remember) {
  const secure = req.secure ? '; Secure' : '';
  const age = token ? (remember ? `; Max-Age=${30 * 86400}` : '') : '; Max-Age=0';
  res.set('Set-Cookie', `pm_auth=${token}; Path=/; HttpOnly; SameSite=Lax${age}${secure}`);
}

/* ---------- helpers ---------- */
const hits = new Map();
function limit(name, max, windowMs) {
  return (req, res, next) => {
    const key = `${name}:${req.ip}`;
    const now = Date.now();
    const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (list.length >= max) return res.status(429).json({ error: 'Too many tries. Please wait a few minutes.' });
    list.push(now);
    hits.set(key, list);
    next();
  };
}
setInterval(() => hits.clear(), 60 * 60e3).unref();
const loginFails = new Map();
const loginBlocked = (req) => { const f = loginFails.get(req.ip); return Boolean(f && f.reset > Date.now() && f.n >= 10); };
function loginFailed(req) {
  let f = loginFails.get(req.ip);
  if (!f || f.reset < Date.now()) { f = { n: 0, reset: Date.now() + 15 * 60e3 }; loginFails.set(req.ip, f); }
  f.n += 1;
}

// 13 Dec 2026 (review): only strings, numbers and booleans become text. An object such as {"toString": 1} made
// String() throw inside an async route, and that stopped the whole server.
const str = (v, max) => (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? String(v) : '').replace(/[\u0000-\u0008\u000B-\u001F]/g, '').trim().slice(0, max);
const bad = (res, error) => res.status(400).json({ error });
const NP_OFFSET = 345 * 60e3; // Nepal is UTC+5:45
function newCode(prefix) {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(4);
  let s = '';
  for (let i = 0; i < 4; i++) s += letters[bytes[i] % letters.length];
  const d = new Date(Date.now() + NP_OFFSET).toISOString().slice(2, 10).replace(/-/g, '');
  return `${prefix}-${d}-${s}`;
}
const nepalTime = () => new Date(Date.now() + NP_OFFSET).toISOString().slice(11, 16);
function scheduleTs(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return NaN;
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  if (h > 23 || mi > 59) return NaN;
  return Date.UTC(y, m - 1, d, h, mi) - NP_OFFSET;
}
function sniffImage(buf, allowSvg) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf[0] === 0x89 && buf.toString('latin1', 1, 4) === 'PNG') return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (buf.toString('latin1', 0, 4) === 'GIF8') return allowSvg ? 'gif' : null;
  if (allowSvg && /<svg[\s>]/i.test(buf.toString('utf8', 0, 2000))) return 'svg';
  return null;
}
const PROOF_NAME = /^[a-f0-9]{24}\.(png|jpg|webp)$/;
const proofExists = (f) => PROOF_NAME.test(f) && fs.existsSync(path.join(PROOFS, f));

// An email to the owner for things that must not wait (nobody acknowledged an order, a delivery came back).
// Goes to OWNER_EMAIL, or else the address already used for alerts or for the nightly backups.
async function ownerEmail(subject, text, html) {
  const to = process.env.OWNER_EMAIL || process.env.NOTIFY_EMAIL || process.env.BACKUP_EMAIL;
  if (!process.env.RESEND_API_KEY || !to) return;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM || 'Pick Me Cafe <onboarding@resend.dev>', to: to.split(',').map((x) => x.trim()), subject, text, ...(html ? { html } : {}) }),
    });
    if (!r.ok) console.error('Owner email failed:', r.status, await r.text());
  } catch (e) { console.error('Owner email failed:', e.message); }
}
/* ---------- alerts (optional) ---------- */
// 28 Dec 2026: a new booking, message or review also comes under the owners' bell and on their iPad. Staff phones stay as they were.
function tellOwners(kind, id, title, body) { try { if (ALERTS) ALERTS.owner(title, String(body || '').slice(0, 300), { kind, id }); } catch (e) { console.error('Owner notice:', e.message); } }
async function notify(subject, text) {
  const jobs = [];
  if (process.env.RESEND_API_KEY && process.env.NOTIFY_EMAIL) {
    jobs.push(fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || 'Pick Me Cafe <onboarding@resend.dev>',
        to: process.env.NOTIFY_EMAIL.split(',').map((s) => s.trim()),
        subject,
        text,
      }),
    }).then(async (r) => { if (!r.ok) console.error('Email failed:', r.status, await r.text()); }));
  }
  if (process.env.CALLMEBOT_APIKEY && process.env.NOTIFY_WHATSAPP) {
    const u = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(process.env.NOTIFY_WHATSAPP)}`
      + `&text=${encodeURIComponent(`${subject}\n${text}`)}&apikey=${encodeURIComponent(process.env.CALLMEBOT_APIKEY)}`;
    jobs.push(fetch(u).then((r) => { if (!r.ok) console.error('WhatsApp alert failed:', r.status); }));
  }
  await Promise.allSettled(jobs.map((j) => j.catch((e) => console.error('Alert error:', e.message))));
}

const TYPE_LABEL = { dinein: 'Dine-in', pickup: 'Pickup', delivery: 'Delivery' };
const orderWays = (c) => { const o = (c && c.ordering) || {}; return { dinein: o.dinein !== false, pickup: o.pickup !== false, delivery: o.delivery !== false }; };
const PAY_LABEL = { later: 'Pay later', esewa: 'eSewa', fonepay: 'Fonepay', cod: 'Pay on delivery (cash or QR)' };
const person = (x) => [x.name || 'Guest', x.phone].filter(Boolean).join(', ');
function orderText(o) {
  return [
    `Order ${o.id}`,
    person(o),
    `${TYPE_LABEL[o.type]}${o.address ? `: ${o.address}` : ''}${o.tableNo ? `, table ${o.tableNo}` : ''}`,
    o.schedule ? `For: ${o.schedule.bs || o.schedule.date} at ${o.schedule.time}` : 'For: as soon as possible',
    '',
    ...o.lines.map((l) => `${l.qty} x ${lineName(l)} = Rs. ${l.qty * l.price}`),
    o.deliveryFee ? `Delivery = Rs. ${o.deliveryFee}` : null,
    o.referral && o.referral.welcome ? `Friend's welcome (first order) = -Rs. ${o.referral.welcome}` : null,
    o.points && o.points.used ? `Points used = -Rs. ${o.points.value || o.points.used}` : null,
    o.wheel && o.wheel.amount ? `Santa's wheel ${o.wheel.percent}% = -Rs. ${o.wheel.amount}` : null,
    o.points && o.points.asked && !o.points.used ? `Wants to use ${o.points.asked} points (staff to approve)` : null,
    `Total: Rs. ${o.total}`,
    o.cakeMessage ? `On the cake: ${o.cakeMessage}` : null,
    o.occasion ? `Occasion: ${o.occasion}` : null,
    o.notes ? `Notes: ${o.notes}` : null,
    `Payment: ${PAY_LABEL[o.payment.method] || o.payment.method}${o.payment.change ? `, bring change for Rs. ${o.payment.change}` : ''}${o.payment.txn ? `, code ${o.payment.txn}` : ''}${o.payment.proof ? ', screenshot uploaded' : ''}`,
    o.location ? `Map: https://www.google.com/maps?q=${o.location.lat},${o.location.lng}` : null,
  ].filter((x) => x !== null).join('\n');
}
function bookingText(b) {
  return [
    `Booking ${b.id}`,
    person(b),
    `${b.bs || b.date} at ${b.time}, ${b.people} people${b.seating ? `, ${b.seating}` : ''}`,
    b.food ? `Food ready on arrival: ${b.food}` : null,
    b.cakeName ? `Name on cake: ${b.cakeName}` : null,
    b.decoration ? `Decoration: ${b.decoration}` : null,
    b.remarks ? `Remarks: ${b.remarks}` : null,
  ].filter(Boolean).join('\n');
}

/* ---------- app ---------- */
const app = express();
app.set('trust proxy', 1);
// 13 Dec 2026 (review): visitors come through Cloudflare, so req.ip was a Cloudflare address shared by many people
// (10 wrong passwords from anyone locked everyone out). When the request came from a Cloudflare address, the
// visitor's own address is in CF-Connecting-IP; every limit and login counter uses req.ip, so it is set here.
const CF_V4 = ['173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22'].map((c) => { const [a, b] = c.split('/'); return [a.split('.').reduce((n, x) => n * 256 + Number(x), 0), Number(b)]; });
const CF_V6 = ['2400:cb00:', '2606:4700:', '2803:f800:', '2405:b500:', '2405:8100:', '2a06:98c', '2c0f:f248:'];
function fromCloudflare(ip) {
  ip = String(ip || '').replace(/^::ffff:/, '');
  if (ip.includes(':')) return CF_V6.some((p) => ip.toLowerCase().startsWith(p));
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  const n = parts.reduce((m, x) => m * 256 + Number(x), 0);
  return CF_V4.some(([base, bits]) => Math.floor(n / 2 ** (32 - bits)) === Math.floor(base / 2 ** (32 - bits)));
}
app.use((req, res, next) => {
  const cf = req.get('cf-connecting-ip');
  if (cf && /^[0-9a-fA-F:.]{3,45}$/.test(cf) && fromCloudflare(req.ip)) Object.defineProperty(req, 'ip', { value: cf, configurable: true });
  next();
});
app.disable('x-powered-by');
// 13 Dec 2026 (review): a route that fails after an await answers 500 instead of leaving the phone waiting (and the
// error is logged); handlers with four arguments (error handlers) and app.get('setting') are left as they are.
for (const m of ['get', 'post', 'put', 'patch', 'delete', 'all', 'use']) {
  const orig = app[m].bind(app);
  app[m] = (...args) => {
    if (m === 'get' && args.length === 1 && typeof args[0] === 'string') return orig(...args);
    return orig(...args.map((fn) => (typeof fn === 'function' && fn.length < 4 && !fn.handle ? function wrapped(req, res, next) {
      let r;
      try { r = fn.call(this, req, res, next); } catch (e) { return next(e); }
      if (r && typeof r.catch === 'function') r.catch((e) => { console.error('Route failed:', req.method, req.path, e && e.stack ? e.stack : e); if (!res.headersSent) res.status(500).json({ error: 'Something went wrong. Please try again.' }); });
      return r;
    } : fn)));
  };
}
// Build of 9 Dec 2026: every API call from a signed-in staff phone, rider phone or the counter is "seen" (owner's
// "Team now": who is online right now).
app.use('/api', (req, res, next) => { try { if (ALERTS && req.path !== '/team/pulse') { const ses = readSession(req); if (ses) ALERTS.touch(ses); } } catch (e) { /* never stops a request */ } next(); });
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('X-Frame-Options', 'SAMEORIGIN');
  res.set('Strict-Transport-Security', 'max-age=15552000');
  res.set('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self), payment=()');
  if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
  if (req.path.startsWith('/counter')) res.set('X-Robots-Tag', 'noindex, nofollow');
  next();
});
// The old Railway address forwards everything to the cafe's own domain (same path), so the address bar
// shows pickmecafe.com.np. 308 for POST/PUT etc. keeps the method and body.
MIGRATE.routes(app, DATA_DIR);
const PUBLIC_HOST = String(process.env.PUBLIC_HOST || 'pickmecafe.com.np').trim().toLowerCase();
app.use((req, res, next) => {
  const host = String(req.get('host') || '').toLowerCase().split(':')[0];
  if (!PUBLIC_HOST || process.env.HOST_REDIRECT === 'off' || !host.endsWith('.up.railway.app')) return next();
  res.redirect(req.method === 'GET' || req.method === 'HEAD' ? 301 : 308, `https://${PUBLIC_HOST}${req.originalUrl}`);
});
const rawImage = express.raw({ type: () => true, limit: '8mb' });
// Next build: files and voice messages in the chats (server/chatkit.js checks the type and each kind's own size).
const rawMedia = express.raw({ type: () => true, limit: '11mb' });
const json = express.json({ limit: '3mb' });

app.get('/api/health', (req, res) => res.json({ ok: true }));
// Version 25: the owner is told when the same thing is refused or fails again and again (server/watch.js), and the
// billing page, which stays open for days in the staff app, hears about a new version.
require('./watch')({ app, tell: (title, text) => { console.error(`Alert: ${title}. ${text}`); ownerEmail(`Pick Me Cafe: ${title}`, text).catch(() => {}); try { ALERTS.owner(title, text.split('\n\nThis was sent')[0].replace(/\n+/g, ' '), { kind: 'security', page: 'security' }); } catch (e) { /* the email still goes */ } } });
app.use('/api/desk', (req, res, next) => { res.set('X-PM-Build', BUILD); next(); });
app.use('/api', require('./once')(readSession)); // a second press after a lost answer is not done twice (iPad app)
// 28 Dec 2026: the owner's iPad says which state of the order it shows (?from=<status>.<delivery>.<rider id>, as many of the
// three as matter). A step pressed on an old card is refused in words. The staff app, counter and rider app send no `from`.
app.use(['/api/desk/orders/:id', '/api/driver/orders/:id'], (req, res, next) => {
  if (req.method !== 'POST' || typeof req.query.from !== 'string') return next();
  const ses = readSession(req);
  const o = ses && ses.role === 'admin' && orders.get().find((x) => x.id === req.params.id);
  if (!o) return next();
  const now = [o.status, (o.delivery || {}).status || '', (o.driver || {}).id || ''];
  const old = req.query.from.split('.').findIndex((v, i) => i < 3 && v !== now[i]);
  if (old < 0) return next();
  res.status(409).json({ error: old < 2 ? orderMoved(o) : o.driver ? `${o.driver.name} has this order now.` : 'No rider has this order any more.', code: 'moved' });
});
require('./photos')({ app, DATA_DIR, UPLOADS });

/* ---------- pages: what Google and link previews (WhatsApp, Facebook) read ---------- */
// Cloudflare tells browsers to keep .js and .css files for 4 hours, so every page asks for them with this
// version (?v=...), which changes with each deploy. New versions are then loaded at once.
const BUILD = String(process.env.RAILWAY_GIT_COMMIT_SHA || Date.now().toString(36)).slice(0, 10);
const stamp = (html) => html
  .replace(/(src|href)="(\/(?:js|css|vendor)\/[^"?]+\.(?:js|css))"/g, `$1="$2?v=${BUILD}"`)
  .replace('</head>', `<script>window.PM_V = '${BUILD}';</script>\n</head>`);
const PAGE = stamp(fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8'));
const PRINT_PAGE = stamp(fs.readFileSync(path.join(ROOT, 'public', 'print-menu.html'), 'utf8'));
const STUDIO_PAGE = stamp(fs.readFileSync(path.join(ROOT, 'public', 'studio.html'), 'utf8'));
const FURNITURE_PAGE = stamp(fs.readFileSync(path.join(ROOT, 'public', 'furniture.html'), 'utf8'));
const LETTERS_PAGE = stamp(fs.readFileSync(path.join(ROOT, 'public', 'letters.html'), 'utf8'));
const COUNTER_PAGE = stamp(fs.readFileSync(path.join(ROOT, 'public', 'counter.html'), 'utf8'));
app.get(['/counter', '/counter/', '/counter.html'], (req, res) => { res.set('Cache-Control', 'no-cache'); res.type('html').send(COUNTER_PAGE); });
// The delivery driver's page (version 12): his deliveries, steps, and live location while the page is open.
const DRIVER_PAGE = stamp(fs.readFileSync(path.join(ROOT, 'public', 'driver.html'), 'utf8'));
// Billing at the counter (version 13): make, print and look up bills.
const BILL_PAGE = stamp(fs.readFileSync(path.join(ROOT, 'public', 'bill.html'), 'utf8'));
app.get(['/bill', '/bill/', '/bill.html'], (req, res) => { res.set('Cache-Control', 'no-cache'); res.set('X-Robots-Tag', 'noindex, nofollow'); res.type('html').send(BILL_PAGE); });
app.get(['/driver', '/driver/', '/driver.html'], (req, res) => { res.set('Cache-Control', 'no-cache'); res.set('X-Robots-Tag', 'noindex, nofollow'); res.type('html').send(DRIVER_PAGE); });
// Version 2.0.1: the Google map for the delivery spot. GOOGLE_MAPS_KEY (Railway) is a browser key restricted to this
// website, so it is not a secret; '' = the free OpenStreetMap map. The owner can switch it off (Edit website > New
// features: "Google map") without removing the key.
const mapsKey = () => ((content.get().features || {}).googleMap === false ? '' : String(process.env.GOOGLE_MAPS_KEY || '').trim());
app.get('/api/maps', (req, res) => { res.set('Cache-Control', 'no-cache'); res.json({ key: mapsKey() }); });
// Map pages shown inside the phone app (version 12): choose the delivery spot, and follow the driver.
const MAP_PAGES = { pick: stamp(fs.readFileSync(path.join(ROOT, 'public', 'm-pick.html'), 'utf8')), track: stamp(fs.readFileSync(path.join(ROOT, 'public', 'm-track.html'), 'utf8')),
  // 14 Dec 2026: the website's Noel Christmas look (garland, snow, Santa, robin, reindeer), see-through over the app
  noel: stamp(fs.readFileSync(path.join(ROOT, 'public', 'm-noel.html'), 'utf8')) };
app.get('/m/:page', (req, res) => {
  const html = MAP_PAGES[req.params.page];
  if (!html) return res.sendStatus(404);
  res.set('Cache-Control', 'no-cache');
  res.set('X-Robots-Tag', 'noindex');
  // The app's web preview shows these in a frame on the same site.
  res.type('html').send(html);
});
const attr = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const siteBase = (req) => `${req.protocol}://${req.get('host')}`;
const absUrl = (base, u) => (/^https?:\/\//i.test(u || '') ? u : /^\/(?!\/)/.test(u || '') ? base + u : '');
function liveEvents(c, includeComing) {
  const today = nepalDate();
  return (c.events.items || []).filter((e) => {
    if (e.enabled === false || !/^\d{4}-\d{2}-\d{2}$/.test(e.start || '') || !e.id) return false;
    const end = new Date(Date.parse(e.start) + (Number(e.days) || 1) * 864e5).toISOString().slice(0, 10);
    return (includeComing || e.start <= today) && today < end;
  });
}
// Structured details for Google: what the cafe is, where, when it is open, and the menu with prices.
function cafeData(c, base) {
  const seo = c.seo || {};
  const d = String(c.brand.phone || c.brand.whatsapp || '').replace(/\D/g, '');
  const phone = /^9\d{9}$/.test(d) ? `+977-${d}` : d ? `+${d}` : undefined;
  const parts = String(c.brand.address || '').split(',').map((x) => x.trim()).filter(Boolean);
  const sections = (c.menu.categories || []).filter((g) => !g.hidden).map((g) => ({
    '@type': 'MenuSection',
    name: g.name,
    hasMenuItem: (g.items || []).filter((it) => !it.hidden).map((it) => {
      const p = (it.prices || []).filter((x) => Number(x.price) > 0);
      return {
        '@type': 'MenuItem',
        name: it.name,
        ...(it.desc ? { description: it.desc } : {}),
        ...((it.tags || []).includes('veg') ? { suitableForDiet: 'https://schema.org/VegetarianDiet' } : {}),
        offers: p.map((x) => ({ '@type': 'Offer', name: x.label || undefined, price: Number(x.price), priceCurrency: 'NPR' })),
      };
    }).filter((x) => x.offers.length),
  })).filter((x) => x.hasMenuItem.length);
  const prices = sections.flatMap((x) => x.hasMenuItem.flatMap((i) => i.offers.map((o) => o.price)));
  const image = absUrl(base, seo.image || c.hero.image);
  return {
    '@context': 'https://schema.org',
    '@type': 'CafeOrCoffeeShop',
    '@id': base + '/#cafe',
    name: c.brand.name,
    url: base + '/',
    ...(image ? { image: [image] } : {}),
    ...(phone ? { telephone: phone } : {}),
    address: { '@type': 'PostalAddress', streetAddress: parts.slice(0, 2).join(', '), addressLocality: seo.city || 'Hetauda', addressRegion: seo.region || undefined, addressCountry: 'NP' },
    ...(Number(seo.lat) && Number(seo.lng) ? { geo: { '@type': 'GeoCoordinates', latitude: Number(seo.lat), longitude: Number(seo.lng) } } : {}),
    ...(/^https?:/.test(c.visit.mapLink || '') ? { hasMap: c.visit.mapLink } : {}),
    openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], opens: c.brand.open, closes: c.brand.close }],
    servesCuisine: ['Coffee', 'Cheesecake', 'Mocktails', 'Desserts'],
    ...(prices.length ? { priceRange: `Rs. ${Math.min(...prices)} to Rs. ${Math.max(...prices)}` } : {}),
    currenciesAccepted: 'NPR',
    acceptsReservations: true,
    hasMenu: { '@type': 'Menu', url: base + '/#menu', hasMenuSection: sections },
    sameAs: (c.social || []).filter((x) => x.show !== false && /^https?:\/\//.test(x.url || '')).map((x) => x.url),
  };
}
function renderPage(req, opts) {
  const c = content.get();
  const base = siteBase(req);
  const seo = c.seo || {};
  const o = Object.assign({ title: seo.title || c.brand.name, description: seo.description || '', image: seo.image || c.hero.image, url: base + '/' }, opts || {});
  const image = absUrl(base, o.image);
  const head = [
    `<link rel="canonical" href="${attr(o.url)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${attr(c.brand.name)}">`,
    `<meta property="og:title" content="${attr(o.title)}">`,
    `<meta property="og:description" content="${attr(o.description)}">`,
    `<meta property="og:url" content="${attr(o.url)}">`,
    image ? `<meta property="og:image" content="${attr(image)}">` : '',
    `<meta name="twitter:card" content="summary_large_image">`,
    // Version 23: the App Store's own "Open / Get" bar on iPhones (only when the App Store link is set).
    (/id(\d{6,})/.exec((c.appCard || {}).appStore || '') ? `<meta name="apple-itunes-app" content="app-id=${/id(\d{6,})/.exec(c.appCard.appStore)[1]}">` : ''),
    o.noindex ? '<meta name="robots" content="noindex, nofollow">' : '',
    o.noindex ? '' : `<script type="application/ld+json">${JSON.stringify(cafeData(c, base)).replace(/</g, '\\u003c')}</script>`,
  ].filter(Boolean).join('\n');
  return PAGE
    .replace(/<title>[^<]*<\/title>/, `<title>${attr(o.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${attr(o.description)}">`)
    .replace(/<meta name="theme-color" content="[^"]*">/, `<meta name="theme-color" content="${attr(/^#[0-9a-f]{3,8}$/i.test(c.theme.bg || '') ? c.theme.bg : '#FBF6EE')}">`)
    .replace('<!--SEO-->', head);
}
const sendPage = (res, html) => { res.set('Cache-Control', 'no-cache'); res.type('html').send(html); };

/* ---------- opening soon: public pages show the invitation page until the launch time ---------- */
// LAUNCH_AT (Railway variable) can move the time; default Saturday 28 Nov 2026, 3 PM Nepal time.
const LAUNCH_AT = Date.parse(process.env.LAUNCH_AT || '2026-11-28T15:00:00+05:45');
const PREVIEW_KEY = String(process.env.PREVIEW_KEY || '').trim();
const SOON_PATHS = /^\/(?:index\.html|menu|cake|gallery|school|event\/[^/]+)?\/?$/;
const previewMark = () => sign('preview:' + PREVIEW_KEY);
const hasPreview = (req) => {
  if (!PREVIEW_KEY) return false;
  const m = /(?:^|;\s*)pm_preview=([^;]+)/.exec(req.headers.cookie || '');
  return Boolean(m && m[1] === previewMark());
};
const soonNow = () => Number.isFinite(LAUNCH_AT) && Date.now() < LAUNCH_AT;
function previewCookie(req, res) {
  const age = Math.max(0, Math.round((LAUNCH_AT - Date.now()) / 1000)) + 7 * 86400;
  res.set('Set-Cookie', `pm_preview=${previewMark()}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${req.secure ? '; Secure' : ''}`);
}
const keyOk = (k) => Boolean(PREVIEW_KEY) && typeof k === 'string' && k.length === PREVIEW_KEY.length
  && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(PREVIEW_KEY));
// The private link for the owner and staff: opens the real website on this phone or computer until the launch.
app.get('/preview/:key', (req, res) => {
  if (keyOk(req.params.key)) previewCookie(req, res);
  res.set('Cache-Control', 'no-store');
  res.redirect(302, '/');
});
app.get('/opening.ics', (req, res) => {
  if (!Number.isFinite(LAUNCH_AT)) return res.sendStatus(404);
  res.set('Cache-Control', 'no-cache');
  res.type('text/calendar').set('Content-Disposition', 'inline; filename="pick-me-cafe-opening.ics"');
  res.send(soon.calendar(content.get(), siteBase(req), LAUNCH_AT).ics);
});
app.use((req, res, next) => {
  if ((req.method !== 'GET' && req.method !== 'HEAD') || !SOON_PATHS.test(req.path) || !soonNow()) return next();
  if (keyOk(req.query.preview)) { previewCookie(req, res); return res.redirect(302, req.path); }
  // ?soon=1 always shows the opening page (lets the logged-in owner see what guests see).
  if (req.query.soon === undefined && (req.query.table || readSession(req) || hasPreview(req))) return next();
  const c = content.get();
  const base = siteBase(req);
  res.set('Cache-Control', 'no-store');
  res.type('html').send(soon.soonPage({ c, base, launch: LAUNCH_AT, absUrl, cafeJson: JSON.stringify(cafeData(c, base)).replace(/</g, '\\u003c') }));
});

app.get(['/', '/index.html'],(req, res) => sendPage(res, renderPage(req)));
// /admin is an easier address to type and share than /#admin. Both open the editor.
app.get(['/admin', '/admin/'], (req, res) => sendPage(res, renderPage(req, { noindex: true, title: 'Admin | ' + content.get().brand.name })));
// The paper menu editor (owner only; the page asks for the password when needed).
app.get(['/admin/print-menu', '/admin/print-menu/'], (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.type('html').send(PRINT_PAGE);
});
// The design studio (15 Dec 2026, owner only; the page asks for the password when needed).
app.get(['/admin/studio', '/admin/studio/'], (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.type('html').send(STUDIO_PAGE);
});
// Letters on the Pick Me letterhead (12 Dec 2026, owner only; the page asks for the password when needed).
app.get(['/admin/letters', '/admin/letters/'], (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.type('html').send(LETTERS_PAGE);
});
// Privacy policy, for the website and the phone app (the App Store asks for one). Names and numbers come from Cafe details.
app.get(['/privacy', '/privacy/'], (req, res) => {
  const b = content.get().brand;
  const phone = attr(b.phone || '');
  res.set('Cache-Control', 'no-cache');
  res.type('html').send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Privacy | ${attr(b.name)}</title><link rel="icon" href="/img/logo.png">
<style>body{margin:0;background:#FBF6EE;color:#3B2A1A;font:16px/1.65 -apple-system,"Segoe UI",Roboto,Arial,sans-serif}main{width:min(720px,100% - 32px);margin:40px auto 60px}h1{font:500 2rem Georgia,serif;margin:0 0 4px}h2{font:500 1.2rem Georgia,serif;margin:26px 0 6px}p,li{color:#4E3D2C}a{color:#7A5A22}small{color:#6F5B48}</style></head>
<body><main><p><a href="/">${attr(b.name)}</a></p><h1>Privacy</h1><small>For the ${attr(b.name)} website and phone app. Last updated 27 November 2026.</small>
<h2>What we collect</h2><p>Only what you type when you order, pre-order a cake, book a table, leave a review or send us a message: your name (optional), phone number, delivery address for deliveries, table number, your order and notes, and a payment screenshot or transaction code if you choose to pay by eSewa or Fonepay. A cake design photo, if you add one.</p>
<p>If you choose to make an account (it is optional): your email address or phone number, a login ID if you choose one, your password (stored only in a scrambled form we cannot read), and, if you add them, your name, delivery address, birthday (month and day) and whether you want to hear about offers.</p>
<p>Loyalty points: the points each order earns or uses, kept with the phone number given with the order.</p>
<p>Your phone or browser keeps a random number and the numbers of your orders, so it can show your orders and their status. It does not identify you to anyone else.</p>
<h2>Why</h2><p>To make and deliver your order, confirm payments and bookings, call or message you about them, show you your past orders, and keep your loyalty points. The phone app also keeps your order numbers on your phone so it can show their status and notify you. We use your email or phone only to send you sign-in codes, and offers only if you ticked that you want them.</p>
<h2>What we do not do</h2><ul><li>We do not sell or share your details with advertisers.</li><li>We do not use tracking or advertising cookies. The website uses small sign-in cookies only: one for your account if you sign in, one for cafe staff.</li><li>We never see your eSewa, Fonepay or bank login. Payments happen in those apps.</li></ul>
<h2>Who sees it</h2><p>Only the cafe owner and staff, on the cafe's order screen. The website is hosted by a cloud provider that stores the data for us, and sign-in codes are sent by an email (or SMS) service.</p>
<h2>How long, and deleting your account</h2><p>Orders and bookings are kept for the cafe's records. Points run out after the time shown on the website. You can delete your account at any time in Settings (Delete my account): your login, details and points are removed, and your past orders stay in the cafe's records without your account. You can also ask us and we will delete your details.</p>
<h2>Contact</h2><p>${attr(b.name)}, ${attr(b.address || '')}.${phone ? ` Phone or WhatsApp: <a href="tel:${phone}">${phone}</a>.` : ''}</p>
</main></body></html>`);
});
// Each event has its own address, so a shared link shows the event's photo and title.
app.get('/event/:id', (req, res) => {
  const c = content.get();
  const e = (c.events.items || []).find((x) => x.id === req.params.id && x.enabled !== false);
  if (!e) return res.redirect(302, '/');
  sendPage(res, renderPage(req, {
    title: `${e.title} | ${c.brand.name}`,
    description: e.message || e.text || (c.seo || {}).description,
    image: e.image || (e.photos || []).map((p) => p.image).find(Boolean) || '',
    url: `${siteBase(req)}/event/${encodeURIComponent(e.id)}`,
  }));
});
// Menu, Order a Cake and the galleries have their own pages.
const PAGES = {
  menu: { title: 'Menu', description: 'The Pick Me Cafe menu with prices in NPR: coffee, cheesecake, mocktails, cakes, ice cream and snacks. Order for pickup, delivery in Hetauda, or at your table.' },
  cake: { title: 'Order a Cake', description: 'Pre-order a whole cake from Pick Me Cafe, Hetauda: cheesecakes, black forest, red velvet and more, with a name or message on top.' },
  gallery: { title: 'Gallery', description: 'Photos from Pick Me Cafe in Sigreni, Hetauda, and our guests.' },
  school: { title: 'Barista School', description: 'Barista School at Pick Me Cafe, Hetauda: three levels from beginner to cafe professional, plus mocktail and service classes. Learn in a working cafe and get a certificate.' },
};
for (const [key, pg] of Object.entries(PAGES)) {
  app.get([`/${key}`, `/${key}/`], (req, res) => {
    const c = content.get();
    if (key === 'school' && !schoolLive(c) && !isOwnerReq(req)) return res.redirect(302, '/');
    const image = key === 'cake' ? c.cake.image : key === 'school' ? (c.school || {}).image : '';
    sendPage(res, renderPage(req, { title: `${pg.title} | ${c.brand.name}`, description: pg.description, url: `${siteBase(req)}/${key}`, ...(image ? { image } : {}) }));
  });
}
// Each level of the Barista School has its own page (hidden with the school until it is live).
app.get('/school/:id', (req, res) => {
  const c = content.get();
  if (!schoolLive(c) && !isOwnerReq(req)) return res.redirect(302, '/');
  const lv = ((c.school || {}).levels || []).find((x) => x.id === req.params.id);
  if (!lv) return res.redirect(302, '/school');
  sendPage(res, renderPage(req, { title: `${lv.name} | Barista School | ${c.brand.name}`, description: lv.text || PAGES.school.description, url: `${siteBase(req)}/school/${encodeURIComponent(lv.id)}`, ...(lv.image ? { image: lv.image } : {}) }));
});
// Round 2 (8 Dec 2026): browsers and phones ask for these by their fixed names even with <link rel="icon"> on the page
// (the one unexplained 404 in the checkout run); they get the cafe's logo instead of "Not found".
app.get(['/favicon.ico', '/apple-touch-icon.png', '/apple-touch-icon-precomposed.png'], (req, res) => {
  res.set('Cache-Control', 'public, max-age=86400');
  res.type('png').sendFile(path.join(ROOT, 'public', 'img', 'logo.png'));
});
app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /counter\nDisallow: /driver\nDisallow: /bill\nDisallow: /api/\n\nSitemap: ${siteBase(req)}/sitemap.xml\n`);
});
app.get('/sitemap.xml', (req, res) => {
  const base = siteBase(req);
  const urls = [`${base}/`, ...Object.keys(PAGES).filter((k) => k !== 'school' || schoolLive(content.get())).map((k) => `${base}/${k}`), ...(schoolLive(content.get()) ? ((content.get().school || {}).levels || []).map((l) => `${base}/school/${encodeURIComponent(l.id)}`) : []), `${base}/app`, ...liveEvents(content.get(), true).map((e) => `${base}/event/${encodeURIComponent(e.id)}`)];
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${attr(u)}</loc></url>`).join('\n')}\n</urlset>\n`);
});
// Lets people add the website to their phone's home screen like an app.
app.get('/manifest.webmanifest', (req, res) => {
  const c = content.get();
  const logo = /^(\/(?!\/)|https:\/\/)/.test(c.brand.logo || '') ? c.brand.logo : '/img/logo.png';
  res.type('application/manifest+json').send(JSON.stringify({
    name: c.brand.name, short_name: c.brand.shortName || c.brand.name, start_url: '/', display: 'standalone',
    background_color: c.theme.bg || '#FBF6EE', theme_color: c.theme.bg || '#FBF6EE',
    icons: [{ src: logo, sizes: 'any', purpose: 'any' }],
  }));
});

/* public: content and reviews */
const soldOutNow = () => [...new Set([...(CUST ? CUST.soldOutIds() : []), ...(BILLS ? BILLS.stockOutIds() : [])])];
// tables: how many tables the cafe has (billing set-up), for the table number chooser on the website and in the app.
const tableCount = () => { try { return Math.max(1, Math.min(60, Number(BILLS && BILLS.SETUP().tables) || 5)); } catch (e) { return 5; } };
// Barista School certificates stay private: only the owner's login gets the list (the editor saves it back).
// Until the owner switches `school.live` on, the school section, its page and "Work at Pick Me" are hidden from
// everyone but the owner's login (the owner sees them with `schoolHidden: true`, so the site can say so).
const schoolLive = (c) => Boolean(c.school && c.school.live === true);
const isOwnerReq = (req) => { const s = readSession(req); return Boolean(s && s.role === 'admin'); };
const publicContent = (req) => {
  const c = content.get();
  if (isOwnerReq(req)) return schoolLive(c) ? c : Object.assign({}, c, { schoolHidden: true });
  if (!c.school) return c;
  const out = Object.assign({}, c, { school: Object.assign({}, c.school, { certificates: [] }) });
  if (!schoolLive(c)) {
    out.sections = (c.sections || []).map((x) => (x.id === 'school' ? Object.assign({}, x, { show: false }) : x));
    out.jobs = Object.assign({}, c.jobs || {}, { show: false });
  }
  return out;
};
// ownerView (25 Dec 2026, owner: "these are experimental, so only visible to admin"): only the owner's login gets it. The
// website shows the "colour cards" menu look to nobody else until the owner switches it on from the dashboard (menu.popLive).
app.get('/api/content', (req, res) => res.json(Object.assign({}, publicContent(req), isOwnerReq(req) ? { ownerView: true } : {}, { soldOut: soldOutNow(), deliveryOff: Boolean(TEAM && TEAM.deliveryOff()), tables: tableCount(), sms: Boolean(CUST && CUST.smsOn && CUST.smsOn()) })));
app.get('/api/reviews', (req, res) => {
  res.json(reviews.get().filter((r) => r.approved).map(({ id, name, rating, text, favorite, source, createdAt }) => ({ id, name, rating, text, favorite, source, createdAt })));
});
app.post('/api/reviews', limit('review', 20, 30 * 60e3), json, async (req, res) => {
  const name = str(req.body.name, 60) || 'Guest';
  const text = str(req.body.text, 800);
  const rating = Math.round(Number(req.body.rating)) || 5;
  if (text.length < 3) return bad(res, 'Please write a few words.');
  if (!(rating >= 1 && rating <= 5)) return bad(res, 'Please choose a star rating.');
  const r = { id: newCode('RV'), name, text, rating, favorite: str(req.body.favorite, 100), source: 'site', approved: false, createdAt: new Date().toISOString() };
  await reviews.set([r, ...reviews.get()]);
  audit('public', 'review-sent', r.id);
  tellOwners('review', r.id, `New review: ${name}, ${rating} of 5 stars`, text);
  notify(`New review from ${name} (${rating}/5)`, `${text}\n\nApprove it in the admin page to show it on the website.`);
  res.json({ ok: true });
});

/* public: messages */
app.post('/api/messages', limit('message', 30, 30 * 60e3), json, async (req, res) => {
  const m = { id: newCode('MS'), createdAt: new Date().toISOString(), read: false, name: str(req.body.name, 80), phone: str(req.body.phone, 20), text: str(req.body.text, 1500) };
  // Barista School (8 Dec 2026): 'class' = asks about a class (topic = which one), 'job' = wants to work at Pick Me (topic = role).
  const kind = ['class', 'job'].includes(req.body.kind) ? req.body.kind : '';
  if (kind) { m.kind = kind; m.topic = str(req.body.topic, 80); }
  if (!m.text) return bad(res, 'Please write your message.');
  if (kind && !m.phone) return bad(res, 'Please enter your phone number so we can reach you.');
  await messages.set([m, ...messages.get()]);
  const what = kind === 'class' ? `Class enquiry${m.topic ? ` (${m.topic})` : ''}` : kind === 'job' ? `Job application${m.topic ? ` (${m.topic})` : ''}` : 'New message';
  tellOwners('message', m.id, `${what} from ${m.name || 'a guest'}`, m.text);
  notify(`${what} from ${m.name || 'a guest'}`, `${m.phone}\n${m.text}`);
  res.json({ ok: true });
});

/* public: check a Barista School certificate number (the list itself is never sent) */
app.get('/api/school/certificate', limit('cert', 30, 30 * 60e3), (req, res) => {
  const no = String(req.query.no || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!no || no.length > 30) return bad(res, 'Please type the certificate number.');
  const list = ((content.get().school || {}).certificates || []);
  const hit = list.find((x) => x && String(x.no || '').trim().toUpperCase().replace(/\s+/g, '') === no);
  if (!hit) return res.status(404).json({ error: 'We could not find that number. Please check it, or call us.' });
  res.json({ no: hit.no, name: hit.name || '', course: hit.course || '', date: hit.date || '' });
});

/* public: payment screenshot or cake reference photo */
app.post('/api/proof', limit('proof', 80, 30 * 60e3), rawImage, async (req, res) => {
  const ext = sniffImage(req.body, false);
  if (!ext) return bad(res, 'Please upload a PNG or JPG picture.');
  const file = `${crypto.randomBytes(12).toString('hex')}.${ext}`;
  await fs.promises.writeFile(path.join(PROOFS, file), req.body);
  res.json({ file });
});

/* public: orders */
// Looks up a price in the menu, or in the special menu of a switched-on event.
function findPrice(itemId, label) {
  const c = content.get();
  const groups = (c.menu.categories || []).map((g) => ({ id: g.id, items: g.items, hidden: g.hidden, timeFrom: g.timeFrom, timeTo: g.timeTo }))
    .concat((c.events.items || []).filter((e) => e.enabled !== false).map((e) => ({ id: 'event-' + e.id, items: e.menu })));
  for (const g of groups) {
    for (const it of g.items || []) {
      if (it.id !== itemId) continue;
      const p = (it.prices || []).find((x) => (x.label || '') === (label || ''));
      if (!p) return null;
      const off = g.hidden || it.hidden || it.available === false || (CUST && CUST.soldOutIds().includes(it.id)) || (BILLS && BILLS.stockZero(it.id, label));
      // An item (or its group) can be served only between two times, for example a morning combo.
      const hours = it.timeFrom || it.timeTo ? { from: it.timeFrom, to: it.timeTo } : (g.timeFrom || g.timeTo ? { from: g.timeFrom, to: g.timeTo } : null);
      return { item: Object.assign({}, it, { available: off ? false : it.available }), price: p, group: g.id, hours };
    }
  }
  return null;
}
// Choices a customer can add to an item (less sugar, extra shot), from the extras sets that cover its menu group.
// Each extra can also say "only for" or "not for" some items (names, comma between; "Cappuccino | Large" = that size only),
// so a whipped cream or an extra shot is never offered where it makes no sense.
function ruleHit(list, name, label) {
  const low = (x) => String(x || '').trim().toLowerCase();
  return String(list || '').split(',').some((e) => {
    const [n, s] = e.split('|');
    return low(n) && low(n) === low(name) && (s === undefined || !low(s) || low(s) === low(label));
  });
}
function extraAllowed(o, name, label) {
  if (o.only && String(o.only).trim() && !ruleHit(o.only, name, label)) return false;
  if (o.skip && ruleHit(o.skip, name, label)) return false;
  return true;
}
function extrasFor(groupId, itemName, label) {
  const x = content.get().extras || {};
  if (x.show === false) return [];
  const out = [];
  for (const g of x.groups || []) {
    if (g.show === false || !(g.categories || []).includes(groupId)) continue;
    for (const o of g.options || []) if (o.show !== false && o.id && o.name && extraAllowed(o, itemName, label) && !out.some((y) => y.id === o.id)) out.push(o);
  }
  return out;
}
// How many pounds a cake size is, read from its name ("Half Pound", "1 Pound", "2 lb", "1 kg").
function pounds(label) {
  const t = String(label || '').toLowerCase().replace(/(\d)\s*(?:½|1\/2|and a half|and half|& half)/, '$1.5').replace(/½/, '0.5').replace(/(^|\D)1\/2/, (m, a) => `${a}0.5`);
  if (/half/.test(t)) return 0.5;
  const m = t.match(/(\d+(?:\.\d+)?)\s*(pound|lb|kg)/);
  if (!m) return 1;
  return m[2] === 'kg' ? Number(m[1]) * 2.2 : Number(m[1]);
}
const cakeOptions = () => ((content.get().cake || {}).options || []).filter((o) => o.show !== false && o.id && o.name);
// Add-ons with a whole cake (fountain candle, tiara...): shown once the owner gives them a price.
const cakeAddons = () => ((content.get().cake || {}).addons || []).filter((o) => o.show !== false && o.id && o.name && Number(o.price) > 0);
const t12 = (t) => { const [h, m] = String(t).split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const lineName = (l) => `${l.name}${l.label ? ` (${l.label})` : ''}${l.extras && l.extras.length ? ` + ${l.extras.join(', ')}` : ''}`;
const nepalDate = () => new Date(Date.now() + NP_OFFSET).toISOString().slice(0, 10);
// The "closed today" notice. Returns it while it applies, otherwise null.
function closedNotice() {
  const k = content.get().closure || {};
  if (!k.on) return null;
  if (k.until && /^\d{4}-\d{2}-\d{2}$/.test(k.until) && nepalDate() > k.until) return null;
  return k;
}
function closedFor(date) {
  const k = closedNotice();
  if (!k) return null;
  const last = k.until || nepalDate();
  if (!date || date <= last || !k.allowLater) { const t = String(k.title || 'We are closed today').trim(); return /[.!?]$/.test(t) ? t : t + '.'; }
  return null;
}
function checkSchedule(date, time, minLeadHours) {
  const c = content.get();
  const ts = scheduleTs(date, time);
  if (Number.isNaN(ts)) return 'Please choose a date and time.';
  if (time < c.brand.open || time > c.brand.close) return `We are open ${c.brand.hoursText}. Please choose a time in those hours.`;
  if (ts < Date.now() + minLeadHours * 3600e3 - 60e3) {
    return minLeadHours ? `This cake needs at least ${minLeadHours} hours notice. Please choose a later time.` : 'That time has already passed. Please choose a later time.';
  }
  if (ts > Date.now() + 180 * 864e5) return 'Please choose a date within the next 6 months.';
  return null;
}
const PHONE = /^\+?\d[\d\s-]{6,17}$/;
// A phone number as people type it (spaces, dashes, dots, brackets, Nepali digits) made plain; public/js/app.js does the same.
const plainPhone = (p) => String(p || '').replace(/[०-९]/g, (c) => c.charCodeAt(0) - 0x966).replace(/[\s().\-\/\u2010-\u2015\u200b-\u200f\u202a-\u202e]/g, '');
// Straight-line distance in km between two map points (for the delivery area).
// Version 2.0.1 (owner, 2 Dec 2026): delivery costs Rs 150 up to 9 km from the cafe and Rs 250 further (9 km: owner, 23 Dec).
// payment.deliveryFee (near), payment.farFee and payment.farKm (Admin > Payment QR codes and delivery). The distance is
// the straight line from the cafe to the customer's map pin; without a pin the near fee applies (staff can call).
// 4 Dec 2026 (owner: "calculate its distance and add delivery charge accordingly"): `roadKm` = the length of the
// closest road route (server/routes.js) decides the fee when it is known; the straight line only when no route came.
function deliveryFeeFor(c, location, roadKm) {
  const p = (c && c.payment) || {};
  const near = Number(p.deliveryFee) || 0;
  const farKm = Number(p.farKm) || 0;
  const far = Number(p.farFee) || 0;
  if (!location || !(farKm > 0) || !(far > 0)) return near;
  const km = Number(roadKm) > 0 ? Number(roadKm) : distanceKm(location, (c && c.delivery) || {});
  return Number.isFinite(km) && km > farKm ? far : near;
}
// The closest road route from the cafe to a pin, kept short for the order ({ km, min, poly, mode }), or null.
async function routeTo(c, location) {
  const d = (c && c.delivery) || {};
  if (!location || !Number(d.lat) || !Number(d.lng)) return null;
  const r = await roadRoute({ lat: Number(d.lat), lng: Number(d.lng) }, location);
  return r ? { km: r.km, min: r.min, poly: String(r.poly || '').slice(0, 20000), mode: r.mode, src: r.src || '' } : null;
}
// What a pin costs, for the checkout (website, customers' app) and Billing before the order is placed.
app.get('/api/delivery/quote', limit('quote', 240, 15 * 60e3), async (req, res) => {
  const c = content.get();
  const lat = Number(req.query.lat); const lng = Number(req.query.lng);
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng))) return bad(res, 'Choose a spot on the map first.');
  const location = { lat, lng };
  const area = c.delivery || {};
  const flat = distanceKm(location, area);
  const r = await routeTo(c, location);
  const km = r ? r.km : Math.round(flat * 10) / 10;
  res.set('Cache-Control', 'no-store');
  res.json({ km, road: Boolean(r), src: r ? r.src || '' : '', min: r ? r.min : null, mode: r ? r.mode : null, poly: r ? r.poly : '', fee: deliveryFeeFor(c, location, r && r.km), out: Number(area.radiusKm) > 0 && Number.isFinite(flat) && flat > Number(area.radiusKm) });
});
function distanceKm(a, b) {
  if (!a || !b || !Number(b.lat) || !Number(b.lng)) return NaN;
  const r = (d) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat);
  const dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/* Version 25: one order, one time. The phone sends its own id (`once`) with an order or a booking and the same id when
 * it sends again because no answer came; the second one gets the answer of the first instead of a second order. */
const ONCE = /^[a-z0-9]{12,40}$/i;
const placing = new Map();
const onceOnly = (store, answer) => async (req, res, next) => {
  const once = String((req.body || {}).once || '');
  if (!ONCE.test(once)) return next();
  if (placing.has(once)) await placing.get(once);
  const have = store.get().slice(0, 400).find((o) => o.once === once);
  if (have) return res.json(Object.assign(answer(have), { again: true }));
  let free;
  placing.set(once, new Promise((r) => { free = r; }));
  const done = () => { placing.delete(once); free(); };
  res.on('finish', done); res.on('close', done);
  return next();
};
const onceOf = (b) => (ONCE.test(String(b.once || '')) ? { once: String(b.once) } : {});
const orderAnswer = (o) => ({ ok: true, id: o.id, key: o.key, total: o.total, points: o.points || null, welcome: (o.referral && o.referral.welcome) || 0, wheel: o.wheel || null, text: orderText(o) });

// Many guests share the cafe Wi-Fi (one address), so the order limits are generous.
app.post('/api/orders', limit('order', 80, 15 * 60e3), json, onceOnly(orders, orderAnswer), async (req, res) => {
  const b = req.body || {};
  const c = content.get();
  const type = TYPE_LABEL[b.type] ? b.type : 'dinein';
  const name = str(b.name, 80);
  const phone = str(plainPhone(b.phone), 20);
  // 13 Dec 2026 (owner): every online order leaves a phone number, at the cafe too (an order came in with no contact).
  if (!PHONE.test(phone)) return bad(res, 'Please enter your phone number so we can reach you.');
  // 13 Dec 2026 (owner): the ways of ordering switched off in admin are refused, except a table-QR guest ordering
  // to their table and a whole cake picked up.
  const ways = orderWays(c);
  const isCakeOrder = Array.isArray(b.lines) && b.lines.slice(0, 60).some((l) => { const f = l && findPrice(str(l.itemId, 120), str(l.label, 60)); return Boolean(f && f.price.whole); });
  if (!ways[type] && !(type === 'dinein' && b.fromTable) && !(type === 'pickup' && isCakeOrder)) return bad(res, type === 'delivery' ? 'Delivery is not available right now.' : `${TYPE_LABEL[type]} orders are not taken online right now. Please choose another way.`);
  if (phone && !PHONE.test(phone)) return bad(res, 'That phone number does not look right. Please check it.');
  if (type === 'delivery' && TEAM && TEAM.deliveryOff()) return bad(res, TEAM.OFF_TEXT);
  const address = type === 'delivery' ? str(b.address, 300) : '';
  // The delivery spot chosen on the map (version 12). Deliveries are inside the delivery area only.
  let location = null;
  if (type === 'delivery' && b.location && typeof b.location === 'object') {
    const lat = Number(b.location.lat);
    const lng = Number(b.location.lng);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng)) {
      location = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, acc: Math.round(Number(b.location.acc) || 0) };
      const area = c.delivery || {};
      const km = distanceKm(location, area);
      if (Number(area.radiusKm) > 0 && Number.isFinite(km) && km > Number(area.radiusKm)) return bad(res, `That spot is ${km.toFixed(1)} km from us. We deliver inside Hetauda only (up to ${area.radiusKm} km). Please move the pin${ways.pickup || isCakeOrder ? ', or choose Pickup' : `, or call us on ${c.brand.phone}`}.`);
    }
  }

  // 4 Dec 2026 sweep: a delivery needs somewhere to go (the checkout asks for it; the server now refuses without).
  if (type === 'delivery' && !address && !location) return bad(res, 'Please write your delivery address, or pin it on the map. One of the two is needed.');
  if (!Array.isArray(b.lines) || !b.lines.length || b.lines.length > 60) return bad(res, 'Your cart is empty.');
  const lines = [];
  let hasWhole = false;
  let extraNotice = 0;
  const timed = [];
  const changedMsg = 'Something in your cart has changed. Please refresh the page and add it again.';
  for (const l of b.lines) {
    const found = findPrice(str(l.itemId, 120), str(l.label, 60));
    const qty = Math.round(Number(l.qty));
    if (!found || !(qty >= 1 && qty <= 50)) return bad(res, changedMsg);
    if (found.item.available === false || !(Number(found.price.price) > 0)) return bad(res, `${found.item.name} is not available right now. Please remove it from your cart.`);
    const whole = Boolean(found.price.whole);
    if (whole) hasWhole = true;
    // Extras and cake choices are priced here, never by the browser.
    const asked = Array.isArray(l.extras) ? [...new Set(l.extras.map((x) => str(x, 60)).filter(Boolean))].slice(0, 12) : [];
    const allowed = whole ? cakeOptions() : extrasFor(found.group, found.item.name, found.price.label || '');
    const picked = [];
    let add = 0;
    for (const id of asked) {
      const o = allowed.find((x) => x.id === id);
      if (!o) {
        const any = !whole && (content.get().extras || {}).groups && ((content.get().extras.groups || []).flatMap((g) => g.options || [])).find((x) => x.id === id);
        return bad(res, any ? `${any.name} is not available with ${found.item.name}${found.price.label ? ` (${found.price.label})` : ''}. Please remove it and try again.` : changedMsg);
      }
      const cost = Math.max(0, Number(o.price) || 0) * (whole && o.perPound ? pounds(found.price.label) : 1);
      add += Math.round(cost);
      picked.push(o.name);
      if (whole) extraNotice = Math.max(extraNotice, Number(o.notice) || 0);
    }
    // Add-ons for each whole cake, by number: { id: how many }.
    const addons = {};
    if (whole && l.addons && typeof l.addons === 'object' && !Array.isArray(l.addons)) {
      for (const [id, n] of Object.entries(l.addons).slice(0, 20)) {
        const k = Math.round(Number(n));
        if (!(k >= 1)) continue;
        const o = cakeAddons().find((x) => x.id === id);
        if (!o || k > 20) return bad(res, changedMsg);
        add += Math.round(Number(o.price) * k);
        picked.push(k > 1 ? `${o.name} × ${k}` : o.name);
        addons[o.id] = k;
      }
    }
    if (found.hours) timed.push({ name: found.item.name, ...found.hours });
    lines.push({ itemId: found.item.id, name: found.item.name, label: found.price.label || '', extras: picked, extraIds: asked, ...(Object.keys(addons).length ? { addons } : {}), price: Number(found.price.price) + add, qty, whole });
  }

  let schedule = null;
  const servedAt = (time) => {
    for (const t of timed) {
      if ((t.from && time < t.from) || (t.to && time > t.to)) {
        return `${t.name} is served ${t.from && t.to ? `from ${t12(t.from)} to ${t12(t.to)}` : t.from ? `after ${t12(t.from)}` : `until ${t12(t.to)}`}. Please remove it or choose another time.`;
      }
    }
    return '';
  };
  if (b.when === 'later' || hasWhole) {
    const date = str(b.date, 10);
    const time = str(b.time, 5);
    const err = checkSchedule(date, time, hasWhole ? Math.max(Number(c.cake.noticeHours) || 0, extraNotice) : 0) || servedAt(time);
    if (err) return bad(res, err);
    schedule = { date, time, bs: str(b.dateBs, 40) };
    const shut = closedFor(date);
    if (shut) return bad(res, `${shut} Please choose a later date.`);
  } else {
    const shut = closedFor('');
    if (shut) return bad(res, closedNotice().allowLater ? `${shut} You can still order for a later day: choose "Later".` : shut);
    const now = nepalTime();
    if (now < c.brand.open || now > c.brand.close) return bad(res, `We are closed right now (open ${c.brand.hoursText}). Choose "Later" to schedule your order.`);
    const off = servedAt(now);
    if (off) return bad(res, off);
  }

  // Paying online is optional. Without it the order is "pay later" (at the counter or on delivery).
  let method = str(b.method, 20);
  // Fonepay checkout (dynamic QR with the amount, checked with Fonepay): `fonepayapi`. Off, or not set up: pay later.
  const fpAsked = method === 'fonepayapi' && FP && FP.customerOn(req);
  if (method === 'fonepayapi') method = fpAsked ? 'fonepay' : 'later';
  // Cash on delivery (version 12) is for deliveries; the guest can ask us to bring change for one note.
  const cod = method === 'cod' && type === 'delivery' && ((c.features || {}).cod !== false);
  if (!cod && !fpAsked && (!['esewa', 'fonepay'].includes(method) || !c.payment[method] || c.payment[method].enabled === false)) method = 'later';
  const change = cod && [500, 1000].includes(Number(b.change)) ? Number(b.change) : 0;
  // Staff call the guest to confirm every online payment, so paying now needs a phone number.
  if (method !== 'later' && !PHONE.test(phone)) return bad(res, 'Please enter your phone number: we call you to confirm the payment.');
  const proof = method !== 'later' && proofExists(str(b.proof, 40)) ? str(b.proof, 40) : '';
  const txn = method !== 'later' ? str(b.txn, 60) : '';
  const refPhoto = hasWhole && proofExists(str(b.refPhoto, 40)) ? str(b.refPhoto, 40) : '';

  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const route = type === 'delivery' ? await routeTo(c, location) : null;
  const deliveryFee = type === 'delivery' ? deliveryFeeFor(c, location, route && route.km) : 0;
  const order = {
    id: newCode(hasWhole ? 'CAKE' : 'PM'),
    // A private key lets the customer's phone app follow this order's status.
    key: crypto.randomBytes(12).toString('hex'),
    source: str(b.source, 10) === 'app' ? 'app' : 'web',
    ...onceOf(b),
    ...(b.via === 'welcome' ? { via: 'welcome' } : {}), // came from the ad's page (/welcome)
    createdAt: new Date().toISOString(),
    status: 'pending',
    paid: false,
    log: [{ at: new Date().toISOString(), by: 'customer', what: 'Order placed' }],
    name, phone, type, address,
    tableNo: type === 'dinein' ? str(b.tableNo, 20) : '',
    lines, subtotal, deliveryFee, total: subtotal + deliveryFee,
    schedule,
    hasWhole,
    cakeMessage: hasWhole ? str(b.cakeMessage, 120) : '',
    occasion: hasWhole ? str(b.occasion, 80) : '',
    refPhoto,
    notes: str(b.notes, 500),
    payment: { method, proof, txn, ...(change ? { change } : {}) },
    ...(location ? { location } : {}),
    ...(route ? { route } : {}),
  };
  // Account and points (server/customers.js): links the order to a signed-in customer and takes points off.
  const pointsError = await CUST.onPlace(order, b, req);
  if (pointsError) return bad(res, pointsError);
  if (SPIN) SPIN.stamp(order);
  // Santa's wheel, rules "discount" (15 Dec 2026): the spin's % comes off before paying.
  if (SPIN) { const wheelError = await SPIN.applyToOrder(order, b); if (wheelError) return bad(res, wheelError); }
  // Fonepay checkout (9 Dec 2026): the order waits as a draft until Fonepay itself says the money arrived.
  if (fpAsked) {
    if (!(order.total >= 1)) { order.payment = { method: 'later', proof: '', txn: '' }; }
    else {
      try {
        const p = await FP.startDraft(order);
        p.lookAt = Date.now();
        audit('public', 'order-fonepay-started', `${order.id} ${p.ref}`);
        return res.json({ ok: true, pay: 'fonepay', id: order.id, key: order.key, total: order.total, points: order.points || null, welcome: (order.referral && order.referral.welcome) || 0, wheel: order.wheel || null, fonepay: await FP.withBanks(p, order.phone) });
      } catch (e) {
        console.error(`Fonepay start ${order.id}: ${e.message}`);
        return res.status(424).json({ error: 'Fonepay is not answering right now, so nothing was ordered or charged. Please choose another way to pay.', code: 'fonepay' }); // not 502: Cloudflare would replace the message
      }
    }
  }
  await commitOrder(order);
  res.json(orderAnswer(order));
});
// Saves a new website / app order and tells everyone (also used when a Fonepay draft is paid or switched to pay later).
async function commitOrder(order) {
  // Version 18: with a "cafe phone" chosen, it rings first; the other phones (and the rider) wait for it.
  if (ALERTS) ALERTS.stamp(order);
  await orders.set([order, ...orders.get()]);
  await CUST.afterPlace(order);
  if (SPIN) await SPIN.onCommit(order).catch((e) => console.error('Wheel:', e.message));
  if (BILLS) await BILLS.takeStock(order.lines.map((l) => ({ key: `${l.itemId}|${l.label || ''}`, qty: l.qty }))).catch(() => {});
  DELIV.onNewOrder(order);
  if (TEAM && !(order.ring && order.ring.driverHeld)) TEAM.onNewOrder(order).catch((e) => console.error('Driver not assigned:', e.message));
  audit('public', 'order-placed', order.id);
  if (order.via === 'welcome' && WELCOME) WELCOME.ordered();
  notify(`New order ${order.id}: Rs. ${order.total}${order.payment && order.payment.api ? ' (paid with Fonepay)' : ''}`, orderText(order));
}

/* Version 2.0.1 (owner, 3 Dec 2026): "staff should be able to select delivery location by typing and searching or via
 * pinning in map and start a delivery order, since some people call the cafe to make a delivery order. Such rides will
 * have a sharable link which will then be shared with the customer in any app, and he must be able to see the progress."
 * Billing's Delivery (phone / WhatsApp) sends its items here: a real delivery order, already acknowledged by the staff
 * member who took the call, that the rider gets like an online order. Prices come from the bill (staff are trusted,
 * like every bill); the delivery fee is the staff's choice (0 to 5,000). */
app.post('/api/desk/orders/phone', desk, json, async (req, res) => {
  const b = req.body || {};
  const c = content.get();
  const name = str(b.name, 80);
  const phone = str(plainPhone(b.phone), 20);
  if (!name) return bad(res, 'Please write the customer\'s name.');
  if (!PHONE.test(phone)) return bad(res, 'Please write the customer\'s phone number: the rider calls it.');
  if (TEAM && TEAM.deliveryOff()) return bad(res, 'Delivery is switched off right now (Admin or the rider is on leave). Switch it on first, or make it a takeaway.');
  const address = str(b.address, 300);
  let location = null;
  if (b.location && typeof b.location === 'object') {
    const lat = Number(b.location.lat); const lng = Number(b.location.lng);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng)) location = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, acc: 0 };
  }
  if (!address && !location) return bad(res, 'Please write the address or pin it on the map, so the rider can find it.');
  if (!Array.isArray(b.lines) || !b.lines.length || b.lines.length > 60) return bad(res, 'Add the items first.');
  const lines = [];
  for (const l of b.lines) {
    const qty = Math.round(Number(l.qty)); const price = Math.round(Number(l.price) * 100) / 100;
    if (!(qty >= 1 && qty <= 99) || !(price >= 0 && price <= 100000) || !str(l.name, 80)) return bad(res, 'One of the items is not right. Please check the list.');
    const key = str(l.key, 140);
    lines.push({ itemId: key.split('|')[0] || '', name: str(l.name, 80), label: str(l.label, 60), extras: [...(Array.isArray(l.extras) ? l.extras.map((x) => str(x, 60)).filter(Boolean) : []), ...(str(l.note, 120) ? [str(l.note, 120)] : [])].slice(0, 12), price, qty, whole: false, ...(key ? { key } : {}) });
  }
  const route = await routeTo(c, location);
  const feeAsked = b.fee === undefined || b.fee === null || b.fee === '' ? deliveryFeeFor(c, location, route && route.km) : Math.round(Number(b.fee) * 100) / 100;
  if (!(feeAsked >= 0 && feeAsked <= 5000)) return bad(res, 'The delivery fee must be between Rs 0 and Rs 5,000.');
  const paidBefore = b.pay === 'paid';
  const at = new Date().toISOString();
  // A discount is given on the bill (Billing), as for online orders.
  const subtotal = Math.round(lines.reduce((n, l) => n + l.price * l.qty, 0) * 100) / 100;
  const staffName = String((req.session && req.session.name) || 'Owner');
  const order = {
    id: newCode('PM'),
    key: crypto.randomBytes(12).toString('hex'),
    source: 'phone',
    createdAt: at,
    status: 'acknowledged',
    paid: paidBefore,
    log: [{ at, by: who(req), what: `Order taken by phone / WhatsApp (${staffName})` }, { at, by: who(req), what: 'Acknowledged' }, ...(paidBefore ? [{ at, by: who(req), what: 'Paid at the cafe before delivery' }] : [])],
    name, phone, type: 'delivery', address,
    tableNo: '', lines, subtotal, deliveryFee: feeAsked, total: Math.round((subtotal + feeAsked) * 100) / 100,
    schedule: null, hasWhole: false, cakeMessage: '', occasion: '', refPhoto: '',
    notes: str(b.notes, 500),
    payment: paidBefore ? { method: 'fonepay', proof: '', txn: 'Paid at the cafe' } : { method: 'cod', proof: '', txn: '', ...([500, 1000].includes(Number(b.change)) ? { change: Number(b.change) } : {}) },
    takenBy: staffName,
    ack: { by: who(req), name: staffName.split(' ')[0], at },
    ...(location ? { location } : {}),
    ...(route ? { route } : {}),
  };
  await orders.set([order, ...orders.get()]);
  // The items leave the stock now (as for an online order); the bill made for this order later does not take them again.
  if (BILLS) await BILLS.takeStock(lines.filter((l) => l.key).map((l) => ({ key: l.key, qty: l.qty }))).catch(() => {});
  // The rider is told and asked for his time to the cafe; the counter phones do not ring (staff made it themselves).
  if (TEAM) TEAM.onNewOrder(order).catch((e) => console.error('Driver not assigned:', e.message));
  audit(who(req), 'phone-order', order.id);
  res.json({ ok: true, id: order.id, key: order.key, total: order.total, link: trackLink(order) });
});
// The link the customer gets (WhatsApp, Viber, SMS...): opens the website on this order with its live steps and the rider.
const SITE_URL = () => String(process.env.PUBLIC_URL || 'https://pickmecafe.com.np').replace(/\/$/, '');
const trackLink = (o) => `${SITE_URL()}/t/${encodeURIComponent(o.id)}/${o.key}`;
app.get('/t/:id/:key', (req, res) => {
  const o = orders.get().find((x) => x.id === req.params.id);
  if (!o || !sameKey(o.key, str(req.params.key, 40))) return res.redirect(302, '/');
  res.redirect(302, `/?track=${encodeURIComponent(o.id)}&k=${encodeURIComponent(o.key)}`);
});
/* A friend's referral link (14 Dec 2026): https://pickmecafe.com.np/r/PMXXXXX. Chat apps and Instagram read this page's
 * own title, text and photo for the preview (the offer and the code), then the page goes on to /?ref=CODE, which keeps
 * the code for the sign-up form. The customers' app shares this plain https link (on iPhone the link alone, which every
 * app accepts; Instagram refuses a share that also carries text). The code is not checked here: the page says nothing
 * about whether it exists. */
app.get('/r/:code', (req, res) => {
  const code = String(req.params.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  if (!code) return res.redirect(302, '/');
  const c = content.get();
  const base = SITE_URL();
  const R = c.referral || {};
  const off = Number(R.welcome) > 0 ? `Rs ${Number(R.welcome)} off` : 'A treat on';
  const title = `${off} your first order at ${c.brand.name}`;
  const description = `Use my code ${code} at ${c.brand.name}, Hetauda. Coffee, cheesecake, mocktails and ice cream. Order on the website or the app.`;
  const image = absUrl(base, (c.seo || {}).image || c.hero.image);
  const to = `/?ref=${encodeURIComponent(code)}`;
  res.set('Cache-Control', 'public, max-age=300');
  res.type('html').send(`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${attr(title)}</title>
<meta name="description" content="${attr(description)}">
<meta name="robots" content="noindex">
<link rel="canonical" href="${attr(base + '/')}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${attr(c.brand.name)}">
<meta property="og:title" content="${attr(title)}">
<meta property="og:description" content="${attr(description)}">
<meta property="og:url" content="${attr(`${base}/r/${code}`)}">
${image ? `<meta property="og:image" content="${attr(image)}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0; url=${attr(to)}">
<style>body{font-family:system-ui,sans-serif;background:#FBF6EE;color:#3b2f22;text-align:center;padding:48px 20px}a{color:#8B6A2E}</style>
</head><body><p>${attr(title)}</p><p><a href="${attr(to)}">Open Pick Me Cafe</a></p>
<script>location.replace(${JSON.stringify(to)})</script></body></html>`);
});
// Staff: the tracking link of any delivery order (also online ones), to share with the customer.
app.get('/api/desk/orders/:id/link', desk, (req, res) => {
  const o = orders.get().find((x) => x.id === req.params.id);
  if (!o) return res.sendStatus(404);
  res.json({ link: trackLink(o), phone: o.phone || '', name: o.name || '', text: `Hello${o.name ? ` ${o.name.split(' ')[0]}` : ''}, this is Pick Me Cafe. Follow your order ${o.id} here: ${trackLink(o)}` });
});

/* Version 2.0.1: a free place search (OpenStreetMap's Nominatim) for when the Google map is not set up. Nepal only,
 * places near the cafe first; answers are kept for a day (Nominatim asks for few requests and a named app). */
const geoCache = new Map();
app.get('/api/geo/search', limit('geo', 120, 15 * 60e3), async (req, res) => {
  const q = str(req.query.q, 120).trim();
  if (q.length < 3) return res.json({ results: [] });
  const k = q.toLowerCase();
  const hit = geoCache.get(k);
  if (hit && Date.now() - hit.at < 864e5) return res.json({ results: hit.results });
  const a = content.get().delivery || {};
  const lat = Number(a.lat) || 27.4287; const lng = Number(a.lng) || 85.0322; const d = 0.12;
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&countrycodes=np&accept-language=en&viewbox=${lng - d},${lat + d},${lng + d},${lat - d}&bounded=0&q=${encodeURIComponent(q)}`;
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'PickMeCafe/2.0 (+https://pickmecafe.com.np)' }, signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error(`search ${r.status}`);
    const rows = await r.json();
    const results = (Array.isArray(rows) ? rows : []).map((x) => ({ name: String(x.display_name || '').split(',').slice(0, 3).join(','), full: String(x.display_name || ''), lat: Number(x.lat), lng: Number(x.lon), km: Math.round(distanceKm({ lat: Number(x.lat), lng: Number(x.lon) }, { lat, lng }) * 10) / 10 }))
      .filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lng)).sort((p, q2) => p.km - q2.km);
    geoCache.set(k, { at: Date.now(), results });
    if (geoCache.size > 500) geoCache.delete(geoCache.keys().next().value);
    res.json({ results });
  } catch (e) {
    res.status(424).json({ error: 'The place search is not answering. Move the map to the spot instead.', results: [] });
  }
});

/* public: order and booking status, for the phone app (needs the private key given when it was placed) */
const sameKey = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && a.length > 0
  && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
// A guest can cancel their own order in the first minute, while the counter has not touched it yet. After that the guest
// calls the cafe and staff cancel it at the counter (28 Nov 2026).
const CANCEL_SECONDS = 60;
function cancelLeft(o) {
  if (!o || o.status !== 'pending' || o.billNo || o.paid) return 0;
  const pay = o.payment || {};
  if ((pay.method === 'esewa' || pay.method === 'fonepay') && (pay.proof || pay.txn)) return 0;
  const left = CANCEL_SECONDS - Math.floor((Date.now() - Date.parse(o.createdAt)) / 1000);
  return left > 0 ? left : 0;
}
app.post('/api/orders/:id/cancel', limit('cancel', 60, 15 * 60e3), json, async (req, res) => {
  const list = orders.get();
  const o = list.find((x) => x.id === req.params.id);
  if (!o || !sameKey(o.key, str((req.body || {}).key || req.query.key, 40))) return res.status(404).json({ error: 'We could not find that order.' });
  if (o.status === 'cancelled') return res.json({ ok: true, status: 'cancelled' });
  // 3 seconds of grace for a slow phone connection.
  if (!cancelLeft(Object.assign({}, o, { createdAt: new Date(Date.parse(o.createdAt) + 3000).toISOString() }))) {
    const started = o.status !== 'pending' && o.status !== 'cancelled';
    return res.status(409).json({ code: 'late', error: started ? 'The cafe has already started your order. Please call us and our staff will help.' : 'The 1 minute to cancel by yourself is over. Please call the cafe and our staff will cancel it.' });
  }
  const before = o.status;
  o.status = 'cancelled';
  o.cancelledBy = 'customer';
  o.updatedAt = new Date().toISOString();
  o.updatedBy = 'customer';
  o.log = Array.isArray(o.log) ? o.log : [];
  o.log.push({ at: o.updatedAt, by: 'customer', what: 'Cancelled by customer (within 1 minute)' });
  await CUST.onStatus(o, before, 'customer');
  await orders.set(orders.get());
  if (BILLS) await BILLS.returnStock((o.lines || []).map((l) => ({ key: `${l.itemId}|${l.label || ''}`, qty: l.qty }))).catch(() => {});
  DELIV.onCustomerCancel(o);
  audit('public', 'order-cancelled-by-customer', o.id);
  notify(`Order ${o.id} CANCELLED by the customer`, `Order ${o.id} (Rs. ${o.total}) was cancelled by the customer within a minute. Do not make it.`);
  res.json({ ok: true, status: 'cancelled' });
});
app.get('/api/orders/:id/status', limit('status', 600, 15 * 60e3), (req, res) => {
  const o = orders.get().find((x) => x.id === req.params.id);
  if (!o || !sameKey(o.key, str(req.query.key, 40))) return res.status(404).json({ error: 'We could not find that order.' });
  const last = (o.log || [])[(o.log || []).length - 1];
  res.json({
    ...(TEAM ? TEAM.statusExtra(o) : {}),
    ...(SPIN && SPIN.brief(o) ? { spin: SPIN.brief(o) } : {}),
    id: o.id, status: o.status, paid: Boolean(o.paid), type: o.type, total: o.total, createdAt: o.createdAt, cancelLeft: cancelLeft(o), cancelledBy: o.cancelledBy || '',
    updatedAt: last ? last.at : o.createdAt, schedule: o.schedule, hasWhole: Boolean(o.hasWhole), tableNo: o.tableNo || '',
    points: o.points ? { used: o.points.used || 0, asked: o.points.asked || 0, approved: o.points.approved } : null, pointsEarned: o.pointsEarned || 0,
    payment: { method: o.payment.method, change: o.payment.change || 0 }, delivery: TEAM ? TEAM.trackExtra(o, DELIV.trackFor(o)) : DELIV.trackFor(o),
    subtotal: o.subtotal, deliveryFee: o.deliveryFee || 0, welcome: (o.referral && o.referral.welcome) || 0,
    lines: (o.lines || []).map((l) => ({ itemId: l.itemId, name: l.name, label: l.label, qty: l.qty, price: l.price, extras: l.extras || [], extraIds: l.extraIds || [], whole: Boolean(l.whole) })),
  });
});
app.get('/api/bookings/:id/status', limit('status', 600, 15 * 60e3), (req, res) => {
  const b = bookings.get().find((x) => x.id === req.params.id);
  if (!b || !sameKey(b.key, str(req.query.key, 40))) return res.status(404).json({ error: 'We could not find that booking.' });
  const last = (b.log || [])[(b.log || []).length - 1];
  res.json({ id: b.id, status: b.status, people: b.people, date: b.date, time: b.time, bs: b.bs, updatedAt: last ? last.at : b.createdAt });
});

/* public: table bookings */
// Build of 9 Dec 2026 (owner: "there is no place to see future bookings and future delivery in app"): everything
// that is coming, by day: table bookings, online orders for a later time (deliveries, pickups, cake pre-orders) and
// counter orders for later (takeaway for later). Staff and the owner see all; the rider sees only deliveries.
app.get('/api/team/coming-up', allow('admin', 'staff', 'driver'), (req, res) => {
  const rider = req.session.role === 'driver';
  const t0 = Date.now() - 30 * 60e3; // still shown for half an hour after its time
  const at = (d, tm) => Date.parse(`${d}T${tm || '00:00'}:00+05:45`) || 0;
  const rows = [];
  for (const o of orders.get().slice(0, 600)) {
    if (!o.schedule || !o.schedule.date || ['done', 'cancelled'].includes(o.status)) continue;
    if (rider && o.type !== 'delivery') continue;
    const when = at(o.schedule.date, o.schedule.time);
    if (when < t0) continue;
    const cake = Boolean(o.hasWhole);
    rows.push({ kind: 'order', id: o.id, at: when, date: o.schedule.date, time: o.schedule.time, bs: o.schedule.bs || '', type: o.type, cake,
      name: o.name || '', phone: rider && o.type !== 'delivery' ? '' : (o.phone || ''), address: o.type === 'delivery' ? (o.address || '') : '',
      what: (o.lines || o.items || []).map((l) => `${l.qty}× ${l.name}${l.label ? ` (${l.label})` : ''}`).join(', ').slice(0, 300),
      total: o.total || 0, paid: Boolean(o.paid), status: o.status, note: [o.cakeMessage && `On the cake: ${o.cakeMessage}`, o.occasion, o.notes].filter(Boolean).join(' · ').slice(0, 300) });
  }
  if (!rider) {
    for (const b of bookings.get().slice(0, 600)) {
      if (!b.date || ['declined', 'done', 'cancelled'].includes(b.status)) continue;
      const when = at(b.date, b.time);
      if (when < t0) continue;
      rows.push({ kind: 'booking', id: b.id, at: when, date: b.date, time: b.time, bs: b.bs || '', type: 'table', name: b.name, phone: b.phone,
        what: `Table for ${b.people}${b.seating ? ` · ${b.seating}` : ''}${b.cakeName ? ` · cake: ${b.cakeName}` : ''}`.slice(0, 300),
        note: [b.food, b.decoration, b.remarks].filter(Boolean).join(' · ').slice(0, 300), status: b.status, people: b.people });
    }
    for (const tab of (BILLS ? BILLS.tabs.get() : [])) {
      if (!tab.schedule || !tab.schedule.date || tab.collected) continue;
      const when = at(tab.schedule.date, tab.schedule.time);
      if (when < t0) continue;
      const total = (tab.lines || []).reduce((n, l) => n + (Number(l.price) || 0) * (Number(l.qty) || 0), 0);
      rows.push({ kind: 'tab', id: tab.id, at: when, date: tab.schedule.date, time: tab.schedule.time, type: tab.kind === 'delivery' ? 'delivery' : 'pickup',
        name: tab.name || tab.title || '', phone: tab.phone || '', what: (tab.lines || []).map((l) => `${l.qty}× ${l.name}`).join(', ').slice(0, 300),
        total, paid: Boolean(tab.paid), status: 'counter', by: tab.byName || '' });
    }
  }
  rows.sort((a, b) => a.at - b.at);
  res.json({ now: new Date().toISOString(), today: new Date(Date.now() + NP_OFFSET).toISOString().slice(0, 10), rows: rows.slice(0, 200).map((r) => Object.assign(r, { at: new Date(r.at).toISOString() })) });
});
// 28 Dec 2026: a booking the owner writes in on her iPad (source 'ipad') says so, and starts as confirmed when it is agreed with the guest.
app.post('/api/bookings', limit('booking', 30, 15 * 60e3), json, onceOnly(bookings, (k) => ({ ok: true, id: k.id, key: k.key, text: bookingText(k) })), async (req, res) => {
  const b = req.body || {};
  const c = content.get();
  const name = str(b.name, 80);
  const phone = str(plainPhone(b.phone), 20);
  const people = Math.round(Number(b.people)) || 2;
  if (!phone) return bad(res, 'Please enter your phone number so we can confirm your table.');
  if (!PHONE.test(phone)) return bad(res, 'That phone number does not look right. Please check it.');
  const max = Number(c.booking.maxPeople) || 30;
  if (!(people >= 1 && people <= max)) return bad(res, `Please enter the number of people (1 to ${max}).`);
  const date = str(b.date, 10);
  const time = str(b.time, 5);
  const err = checkSchedule(date, time, 0);
  if (err) return bad(res, err);
  const shut = closedFor(date);
  if (shut) return bad(res, `${shut} Please choose another day.`);
  const ses = b.source === 'ipad' ? readSession(req) : null;
  const own = Boolean(ses && ses.role === 'admin');
  if (own) req.session = ses;
  const by = own ? who(req) : 'customer';
  const booking = {
    id: newCode('TBL'),
    ...onceOf(b),
    key: crypto.randomBytes(12).toString('hex'),
    source: own ? 'ipad' : str(b.source, 10) === 'app' ? 'app' : 'web',
    createdAt: new Date().toISOString(),
    status: own && b.agreed === true ? 'confirmed' : 'pending',
    log: [{ at: new Date().toISOString(), by, what: own ? 'Booking written in' : 'Booking requested' }],
    name, phone, people, date, time,
    bs: str(b.dateBs, 40),
    seating: str(b.seating, 60),
    food: str(b.food, 600),
    cakeName: str(b.cakeName, 120),
    decoration: str(b.decoration, 600),
    remarks: str(b.remarks, 600),
  };
  await bookings.set([booking, ...bookings.get()]);
  audit(own ? by : 'public', 'table-booked', booking.id);
  if (!own) {
    const day = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
    tellOwners('booking', booking.id, `New table booking: ${name}, ${people} ${people === 1 ? 'person' : 'people'}`, [`${day.replace(',', '')}, ${t12(time)}`, booking.seating, booking.remarks].filter(Boolean).join('. '));
    notify(`New table booking ${booking.id}`, bookingText(booking));
  }
  res.json({ ok: true, id: booking.id, key: booking.key, text: bookingText(booking) });
});

// 28 Dec 2026 (owner's iPad): another day, time or number of people on the SAME booking, so the guest's own number, link and
// Pick Me app go on and show the new time. `agreed` says whether the guest already knows (confirmed) or not (to confirm).
app.patch('/api/admin/bookings/:id', admin, json, async (req, res) => {
  const b = req.body || {};
  const old = bookings.get().find((x) => x.id === req.params.id);
  if (!old) return res.status(404).json({ error: 'This booking is not in the list any more. It may have been deleted.' });
  if (['done', 'declined'].includes(old.status)) return res.status(409).json({ error: `${bookingMoved(old)} Book the guest again instead.`, code: 'moved' });
  // `seen` = the state of the booking she started from: somebody else's newer change is not written over without a word.
  if (typeof b.seen === 'string' && b.seen !== (old.updatedAt || '')) return res.status(409).json({ error: `Meanwhile this booking was changed${byPerson(old.updatedBy)}: ${old.people} people, ${old.bs || old.date}, ${t12(old.time)}. Save once more to use what stands here instead.`, code: 'newer', seen: old.updatedAt || '' });
  const name = str(b.name, 80); const phone = str(plainPhone(b.phone), 20); const people = Math.round(Number(b.people));
  const max = Math.max(Number(content.get().booking.maxPeople) || 30, Number(old.people) || 0);
  if (!PHONE.test(phone)) return bad(res, 'That phone number does not look right. Please check it.');
  if (!(people >= 1 && people <= max)) return bad(res, `Please enter the number of people (1 to ${max}).`);
  const date = str(b.date, 10); const time = str(b.time, 5);
  const moved = date !== old.date || time !== old.time;
  if (moved) {
    const err = checkSchedule(date, time, 0);
    if (err) return bad(res, err);
    const shut = closedFor(date);
    if (shut) return bad(res, `${shut} Please choose another day.`);
  }
  const said = [moved && `${old.bs || old.date}, ${t12(old.time)} to ${str(b.dateBs, 40) || date}, ${t12(time)}`, people !== old.people && `${old.people} to ${people} people`].filter(Boolean).join('; ');
  Object.assign(old, { name, phone, people, date, time, ...(moved ? { bs: str(b.dateBs, 40) } : {}) });
  for (const [k, n] of [['seating', 60], ['food', 600], ['cakeName', 120], ['decoration', 600], ['remarks', 600]]) if (b[k] !== undefined) old[k] = str(b[k], n);
  if (typeof b.agreed === 'boolean' && old.status !== 'seated') old.status = b.agreed ? 'confirmed' : 'pending';
  old.updatedAt = new Date().toISOString(); old.updatedBy = who(req);
  old.log = [...(Array.isArray(old.log) ? old.log : []), { at: old.updatedAt, by: who(req), what: `Booking changed${said ? `: ${said}` : ''}` }];
  await bookings.set(bookings.get());
  audit(who(req), 'bookings-changed', old.id);
  res.json(old);
});

/* login: owner (password only) or staff (login ID + password) */
app.post('/api/auth/login', json, async (req, res) => {
  if (loginBlocked(req)) return res.status(429).json({ error: 'Too many wrong passwords. Please wait 15 minutes.' });
  const remember = Boolean(req.body.remember);
  const username = str(req.body.username, 40).toLowerCase();
  const a = auth.get();
  if (username) {
    const st = a.staff.find((x) => x.username === username);
    const ow = !st && (a.owners || []).find((x) => x.username === username && x.active !== false);
    if (ow && checkHash(ow, req.body.password)) {
      ow.lastLoginAt = new Date().toISOString();
      await auth.set(a);
      audit(`owner:${ow.username}`, 'login');
      const token = issue('admin', req.body.app ? 'app' : remember, null, ow);
      setCookie(req, res, token, remember);
      return res.json({ ok: true, role: 'admin', name: ow.name, second: true, ...(req.body.app ? { token } : {}) });
    }
    if (!st || !st.active || !checkHash(st, req.body.password)) {
      loginFailed(req);
      audit('staff:' + username.replace(/[^a-z0-9._-]/g, '?'), 'login-failed');
      return res.status(401).json({ error: 'Wrong login ID or password.' });
    }
    st.lastLoginAt = new Date().toISOString();
    await auth.set(a);
    const role = st.role === 'driver' ? 'driver' : 'staff';
    audit(`${role}:${st.username}`, 'login');
    const token = issue('staff', req.body.app ? 'app' : remember, st);
    setCookie(req, res, token, remember);
    return res.json({ ok: true, role, name: st.name, ...(req.body.app ? { token } : {}) });
  }
  if (!checkHash(a, req.body.password)) {
    loginFailed(req);
    audit('owner', 'login-failed');
    return res.status(401).json({ error: 'Wrong password.' });
  }
  audit('owner', 'login');
  const token = issue('admin', remember || Boolean(req.body.app));
  setCookie(req, res, token, remember);
  res.json({ ok: true, role: 'admin', name: 'Owner', ...(req.body.app ? { token } : {}) });
});
// The staff app shows the website's own pages (billing, counter tools, the owner's admin) inside itself. It opens them
// through this address with its login in the X-PM-Auth header; the page then has the same login as a cookie.
app.get('/api/auth/hand', (req, res) => {
  const raw = String(req.headers['x-pm-auth'] || '');
  const next = String(req.query.next || '/');
  res.set('Cache-Control', 'no-store');
  if (!/^\/(?!\/)[\w\-./?=&%#:+,~ |]*$/.test(next)) return res.sendStatus(400);
  const s = raw ? readSession(req) : null;
  if (s) setCookie(req, res, raw, true);
  res.redirect(302, next);
});
app.post('/api/auth/logout', (req, res) => { setCookie(req, res, '', false); res.json({ ok: true }); });
app.get('/api/auth/me', (req, res) => {
  const s = readSession(req);
  res.json({
    role: s ? s.role : null,
    name: s ? s.name : '',
    second: Boolean(s && s.owner),
    photo: s && CAFE ? CAFE.photoOf(s) : '',
    cafe: content.get().brand.name,
    email: Boolean(process.env.RESEND_API_KEY && process.env.NOTIFY_EMAIL),
    whatsapp: Boolean(process.env.CALLMEBOT_APIKEY && process.env.NOTIFY_WHATSAPP),
    // Build of 9 Dec 2026: the login that rings first (the cafe phone) keeps the app running by default.
    ringsFirst: Boolean(s && BILLS && String((BILLS.SETUP().firstRing || {}).staffId || '') === (s.staff ? s.staff.id : 'owner')),
  });
});

/* owner: content and uploads */
// Stock counts and recipes hang on "<item id>|<size name>". A size that got a new name in the same place keeps them.
function renamedSizes(old, next) {
  const rows = (c) => new Map(((c.menu || {}).categories || []).flatMap((g) => g.items || []).map((i) => [i.id, (i.prices || []).map((p) => p.label || '')]));
  const was = rows(old); const out = [];
  for (const [id, now] of rows(next)) {
    const had = was.get(id);
    if (!had || had.length !== now.length) continue;
    now.forEach((label, i) => { if (label !== had[i] && !now.includes(had[i]) && !had.includes(label)) out.push([`${id}|${had[i]}`, `${id}|${label}`]); });
  }
  return out;
}
app.put('/api/admin/content', admin, json, async (req, res) => {
  const c = req.body;
  const ok = c && typeof c === 'object' && c.brand && c.theme && Array.isArray(c.sections)
    && c.menu && Array.isArray(c.menu.categories) && c.payment && c.cake && c.booking;
  if (!ok) return bad(res, 'That content is not complete, so it was not saved.');
  const current = content.get();
  // Two devices editing at once: refuse to overwrite a newer save unless asked to.
  if (c._rev !== current._rev && req.query.force !== '1') {
    return res.status(409).json({ error: 'The website was saved from another device after you opened this editor.', rev: current._rev });
  }
  // A page that never saw the certificate list (staff, older editor) must not wipe it.
  if (current.school && Array.isArray(current.school.certificates) && !(c.school && Array.isArray(c.school.certificates))) {
    c.school = Object.assign({}, c.school || {}, { certificates: current.school.certificates });
  }
  // /api/content answers `sms` as true or false (is SMS switched on), never the owner's texts: keep the stored ones then.
  if (current.sms && (!c.sms || typeof c.sms !== 'object')) c.sms = current.sms;
  const next = fillDefaults(c, freshDefaults());
  delete next.soldOut;
  delete next.deliveryOff; delete next.tables; delete next.schoolHidden; delete next.ownerView;
  next.fixes = Object.assign({}, current.fixes, next.fixes);
  tidyEvents(next);
  ensurePrintMenu(next);
  const changes = describeChanges(current, next);
  if (!listHistory().length) await addHistory({ at: new Date().toISOString(), by: 'owner', note: 'Website before your first save', changes: [] }, current);
  if (content.get() !== current) return res.status(409).json({ error: 'The website was saved from another device after you opened this editor.', rev: content.get()._rev });
  next._rev = current._rev + 1;
  await content.set(next);
  const moved = renamedSizes(current, next);
  if (moved.length) { await BILLS.renameKeys(moved); if (OWNERAPP) await OWNERAPP.renameKeys(moved); }
  const note = str(req.query.note, 80);
  await addHistory({ at: new Date().toISOString(), by: 'owner', note, changes }, next);
  audit('owner', note ? `website-saved (${note})` : 'website-saved');
  await dropUnusedMomentFiles(next);
  res.json({ ok: true, rev: next._rev });
});
app.get('/api/admin/history', admin, (req, res) => {
  res.json(listHistory().map((f) => {
    try {
      const { id, at, by, note, changes } = JSON.parse(fs.readFileSync(path.join(HISTORY, f), 'utf8'));
      return { id, at, by, note, changes };
    } catch { return null; }
  }).filter(Boolean));
});
app.get('/api/admin/history/:id', admin, (req, res) => {
  if (!/^\d+-[a-f0-9]{6}$/.test(req.params.id)) return res.sendStatus(404);
  fs.readFile(path.join(HISTORY, `${req.params.id}.json`), 'utf8', (e, t) => {
    if (e) return res.sendStatus(404);
    res.json(JSON.parse(t).content);
  });
});
app.get('/api/admin/bin', admin, (req, res) => res.json(trash.get()));
app.post('/api/admin/bin/restore', admin, json, async (req, res) => {
  const entry = trash.get().find((t) => t.key === req.body.key);
  const stores = { orders, bookings, reviews, messages };
  if (!entry || !stores[entry.kind]) return res.sendStatus(404);
  const store = stores[entry.kind];
  if (!store.get().some((x) => x.id === entry.item.id)) {
    await store.set([entry.item, ...store.get()].sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt))));
  }
  await trash.set(trash.get().filter((t) => t.key !== entry.key));
  audit('owner', `${entry.kind}-restored`, entry.item.id);
  res.json({ ok: true });
});
// QR codes for the tables. Each one opens the menu with the table number filled in.
app.get('/api/admin/qr', admin, async (req, res) => {
  const text = str(req.query.text, 300);
  if (!/^https?:\/\//.test(text)) return res.sendStatus(400);
  res.set('Content-Type', 'image/svg+xml');
  res.send(await QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#2B2118', light: '#ffffff' } }));
});
app.post('/api/admin/upload', admin, rawImage, async (req, res) => {
  const ext = sniffImage(req.body, true);
  if (!ext) return bad(res, 'Please upload a PNG, JPG, WEBP, GIF or SVG image.');
  const file = `${crypto.randomBytes(10).toString('hex')}.${ext}`;
  await fs.promises.writeFile(path.join(UPLOADS, file), req.body);
  if (req.query.moment === '1') await noteMomentFile(file);
  res.json({ url: `/uploads/${file}` });
});
// Full-quality photos for guest albums (a photographer's photos can be large).
app.post('/api/admin/upload-full', admin, express.raw({ type: () => true, limit: '40mb' }), async (req, res) => {
  const ext = sniffImage(req.body, false);
  if (!ext) return bad(res, 'Please upload a PNG, JPG or WEBP photo.');
  const file = `${crypto.randomBytes(10).toString('hex')}.${ext}`;
  await fs.promises.writeFile(path.join(UPLOADS, file), req.body);
  await noteMomentFile(file);
  res.json({ url: `/uploads/${file}` });
});
// Album photos are deleted from disk once no saved album uses them (after "Delete album" and Save).
async function noteMomentFile(file) {
  const m = meta.get();
  m.momentFiles = (m.momentFiles || []).concat(file).slice(-5000);
  await meta.set(m);
}
async function dropUnusedMomentFiles(data) {
  const m = meta.get();
  const list = m.momentFiles || [];
  if (!list.length) return;
  const used = JSON.stringify(data);
  const gone = list.filter((file) => !used.includes(`/uploads/${file}`));
  for (const file of gone) await fs.promises.unlink(path.join(UPLOADS, file)).catch(() => {});
  // Read again: a guest may have sent a photo meanwhile.
  if (gone.length) { const now = meta.get(); now.momentFiles = (now.momentFiles || []).filter((file) => !gone.includes(file)); await meta.set(now); }
}
const albumLive = (a) => {
  const today = nepalDate();
  const start = /^\d{4}-\d{2}-\d{2}$/.test(a.date || '') ? a.date : today;
  const end = new Date(Date.parse(start) + Math.max(1, Number(a.days) || 1) * 864e5).toISOString().slice(0, 10);
  return start <= today && today < end;
};
// Download a whole album as one .zip (only albums that allow downloads and are showing).
app.get('/api/moments/:id.zip', limit('zip', 30, 15 * 60e3), (req, res) => {
  const a = ((content.get().moments || {}).albums || []).find((x) => x.id === req.params.id);
  if (!a || !a.download || !albumLive(a)) return res.status(404).send('This album is not available to download.');
  const zip = new AdmZip();
  let n = 0;
  for (const ph of a.photos || []) {
    const u = String(ph.full || ph.image || '');
    const m = u.match(/^\/uploads\/([a-f0-9]{16,40}\.(?:png|jpe?g|webp|gif))$/);
    if (!m) continue;
    const fp = path.join(UPLOADS, m[1]);
    if (!fs.existsSync(fp)) continue;
    n += 1;
    zip.addFile(`Pick-Me-${String(n).padStart(2, '0')}${path.extname(m[1])}`, fs.readFileSync(fp));
  }
  if (!n) return res.status(404).send('No photos to download.');
  const name = String(a.title || 'Pick Me photos').replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-') || 'Pick-Me-photos';
  res.set('Content-Type', 'application/zip');
  res.set('Content-Disposition', `attachment; filename="${name}.zip"`);
  res.send(zip.toBuffer());
});

/* owner: security */
app.post('/api/admin/password', admin, json, async (req, res) => {
  const a = auth.get();
  if (!checkHash(a, req.body.current)) return res.status(401).json({ error: 'The current password is not right.' });
  if (typeof req.body.next !== 'string' || req.body.next.length < 8) return bad(res, 'The new password needs at least 8 characters.');
  Object.assign(a, makeHash(req.body.next), { secret: newSecret() });
  await auth.set(a);
  audit('owner', 'password-changed');
  await IPAD.outAll();
  setCookie(req, res, issue('admin', true), true);
  res.json({ ok: true });
});
// Version 2.0: a staff member or the rider changes their own password from the staff app (Settings). The login on
// this phone and on their other phones stays signed in.
app.post('/api/desk/me/password', json, async (req, res) => {
  const ses = readSession(req);
  if (ses && ses.owner) {
    const a0 = auth.get();
    const o = (a0.owners || []).find((v) => v.id === ses.owner.id);
    if (!o || !checkHash(o, req.body && req.body.current)) return res.status(401).json({ error: 'The current password is not right.' });
    const nx = String((req.body && req.body.next) || '');
    if (nx.length < 6) return bad(res, 'The new password needs at least 6 characters.');
    Object.assign(o, makeHash(nx));
    await auth.set(a0);
    audit(`owner:${o.username}`, 'own-password-changed');
    return res.json({ ok: true });
  }
  if (!ses || !ses.staff) return res.status(403).json({ error: 'The owner changes her password in Admin › Security.' });
  const a = auth.get();
  const st = a.staff.find((v) => v.id === ses.staff.id);
  if (!st || !checkHash(st, req.body && req.body.current)) return res.status(401).json({ error: 'The current password is not right.' });
  const next = String((req.body && req.body.next) || '');
  if (next.length < 6) return bad(res, 'The new password needs at least 6 characters.');
  Object.assign(st, makeHash(next));
  await auth.set(a);
  audit(`${ses.role === 'driver' ? 'driver' : 'staff'}:${st.username}`, 'own-password-changed');
  res.json({ ok: true });
});
app.post('/api/admin/signout-all', admin, async (req, res) => {
  const a = auth.get();
  a.secret = newSecret();
  a.staff.forEach((s) => { s.v = (s.v || 0) + 1; });
  (a.owners || []).forEach((o) => { o.v = (o.v || 0) + 1; });
  await auth.set(a);
  audit('owner', 'signed-out-everywhere');
  await IPAD.outAll();
  setCookie(req, res, issue('admin', true), true);
  res.json({ ok: true });
});
app.get('/api/admin/staff', admin, (req, res) => res.json(auth.get().staff.map(staffPublic)));
// 2.0.2: other owner logins (Dipendra). The same powers as the owner; they sign in with their login ID and password
// (in the staff app: "Staff or driver" tab, or the website's staff login). The password is typed by that owner.
// Fonepay Checkout / Dynamic QR (Nabil Bank, 3 Dec 2026): Fonepay checks every request against the cafe's PUBLIC key,
// signed (SHA256withRSA) with the matching PRIVATE key. The pair is made here on the server, so the private key never
// leaves it (nobody copies it, not even into a chat); the owner copies only the public key from Admin > Security and
// emails it to the bank. The file is not in website backups: a new pair means emailing the new public key again.
const FONEPAY_KEY = path.join(DATA_DIR, 'fonepay-key.json');
const fonepayKey = () => { try { return JSON.parse(fs.readFileSync(FONEPAY_KEY, 'utf8')); } catch { return null; } };
const fonepayPublic = (k) => (k ? { publicKeyPem: k.publicKeyPem, publicKeyBase64: k.publicKeyPem.replace(/-----[^-]+-----|\s/g, ''), createdAt: k.createdAt } : { publicKeyPem: '' });
app.get('/api/admin/fonepay-key', admin, (req, res) => res.json(fonepayPublic(fonepayKey())));
app.post('/api/admin/fonepay-key', admin, json, (req, res) => {
  if (fonepayKey() && !(req.body && req.body.replace === true)) return bad(res, 'The key already exists. A new one means the bank needs the new public key.');
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  const k = { publicKeyPem: publicKey, privateKeyPem: privateKey, createdAt: new Date().toISOString() };
  fs.writeFileSync(FONEPAY_KEY, JSON.stringify(k), { mode: 0o600 });
  audit(who(req), 'fonepay-key-made');
  res.json(fonepayPublic(k));
});
// Signs a Fonepay request body (used by the Dynamic QR integration once Fonepay sends the merchant login).
// Signing lives in server/fonepay.js (the key above is its private key).
app.get('/api/admin/owners', admin, (req, res) => res.json((auth.get().owners || []).map(ownerPublic)));
app.post('/api/admin/owners', admin, json, async (req, res) => {
  const a = auth.get();
  a.owners = a.owners || [];
  const username = str(req.body.username, 40).toLowerCase();
  const name = str(req.body.name, 80);
  if (!name) return bad(res, 'Enter the owner\'s name.');
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) return bad(res, 'The login ID needs 3 to 30 letters, numbers, dots or dashes.');
  if (a.staff.some((x) => x.username === username) || a.owners.some((x) => x.username === username)) return bad(res, 'That login ID is already used.');
  // Next build (owner, 5 Dec 2026): the new owner chooses his own password through a one-time link, so nobody else
  // ever knows it. A password typed here still works (the old way).
  const pw = typeof req.body.password === 'string' ? req.body.password : '';
  if (pw && pw.length < 6) return bad(res, 'The password needs at least 6 characters.');
  const o = { id: 'o_' + crypto.randomBytes(6).toString('hex'), username, name, ...(pw ? makeHash(pw) : {}), active: true, v: 1, createdAt: new Date().toISOString() };
  const link = pw ? '' : setupLinkFor(o);
  a.owners.push(o);
  await auth.set(a);
  audit(who(req), 'owner-added', username);
  res.json({ ...ownerPublic(o), ...(link ? { setupLink: link } : {}) });
});
// A second owner's sign-ins were ended: his iPads leave the list, and his phones and iPads get no more of the owner's notices.
async function ownerOut(o) {
  await IPAD.outAll(o.id);
  if (DELIV.tokens.get().some((t) => t.oid === o.id)) await DELIV.tokens.set(DELIV.tokens.get().filter((t) => t.oid !== o.id));
}
// A one-time link (3 days) for an owner login to choose its own password. Only a hash of the link is kept.
const SETUP_DAYS = 3;
function setupLinkFor(o) {
  const t = crypto.randomBytes(24).toString('base64url');
  o.setup = { hash: crypto.createHash('sha256').update(t).digest('hex'), until: new Date(Date.now() + SETUP_DAYS * 86400e3).toISOString() };
  return `${SITE_URL()}/owner-setup#${t}`;
}
const ownerBySetup = (t) => {
  if (typeof t !== 'string' || t.length < 20 || t.length > 80) return null;
  const h = crypto.createHash('sha256').update(t).digest('hex');
  return (auth.get().owners || []).find((x) => x.setup && x.setup.hash === h && Date.parse(x.setup.until) > Date.now()) || null;
};
app.post('/api/admin/owners/:id/setup-link', admin, async (req, res) => {
  const a = auth.get();
  const o = (a.owners || []).find((x) => x.id === req.params.id);
  if (!o) return res.sendStatus(404);
  const link = setupLinkFor(o);
  await auth.set(a);
  audit(who(req), 'owner-setup-link', o.username);
  res.json({ ...ownerPublic(o), setupLink: link });
});
app.post('/api/owner-setup/info', limit('ownersetup', 30, 15 * 60e3), json, (req, res) => {
  const o = ownerBySetup(req.body.token);
  if (!o) return res.status(404).json({ error: 'This link has expired or was already used. Ask the owner for a new one.' });
  res.json({ name: o.name, username: o.username, until: o.setup.until });
});
app.post('/api/owner-setup', limit('ownersetup', 30, 15 * 60e3), json, async (req, res) => {
  const a = auth.get();
  const o0 = ownerBySetup(req.body.token);
  const o = o0 && (a.owners || []).find((x) => x.id === o0.id);
  if (!o) return res.status(404).json({ error: 'This link has expired or was already used. Ask the owner for a new one.' });
  const pw = typeof req.body.password === 'string' ? req.body.password : '';
  if (pw.length < 8) return bad(res, 'Choose a password of at least 8 characters.');
  Object.assign(o, makeHash(pw));
  o.v = (o.v || 0) + 1;
  delete o.setup;
  o.active = o.active !== false;
  await auth.set(a);
  await ownerOut(o);
  audit(`owner:${o.username}`, 'owner-password-set-by-link');
  res.json({ ok: true, username: o.username, name: o.name });
});
app.patch('/api/admin/owners/:id', admin, json, async (req, res) => {
  const a = auth.get();
  const o = (a.owners || []).find((x) => x.id === req.params.id);
  if (!o) return res.sendStatus(404);
  const was = o.v || 0;
  if (typeof req.body.password === 'string' && req.body.password) {
    if (req.body.password.length < 6) return bad(res, 'The password needs at least 6 characters.');
    Object.assign(o, makeHash(req.body.password));
    o.v = (o.v || 0) + 1;
    audit(who(req), 'owner-password-reset', o.username);
  }
  if (req.body.name !== undefined && str(req.body.name, 80)) o.name = str(req.body.name, 80);
  if (typeof req.body.active === 'boolean' && req.body.active !== (o.active !== false)) { o.active = req.body.active; o.v = (o.v || 0) + 1; audit(who(req), o.active ? 'owner-enabled' : 'owner-disabled', o.username); }
  await auth.set(a);
  if ((o.v || 0) !== was) await ownerOut(o);
  res.json(ownerPublic(o));
});
app.delete('/api/admin/owners/:id', admin, async (req, res) => {
  const a = auth.get();
  const o = (a.owners || []).find((x) => x.id === req.params.id);
  if (o) audit(who(req), 'owner-removed', o.username);
  a.owners = (a.owners || []).filter((x) => x.id !== req.params.id);
  await auth.set(a);
  if (o) await ownerOut(o);
  res.json({ ok: true });
});
app.post('/api/admin/staff', admin, json, async (req, res) => {
  const a = auth.get();
  const username = str(req.body.username, 40).toLowerCase();
  const name = str(req.body.name, 80);
  if (!name) return bad(res, 'Enter the staff member\'s name.');
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) return bad(res, 'The login ID needs 3 to 30 letters, numbers, dots or dashes.');
  if (a.staff.some((x) => x.username === username) || (a.owners || []).some((x) => x.username === username)) return bad(res, 'That login ID is already used.');
  if (typeof req.body.password !== 'string' || req.body.password.length < 6) return bad(res, 'The staff password needs at least 6 characters.');
  if (checkHash(a, req.body.password)) return bad(res, 'The staff password must be different from the owner password.');
  const st = { id: 's_' + crypto.randomBytes(6).toString('hex'), username, name, role: req.body.role === 'driver' ? 'driver' : 'staff', phone: str(req.body.phone, 20), ...makeHash(req.body.password), active: true, v: 1, createdAt: new Date().toISOString() };
  a.staff.push(st);
  await auth.set(a);
  audit('owner', 'staff-added', username);
  res.json(staffPublic(st));
});
app.patch('/api/admin/staff/:id', admin, json, async (req, res) => {
  const a = auth.get();
  const st = a.staff.find((x) => x.id === req.params.id);
  if (!st) return res.sendStatus(404);
  if (typeof req.body.password === 'string' && req.body.password) {
    if (req.body.password.length < 6) return bad(res, 'The staff password needs at least 6 characters.');
    if (checkHash(a, req.body.password)) return bad(res, 'The staff password must be different from the owner password.');
    Object.assign(st, makeHash(req.body.password));
    st.v = (st.v || 0) + 1;
    audit('owner', 'staff-password-reset', st.username);
  }
  if (req.body.phone !== undefined) st.phone = str(req.body.phone, 20);
  if (['staff', 'driver'].includes(req.body.role) && req.body.role !== (st.role || 'staff')) { st.role = req.body.role; st.v = (st.v || 0) + 1; audit('owner', 'staff-role', `${st.username} ${st.role}`); }
  if (typeof req.body.active === 'boolean' && req.body.active !== st.active) {
    st.active = req.body.active;
    st.v = (st.v || 0) + 1;
    audit('owner', st.active ? 'staff-enabled' : 'staff-disabled', st.username);
  }
  await auth.set(a);
  res.json(staffPublic(st));
});
app.delete('/api/admin/staff/:id', admin, async (req, res) => {
  const a = auth.get();
  const st = a.staff.find((x) => x.id === req.params.id);
  if (st) audit('owner', 'staff-removed', st.username);
  a.staff = a.staff.filter((x) => x.id !== req.params.id);
  await auth.set(a);
  res.json({ ok: true });
});
app.get('/api/admin/export', admin, (req, res) => {
  audit('owner', 'backup-downloaded');
  res.set('Content-Type', 'application/json; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="pick-me-backup-${new Date().toISOString().slice(0, 10)}.json"`);
  res.end(JSON.stringify({ kind: 'pick-me-backup', exportedAt: new Date().toISOString(), content: content.get(), orders: orders.get(), bookings: bookings.get(), reviews: reviews.get(), messages: messages.get() }, null, 1));
});
app.get('/api/admin/audit', admin, (req, res) => res.json(auditTail(200)));

/* owner and staff: orders, bookings, payment pictures */
app.get('/api/desk/proof/:file', desk, (req, res) => {
  if (!PROOF_NAME.test(req.params.file)) return res.sendStatus(404);
  res.sendFile(path.join(PROOFS, req.params.file), (e) => { if (e && !res.headersSent) res.sendStatus(404); });
});
// Version 18: a delivery that is paid at the door and has a rider on it is delivered, paid and closed by the rider.
// Cafe staff prepare it, mark it ready, print its bill and cancel it; the owner can always do everything.
const riderOnly = (o, req) => Boolean(o && o.type === 'delivery' && o.driver && !['esewa', 'fonepay'].includes((o.payment || {}).method) && req.session && req.session.role === 'staff');
const RIDER_ONLY_TEXT = 'The rider delivers this order, takes the payment at the door and closes it. You can prepare it, mark it ready and print its bill.';
// Next build (5 Dec 2026): an open delivery carries what its customer reads now (`delivery.stage`), for the counter.
// 29 Dec 2026: the money still to take for an order (`due`): the total of its waiting "pay later" bill, else its own
// total. The rider's screens and the staff app's counter show this one number.
const dueOf = (o) => {
  const b = BILLS && o && o.billNo ? BILLS.book.get().bills.find((v) => v.no === o.billNo && !v.cancelled) : null;
  return b && (b.unpaid || (o.payment && o.payment.collected)) ? b.total : (o ? o.total : 0);
};
const withDue = (list) => list.map((o) => (o && o.billNo && o.status !== 'cancelled' && (!o.paid || (o.payment || {}).cashHeld) ? Object.assign({}, o, { due: dueOf(o) }) : o));
const withStage = (list) => (TEAM && TEAM.stageOf ? list.map((o) => (o && o.type === 'delivery' && o.delivery && !['done', 'cancelled'].includes(o.status) ? Object.assign({}, o, { delivery: Object.assign({}, o.delivery, { stage: TEAM.stageOf(o, null) }) }) : o)) : list);
function listRoutes(base, name, store, fields, guard) {
  app.get(`/api/${base}/${name}`, guard, (req, res) => {
    const d = String(req.query.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return res.json(name === 'orders' ? withStage(withDue(ALERTS ? ALERTS.hush(store.get().slice(0, 400), req) : store.get().slice(0, 400))) : store.get().slice(0, 400));
    // One day: placed that day, or due that day (?by=due).
    const day = (iso) => new Date(Date.parse(iso) + NP_OFFSET).toISOString().slice(0, 10);
    const due = (x) => (x.schedule && x.schedule.date) || x.date || day(x.createdAt);
    res.json(store.get().filter((x) => (req.query.by === 'due' ? due(x) : day(x.createdAt)) === d));
  });
  app.patch(`/api/${base}/${name}/:id`, guard, json, async (req, res) => {
    const list = store.get();
    const row = list.find((x) => x.id === req.params.id);
    if (!row) return res.sendStatus(404);
    if (name === 'orders' && riderOnly(row, req) && ((req.body.status === 'done' && row.status !== 'done') || (req.body.paid === true && !row.paid))) return res.status(403).json({ error: RIDER_ONLY_TEXT, code: 'rider' });
    // The iPad also sends the step it saw (`from`): a tap on an old card never undoes what somebody else did meanwhile.
    if (name === 'bookings' && req.body.from && row.status !== req.body.from && row.status !== req.body.status) return res.status(409).json({ error: bookingMoved(row), code: 'moved' });
    if (name === 'orders' && req.body.from && row.status !== req.body.from && row.status !== req.body.status) return res.status(409).json({ error: orderMoved(row), code: 'moved' });
    // A cancelled order whose money went back (or became points) stays closed: opened again it would count as sold with no money behind it.
    if (name === 'orders' && row.status === 'cancelled' && req.body.status && req.body.status !== 'cancelled' && row.refund && !row.refund.need) return res.status(409).json({ error: `Order ${row.id} stays cancelled: its money was ${row.refund.how === 'credit' ? 'kept as Pick Me points' : 'given back'}. Make a new order instead.`, code: 'refund' });
    // Taking "paid" off: a bill that this tick paid opens again; one that was really paid stays, and staff are told.
    const paidBill = name === 'orders' && row.paid && req.body.paid === false && BILLS ? BILLS.paidBillOf(row) : null;
    if (paidBill && !paidBill.byTick) return res.status(409).json({ error: `Bill ${paidBill.no} of this order is already paid (${paidBill.payment}). The owner can cancel that bill first.`, code: 'billed' });
    const before = row.status;
    const done = [];
    for (const [k, check] of Object.entries(fields)) {
      if (req.body[k] !== undefined && check(req.body[k]) && row[k] !== req.body[k]) { row[k] = req.body[k]; done.push(`${k}=${req.body[k]}`); }
    }
    row.updatedAt = new Date().toISOString();
    row.updatedBy = who(req);
    // Cancelled by mistake and put back before any money went back: the cafe keeps the money, so nobody is asked to return it.
    const kept = name === 'orders' && before === 'cancelled' && row.status !== 'cancelled' && row.refund && row.refund.need;
    if (kept) delete row.refund;
    if (Array.isArray(row.log) || name === 'orders' || name === 'bookings') {
      row.log = Array.isArray(row.log) ? row.log : [];
      for (const d of done) {
        const [k, v] = d.split('=');
        const what = k === 'paid' ? (v === 'true' ? 'Marked paid' : 'Marked not paid') : `Marked ${v}`;
        row.log.push({ at: row.updatedAt, by: who(req), what });
      }
      if (kept) row.log.push({ at: row.updatedAt, by: who(req), what: 'Not cancelled any more: the money stays, no refund' });
    }
    if (name === 'orders' && done.includes('paid=true')) row.paidAt = row.updatedAt; // the day this sale belongs to
    if (name === 'orders' && done.includes('paid=false')) { delete row.paidAt; if (row.payment && row.payment.collected && row.payment.collected.atCounter) delete row.payment.collected; }
    // An online payment confirmed here pays the bill that was printed for it meanwhile.
    if (name === 'orders' && done.includes('paid=true') && row.billNo && ['esewa', 'fonepay'].includes((row.payment || {}).method) && BILLS) await BILLS.settleForOrder(row, row.payment.method, who(req), true);
    if (name === 'orders' && done.includes('paid=false') && BILLS) await BILLS.reopenForOrder(row, who(req));
    if (name === 'orders' && row.status !== before) { if (TEAM) TEAM.onDeskStatus(row, before); await CUST.onStatus(row, before, who(req)); DELIV.onStatus(row); }
    await store.set(store.get()); // not the list from before the waits: an order sent meanwhile is only in the new one
    audit(who(req), `${name}-updated ${done.join(' ')}`, row.id);
    res.json(row);
  });
  app.delete(`/api/admin/${name}/:id`, admin, async (req, res) => {
    await moveToBin(name, store.get().find((x) => x.id === req.params.id), who(req));
    await store.set(store.get().filter((x) => x.id !== req.params.id));
    audit('owner', `${name}-deleted`, req.params.id);
    res.json({ ok: true });
  });
}
// Two devices: what somebody else did to a booking since it was last seen ("Declined by Niruta.").
const byPerson = (by) => {
  const [kind, id] = String(by || '').split(':');
  const p = id && [...(auth.get().staff || []), ...(auth.get().owners || [])].find((x) => x.username === id);
  return kind === 'customer' ? ', by the guest' : id ? `, by ${p ? p.name : id}` : kind === 'owner' ? ', by the owner' : '';
};
function bookingMoved(row) {
  const l = (row.log || [])[(row.log || []).length - 1] || {};
  return `This booking is already ${{ pending: 'back on "to confirm"', seated: 'marked as here', done: 'finished' }[row.status] || row.status}${byPerson(l.by)}.`;
}
// The same for an order ("This order is already marked as ready, by Niruta Thapa.").
function orderMoved(o) {
  const mark = { pending: /^Marked pending/, acknowledged: /^(Marked a|A)cknowledged/, preparing: /^Marked preparing/, ready: /^(Marked ready|Picked up|On the way)/, done: /^(Marked done|Delivered|Cash collected|Paid to the cafe)/, cancelled: /^(Marked c|C)ancelled/ }[o.status];
  const l = (o.log || []).slice().reverse().find((x) => mark && mark.test(x.what)) || {};
  const road = ['picked', 'onway'].includes((o.delivery || {}).status);
  const now = o.notDelivered ? 'brought back, not delivered' : o.status === 'ready' && road ? 'on the way' : { pending: 'back on "not received"', acknowledged: 'received', preparing: 'being prepared', ready: 'marked as ready', done: 'finished' }[o.status] || o.status;
  return `This order is already ${now}${byPerson(l.by)}${o.status === 'cancelled' && o.cancelReason ? `: ${o.cancelReason}` : ''}.`;
}
const oneOf = (...v) => (x) => v.includes(x);
const isBool = (x) => typeof x === 'boolean';
listRoutes('desk', 'orders', orders, { status: oneOf(...ORDER_STEPS), paid: isBool }, desk);
listRoutes('desk', 'bookings', bookings, { status: oneOf(...BOOKING_STEPS) }, desk);

// One day's orders as a spreadsheet file (opens in Excel or Google Sheets).
app.get('/api/desk/day.csv', desk, (req, res) => {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : nepalDate();
  const due = req.query.by === 'due';
  const day = (iso) => new Date(Date.parse(iso) + NP_OFFSET).toISOString().slice(0, 10);
  const list = orders.get().filter((o) => (due ? (o.schedule ? o.schedule.date : day(o.createdAt)) : day(o.createdAt)) === date);
  const cell = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  const rows = [['Order', 'Placed', 'For', 'Type', 'Table', 'Name', 'Phone', 'Items', 'Total (Rs)', 'Payment', 'Paid', 'Status', 'Notes']];
  for (const o of list.slice().reverse()) {
    rows.push([
      o.id, new Date(Date.parse(o.createdAt) + NP_OFFSET).toISOString().slice(11, 16), o.schedule ? `${o.schedule.date} ${o.schedule.time}` : 'now',
      TYPE_LABEL[o.type] || o.type, o.tableNo, o.name, o.phone,
      o.lines.map((l) => `${l.qty} x ${lineName(l)}`).join('; '),
      o.total, PAY_LABEL[o.payment.method] || o.payment.method, o.paid ? 'yes' : 'no', o.status, [o.cakeMessage && `Cake: ${o.cakeMessage}`, o.notes].filter(Boolean).join(' | '),
    ]);
  }
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="pick-me-orders-${date}.csv"`);
  res.send('\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n'));
});
listRoutes('admin', 'reviews', reviews, { approved: isBool }, admin);
listRoutes('admin', 'messages', messages, { read: isBool }, admin);
app.post('/api/admin/reviews', admin, json, async (req, res) => {
  const name = str(req.body.name, 60) || 'Guest';
  const text = str(req.body.text, 800);
  const rating = Math.round(Number(req.body.rating));
  if (!text || !(rating >= 1 && rating <= 5)) return bad(res, 'Please fill in the stars and review.');
  const r = { id: newCode('RV'), name, text, rating, favorite: str(req.body.favorite, 100), source: req.body.source === 'google' ? 'google' : 'site', approved: true, createdAt: new Date().toISOString() };
  await reviews.set([r, ...reviews.get()]);
  res.json(r);
});

/* ---------- backups ----------
 * A backup is a .zip file:
 *   manifest.json   { kind: "pick-me-backup", format: 1, createdAt, full }
 *   content.json    every text, price, setting, size and photo position on the website
 *   uploads/...     every photo uploaded in admin
 *   orders.json, bookings.json, reviews.json, messages.json, proofs/...   (full backups only)
 * Passwords and staff logins are never put in a backup.
 * A backup placed in the seed/ folder of a new version is used automatically on a fresh install,
 * and offered in admin otherwise.
 */
const BACKUP_KIND = 'pick-me-backup';
const FILE_NAME = /^[a-f0-9]{16,40}\.(png|jpe?g|webp|gif|svg)$/;
const meta = new Store('meta.json', {});
CUST = require('./customers')({
  app, Store, json, str, bad, limit, content, orders, bookings, reviews, messages, audit, desk, admin, who, meta, AdmZip, notify,
  sign: (body) => sign(body), makeHash, checkHash, NP_OFFSET, DATA_DIR,
  onTableCall: (c) => DELIV && DELIV.onTableCall(c),
  ownerNotice: (title, body, page) => (ALERTS ? ALERTS.owner(title, body, { kind: page || 'sms', page: page || 'sms' }) : null),
});
DELIV = require('./delivery')({
  app, Store, json, str, bad, limit, content, orders, auth, audit, allow, who, readSession, staffPublic,
  dueOf, // 29 Dec 2026: what the rider takes at the door
  readCust: (req) => CUST.readCust(req),
  onStatusChange: (o, before, by) => CUST.onStatus(o, before, by),
  onCustomerNote: (o, ev) => (CUST && CUST.orderSms ? CUST.orderSms(o, ev) : null),
  onDeliveryStep: (o, step, req) => TEAM && TEAM.onDeliveryStep(o, step, req),
  onSpot: (id, spot) => { if (TEAM) TEAM.onSpot(id, spot).catch(() => {}); },
  onStaffPush: (title, body, data) => { if (ALERTS) ALERTS.onStaffPush(title, body, data); },
  ringTokens: (o) => (ALERTS ? ALERTS.ringTokens(o) : DELIV.staffTokens()),
  riderOnly, RIDER_ONLY_TEXT,
  // Build of 9 Dec 2026: billing set-up switches (loudAll) and "staff are locked on duty during opening hours".
  setup: () => (BILLS ? BILLS.SETUP() : {}),
  lockedOn: (s) => (CAFE ? CAFE.lockedOn(s) : false),
  fonepay: () => FP,
});
const CK = require('./chatkit')({ app, str, limit, DATA_DIR });
TEAM = require('./team')({
  app, Store, json, str, bad, limit, content, orders, auth, audit, allow, who, notify: ownerEmail, DELIV, NP_OFFSET, DATA_DIR, rawImage, sniffImage, rawMedia, CK,
  onStatusChange: (o, before, by) => CUST.onStatus(o, before, by),
  // Version 17: the rider was paid at the door: the waiting bill of that order is paid too.
  onPaid: (o, method, by) => (BILLS ? BILLS.settleForOrder(o, method, by) : null),
  onCashReceived: (o, by) => CUST.onCashReceived(o, by),
  onCredit: (o, by) => CUST.creditOrder(o, by),
  deskLog: (row) => (CAFE ? CAFE.deskLog(row) : null),
  onRefunded: (o, way, req) => (BILLS ? BILLS.refundForOrder(o, way, req) : ''),
  ringTokens: (o) => (ALERTS ? ALERTS.ringTokens(o) : DELIV.staffTokens()),
  riderOnly, RIDER_ONLY_TEXT,
  photoOf: (s) => (CAFE ? CAFE.photoOf(s) : ''),
  // Version 21: test phones first. The cafe phone ("rings first") is a test phone by default; the owner is told about a new build.
  firstRingId: () => (BILLS ? ((BILLS.SETUP().firstRing || {}).staffId || '') : ''),
  ownerNote: (title, body, data) => (ALERTS ? ALERTS.owner(title, body, data) : null),
  fonepay: () => FP,
  seenAt: (id) => (ALERTS ? ALERTS.seenAt(id) : 0),
  lockedOn: (ses) => (CAFE ? CAFE.lockedOn(ses) : false),
});
// Version 13: bills made at the counter (server/billing.js).
BILLS = require('./billing')({
  app, Store, json, str, bad, content, orders, audit, desk, admin, who, NP_OFFSET,
  deskLog: (row) => (CAFE ? CAFE.deskLog(row) : null),
  onLowStock: (rows) => { if (CAFE) CAFE.onLowStock(rows); },
  onBill: (b) => (GROW ? GROW.onBill(b) : null),
  onMoneyBack: (o, by) => CUST.onMoneyBack(o, by),
  onPaidAgain: (o, by) => CUST.onCashReceived(o, by),
  wheelOn: () => Boolean(SPIN && SPIN.discountOn()),
  onApproval: (a) => DELIV.push(DELIV.tokens.get().filter((t) => t.kind === 'staff' && t.staffId === 'owner'), `${a.by} asks for ${a.percent}% off`, `${a.what ? a.what + ': ' : ''}Rs. ${a.amount} off a bill of Rs. ${a.total}. Open the app to approve or refuse.`, { kind: 'approval', id: a.id, channel: 'alarm' }),
  isOwner: (req) => { const s = readSession(req); return Boolean(s && s.role === 'admin'); },
  // The owner's password typed at the counter (for a big discount). Wrong tries count like wrong logins.
  ownerOk: (req, pw) => { if (loginBlocked(req)) return false; const ok = checkHash(auth.get(), pw); if (!ok) loginFailed(req); return ok; },
  loyalty: { on: () => CUST.pointsOn(), rules: () => CUST.loyaltyRules(), normPhone: (p) => CUST.normPhone(p), balance: (p) => CUST.pointsOf(p).balance, add: (...a) => CUST.addPoints(...a) },
  riderOnly, RIDER_ONLY_TEXT,
  fonepay: () => FP,
});
CUST.useBills(BILLS);
CUST.onAppLink((req, to) => { if (WELCOME) WELCOME.appLink(req, to); });
WELCOME = require('./welcome')({
  app, Store, json, limit, content, admin, NP_OFFSET, closedNotice, siteBase, t12, ways: () => orderWays(content.get()),
  isOpen: () => { const b = content.get().brand || {}; const t = nepalTime(); return !closedNotice() && t >= b.open && t <= b.close; },
});
ALERTS = require('./alerts')({
  app, Store, json, orders, auth, audit, allow, DELIV, BILLS, brand: () => content.get().brand,
  onDriverRelease: (o) => (TEAM ? TEAM.onNewOrder(o) : null),
  padIn: (dev) => !IPAD || IPAD.known(dev),
});
// A data file that was damaged at start-up (read from its .prev copy) is told to the owner (13 Dec 2026).
if (Store.damaged.length) setTimeout(() => { try { ALERTS.owner('A data file was damaged', `${Store.damaged.join(', ')} could not be read at start-up; the copy from before the last change was used. Check today's records.`, { kind: 'history', page: 'history' }); } catch (e) { /* log only */ } }, 5000).unref();
setTimeout(() => { if (Store.empty.length) try { ALERTS.owner('A file of the iPad app was damaged', `${Store.empty.join(', ')} could not be read at start-up, so that part of the iPad app starts empty. The damaged file is kept on the server. The newest backup has these records: Admin > History and backup.`, { kind: 'history', page: 'history' }); } catch (e) { /* log only */ } }, 5000).unref();
// The cafe phone on the billing paper follows the website's number (30 Nov 2026), once.
(function billPhone() {
  const st = BILLS.setup.get();
  if (st && typeof st.phone === 'string' && st.phone.includes(OLD_PHONE)) BILLS.setup.set(Object.assign({}, st, { phone: st.phone.split(OLD_PHONE).join(CAFE_PHONE) }));
})();
// Version 25 (owner, 23 Dec 2026: "add bill"): one more line at the bottom of every printed bill, added once. The lines
// that are there stay; the owner can change or remove it in Billing > Set-up.
(function billCakeLine() {
  const st = BILLS.setup.get();
  if (st.cakeLine25) return;
  const lines = String(BILLS.SETUP().footer || '').split('\n').filter(Boolean);
  if (lines.length < 6 && !lines.some((l) => /pickmecafe\.com\.np/i.test(l))) lines.push('Birthday cake? Order at pickmecafe.com.np');
  BILLS.setup.set(Object.assign({}, st, { footer: lines.join('\n'), cakeLine25: true }));
})();
CAFE = require('./cafe')({
  app, Store, json, str, bad, content, orders, auth, audit, allow, who, BILLS, DELIV, NP_OFFSET, ownerEmail, rawImage, sniffImage, UPLOADS,
  needRefund: (o, why) => TEAM.needRefund(o, why),
  onStatusChange: (o, before, by) => CUST.onStatus(o, before, by),
  alerts: () => ALERTS,
  riderBack: () => (TEAM ? TEAM.riderBack() : null),
});
GROW = require('./grow')({ app, Store, json, str, bad, limit, content, orders, admin, audit, CUST, DELIV, rawImage, sniffImage, UPLOADS, NP_OFFSET });
CUST.useGrow(GROW);
SPIN = require('./spin')({
  app, Store, json, str, bad, limit, orders, admin, audit, CUST, sameKey,
  billTotal: (o) => { const bl = BILLS && o && o.billNo ? BILLS.book.get().bills.find((v) => v.no === o.billNo && !v.cancelled) : null; return bl ? Number(bl.total) || 0 : null; },
});
CUST.useSpin(SPIN);
// Fonepay dynamic QR (server/fonepay.js, 9 Dec 2026).
FP = require('./fonepay')({
  app, Store, json, str, bad, limit, orders, allow, audit, who,
  privateKey: () => { const k = fonepayKey(); return k ? k.privateKeyPem : ''; },
  customerOn: (req) => { const s = readSession(req); return (content.get().features || {}).fonepayCheckout === true || Boolean(s && s.role === 'admin'); },
  counterOn: () => Boolean(BILLS && BILLS.SETUP().fonepayQr === true),
  codOn: () => (content.get().features || {}).cod !== false,
  myId: (req) => (req.session && req.session.staff ? req.session.staff.id : 'owner'),
  orderExists: (id) => orders.get().some((o) => o.id === id),
  orderById: (id) => orders.get().find((o) => o.id === id) || null,
  isStaff: (req) => { const s = readSession(req); return Boolean(s && ['admin', 'staff', 'driver'].includes(s.role)); },
  // What the rider takes at the door: the waiting bill's total (a discount on the bill), else the order's total.
  dueOf: (o) => { const b = BILLS && o && o.billNo ? BILLS.book.get().bills.find((v) => v.no === o.billNo && !v.cancelled) : null; return b && b.unpaid ? b.total : o.total; },
  orderPaid: (id) => Boolean((orders.get().find((o) => o.id === id) || {}).paid),
  commit: (order) => commitOrder(order),
  // A Fonepay payment that came after the order was made "pay later": the order is now paid.
  markPaidLate: async (id, p) => {
    const list = orders.get();
    const o = list.find((v) => v.id === id);
    if (!o || o.paid) return;
    o.paid = true; o.paidAt = new Date().toISOString();
    o.payment = Object.assign({}, o.payment, { method: 'fonepay', api: true, ref: p.ref, trace: p.trace || '', amount: p.amount });
    (o.log = o.log || []).push({ at: o.paidAt, by: 'fonepay', what: `Paid Rs ${p.amount} with Fonepay (checked with Fonepay, after the order was made)` });
    await orders.set(orders.get());
    // Its waiting "pay later" bill is paid too, so the counter does not take the money again.
    if (BILLS) await BILLS.settleForOrder(o, 'fonepay', 'fonepay').catch(() => {});
  },
  ownerNote: (title, body, data) => (ALERTS ? ALERTS.owner(title, body, data) : null),
});
// Letters on the letterhead (12 Dec 2026): owner only, page /admin/letters.
LETTERS = require('./letters')({ app, Store, json, str, bad, admin, audit, who, DATA_DIR });
// Arpana's iPad app (28 Dec 2026), folder ipad/.
IPAD = require('./ipad')({
  app, Store, json, str, bad, admin, audit, who, limit, loginBlocked, loginFailed, content: () => content.get(),
  // A second owner by login ID and password, the main owner by the password alone. { owner } (null = Arpana) or null.
  checkOwner: (username, password) => {
    const a = auth.get();
    if (!username) return checkHash(a, password) ? { owner: null } : null;
    const ow = (a.owners || []).find((o) => o.username === username && o.active !== false);
    return ow && checkHash(ow, password) ? { owner: ow } : null;
  },
  issueFor: (owner, dev, ms) => issue('admin', true, null, owner, { dev, ms }),
  notifyOwner: (title, body) => (ALERTS ? ALERTS.owner(title, body, { kind: 'ipad', page: 'ipad' }) : null),
  dropPush: (dev) => DELIV.tokens.set(DELIV.tokens.get().filter((t) => t.dev !== dev)),
  quote: () => (ALERTS ? ALERTS.quoteToday() : null),
});
// The parts only that app has (server/owner/): profit, supplier bills, Ask Claude, photo maker, new ideas, the watch.
OWNERAPP = require('./owner')({
  app, Store, json, str, bad, admin, audit, who, limit, DATA_DIR, UPLOADS, express, content, orders, bookings, messages, reviews,
  BILLS, CAFE, CUST, TEAM, DELIV, ALERTS, FP,
  notifyOwner: (title, body, data) => (ALERTS ? ALERTS.owner(title, body, Object.assign({ kind: 'ipad', page: 'ipad' }, data)) : null),
});
// Design studio (15 Dec 2026): owner only, page /admin/studio.
STUDIO = require('./studio')({ app, Store, json, str, bad, admin, audit, who, DATA_DIR, UPLOADS, content, express });
// Garden design (24 Dec 2026): owner only, page /admin/garden/. The private page lives in DATA_DIR/garden/, never in this repository.
require('./garden')({ app, Store, str, bad, admin, audit, who, DATA_DIR, express });
// The walkable 3D cafe (26 Dec 2026): owner only, page /admin/walk/. Its files live in DATA_DIR/walk/, never in this repository.
const WALK = require('./walk')({ app, Store, str, bad, admin, audit, who, DATA_DIR, express });
// Pick furniture (30 Dec 2026): owner only, page /admin/furniture/, photos of real pieces to choose from, without the 3D.
require('./furniture')({ app, Store, str, bad, admin, audit, who, DATA_DIR, express, sender: WALK.sender, keyUsed: WALK.keyUsed, page: FURNITURE_PAGE, owners: () => auth.get().owners || [] });
// Both owners in it together: call, voice, walking and sitting, recordings and the list of changes (owner logins only).
const TOGETHER = require('./together')({
  app, Store, str, bad, admin, audit, who, DATA_DIR, express, readSession, PUBLIC_HOST,
  ring: (to, title, body) => DELIV.push(DELIV.tokens.get().filter((t) => t.kind === 'staff' && t.staffId === 'owner' && Boolean(t.oid) === (to === 'dipendra')), title, body, { kind: 'owner', channel: 'alarm' }),
});
// The weather and the sun at the cafe for that page (free, MET Norway).
require('./weather')({ app, admin, place: () => { const a = content.get().seo || {}; return { lat: Number(a.lat) || 27.415735, lng: Number(a.lng) || 84.985909 }; } });
// opts.light (13 Dec 2026, the nightly automatic backup): every record of every part (billing, cash, supplies, Fonepay,
// referrals, letters...) but no photos, payment screenshots or scanned letters, so it stays small enough for email.
// The nightly backup used to hold only the website, orders, bookings, reviews, messages, accounts and points.
function makeBackup(full, opts) {
  const light = Boolean(opts && opts.light);
  // opts.mail (28 Dec 2026, the weekly email): 'all' = every picture but the supplier bills' (they have a download of their
  // own), 'website' = only the website's own photos, so these are safe outside the server whatever else has grown.
  const mail = (opts && opts.mail) || '';
  const noPics = light || mail === 'website';
  const zip = new AdmZip();
  zip.addFile('manifest.json', Buffer.from(JSON.stringify({ kind: BACKUP_KIND, format: 1, createdAt: new Date().toISOString(), full: Boolean(full), ...(light ? { auto: true, noPhotos: true } : {}), cafe: content.get().brand.name }, null, 1)));
  zip.addFile('content.json', Buffer.from(JSON.stringify(content.get(), null, 1)));
  if (!light) for (const f of fs.readdirSync(UPLOADS)) if (FILE_NAME.test(f)) zip.addLocalFile(path.join(UPLOADS, f), 'uploads/');
  if (full) {
    for (const [name, store] of Object.entries({ orders, bookings, reviews, messages })) zip.addFile(`${name}.json`, Buffer.from(JSON.stringify(store.get(), null, 1)));
    if (!noPics) for (const f of fs.readdirSync(PROOFS)) if (PROOF_NAME.test(f)) zip.addLocalFile(path.join(PROOFS, f), 'proofs/');
    CUST.addToBackup(zip);
    GROW.addToBackup(zip);
    SPIN.addToBackup(zip);
    BILLS.addToBackup(zip);
    CAFE.addToBackup(zip);
    FP.addToBackup(zip);
    LETTERS.addToBackup(zip, { light: noPics });
    IPAD.addToBackup(zip);
    OWNERAPP.addToBackup(zip, { light: light || Boolean(mail) });
    STUDIO.addToBackup(zip, { light: noPics });
  }
  // Photos and PDFs are small already: packing them again only holds the server up.
  for (const e of zip.getEntries()) if (/\.(jpe?g|png|webp|gif|pdf)$/i.test(e.entryName)) e.header.method = 0;
  return zip.toBuffer();
}
// The biggest copy that fits in an email. The files are added up first, so nothing too large is packed for nothing.
function mailBackup(max, records) {
  const weigh = (dir, ok) => { try { return fs.readdirSync(dir).filter((f) => ok.test(f)).reduce((n, f) => n + fs.statSync(path.join(dir, f)).size + 300, 0); } catch { return 0; } };
  const site = records + weigh(UPLOADS, FILE_NAME);
  const all = site + weigh(PROOFS, PROOF_NAME) + weigh(path.join(DATA_DIR, 'letters'), /./) + weigh(path.join(DATA_DIR, 'studio'), /\.(jpg|png|webp|gif)$/);
  for (const [photos, size] of [['all', all], ['website', site]]) if (size < max) { const buf = makeBackup(true, { mail: photos }); if (buf.length < max) return { buf, photos }; }
  return null;
}
CUST.useBackup(Object.assign((opts) => makeBackup(true, opts), { mail: mailBackup }));
// Reads a backup. Photos and records are added; nothing that exists is deleted.
async function restoreBackup(buf, by) {
  let zip;
  try { zip = new AdmZip(buf); } catch { throw new Error('That file is not a Pick Me backup (.zip).'); }
  // A zip made on a Mac by compressing the backup folder has everything inside one folder,
  // plus __MACOSX extras. Find the folder that holds manifest.json and read from there.
  const entries = zip.getEntries().filter((e) => !e.isDirectory && !/(^|\/)(__MACOSX|\.DS_Store)(\/|$)/.test(e.entryName));
  const top = entries.find((e) => /^([^/]+\/)?manifest\.json$/.test(e.entryName));
  const base = top ? top.entryName.slice(0, -'manifest.json'.length) : '';
  const read = (name) => { const e = zip.getEntry(base + name); return e ? JSON.parse(e.getData().toString('utf8')) : null; };
  let manifest;
  try { manifest = read('manifest.json'); } catch { manifest = null; }
  if (!manifest || manifest.kind !== BACKUP_KIND) throw new Error('That file is not a Pick Me backup (.zip).');
  const out = { photos: 0, orders: 0, bookings: 0, reviews: 0, messages: 0, website: false, createdAt: manifest.createdAt };
  for (const e of entries) {
    if (!e.entryName.startsWith(base)) continue;
    const rest = e.entryName.slice(base.length);
    const [dir, file] = rest.split('/');
    if (!file || rest.split('/').length !== 2) continue;
    if (dir === 'uploads' && FILE_NAME.test(file) && !fs.existsSync(path.join(UPLOADS, file))) { fs.writeFileSync(path.join(UPLOADS, file), e.getData()); out.photos += 1; }
    if (dir === 'proofs' && PROOF_NAME.test(file) && !fs.existsSync(path.join(PROOFS, file))) fs.writeFileSync(path.join(PROOFS, file), e.getData());
  }
  for (const [name, store] of Object.entries({ orders, bookings, reviews, messages })) {
    const rows = read(`${name}.json`);
    if (!Array.isArray(rows)) continue;
    const have = new Set(store.get().map((x) => x.id));
    const add = rows.filter((x) => x && x.id && !have.has(x.id));
    if (add.length) {
      await store.set(store.get().concat(add).sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt))));
      out[name] = add.length;
    }
  }
  Object.assign(out, await CUST.restoreFromBackup((n) => { try { return read(n); } catch { return null; } }));
  Object.assign(out, await GROW.restoreFromBackup((n) => { try { return read(n); } catch { return null; } }));
  Object.assign(out, await SPIN.restoreFromBackup((n) => { try { return read(n); } catch { return null; } }));
  Object.assign(out, await BILLS.restoreFromBackup((n) => { try { return read(n); } catch { return null; } }));
  Object.assign(out, await CAFE.restoreFromBackup((n) => { try { return read(n); } catch { return null; } }));
  Object.assign(out, await FP.restoreFromBackup((n) => { try { return read(n); } catch { return null; } }));
  Object.assign(out, await IPAD.restoreFromBackup((n) => { try { return read(n); } catch { return null; } }));
  Object.assign(out, await OWNERAPP.restoreFromBackup((n) => { try { return read(n); } catch { return null; } }, (n) => { const e = zip.getEntry(base + n); return e ? e.getData() : null; }));
  Object.assign(out, await LETTERS.restoreFromBackup((n) => { try { return read(n); } catch { return null; } }, (n) => { const e = zip.getEntry(base + n); return e ? e.getData() : null; }));
  Object.assign(out, await STUDIO.restoreFromBackup((n) => { try { return read(n); } catch { return null; } }, (n) => { const e = zip.getEntry(base + n); return e ? e.getData() : null; }));
  const saved = read('content.json');
  if (saved && saved.brand && saved.menu) {
    delete saved.soldOut;
    delete saved.deliveryOff; delete saved.tables;
    const current = content.get();
    if (!listHistory().length) await addHistory({ at: new Date().toISOString(), by, note: 'Website before the backup was restored', changes: [] }, current);
    const next = fillDefaults(saved, freshDefaults());
    markFood(next);
    ensureSections(next);
    tidyEvents(next);
    ensurePrintMenu(next);
    cheesecakePounds(next);
    extraRules(next);
    creamCold(next);
    cafePhone(next);
    feeNote201(next);
    playLink13(next);
    deliveryCentre(next);
    googleReviewLink(next);
    plain27(next);
    next._rev = (current._rev || 1) + 1;
    const when = String(manifest.createdAt || '').slice(0, 10);
    await content.set(next);
    await addHistory({ at: new Date().toISOString(), by, note: `restored the backup from ${when}`, changes: describeChanges(current, next) }, next);
    out.website = true;
  }
  audit(by, 'backup-restored', String(manifest.createdAt || ''));
  return out;
}
function seedFiles() {
  try { return fs.readdirSync(SEED_DIR).filter((f) => /\.zip$/i.test(f)).sort(); } catch { return []; }
}
app.get('/api/admin/backup', admin, (req, res) => {
  const full = req.query.full === '1';
  audit('owner', full ? 'full-backup-downloaded' : 'website-backup-downloaded');
  res.set('Content-Type', 'application/zip');
  res.set('Content-Disposition', `attachment; filename="pick-me-${full ? 'full' : 'website'}-backup-${nepalDate()}.zip"`);
  res.send(makeBackup(full));
});
app.post('/api/admin/restore', admin, express.raw({ type: () => true, limit: '600mb' }), async (req, res) => {
  try { res.json({ ok: true, ...(await restoreBackup(req.body, 'owner')) }); } catch (e) { bad(res, e.message); }
});
app.get('/api/admin/seed', admin, (req, res) => {
  const done = meta.get().seedsUsed || [];
  const file = seedFiles().filter((f) => !done.includes(f)).pop();
  if (!file) return res.json({ file: null });
  try {
    const m = JSON.parse(new AdmZip(path.join(SEED_DIR, file)).getEntry('manifest.json').getData().toString('utf8'));
    res.json({ file, createdAt: m.createdAt });
  } catch { res.json({ file: null }); }
});
app.post('/api/admin/seed', admin, json, async (req, res) => {
  const file = seedFiles().find((f) => f === req.body.file);
  if (!file) return res.sendStatus(404);
  const m = meta.get();
  m.seedsUsed = (m.seedsUsed || []).concat(file);
  await meta.set(m);
  if (req.body.use === false) return res.json({ ok: true, skipped: true });
  try { res.json({ ok: true, ...(await restoreBackup(fs.readFileSync(path.join(SEED_DIR, file)), 'owner')) }); } catch (e) { bad(res, e.message); }
});

/* owner: saved pictures of the paper menu */
const PRINT_ID = /^\d{13}-[a-f0-9]{6}$/;
const printList = () => (meta.get().printMenus || []).filter((x) => x && PRINT_ID.test(x.id));
app.get('/api/admin/print-defaults', admin, (req, res) => res.json(freshDefaults().printMenu));
app.get('/api/admin/print-menus', admin, (req, res) => res.json(printList()));
app.post('/api/admin/print-menus', admin, express.raw({ type: () => true, limit: '40mb' }), async (req, res) => {
  if (sniffImage(req.body, false) !== 'png') return bad(res, 'The menu picture could not be made. Please try again.');
  const id = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  await fs.promises.writeFile(path.join(PRINTS, `${id}.png`), req.body);
  const w = req.body.readUInt32BE(16);
  const h = req.body.readUInt32BE(20);
  const m = meta.get();
  const list = [{ id, at: new Date().toISOString(), w, h, bytes: req.body.length, note: str(req.query.note, 80) }].concat(printList());
  // Keep the 60 newest pictures.
  for (const old of list.slice(60)) {
    fs.unlink(path.join(PRINTS, `${old.id}.png`), () => {});
    fs.unlink(path.join(PRINTS, `${old.id}-thumb.jpg`), () => {});
  }
  m.printMenus = list.slice(0, 60);
  await meta.set(m);
  audit('owner', 'paper-menu-picture-saved', id);
  res.json({ ok: true, id, w, h });
});
app.post('/api/admin/print-menus/:id/thumb', admin, rawImage, async (req, res) => {
  if (!PRINT_ID.test(req.params.id) || !printList().some((x) => x.id === req.params.id)) return res.sendStatus(404);
  if (sniffImage(req.body, false) !== 'jpg') return bad(res, 'Please send a JPG.');
  await fs.promises.writeFile(path.join(PRINTS, `${req.params.id}-thumb.jpg`), req.body);
  res.json({ ok: true });
});
app.get('/api/admin/print-menus/:file', admin, (req, res) => {
  const m = /^(\d{13}-[a-f0-9]{6})(-thumb)?\.(png|jpg)$/.exec(req.params.file);
  if (!m || (m[2] ? m[3] !== 'jpg' : m[3] !== 'png')) return res.sendStatus(404);
  const item = printList().find((x) => x.id === m[1]);
  if (!item) return res.sendStatus(404);
  if (req.query.download === '1') {
    const day = String(item.at).slice(0, 10);
    res.set('Content-Disposition', `attachment; filename="pick-me-menu-${day}-${m[1].slice(-6)}.png"`);
  }
  res.set('Cache-Control', 'private, max-age=86400');
  res.sendFile(path.join(PRINTS, req.params.file), (e) => { if (e && !res.headersSent) res.sendStatus(404); });
});
// 4 Dec 2026: the newest saved paper menu as a public picture (/menu.png), e.g. for the Google Business Profile's
// "menu photo". It is the same menu the website shows, so nothing private. CORS open so Google's page can fetch it.
app.get(['/menu.png', '/paper-menu.png'], (req, res) => {
  const newest = printList().slice().sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
  if (!newest) return res.sendStatus(404);
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Cache-Control', 'public, max-age=3600');
  res.sendFile(path.join(PRINTS, `${newest.id}.png`), (e) => { if (e && !res.headersSent) res.sendStatus(404); });
});
app.delete('/api/admin/print-menus/:id', admin, async (req, res) => {
  if (!PRINT_ID.test(req.params.id)) return res.sendStatus(404);
  const m = meta.get();
  m.printMenus = printList().filter((x) => x.id !== req.params.id);
  await meta.set(m);
  fs.unlink(path.join(PRINTS, `${req.params.id}.png`), () => {});
  fs.unlink(path.join(PRINTS, `${req.params.id}-thumb.jpg`), () => {});
  audit('owner', 'paper-menu-picture-deleted', req.params.id);
  res.json({ ok: true });
});

/* files */
// The phone app's web version (built from app/ by app/scripts/web-preview.sh), for testing on iPhone in Safari.
app.get(['/app-preview', '/app-preview/'], (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.sendFile(path.join(ROOT, 'public', 'app-preview', 'index.html'), (e) => { if (e && !res.headersSent) res.sendStatus(404); });
});
app.use('/uploads', express.static(UPLOADS, {
  maxAge: '30d',
  setHeaders: (res) => res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'"),
}));
app.use(express.static(path.join(ROOT, 'public'), {
  extensions: ['html'],
  index: false,
  setHeaders: (res, file) => { if (/\.(html|js|css)$/.test(file)) res.set('Cache-Control', 'no-cache'); },
}));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  const tooBig = err && err.type === 'entity.too.large';
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'That could not be read. Please try again.' });
  if (!tooBig) console.error(err);
  res.status(tooBig ? 413 : 500).json({ error: tooBig ? `That file is too large (${Math.max(1, Math.round((err.limit || 8 * 1048576) / 1048576))} MB at most).` : 'Something went wrong. Please try again.' });
});

(async function useSeedOnFreshStart() {
  const file = seedFiles().pop();
  if (!FRESH_START || !file) return;
  try {
    const out = await restoreBackup(fs.readFileSync(path.join(SEED_DIR, file)), 'setup');
    await meta.set(Object.assign(meta.get(), { seedsUsed: seedFiles() }));
    console.log(`Used the backup ${file}: ${out.photos} photos${out.website ? ', website content' : ''}.`);
  } catch (e) { console.error('Could not use the backup in seed/:', e.message); }
})();

const server = app.listen(PORT, () => console.log(`Pick Me Cafe is running on port ${PORT}. Data folder: ${DATA_DIR}`));
TOGETHER.attach(server);
