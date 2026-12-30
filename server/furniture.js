'use strict';
/*
 * Pick furniture (30 Dec 2026, owner: "make a section, different from now, minimal where you add beautiful chair, table,
 * decoration, etc from website and real aesthetic cafes, online stores, designer websites ... i will be able to select it,
 * view it even without 3D render"): photos of real pieces to look through and choose, with no 3D on the page. Owner logins only.
 *
 * - Page /admin/furniture/ (public/furniture.html, js/furniture.js, css/furniture.css). ?from=walk or ?from=new-cafe says which
 *   3D cafe it was opened from. Leaving the 3D page for this one ends the 3D altogether; it is an ordinary page change.
 * - The photos belong to the shops, designers and cafes, and this repository is public: the collection is NOT here. It comes as
 *   a ZIP { collection.json, photos/*.webp|jpg } to POST /api/3d-inbox/furniture with the sending key of walk.js, and lives in
 *   DATA_DIR/furniture/set-<version>/. Only pictures and facts are taken, never scripts or pages, so it shows at once.
 *   A new collection takes the place of the one before; that one is kept for pages that are still open.
 * - collection.json { items: [{ id, kind, name, maker, shop, url, from, price: { amount, currency, unit, seen }, w, d, h (metres), about,
 *   shape (id of the same piece in 3D, or ''), photos: [{ f, w, h }] }] }. Never a guessed price: no price = "Price at the shop".
 * - furniture-picks.json { <owner>: { walk: [{ id, at }], 'new-cafe': [...] } }. Each owner has their own; the page shows
 *   what the other one chose. The page also writes its picks to localStorage pm_furniture_picks, which the 3D cafes read.
 */
const fs = require('fs');
const path = require('path');

const CAFES = ['new-cafe', 'walk'];
const KINDS = ['chair', 'stool', 'table', 'sofa', 'hang', 'wlamp', 'lamp', 'mirror', 'vase', 'pot', 'cushion', 'rug', 'decor', 'cafe'];
const ID = /^[a-z0-9][a-z0-9-]{1,59}$/;
const VERSION = /^[a-z0-9]{6,14}$/;
const PHOTO = /^[a-z0-9][a-z0-9-]{0,79}\.(webp|jpg)$/;
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";

module.exports = function furniture(x) {
  const { app, express, Store, str, bad, admin, audit, who, DATA_DIR, sender, keyUsed, page, owners } = x;
  const { adminPage, zipData, planBundle } = require('./zip-site')({ str, admin, what: 'furniture', kinds: 'collection.json and photos', back: 'Pick furniture', locked: 'This page is private.' });
  const PAGE = page.replace(/<script>window.PM_V[^<]*<\/script>\n?/, ''); // this page allows no inline script
  const DIR = path.join(DATA_DIR, 'furniture');
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const store = new Store('furniture.json', { current: '', previous: '', items: [] });
  const picks = new Store('furniture-picks.json', {}, { soft: true });
  const folder = (v) => path.join(DIR, `set-${v}`);
  const known = (v) => { const d = store.get(); return VERSION.test(v) && (v === d.current || v === d.previous); };
  function tidy() {
    for (const f of fs.readdirSync(DIR)) if (/^set-/.test(f) && !known(f.slice(4))) fs.rmSync(path.join(DIR, f), { recursive: true, force: true });
  }
  tidy();

  /* ---------- a collection comes in ---------- */
  const no = (m) => { throw new Error(m); };
  const size = (v) => (Number(v) > 0 && Number(v) < 20 ? Math.round(Number(v) * 1000) / 1000 : 0);
  const link = (u) => { try { const l = new URL(String(u)); return l.protocol === 'https:' && !l.username ? l.href.slice(0, 600) : ''; } catch { return ''; } };
  function readItems(list, photos) {
    if (!Array.isArray(list) || !list.length || list.length > 500) no('collection.json has no list of pieces.');
    const seen = new Set();
    return list.map((r) => {
      const id = String((r && r.id) || '');
      if (!ID.test(id) || seen.has(id)) no(`"${str(id, 60)}" is not a usable id, or it is there twice.`);
      seen.add(id);
      if (!KINDS.includes(r.kind)) no(`"${id}" is of a kind this page does not know.`);
      const pics = (Array.isArray(r.photos) ? r.photos : []).slice(0, 8).map((p) => ({ f: String(p && p.f), w: Math.round(Number(p && p.w)), h: Math.round(Number(p && p.h)) }));
      if (!pics.length || pics.some((p) => !photos.has(p.f) || !(p.w > 0) || !(p.h > 0))) no(`"${id}" has no photo, or one that is not in the ZIP.`);
      const p = r.price, price = p && Number(p.amount) > 0 && /^[A-Z]{3}$/.test(p.currency) ? { amount: Number(p.amount), currency: p.currency, unit: str(p.unit, 40), seen: str(p.seen, 10) } : null;
      return { id, kind: r.kind, name: str(r.name, 90) || no(`"${id}" has no name.`), maker: str(r.maker, 80), shop: str(r.shop, 80), url: link(r.url), from: str(r.from, 20), price,
        w: size(r.w), d: size(r.d), h: size(r.h), about: str(r.about, 300), shape: str(r.shape, 40), photos: pics };
    });
  }
  let busy = false;
  app.post('/api/3d-inbox/furniture', sender, express.raw({ type: () => true, limit: '60mb' }), async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) return bad(res, 'Send the ZIP of the furniture collection.');
    if (busy) return res.status(409).json({ error: 'Another change is going on. Please wait a moment.' });
    busy = true;
    const version = Date.now().toString(36), to = folder(version);
    try {
      const { plan } = planBundle(req.body, 'collection.json', 1200);
      const photos = new Set();
      for (const q of plan) {
        if (q.rel === 'collection.json') continue;
        if (q.parts.length !== 2 || q.parts[0] !== 'photos' || !PHOTO.test(q.parts[1])) no(`"${str(q.rel, 80)}" cannot be part of the collection.`);
        photos.add(q.parts[1]);
      }
      let data;
      try { data = JSON.parse(zipData(req.body, plan.find((q) => q.rel === 'collection.json').e).toString('utf8')); } catch { no('collection.json in the ZIP could not be read.'); }
      const items = readItems(data && data.items, photos);
      await fs.promises.mkdir(to, { recursive: true, mode: 0o700 });
      for (const q of plan) if (q.parts[0] === 'photos') await fs.promises.writeFile(path.join(to, q.parts[1]), zipData(req.body, q.e), { mode: 0o600, flag: 'wx' });
      await store.set({ current: version, previous: store.get().current || '', at: new Date().toISOString(), items });
      try { tidy(); } catch (e) { console.error('Furniture: old copy not removed:', e.message); }
      await keyUsed();
      audit('cloud key', 'furniture-sent', `${items.length} pieces`);
      res.json({ ok: true, version, items: items.length, photos: photos.size });
    } catch (e) {
      await fs.promises.rm(to, { recursive: true, force: true }).catch(() => {});
      if (e && e.code) { console.error('Furniture upload failed:', e.message); return bad(res, 'That collection could not be put on the server. Please try again.'); }
      bad(res, e.message);
    } finally { busy = false; }
  }, (err, req, res, next) => { // eslint-disable-line no-unused-vars
    const big = err && err.type === 'entity.too.large';
    res.status(big ? 413 : 400).json({ error: big ? 'That ZIP is too large (60 MB at most).' : 'The upload could not be read.' });
  });

  /* ---------- the page and its photos ---------- */
  const noStore = (req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); };
  app.get(['/admin/furniture', '/admin/furniture/'], (req, res, next) => { res.set({ 'Cache-Control': 'private, no-cache', 'X-Robots-Tag': 'noindex, nofollow' }); next(); }, adminPage, (req, res) => {
    res.set('Content-Security-Policy', CSP);
    res.type('html').send(PAGE);
  });
  app.get('/api/admin/furniture/photo/:version/:file', noStore, admin, (req, res) => {
    const { version, file } = req.params;
    if (!known(version) || !PHOTO.test(file)) return res.status(404).type('txt').send('Not found.');
    res.set({ 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin' });
    res.sendFile(file, { root: folder(version), cacheControl: false }, (e) => { if (e && !res.headersSent) res.status(404).set('Cache-Control', 'no-store').type('txt').send('Not found.'); });
  });

  /* ---------- choosing ---------- */
  const mine = (req) => (req.session.owner ? String(req.session.owner.id) : 'main');
  const nameOf = (id) => (id === 'main' ? 'Arpana' : String((owners().find((o) => String(o.id) === id) || {}).name || '').trim().split(/\s+/)[0]);
  const listOf = (id, cafe) => ((picks.get()[id] || {})[cafe] || []);
  const both = (id) => Object.fromEntries(CAFES.map((c) => [c, listOf(id, c)]));
  app.get('/api/admin/furniture', noStore, admin, (req, res) => {
    const d = store.get(), me = mine(req);
    res.json({
      version: d.current || '', at: d.at || '', items: d.items || [], me: nameOf(me), picks: both(me),
      others: Object.keys(picks.get()).filter((id) => id !== me && nameOf(id)).map((id) => ({ name: nameOf(id), picks: both(id) })),
    });
  });
  // One piece at a time, so two devices never write over each other's list.
  app.put('/api/admin/furniture/pick', noStore, admin, express.json({ limit: '2kb' }), async (req, res) => {
    const { cafe, id, on } = req.body || {};
    if (!CAFES.includes(cafe) || !ID.test(String(id)) || typeof on !== 'boolean') return bad(res, 'That could not be saved.');
    if (on && !(store.get().items || []).some((i) => i.id === id)) return bad(res, 'That piece is no longer in the collection. Reload the page.');
    const me = mine(req), old = picks.get()[me] || {};
    const rest = listOf(me, cafe).filter((p) => p.id !== id), was = listOf(me, cafe).find((p) => p.id === id);
    const next = on ? [...rest, was || { id, at: new Date().toISOString() }].sort((a, b) => (a.at < b.at ? -1 : 1)).slice(-300) : rest;
    await picks.set({ ...picks.get(), [me]: { ...old, [cafe]: next } });
    res.json({ ok: true, picks: both(me) });
  });
};
