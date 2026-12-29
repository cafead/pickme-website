'use strict';
/*
 * Version 13: billing at the counter (replaces the Loyverse app).
 *
 * Staff and the owner make a bill on /bill: items from the website menu, counter-only items (candles, hookah...),
 * or a typed line; a discount; the customer's name, PAN and phone; the payment type. Every bill gets the next
 * bill number and is kept in bills.json. Bills are never deleted: a wrong one is cancelled (owner only) and
 * stays in the list as cancelled.
 *
 * Files: bills.json { next, bills[] }, bill-setup.json { header, footer, payments[], items[] }.
 */
const crypto = require('crypto');
const PAID = require('./paid');

module.exports = function billing(x) {
  const { app, Store, json, str, bad, content, orders, audit, desk, admin, who, NP_OFFSET, ownerOk, isOwner, loyalty } = x;
  const wheelOn = () => Boolean(x.wheelOn && x.wheelOn());
  const nameOf = (req) => String((req.session && req.session.name) || 'Owner');
  const tabs = new Store('bill-tabs.json', []);
  const book = new Store('bills.json', { next: 1, bills: [] });
  // Version 25 (23 Dec 2026): cafe orders that were paid, joined to another table or deleted, kept 30 days. A phone that
  // still shows one of them is told so (409 `gone`): before, it could pay it a second time or bring it back to life.
  const closed = new Store('bill-tabs-closed.json', []);
  async function closeTab(id, info) {
    if (!id || closed.get().some((c) => c.id === id)) return;
    const from = Date.now() - 30 * 86400e3;
    await closed.set([Object.assign({ id, at: new Date().toISOString() }, info), ...closed.get().filter((c) => Date.parse(c.at) > from)].slice(0, 3000));
  }
  // An id nobody closed is not "gone": a new table paid at once sends an order id the server never saw.
  const goneOf = (id) => (id && !tabs.get().some((t) => t.id === id) ? closed.get().find((c) => c.id === id) || null : null);
  function goneText(c) {
    const at = new Date(Date.parse(c.at) + NP_OFFSET).toISOString().slice(11, 16);
    const h = Number(at.slice(0, 2));
    const time = `${h % 12 || 12}:${at.slice(3)} ${h < 12 ? 'AM' : 'PM'}`;
    if (c.how === 'paid') return `${c.title} was already paid at ${time} (${c.name}, bill ${c.billNo}).`;
    if (c.how === 'merged') return `${c.title} was joined to Table ${c.intoTable} at ${time} (${c.name}).`;
    if (c.how === 'sent') return `${c.title} was already sent to the rider at ${time} (${c.name}).`;
    if (c.how === 'collected') return `${c.title} was already collected at ${time} (${c.name}).`;
    return `${c.title} was deleted at ${time} (${c.name}).`;
  }
  const sayGone = (res, c) => res.status(409).json({ error: goneText(c), code: 'gone', gone: c });
  const CHANGED = 'This order was changed on another phone.';
  // One change at a time for each cafe order: two phones that press pay in the same second make one bill.
  const queue = new Map();
  const oneByOne = (idOf, fn) => (req, res) => {
    const id = idOf(req);
    if (!id) return fn(req, res);
    const run = (queue.get(id) || Promise.resolve()).catch(() => {}).then(() => fn(req, res));
    queue.set(id, run);
    const done = () => { if (queue.get(id) === run) queue.delete(id); };
    run.then(done, done);
    return run;
  };
  const setup = new Store('bill-setup.json', {});
  const SETUP = () => Object.assign({
    header: 'PAN No: 153336241',
    footer: 'Thank you for visiting PICK ME CAFE. Please visit again!!',
    payments: ['Cash', 'Card', 'eSewa', 'Fonepay'],
    items: [],
    paper: 80,
    cols: 44,          // letters per line on the paper (48 fills an 80 mm roll edge to edge)
    margin: 2,         // empty letters on the left, so nothing sits on the paper's edge
    show: { miti: true, ad: false },   // which dates are printed: Nepali (Miti) and/or English (AD)
    logo: '',          // an uploaded logo (/uploads/...); empty = the cafe's own round mark
    logoText: 'PICK ME CAFE', // words drawn under the logo, as part of the picture
    logoWidth: 320,    // dots (8 dots = 1 mm)
    name: '',          // an extra big text line under the logo; empty = none
    // address and phone: not set = taken from the website (address without the country); '' = not printed
    maxDiscount: 10,   // staff may give up to this many percent; more needs the owner
    stock: {},         // "<item id>|<size>" -> how many are left (only counted items are listed)
    tables: 5,         // how many tables the cafe has (the table picker of a new order)
    lowStock: 3,       // a counted item at or under this number rings the staff phones once
    stockGroups: null, // menu sections whose items are counted; null = the ones that come in pieces (cakes, pastries, ramen...)
    frequent: [],      // item ids staff added to the "Frequent" section, next to the ten most sold
    autoHours: true,   // build of 9 Dec 2026: staff and rider phones on duty from opening to closing, off after; staff cannot switch off
    loudAll: true,     // build of 9 Dec 2026: every order ring uses the alarm volume (rings on silent too)
    fonepayQr: false,  // 9 Dec 2026: Fonepay QR with the amount at the counter and at the door (checked with Fonepay); off until the owner's test payments
    guestPhoto: true,  // dine-in table bills offer "add a guest photo" under the bill (the photo is never stored)
    thanks: 'Thank you for giving us an opportunity to serve you!', // printed under the guest photo
  }, setup.get());
  // 29 Dec 2026 (owner: at checkout staff must get the QR "with amount already loaded", not the original one): the
  // switch goes on once on the live site; Billing > Set-up can switch it off again.
  if (process.env.FONEPAY_USERNAME && !setup.get().fonepayQrOn29) Promise.resolve(setup.set(Object.assign({}, setup.get(), { fonepayQr: true, fonepayQrOn29: new Date().toISOString() }))).catch((e) => console.error('Bill set-up:', e.message));
  const stockName = (k) => {
    const [id, label] = String(k).split('|');
    for (const g of (content.get().menu.categories || [])) for (const it of g.items || []) if (it.id === id) return it.name + (label ? ` (${label})` : '');
    const own = (SETUP().items || []).find((it) => it.id === id);
    return own ? own.name : 'An item';
  };
  const stockKey = (v) => (typeof v === 'string' && v.length <= 200 && v.includes('|') ? v : '');
  const stockLeft = (key) => { const n = SETUP().stock[key]; return Number.isFinite(n) ? n : null; };
  // Website: a size with 0 left cannot be ordered; an item whose every size is counted and at 0 shows as sold out.
  const stockZero = (itemId, label) => stockLeft(`${itemId}|${label || ''}`) === 0;
  function stockOutIds() {
    const st = SETUP().stock; const out = [];
    (content.get().menu.categories || []).forEach((g) => (g.items || []).forEach((it) => {
      const sizes = (it.prices || []).filter((p) => Number(p.price) > 0);
      if (sizes.length && sizes.every((p) => st[`${it.id}|${p.label || ''}`] === 0)) out.push(it.id);
    }));
    return out;
  }
  // Takes sold things off the count (never below 0). Used by bills and by website and app orders.
  async function takeStock(list) {
    const cur = setup.get();
    const st = Object.assign({}, SETUP().stock);
    let changed = false;
    const low = Number(SETUP().lowStock);
    const crossed = [];
    (list || []).forEach((l) => { const k = stockKey(l.key); if (k && Number.isFinite(st[k])) { const was = st[k]; st[k] = Math.max(0, st[k] - (Number(l.qty) || 0)); changed = true; if (was > low && st[k] <= low) crossed.push({ key: k, left: st[k] }); } });
    if (changed) await setup.set(Object.assign({}, cur, { stock: st }));
    if (crossed.length && x.onLowStock) x.onLowStock(crossed);
  }
  // Puts counted things back (a customer cancelled their own order a moment after placing it).
  async function returnStock(list) {
    const cur = setup.get();
    const st = Object.assign({}, SETUP().stock);
    let changed = false;
    (list || []).forEach((l) => { const k = stockKey(l.key); if (k && Number.isFinite(st[k])) { st[k] = st[k] + (Number(l.qty) || 0); changed = true; } });
    if (changed) await setup.set(Object.assign({}, cur, { stock: st }));
  }
  const day = (iso) => new Date(Date.parse(iso) + NP_OFFSET).toISOString().slice(0, 10);
  const money = (n) => Math.round(Number(n) * 100) / 100;
  const billNo = (n) => 'PM-' + String(n).padStart(5, '0');
  // Version 2.0.1 (owner, 2 Dec 2026): staff add a delivery fee to a delivery taken by phone or WhatsApp. Any amount
  // from 0 to 5,000 (Rs 150 up to 9 km and Rs 250 further are the quick choices). null = a wrong amount.
  // The map pin and choices of a phone / WhatsApp delivery that is saved for later (2.0.1).
  const deliverySpot = (b) => {
    const lat = Number(b.loc && b.loc.lat); const lng = Number(b.loc && b.loc.lng);
    const loc = Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 } : null;
    const km = Number(b.km);
    return { loc, km: loc && km >= 0 && km < 1000 ? Math.round(km * 10) / 10 : null, payBefore: Boolean(b.payBefore), feeTyped: Boolean(b.feeTyped) };
  };
  const deliveryFeeOf = (v) => { if (v === undefined || v === null || v === '') return 0; const n = money(v); return Number.isFinite(n) && n >= 0 && n <= 5000 ? n : null; };
  // The delivery fee of a bill: a phone / WhatsApp delivery (bill.delivery), or the "Delivery charge" line of an online order's bill.
  const feeOfBill = (b) => (b.delivery ? Number(b.delivery.fee) || 0 : (b.orderId ? (b.lines || []).filter((l) => l.name === 'Delivery charge' && !l.key).reduce((n, l) => n + l.price * l.qty, 0) : 0));

  app.get('/api/desk/bill-setup', desk, (req, res) => res.json(SETUP()));
  app.put('/api/admin/bill-setup', admin, json, async (req, res) => {
    const b = req.body || {};
    const next = SETUP();
    if (b.header !== undefined) next.header = String(b.header || '').split(/\r?\n/).map((l) => str(l, 60)).filter(Boolean).slice(0, 6).join('\n');
    if (b.footer !== undefined) next.footer = String(b.footer || '').split(/\r?\n/).map((l) => str(l, 60)).filter(Boolean).slice(0, 6).join('\n');
    if ([58, 80].includes(Number(b.paper))) next.paper = Number(b.paper);
    if (b.cols !== undefined) { const n = Math.round(Number(b.cols)); if (!(n >= 24 && n <= 48)) return bad(res, 'Letters per line must be between 24 and 48.'); next.cols = n; }
    if (b.margin !== undefined) { const n = Math.round(Number(b.margin)); if (!(n >= 0 && n <= 8)) return bad(res, 'The left margin must be between 0 and 8.'); next.margin = n; }
    if (b.show && typeof b.show === 'object') next.show = { miti: b.show.miti !== false, ad: b.show.ad === true };
    if (b.logo !== undefined) { const u = str(b.logo, 120); if (u && !/^\/uploads\/[a-f0-9]{20}\.(png|jpg|jpeg|webp|gif)$/.test(u)) return bad(res, 'Upload the logo as a PNG or JPG picture.'); next.logo = u; }
    if (b.logoText !== undefined) next.logoText = str(b.logoText, 30);
    if (b.logoWidth !== undefined) { const n = Math.round(Number(b.logoWidth) / 8) * 8; if (!(n >= 120 && n <= 480)) return bad(res, 'The logo width must be between 15 and 60 mm.'); next.logoWidth = n; }
    if (b.name !== undefined) next.name = str(b.name, 40);
    if (b.address !== undefined) next.address = str(b.address, 120);
    if (b.phone !== undefined) next.phone = str(b.phone, 60);
    if (b.tables !== undefined) { const n = Math.round(Number(b.tables)); if (!(n >= 1 && n <= 60)) return bad(res, 'The number of tables must be between 1 and 60.'); next.tables = n; }
    if (b.lowStock !== undefined) { const n = Math.round(Number(b.lowStock)); if (!(n >= 0 && n <= 999)) return bad(res, 'The low-stock number must be between 0 and 999.'); next.lowStock = n; }
    if (Array.isArray(b.stockGroups)) next.stockGroups = [...new Set(b.stockGroups.map((v) => str(v, 60)).filter(Boolean))].slice(0, 60);
    if (b.guestPhoto !== undefined) next.guestPhoto = b.guestPhoto !== false;
    // Build of 9 Dec 2026: staff phones on duty by the clock (7 AM to 8 PM) and orders ringing on silent too.
    if (b.autoHours !== undefined) next.autoHours = b.autoHours !== false;
    if (b.loudAll !== undefined) next.loudAll = b.loudAll !== false;
    if (b.fonepayQr !== undefined) next.fonepayQr = b.fonepayQr === true;
    if (b.thanks !== undefined) next.thanks = str(b.thanks, 100) || 'Thank you for giving us an opportunity to serve you!';
    if (b.maxDiscount !== undefined) { const n = Number(b.maxDiscount); if (!(n >= 0 && n <= 100)) return bad(res, 'The staff discount limit must be between 0 and 100.'); next.maxDiscount = n; }
    if (b.stock && typeof b.stock === 'object') {
      const st = {};
      Object.entries(b.stock).slice(0, 500).forEach(([k, v]) => { const n = Math.round(Number(v)); if (stockKey(k) && v !== '' && v !== null && n >= 0 && n <= 99999) st[k] = n; });
      next.stock = st;
    }
    if (Array.isArray(b.payments)) {
      const p = [...new Set(b.payments.map((v) => str(v, 30)).filter(Boolean))].slice(0, 10);
      if (!p.length) return bad(res, 'Keep at least one payment type.');
      next.payments = p;
    }
    if (Array.isArray(b.items)) {
      const had = new Map((setup.get().items || []).map((it) => [it.id, it.image]));
      next.items = b.items.slice(0, 400).map((it) => ({
        id: /^b_[a-f0-9]{8}$/.test(it && it.id) ? it.id : 'b_' + crypto.randomBytes(4).toString('hex'),
        name: str(it && it.name, 80), group: str(it && it.group, 40) || 'Other', price: money(it && it.price),
        ...(it && had.get(it.id) ? { image: had.get(it.id) } : {}), // pictures have their own route
        ...(it && it.by ? { by: str(it.by, 60), at: str(it.at, 30) } : {}),
      })).filter((it) => it.name && it.price >= 0 && Number.isFinite(it.price));
    }
    await setup.set(next);
    audit('owner', 'bill-setup');
    res.json(next);
  });

  // Counting stock: staff type how many are left (a fresh tray of slices), or clear the count.
  app.post('/api/desk/stock', desk, json, async (req, res) => {
    const k = stockKey(req.body && req.body.key);
    if (!k) return bad(res, 'Choose an item.');
    const st = Object.assign({}, SETUP().stock);
    if (req.body.left === null || req.body.left === '') delete st[k];
    else { const n = Math.round(Number(req.body.left)); if (!(n >= 0 && n <= 99999)) return bad(res, 'Type how many are left.'); st[k] = n; }
    const wasLeft = SETUP().stock[k];
    await setup.set(Object.assign({}, setup.get(), { stock: st }));
    audit(who(req), 'stock', `${k} = ${st[k] === undefined ? 'not counted' : st[k]}`);
    // Version 18: every change of a count is kept with the name of who made it.
    if (x.deskLog && wasLeft !== st[k]) await x.deskLog({ kind: 'stock', by: who(req), name: nameOf(req), text: `${stockName(k)}: ${wasLeft === undefined ? 'not counted' : wasLeft} -> ${st[k] === undefined ? 'not counted' : st[k]}` });
    res.json({ stock: st });
  });

  /* Open tabs: a table's bill that stays open while the guests keep ordering. */
  app.get('/api/desk/tabs', desk, (req, res) => res.json(tabs.get()));
  // A cafe order (version 1.3): a table's order, or a takeaway for later, kept open until it is paid. `kind` is
  // table | later | tab (an older named tab). Taking something off an order that was already saved needs a reason.
  const tabLines = (list) => (Array.isArray(list) ? list : []).slice(0, 200).map((l) => ({ key: stockKey(l && l.key), name: str(l && l.name, 100), label: str(l && l.label, 60), price: money(l && l.price), qty: Math.round(Number(l && l.qty)), ...(l && l.note ? { note: str(l.note, 80) } : {}) })).filter((l) => l.name && Number.isFinite(l.price) && l.price >= 0 && l.qty >= 1 && l.qty <= 999);
  const lineId = (l) => `${l.key}~${l.name}~${l.label}~${l.price}`;
  app.put('/api/desk/tabs/:id', desk, json, oneByOne((req) => req.params.id, async (req, res) => {
    if (!/^t_[a-z0-9]{6,30}$/.test(req.params.id)) return bad(res, 'Wrong tab.');
    const gone = goneOf(req.params.id);
    if (gone) return sayGone(res, gone);
    const b = req.body || {};
    const lines = tabLines(b.lines);
    const title = str(b.title, 30);
    if (!title) return bad(res, 'Give the order a table number or a name.');
    const list = tabs.get().slice();
    const at = list.findIndex((t) => t.id === req.params.id);
    if (at < 0 && list.length >= 100) return bad(res, 'Too many open orders. Close some first.');
    const old = at >= 0 ? list[at] : null;
    // `base` = when the phone last saw this order: saved by another phone since then = the two are joined first.
    if (old && b.base && b.base !== old.at) return res.status(409).json({ error: CHANGED, code: 'changed', tab: old });
    const kind = ['table', 'later', 'delivery', 'tab'].includes(b.kind) ? b.kind : old ? old.kind || 'tab' : 'tab';
    // Version 2.0.1: a delivery taken by phone or WhatsApp keeps its address and delivery fee until it is paid.
    const fee = kind === 'delivery' ? deliveryFeeOf(b.fee) : 0;
    if (fee === null) return bad(res, 'The delivery fee must be between Rs 0 and Rs 5,000.');
    const table = kind === 'table' ? Math.round(Number(b.table)) || (old && old.table) || 0 : 0;
    if (kind === 'table' && !old && list.some((t) => t.kind === 'table' && t.table === table)) return res.status(409).json({ error: `Table ${table} already has an open order. Open that one.`, code: 'busy' });
    // What was taken off since the last save.
    const removed = [];
    if (old) {
      const now = new Map();
      lines.forEach((l) => now.set(lineId(l), (now.get(lineId(l)) || 0) + l.qty));
      const was = new Map();
      old.lines.forEach((l) => was.set(lineId(l), (was.get(lineId(l)) || 0) + l.qty));
      for (const l of old.lines) { const k = lineId(l); if (!was.has(k)) continue; const less = was.get(k) - (now.get(k) || 0); was.delete(k); if (less > 0) removed.push({ name: l.name + (l.label ? ` (${l.label})` : ''), qty: less, amount: money(less * l.price) }); }
    }
    if (old && old.paid && (removed.length || lines.length !== old.lines.length)) return bad(res, 'This order is already paid. Make a new one for anything more.');
    const reason = str(b.reason, 120);
    if (removed.length && !reason) return res.status(409).json({ error: 'Why is it taken off the order?', code: 'reason', removed });
    let schedule = old ? old.schedule || null : null;
    if (b.schedule && /^\d{4}-\d{2}-\d{2}$/.test(b.schedule.date || '') && /^\d{2}:\d{2}$/.test(b.schedule.time || '')) schedule = { date: b.schedule.date, time: b.schedule.time };
    const tab = {
      id: req.params.id, title, kind, ...(table ? { table } : {}), lines, name: str(b.name, 80), pan: str(b.pan, 20), phone: str(b.phone, 20), note: str(b.note, 200),
      ...(schedule ? { schedule } : {}), ...(old && old.rang ? { rang: old.rang } : {}),
      // 14 Dec 2026: its bill printed before payment; a change to the items makes it out of date (a new bill then).
      // The customer's name, phone, PAN and note stand on that paper too (28 Dec 2026).
      ...(old && old.bill ? { bill: Object.assign({}, old.bill, (old.name || '') !== str(b.name, 80) || (old.pan || '') !== str(b.pan, 20) || (old.phone || '') !== str(b.phone, 20) || (old.note || '') !== str(b.note, 200) || JSON.stringify(old.lines.map(lineId)) !== JSON.stringify(lines.map(lineId)) || JSON.stringify(old.lines.map((l) => [l.qty, l.note || ''])) !== JSON.stringify(lines.map((l) => [l.qty, l.note || ''])) ? { stale: true } : {}) } : {}),
      ...(kind === 'delivery' ? { fee, address: str(b.address, 200), ...deliverySpot(b) } : {}),
      // A takeaway for later that was paid when it was ordered stays on the list (as paid) until it is collected.
      ...(/^PM-\d{5,}$/.test(b.paid || '') ? { paid: b.paid } : old && old.paid ? { paid: old.paid } : {}),
      by: old ? old.by : who(req), byName: old ? old.byName || '' : nameOf(req), openedAt: old ? old.openedAt : new Date().toISOString(), at: new Date().toISOString(),
    };
    if (at >= 0) list[at] = tab; else list.push(tab);
    await tabs.set(list);
    if (removed.length && x.deskLog) for (const r of removed) await x.deskLog({ kind: 'remove', by: who(req), name: nameOf(req), text: `${r.qty} × ${r.name} taken off ${title}: ${reason}`, amount: r.amount });
    res.json(tab);
  }));
  // Move an order to another table; if that table has an order, the two become one (version 1.3).
  app.post('/api/desk/tabs/:id/move', desk, json, oneByOne((req) => req.params.id, async (req, res) => {
    const to = Math.round(Number(req.body && req.body.table));
    if (!(to >= 1 && to <= 99)) return bad(res, 'Choose the table to move it to.');
    const list = tabs.get().slice();
    const t = list.find((v) => v.id === req.params.id);
    if (!t) { const gone = goneOf(req.params.id); return gone ? sayGone(res, gone) : res.sendStatus(404); }
    const other = list.find((v) => v.id !== t.id && v.kind === 'table' && v.table === to);
    const from = t.title;
    if (other) {
      if (other.bill) other.bill.stale = true;
      for (const l of t.lines) { const twin = other.lines.find((v) => lineId(v) === lineId(l) && (v.note || '') === (l.note || '')); if (twin) twin.qty += l.qty; else other.lines.push(l); }
      other.at = new Date().toISOString();
      if (!other.phone && t.phone) other.phone = t.phone;
      if (!other.name && t.name) other.name = t.name;
      await tabs.set(list.filter((v) => v.id !== t.id));
      await closeTab(t.id, { how: 'merged', title: from, table: t.table || 0, into: other.id, intoTable: to, name: nameOf(req) });
      // 14 Dec 2026: an order with a printed, unpaid bill joins another: that bill is replaced by the joined order's.
      // Done last: the two orders are one before anything is waited for, so nothing saved meanwhile is undone.
      if (t.bill) {
        const all = book.get(); const ob = all.bills.find((v) => v.id === t.bill.id && v.unpaid && !v.cancelled);
        if (ob) { ob.cancelled = { at: new Date().toISOString(), by: who(req), reason: `Order joined Table ${to}` }; await book.set(all); await undoBill(ob, req, `Bill ${ob.no} cancelled: ${from} joined Table ${to}`); }
      }
      audit(who(req), 'tab-merged', `${from} into Table ${to}`);
      return res.json(other);
    }
    t.kind = 'table'; t.table = to; t.title = `Table ${to}`; t.at = new Date().toISOString();
    await tabs.set(list);
    // Its printed bill goes along: the list, the search and the paid paper say the new table.
    if (t.bill) { const all = book.get(); const pb = all.bills.find((v) => v.id === t.bill.id && v.unpaid && !v.cancelled); if (pb) { pb.table = String(to); await book.set(all); } }
    audit(who(req), 'tab-moved', `${from} to Table ${to}`);
    res.json(t);
  }));
  app.delete('/api/desk/tabs/:id', desk, oneByOne((req) => req.params.id, async (req, res) => {
    const t = tabs.get().find((v) => v.id === req.params.id);
    if (!t) return res.json({ ok: true, gone: goneOf(req.params.id) });
    // 14 Dec 2026: an order whose bill was printed waits for its payment; only the owner can drop it (and its bill).
    const tb = t && t.bill ? book.get().bills.find((v) => v.id === t.bill.id && v.unpaid && !v.cancelled) : null;
    if (tb && !isOwner(req)) return res.status(409).json({ error: `Bill ${tb.no} is printed for this order. Take the payment, or ask the owner to delete it.`, code: 'billed' });
    if (tb) {
      const all = book.get(); const ob = all.bills.find((v) => v.id === tb.id);
      ob.cancelled = { at: new Date().toISOString(), by: who(req), reason: `Order deleted${req.query.reason ? `: ${str(req.query.reason, 100)}` : ''}` }; await book.set(all);
      await undoBill(ob, req, `Bill ${ob.no} cancelled with the order of ${t.title}`);
    }
    if (t) {
      await tabs.set(tabs.get().filter((v) => v.id !== req.params.id));
      await closeTab(t.id, { how: req.query.done === '1' ? (t.paid ? 'collected' : 'sent') : 'deleted', title: t.title, table: t.table || 0, name: nameOf(req) });
      audit(who(req), 'tab-dropped', `${t.title} (${t.lines.length} lines)`);
      const amount = money(t.lines.reduce((n, l) => n + l.price * l.qty, 0));
      if (t.lines.length && x.deskLog && !(t.paid && req.query.done === '1')) await x.deskLog({ kind: 'cancel', by: who(req), name: nameOf(req), text: `Order of ${t.title} deleted (${t.lines.length} lines)${req.query.reason ? `: ${str(req.query.reason, 120)}` : ''}`, amount });
    }
    res.json({ ok: true });
  }));

  /* A discount above the staff limit: staff ask, the owner's phone rings, she taps Approve or Refuse (kept in memory). */
  const approvals = new Map();
  app.post('/api/desk/approvals', desk, json, async (req, res) => {
    const percent = Math.round(Number(req.body && req.body.percent) * 10) / 10;
    const amount = money(req.body && req.body.amount);
    if (!(percent > 0 && percent <= 100)) return bad(res, 'No discount to ask for.');
    for (const [k, v] of approvals) if (Date.now() - v.at > 60 * 60e3) approvals.delete(k);
    const a = { id: 'ap_' + crypto.randomBytes(5).toString('hex'), at: Date.now(), status: 'waiting', percent, amount, total: money(req.body && req.body.total), what: str(req.body && req.body.what, 60), by: nameOf(req) };
    approvals.set(a.id, a);
    if (x.onApproval) x.onApproval(a);
    res.json(a);
  });
  app.get('/api/desk/approvals', desk, (req, res) => res.json([...approvals.values()].filter((v) => Date.now() - v.at < 30 * 60e3).sort((p, q) => q.at - p.at)));
  app.get('/api/desk/approvals/:id', desk, (req, res) => { const a = approvals.get(req.params.id); if (!a) return res.sendStatus(404); res.json(a); });
  app.post('/api/admin/approvals/:id', admin, json, async (req, res) => {
    const a = approvals.get(req.params.id);
    if (!a) return res.sendStatus(404);
    if (a.status === 'waiting') { a.status = req.body && req.body.ok ? 'approved' : 'refused'; audit('owner', `discount-${a.status}`, `${a.percent}% asked by ${a.by}`); if (x.deskLog) await x.deskLog({ kind: 'discount', by: 'owner', name: 'Owner', text: `Discount of ${a.percent}% asked by ${a.by}: ${a.status}`, amount: a.amount }); }
    res.json(a);
  });

  /* ---------- version 17: bills waiting for their payment ---------- */
  const LABEL = { cash: 'Cash', esewa: 'eSewa', fonepay: 'Fonepay' };
  // A bill counts on the day it is paid; a waiting bill does not count yet.
  const payDay = (b) => day(b.paidAt || b.at);
  const counts = (b) => !b.cancelled && !b.unpaid;
  // A bill that will never be paid (replaced, or the order was deleted by the owner): points go back, counted things
  // go back on the shelf (they were taken off when the bill was made), and the desk log keeps it.
  async function undoBill(b, req, text) {
    if (b.points && b.points.used) await loyalty.add(b.points.phone, b.points.used, 'refund', { by: who(req), note: `Bill ${b.no} cancelled` });
    if (b.points && b.points.earned) await loyalty.add(b.points.phone, -b.points.earned, 'reverse', { by: who(req), note: `Bill ${b.no} cancelled` });
    if (!b.orderId) await returnStock(b.lines);
    if (x.deskLog) await x.deskLog({ kind: 'cancel', by: who(req), name: nameOf(req), text, amount: b.total });
  }
  function settle(bill, payment, by, extra) {
    bill.unpaid = false;
    bill.payment = payment;
    bill.paidAt = new Date().toISOString();
    bill.paidBy = by;
    Object.assign(bill, extra || {});
  }
  // The rider was paid at the door (or the order was paid some other way): its waiting bill is paid too.
  // `tick`: staff ticked the order "paid"; taking that tick off opens the bill again (reopenForOrder).
  async function settleForOrder(o, method, by, tick) {
    if (!o || !o.billNo) return null;
    const all = book.get();
    const bill = all.bills.find((v) => v.no === o.billNo && v.unpaid && !v.cancelled);
    if (!bill) return null;
    settle(bill, LABEL[method] || method || 'Cash', by, { paidVia: o.payment && o.payment.collected && o.payment.collected.driverId ? 'rider' : 'counter', ...(tick ? { byTick: true } : {}) });
    await book.set(all);
    audit(by, 'bill-paid', `${bill.no} ${bill.payment}`);
    return bill;
  }
  // Money that goes back to the customer: `back` is 'cash' (out of the drawer), 'online' or 'no' (the bill was wrong, not the sale).
  // One place for the owner's "Cancel the bill" and for the refund of a cancelled order. The order gets free for a new bill.
  async function cancelBill(b, { reason, back, req, at }) {
    const when = at || new Date().toISOString();
    const o = b.orderId ? orders.get().find((v) => v.id === b.orderId && v.billNo === b.no) : null;
    const wasPaid = !b.unpaid;
    const got = o && o.payment && o.payment.collected;
    // An online order that was paid stays paid unless somebody says that the money went back (old pages do not ask).
    const how = !wasPaid ? '' : back || (o && o.paid ? 'no' : '');
    b.cancelled = { at: when, by: who(req), reason, ...(how ? { back: { how, amount: b.total, ...(got && got.method === 'cash' && !got.atCounter ? { rider: true } : {}) } } : {}) };
    if (o) {
      const log = (what) => (o.log = o.log || []).push({ at: when, by: who(req), what });
      const price = () => { if (o.billed && o.billed.no === b.no) { o.total = o.billed.was; delete o.billed; } };
      delete o.billNo;
      if (!o.paid) { price(); log(`Bill ${b.no} cancelled`); } else if (how === 'no') {
        // Still paid: the next bill gets the same way and time of paying.
        noteWay(o, b);
        log(`Bill ${b.no} cancelled, the order stays paid`);
      } else if (o.status === 'cancelled') {
        o.refund = Object.assign({ amount: b.total, why: reason, at: when }, o.refund, { need: false, how: 'refunded', way: how, bill: b.no, doneAt: when, by: who(req), name: nameOf(req) });
        log(`Bill ${b.no} cancelled, the money went back (${how === 'cash' ? 'cash' : 'online'})`);
      } else {
        price();
        o.paid = false; delete o.paidAt;
        o.back = { no: b.no, amount: b.total, how, at: when, by: who(req) };
        if (got && got.atCounter) delete o.payment.collected;
        if (o.payment && ['esewa', 'fonepay'].includes(o.payment.method)) o.payment = Object.assign({}, o.payment, { method: 'later' }); // paid anew, at the cafe
        if (o.payment) delete o.payment.toCheck;
        log(`Bill ${b.no} cancelled, Rs. ${b.total} given back (${how === 'cash' ? 'cash' : 'online'}). The order is not paid now`);
        if (x.onMoneyBack) await x.onMoneyBack(o, who(req));
      }
      await orders.set(orders.get());
    }
    await book.set(book.get());
  }
  // The bill says how the money came; the order keeps it when the bill goes. What the rider took, or what was paid on the website, is there already.
  function noteWay(o, b) {
    if (o.payment && o.payment.collected) { delete o.payment.collected.old; return; }
    if (b.paidVia === 'online') return;
    o.payment = Object.assign({}, o.payment, { collected: { method: wayOf(b.payment), amount: b.total, at: b.paidAt || b.at, by: b.paidBy || b.by, atCounter: true } });
  }
  const wayOf = (payment) => (['cash', 'esewa'].find((v) => String(payment || '').toLowerCase().includes(v)) || (/fone/i.test(payment || '') ? 'fonepay' : String(payment || '').toLowerCase()));
  // The order is paid (again): what was given back before no longer matters, and the way it was paid is kept with it.
  async function paidNow(o, bill, by) {
    o.paid = true;
    // The order says how it was paid too: one placed as "Fonepay" and paid in cash at the counter is cash.
    o.payment = Object.assign({}, o.payment, { collected: { method: wayOf(bill.payment), amount: bill.total, at: bill.paidAt || bill.at, by, atCounter: true } });
    if (o.back) { delete o.back; if (x.onPaidAgain) await x.onPaidAgain(o, by); }
  }
  // "The money was given back" for a cancelled order: its paid bill goes with it (server/team.js). Gives the bill's number.
  async function refundForOrder(o, how, req) {
    const b = paidBillOf(o);
    if (!b) return '';
    await cancelBill(b, { reason: 'Order cancelled, money given back', back: how || (wayOf(b.payment) === 'cash' ? 'cash' : 'online'), req });
    await afterCancel(b, req);
    return b.no;
  }
  async function afterCancel(b, req) {
    audit(who(req), 'bill-cancelled', `${b.no} ${b.cancelled.reason}`);
    if (x.deskLog) await x.deskLog({ kind: 'cancel', by: who(req), name: nameOf(req), text: `Bill ${b.no} cancelled: ${b.cancelled.reason}`, amount: b.total });
    // Points go back the way they came.
    if (b.points && b.points.used) await loyalty.add(b.points.phone, b.points.used, 'refund', { by: who(req), note: `Bill ${b.no} cancelled` });
    if (b.points && b.points.earned) await loyalty.add(b.points.phone, -b.points.earned, 'reverse', { by: who(req), note: `Bill ${b.no} cancelled` });
  }
  // An order that is cancelled takes its waiting bill with it: nobody can pay it any more.
  async function orderCancelled(o, by) {
    const b = o && o.billNo ? book.get().bills.find((v) => v.no === o.billNo && v.unpaid && !v.cancelled) : null;
    if (!b) return;
    const at = new Date().toISOString();
    b.cancelled = { at, by, reason: 'The order was cancelled' };
    delete o.billNo;
    if (o.billed && o.billed.no === b.no) { o.total = o.billed.was; delete o.billed; }
    (o.log = o.log || []).push({ at, by, what: `Bill ${b.no} cancelled with the order` });
    if (b.points && b.points.used) await loyalty.add(b.points.phone, b.points.used, 'refund', { by, note: `Bill ${b.no} cancelled` });
    await book.set(book.get());
    audit(by, 'bill-cancelled', `${b.no} with its order`);
  }
  // Records from before 28 Dec 2026, put right at every start (nothing is left to do after the first): an order still tied to
  // its cancelled bill could never get another one, and the waiting bill of a cancelled order could still be paid.
  async function repairOld() {
    let freed = 0; let dropped = 0; const byNo = new Map(book.get().bills.map((b) => [b.no, b]));
    for (const o of orders.get().slice()) {
      const b = o && o.billNo ? byNo.get(o.billNo) : null;
      if (!b || b.orderId !== o.id) continue;
      if (b.cancelled) {
        delete o.billNo; freed += 1;
        // `old`: the open drawer never counted this cash, so the update does not put it in by itself (server/cafe.js).
        if (o.paid && !b.unpaid && o.status !== 'cancelled' && !(o.payment && o.payment.collected)) { noteWay(o, b); if (o.payment.collected) o.payment.collected.old = true; }
        (o.log = o.log || []).push({ at: new Date().toISOString(), by: 'system', what: `Bill ${b.no} was cancelled, a new bill can be made` });
      } else if (b.unpaid && o.status === 'cancelled') { await orderCancelled(o, 'system'); dropped += 1; }
    }
    if (!freed && !dropped) return;
    await orders.set(orders.get());
    console.log(`Old bills put right: ${freed} order(s) free for a new bill, ${dropped} waiting bill(s) of cancelled orders cancelled`);
  }
  setImmediate(() => repairOld().catch((e) => console.error('Old bills could not be put right:', e.message)));
  const paidBillOf = (o) => (o && o.billNo ? book.get().bills.find((v) => v.no === o.billNo && !v.unpaid && !v.cancelled) : null);
  async function reopenForOrder(o, by) {
    const bill = paidBillOf(o);
    if (!bill || !bill.byTick) return;
    Object.assign(bill, { unpaid: true, payment: 'Pay later' });
    for (const k of ['paidAt', 'paidBy', 'paidVia', 'byTick']) delete bill[k];
    await book.set(book.get());
    audit(by, 'bill-reopened', bill.no);
  }
  // At the cafe, pickup or delivery: what the lists and one bill alone say.
  const billType = (bl) => { if (bl.delivery) return 'delivery'; const o = bl.orderId && orders.get().find((v) => v.id === bl.orderId); return o ? o.type : bl.table ? 'dinein' : 'pickup'; };
  // The counter takes the payment of a waiting bill (pickup, or a delivery the rider did not close).
  const billOf = (id) => book.get().bills.find((v) => v.id === id || v.no === id);
  app.post('/api/desk/bills/:id/settle', desk, json, oneByOne((req) => (billOf(req.params.id) || {}).tabId || req.params.id, async (req, res) => {
    const all = book.get();
    const bill = all.bills.find((v) => v.id === req.params.id || v.no === req.params.id);
    if (!bill) return res.sendStatus(404);
    if (bill.cancelled) return res.status(409).json({ error: `Bill ${bill.no} is cancelled${bill.cancelled.replacedBy ? `: bill ${bill.cancelled.replacedBy} took its place` : ''}.`, code: 'cancelled' });
    if (!bill.unpaid) return bad(res, `Bill ${bill.no} is already paid (${bill.payment}).`);
    if (bill.orderId && (orders.get().find((v) => v.id === bill.orderId) || {}).status === 'cancelled') return res.status(409).json({ error: `Order ${bill.orderId} was cancelled, so its bill ${bill.no} cannot be paid.`, code: 'cancelled' });
    if (bill.orderId && x.riderOnly) { const o = orders.get().find((v) => v.id === bill.orderId); if (o && x.riderOnly(o, req)) return res.status(403).json({ error: x.RIDER_ONLY_TEXT, code: 'rider' }); }
    const payments = SETUP().payments;
    const payment = payments.includes(req.body.payment) ? req.body.payment : '';
    if (!payment) return bad(res, 'Choose how it was paid.');
    // Items were added after this bill was printed: paying it would close the table without them.
    const openTab = bill.tabId && tabs.get().find((t) => t.id === bill.tabId);
    if (openTab && openTab.bill && openTab.bill.stale && !req.body.fonepayRef) return res.status(409).json({ error: `${openTab.title} changed after bill ${bill.no} was printed. Open the order and take the payment there, so the new items are on the bill.`, code: 'changed', tab: openTab });
    const received = Number(req.body.received) > 0 ? money(req.body.received) : 0;
    if (req.body.fonepayRef && x.fonepay && x.fonepay()) {
      const u = await x.fonepay().use(str(req.body.fonepayRef, 40), 'settle', bill.id, bill.total);
      if (u.error) return bad(res, u.error);
      bill.fonepay = { ref: u.p.ref, trace: u.p.trace || '', checked: !u.p.manual };
    }
    settle(bill, bill.fonepay ? (payments.find((v) => /fone/i.test(v)) || 'Fonepay') : payment, who(req), { received, change: received > bill.total ? money(received - bill.total) : 0, paidVia: 'counter' });
    await book.set(all);
    if (bill.orderId) {
      const list = orders.get();
      const o = list.find((v) => v.id === bill.orderId);
      if (o && !o.paid) {
        await paidNow(o, bill, who(req));
        (o.log = o.log || []).push({ at: bill.paidAt, by: who(req), what: `Paid at the counter (${payment}), bill ${bill.no}` });
        await orders.set(orders.get());
      }
    }
    // 14 Dec 2026: a cafe order whose bill was printed before payment is closed now.
    if (bill.tabId && openTab && openTab.bill && openTab.bill.id === bill.id) await finishTab(openTab, bill, req);
    audit(who(req), 'bill-paid', `${bill.no} ${payment}`);
    res.json(bill);
  }));
  // A paid order is closed. Money that is already in (a Fonepay QR) for an order that got more items meanwhile: only
  // the paid items leave, the rest stays open under the same table.
  async function finishTab(tab, bill, req) {
    tab = tabs.get().find((t) => t.id === tab.id) || tab; // as it is now, not as it was before the waits
    const left = bill.lines.filter((l) => l.key || l.name).map((l) => ({ k: lineId(l), qty: l.qty }));
    const rest = [];
    if (bill.fonepay) {
      for (const l of tab.lines) {
        let qty = l.qty;
        for (const p of left) { if (p.k !== lineId(l) || !p.qty) continue; const n = Math.min(p.qty, qty); p.qty -= n; qty -= n; }
        if (qty > 0) rest.push(Object.assign({}, l, { qty }));
      }
    }
    if (rest.length) {
      await tabs.set(tabs.get().map((t) => { if (t.id !== tab.id) return t; const u = Object.assign({}, t, { lines: rest, at: new Date().toISOString() }); delete u.bill; return u; }));
      return;
    }
    await tabs.set(tabs.get().filter((t) => t.id !== tab.id));
    await closeTab(tab.id, { how: 'paid', title: tab.title, table: tab.table || 0, billNo: bill.no, name: nameOf(req) });
  }
  const waiting = () => book.get().bills.filter((b) => b.unpaid && !b.cancelled).map((b) => ({ id: b.id, no: b.no, at: b.at, total: b.total, payWhen: b.payWhen, orderId: b.orderId, table: b.table, tabId: b.tabId || '', name: b.customer.name, phone: b.customer.phone }));

  // Bills of one day (Nepal time), newest first, with the day's totals.
  app.get('/api/desk/bills', desk, (req, res) => {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || '')) ? req.query.date : day(new Date().toISOString());
    // Version 18: each bill says what it was: at a table (dine-in), a pickup / takeaway, or a delivery.
    const typeOf = billType;
    const list = book.get().bills.filter((b) => day(b.at) === d).reverse().map((bl) => Object.assign({}, bl, { type: typeOf(bl) }));
    const good = book.get().bills.filter((b) => counts(b) && payDay(b) === d);
    // Paid on this day but made on another: in the day's money, so the iPad lists them beside the day's own bills.
    const older = good.filter((b) => day(b.at) !== d).map((bl) => Object.assign({}, bl, { type: typeOf(bl) }));
    const byPay = {};
    good.forEach((b) => { byPay[b.payment] = money((byPay[b.payment] || 0) + b.total); });
    // 10 Dec 2026 (owner): that day's website / app orders that have no bill yet, so their bill can be printed any day.
    const noBill = orders.get().filter((o) => !o.billNo && day(o.createdAt) === d).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    res.json({ date: d, bills: list, older, orders: noBill, summary: { count: good.length, total: money(good.reduce((n, b) => n + b.total, 0)), discount: money(good.reduce((n, b) => n + b.discount.amount, 0)), byPayment: byPay, waiting: waiting(), cancelled: list.filter((b) => b.cancelled).length, cancelledTotal: money(list.filter((b) => b.cancelled).reduce((n, b) => n + b.total, 0)), pointsUsed: good.reduce((n, b) => n + ((b.points && b.points.used) || 0), 0), deliveryFees: money(good.reduce((n, b) => n + feeOfBill(b), 0)), first: list.length ? list[list.length - 1].no : '', last: list.length ? list[0].no : '' } });
  });
  // Totals between two days (version 14): today, this week, this month or any dates; cash apart from online.
  app.get('/api/desk/bills-summary', desk, (req, res) => {
    const today = day(new Date().toISOString());
    const ok = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
    const from = ok(req.query.from) ? req.query.from : today;
    const to = ok(req.query.to) ? req.query.to : today;
    const days = {};
    const sum = { count: 0, total: 0, cash: 0, online: 0, discount: 0, cancelled: 0, byPayment: {} };
    for (const b of book.get().bills) {
      const k = payDay(b);
      if (k < from || k > to) continue;
      if (b.cancelled) { sum.cancelled += 1; continue; }
      if (b.unpaid) continue;
      const d = days[k] || (days[k] = { day: k, count: 0, total: 0, cash: 0, online: 0 });
      const cash = /cash/i.test(b.payment || '');
      for (const r of [d, sum]) { r.count += 1; r.total = money(r.total + b.total); if (cash) r.cash = money(r.cash + b.total); else r.online = money(r.online + b.total); }
      sum.discount = money(sum.discount + ((b.discount && b.discount.amount) || 0));
      sum.byPayment[b.payment] = money((sum.byPayment[b.payment] || 0) + b.total);
    }
    res.json({ from, to, sum, days: Object.values(days).sort((x, y) => (x.day < y.day ? 1 : -1)) });
  });
  app.get('/api/desk/bills/:id', desk, (req, res) => {
    // By its id, its number, or the ref it was sent with (after a lost answer the iPad asks whether that bill was made).
    const b = book.get().bills.find((v) => v.id === req.params.id || v.no === req.params.id || (v.ref && v.ref === req.params.id));
    if (!b) return res.sendStatus(404);
    const o = b.orderId && orders.get().find((v) => v.id === b.orderId);
    res.json(Object.assign({}, b, { type: billType(b) }, o && o.billNo === b.no && o.refund && o.refund.how === 'credit' ? { asPoints: true } : {}));
  });

  app.post('/api/desk/bills', desk, json, oneByOne((req) => str(req.body && (req.body.tabId || req.body.orderId || req.body.ref), 40), async (req, res) => {
    const b = req.body || {};
    // The same bill sent again (a double tap, bad internet) gets the bill it already made.
    const again = /^[a-z0-9]{8,40}$/i.test(b.ref || '') && book.get().bills.find((v) => v.ref === b.ref);
    if (again) return res.json(again);
    const goneTab = goneOf(b.tabId);
    if (goneTab) return sayGone(res, goneTab);
    const seen = b.tabId && b.tabAt ? tabs.get().find((t) => t.id === b.tabId) : null;
    if (seen && seen.at !== b.tabAt && !b.fonepayRef) return res.status(409).json({ error: CHANGED, code: 'changed', tab: seen });
    const lines = (Array.isArray(b.lines) ? b.lines : []).slice(0, 200).map((l) => ({
      key: stockKey(l && l.key), name: str(l && l.name, 100), label: str(l && l.label, 60), price: money(l && l.price), qty: Math.round(Number(l && l.qty)), ...(l && l.note ? { note: str(l.note, 80) } : {}),
    })).filter((l) => l.name);
    if (!lines.length) return bad(res, 'Add at least one item to the bill.');
    if (lines.some((l) => !Number.isFinite(l.price) || l.price < 0 || l.price > 1e6 || !(l.qty >= 1 && l.qty <= 999))) return bad(res, 'One of the lines has a wrong price or quantity.');
    const subtotal = money(lines.reduce((n, l) => n + l.price * l.qty, 0));
    let dKind = b.discount && b.discount.kind === 'percent' ? 'percent' : 'amount';
    let dValue = Math.max(0, Number(b.discount && b.discount.value) || 0);
    if (dKind === 'percent' && dValue > 100) return bad(res, 'A discount cannot be more than 100%.');
    let dAmount = Math.min(subtotal, money(dKind === 'percent' ? subtotal * dValue / 100 : dValue));
    // Staff may give a discount up to the limit; a bigger one needs the owner (logged in, or the owner's password).
    const cap = Number(SETUP().maxDiscount);
    // Santa's wheel (15 Dec 2026, owner: "staff will have option to enter discount up to 50%"): the % the customer's
    // app shows (5, 10 or 50) needs no owner. An app order's own wheel discount was already given by the server, so it
    // does not count against the staff limit either.
    const wheelPct = wheelOn() && b.discount && b.discount.wheel === true && dKind === 'percent' && [5, 10, 50].includes(dValue) ? dValue : 0;
    const ownO = str(b.orderId, 40) ? orders.get().find((v) => v.id === str(b.orderId, 40)) : null;
    let own = ownO && ownO.wheel ? Number(ownO.wheel.amount) || 0 : 0;
    // A new bill for a paid order whose first bill (with a discount) was cancelled: it says what was really paid.
    let kept = 0;
    if (ownO && ownO.paid && !ownO.billNo && ownO.billed && money(subtotal - dAmount - ownO.total) >= 0.01) { kept = money(subtotal - dAmount - ownO.total); dKind = 'amount'; dAmount = money(dAmount + kept); dValue = dAmount; own += kept; }
    const share = subtotal > 0 ? Math.max(0, dAmount - own) / subtotal * 100 : 0;
    if (!wheelPct && share > cap + 1e-9 && !isOwner(req)) {
      // The owner said yes from her phone (version 1.5): an approval for at least this share, used once.
      const ap = approvals.get(String(b.approvalId || ''));
      const okd = ap && ap.status === 'approved' && ap.percent + 1e-9 >= share && Date.now() - ap.at < 30 * 60e3;
      if (okd) { approvals.delete(ap.id); }
      const pw = typeof b.ownerPassword === 'string' ? b.ownerPassword : '';
      if (!okd && !pw) return res.status(403).json({ error: `A discount above ${cap}% needs the owner's password.`, code: 'owner' });
      if (!okd && !ownerOk(req, pw)) { audit(who(req), 'discount-refused', `${share.toFixed(1)}%`); return res.status(403).json({ error: 'That is not the owner password.', code: 'owner' }); }
    }
    // Pick Me points: the guest's phone can spend points on the bill and earns points on what is paid in money.
    const L = loyalty.on() ? loyalty.rules() : null;
    const phone = loyalty.normPhone(b.customer && b.customer.phone);
    let used = 0;
    if (L && phone && Number(b.usePoints) > 0) {
      used = Math.floor(Number(b.usePoints));
      // The points on this order's printed bill come back when this bill takes its place, so they count as there.
      const oldTab = b.tabId && tabs.get().find((t) => t.id === b.tabId);
      const old = oldTab && oldTab.bill && book.get().bills.find((v) => v.id === oldTab.bill.id && v.unpaid && !v.cancelled);
      const have = loyalty.balance(phone) + (old && old.points && old.points.phone === phone ? Number(old.points.used) || 0 : 0);
      if (used > have) return bad(res, `This number has only ${have} points.`);
      if (used < Number(L.minSpend)) return bad(res, `Points can be used from ${L.minSpend} points.`);
      used = Math.min(used, Math.floor((subtotal - dAmount) / (Number(L.rupeesPerPoint) || 1)));
    }
    const pointsValue = money(used * (L ? Number(L.rupeesPerPoint) || 1 : 1));
    // Version 2.0.1: a delivery taken by phone or WhatsApp carries its delivery fee (not discounted, earns no points).
    let delivery = null;
    if (b.delivery && typeof b.delivery === 'object' && !str(b.orderId, 40)) {
      const fee = deliveryFeeOf(b.delivery.fee);
      if (fee === null) return bad(res, 'The delivery fee must be between Rs 0 and Rs 5,000.');
      delivery = { fee, address: str(b.delivery.address, 200) };
    }
    const fee = delivery ? delivery.fee : 0;
    const payments = SETUP().payments;
    // 10 Dec 2026 (owner: "print means final bill"): an order already paid (Fonepay, eSewa, the rider) gets its bill
    // with the way it was paid; nothing is chosen at the counter and no money is counted twice.
    const po0 = !b.payLater && str(b.orderId, 40) ? orders.get().find((v) => v.id === str(b.orderId, 40)) : null;
    const paidOrder = po0 && po0.paid && !po0.billNo ? po0 : null;
    if (po0 && po0.billNo) {
      const same = /^[a-z0-9]{8,40}$/i.test(b.ref || '') && book.get().bills.find((v) => v.ref === b.ref);
      if (same) return res.json(same); // a retry of the bill just made
      return res.status(409).json({ error: `This order already has bill ${po0.billNo}.`, billNo: po0.billNo });
    }
    // Never "Online" by a guess: when nobody wrote down how it was paid, the page asks and sends it, and an old page gets cash.
    const how0 = paidOrder ? PAID.way(paidOrder) : '';
    const paidHow = () => (how0 ? PAID.label(how0, payments) : payments.includes(b.payment) ? b.payment : payments.find((v) => /cash/i.test(v)) || 'Cash');
    // Version 18: how it was paid is always chosen (cash stays in the drawer, online money goes to the bank).
    if (!b.payLater && !paidOrder && !payments.includes(b.payment)) return bad(res, 'Choose how it was paid: cash or one of the online ways.');
    const payment = payments.includes(b.payment) ? b.payment : payments[0];
    const total = money(subtotal - dAmount - pointsValue + fee);
    const received = Number(b.received) > 0 ? money(b.received) : 0;
    const pan = str(b.customer && b.customer.pan, 20).replace(/\s+/g, '');
    if (pan && !/^\d{9}$/.test(pan)) return bad(res, 'A PAN number has 9 digits. Check it, or leave it empty.');
    const all = book.get();
    // The same bill sent twice (a double tap, a retry after bad internet) is saved once.
    const ref = /^[a-z0-9]{8,40}$/i.test(b.ref || '') ? b.ref : '';
    const twin = ref && all.bills.find((v) => v.ref === ref);
    if (twin) return res.json(twin);
    const orderId = str(b.orderId, 40);
    // A cancelled order whose money went back (or became points) gets no bill: it would count as sold with no money behind it.
    const shut = orderId ? orders.get().find((v) => v.id === orderId) : null;
    if (shut && shut.status === 'cancelled' && shut.refund && !shut.refund.need) return res.status(409).json({ error: `Order ${shut.id} was cancelled and its money was ${shut.refund.how === 'credit' ? 'kept as Pick Me points' : 'given back'}, so it gets no bill.`, code: 'refund' });
    // Version 17: "Print the bill, pay later" for a delivery or pickup order. The bill is made and printed now and
    // waits for the payment: the rider at the door (cash or QR) or the counter ("Take payment") closes it.
    let later = null;
    let laterAddr = '';
    const tabId = /^t_[a-z0-9]{6,30}$/.test(b.tabId || '') ? b.tabId : '';
    const tab0 = tabId ? tabs.get().find((t) => t.id === tabId) : null;
    if (b.payLater && orderId) {
      const o = orders.get().find((v) => v.id === orderId);
      if (!o || !['delivery', 'pickup', 'dinein'].includes(o.type)) return bad(res, 'Pay later is for delivery, pickup and dine-in orders.');
      if (o.paid) return bad(res, 'This order is already paid.');
      if (o.billNo) return bad(res, `This order already has bill ${o.billNo}.`);
      // 14 Dec 2026 (owner: "sometimes the customer asks for the bill before paying"): a dine-in order's bill is
      // printed now and paid at the counter.
      later = o.type === 'dinein' ? 'counter' : o.type;
      // Test round 7 Dec 2026: the pay-later delivery paper had no address; the bill keeps where it goes.
      if (o.type === 'delivery' && o.address) laterAddr = str(o.address, 200);
    } else if (b.payLater) {
      // 14 Dec 2026: a cafe order (a table, a takeaway kept as an order): the final bill is printed before the customer
      // pays. The order stays open with its bill; "Take payment" later records cash or Fonepay and closes it.
      if (!tab0) return bad(res, 'Save the order first, then print its bill.');
      if (tab0.paid) return bad(res, 'This order is already paid.');
      later = 'counter';
    }
    // The order's earlier bill that is still unpaid (printed, then the order changed): this bill takes its place.
    const all0 = book.get();
    const replaced = tab0 && tab0.bill ? all0.bills.find((v) => v.id === tab0.bill.id && v.unpaid && !v.cancelled) : null;
    // A delivery paid at the door is paid and closed by its rider: staff print its bill as "pay later".
    if (orderId && !b.payLater && x.riderOnly) { const o = orders.get().find((v) => v.id === orderId); if (o && !o.paid && x.riderOnly(o, req)) return res.status(403).json({ error: x.RIDER_ONLY_TEXT, code: 'rider' }); }
    // 9 Dec 2026: paid with the Fonepay QR with the amount: only a payment Fonepay confirmed, for this total, used once
    // (for this bill's own ref: a retry of the same bill is the twin above). Checked after every refusal above.
    let fpPaid = null;
    if (!b.payLater && !paidOrder && b.fonepayRef && x.fonepay && x.fonepay()) {
      if (!ref) return bad(res, 'This bill has no reference. Please try again.');
      const u = await x.fonepay().use(str(b.fonepayRef, 40), 'bill', ref, total);
      if (u.error) return bad(res, u.error);
      fpPaid = { ref: u.p.ref, trace: u.p.trace || '', checked: !u.p.manual };
    }
    // A bill for a website or app order earns its points through the order itself, not twice.
    const earn = L && phone && !orderId ? Math.floor((total - fee) * Number(L.percent) / 100 / (Number(L.rupeesPerPoint) || 1)) : 0;
    const bill = {
      id: 'bl_' + crypto.randomBytes(6).toString('hex'), ref, n: all.next, no: billNo(all.next), at: new Date().toISOString(), by: who(req), byName: nameOf(req),
      lines, subtotal, discount: { kind: dKind, value: dValue, amount: dAmount, reason: wheelPct ? `Santa's wheel ${wheelPct}%` : str(b.discount && b.discount.reason, 80) || (kept ? ownO.billed.reason || 'Discount on the first bill' : ''), ...(wheelPct ? { wheel: wheelPct } : {}) }, total,
      payment: later ? 'Pay later' : paidOrder ? paidHow() : fpPaid ? (payments.find((v) => /fone/i.test(v)) || 'Fonepay') : payment, received: later || paidOrder ? 0 : received, change: !later && !paidOrder && received > total ? money(received - total) : 0,
      ...(paidOrder ? { paidAt: PAID.paidAt(paidOrder), paidVia: paidOrder.payment && paidOrder.payment.collected && paidOrder.payment.collected.driverId ? 'rider' : how0 && how0 !== 'cash' && !(paidOrder.payment.collected || {}).atCounter ? 'online' : 'counter' } : {}),
      ...(later ? { unpaid: true, payWhen: later } : {}),
      ...(tabId && later === 'counter' && !orderId ? { tabId } : {}),
      ...(replaced ? { replaces: replaced.no } : {}),
      ...(laterAddr ? { address: laterAddr } : {}),
      customer: { name: str(b.customer && b.customer.name, 80), pan, phone: str(b.customer && b.customer.phone, 20) },
      table: str(b.table, 12), note: str(b.note, 200), orderId,
      ...(delivery ? { delivery } : {}),
      ...(used || earn ? { points: { phone, used, value: pointsValue, earned: earn } } : {}),
      ...(fpPaid ? { fonepay: fpPaid } : {}),
    };
    all.next += 1;
    all.bills.push(bill);
    const old = replaced ? all.bills.find((v) => v.id === replaced.id) : null;
    if (old) old.cancelled = { at: bill.at, by: who(req), reason: `Replaced by ${bill.no}: the order changed before it was paid`, replacedBy: bill.no };
    await book.set(all);
    audit(who(req), 'bill', `${bill.no} Rs ${bill.total}`);
    if (old) await undoBill(old, req, `Bill ${old.no} replaced by ${bill.no} (the order changed before it was paid)`);
    if (dAmount > 0 && x.deskLog) await x.deskLog({ kind: 'discount', by: who(req), name: nameOf(req), text: `Bill ${bill.no}: discount${bill.discount.reason ? ` (${bill.discount.reason})` : ''}`, amount: dAmount });
    if (used) await loyalty.add(phone, -used, 'spend', { by: who(req), note: `Bill ${bill.no}` });
    if (earn) await loyalty.add(phone, earn, 'earn', { by: who(req), note: `Bill ${bill.no}` });
    if (tabId && later === 'counter' && !orderId) {
      // The order stays open with its bill: Take payment pays this bill (unless the order changes again).
      const tl = tabs.get().slice(); const t = tl.find((v) => v.id === tabId);
      if (t) { t.bill = { id: bill.id, no: bill.no, total: bill.total, at: bill.at, discount: { kind: dKind, value: dValue, reason: bill.discount.reason }, usePoints: used, phone }; await tabs.set(tl); }
    } else if (tabId) {
      const t = tabs.get().find((v) => v.id === tabId);
      if (t) await finishTab(t, bill, req);
      else await closeTab(tabId, { how: 'paid', title: bill.table ? `Table ${bill.table}` : 'This order', table: Number(bill.table) || 0, billNo: bill.no, name: nameOf(req) });
    }
    // Counted items go down (an order's items were already taken off when it was placed).
    if (!orderId) await takeStock(lines);
    // A bill made for a website or app order marks that order as paid.
    if (orderId) {
      const list = orders.get();
      const o = list.find((v) => v.id === orderId);
      // A discount given on its bill: the order asks for the same money, so the rider, the counter and the customer see one sum.
      if (o && !o.paid && o.total !== bill.total) { o.billed = { no: bill.no, was: o.total, ...(bill.discount.reason ? { reason: bill.discount.reason } : {}) }; o.total = bill.total; }
      if (o && later) { o.billNo = bill.no; (o.log = o.log || []).push({ at: bill.at, by: who(req), what: `Bill ${bill.no} printed, to be paid ${later === 'delivery' ? 'at the door' : 'at pickup'}` }); await orders.set(orders.get()); }
      else if (o && o.paid && !o.billNo) {
        o.billNo = bill.no; if (o.billed) o.billed.no = bill.no;
        (o.log = o.log || []).push({ at: bill.at, by: who(req), what: `Bill ${bill.no} printed (already paid)` }); await orders.set(orders.get()); }
      else if (o && !o.paid) { await paidNow(o, bill, who(req)); o.billNo = bill.no; (o.log = o.log || []).push({ at: bill.at, by: who(req), what: `Bill ${bill.no} made, marked paid` }); await orders.set(orders.get()); }
    }
    if (x.onBill) Promise.resolve(x.onBill(bill)).catch(() => {}); // version 16: the Google review ask after a visit
    res.json(bill);
  }));

  app.post('/api/admin/bills/:id/cancel', admin, json, async (req, res) => {
    const all = book.get();
    const b = all.bills.find((v) => v.id === req.params.id);
    if (!b) return res.sendStatus(404);
    const reason = str(req.body && req.body.reason, 120);
    if (!reason) return bad(res, 'Write why this bill is cancelled.');
    if (!b.cancelled) {
      const back = ['cash', 'online', 'no'].includes(req.body.back) ? req.body.back : '';
      const po = b.orderId && back && back !== 'no' ? orders.get().find((v) => v.id === b.orderId && v.billNo === b.no) : null;
      if (po && po.refund && po.refund.how === 'credit') return res.status(409).json({ error: `The money of order ${po.id} was kept as Pick Me points, so it cannot be given back as well. Answer "No".`, code: 'points' });
      const waited = b.unpaid;
      await cancelBill(b, { reason, back, req });
      await afterCancel(b, req);
      // A cafe order waiting with this bill becomes a plain open order again.
      if (b.tabId) { const tl = tabs.get(); const t = tl.find((v) => v.id === b.tabId && v.bill && v.bill.id === b.id); if (t) { delete t.bill; await tabs.set(tl); } }
      // That order is billed again, so what was counted for this bill goes back first.
      if (waited && !b.orderId) await returnStock(b.lines);
    }
    res.json(b);
  });

  // Owner: all bills between two days as a spreadsheet file (for the accountant).
  app.get('/api/admin/bills.csv', admin, (req, res) => {
    const ok = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
    const today = day(new Date().toISOString());
    const from = ok(req.query.from) ? req.query.from : today;
    const to = ok(req.query.to) ? req.query.to : today;
    const q = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    const rows = [['Bill no', 'Date', 'Time', 'Customer', 'PAN', 'Phone', 'Items', 'Subtotal', 'Discount', 'Delivery fee', 'Total', 'Payment', 'By', 'Cancelled', 'Reason', 'Paid on', 'Not paid']];
    book.get().bills.filter((b) => day(b.at) >= from && day(b.at) <= to).forEach((b) => {
      const t = new Date(Date.parse(b.at) + NP_OFFSET).toISOString();
      rows.push([b.no, t.slice(0, 10), t.slice(11, 16), b.customer.name, b.customer.pan, b.customer.phone, b.lines.map((l) => `${l.qty} x ${l.name}${l.label ? ` (${l.label})` : ''}`).join('; '), b.subtotal, b.discount.amount, feeOfBill(b), b.total, b.payment, b.by, b.cancelled ? 'yes' : '', b.cancelled ? b.cancelled.reason : '', counts(b) ? payDay(b) : '', b.unpaid && !b.cancelled ? 'yes' : '']);
    });
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="pick-me-bills-${from}-to-${to}.csv"`);
    res.end('﻿' + rows.map((r) => r.map(q).join(',')).join('\r\n'));
  });

  function addToBackup(zip) {
    zip.addFile('bills.json', Buffer.from(JSON.stringify(book.get(), null, 1)));
    zip.addFile('bill-setup.json', Buffer.from(JSON.stringify(setup.get(), null, 1)));
  }
  // Restoring adds bills that are missing; nothing that exists is changed.
  async function restoreFromBackup(read) {
    const out = { bills: 0 };
    const old = read('bills.json');
    if (old && Array.isArray(old.bills)) {
      const all = book.get();
      const have = new Set(all.bills.map((b) => b.id));
      const add = old.bills.filter((b) => b && b.id && b.no && !have.has(b.id));
      if (add.length) {
        all.bills = all.bills.concat(add).sort((a, b) => String(a.at).localeCompare(String(b.at)));
        all.next = Math.max(all.next, Number(old.next) || 1, ...all.bills.map((b) => (b.n || 0) + 1));
        await book.set(all);
        out.bills = add.length;
      }
    }
    const s = read('bill-setup.json');
    if (s && typeof s === 'object' && !Object.keys(setup.get()).length) await setup.set(s);
    return out;
  }
  async function renameKeys(list) {
    const s = setup.get(); const stock = { ...(s.stock || {}) }; let n = 0;
    for (const [a, b] of list) if (stock[a] !== undefined) { if (stock[b] === undefined) stock[b] = stock[a]; delete stock[a]; n += 1; }
    if (n) await setup.set({ ...s, stock });
  }
  return { refundForOrder, orderCancelled, renameKeys, feeOfBill, settleForOrder, paidBillOf, reopenForOrder, payDay, counts, addToBackup, restoreFromBackup, stockZero, stockOutIds, takeStock, returnStock, tabs, book, setup, SETUP, day, money };
};
