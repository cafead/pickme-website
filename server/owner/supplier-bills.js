'use strict';
/*
 * Supplier bills (owner's extra 3, 28 Dec 2026: "Supplier bill by photo: the app reads the items and prices and warns when a
 * price goes up"). Owner only, used by the iPad app's part "supplierbills".
 *
 * - A bill starts as a draft: photos or a PDF (kept in DATA_DIR/supplier-bills, given only to an owner's login), read by Claude
 *   (supplier-read.js) or written by hand. Nothing counts until Arpana saves it.
 * - Saving can, each by her tick: add what came to the supplies, write the payment in the expenses, and give the new prices to
 *   the dish costs (app.locals.ownerProfit, when that part is there).
 * - Those three are done through the cafe's own routes, as if she had typed them there. Every step is written down on the bill
 *   first (`ops`), carries its own number ("SB-0007-2") into the note of what it makes, and is looked for before it is done
 *   again: a double tap, a lost answer or a restart in the middle never counts money or stock twice. Correcting or deleting a
 *   bill works out what is different from what was already done and does only that.
 *
 * Files: supplier-bills.json { next, bills[], suppliers[] } (every backup) and the folder supplier-bills/ (full backups).
 * A bill: { id, no, status draft|saved, files[{file,mime,name,size}], supplierId, supplier, phone, pan, date (English), billNo,
 *   lines[{id,name,meaning,qty,unit,price,total,sure,why,supplyId,supplyName,supplyUnit,per,ingredientId}], discount, vat, total,
 *   due, note, toStock, toPrices, pays[{id,amount,method,day,expense}], ops[], read, createdAt, savedAt, by, deletedAt }
 */
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const M = require('./supplier-sums');
const reader = require('./supplier-read');
const zipTo = require('./zip-to');

const { r2, has, norm, unitOf } = M;
const { BS } = reader;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const FILE = /^bill-[a-z0-9]{8,40}\.(pdf|jpg|png|webp)$/;
const KEEP_DELETED = 30 * 864e5;
const MAX_FILES = 8;
const BIG = { g: 'kg', ml: 'litre' };

module.exports = function supplierBills(x) {
  const { app, Store, json, str, bad, admin, audit, who, express, DATA_DIR, claude } = x;
  const P = '/api/admin/supplier-bills';
  const DIR = path.join(DATA_DIR, 'supplier-bills');
  fs.mkdirSync(DIR, { recursive: true });
  const store = new Store('supplier-bills.json', { next: 1, bills: [], suppliers: [] });
  const read = reader({ claude });
  const now = () => new Date().toISOString();
  const npDay = (iso) => new Date((iso ? Date.parse(iso) : Date.now()) + 345 * 60e3).toISOString().slice(0, 10);
  const id = (p) => `${p}${Date.now().toString(36)}${crypto.randomBytes(4).toString('hex')}`;
  const okId = (v) => (/^[a-z0-9]{6,40}$/i.test(String(v || '')) ? String(v) : '');
  const data = () => store.get();
  const find = (v) => data().bills.find((b) => b.id === v);
  const gone = (res) => res.status(404).json({ error: 'That bill is not here any more.' });
  const profit = () => app.locals.ownerProfit || null;
  let made = null; // the price history, worked out again after each change
  const save = () => { made = null; return store.set(data()); };
  const history = () => { if (!made) made = M.things(data().bills); return made; };
  const saved = () => data().bills.filter((b) => b.status === 'saved' && !b.deletedAt);

  // What a file really is, from its first bytes (the same check as the letters).
  function sniff(buf) {
    if (!buf || buf.length < 12) return null;
    if (buf.slice(0, 5).toString() === '%PDF-') return ['pdf', 'application/pdf'];
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return ['jpg', 'image/jpeg'];
    if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ['png', 'image/png'];
    if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return ['webp', 'image/webp'];
    return null;
  }
  // The cafe's own routes, asked with the same sign-in as the request being answered.
  function cafe(req, method, url, body) {
    return new Promise((ok, no) => {
      const text = body ? JSON.stringify(body) : '';
      const q = http.request({ host: '127.0.0.1', port: req.cafePort, method, path: url, timeout: 15000, headers: { host: req.headers.host || 'localhost', 'x-pm-auth': req.headers['x-pm-auth'] || '', cookie: req.headers.cookie || '', ...(text ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text) } : {}) } }, (r) => {
        let t = ''; r.setEncoding('utf8'); r.on('data', (c) => { t += c; });
        r.on('end', () => { let d = {}; try { d = JSON.parse(t); } catch { /* not JSON */ } if (r.statusCode < 400) return ok(d); return no(Object.assign(new Error(d.error || 'The cafe\'s server could not do this step.'), { status: r.statusCode })); });
      });
      q.on('timeout', () => q.destroy(new Error('timeout')));
      q.on('error', () => no(Object.assign(new Error('The cafe\'s server did not answer. Try this step again.'), { status: 0 })));
      q.end(text);
    });
  }
  // The server's own port, noted when the question arrives: once the app has gone, its connection no longer knows it, and the
  // remaining steps of the bill still have to be done.
  app.use(P, (req, res, next) => { req.cafePort = req.socket.localPort; next(); });
  const supplies = (req) => cafe(req, 'GET', '/api/desk/supplies').then((d) => d.items || []).catch(() => []);
  // One change to a bill at a time.
  const locks = new Map();
  function alone(key, run) {
    const p = (locks.get(key) || Promise.resolve()).then(run, run);
    const end = p.catch(() => {}); locks.set(key, end);
    end.then(() => { if (locks.get(key) === end) locks.delete(key); });
    return p;
  }

  /* ---------- suppliers ---------- */
  const sup = (v) => data().suppliers.find((s) => s.id === v);
  const byName = (name, pan) => { const n = norm(name); return (pan && data().suppliers.find((s) => s.pan && s.pan === pan)) || (n && data().suppliers.find((s) => norm(s.name) === n || (s.also || []).some((a) => norm(a) === n))) || null; };
  function supplierFor(b, by) {
    let s = sup(b.supplierId) || byName(b.supplier, b.pan);
    if (!s) { s = { id: id('s'), name: b.supplier, phone: b.phone || '', pan: b.pan || '', note: '', also: [], at: now(), by }; data().suppliers.push(s); }
    if (!s.phone && b.phone) s.phone = b.phone;
    if (!s.pan && b.pan) s.pan = b.pan;
    // The way the paper writes this shop's name is remembered, so the next bill finds it.
    for (const w of [b.supplier, b.read && b.read.supplier, b.read && b.read.supplierWritten]) if (w && norm(w) !== norm(s.name) && !(s.also || []).some((a) => norm(a) === norm(w)) && !byName(w)) s.also = [...(s.also || []), w].slice(-12);
    return s;
  }

  /* ---------- one bill ---------- */
  const num = (v, max = 1e7, places = 100) => { if (v === null || v === undefined || v === '' || typeof v === 'object') return null; const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * places) / places : null; };
  function take(b, f) { // what the app may change on a bill
    if (f.supplierId !== undefined) b.supplierId = sup(f.supplierId) ? f.supplierId : '';
    if (f.supplier !== undefined) b.supplier = str(f.supplier, 80);
    if (b.supplierId) b.supplier = sup(b.supplierId).name;
    if (f.phone !== undefined) b.phone = str(f.phone, 40);
    if (f.pan !== undefined) b.pan = str(f.pan, 20).replace(/\D/g, '').slice(0, 9);
    if (f.date !== undefined) b.date = DAY.test(f.date) && Number.isFinite(Date.parse(f.date)) ? f.date : '';
    if (f.due !== undefined) b.due = DAY.test(f.due) ? f.due : '';
    if (f.way !== undefined) b.way = ['cash', 'online', 'none'].includes(f.way) ? f.way : ''; // how she says it was paid, until the bill is saved
    if (f.billNo !== undefined) b.billNo = str(f.billNo, 40);
    if (f.note !== undefined) b.note = str(f.note, 400);
    for (const k of ['discount', 'vat', 'total']) if (f[k] !== undefined) b[k] = num(f[k]);
    if (f.unsure && typeof f.unsure === 'object') b.unsure = Object.fromEntries(Object.entries(f.unsure).slice(0, 8).filter(([, v]) => v).map(([k, v]) => [str(k, 20), str(v, 160)]));
    if (Array.isArray(f.lines)) {
      b.lines = f.lines.filter((l) => l && typeof l === 'object').slice(0, 150).map((l) => ({
        id: okId(l.id) || id('l'), name: str(l.name, 120), meaning: str(l.meaning, 120), qty: num(l.qty, 1e6, 1000), unit: unitOf(str(l.unit, 20)), price: num(l.price), total: num(l.total),
        sure: ['sure', 'check', 'guess'].includes(l.sure) ? l.sure : 'sure', why: str(l.why, 160), supplyId: str(l.supplyId, 40), supplyName: str(l.supplyName, 60), supplyUnit: str(l.supplyUnit, 20), per: num(l.per, 1e6, 1e6) || null, ingredientId: str(l.ingredientId, 60), ...(l.skip ? { skip: true } : {}),
      }));
    }
    return b;
  }
  const paid = (b) => r2((b.pays || []).reduce((n, p) => n + p.amount, 0));
  const left = (b) => r2((b.total || 0) - paid(b));
  const unpaid = (b) => b.status === 'saved' && !b.deletedAt && left(b) > 0;
  const busy = (b) => Boolean(b.reading && Date.now() - Date.parse(b.reading.at) < 6 * 60e3); // a restart leaves it behind
  // What this supplier's bills were matched to before, so she does it once.
  function remembered(b, l) {
    const words = [norm(l.name), norm(l.meaning)].filter(Boolean);
    if (!words.length) return null;
    const hit = (o) => words.includes(norm(o.name)) || (o.meaning && words.includes(norm(o.meaning)));
    const s = b.supplierId || (byName(b.supplier, b.pan) || {}).id;
    let other = null;
    for (const o of saved().sort((p, q) => String(q.savedAt).localeCompare(String(p.savedAt)))) {
      if (o.id === b.id || (other && o.supplierId !== s)) continue;
      const m = o.lines.find((q) => hit(q) && (q.supplyId || q.ingredientId || q.skip));
      if (m && o.supplierId === s) return m;
      if (m && !other) other = m;
    }
    return other;
  }
  const same = (a, b) => a && b && norm(a) === norm(b);
  function guess(b, l, list) {
    const old = remembered(b, l);
    if (old && old.skip) return { skip: true };
    const it = (old && list.find((s) => s.id === old.supplyId)) || list.find((s) => same(s.name, l.supply) || same(s.name, l.meaning) || same(s.name, l.name));
    const ing = old && old.ingredientId ? old.ingredientId : '';
    if (!it) return ing ? { ingredientId: ing } : null;
    return { supplyId: it.id, supplyName: it.name, supplyUnit: it.unit, per: old && old.supplyId === it.id && old.unit === l.unit ? old.per : M.turn(l.unit, it.unit), ingredientId: ing };
  }

  // Everything worth saying about a bill while she checks it.
  async function checks(req, b, list) {
    const s = M.sums(b); const all = history(); const today = npDay();
    const lines = {};
    for (const l of b.lines) {
      const out = {}; const off = M.lineOff(l); if (off !== null) out.made = off;
      const p = M.priceOf(b, l, s.factor);
      if (p) { const w = M.before(all.get(p.key), b, p.price); out.price = p.price; out.unit = p.unit; out.key = p.key; if (w) out.before = w; }
      if (l.supplyId && !M.perOf(l)) out.per = true; // how many of the cafe's units are in one of these?
      if (l.supplyId && M.perOf(l) && l.qty > 0) out.adds = r2(l.qty * M.perOf(l));
      const ing = dish(l); if (ing) { out.dish = ing.name; if (!sized(l)) out.dishOff = true; }
      if (!l.supplyId && !l.skip) { const g = guess(b, l, list || []); if (g && g.supplyId) out.maybe = g; }
      if (Object.keys(out).length) lines[l.id] = out;
    }
    const sid = b.supplierId || (byName(b.supplier, b.pan) || {}).id;
    const twins = !b.total ? [] : saved().filter((o) => o.id !== b.id && o.supplierId === sid && ((b.billNo && norm(o.billNo) === norm(b.billNo) && (!b.date || !o.date || Math.abs(Date.parse(o.date) - Date.parse(b.date)) < 200 * 864e5)) || (o.date === b.date && o.total === b.total))).slice(0, 3).map(row);
    // The same money may already be in the expenses, written by staff on the day it was paid.
    let spent = [];
    if (b.total > 0) {
      const from = b.date && b.date <= today ? b.date : today; const upto = npDay(new Date(Date.parse(from) + 45 * 864e5).toISOString());
      const own = new Set(data().bills.flatMap((o) => (o.pays || []).map((p) => p.expenseId)).filter(Boolean));
      const d = await cafe(req, 'GET', `/api/desk/expenses?from=${npDay(new Date(Date.parse(from) - 3 * 864e5).toISOString())}&to=${upto}`).catch(() => null);
      spent = ((d && d.rows) || []).filter((r) => !r.void && Math.abs(r.amount - b.total) <= 1 && !own.has(r.id) && !/^SB-\d+-\d+/.test(r.note)).slice(0, 3).map((r) => ({ id: r.id, day: r.day, what: r.what, name: r.name, amount: r.amount, method: r.method }));
    }
    return { ...s, lines, twins, spent, dateOdd: !b.date ? '' : b.date > today ? 'future' : Date.parse(today) - Date.parse(b.date) > 200 * 864e5 ? 'old' : '' };
  }

  function row(b) {
    const ups = b.status === 'saved' ? rises(b) : [];
    return { id: b.id, no: b.no, status: b.status, supplierId: b.supplierId || '', supplier: b.supplier || '', date: b.date || '', billNo: b.billNo || '', total: b.total || 0, left: b.status === 'saved' ? left(b) : 0, due: b.due || '', late: unpaid(b) && Boolean(b.due) && b.due < npDay(), lines: b.lines.length, files: b.files.length, ups: ups.length, reading: busy(b), fault: (b.readError || {}).text || (b.reading && !busy(b) ? 'The reading was cut off. Start it again.' : ''), stuck: (b.ops || []).some((o) => o.state === 'failed'), createdAt: b.createdAt, deletedAt: b.deletedAt || '' };
  }
  const rises = (b) => { const { factor } = M.sums(b); const all = history(); return b.lines.map((l) => { const p = M.priceOf(b, l, factor); const w = p && M.before(all.get(p.key), b, p.price); return w && w.moved && w.pct > 0 ? { lineId: l.id, key: p.key, name: p.name, unit: p.unit, price: p.price, ...w } : null; }).filter(Boolean); };
  async function view(req, b, list) {
    const it = list || await supplies(req);
    return {
      ...row(b), phone: b.phone || '', pan: b.pan || '', discount: b.discount, vat: b.vat, note: b.note || '', way: b.way || '', unsure: b.unsure || {}, lines: b.lines, total: b.total,
      files: b.files.map((f) => ({ url: `${P}/file/${f.file}`, file: f.file, mime: f.mime, name: f.name || '', size: f.size })),
      read: b.read ? { at: b.read.at, careful: b.read.careful, note: b.read.note, dateWritten: b.read.dateWritten, credit: b.read.credit } : null, readAt: b.reading ? b.reading.at : '', readCareful: Boolean(b.reading && b.reading.careful), errorCode: (b.readError || {}).code || '',
      pays: (b.pays || []).map(({ id: i, amount, method, day, expense, expenseId, byName: n }) => ({ id: i, amount, method, day, expense, inExpenses: Boolean(expenseId), name: n || '' })), paid: paid(b), left: left(b), toStock: b.toStock !== false, toPrices: b.toPrices !== false,
      ops: (b.ops || []).map((o) => ({ id: o.id, kind: o.kind, name: o.name, qty: o.qty, unit: o.unit, amount: o.amount, method: o.method, price: o.price, state: o.state, error: o.error || '', at: o.at })),
      checks: await checks(req, b, it), savedAt: b.savedAt || '', savedBy: b.savedBy || '', fixedAt: b.fixedAt || '',
    };
  }

  /* ---------- lists ---------- */
  const monthOf = (day) => { const d = BS.toBS(day); return d ? `${d.y}-${String(d.m).padStart(2, '0')}` : ''; };
  const step = (m, n) => { const [y, k] = m.split('-').map(Number); const t = y * 12 + k - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
  function month(m) {
    const [y, k] = m.split('-').map(Number); const from = BS.toAD(y, k, 1); const [ny, nk] = step(m, 1).split('-').map(Number);
    return { id: m, name: `${BS.MONTHS[k - 1]} ${y}`, from, to: new Date(Date.parse(BS.toAD(ny, nk, 1)) - 864e5).toISOString().slice(0, 10) };
  }
  const sumOf = (list) => r2(list.reduce((n, b) => n + (b.total || 0), 0));
  function perSupplier(list) {
    const by = new Map();
    for (const b of list) { const r = by.get(b.supplierId) || { id: b.supplierId, name: (sup(b.supplierId) || {}).name || b.supplier, total: 0, count: 0 }; r.total = r2(r.total + b.total); r.count += 1; by.set(b.supplierId, r); }
    return [...by.values()].sort((a, b) => b.total - a.total);
  }
  // How well the reading does on this cafe's real bills: lines that needed no correction, of the last 30 bills that were read.
  function record() {
    const list = saved().filter((b) => b.read && b.read.score).sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt))).slice(0, 30);
    return { bills: list.length, lines: list.reduce((n, b) => n + b.read.score.lines, 0), right: list.reduce((n, b) => n + b.read.score.right, 0) };
  }
  const claudeNow = () => { const s = claude.state(); return { on: s.on, usedUp: s.on && s.usd >= s.limit, usd: s.usd, limit: s.limit, here: Math.round((s.parts['supplier-bills'] || 0) * 100) / 100, record: record() }; };
  app.get(P, admin, (req, res) => {
    const today = npDay(); const cur = monthOf(today) || '2083-01';
    const m = /^20(8[2-9])-(0[1-9]|1[0-2])$/.test(String(req.query.month || '')) ? String(req.query.month) : cur;
    const all = saved(); const span = month(m); const inside = (s) => all.filter((b) => b.date >= s.from && b.date <= s.to);
    const q = norm(str(req.query.q || '', 60)); const list = inside(span);
    const newest = (a, b) => b.date.localeCompare(a.date) || String(b.savedAt).localeCompare(String(a.savedAt));
    let rows;
    if (q) {
      const words = q.split(' ');
      rows = all.sort(newest).map((b) => {
        const top = norm(`${b.supplier} ${b.no} ${b.billNo} ${b.note} ${b.total}`); const hits = b.lines.filter((l) => words.some((w) => norm(`${l.name} ${l.meaning} ${l.supplyName}`).includes(w)));
        const text = `${top} ${hits.map((l) => norm(`${l.name} ${l.meaning} ${l.supplyName}`)).join(' ')}`;
        return words.every((w) => text.includes(w)) ? { ...row(b), found: hits.slice(0, 3).map((l) => l.meaning || l.name) } : null;
      }).filter(Boolean).slice(0, 120);
    } else rows = list.sort(newest).map(row);
    const due = all.filter(unpaid).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || a.date.localeCompare(b.date));
    const first = all.reduce((d, b) => (b.date < d ? b.date : d), today);
    res.json({
      today, q, month: { ...span, total: sumOf(list), count: list.length, before: step(m, -1) >= '2082-01' ? { id: step(m, -1), total: sumOf(inside(month(step(m, -1)))) } : null, after: m < cur ? step(m, 1) : '', older: monthOf(first) < m, suppliers: perSupplier(list) },
      rows, drafts: data().bills.filter((b) => b.status === 'draft' && !b.deletedAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(row),
      unpaid: due.map(row), owed: r2(due.reduce((n, b) => n + left(b), 0)), count: all.length, rising: thingRows().filter((t) => t.rising).length,
      deleted: data().bills.filter((b) => b.deletedAt && b.status === 'saved').map(row), claude: claudeNow(),
    });
  });
  // For the number beside the part's name: drafts to check, and bills that are late.
  app.get(`${P}/count`, admin, (req, res) => { const live = data().bills.filter((b) => !b.deletedAt); res.json({ drafts: live.filter((b) => b.status === 'draft' && !busy(b)).length, late: live.filter((b) => unpaid(b) && b.due && b.due < npDay()).length }); });
  function thingRows() {
    const near = npDay(new Date(Date.now() - 60 * 864e5).toISOString());
    return [...history().values()].map((t) => { const r = t.rows; const n = r[r.length - 1]; const mv = M.lastMove(r); return { key: t.key, name: t.name, unit: t.unit, price: n.price, date: n.date, supplier: n.supplier, times: r.length, prices: r.slice(-12).map((q) => q.price), move: mv, rising: Boolean(mv && mv.pct > 0 && mv.since >= near) }; });
  }
  app.get(`${P}/things`, admin, (req, res) => res.json({ rows: thingRows().sort((a, b) => Number(b.rising) - Number(a.rising) || (a.rising ? b.move.pct - a.move.pct : a.name.localeCompare(b.name))) }));
  app.get(`${P}/thing`, admin, (req, res) => {
    const t = history().get(String(req.query.key || ''));
    if (!t) return res.status(404).json({ error: 'There is no price for this any more. Its bill was changed or deleted.' });
    const last = new Map(); for (const r of t.rows) last.set(r.supplierId, r);
    const year = t.rows.filter((r) => Date.parse(npDay()) - Date.parse(r.date) < 365 * 864e5);
    res.json({ key: t.key, name: t.name, unit: t.unit, move: M.lastMove(t.rows), rows: t.rows.slice(-200), suppliers: [...last.values()].map((r) => ({ id: r.supplierId, name: r.supplier, price: r.price, date: r.date })).sort((a, b) => a.price - b.price), year: { qty: r2(year.reduce((n, r) => n + r.qty, 0)), money: r2(year.reduce((n, r) => n + r.qty * r.price, 0)) } });
  });
  app.get(`${P}/suppliers`, admin, (req, res) => {
    const all = saved();
    res.json({ rows: data().suppliers.map((s) => { const own = all.filter((b) => b.supplierId === s.id); const yr = own.filter((b) => Date.parse(npDay()) - Date.parse(b.date) < 365 * 864e5); return { id: s.id, name: s.name, phone: s.phone || '', count: own.length, year: sumOf(yr), owed: r2(own.filter(unpaid).reduce((n, b) => n + left(b), 0)), last: own.reduce((d, b) => (b.date > d ? b.date : d), '') }; }).sort((a, b) => b.year - a.year || a.name.localeCompare(b.name)) });
  });
  app.get(`${P}/supplier/:id`, admin, (req, res) => {
    const s = sup(req.params.id); if (!s) return res.status(404).json({ error: 'That supplier is not in the list any more.' });
    const own = saved().filter((b) => b.supplierId === s.id).sort((a, b) => b.date.localeCompare(a.date));
    const cur = monthOf(npDay()) || '2083-01';
    const months = Array.from({ length: 6 }, (_, i) => step(cur, i - 5)).filter((m) => m >= '2082-01').map((m) => { const p = month(m); return { id: m, name: p.name, total: sumOf(own.filter((b) => b.date >= p.from && b.date <= p.to)) }; });
    res.json({ ...s, count: own.length, all: sumOf(own), owed: r2(own.filter(unpaid).reduce((n, b) => n + left(b), 0)), months, bills: own.slice(0, 200).map(row), things: thingRows().filter((t) => { const r = history().get(t.key).rows; return r[r.length - 1].supplierId === s.id; }).sort((a, b) => a.name.localeCompare(b.name)) });
  });
  app.patch(`${P}/supplier/:id`, admin, json, async (req, res) => {
    const s = sup(req.params.id); if (!s) return res.status(404).json({ error: 'That supplier is not in the list any more.' });
    const f = req.body || {};
    if (f.name !== undefined) {
      const n = str(f.name, 80); if (!n) return bad(res, 'Write the supplier\'s name.');
      const o = data().suppliers.find((q) => q !== s && norm(q.name) === norm(n)); if (o) return res.status(409).json({ error: `${o.name} is already in the list. Join the two instead.`, code: 'twin', id: o.id });
      s.name = n; for (const b of data().bills) if (b.supplierId === s.id) b.supplier = n;
    }
    for (const [k, max] of [['phone', 40], ['note', 300]]) if (f[k] !== undefined) s[k] = str(f[k], max);
    if (f.pan !== undefined) s.pan = str(f.pan, 20).replace(/\D/g, '').slice(0, 9);
    await save(); res.json(s);
  });
  // Two entries for one shop (once in Nepali, once in English): all bills go to the one that stays.
  app.post(`${P}/supplier/:id/join`, admin, json, async (req, res) => {
    const s = sup(req.params.id), to = sup((req.body || {}).into); if (!s || !to || s === to) return bad(res, 'Choose the other supplier.');
    for (const b of data().bills) if (b.supplierId === s.id) { b.supplierId = to.id; b.supplier = to.name; }
    to.also = [...new Set([...(to.also || []), s.name, ...(s.also || [])])].slice(-12); to.phone = to.phone || s.phone; to.pan = to.pan || s.pan; to.note = [to.note, s.note].filter(Boolean).join('. ').slice(0, 300);
    data().suppliers = data().suppliers.filter((q) => q !== s);
    await save(); audit(who(req), 'supplier-joined', `${s.name} into ${to.name}`); res.json(to);
  });

  /* ---------- drafts: photos, reading, checking ---------- */
  app.get(`${P}/setup`, admin, async (req, res) => {
    res.json({ units: M.UNITS, supplies: (await supplies(req)).map((s) => ({ id: s.id, name: s.name, unit: s.unit, group: s.group, left: s.left })), suppliers: data().suppliers.map((s) => ({ id: s.id, name: s.name, phone: s.phone || '' })).sort((a, b) => a.name.localeCompare(b.name)), ingredients: (dishes() || []).map((i) => ({ id: i.id, name: i.name, unit: i.unit, supplyId: i.supplyId || '' })), costs: Boolean(dishes()), claude: claudeNow() });
  });
  // The app makes the id, so a tap that is sent twice makes one bill.
  app.post(P, admin, json, async (req, res) => {
    const want = okId((req.body || {}).id) || id('b'); const old = find(want);
    if (old) return res.json(await view(req, old));
    if (data().bills.filter((b) => b.status === 'draft' && !b.deletedAt).length >= 60) return bad(res, 'There are 60 bills waiting to be checked. Check or delete some first.');
    const b = { id: want, no: '', status: 'draft', files: [], supplier: '', supplierId: '', date: '', billNo: '', lines: [], discount: null, vat: null, total: null, pays: [], ops: [], createdAt: now(), by: who(req) };
    take(b, req.body || {}); data().bills.push(b); await save();
    res.json(await view(req, b));
  });
  // A full camera photo becomes 2200 px at most: every word stays readable, and it takes a tenth of the room.
  const ROOM = 1.5e9;
  const used = () => fs.readdirSync(DIR).reduce((n, f) => { try { return n + fs.statSync(path.join(DIR, f)).size; } catch { return n; } }, 0);
  async function smaller(buf, t) {
    if (t[0] === 'pdf' || buf.length < 1.2e6) return [buf, t];
    try {
      const out = await require('sharp')(buf, { failOn: 'none' }).rotate().resize(2200, 2200, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
      return out.length < buf.length ? [out, ['jpg', 'image/jpeg']] : [buf, t];
    } catch { return [buf, t]; } // as it came
  }
  const raw = express.raw({ type: () => true, limit: '12mb' });
  app.post(`${P}/:id/file`, admin, raw, (req, res) => alone(req.params.id, async () => {
    const b = find(req.params.id); if (!b || b.deletedAt) return gone(res);
    const key = okId(req.query.fid); if (key && b.files.some((f) => f.key === key)) return res.json(await view(req, b));
    if (b.files.length >= MAX_FILES) return bad(res, `A bill can have ${MAX_FILES} photos.`);
    let buf = Buffer.isBuffer(req.body) ? req.body : null; let t = buf ? sniff(buf) : null; if (!t) return bad(res, 'Please choose a photo (JPG, PNG) or a PDF.');
    [buf, t] = await smaller(buf, t);
    if (used() + buf.length > ROOM) return res.status(507).json({ error: 'The room for bill photos is full. Download them under Supplier bills, then delete old bills. This bill can be written by hand.', code: 'full' });
    const file = `bill-${id('').toLowerCase()}.${t[0]}`;
    await fs.promises.writeFile(path.join(DIR, file), buf, { mode: 0o600 });
    b.files.push({ key, file, mime: t[1], name: str(req.query.name || '', 120), size: buf.length }); await save();
    res.json(await view(req, b));
  }).catch((e) => { console.error('Supplier bill photo:', e.message); if (!res.headersSent) res.status(500).json({ error: 'The photo could not be kept. Try again.' }); }));
  app.delete(`${P}/:id/file/:file`, admin, async (req, res) => {
    const b = find(req.params.id); if (!b) return gone(res);
    const f = b.files.find((q) => q.file === req.params.file);
    // The paper of a saved bill is kept for 30 days after it was taken off, like a deleted bill.
    if (f) { b.files = b.files.filter((q) => q !== f); const was = b.status === 'saved'; if (was) { b.oldFiles = [...(b.oldFiles || []), { ...f, off: now() }]; audit(who(req), 'supplier-bill-photo-off', b.no); } await save(); if (!was) await fs.promises.unlink(path.join(DIR, f.file)).catch(() => {}); }
    res.json(await view(req, b));
  });
  // All photos of bills in one file, sent piece by piece. The usual "put a backup back" takes it (they are too many for the weekly email).
  app.get(`${P}/pictures.zip`, admin, async (req, res) => {
    const list = data().bills.flatMap((b) => [...b.files, ...(b.oldFiles || [])]).filter((f) => FILE.test(f.file) && fs.existsSync(path.join(DIR, f.file)));
    if (!list.length) return bad(res, 'There are no photos of bills yet.');
    const text = (v) => Buffer.from(JSON.stringify(v, null, 1));
    res.set({ 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="pick-me-supplier-bills-${npDay()}.zip"`, 'Cache-Control': 'no-store' });
    audit(who(req), 'supplier-bill-photos-downloaded', String(list.length));
    await zipTo(res, [{ name: 'manifest.json', buf: text({ kind: 'pick-me-backup', format: 1, createdAt: now(), full: true, only: 'supplier-bills' }) }, { name: 'supplier-bills.json', buf: text(data()) }, ...list.map((f) => ({ name: `supplier-bills/${f.file}`, path: path.join(DIR, f.file) }))]);
  });
  app.get(`${P}/file/:file`, admin, (req, res) => {
    const f = String(req.params.file); const own = FILE.test(f) && data().bills.flatMap((b) => b.files).find((q) => q.file === f);
    if (!own || !fs.existsSync(path.join(DIR, f))) return res.status(404).end();
    res.set('Cache-Control', 'private, max-age=604800, immutable'); res.set('X-Content-Type-Options', 'nosniff');
    if (own.mime !== 'application/pdf') res.set('Content-Security-Policy', "default-src 'none'; sandbox");
    res.type(own.mime).sendFile(path.join(DIR, f));
  });
  // Starts the reading and answers at once; the app looks again until `reading` is over, so she can do something else meanwhile.
  app.post(`${P}/:id/read`, admin, json, async (req, res) => {
    const b = find(req.params.id); if (!b || b.deletedAt) return gone(res);
    if (b.status !== 'draft') return bad(res, 'This bill is saved already. Use "Correct the bill".');
    if (!b.files.length) return bad(res, 'Add a photo of the bill first.');
    const careful = Boolean((req.body || {}).careful);
    if (!busy(b)) {
      const mark = id('r'); b.reading = { at: now(), careful, mark }; delete b.readError; await save();
      reading(req, b, careful, mark).catch((e) => console.error('Supplier bill reading:', e && e.message));
    }
    res.json(await view(req, b));
  });
  async function reading(req, b, careful, mark) {
    const list = await supplies(req); let got = null, fault = null;
    try { got = await read({ files: b.files.map((f) => ({ path: path.join(DIR, f.file), mime: f.mime })), supplies: list.map((s) => s.name), suppliers: data().suppliers.map((s) => s.name), careful, today: npDay() }); } catch (e) {
      if (!e.code || !/^(off|limit|busy|refused|long|unclear|nobill)$/.test(e.code)) console.error('Supplier bill reading:', e && e.message);
      fault = { text: /^(off|limit|busy|refused|long|unclear|nobill)$/.test(e.code || '') ? e.message : 'The bill could not be read. Try again, or write it by hand.', code: e.code || 'fault', at: now() };
    }
    if (!b.reading || b.reading.mark !== mark || b.status !== 'draft') return; // she went on by hand meanwhile
    delete b.reading;
    if (fault) { b.readError = fault; await save(); return; }
    const s = byName(got.supplier, got.pan) || byName(got.supplierWritten);
    Object.assign(b, { supplierId: s ? s.id : '', supplier: s ? s.name : got.supplier, phone: got.phone, pan: got.pan, billNo: got.billNo, date: got.date, discount: got.discount, vat: got.vat, total: got.total, unsure: got.unsure });
    b.lines = got.lines.map(({ supply, ...l }) => { const line = { id: id('l'), supplyId: '', supplyName: '', supplyUnit: '', per: null, ingredientId: '', ...l }; const g = guess(b, { ...line, supply }, list); return g ? { ...line, ...g } : line; });
    b.read = { at: now(), careful, supplier: got.supplier, supplierWritten: got.supplierWritten, dateWritten: got.dateWritten, note: got.note, credit: got.credit, lines: Object.fromEntries(b.lines.map((l) => [l.id, [l.qty, unitOf(l.unit), l.price, l.total]])) };
    await save();
  }
  app.post(`${P}/:id/stop`, admin, async (req, res) => { const b = find(req.params.id); if (!b) return gone(res); delete b.reading; delete b.readError; await save(); res.json(await view(req, b)); });
  app.get(`${P}/:id`, admin, async (req, res) => { const b = find(req.params.id); if (!b) return gone(res); res.json(await view(req, b)); });
  app.put(`${P}/:id`, admin, json, async (req, res) => {
    const b = find(req.params.id); if (!b || b.deletedAt) return gone(res);
    if (b.status !== 'draft') return res.status(409).json({ error: 'This bill is saved already.', code: 'saved' }); // a late automatic save
    if (busy(b)) return res.status(409).json({ error: 'Claude is still reading this bill.', code: 'reading' });
    take(b, req.body || {}); delete b.readError; await save(); res.json(await view(req, b));
  });
  // The same checks for a saved bill that is being corrected; nothing is kept.
  app.post(`${P}/:id/check`, admin, json, async (req, res) => { const b = find(req.params.id); if (!b) return gone(res); const t = take({ ...b }, req.body || {}); res.json({ checks: await checks(req, t, await supplies(req)) }); });

  /* ---------- saving, and what it does in the cafe ---------- */
  // The ingredient of the dish costs that a line is: the one she chose, else the one that belongs to the same supply.
  const dishes = () => { try { const l = profit() ? profit().ingredients() : null; return Array.isArray(l) ? l : null; } catch { return null; } };
  const dish = (l) => (l.skip ? null : (dishes() || []).find((i) => (l.ingredientId ? i.id === l.ingredientId : l.supplyId && i.supplyId === l.supplyId)) || null);
  const op = (b, o) => { b.opNo = (b.opNo || 0) + 1; const q = { id: `${b.no}-${b.opNo}`, state: 'todo', at: now(), ...o }; b.ops.push(q); return q; };
  // Compares what the bill asks for with what was already done, and writes down only the difference.
  function plan(b) {
    const live = b.status === 'saved' && !b.deletedAt;
    const want = new Map();
    if (live && b.toStock) for (const l of b.lines) { const per = M.perOf(l); if (l.supplyId && per && l.qty > 0) { const w = want.get(l.supplyId) || { qty: 0, name: l.supplyName, unit: l.supplyUnit }; w.qty += l.qty * per; want.set(l.supplyId, w); } }
    const done = new Map(); for (const o of b.ops) if (o.kind === 'stock' && o.state !== 'left') { const d = done.get(o.supplyId) || { qty: 0, name: o.name, unit: o.unit }; d.qty += o.qty; done.set(o.supplyId, d); }
    for (const sid of new Set([...want.keys(), ...done.keys()])) { const w = want.get(sid), d = done.get(sid); const diff = r2((w ? w.qty : 0) - (d ? d.qty : 0)); if (diff) op(b, { kind: 'stock', supplyId: sid, name: (w || d).name, unit: (w || d).unit, qty: diff }); }
    for (const p of [...b.pays, ...(b.oldPays || [])]) {
      const on = live && p.expense && b.pays.includes(p); const wait = b.ops.find((o) => o.kind === 'expense' && o.payId === p.id && o.state === 'failed');
      if (wait) { if (on) Object.assign(wait, { amount: p.amount, method: p.method }); else wait.state = 'left'; continue; }
      if (!p.expenseId) { if (on && !b.ops.some((o) => o.kind === 'expense' && o.payId === p.id && o.state !== 'done' && o.state !== 'left')) op(b, { kind: 'expense', payId: p.id, amount: p.amount, method: p.method, name: b.supplier }); continue; }
      const stuck = b.ops.find((o) => ['expense-off', 'expense-fix'].includes(o.kind) && o.payId === p.id && o.state === 'failed');
      if (stuck) { if (stuck.kind === 'expense-fix') { if (!on) stuck.kind = 'expense-off'; else stuck.amount = p.amount; } continue; }
      if (!on || p.wrote.method !== p.method) { op(b, { kind: 'expense-off', payId: p.id, expenseId: p.expenseId, amount: p.wrote.amount, method: p.wrote.method, name: b.supplier }); if (on) op(b, { kind: 'expense', payId: p.id, amount: p.amount, method: p.method, name: b.supplier }); } else if (p.wrote.amount !== p.amount) op(b, { kind: 'expense-fix', payId: p.id, expenseId: p.expenseId, amount: p.amount, method: p.method, name: b.supplier });
    }
    if (live && b.toPrices && profit()) {
      const { factor } = M.sums(b);
      for (const l of b.lines) {
        const ing = sized(l) && dish(l); const q = ing && M.priceOf(b, l, factor); if (!q) continue;
        const last = [...b.ops].reverse().find((o) => o.kind === 'price' && o.ingredientId === ing.id && o.state !== 'left');
        if (last && !last.off && last.price === q.price && last.unit === q.unit && last.from === b.date) continue;
        if (last && last.state === 'failed') last.state = 'left';
        op(b, { kind: 'price', ingredientId: ing.id, name: String(ing.name || q.name), price: q.price, unit: q.unit, from: b.date });
      }
    }
    // A price from this bill that no longer stands (deleted, another date, "prices" switched off) is taken out of the dish costs.
    if (profit() && profit().dropPrice) {
      const now2 = (o) => live && b.toPrices && o.from === b.date && b.lines.some((l) => (dish(l) || {}).id === o.ingredientId);
      for (const o of b.ops.filter((q) => q.kind === 'price' && q.state === 'done' && !q.off && !now2(q))) if (!b.ops.some((q) => q.kind === 'price-off' && q.ref === o.id && q.state !== 'left')) op(b, { kind: 'price-off', ref: o.id, name: o.name, price: o.price, unit: o.unit });
    }
  }
  // The price of a carton must not pass for the price of a litre: without knowing what is in one, the dish costs stay as they are.
  const sized = (l) => Boolean(l.supplyId ? M.perOf(l) : l.unit);
  async function run(req, b) {
    const pay = (o) => [...b.pays, ...(b.oldPays || [])].find((p) => p.id === o.payId) || {};
    for (const o of b.ops) {
      if (!['todo', 'doing', 'failed'].includes(o.state)) continue;
      const again = o.state !== 'todo'; o.state = 'doing'; o.error = ''; await save();
      const mark = (r) => String(r.note || '').split(' ')[0] === o.id;
      try {
        if (o.kind === 'stock') {
          const url = `/api/desk/supplies/${encodeURIComponent(o.supplyId)}`;
          const past = again ? await cafe(req, 'GET', `${url}/history`) : null;
          if (!past || !past.rows.some(mark)) {
            if (o.qty > 0) await cafe(req, 'POST', `${url}/arrived`, { qty: o.qty, note: `${o.id} ${b.supplier}` });
            else { const it = (await supplies(req)).find((s) => s.id === o.supplyId); if (it && has(it.left)) await cafe(req, 'POST', `${url}/set`, { qty: Math.max(0, r2(it.left + o.qty)), note: `${o.id} corrected` }); }
          }
        } else if (o.kind === 'expense') {
          const p = pay(o); let e = null;
          if (p.expenseId) throw new Error('The old expense has to come off first.');
          if (again) e = (await cafe(req, 'GET', `/api/desk/expenses?from=${npDay(o.at)}`)).rows.find((r) => !r.void && mark(r));
          if (!e) e = (await cafe(req, 'POST', '/api/desk/expenses', { amount: o.amount, method: o.method, what: `${b.supplier.slice(0, 80)}, supplier bill${b.billNo ? ` ${b.billNo.slice(0, 20)}` : ''}`, note: `${o.id} ${b.billNo ? `Bill ${b.billNo}` : 'Supplier bill'}` })).expense;
          p.expenseId = e.id; p.wrote = { amount: e.amount, method: e.method };
        } else if (o.kind === 'expense-fix' || o.kind === 'expense-off') {
          const p = pay(o); const off = o.kind === 'expense-off';
          await cafe(req, 'POST', `/api/admin/expenses/${encodeURIComponent(o.expenseId)}`, off ? { remove: true, reason: `Supplier bill ${b.no} changed` } : { amount: o.amount, reason: `Supplier bill ${b.no} corrected` }).catch((e) => { if (!(off && e.status === 404)) throw e.status === 404 ? Object.assign(new Error('This expense was removed under Money. Nothing was changed.'), { status: 404 }) : e; });
          if (off) { p.expenseId = ''; p.wrote = null; } else p.wrote = { amount: o.amount, method: o.method };
        } else if (o.kind === 'price') {
          const [price, unit] = BIG[o.unit] ? [r2(o.price * 1000), BIG[o.unit]] : [r2(o.price), o.unit]; // Rs 0.12 for a gram would lose its paisa
          const got = profit() ? await profit().setPrice(o.ingredientId, price, unit, o.from, o.id) : { ok: false, error: 'The dish costs are not ready.' };
          if (got && got.ok === false) throw new Error(got.error || 'The new price was not taken.');
        } else if (o.kind === 'price-off') {
          if (profit() && profit().dropPrice) await profit().dropPrice(o.ref);
          const p = b.ops.find((q) => q.id === o.ref); if (p) p.off = true;
        }
        o.state = 'done'; o.at = now();
      } catch (e) { o.state = 'failed'; o.error = e.message || 'This step did not work.'; }
      await save();
    }
    b.oldPays = (b.oldPays || []).filter((p) => p.expenseId);
  }
  // Steps that were cut off are finished first, so the plan knows what is true.
  const settle = async (req, b) => { await run(req, b); plan(b); await save(); await run(req, b); await save(); };
  const method = (v) => (v === 'cash' || v === 'online' ? v : '');
  const guard = (fn) => (req, res) => alone(req.params.id, () => fn(req, res)).catch((e) => { console.error('Supplier bill:', e && e.stack); if (!res.headersSent) res.status(500).json({ error: 'The bill was kept, but not every step is done. Open it to see what is missing.' }); });

  app.post(`${P}/:id/save`, admin, json, guard(async (req, res) => {
    const b = find(req.params.id); if (!b || b.deletedAt) return gone(res);
    const f = req.body || {}; const first = b.status === 'draft';
    const key = okId(f.key); if (key && (b.saves || []).includes(key)) return res.json({ ...(await view(req, b)), again: true });
    if (first && busy(b)) return res.status(409).json({ error: 'Claude is still reading this bill.', code: 'reading' });
    if (!first && !f.correct) return res.json({ ...(await view(req, b)), again: true }); // the same draft saved from a second tap
    const t = take({ ...b }, f);
    if (!t.supplier) return bad(res, 'Write who the bill is from.');
    if (!t.date) return bad(res, 'Choose the date on the bill.');
    if (t.date > npDay()) return bad(res, 'The date on the bill is in the future. Check it.');
    if (!(t.total > 0)) return bad(res, 'Write the total of the bill.');
    const m = method(f.pay && f.pay.method); if (first && f.pay && f.pay.method && !m && f.pay.method !== 'none') return bad(res, 'Choose how the bill was paid.');
    const was = b.total; take(b, f); b.lines = b.lines.filter((l) => l.name || l.meaning || l.total || l.price);
    if (first) { b.no = `SB-${String(data().next).padStart(4, '0')}`; data().next += 1; b.status = 'saved'; b.savedAt = now(); b.savedBy = (req.session && req.session.name) || 'Owner'; score(b); } else { b.fixedAt = now(); b.fixedBy = who(req); }
    const s = supplierFor(b, who(req)); b.supplierId = s.id; b.supplier = s.name; b.unsure = {}; for (const l of b.lines) { l.sure = 'sure'; l.why = ''; }
    b.toStock = Boolean(f.toStock); b.toPrices = Boolean(f.toPrices);
    if (first && m) b.pays = [{ id: id('p'), amount: b.total, method: m, day: npDay(), expense: f.pay.expense !== false, byName: b.savedBy }];
    if (!first && b.pays.length === 1 && b.pays[0].amount === was) b.pays[0].amount = b.total; // it was paid in full, and still is
    if (left(b) <= 0) b.due = '';
    if (key) b.saves = [...(b.saves || []), key].slice(-10);
    delete b.readError; delete b.reading; await save(); audit(who(req), first ? 'supplier-bill' : 'supplier-bill-corrected', `${b.no} ${b.supplier} Rs ${b.total}`);
    await settle(req, b); res.json(await view(req, b));
  }));
  // How many of the lines Claude read were right as they were (for the test with real bills, tests/ipad/supplier-bill-photos.md).
  function score(b) {
    const was = b.read && b.read.lines; if (!was) return;
    const right = b.lines.filter((l) => was[l.id] && String(was[l.id]) === String([l.qty, unitOf(l.unit), l.price, l.total])).length;
    b.read.score = { lines: Math.max(Object.keys(was).length, b.lines.length), right }; delete b.read.lines;
  }
  app.post(`${P}/:id/pay`, admin, json, guard(async (req, res) => {
    const b = find(req.params.id); if (!b || b.deletedAt || b.status !== 'saved') return gone(res);
    const f = req.body || {}; const pid = okId(f.id) || id('p'); if (b.pays.some((p) => p.id === pid)) return res.json(await view(req, b));
    const amount = num(f.amount); const m = method(f.method);
    if (!(amount > 0)) return bad(res, 'Write how much was paid.');
    if (!m) return bad(res, 'Choose how it was paid: cash from the cafe, or online.');
    if (amount > left(b) + 0.01) return bad(res, `Only Rs ${left(b).toLocaleString('en-IN')} is still to pay on this bill.`);
    b.pays.push({ id: pid, amount, method: m, day: npDay(), expense: f.expense !== false, byName: (req.session && req.session.name) || 'Owner' });
    if (left(b) <= 0) b.due = '';
    audit(who(req), 'supplier-bill-paid', `${b.no} Rs ${amount} ${m}`); await settle(req, b); res.json(await view(req, b));
  }));
  app.post(`${P}/:id/unpay`, admin, json, guard(async (req, res) => {
    const b = find(req.params.id); if (!b || b.deletedAt) return gone(res);
    const p = b.pays.find((q) => q.id === (req.body || {}).id);
    if (p) { b.pays = b.pays.filter((q) => q !== p); b.oldPays = [...(b.oldPays || []), p]; audit(who(req), 'supplier-bill-unpaid', `${b.no} Rs ${p.amount}`); await settle(req, b); }
    res.json(await view(req, b));
  }));
  app.post(`${P}/:id/due`, admin, json, async (req, res) => { const b = find(req.params.id); if (!b) return gone(res); take(b, { due: String((req.body || {}).due || '') }); await save(); res.json(await view(req, b)); });
  // A step that did not work: once more, or leave it ({ leave: "SB-0007-2" }).
  app.post(`${P}/:id/again`, admin, json, guard(async (req, res) => {
    const b = find(req.params.id); if (!b) return gone(res);
    const o = b.ops.find((q) => q.id === (req.body || {}).leave && q.state === 'failed');
    if (o) { o.state = 'left'; if (o.kind === 'expense') { const p = b.pays.find((q) => q.id === o.payId); if (p) p.expense = false; } if (o.kind === 'expense-fix') { const p = b.pays.find((q) => q.id === o.payId); if (p) { p.expense = false; p.expenseId = ''; } } await save(); } else await settle(req, b);
    res.json(await view(req, b));
  }));
  app.post(`${P}/:id/delete`, admin, json, guard(async (req, res) => {
    const b = find(req.params.id); if (!b) return gone(res);
    const f = req.body || {};
    if (b.status === 'saved' && !b.deletedAt) {
      // What she wants to keep in the stock and the expenses stays there, and the bill lets go of it.
      if (f.keepStock) for (const o of b.ops) if (o.kind === 'stock') o.state = 'left';
      if (f.keepExpense) for (const p of b.pays) { p.expenseId = ''; p.wrote = null; p.expense = false; }
      if (f.keepStock) b.toStock = false;
    }
    b.deletedAt = b.deletedAt || now(); b.deletedBy = who(req); delete b.reading;
    if (b.status === 'saved') { audit(who(req), 'supplier-bill-deleted', `${b.no} ${b.supplier} (kept 30 days)`); await settle(req, b); } else await save();
    res.json({ ok: true, stuck: b.ops.filter((o) => o.state === 'failed').map((o) => o.error) });
  }));
  // Back from the deleted ones: its stock and expenses come back as well, if they were taken off with it.
  app.post(`${P}/:id/restore`, admin, guard(async (req, res) => { const b = find(req.params.id); if (!b) return gone(res); if (b.deletedAt) { delete b.deletedAt; await settle(req, b); } res.json(await view(req, b)); }));

  async function tick() {
    const over = (at) => Date.now() - Date.parse(at) > KEEP_DELETED;
    const old = data().bills.filter((b) => b.deletedAt && over(b.deletedAt)); const gone = data().bills.flatMap((b) => (b.oldFiles || []).filter((f) => over(f.off)));
    if (!old.length && !gone.length) return;
    for (const b of data().bills) if (b.oldFiles) b.oldFiles = b.oldFiles.filter((f) => !gone.includes(f));
    for (const f of [...old.flatMap((b) => [...b.files, ...(b.oldFiles || [])]), ...gone]) await fs.promises.unlink(path.join(DIR, f.file)).catch(() => {});
    data().bills = data().bills.filter((b) => !old.includes(b)); await save();
  }
  setInterval(() => tick().catch(() => {}), 6 * 3600e3).unref();

  // The records go into every backup; the pictures only into a full one ({ light: false }), like the letters' scans.
  function addToBackup(zip, opts) {
    zip.addFile('supplier-bills.json', Buffer.from(JSON.stringify(data(), null, 1)));
    if (opts && opts.light === false) for (const f of fs.readdirSync(DIR)) if (FILE.test(f)) zip.addLocalFile(path.join(DIR, f), 'supplier-bills/');
  }
  async function restoreFromBackup(get, getFile) {
    const old = get('supplier-bills.json'); if (!old || !Array.isArray(old.bills)) return {};
    const have = new Set(data().bills.map((b) => b.id)); const nos = new Set(data().bills.map((b) => b.no).filter(Boolean));
    const add = old.bills.filter((b) => b && okId(b.id) && !have.has(b.id) && Array.isArray(b.lines) && Array.isArray(b.files) && !(b.no && nos.has(b.no)));
    for (const s of old.suppliers || []) if (s && s.id && !sup(s.id)) data().suppliers.push(s);
    for (const b of add) { delete b.reading; b.files = b.files.filter((f) => f && FILE.test(f.file)); b.pays = b.pays || []; b.ops = b.ops || []; }
    if (getFile) for (const f of data().bills.concat(add).flatMap((b) => b.files)) { const to = path.join(DIR, f.file); if (!FILE.test(f.file) || fs.existsSync(to)) continue; const buf = getFile(`supplier-bills/${f.file}`); if (buf && sniff(buf)) await fs.promises.writeFile(to, buf, { mode: 0o600 }); }
    data().bills = data().bills.concat(add); data().next = Math.max(data().next, Number(old.next) || 1); await save();
    return add.length ? { supplierBills: add.length } : {};
  }
  // For the profit: what was bought with an expense that a bill wrote. null = not from a bill. (profit.js sorts the lines.)
  app.locals.ownerBills = {
    linesOf(e) {
      const no = (/^(SB-\d+)-\d+/.exec(e.note || '') || [])[1];
      const b = data().bills.find((q) => (q.pays || []).some((p) => p.expenseId === e.id)) || (no && data().bills.find((q) => q.no === no));
      if (!b) return no ? [] : null;
      return b.lines.map((l) => ({ name: l.name, meaning: l.meaning, supplyId: l.supplyId, ingredientId: l.ingredientId, total: M.lineTotal(l) })).filter((l) => l.total > 0);
    },
  };
  // An expense that a bill wrote was put right or taken off under Money: the bill's payment follows, so both say the same.
  // (cafe.js calls this after it saved the expense. The bill's own changes come back here too, with its own reason.)
  app.locals.expenseChanged = async (e, reason) => {
    const b = data().bills.find((q) => (q.pays || []).some((p) => p.expenseId === e.id));
    if (!b || /^Supplier bill SB-\d+ (changed|corrected)$/.test(reason)) return;
    await alone(b.id, async () => {
      const p = b.pays.find((q) => q.expenseId === e.id); if (!p) return;
      if (e.void) { Object.assign(p, { expense: false, expenseId: '', wrote: null }); op(b, { kind: 'money-off', payId: p.id, amount: e.amount, name: str(reason, 120), state: 'done' }); } else if (e.amount !== p.amount || e.method !== p.method) {
        Object.assign(p, { amount: e.amount, method: e.method, wrote: { amount: e.amount, method: e.method } }); op(b, { kind: 'money-fix', payId: p.id, amount: e.amount, method: e.method, name: str(reason, 120), state: 'done' });
      }
      await save();
    }).catch((x2) => console.error('Supplier bill after a change in Money:', x2 && x2.message));
  };
  return { addToBackup, restoreFromBackup };
};
