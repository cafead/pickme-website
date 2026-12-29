/* Billing at the counter (version 13, reworked 27 Nov 2026 evening): make a bill, print it on the 80 mm
 * receipt printer, keep table tabs open, count stock, give and take Pick Me points, print the day's report.
 * Staff and the owner use it at /bill; the phone app shows the same page in its staff mode.
 * Printing: (1) the phone app's Bluetooth printing when the page runs inside the app, (2) Bluetooth straight from
 * the page (Chrome on Android or a computer), (3) the browser's print window (USB / any printer), (4) the RawBT
 * printer app on Android. All four print the same paper. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => Math.round(Number(n) * 100) / 100;
  const rs = (n) => 'Rs ' + money(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const IN_APP = Boolean(window.ReactNativeWebView);
  // The staff app on an iPhone cannot reach the receipt printer (Apple gives apps no classic Bluetooth): the app sets
  // PM_NO_PRINT, and the page offers WhatsApp instead of a Print button that could only fail.
  const NO_PRINT = IN_APP && Boolean(window.PM_NO_PRINT);
  // Inside the staff app the app shows its own "Billing" title: the page's own top bar would only take room.
  if (IN_APP) document.documentElement.classList.add('inapp');
  const toApp = (m) => window.ReactNativeWebView.postMessage(JSON.stringify(m));
  // A delivery paid at the door, with a rider on it, is paid and closed by the rider only (29 Nov 2026; since version 18
  // the server enforces it for every phone and for this website). Staff may print its bill ("pay later"); the owner can do everything.
  const riderCollects = (o) => Boolean(o && o.type === 'delivery' && o.driver && !['esewa', 'fonepay'].includes((o.payment || {}).method));
  const staffLocked = (o) => Boolean(S.me && S.me.role === 'staff' && riderCollects(o));
  const bankNote = (m) => (!m ? '' : /cash/i.test(m) ? '<p class="moneynote cash">Cash: it goes in the drawer.</p>' : `<p class="moneynote bank">${esc(m)}: paid online, it goes straight to the bank (never in the drawer).</p>`);
  const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const S = { me: null, content: null, setup: null, tab: 'orders', sec: 0, q: '', bill: fresh(), orders: [], tabs: [], bills: null, busy: false, pts: null, cartOpen: false, logo: null, freq: null, last: null, cash: null };
  try { S.last = JSON.parse(localStorage.getItem('pm_last_bill') || 'null'); } catch (e) { S.last = null; }

  function fresh() {
    // kind: takeaway (pay now) | table | later (a takeaway with a pick-up time) | delivery (taken by phone or WhatsApp,
    // version 2.0.1, with its address and delivery fee) | tab (an older named tab)
    return { fee: 0, feeTyped: false, address: '', loc: null, km: null, payBefore: false, kind: 'takeaway', tableNo: 0, schedule: null, paid: '', dirty: false, saved: false, lines: [], dKind: 'amount', dValue: '', dReason: '', name: '', pan: '', phone: '', table: '', note: '', payment: '', received: '', usePoints: '', orderId: '', tabId: '', tabTitle: '', tabAt: '', base: [], ref: rid() };
  }
  /* A short buzz on every tap, so staff feel that the tap was taken (setting kept on this device). */
  const vibeOn = () => { try { return localStorage.getItem('pm_vibe') !== 'off'; } catch (e) { return true; } };
  function buzz() {
    if (!vibeOn()) return;
    if (IN_APP) toApp({ type: 'tap' }); else if (navigator.vibrate) { try { navigator.vibrate(15); } catch (e) { /* not allowed */ } }
  }
  function toast(msg, bad) {
    const t = $('toast');
    t.textContent = msg; t.className = 'toast on' + (bad ? ' bad' : '');
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = 'toast'; }, bad ? 5000 : 2400);
  }
  async function api(method, url, body) {
    const headers = body ? { 'Content-Type': 'application/json' } : {};
    if (window.PM_TOKEN) headers['X-PM-Auth'] = window.PM_TOKEN; // inside the phone app
    let r;
    try { r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined }); } catch (e) { throw new Error('No internet connection. Please check it and try again.'); }
    newVersion(r.headers.get('x-pm-build'));
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && !/auth\/login/.test(url)) { gate('Please log in.'); throw new Error('Please log in.'); }
    if (!r.ok) { const e = new Error(data.error || 'Something went wrong. Please try again.'); e.code = data.code; e.data = data; throw e; }
    return data;
  }
  /* Version 25: this page stays open for days (the staff app never reloads it), so after an update it would keep running
   * the old code. When nothing is being worked on it reloads by itself; otherwise a line on top offers it. */
  let newer = '';
  function newVersion(v) {
    if (!v || !window.PM_V || v === window.PM_V || newer === v) return;
    try { if (sessionStorage.getItem('pm_reload') === v) return; } catch (e) { /* no storage: the line is still offered */ }
    newer = v;
  }
  function reloadNow() { try { sessionStorage.setItem('pm_reload', newer); } catch (e) { /* no storage */ } window.location.replace('/bill'); }
  let lastTap = Date.now();
  ['pointerdown', 'keydown'].forEach((n) => document.addEventListener(n, () => { lastTap = Date.now(); }, true));
  setInterval(() => {
    if (!newer || !S.ready) return;
    const idle = !window.PM_BUSY() && !$('qrbox') && !document.body.classList.contains('typing');
    if (idle && (document.hidden || Date.now() - lastTap > 60e3)) return reloadNow();
    if ($('newver')) return;
    const n = document.createElement('div'); n.id = 'newver';
    n.innerHTML = '<span>Billing has an update.</span><button type="button">Reload now</button>';
    n.querySelector('button').addEventListener('click', async () => { if (S.tab === 'new' && !(await leaveBill())) return; reloadNow(); });
    document.body.appendChild(n);
  }, 10e3);
  function gate(msg) {
    if (IN_APP) { $('view').innerHTML = '<p class="box">Please log in again in the app (Me &gt; staff login), then open Billing.</p>'; return; }
    $('gate').hidden = false; $('gate-msg').textContent = msg || '';
  }

  /* ---------- the things that can be sold ---------- */
  function catalogue() {
    if (S.cat0 && S.cat0.menu === S.content.menu && S.cat0.items === S.setup.items) return S.cat0.out;
    const out = [];
    ((S.content.menu || {}).categories || []).forEach((g) => (g.items || []).forEach((it) => {
      const prices = (it.prices || []).filter((p) => Number(p.price) > 0 && !p.hidden);
      if (prices.length) out.push({ id: it.id, name: it.name, group: g.name, groupId: g.id, image: it.image || '', prices: prices.map((p) => ({ label: p.label || '', price: Number(p.price), key: `${it.id}|${p.label || ''}` })) });
    }));
    // Counter-only items (from the set-up, or added by staff): never on the website or in the customers' app.
    (S.setup.items || []).forEach((it) => out.push({ id: it.id, name: it.name, group: it.group || 'Other', counter: true, by: it.by || '', image: it.image || '', prices: [{ label: '', price: Number(it.price), key: `${it.id}|` }] }));
    S.cat0 = { menu: S.content.menu, items: S.setup.items, out };
    return out;
  }
  const groups = () => [...new Set(catalogue().map((i) => i.group))];
  const left = (key) => { const n = (S.setup.stock || {})[key]; return Number.isFinite(n) ? n : null; };
  const onBill = (key) => S.bill.lines.filter((l) => l.key === key).reduce((n, l) => n + l.qty, 0);
  function addLine(key, name, label, price) {
    const l = S.bill.lines.find((v) => v.key === key && v.name === name && v.label === label && v.price === price && !v.note);
    if (l) l.qty += 1; else S.bill.lines.push({ key, name, label, price, qty: 1 });
    changed();
  }
  function totals(b) {
    const subtotal = money(b.lines.reduce((n, l) => n + l.price * l.qty, 0));
    const v = Math.max(0, Number(b.dValue) || 0);
    const discount = Math.min(subtotal, money(b.dKind === 'percent' ? subtotal * Math.min(v, 100) / 100 : v));
    const points = Math.min(Math.max(0, Math.floor(Number(b.usePoints) || 0)), Math.floor(subtotal - discount));
    // Version 2.0.1: a phone / WhatsApp delivery adds its delivery fee (never discounted, earns no points).
    const fee = b.kind === 'delivery' ? Math.max(0, money(Number(b.fee) || 0)) : 0;
    return { subtotal, discount, points, fee, total: money(subtotal - discount - points + fee), count: b.lines.reduce((n, l) => n + l.qty, 0) };
  }
  // After any change to the bill: redraw what shows it. An order on a table is saved with "Save the order"
  // (or by itself when staff go to another order), so a wrong tap can be taken back without a reason.
  function changed(touch) {
    if (touch !== false && S.bill.tabId) S.bill.dirty = true;
    if (S.tab !== 'new') return;
    paintCounts(); paintCart(); paintDock(); paintPicker();
  }

  /* ---------- New order / new bill (version 1.3) ----------
   * Top: who the order is for (a table, takeaway now, takeaway later). Then the menu: "Frequent" first, the other
   * sections reached by swiping sideways. Each item is one row: small photo, name, a price per size, how many. */
  const t12 = (hm) => { const [h, m] = String(hm || '').split(':').map(Number); return Number.isFinite(h) ? `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` : ''; };
  const safeImg = (u) => (/^(https?:\/\/|\/)/.test(u || '') ? u : '');
  function sections() {
    const all = catalogue();
    const q = S.q.trim().toLowerCase();
    if (q) return [{ id: '__q', name: 'Search', items: all.filter((i) => i.name.toLowerCase().includes(q)) }];
    const byId = new Map(all.map((i) => [i.id, i]));
    const out = [{ id: '__freq', name: '★ Frequent', items: ((S.freq || {}).ids || []).map((id) => byId.get(id)).filter(Boolean) }];
    [...new Set(all.map((i) => i.group))].forEach((g) => out.push({ id: g, name: g, items: all.filter((i) => i.group === g) }));
    return out;
  }
  // The size names of a section, shown once on top (Regular, Large). Sections with many different sizes show them per item.
  function colsOf(sec) {
    if (sec.id === '__freq' || sec.id === '__q') return null;
    const n = new Map();
    sec.items.forEach((i) => i.prices.forEach((p) => n.set(p.label, (n.get(p.label) || 0) + 1)));
    const labels = [...n.keys()];
    if (!labels.length) return null;
    if (labels.length <= 3) return labels;
    // Many different sizes in one section: the two most used are the columns; an item with other sizes shows its own names.
    const top = labels.slice().sort((x, y) => n.get(y) - n.get(x)).slice(0, 2);
    return labels.filter((l) => top.includes(l));
  }
  function itemRow(i, cols) {
    const img = safeImg(i.image);
    const th = `<span>${esc(i.name.slice(0, 1).toUpperCase())}</span>${img ? `<img loading="lazy" src="${esc(img)}" alt="">` : ''}`;
    let cells = null;
    if (cols && i.prices.length <= cols.length) {
      // Each price sits under its own size name; a size the columns do not have takes a free column and shows its name.
      const slot = cols.map((lab) => i.prices.findIndex((p) => p.label === lab));
      const rest = i.prices.map((p, n) => n).filter((n) => !slot.includes(n));
      const own = new Set(rest);
      for (let c = cols.length - 1; c >= 0 && rest.length; c -= 1) if (slot[c] < 0) slot[c] = rest.pop();
      if (!rest.length) cells = slot.map((n) => `<span class="cell${own.has(n) ? ' lab' : ''}" data-cell="${n >= 0 ? `${esc(i.id)}|${n}` : ''}"></span>`).join('');
    }
    const free = cells === null;
    if (free) cells = `<span class="cells">${i.prices.map((p, n) => `<span class="cell lab" data-cell="${esc(i.id)}|${n}"></span>`).join('')}</span>`;
    return `<div class="ir${free ? ' free' : ''}"><button type="button" class="th" data-info="${esc(i.id)}" aria-label="About ${esc(i.name)}">${th}</button><span class="nm">${esc(i.name)}</span>${cells}<b class="tot" data-tot="${esc(i.id)}"></b></div>`;
  }
  function newView() {
    return `<div id="picker"></div><div class="pos">
      <div class="box menu">
        <input id="q" type="search" placeholder="Search an item" value="${esc(S.q)}" autocomplete="off">
        <div class="chips" id="chips"></div>
        <div class="pages" id="pages"></div>
        <button type="button" class="quiet newitem" data-do="new-item">+ Add an item that is not on the list</button>
      </div>
      <div class="box cart" id="cart"></div>
    </div>
    <button type="button" class="dock" id="dock" data-do="open-cart"></button>`;
  }
  function paintItems() {
    const pg = $('pages'); if (!pg) return;
    const secs = sections();
    S.sec = Math.max(0, Math.min(S.sec || 0, secs.length - 1));
    $('chips').innerHTML = secs.map((s, n) => `<button type="button" data-sec="${n}" class="${n === S.sec ? 'on' : ''}">${esc(s.name)}</button>`).join('');
    pg.innerHTML = secs.map((s, n) => {
      const cols = colsOf(s);
      const head = cols ? `<div class="ir head"><span></span><span></span>${cols.map((l) => `<small>${esc(l || 'Price')}</small>`).join('')}<span></span></div>` : '';
      const empty = s.id === '__freq' ? '<p class="soft pad">The ten most sold items show here by themselves after a few days. Tap an item\'s photo in any section to add it here.</p>' : '<p class="soft pad">Nothing found. Use "Add an item that is not on the list" below.</p>';
      return `<section class="page" data-page="${n}" style="--n:${cols ? cols.length : 0}">${s.items.length ? head + s.items.map((i) => itemRow(i, cols)).join('') : empty}</section>`;
    }).join('');
    if (!pg.dataset.bound) {
      pg.dataset.bound = '1';
      // The section names follow the finger: the nearest one lights up at once and the row of names slides along.
      pg.addEventListener('scroll', () => {
        if (S.raf) return;
        S.raf = requestAnimationFrame(() => {
          S.raf = 0;
          const pos = pg.scrollLeft / Math.max(1, pg.clientWidth);
          const n = Math.round(pos);
          const chips = [...document.querySelectorAll('#chips button')];
          if (n !== S.sec) { S.sec = n; chips.forEach((x, i) => x.classList.toggle('on', i === n)); }
          const a = chips[Math.floor(pos)]; const b = chips[Math.min(chips.length - 1, Math.floor(pos) + 1)];
          if (a && b && !S.chipLock) { const f = pos - Math.floor(pos); const mid = (x) => x.offsetLeft + x.offsetWidth / 2; const box = $('chips'); box.scrollLeft = mid(a) + (mid(b) - mid(a)) * f - box.clientWidth / 2; }
        });
      }, { passive: true });
    }
    paintCounts();
    pg.scrollLeft = S.sec * pg.clientWidth;
  }
  function setSec(n) {
    S.sec = n;
    document.querySelectorAll('#chips button').forEach((x) => x.classList.toggle('on', Number(x.dataset.sec) === n));
  }
  function goSec(n) { const pg = $('pages'); if (!pg) return; setSec(n); pg.scrollTo({ left: n * pg.clientWidth, behavior: 'smooth' }); }
  // Each price: a button to add it; once it is on the bill, minus / how many / plus.
  function paintCounts() {
    const items = new Map(catalogue().map((i) => [i.id, i]));
    document.querySelectorAll('#pages [data-cell]').forEach((c) => {
      const v = c.dataset.cell;
      const cut = v.lastIndexOf('|');
      const it = v ? items.get(v.slice(0, cut)) : null;
      const n = Number(v.slice(cut + 1));
      const p = it && it.prices[n];
      if (!p) { if (c.innerHTML) c.innerHTML = ''; return; }
      const have = left(p.key); const on = onBill(p.key);
      const sig = `${on}|${have}`;
      if (c.dataset.sig === sig) return;
      c.dataset.sig = sig;
      const lab = c.classList.contains('lab') && p.label ? `<small>${esc(p.label)}</small>` : '';
      c.innerHTML = on
        ? `${lab}<span class="step"><button type="button" data-less="${esc(p.key)}" aria-label="One less">−</button><b>${on}</b><button type="button" data-add="${esc(it.id)}" data-n="${n}" aria-label="One more">+</button></span>`
        : `<button type="button" class="pc${have === 0 ? ' gone' : ''}" data-add="${esc(it.id)}" data-n="${n}">${lab}<span>${p.price}</span>${have !== null ? `<i>${have === 0 ? 'none left' : `${have} left`}</i>` : ''}</button>`;
    });
    document.querySelectorAll('#pages [data-tot]').forEach((t) => { const it = items.get(t.dataset.tot); const n = it ? it.prices.reduce((s, p) => s + onBill(p.key), 0) : 0; t.textContent = n || ''; t.parentNode.classList.toggle('has', n > 0); });
  }
  // Who the order is for.
  const tabSum = (t) => rs(t.lines.reduce((a, l) => a + l.price * l.qty, 0));
  const tableTab = (n) => S.tabs.find((v) => v.kind === 'table' && v.table === n);
  // Version 2.0.1 (owner, 2 Dec 2026): delivery fee Rs 150 up to 9 km, Rs 250 further (Admin > Payment QR codes and
  // delivery: deliveryFee, farFee, farKm), or any amount staff type.
  const FEES = () => { const p = (S.content && S.content.payment) || {}; return { near: Number(p.deliveryFee) || 150, far: Number(p.farFee) || 250, km: Number(p.farKm) || 9 }; };
  // A payment type switched off in admin (eSewa for now, owner 2 Dec 2026) is hidden here too; its code stays.
  const payOff = (name) => { const p = (S.content && S.content.payment) || {}; const k = /esewa/i.test(name) ? 'esewa' : /fone/i.test(name) ? 'fonepay' : ''; return Boolean(k && p[k] && p[k].enabled === false); };
  const payList = () => (S.setup.payments || []).filter((x) => !payOff(x));
  // The words for "paid online" in the Cash tab and expenses: eSewa named only while it is switched on.
  const ONLINE = () => (payOff('esewa') ? 'Fonepay' : 'Fonepay, eSewa');
  // Version 2.0: the order screen opens for one order (from "Take a new order" or an order in the list). Its top bar
  // goes back to the list and names the order; "Switch" opens the same table / takeaway choice as "Take a new order".
  function paintPicker() {
    const el = $('picker'); if (!el) return;
    const t = totals(S.bill);
    el.innerHTML = `<div class="obar"><button type="button" class="back" data-tab="orders" aria-label="Back to the orders">‹ Orders</button><b>${esc(billTitle())}</b><span class="soft num">${t.count ? rs(t.total) : ''}</span><button type="button" class="quiet small" data-do="pick-order">Switch</button></div>`;
  }
  // The choice of table, takeaway or later (a sheet), from the Orders list and from the order screen.
  function openPicker() {
    const n = Number(S.setup.tables) || 5;
    const b = S.bill;
    let html = '';
    for (let t = 1; t <= n; t += 1) { const tab = tableTab(t); html += `<button type="button" data-go="new=table:${t}" class="tb${tab ? ' busy' : ''}${S.tab === 'new' && b.kind === 'table' && b.tableNo === t ? ' on' : ''}"><b>${t}</b><small>${tab ? tabSum(tab) : 'free'}</small></button>`; }
    html += `<button type="button" data-go="new=takeaway" class="tb wide"><b>Takeaway</b><small>pay now</small></button><button type="button" data-go="new=later" class="tb wide"><b>Later</b><small>pick-up time</small></button><button type="button" data-go="new=delivery" class="tb wide"><b>Delivery</b><small>phone / WhatsApp</small></button>`;
    html += S.tabs.filter((v) => !(v.kind === 'table' && v.table >= 1 && v.table <= n)).map((t) => `<button type="button" data-go="tab=${esc(t.id)}" class="tb wide busy"><b>${esc(t.kind === 'later' && t.schedule ? `${t12(t.schedule.time)} ${t.name || ''}` : t.title)}</b><small>${t.paid ? 'PAID · ' : ''}${tabSum(t)}</small></button>`).join('');
    $('sheet').innerHTML = `<div><h2>New order</h2><p class="soft">Choose a table, a takeaway, a takeaway for later, or a delivery.</p><div class="picker sheetpick">${html}</div><div class="btns"><button type="button" data-do="close-sheet">Close</button></div></div>`;
    $('sheet').hidden = false;
  }
  function oldPicker() {
    const el = $('picker'); if (!el) return;
    const n = Number(S.setup.tables) || 5;
    const b = S.bill;
    let html = '';
    for (let t = 1; t <= n; t += 1) { const tab = tableTab(t); html += `<button type="button" data-table="${t}" class="tb${tab ? ' busy' : ''}${b.kind === 'table' && b.tableNo === t ? ' on' : ''}"><b>${t}</b><small>${tab ? tabSum(tab) : 'free'}</small></button>`; }
    html += `<button type="button" data-do="takeaway" class="tb wide${b.kind === 'takeaway' ? ' on' : ''}"><b>Takeaway</b><small>${b.orderId ? 'order ' + esc(b.orderId) : 'pay now'}</small></button><button type="button" data-do="later" class="tb wide"><b>Later</b><small>pick-up time</small></button>`;
    html += S.tabs.filter((v) => !(v.kind === 'table' && v.table >= 1 && v.table <= n)).map((t) => `<button type="button" data-tab-open="${esc(t.id)}" class="tb wide busy${b.tabId === t.id ? ' on' : ''}"><b>${esc(t.kind === 'later' && t.schedule ? `${t12(t.schedule.time)} ${t.name || ''}` : t.title)}</b><small>${t.paid ? 'PAID · ' : ''}${tabSum(t)}</small></button>`).join('');
    el.innerHTML = `<div class="picker"><span class="soft">Order for</span>${html}</div>`;
  }
  // Phones: the bill so far stays at the bottom of the screen; a tap opens the whole bill.
  function paintDock() {
    const d = $('dock'); if (!d) return;
    const t = totals(S.bill);
    const last = S.bill.lines.slice(-3).reverse().map((l) => `${l.qty}× ${esc(l.name)}`).join(', ');
    d.innerHTML = t.count ? `<span class="dock-n">${t.count}</span><span class="dock-what"><b>${esc(billTitle())}</b> · ${last}${S.bill.lines.length > 3 ? '…' : ''}</span><b class="num">${rs(t.total)}</b><span class="dock-go">See order</span>` : `<span class="dock-what"><b>${esc(billTitle())}</b> · tap a price to add it</span>`;
    d.classList.toggle('empty', !t.count);
    document.body.classList.toggle('cart-open', S.cartOpen);
  }
  function paintTabs() { paintPicker(); }
  const billTitle = () => { const b = S.bill; return b.kind === 'table' ? `Table ${b.tableNo}` : b.kind === 'delivery' ? `Delivery${b.name ? ` · ${b.name}` : ''}` : b.kind === 'later' ? `Takeaway at ${b.schedule ? t12(b.schedule.time) : ''}${b.name ? ` · ${b.name}` : ''}` : b.orderId ? `Order ${b.orderId}` : b.tabId ? b.tabTitle : 'Takeaway'; };
  // 14 Dec 2026 (owner: "one button printing, no question asked, final bill"): a cafe order's bill can be printed
  // before the customer pays. The order stays open with that bill; Take payment later records cash or Fonepay on the
  // same bill and closes the order. If items change after printing, the next print or payment makes a new bill.
  const printedOf = (b) => { const t = b.tabId && S.tabs.find((v) => v.id === b.tabId); return t && t.bill ? t.bill : null; };
  const printedFresh = (b) => { const p = printedOf(b); return p && !p.stale && !b.dirty ? p : null; };
  async function printBillNow() {
    const b = S.bill;
    if (S.busy || !b.lines.length) return;
    const p = printedFresh(b);
    if (p) { try { const bl = await api('GET', `/api/desk/bills/${encodeURIComponent(p.id)}`); openPaper(billRows(bl, false), { label: bl.no, done: 'Done', printNow: true, bill: bl }); } catch (e) { toast(e.message, true); } return; }
    if (b.orderId) return saveBill(true, false, true);
    // A takeaway not yet kept as an order becomes one, so it stays on the list until it is paid.
    if (!b.tabId) { b.tabId = 't_' + rid(); b.tabTitle = `Takeaway ${t12(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kathmandu' }))}${b.name ? ` ${b.name}` : ''}`.slice(0, 30); b.kind = 'tab'; b.dirty = true; }
    if ((b.dirty || !b.saved) && (await saveTab()) !== true) return;
    return saveBill(true, false, true);
  }
  function paintCart() {
    const b = S.bill;
    const t = totals(b);
    const pays = S.setup.payments;
    const cap = Number(S.setup.maxDiscount);
    const over = t.subtotal > 0 && t.discount / t.subtotal * 100 > cap + 1e-9 && S.me.role !== 'admin';
    const L = S.content.loyalty || {};
    const ptsOn = !(S.content.features && S.content.features.points === false);
    const p = S.pts && S.pts.phone === (b.phone || '').replace(/\D/g, '').slice(-10) ? S.pts : null;
    const more = S.moreOpen || b.dValue || b.pan || b.note;
    const isTab = Boolean(b.tabId);
    $('cart').innerHTML = `<h2><span>${esc(billTitle())}${isTab && b.saved && !b.dirty ? ' <small class="okay">saved</small>' : isTab && b.dirty && b.saved ? ' <small class="notyet">not saved yet</small>' : ''}</span><button type="button" class="quiet cart-x" data-do="close-cart">Back to items</button></h2>
      ${isTab && !b.paid ? `<button type="button" class="main addmore" data-do="close-cart">+ Add items</button>` : ''}
      ${(isTab && b.saved && !b.paid) || b.orderId ? `<p class="topcancel"><button type="button" class="danger" data-do="${b.orderId ? 'cancel-online' : 'drop-tab'}">✕ ${b.orderId ? 'Cancel this order' : 'Delete this order'}</button></p>` : ''}
      ${b.orderId ? `<p class="from-order">For order ${esc(b.orderId)}. ${staffLocked(S.orders.find((v) => v.id === b.orderId)) ? 'Pay on delivery: print the bill now, the rider takes the money at the door.' : 'Taking the payment marks the order paid.'}</p>` : ''}
      ${b.paid ? `<p class="pts">Paid: bill ${esc(b.paid)}. Waiting to be collected.</p>` : ''}
      ${printedOf(b) ? (printedFresh(b) ? `<p class="pts printed">🧾 Bill ${esc(printedOf(b).no)} printed · waiting for payment</p>` : `<p class="warn printed">Bill ${esc(printedOf(b).no)} was printed before this change. Print again or take the payment: a new bill replaces it.</p>`) : ''}
      ${b.lines.length ? `<ul>${b.lines.map((l, i) => `<li><span class="nm">${esc(l.name)} ${l.label ? `<small>${esc(l.label)}</small>` : ''}${l.note ? `<em class="lnote">${esc(l.note)}</em>` : ''}</span><span class="amt num">${rs(l.price * l.qty)}</span>
        <span class="qty"><button type="button" data-qty="-1" data-i="${i}" aria-label="One less">−</button><span class="num">${l.qty}</span><button type="button" data-qty="1" data-i="${i}" aria-label="One more">+</button><small class="soft num">× ${l.price}</small></span>
        <span class="lbtn"><button type="button" class="quiet" data-edit="${i}">Note, extras</button><button type="button" class="quiet danger" data-del="${i}">Remove</button></span></li>`).join('')}</ul>` : '<p class="empty">Tap a price to add it to the order.</p>'}
      <div class="fields">
        <label class="wide">Customer phone (for Pick Me points)<input data-f="phone" type="tel" inputmode="tel" maxlength="20" value="${esc(b.phone)}" autocomplete="off" placeholder="98XXXXXXXX"></label>
        ${ptsOn && p ? `<p class="wide pts">${esc(p.account && p.account.name ? p.account.name + ': ' : '')}<b>${p.balance}</b> points${b.orderId ? '' : ` · this bill earns <b>${Math.floor((t.total - t.fee) * Number(L.percent || 5) / 100)}</b>`}</p>${p.balance >= Number(L.minSpend || 50) && !b.orderId ? `<label class="wide">Use points (1 point = Rs ${Number(L.rupeesPerPoint) || 1}, up to ${Math.min(p.balance, Math.floor(t.subtotal - t.discount))})<input data-f="usePoints" type="number" inputmode="numeric" min="0" step="1" value="${esc(b.usePoints)}" placeholder="0"></label>` : ''}` : ''}
        <label class="wide">Customer name<input data-f="name" maxlength="80" value="${esc(b.name)}" autocomplete="off"></label>
      </div>
      ${b.kind === 'delivery' ? feeHtml(b, t) : ''}
      <details class="more"${more ? ' open' : ''}><summary>Discount, PAN number, note on the bill</summary><div class="fields">
        <label>Discount<select data-f="dKind"><option value="amount"${b.dKind === 'amount' ? ' selected' : ''}>Rs off</option><option value="percent"${b.dKind === 'percent' ? ' selected' : ''}>% off</option></select></label>
        <label>How much<input data-f="dValue" type="number" inputmode="decimal" min="0" step="any" value="${esc(b.dValue)}" placeholder="0"></label>
        ${S.wheel && S.wheel.on && S.wheel.rules === 'discount' && !b.orderId ? `<p class="wide wheelq">🎡 Santa's wheel on the customer's phone: ${[5, 10, 50].map((n) => `<button type="button" class="quiet${b.dWheel && Number(b.dValue) === n ? ' on' : ''}" data-wheel-pct="${n}">${n}%</button>`).join(' ')}</p>` : ''}
        ${over ? `<p class="wide warn">More than ${cap}% off: the owner's password is asked when you take the payment.</p>` : ''}
        <label>Customer PAN (9 digits)<input data-f="pan" inputmode="numeric" maxlength="9" value="${esc(b.pan)}" autocomplete="off"></label>
        <label>Note on the bill<input data-f="note" maxlength="200" value="${esc(b.note)}" autocomplete="off"></label>
      </div></details>
      <div class="sum num"><div><span>Subtotal</span><span>${rs(t.subtotal)}</span></div>${t.discount ? `<div><span>Discount</span><span>− ${rs(t.discount)}</span></div>` : ''}${t.points ? `<div><span>Points used</span><span>− ${rs(t.points)}</span></div>` : ''}${b.kind === 'delivery' ? `<div><span>Delivery fee</span><span>${t.fee ? `+ ${rs(t.fee)}` : 'none'}</span></div>` : ''}<div class="total"><span>Total</span><span>${rs(t.total)}</span></div></div>
      <div class="actions" style="margin-top:12px">${b.paid
    ? '<button type="button" class="main" data-do="collected">Collected: take it off the list</button>'
    : b.kind === 'delivery' && !b.orderId
      ? `<button type="button" class="addmore" data-do="close-cart">+ Add items</button><button type="button" class="main" data-do="send-delivery"${b.lines.length ? '' : ' disabled'}>🛵 Send to the rider</button><button type="button" data-do="save-order"${b.lines.length ? '' : ' disabled'}>${b.saved && !b.dirty ? 'Saved ✓' : 'Save for later'}</button>${b.saved ? '<button type="button" class="danger" data-do="drop-tab">Delete this order</button>' : '<button type="button" class="danger" data-do="clear">Clear</button>'}`
    : isTab
      ? `<button type="button" class="addmore" data-do="close-cart">+ Add items</button><button type="button" class="main" data-do="save-order"${b.lines.length ? '' : ' disabled'}>${b.saved && !b.dirty ? 'Saved ✓' : 'Save the order'}</button><button type="button" class="pay-go" data-do="pay"${b.lines.length ? '' : ' disabled'}>Take payment</button><button type="button" class="printbill" data-do="print-bill"${b.lines.length ? '' : ' disabled'}>🧾 ${printedFresh(b) ? 'Print the bill again' : 'Print the bill'}</button>${b.saved ? '<button type="button" data-do="move">Move to another table</button><button type="button" class="danger" data-do="drop-tab">Delete this order</button>' : '<button type="button" class="danger" data-do="clear">Clear</button>'}`
      : staffLocked(S.orders.find((v) => v.id === b.orderId))
        // Test round 7 Dec 2026: a pay-on-delivery order with a rider is paid at the door, so its main button prints the bill.
        ? `<button type="button" class="main" data-do="pay-later"${b.lines.length ? '' : ' disabled'}>🧾 Print the bill (paid at the door)</button>`
      : `<button type="button" class="main pay-go" data-do="pay"${b.lines.length ? '' : ' disabled'}>Take payment</button>${b.lines.length && (!b.orderId || ['dinein', 'pickup', 'delivery'].includes(b.orderType)) ? '<button type="button" class="printbill" data-do="print-bill">🧾 Print the bill</button>' : ''}${b.lines.length ? '<button type="button" class="danger" data-do="clear">Clear</button>' : S.last && S.last.length ? '<button type="button" data-do="repeat">Repeat the last bill</button>' : ''}`}</div>`;
    paintPicker();
  }

  // Version 2.0.1: the delivery fee of a phone / WhatsApp delivery: two quick amounts, any other amount, or none.
  function feeHtml(b, t) {
    const F = FEES(); const fee = t.fee;
    const other = fee && fee !== F.near && fee !== F.far;
    return `<div class="feebox"><div class="feehead"><b>Delivery fee</b>${iBtn('fee')}</div>
      <div class="chips feechips"><button type="button" class="chip${fee === F.near ? ' on' : ''}" data-fee="${F.near}">${rs(F.near)}<small>up to ${F.km} km</small></button><button type="button" class="chip${fee === F.far ? ' on' : ''}" data-fee="${F.far}">${rs(F.far)}<small>over ${F.km} km</small></button><button type="button" class="chip${other ? ' on' : ''}" data-fee="other">${other ? rs(fee) : 'Other'}<small>${other ? 'typed' : 'type it'}</small></button><button type="button" class="chip quiet${fee ? '' : ' on'}" data-fee="0">No fee<small>free delivery</small></button></div>
      <div class="fields"><label class="wide">Address<input data-f="address" maxlength="200" value="${esc(b.address)}" autocomplete="off" placeholder="Tole, landmark, ward"></label></div>
      <div class="pinrow"><button type="button" class="pinbtn${b.loc ? ' on' : ''}" data-do="pin-map">📍 ${b.loc ? `Pinned · ${b.km} km` : 'Search or pin on the map'}</button>${b.loc ? '<button type="button" class="quiet" data-do="pin-clear">Remove pin</button>' : ''}</div>
      <div class="chips feechips paychips"><button type="button" class="chip${b.payBefore ? '' : ' on'}" data-paybefore="0">Pay on delivery<small>cash or QR to the rider</small></button><button type="button" class="chip${b.payBefore ? ' on' : ''}" data-paybefore="1">Paid already<small>Fonepay before</small></button></div></div>`;
  }
  // Version 2.0.1 (owner, 3 Dec 2026): the delivery spot of a phone / WhatsApp order: search a place or move the map
  // (the website's /m/pick page: the Google map when it is set up, the free map with its own search otherwise).
  function openPinMap() {
    const a = Object.assign({ lat: 27.4287, lng: 85.0322, radiusKm: 9 }, (S.content && S.content.delivery) || {});
    const b = S.bill;
    const q = new URLSearchParams({ clat: a.lat, clng: a.lng, r: a.radiusKm, ...(b.loc ? { lat: b.loc.lat, lng: b.loc.lng } : {}) });
    const wrap = document.createElement('div');
    wrap.id = 'pinmap';
    wrap.innerHTML = `<div class="pm-in"><header><b>Where is the delivery?</b><small>Search a place, or move the map so the pin sits on the house.</small></header>
      <iframe src="/m/pick?${q}" title="Choose the delivery spot"></iframe>
      <footer><span id="pm-info">Move the map…</span><button type="button" class="quiet" data-pm="cancel">Cancel</button><button type="button" class="main" data-pm="ok" disabled>Use this spot</button></footer></div>`;
    document.body.appendChild(wrap);
    let at = null;
    const onMsg = (e) => { try { const m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; if (!m || m.type !== 'pin') return; at = m; const F = FEES(); const fee = m.road && Number.isFinite(Number(m.fee)) ? Number(m.fee) : m.km > F.km ? F.far : F.near; $('pm-info').innerHTML = m.out ? `<b class="bad">${m.km} km: outside the delivery area</b>` : `${m.km} km ${m.road ? 'by road' : 'from the cafe'} · ${rs(fee)}`; wrap.querySelector('[data-pm=ok]').disabled = false; } catch (err) { /* not ours */ } };
    window.addEventListener('message', onMsg);
    const close = () => { window.removeEventListener('message', onMsg); wrap.remove(); };
    wrap.addEventListener('click', (e) => {
      const k = e.target.closest('[data-pm]'); if (!k) return;
      if (k.dataset.pm === 'ok' && at) {
        b.loc = { lat: at.lat, lng: at.lng }; b.km = at.km;
        // The fee follows the distance (Rs 150 up to 9 km, Rs 250 further) unless staff typed their own amount.
        if (!b.feeTyped) { const F = FEES(); b.fee = at.road && Number.isFinite(Number(at.fee)) ? Number(at.fee) : at.km > F.km ? F.far : F.near; }
        changed();
      }
      close();
    });
  }
  // Send the phone / WhatsApp delivery as a real order: the rider gets it, and the customer gets a link to follow it.
  async function sendDelivery() {
    const b = S.bill; const t = totals(b);
    if (!b.lines.length) return toast('Add the items first.', true);
    if (!b.name || !b.phone) return toast('Write the customer\'s name and phone (tap the title).', true);
    if (!b.address && !b.loc) return toast('Write the address or pin it on the map.', true);
    let r;
    try { r = await api('POST', '/api/desk/orders/phone', { name: b.name, phone: b.phone, address: b.address, location: b.loc, fee: t.fee, pay: b.payBefore ? 'paid' : 'cod', notes: b.note, lines: b.lines.map((l) => ({ key: l.key, name: l.name, label: l.label, price: l.price, qty: l.qty, note: l.note, extras: l.extras })) }); } catch (err) { return toast(err.message, true); }
    if (b.tabId && b.saved) { try { await api('DELETE', `/api/desk/tabs/${b.tabId}?done=1`); } catch (err) { /* it was only a draft */ } }
    const who = b.name; const ph = b.phone;
    S.bill = fresh(); S.pts = null; S.cartOpen = false; await loadTabs(); changed(false);
    shareLink({ id: r.id, link: r.link, name: who, phone: ph, first: true });
  }
  // The tracking link: WhatsApp to the customer's number, any other app (Viber, SMS, Messenger...), or copy.
  function shareLink(o) {
    const text = `Hello${o.name ? ` ${String(o.name).split(' ')[0]}` : ''}, this is Pick Me Cafe. Follow your order ${o.id} here: ${o.link}`;
    const ph = String(o.phone || '').replace(/\D/g, '');
    const wa = `https://wa.me/${ph.length === 10 ? '977' + ph : ph}?text=${encodeURIComponent(text)}`;
    const wrap = document.createElement('div');
    wrap.id = 'sharelink';
    wrap.innerHTML = `<div class="sl-in">${o.first ? `<p class="sl-ok">🛵 Order ${esc(o.id)} sent to the rider</p>` : `<p class="sl-ok">Order ${esc(o.id)}</p>`}
      <p class="soft">Send the customer this link. It shows the order's steps and the rider coming, in any phone's browser.</p>
      <p class="sl-link">${esc(o.link)}</p>
      <div class="sl-btns"><button type="button" class="main" data-sl="wa">WhatsApp ${esc(o.phone || '')}</button><button type="button" data-sl="share">Other app (Viber, SMS…)</button><button type="button" data-sl="copy">Copy the link</button><button type="button" class="quiet" data-sl="close">Close</button></div></div>`;
    document.body.appendChild(wrap);
    wrap.addEventListener('click', async (e) => {
      const k = e.target.closest('[data-sl]'); if (!k) { if (e.target === wrap) wrap.remove(); return; }
      const what = k.dataset.sl;
      if (what === 'close') return wrap.remove();
      if (what === 'wa') { if (IN_APP) toApp({ type: 'open', url: wa }); else window.open(wa, '_blank', 'noopener'); return; }
      if (what === 'share') {
        if (IN_APP) return toApp({ type: 'share', text });
        if (navigator.share) { try { await navigator.share({ text }); } catch (err) { /* closed */ } return; }
      }
      try { await navigator.clipboard.writeText(text); toast('Link copied: paste it in any app.'); } catch (err) { window.prompt('Copy the link:', o.link); }
    });
  }
  async function shareOrder(id) {
    try { const r = await api('GET', `/api/desk/orders/${encodeURIComponent(id)}/link`); shareLink({ id, link: r.link, name: r.name, phone: r.phone }); } catch (err) { toast(err.message, true); }
  }
  async function newDelivery() {
    if (!(await leaveBill())) return;
    // Test round 7 Dec 2026: the screen behind the form said "Takeaway" (a fresh bill); it says Delivery now.
    S.bill = Object.assign(fresh(), { kind: 'delivery' }); S.pts = null; changed(false);
    const r = await ask({ title: 'Delivery (phone / WhatsApp)', text: 'Who is it for?', fields: [{ name: 'name', label: 'Customer name', required: true }, { name: 'phone', label: 'Phone', type: 'tel', required: true }, { name: 'address', label: 'Address (tole, landmark)' }], ok: 'Choose the items' });
    if (!r) { S.bill = fresh(); changed(false); return; }
    const b = fresh();
    Object.assign(b, { kind: 'delivery', name: r.name, phone: r.phone || '', address: r.address || '', fee: FEES().near, tabId: 't_' + rid(), tabTitle: `Delivery ${r.name}`.slice(0, 30) });
    S.bill = b; S.pts = null; lookPoints(); changed(false);
  }

  /* ---------- asking something in a small sheet (a reason, a table, a time) ---------- */
  function ask({ title, text, options, input, fields, ok }) {
    return new Promise((resolve) => {
      const opts = (options || []).map((o) => `<button type="button" data-ask="${esc(o)}">${esc(o)}</button>`).join('');
      $('sheet').innerHTML = `<div><form id="ask-form" class="btns"><h2 style="font-size:1.1rem">${esc(title)}</h2>${text ? `<p class="soft">${esc(text)}</p>` : ''}${opts ? `<div class="askopts">${opts}</div>` : ''}${input ? `<input name="v" placeholder="${esc(input.label || input)}" maxlength="120" autocomplete="off"${input.type ? ` type="${input.type}" inputmode="decimal" step="any"` : ''}>` : ''}${(fields || []).map((f) => `<label>${esc(f.label)}<input name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value || '')}"${f.required ? ' required' : ''}${f.type === 'number' ? ' inputmode="decimal" step="any" min="0"' : ''} maxlength="100" autocomplete="off"${f.list ? ` list="ask-${f.name}"` : ''}>${f.list ? `<datalist id="ask-${f.name}">${f.list.map((v) => `<option value="${esc(v)}">`).join('')}</datalist>` : ''}</label>`).join('')}${input || fields ? `<button class="main" type="submit">${esc(ok || 'OK')}</button>` : ''}<button type="button" data-ask="">Cancel</button></form></div>`;
      $('sheet').hidden = false;
      S.askDone = (v) => { $('sheet').hidden = true; S.askDone = null; resolve(v); };
      setTimeout(() => { const i = document.querySelector('#ask-form input'); if (i && !options) i.focus(); }, 60);
    });
  }

  /* ---------- cafe orders: a table, or a takeaway for later, kept open until it is paid ---------- */
  async function loadTabs() {
    try { S.tabs = await api('GET', '/api/desk/tabs'); } catch (e) { return; /* next time */ }
    followTab();
    if (S.tab === 'new') paintPicker();
    countOrders();
    if (S.tab === 'orders' && $('sheet').hidden) $('view').innerHTML = ordersView();
  }
  /* Version 25 (23 Dec 2026): the same order open on two phones. The open order follows what the other phone saved,
   * paid or deleted; what was added here in the meantime is never lost and the order can always be left. */
  const plainLines = (list) => (list || []).map((l) => ({ ...l }));
  const lineKey = (l) => `${l.key || ''}~${l.name}~${l.label || ''}~${l.price}~${l.note || ''}`;
  const freeHands = () => $('sheet').hidden && !$('qrbox') && !S.busy;
  function takeTab(t) { const b = S.bill; b.paid = t.paid || null; b.lines = plainLines(t.lines); b.base = plainLines(t.lines); b.tabAt = t.at; b.dirty = false; b.saved = true; }
  function followTab() {
    const b = S.bill;
    if (!b.tabId || !b.saved || b.dirty || !freeHands()) return;
    const t = S.tabs.find((v) => v.id === b.tabId);
    if (t) { if (t.at !== b.tabAt) { takeTab(t); if (t.kind === 'table' && t.table !== b.tableNo) Object.assign(b, { kind: 'table', tableNo: t.table, table: String(t.table), tabTitle: t.title }); changed(false); } return; }
    const was = billTitle();
    S.bill = fresh(); S.pts = null; S.cartOpen = false; changed(false);
    if (S.tab === 'new') toast(`${was} was closed on another phone.`);
  }
  // What was added on this phone since the order was last saved or read.
  function newHere(b) {
    const was = new Map(); (b.saved ? b.base : []).forEach((l) => was.set(lineKey(l), (was.get(lineKey(l)) || 0) + l.qty));
    const out = [];
    b.lines.forEach((l) => { const k = lineKey(l); const old = was.get(k) || 0; was.set(k, Math.max(0, old - l.qty)); if (l.qty > old) out.push({ ...l, qty: l.qty - old }); });
    return out;
  }
  function addLines(to, add) {
    add.forEach((l) => { const twin = to.find((v) => lineKey(v) === lineKey(l)); if (twin) twin.qty += l.qty; else to.push({ ...l }); });
    return to;
  }
  // Another phone saved this order first: its version, plus what was added here, less what was taken off here.
  function joinTab(t) {
    const b = S.bill;
    const add = newHere(b);
    const now = new Map(); b.lines.forEach((l) => now.set(lineKey(l), (now.get(lineKey(l)) || 0) + l.qty));
    const less = new Map(); (b.base || []).forEach((l) => { const k = lineKey(l); const n = l.qty - (now.get(k) || 0); now.set(k, Math.max(0, (now.get(k) || 0) - l.qty)); if (n > 0) less.set(k, (less.get(k) || 0) + n); });
    takeTab(t);
    b.lines.forEach((l) => { const n = Math.min(l.qty, less.get(lineKey(l)) || 0); l.qty -= n; less.set(lineKey(l), (less.get(lineKey(l)) || 0) - n); });
    b.lines = addLines(b.lines.filter((l) => l.qty > 0), add);
    b.dirty = Boolean(add.length) || JSON.stringify(b.lines.map((l) => [lineKey(l), l.qty])) !== JSON.stringify(b.base.map((l) => [lineKey(l), l.qty]));
    changed(false);
  }
  // This order cannot be saved as it is: it was closed on another phone, or its table got another order first.
  // true = the order is left behind, 'moved' = what was added here is on another order now, null = staff stay here.
  async function closedElsewhere(e) {
    const b = S.bill;
    const add = newHere(b);
    const gone = e.data && e.data.gone;
    await loadTabs();
    const other = gone && gone.into ? S.tabs.find((t) => t.id === gone.into) : b.kind === 'table' ? S.tabs.find((t) => t.kind === 'table' && t.table === b.tableNo && t.id !== b.tabId && !t.paid) : null;
    if (!add.length) {
      S.bill = fresh(); S.pts = null; S.cartOpen = false; changed(false);
      if (S.tab === 'orders') $('view').innerHTML = ordersView();
      toast(e.message, true);
      return true;
    }
    const join = other ? `Add them to ${other.title}` : '';
    const again = other ? '' : 'Make a new order with them';
    const drop = 'Drop them';
    const v = await ask({ title: e.message, text: `Added here and not saved: ${add.map((l) => `${l.qty} × ${l.name}${l.label ? ` (${l.label})` : ''}`).join(', ')}.`, options: [join, again, drop].filter(Boolean) });
    if (!v) return null;
    if (v === drop) { S.bill = fresh(); S.pts = null; S.cartOpen = false; changed(false); return true; }
    if (v === join) {
      openTab(other.id); S.bill.lines = addLines(S.bill.lines, add); S.bill.dirty = true; changed(false);
    } else {
      Object.assign(b, { lines: add, base: [], tabId: 't_' + rid(), tabAt: '', saved: false, dirty: true, paid: '', ref: rid(), dValue: '', dReason: '', dWheel: false, usePoints: '' });
      changed(false);
    }
    const ok = await saveTab();
    if (ok === true) toast(`${billTitle()}: saved with the added items.`);
    return ok ? 'moved' : ok;
  }
  // true = saved, 'moved' = saved on another order, null = staff chose to stay, false = it could not be saved.
  async function saveTab(reason) {
    const b = S.bill;
    if (!b.tabId) return false;
    if (!b.lines.length) { toast('Add at least one item first.', true); return false; }
    try {
      const t = await api('PUT', `/api/desk/tabs/${b.tabId}`, { title: b.tabTitle, kind: ['table', 'later', 'delivery'].includes(b.kind) ? b.kind : 'tab', ...(b.kind === 'delivery' ? { fee: money(Number(b.fee) || 0), address: b.address, loc: b.loc, km: b.km, payBefore: b.payBefore, feeTyped: b.feeTyped } : {}), table: b.tableNo, schedule: b.schedule, lines: b.lines.map(({ key, name, label, price, qty, note }) => ({ key, name, label, price, qty, note })), name: b.name, pan: b.pan, phone: b.phone, note: b.note, reason, paid: b.paid, ...(b.saved && b.tabAt && !b.paid ? { base: b.tabAt } : {}) });
      b.dirty = false; b.saved = true; b.tabAt = t.at || ''; b.base = plainLines(b.lines);
      await loadTabs();
      if (S.tab === 'new') { paintCart(); paintDock(); }
      return true;
    } catch (e) {
      if (e.code === 'reason') {
        const r = await ask({ title: 'Why is it taken off the order?', text: ((e.data && e.data.removed) || []).map((x) => `${x.qty} × ${x.name}`).join(', '), options: ['Tapped by mistake', 'Customer changed their mind', 'Not available'], input: 'Another reason' });
        if (!r) return null;
        return saveTab(r);
      }
      if (e.code === 'changed' && e.data.tab) {
        joinTab(e.data.tab);
        toast('Another phone changed this order too. Both changes are on it now.');
        return S.bill.dirty ? saveTab(reason) : true;
      }
      if (e.code === 'gone' || e.code === 'busy') { const r = await closedElsewhere(e); return r === true ? 'moved' : r; }
      toast(e.message, true); return false;
    }
  }
  // Before going to another order: what was added to this one is kept. Staff are never locked in: when it cannot be
  // saved they can leave without it.
  async function leaveBill() {
    const b = S.bill;
    if (!(b.tabId && b.dirty && b.lines.length && !b.paid)) return true;
    for (;;) {
      const ok = await saveTab();
      if (ok) return true;
      if (ok === null) return false;
      const v = await ask({ title: `${billTitle()} is not saved`, text: 'It could not be saved just now.', options: ['Try again', 'Leave without saving'] });
      if (!v) return false;
      if (v !== 'Try again') { S.bill = fresh(); S.pts = null; S.cartOpen = false; changed(false); return true; }
    }
  }
  function openTab(id) {
    const t = S.tabs.find((v) => v.id === id); if (!t) return false;
    const b = fresh();
    Object.assign(b, { kind: ['table', 'later', 'delivery'].includes(t.kind) ? t.kind : 'tab', fee: t.kind === 'delivery' ? Number(t.fee) || 0 : 0, address: t.address || '', loc: t.loc || null, km: t.km == null ? null : t.km, payBefore: Boolean(t.payBefore), feeTyped: Boolean(t.feeTyped), tableNo: t.table || 0, schedule: t.schedule || null, paid: t.paid || '', saved: true, lines: t.lines.map((l) => ({ ...l })), name: t.name || '', pan: t.pan || '', phone: t.phone || '', note: t.note || '', table: t.kind === 'table' ? String(t.table) : '', tabId: t.id, tabTitle: t.title, tabAt: t.at, base: t.lines.map((l) => ({ ...l })) });
    if (t.bill && t.bill.discount && t.bill.discount.value) Object.assign(b, { dKind: t.bill.discount.kind || 'amount', dValue: String(t.bill.discount.value), dReason: t.bill.discount.reason || '' });
    if (t.bill && t.bill.usePoints) b.usePoints = String(t.bill.usePoints);
    S.bill = b; S.pts = null; lookPoints(); changed(false);
    return true;
  }
  async function pickTable(n) {
    if (!(await leaveBill())) return;
    const tab = tableTab(n);
    if (tab) { openTab(tab.id); return; }
    const b = fresh();
    Object.assign(b, { kind: 'table', tableNo: n, table: String(n), tabId: 't_' + rid(), tabTitle: `Table ${n}` });
    S.bill = b; S.pts = null; changed(false);
  }
  async function newLater() {
    if (!(await leaveBill())) return;
    const r = await ask({ title: 'Takeaway for later', text: 'When does the customer come for it?', fields: [{ name: 'name', label: 'Customer name', required: true }, { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'date', label: 'Day', type: 'date', value: nepalDay(new Date().toISOString()), required: true }, { name: 'time', label: 'Time', type: 'time', required: true }], ok: 'Choose the items' });
    if (!r) return;
    const b = fresh();
    Object.assign(b, { kind: 'later', schedule: { date: r.date, time: r.time }, name: r.name, phone: r.phone || '', tabId: 't_' + rid(), tabTitle: `Takeaway ${r.time} ${r.name}`.slice(0, 30) });
    S.bill = b; S.pts = null; lookPoints(); changed(false);
  }
  async function newTakeaway() { if (!(await leaveBill())) return; S.bill = fresh(); S.pts = null; changed(false); }

  /* ---------- an item's little sheet: add it to Frequent ---------- */
  function openInfo(id) {
    const it = catalogue().find((i) => i.id === id); if (!it) return;
    const f = S.freq || { top: [], added: [] };
    const added = f.added.includes(id); const top = f.top.includes(id);
    const img = safeImg(it.image);
    $('sheet').innerHTML = `<div class="info">${img ? `<img src="${esc(img)}" alt="">` : ''}<h2 style="font-size:1.15rem">${esc(it.name)}</h2><p class="soft">${esc(it.group)}${it.by ? ` · added by ${esc(it.by)} (counter only, not on the website)` : it.counter ? ' · counter only, not on the website' : ''}</p><p>${it.prices.map((p) => `${p.label ? esc(p.label) + ' ' : ''}<b>${rs(p.price)}</b>`).join(' · ')}</p><div class="btns">${top && !added ? '<p class="pts">One of the ten most sold: it is in Frequent by itself.</p>' : `<button type="button" class="main" data-freq="${esc(id)}" data-on="${added ? '0' : '1'}">${added ? 'Take it off Frequent' : 'Add to Frequent (for all staff)'}</button>`}${it.counter ? `<input type="file" id="item-pic" accept="image/*" hidden data-item="${esc(it.id)}"><button type="button" data-do="item-pic">${img ? 'Change picture' : 'Add a picture'}</button>${img ? `<button type="button" class="quiet danger" data-item-nopic="${esc(it.id)}">Remove picture</button>` : ''}` : ''}<button type="button" data-do="close-sheet">Close</button></div></div>`;
    $('sheet').hidden = false;
  }
  async function loadFreq() { try { S.freq = await api('GET', '/api/desk/frequent'); } catch (e) { S.freq = S.freq || { ids: [], top: [], added: [] }; } }

  /* ---------- a line's note and extras (less sugar, extra shot...) ---------- */
  const ruleHit = (list, name, label) => String(list || '').split(',').some((e) => { const [n, z] = e.split('|'); const low = (x) => String(x || '').trim().toLowerCase(); return low(n) && low(n) === low(name) && (z === undefined || !low(z) || low(z) === low(label)); });
  function extrasFor(groupId, itemName, label) {
    const x = S.content.extras || {};
    if (x.show === false) return [];
    const out = [];
    for (const g of x.groups || []) {
      if (g.show === false || !(g.categories || []).includes(groupId)) continue;
      for (const o of g.options || []) {
        if (o.show === false || !o.id || !o.name || out.some((y) => y.id === o.id)) continue;
        if (o.only && String(o.only).trim() && !ruleHit(o.only, itemName, label)) continue;
        if (o.skip && ruleHit(o.skip, itemName, label)) continue;
        out.push(o);
      }
    }
    return out;
  }
  function openLine(i) {
    const l = S.bill.lines[i]; if (!l) return;
    const it = l.key ? catalogue().find((v) => v.id === l.key.split('|')[0]) : null;
    const opts = it && it.groupId ? extrasFor(it.groupId, it.name, l.label) : [];
    const chosen = l.extras || [];
    $('sheet').innerHTML = `<div><form id="line-form" class="btns" data-i="${i}"><h2 style="font-size:1.1rem">${esc((l.base || l).name)}${l.label ? ` <small>${esc(l.label)}</small>` : ''}</h2>
      ${opts.length ? `<div class="xopts">${opts.map((o) => `<label class="check"><input type="checkbox" name="x" value="${esc(o.id)}"${chosen.includes(o.id) ? ' checked' : ''}> ${esc(o.name)}${Number(o.price) ? ` <small>+ ${Number(o.price)}</small>` : ''}</label>`).join('')}</div>` : ''}
      <label>Note for this item<input name="note" maxlength="80" value="${esc(l.note || '')}" placeholder="less ice, no onion…" autocomplete="off"></label>
      <button class="main" type="submit">OK</button><button type="button" data-do="close-sheet">Cancel</button></form></div>`;
    $('sheet').hidden = false;
  }
  function applyLine(f) {
    const l = S.bill.lines[Number(f.dataset.i)]; if (!l) return;
    const it = l.key ? catalogue().find((v) => v.id === l.key.split('|')[0]) : null;
    const opts = it && it.groupId ? extrasFor(it.groupId, it.name, l.label) : [];
    const ids = [...f.querySelectorAll('[name=x]:checked')].map((x) => x.value);
    const picked = opts.filter((o) => ids.includes(o.id));
    if (opts.length) {
      l.base = l.base || { name: l.name, price: l.price };
      l.extras = picked.map((o) => o.id);
      l.name = l.base.name + (picked.length ? ` + ${picked.map((o) => o.name).join(', ')}` : '');
      l.price = money(l.base.price + picked.reduce((n, o) => n + (Number(o.price) || 0), 0));
    }
    l.note = f.note.value.trim();
    $('sheet').hidden = true;
    changed();
  }

  /* ---------- taking the payment: cash, or the cafe's eSewa / Fonepay QR full screen ---------- */
  function qrOf(m) {
    const key = /esewa/i.test(m) ? 'esewa' : /fone/i.test(m) ? 'fonepay' : '';
    const p = key ? (S.content.payment || {})[key] : null;
    return p && p.enabled !== false && safeImg(p.qr) ? p : null;
  }
  function openPay() {
    const b = S.bill;
    if (!b.lines.length) return;
    if (b.pan && !/^\d{9}$/.test(b.pan.trim())) return toast('A PAN number has 9 digits. Check it, or leave it empty.', true);
    const pr = printedFresh(b);
    if (pr) return openSettle(pr.id);
    // Version 18: how the customer pays is chosen every time (nothing is ticked by itself), so online money is never saved as cash.
    S.pay = { method: '', keep: false };
    paintPay();
    checkBeforePay();
  }
  function paintPay() {
    const b = S.bill; const t = totals(b); const m = S.pay.method;
    const qr = qrOf(m);
    const cashy = /cash/i.test(m);
    const change = Number(b.received) > t.total ? money(Number(b.received) - t.total) : 0;
    const notes = [...new Set([t.total, 100, 500, 1000, 5000].filter((v) => v >= t.total))].slice(0, 4);
    if (staffLocked(S.orders.find((v) => v.id === b.orderId))) {
      $('sheet').innerHTML = `<div class="paybox"><p class="soft" style="text-align:center">${esc(billTitle())}</p><h2 class="paytotal">${rs(t.total)}</h2>
      <p class="soft" style="text-align:center">Pay on delivery: the rider takes the money at the door and closes the order.</p>
      <button type="button" class="paylater" data-do="pay-later">🧾 Print the bill<small>The rider takes cash or shows the QR at the door</small></button>
      <div class="btns"><button type="button" data-do="close-sheet">Back</button></div></div>`;
      $('sheet').hidden = false;
      return;
    }
    $('sheet').innerHTML = `<div class="paybox"><p class="soft" style="text-align:center">${esc(billTitle())}</p><h2 class="paytotal">${rs(t.total)}</h2>
      ${m ? '' : '<p class="choosepay">How does the customer pay? Choose one.</p>'}
      <div class="pay big">${payList().map((x) => `<button type="button" data-paym="${esc(x)}" class="${m === x ? 'on' : ''}">${esc(x)}</button>`).join('')}</div>
      ${bankNote(m)}
      ${cashy ? `<div class="fields"><label>Money received<input id="pay-rec" type="number" inputmode="decimal" min="0" step="any" value="${esc(b.received)}" placeholder="${t.total}"></label><label>Change to give<input id="pay-change" value="${change ? rs(change) : ''}" readonly tabindex="-1"></label></div><div class="askopts">${notes.map((v) => `<button type="button" data-rec="${v}">${v === t.total ? 'Exact' : v}</button>`).join('')}</div>` : ''}
      ${!cashy && !qr && !fpOnCounter(m) && /esewa|fone/i.test(m) ? `<p class="warn">There is no ${esc(m)} QR picture on the website yet (Admin, Payment). Take the payment the usual way, then tap Paid.</p>` : ''}
      ${b.orderId && ['delivery', 'pickup', 'dinein'].includes(b.orderType) ? `<button type="button" class="paylater" data-do="pay-later">🧾 Print the bill, pay later<small>${b.orderType === 'delivery' ? 'The rider takes cash or shows the QR at the door' : b.orderType === 'dinein' ? 'The customer pays at the counter after seeing it' : 'The customer pays when collecting it'}</small></button>` : !b.orderId && !b.paid && b.kind !== 'delivery' ? '<button type="button" class="paylater" data-do="print-bill">🧾 Print the bill, pay later<small>The order stays open until the customer pays</small></button>' : ''}
      ${b.kind === 'later' ? `<label class="check"><input type="checkbox" id="pay-keep"${S.pay.keep ? ' checked' : ''}> The customer collects it later (keep it on the list as PAID)</label>` : ''}
      <div class="btns">${!m ? '' : fpOnCounter(m) ? `<button type="button" class="main" data-do="pay-qr">Show the Fonepay QR with ${rs(t.total)}</button>` : qr ? `<button type="button" class="main" data-do="pay-qr">Show the ${esc(m)} QR to the customer</button>` : `<button type="button" class="main" data-do="pay-done">Paid: save and print the bill</button>`}${m ? '<button type="button" data-do="pay-noprint">Paid: save without printing</button>' : ''}<button type="button" data-do="close-sheet">Back</button></div></div>`;
    $('sheet').hidden = false;
  }
  function closeQr() { fpQrStop(); const q = $('qrbox'); if (q) q.remove(); if (IN_APP) toApp({ type: 'bright', on: false }); }
  /* 9 Dec 2026 (owner: "while staff carry their phone for accepting payment, it should automatically show the qr code
   * with the amount already written in it"): with Billing > Set-up "Fonepay QR with the amount" on, choosing Fonepay
   * shows a Fonepay QR made for this exact amount. The page asks the server every 2 s; when Fonepay confirms the money
   * the box turns green and the bill is saved (and printed) by itself, carrying the payment's reference (the server
   * checks it once more and uses it only once). Fonepay not answering: the printed QR, as before. */
  const FPQ = { ref: '', timer: 0, done: '', total: 0, n: 0 };
  function fpQrStop() { clearInterval(FPQ.timer); FPQ.timer = 0; }
  const fpOnCounter = (m) => /fone/i.test(m || '') && S.setup && S.setup.fonepayQr === true;
  function fpQrLeft(exp) { const ms = Date.parse(exp) - Date.now(); if (!(ms > 0)) return '0:00'; const t = Math.ceil(ms / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }
  async function openFpQr(total, doneDo, method) {
    closeQr();
    const box = document.createElement('div');
    box.id = 'qrbox';
    box.className = 'fpq';
    box.innerHTML = `<div><p class="qr-name">Fonepay</p><p class="soft">Amount to pay</p><p class="qr-amt">${rs(total)}</p><p class="soft">Making the QR with the amount…</p><div class="btns"><button type="button" data-do="fpq-back">Back</button></div></div>`;
    document.body.appendChild(box);
    if (IN_APP) toApp({ type: 'bright', on: true });
    let v;
    try {
      v = await api('POST', '/api/desk/fonepay/start', { amount: total, purpose: doneDo === 'settle-done' ? 'settle' : 'bill', billId: (S.settle && doneDo === 'settle-done' && S.settle.bill.no) || 'COUNTER' });
    } catch (e) {
      if (!$('qrbox')) return;
      toast(`${e.message || 'Fonepay is not answering.'} Showing the printed QR.`, true);
      return openQr(total, doneDo, method, true);
    }
    if (!$('qrbox')) { api('POST', `/api/desk/fonepay/${encodeURIComponent(v.ref)}/cancel`, {}).catch(() => {}); return; }
    Object.assign(FPQ, { ref: v.ref, done: doneDo || 'qr-done', total, n: 0, exp: v.expiresAt });
    box.innerHTML = `<div><p class="qr-name">Fonepay · scan to pay</p><p class="soft">Amount (already in the QR)</p><p class="qr-amt">${rs(total)}</p>
      <img src="${esc(v.qrPng)}" alt="Fonepay QR for ${esc(rs(total))}" class="fpq-img">
      <p class="fpq-state" id="fpq-state" aria-live="polite"><span class="fpq-dot"></span>Waiting for the payment · <span id="fpq-left">${fpQrLeft(v.expiresAt)}</span></p>
      <p class="soft">The bill is saved by itself when Fonepay confirms the money.</p>
      <div class="btns"><button type="button" data-do="fpq-back">Back</button><button type="button" data-do="fpq-printed">Use the printed QR</button></div></div>`;
    FPQ.timer = setInterval(fpQrTick, 1000);
  }
  async function fpQrTick() {
    const l = $('fpq-left'); if (l) l.textContent = fpQrLeft(FPQ.exp);
    FPQ.n += 1;
    if (FPQ.n % 2) return;
    if (!$('qrbox')) return fpQrStop();
    let v; try { v = await api('GET', `/api/pay/fonepay/${encodeURIComponent(FPQ.ref)}`); } catch (e) { return; }
    if (!$('qrbox') || !FPQ.timer) return;
    if (v.status === 'paid') return fpQrPaid(v);
    if (['expired', 'failed', 'mismatch'].includes(v.status)) {
      fpQrStop();
      const st = $('fpq-state');
      if (st) { st.className = 'fpq-state bad'; st.textContent = v.status === 'mismatch' ? 'Fonepay shows a different amount. Do not hand over the order: ask the owner.' : v.status === 'failed' ? 'The payment did not go through.' : 'This QR has run out.'; }
      const btns = $('qrbox').querySelector('.btns');
      if (btns && v.status !== 'mismatch') btns.innerHTML = `<button type="button" data-do="fpq-back">Back</button><button type="button" class="main" data-do="fpq-new">Make a new QR</button>`;
    }
  }
  function fpQrPaid(v) {
    fpQrStop();
    const box = $('qrbox'); if (!box) return;
    box.classList.add('paid');
    box.innerHTML = `<div><p class="fpq-tick" aria-hidden="true">✓</p><p class="qr-amt">${rs(v.amount)}</p><p class="qr-name">Paid · Fonepay confirmed</p>${v.trace ? `<p class="soft">Trace ${esc(v.trace)}</p>` : ''}<p class="soft">Saving the bill…</p></div>`;
    if (IN_APP) toApp({ type: 'tap' }); else if (navigator.vibrate) { try { navigator.vibrate([60, 80, 60]); } catch (e) { /* not allowed */ } }
    const ref = FPQ.ref;
    setTimeout(() => {
      if (FPQ.done === 'settle-done') { if (S.settle) S.settle.fonepayRef = ref; doSettle(); return; }
      closeQr();
      const b0 = S.bill; b0.payment = S.pay.method; b0.fonepayRef = ref; $('sheet').hidden = true;
      saveBill(true, S.pay.keep);
    }, 1200);
  }
  function openQr(amount, doneDo, method, printedOnly) {
    const b = S.bill; const t = amount != null ? { total: amount } : totals(b);
    if (!printedOnly && fpOnCounter(method || S.pay.method)) return openFpQr(t.total, doneDo, method);
    const p = qrOf(method || S.pay.method);
    if (!p) { closeQr(); return; } // no printed QR picture either: back to the payment sheet, not stuck on "Making the QR"
    closeQr();
    const box = document.createElement('div');
    box.id = 'qrbox';
    box.innerHTML = `<div><p class="qr-name">${esc(p.name || S.pay.method)}${p.account ? ` · ${esc(p.account)}` : ''}</p><p class="soft">Amount to pay</p><p class="qr-amt">${rs(t.total)}</p><img src="${esc(safeImg(p.qr))}" alt="${esc(S.pay.method)} QR code"><p class="soft">When the customer's phone shows the payment went through, tap the green button.</p><button type="button" class="main ok" data-do="${doneDo || 'qr-done'}">Customer paid: done</button><button type="button" data-do="qr-back">Back</button></div>`;
    document.body.appendChild(box);
    if (IN_APP) toApp({ type: 'bright', on: true });
  }
  function doPay(andPrint) {
    const b = S.bill;
    if (!S.pay.method) return toast('Choose how the customer pays.', true);
    b.payment = S.pay.method;
    const rec = $('pay-rec'); if (rec) b.received = rec.value;
    const keep = $('pay-keep'); S.pay.keep = Boolean(keep && keep.checked);
    closeQr();
    $('sheet').hidden = true;
    return saveBill(andPrint, S.pay.keep);
  }

  /* ---------- version 17: a bill printed earlier, paid now (pickup, or a delivery the rider did not close) ---------- */
  async function openSettle(id) {
    let bill;
    try { bill = await api('GET', `/api/desk/bills/${encodeURIComponent(id)}`); } catch (e) { return toast(e.message, true); }
    if (!bill.unpaid) return toast(`Bill ${bill.no} is already paid.`);
    if (bill.payWhen === 'delivery' && S.me.role === 'staff' && staffLocked(S.orders.find((v) => v.id === bill.orderId))) return toast('The rider takes the payment for a delivery, at the door.', true);
    S.settle = { bill, method: '', received: '' };
    paintSettle();
  }
  function paintSettle() {
    const st = S.settle; const b = st.bill; const m = st.method;
    const cashy = /cash/i.test(m); const qr = qrOf(m);
    const change = Number(st.received) > b.total ? money(Number(st.received) - b.total) : 0;
    $('sheet').innerHTML = `<div class="paybox"><p class="soft" style="text-align:center">Bill ${esc(b.no)}${b.customer.name ? ` · ${esc(b.customer.name)}` : ''}${b.orderId ? ` · order ${esc(b.orderId)}` : ''}</p><h2 class="paytotal">${rs(b.total)}</h2>
      ${m ? '' : '<p class="choosepay">How does the customer pay? Choose one.</p>'}
      <div class="pay big">${payList().map((x) => `<button type="button" data-setm="${esc(x)}" class="${m === x ? 'on' : ''}">${esc(x)}</button>`).join('')}</div>
      ${bankNote(m)}
      ${cashy ? `<div class="fields"><label>Money received<input id="set-rec" type="number" inputmode="decimal" min="0" step="any" value="${esc(st.received)}" placeholder="${b.total}"></label><label>Change to give<input id="set-change" value="${change ? rs(change) : ''}" readonly tabindex="-1"></label></div>` : ''}
      <div class="btns">${!m ? '' : fpOnCounter(m) ? `<button type="button" class="main" data-do="settle-qr">Show the Fonepay QR with ${rs(b.total)}</button>` : qr ? `<button type="button" class="main" data-do="settle-qr">Show the ${esc(m)} QR to the customer</button>` : `<button type="button" class="main" data-do="settle-done">Paid: close the bill</button>`}<button type="button" data-do="close-sheet">Back</button></div></div>`;
    $('sheet').hidden = false;
    const rec = $('set-rec');
    if (rec) rec.addEventListener('input', () => { st.received = rec.value; const c = Number(rec.value) > b.total ? money(Number(rec.value) - b.total) : 0; $('set-change').value = c ? rs(c) : ''; });
  }
  async function doSettle() {
    const st = S.settle; if (!st || S.busy) return;
    if (!st.method) return toast('Choose how it was paid.', true);
    const r = $('set-rec'); if (r) st.received = r.value;
    S.busy = true;
    try {
      const bill = await api('POST', `/api/desk/bills/${encodeURIComponent(st.bill.id)}/settle`, { payment: st.method, received: Number(st.received) || 0, ...(st.fonepayRef ? { fonepayRef: st.fonepayRef } : {}) });
      closeQr(); $('sheet').hidden = true; S.settle = null;
      if (bill.tabId && S.bill.tabId === bill.tabId) { S.bill = fresh(); S.pts = null; S.cartOpen = false; changed(false); }
      if (bill.tabId) loadTabs();
      toast(`Bill ${bill.no} paid (${bill.payment}).`);
      openPaper(billRows(bill, true), { label: bill.no, done: 'Done', bill });
      loadOrders(); if (S.tab === 'bills') show('bills');
    } catch (e) {
      toast(e.message, true);
      if (['changed', 'cancelled'].includes(e.code) || /already paid/.test(e.message)) {
        closeQr(); $('sheet').hidden = true; S.settle = null; S.busy = false;
        const t = e.data && e.data.tab;
        await loadTabs();
        if (t && S.bill.tabId === t.id) { joinTab(t); S.cartOpen = true; changed(false); }
        if (S.tab === 'bills') show('bills');
      }
    }
    S.busy = false;
  }

  /* ---------- Pick Me points for the guest's phone ---------- */
  async function lookPoints() {
    const digits = (S.bill.phone || '').replace(/\D/g, '');
    if (digits.length < 10) { if (S.pts) { S.pts = null; S.bill.usePoints = ''; } return; }
    const phone = digits.slice(-10);
    if (S.pts && S.pts.phone === phone) return;
    try { const r = await api('GET', `/api/desk/points/${phone}`); S.pts = { phone, balance: r.balance, account: r.account }; if (S.tab === 'new') paintCart(); } catch (e) { /* no points shown */ }
  }

  /* ---------- website and app orders ---------- */
  const TYPE = { dinein: 'At the cafe', pickup: 'Pickup', delivery: 'Delivery' };
  const NAMES = { pending: 'Placed', acknowledged: 'Received', preparing: 'Preparing', ready: 'Ready', done: 'Done' };
  const nepalDay = (iso) => new Date(new Date(iso).getTime() + 345 * 60000).toISOString().slice(0, 10);
  const toBill = (o) => !o.paid && !o.billNo && o.status !== 'cancelled' && !(o.back && o.status === 'done'); // back: its money was given back
  const shownOrders = () => S.orders.filter((o) => o.status !== 'cancelled' && (toBill(o) || nepalDay(o.createdAt) === nepalDay(new Date().toISOString())));
  const activeOnline = () => S.orders.filter((o) => o.status !== 'cancelled' && (o.status !== 'done' || toBill(o) || (o.billNo && !o.paid)));
  function countOrders() { const n = S.tabs.filter((t) => !t.paid).length + S.orders.filter(toBill).length; const el = $('n-orders'); if (el) { el.textContent = n; el.hidden = !n; } }
  // Version 2.0: the list of open orders is where Billing opens. "+ Take a new order" on top (as on the Counter), then
  // the cafe's own orders (gold edge; red when open over 3 hours) and the website / app orders to finish or pay (blue).
  const agoOf = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60e3); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min ` : ''}ago`; };
  const staleTab = (t) => Boolean(t.stale) || (t.lines.length && !(t.kind === 'later' && t.paid) && Date.now() - Date.parse(t.kind === 'later' && t.schedule ? `${t.schedule.date}T${t.schedule.time}:00+05:45` : (t.openedAt || t.at)) > 3 * 3600e3);
  function ordersView() {
    const cafes = S.tabs.slice().sort((a, b) => String(a.openedAt).localeCompare(String(b.openedAt)));
    const online = activeOnline();
    const items = (ls) => ls.map((l) => `${l.qty}× ${esc(l.name)}${l.label ? ` (${esc(l.label)})` : ''}${l.note ? ` [${esc(l.note)}]` : ''}`).join(', ');
    const count = (ls) => ls.reduce((n, l) => n + l.qty, 0);
    const cafeRow = (t) => { const old = staleTab(t); return `<article class="orow cafe${old ? ' stale' : ''}" data-open-tab="${esc(t.id)}" role="button" tabindex="0"><div class="ow"><b>${esc(t.kind === 'table' ? `Table ${t.table}` : t.kind === 'delivery' ? `Delivery · ${t.name || ''}` : t.kind === 'later' && t.schedule ? `Takeaway at ${t12(t.schedule.time)}${t.schedule.date !== nepalDay(new Date().toISOString()) ? ` on ${t.schedule.date}` : ''}` : t.title)}</b><small>${old ? 'Open over 3 hours · please close' : esc([t.byName, agoOf(t.openedAt || t.at), `${count(t.lines)} item${count(t.lines) === 1 ? '' : 's'}`, t.name].filter(Boolean).join(' · '))}</small>${S.showItems ? `<small class="its">${items(t.lines)}</small>` : ''}</div>${t.paid ? '<span class="tag ok">Paid</span>' : t.bill ? `<span class="tag wait">${t.bill.stale ? 'Changed after bill' : 'Bill printed'}</span>` : ''}${!t.paid && t.kind !== 'delivery' && t.lines.length ? `<button type="button" class="quiet small rowprint" data-print-tab="${esc(t.id)}" aria-label="Print the bill">🧾</button>` : ''}<b class="num">${tabSum(t)}</b></article>`; };
    const onRow = (o) => `<article class="orow online" id="o-${esc(o.id)}"><div class="ow"><b>${esc(o.type === 'dinein' ? (o.tableNo ? `Table ${o.tableNo}` : 'At the cafe') : TYPE[o.type] || o.type)} · ${esc(o.id)}</b><small>${esc([o.name || 'Guest', NAMES[o.status] || o.status, o.paid ? 'paid' : o.billNo ? `bill ${o.billNo}, waiting for payment` : 'not paid'].join(' · '))}</small>${S.showItems ? `<small class="its">${items(o.lines)}</small>` : ''}
      <div class="obtns">${o.type === 'delivery' && o.status !== 'done' && o.status !== 'cancelled' ? `<button type="button" class="quiet small" data-do="share-order" data-id="${esc(o.id)}">🔗 Link</button>` : ''}${toBill(o) ? `<button type="button" class="main small" data-bill-order="${esc(o.id)}">${['delivery', 'pickup'].includes(o.type) ? (staffLocked(o) ? 'Print the bill' : 'Make the bill') : 'Take payment'}</button>` : ''}${o.billNo && !o.paid && ['pickup', 'dinein'].includes(o.type) ? `<button type="button" class="main small" data-settle="${esc(o.billNo)}">Take payment</button>` : ''}${toBill(o) && o.type === 'dinein' ? `<button type="button" class="quiet small" data-print-order="${esc(o.id)}">🧾 Print the bill</button>` : ''}${o.status !== 'done' ? `<button type="button" class="quiet small danger" data-cancel-online="${esc(o.id)}">Cancel</button>` : ''}</div></div><b class="num">${rs(o.total)}</b></article>`;
    // A takeaway started but not finished stays here so it is not lost when staff go back to the list.
    const b = S.bill; const t = totals(b);
    const going = !b.tabId && !b.orderId && t.count ? `<button type="button" class="orow resume" data-do="resume"><span class="ow"><b>${esc(billTitle())} · not finished</b><small>${t.count} item${t.count === 1 ? '' : 's'} · tap to go on</small></span><b class="num">${rs(t.total)}</b></button>` : '';
    return `${going}<button type="button" class="takebar" data-do="pick-order"><span class="plus">+</span><span><b>Take a new order</b><small>A table, a takeaway, later, or a delivery</small></span><span>›</span></button>
      <div class="listhead"><span>Cafe orders</span><button type="button" class="quiet small" data-do="show-items">${S.showItems ? 'Hide items' : 'Show items'}</button></div>
      <div class="olist">${cafes.length ? cafes.map(cafeRow).join('') : '<p class="empty">No open cafe orders.</p>'}</div>
      <div class="listhead"><span>Online orders to finish or pay</span></div>
      <div class="olist">${online.length ? online.map(onRow).join('') : '<p class="empty">None right now.</p>'}</div>`;
  }
  // 10 Dec 2026 (owner: "we print nothing but the bill"): every print of an online order is its bill. Already
  // billed: that bill again. Already paid (Fonepay, eSewa, the rider): its bill is made now with how it was paid.
  // Not paid yet: the bill as before (delivery and pickup "pay later" when printNow).
  async function printOrderBill(o, printNow) {
    if (!o) return toast('That order is not in the list any more.', true);
    try {
      if (o.billNo) { const bl = await api('GET', `/api/desk/bills/${encodeURIComponent(o.billNo)}`); openPaper(billRows(bl, true), { label: bl.no, printNow, bill: bl }); return; }
      if (o.paid) { billOrder(o); await saveBill(printNow, false, false); if (S.bills) loadBills(S.bills.date).then(() => S.tab === 'bills' && $('sheet').hidden && ($('view').innerHTML = billsView())).catch(() => {}); return; }
      billOrder(o);
      if (printNow && ['delivery', 'pickup', 'dinein'].includes(o.type)) await saveBill(true, false, true);
    } catch (e) { toast(e.message, true); }
  }
  function billOrder(id) {
    const o = typeof id === 'object' ? id : S.orders.find((v) => v.id === id);
    if (!o) return;
    const b = fresh();
    b.lines = o.lines.map((l) => ({ key: '', name: l.name + (l.extras && l.extras.length ? ` + ${l.extras.join(', ')}` : ''), label: l.label || '', price: Number(l.price), qty: Number(l.qty) }));
    if (o.deliveryFee) b.lines.push({ key: '', name: 'Delivery charge', label: '', price: Number(o.deliveryFee), qty: 1 });
    const used = o.points && Number(o.points.used) > 0 ? Number(o.points.value || o.points.used) : 0;
    const welcome = o.referral && Number(o.referral.welcome) > 0 ? Number(o.referral.welcome) : 0;
    // Santa's wheel as a discount before paying (15 Dec 2026): the app already took it off, so the bill shows the same.
    const wheel = o.wheel && Number(o.wheel.amount) > 0 ? Number(o.wheel.amount) : 0;
    if (used || welcome || wheel) { b.dKind = 'amount'; b.dValue = String(used + welcome + wheel); b.dReason = [used ? 'Pick Me points' : '', welcome ? "Friend's welcome" : '', wheel ? `Santa's wheel ${o.wheel.percent}%` : ''].filter(Boolean).join(' + '); }
    b.name = o.name || ''; b.phone = o.phone || ''; b.table = o.tableNo || ''; b.orderId = o.id;
    b.kind = 'takeaway'; b.orderType = o.type; if (o.type === 'dinein' && o.tableNo) b.table = String(o.tableNo);
    S.bill = b; S.cartOpen = true;
    show('new');
  }

  /* ---------- Bills of a day ---------- */
  const timeOf = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kathmandu' });
  // Version 2.0 (owner, 1 Dec 2026): one summary card for the day (each payment type on its own), a short line for the
  // bills waiting for payment, search (bill number, name, phone or an item), filters, and one short row per bill grouped
  // by morning / afternoon / evening. A tap opens the whole bill (items, customer, who made it) with Print and WhatsApp.
  const PAYC = (p) => (/cash/i.test(p || '') ? 'cash' : /fonepay|esewa|khalti|card|bank|online/i.test(p || '') ? 'online' : 'other');
  const dayName = (iso) => { const t = new Date(`${iso}T12:00:00+05:45`); const today = nepalDay(new Date().toISOString()); const y = nepalDay(new Date(Date.now() - 86400e3).toISOString()); const w = t.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kathmandu' }); return iso === today ? `Today · ${w}` : iso === y ? `Yesterday · ${w}` : w; };
  const shiftDay = (iso, n) => new Date(Date.parse(`${iso}T12:00:00+05:45`) + n * 86400e3).toISOString().slice(0, 10);
  function billsView() {
    const d = S.bills;
    if (!d) return '<p class="box soft">Loading…</p>';
    const s = d.summary;
    const today = nepalDay(new Date().toISOString());
    const q = String(S.bq || '').trim().toLowerCase();
    const f = S.bf || 'all';
    const typeOf = (b) => b.type || (b.table ? 'dinein' : 'pickup');
    const match = (b) => {
      if (f === 'cancelled' ? !b.cancelled : (['dinein', 'pickup', 'delivery'].includes(f) && typeOf(b) !== f) || (f.startsWith('p:') && b.payment !== f.slice(2))) return false;
      if (!q) return true;
      return [b.no, b.customer.name, b.customer.phone, b.customer.pan, b.byName, b.table ? `table ${b.table}` : '', ...b.lines.map((l) => l.name)].some((v) => String(v || '').toLowerCase().includes(q));
    };
    const list = d.bills.filter(match);
    const hourOf = (iso) => Number(new Date(Date.parse(iso) + 345 * 60e3).toISOString().slice(11, 13));
    const part = (b) => (hourOf(b.at) < 12 ? 'Morning' : hourOf(b.at) < 17 ? 'Afternoon' : 'Evening');
    const groupsOf = ['Evening', 'Afternoon', 'Morning'].map((g) => ({ g, rows: list.filter((b) => part(b) === g) })).filter((x) => x.rows.length);
    const tag = (b) => (b.cancelled ? '<span class="tag bad">Cancelled</span>' : b.unpaid ? '<span class="tag wait">Waiting</span>' : `<span class="tag pay ${PAYC(b.payment)}">${esc(b.payment)}</span>`);
    const what = (b) => (typeOf(b) === 'dinein' ? (b.table ? `Table ${esc(b.table)}` : 'Dine-in') : typeOf(b) === 'delivery' ? 'Delivery' : 'Pickup');
    const items = (b) => b.lines.map((l) => `${l.qty}× ${esc(l.name)}${l.label ? ` (${esc(l.label)})` : ''}`).join(', ');
    const row = (b) => `<button type="button" class="brow${b.cancelled ? ' off' : ''}" data-open="${esc(b.id)}"><span class="bt soft num">${timeOf(b.at)}</span><span class="bw"><b>${esc(b.no)}</b> · ${what(b)}${b.customer.name ? ` · ${esc(b.customer.name)}` : ''}${S.showItems ? `<small>${items(b)}</small>` : ''}</span>${tag(b)}<b class="num">${money(b.total).toLocaleString('en-IN')}</b></button>`;
    const grp = (x, n) => { const good = x.rows.filter((b) => !b.cancelled && !b.unpaid); return `<details class="bgroup"${n === 0 || q || f !== 'all' ? ' open' : ''}><summary><span>${x.g}</span><span class="soft">${x.rows.length} bill${x.rows.length === 1 ? '' : 's'} · ${rs(good.reduce((m, b) => m + b.total, 0))}</span></summary>${x.rows.map(row).join('')}</details>`; };
    const pays = Object.entries(s.byPayment || {});
    const chip = (k, label) => `<button type="button" class="chip${f === k ? ' on' : ''}" data-bf="${esc(k)}">${esc(label)}</button>`;
    const noBill = d.orders || (d.date === today ? S.orders.filter((o) => !o.billNo && nepalDay(o.createdAt) === today) : []);
    return `<div class="card daycard">
        <div class="dayhead"><button type="button" class="quiet" data-day="${esc(shiftDay(d.date, -1))}" aria-label="The day before">‹</button><label class="dayname"><b>${esc(dayName(d.date))}</b><input type="date" id="day" value="${esc(d.date)}" max="${esc(today)}" aria-label="Choose a day"></label><button type="button" class="quiet" data-day="${esc(shiftDay(d.date, 1))}" aria-label="The next day"${d.date >= today ? ' disabled' : ''}>›</button></div>
        <div class="bignum num">${rs(s.total)}</div>
        <p class="soft small">${s.count} bill${s.count === 1 ? '' : 's'}${s.discount ? ` · discounts ${rs(s.discount)}` : ''}${s.deliveryFees ? ` · delivery fees ${rs(s.deliveryFees)}` : ''}${s.cancelled ? ` · ${s.cancelled} cancelled` : ''}</p>
        ${pays.length ? `<div class="pays">${pays.map(([k, v]) => `<div class="${PAYC(k)}"><b class="num">${money(v).toLocaleString('en-IN')}</b><small>${esc(k)}</small></div>`).join('')}</div>` : ''}
        <div class="btnrow"><button type="button" class="small" data-do="summary">Summary</button><button type="button" class="small" data-do="day-report">Print report</button><button type="button" class="small" data-do="totals">7 days / month</button></div>
      </div>
      ${(s.waiting || []).length ? `<button type="button" class="waitline" data-do="waiting">${s.waiting.length} bill${s.waiting.length === 1 ? '' : 's'} waiting for payment · ${rs(s.waiting.reduce((m, w) => m + w.total, 0))}<span>See ›</span></button>` : ''}
      <input type="search" id="bq" class="bq" placeholder="Bill no., name, phone or item" value="${esc(S.bq || '')}" autocomplete="off">
      <div class="chips bchips">${chip('all', 'All')}${chip('dinein', 'Dine-in')}${chip('pickup', 'Pickup')}${chip('delivery', 'Delivery')}${pays.map(([k]) => chip(`p:${k}`, k)).join('')}${chip('cancelled', 'Cancelled')}<button type="button" class="chip quiet" data-do="show-items">${S.showItems ? 'Hide items' : 'Show items'}</button></div>
      <div class="bgroups">${groupsOf.length ? groupsOf.map(grp).join('') : `<p class="empty">${d.bills.length ? 'No bill matches.' : 'No bills on this day.'}</p>`}</div>
      ${noBill.length ? `<details class="bgroup" open><summary><span>Online orders without a bill</span><span class="soft">${noBill.length}</span></summary>${noBill.map((o) => `<div class="brow plain"><span class="bt soft num">${timeOf(o.createdAt)}</span><span class="bw"><b>${esc(o.id)}</b> · ${esc(TYPE[o.type] || o.type)}${o.name ? ` · ${esc(o.name)}` : ''}</span>${o.status === 'cancelled' ? '<span class="tag bad">Cancelled</span>' : `<button type="button" class="main small" data-print-order="${esc(o.id)}">Print the bill</button>`}<b class="num">${money(o.total).toLocaleString('en-IN')}</b></div>`).join('')}</details>` : ''}`;
  }
  function waitingSheet() {
    const w = (S.bills && S.bills.summary.waiting) || [];
    $('sheet').innerHTML = `<div><h2>Waiting for payment</h2><div class="olist">${w.map((x) => `<div class="orow"><div class="ow"><b>${esc(x.no)} · ${rs(x.total)}</b><small>${x.payWhen === 'delivery' ? 'on delivery' : x.payWhen === 'counter' ? `at the counter${x.table ? ` · table ${esc(x.table)}` : ''}` : 'at pickup'}${x.name ? ` · ${esc(x.name)}` : ''}${x.orderId ? ` · ${esc(x.orderId)}` : ''}</small></div>${x.payWhen === 'delivery' && S.me.role === 'staff' && staffLocked(S.orders.find((v) => v.id === x.orderId)) ? '<span class="tag">rider</span>' : `<button type="button" class="main small" data-settle="${esc(x.id)}">Take payment</button>`}</div>`).join('')}</div><p class="soft small">These count in the totals on the day they are paid.</p><div class="btns"><button type="button" data-do="close-sheet">Close</button></div></div>`;
    $('sheet').hidden = false;
  }
  function totalsSheet() {
    $('sheet').innerHTML = `<div>${totalsHtml()}<div class="btns"><button type="button" data-do="close-sheet">Close</button></div></div>`;
    $('sheet').hidden = false;
  }
  // Totals for today, 7 days, this month or any dates, with cash apart from online (version 14).
  function totalsHtml() {
    const t = S.totals;
    const chip = (k, label) => `<button type="button" data-range="${k}" class="${S.range === k ? 'on' : ''}">${label}</button>`;
    const body = !t ? '' : `<div class="tot-nums"><span>Bills <b class="num">${t.sum.count}</b></span><span>Total <b class="num">${rs(t.sum.total)}</b></span>${Object.entries(t.sum.byPayment).map(([k, v]) => `<span>${esc(k)} <b class="num">${rs(v)}</b></span>`).join('')}${t.sum.discount ? `<span class="soft">Discounts ${rs(t.sum.discount)}</span>` : ''}${t.sum.cancelled ? `<span class="soft">${t.sum.cancelled} cancelled</span>` : ''}</div>
      ${t.days.length > 1 ? `<table class="tot-days"><tr><th>Day</th><th>Bills</th><th>Cash</th><th>Online</th><th>Total</th></tr>${t.days.map((x) => `<tr><td>${esc(x.day)}</td><td>${x.count}</td><td>${rs(x.cash)}</td><td>${rs(x.online)}</td><td><b>${rs(x.total)}</b></td></tr>`).join('')}</table>` : ''}`;
    return `<div class="totals"><div class="tot-top"><b>Totals</b>${chip('today', 'Today')}${chip('week', '7 days')}${chip('month', 'This month')}${chip('custom', 'Dates')}${S.range === 'custom' ? `<label>From <input type="date" id="tot-from" value="${esc((t || {}).from || '')}"></label><label>to <input type="date" id="tot-to" value="${esc((t || {}).to || '')}"></label>` : ''}</div>${body}</div>`;
  }
  async function loadTotals(range, from, to) {
    const np = (ms) => new Date(ms + 345 * 60e3).toISOString().slice(0, 10);
    const today = np(Date.now());
    S.range = range;
    if (range === 'week') { from = np(Date.now() - 6 * 86400e3); to = today; }
    if (range === 'month') { from = today.slice(0, 8) + '01'; to = today; }
    if (range === 'today') { from = today; to = today; }
    S.totals = await api('GET', `/api/desk/bills-summary?from=${from || today}&to=${to || today}`);
  }
  async function loadBills(date) { S.bills = await api('GET', '/api/desk/bills' + (date ? `?date=${date}` : '')); }

  /* ---------- Stock: things that are counted ---------- */
  // Build of 9 Dec 2026: Stock has two parts, the menu's counted items (as before) and Supplies (milk, coffee, cups...).
  const stockSwitch = () => `<div class="chips spswitch"><button type="button" class="chip${S.stockPart === 'supplies' ? '' : ' on'}" data-sp-part="menu">Menu items</button><button type="button" class="chip${S.stockPart === 'supplies' ? ' on' : ''}" data-sp-part="supplies">Supplies${S.sup && S.sup.shopping.length ? ` <span class="count">${S.sup.shopping.length}</span>` : ''}</button></div>`;
  function stockView() {
    if (S.stockPart === 'supplies') return stockSwitch() + suppliesView();
    return stockSwitch() + menuStockView();
  }
  /* ---------- build of 9 Dec 2026: Supplies ---------- */
  const spNum = (n) => (Number.isFinite(n) ? String(Math.round(n * 100) / 100) : '');
  const spLeft = (it) => (Number.isFinite(it.left) ? `${spNum(it.left)} ${it.unit}` : 'not counted');
  async function loadSup() { try { S.sup = await api('GET', '/api/desk/supplies'); } catch (e) { toast(e.message, true); } }
  function suppliesView() {
    const d = S.sup;
    if (!d) return '<p class="box soft">Loading…</p>';
    const q = (S.spq || '').trim().toLowerCase();
    const needs = d.needs.filter((n) => n.status !== 'done');
    const shopIds = new Set(d.shopping.map((x) => x.id));
    const extra = needs.filter((n) => !n.itemId || !shopIds.has(n.itemId));
    const shop = d.shopping.length || extra.length ? `<div class="box shop"><h2>Shopping list <span class="soft">(${d.shopping.length + extra.length})</span></h2>
      <details class="hint"><summary aria-label="What is this?">i</summary><p>Everything at or under its low level, and what staff asked for. Tick Ordered when you order it; tap Arrived when it comes (the count goes up).</p></details>
      ${d.shopping.map((x) => `<div class="sprow${x.left <= 0 ? ' out' : ''}"><button type="button" class="spname" data-sp-open="${esc(x.id)}"><b>${esc(x.name)}</b><small>${esc(spNum(x.left))} ${esc(x.unit)} left · low at ${esc(spNum(x.low))}${x.buy ? ` · buy ${esc(spNum(x.buy))}` : ''}${x.where ? ` · ${esc(x.where)}` : ''}</small></button>${x.ordered ? '<span class="tag blue">Ordered</span>' : `<button type="button" class="quiet" data-sp-need="${esc(x.id)}" data-st="ordered">Ordered</button>`}<button type="button" data-sp-arrive="${esc(x.id)}">Arrived</button></div>`).join('')}
      ${extra.map((n) => `<div class="sprow"><span class="spname"><b>${esc(n.text)}</b><small>${esc(n.byName)} · ${esc(dayTime(n.at))}${n.note ? ` · ${esc(n.note)}` : ''}</small></span>${n.status === 'ordered' ? '<span class="tag blue">Ordered</span>' : `<button type="button" class="quiet" data-sp-need="${esc(n.id)}" data-st="ordered">Ordered</button>`}${n.itemId ? `<button type="button" data-sp-arrive="${esc(n.itemId)}">Arrived</button>` : `<button type="button" class="quiet" data-sp-need="${esc(n.id)}" data-st="done">Done</button>`}</div>`).join('')}</div>` : '';
    const groups = [];
    d.items.forEach((it) => { if (q && !`${it.name} ${it.group}`.toLowerCase().includes(q)) return; let g = groups.find((v) => v.name === it.group); if (!g) { g = { name: it.group, rows: [] }; groups.push(g); } g.rows.push(it); });
    const list = groups.map((g) => `<div class="box"><h2>${esc(g.name)}</h2>${g.rows.map((it) => `<div class="sprow${it.out ? ' out' : it.lowNow ? ' low' : ''}"><button type="button" class="spname" data-sp-open="${esc(it.id)}"><b>${esc(it.name)}</b><small>${esc(spLeft(it))}${it.lowNow ? (it.out ? ' · finished' : ' · running low') : ''}${it.ordered ? ' · ordered' : ''}</small></button>${Number.isFinite(it.left) ? `<button type="button" class="spuse" data-sp-use="${esc(it.id)}" aria-label="Used 1 ${esc(it.unit)} of ${esc(it.name)}">−1</button>` : `<button type="button" class="quiet" data-sp-count="${esc(it.id)}">Count</button>`}</div>`).join('')}</div>`).join('');
    return `<div class="setup supplies">${shop}
      <div class="sptools"><input type="search" id="spq" placeholder="Find an item" value="${esc(S.spq || '')}" aria-label="Find an item"><button type="button" data-sp-needsheet="1">We need…</button></div>
      ${list || '<p class="box soft">Nothing matches.</p>'}
      <p style="margin:6px 0 30px"><button type="button" class="main" data-sp-add="1">+ Add an item</button></p></div>`;
  }
  const spItem = (id) => (S.sup ? S.sup.items.find((it) => it.id === id) : null);
  const spPaint = () => { if (S.tab === 'stock' && S.stockPart === 'supplies' && $('sheet').hidden) $('view').innerHTML = stockView(); };
  async function spCall(method, url, body, msg) {
    try { S.sup = await api(method, url, body); if (msg) toast(msg); $('sheet').hidden = true; spPaint(); return true; } catch (e) { toast(e.message, true); return false; }
  }
  // One item: what is left, who changed it, how fast it goes, and every action.
  async function spOpen(id) {
    const it = spItem(id); if (!it) return;
    $('sheet').innerHTML = `<div><h2>${esc(it.name)}</h2><p class="soft">${esc(spLeft(it))} · changed by ${esc(it.byName)} · ${esc(dayTime(it.at))}</p>
      <div class="btns spact">${Number.isFinite(it.left) ? `<button type="button" class="main" data-sp-usesheet="${esc(it.id)}">Used…</button>` : ''}<button type="button" data-sp-count="${esc(it.id)}">Count</button><button type="button" data-sp-arrive="${esc(it.id)}">Arrived</button><button type="button" data-sp-needit="${esc(it.id)}">We need this</button><button type="button" class="quiet" data-sp-edit="${esc(it.id)}">Change</button></div>
      ${it.note ? `<p class="soft">${esc(it.note)}</p>` : ''}<div id="sp-hist"><p class="soft">Loading the history…</p></div>
      <div class="btns"><button type="button" class="quiet danger" data-sp-del="${esc(it.id)}">Remove from the list</button><button type="button" data-close-sheet="1">Close</button></div></div>`;
    $('sheet').hidden = false;
    try {
      const h = await api('GET', `/api/desk/supplies/${encodeURIComponent(id)}/history`);
      const W = { use: 'used', set: 'counted', arrived: 'arrived', new: 'added to the list', edit: 'changed', need: 'asked for it', ordered: 'ordered it', 'need-done': 'marked done', 'need-open': 'opened again' };
      const box = $('sp-hist');
      if (box) box.innerHTML = `<h3 class="sph">History${h.used7 ? ` · used ${esc(spNum(h.used7))} ${esc(it.unit)} in 7 days` : ''}</h3>${h.rows.length ? `<ul class="sphist">${h.rows.slice(0, 30).map((r) => `<li><b>${esc(r.byName || '')}</b> ${esc(W[r.kind] || r.kind)}${r.qty !== undefined && r.kind !== 'set' ? ` ${esc(spNum(r.qty))}` : ''}${r.left !== undefined && r.left !== null ? ` → ${esc(spNum(r.left))} left` : ''}${r.note ? ` · ${esc(r.note)}` : ''}<small>${esc(dayTime(r.at))}</small></li>`).join('')}</ul>` : '<p class="soft">Nothing yet.</p>'}`;
    } catch (e) { /* the actions still work */ }
  }
  // A small form in the sheet: one number (and for Arrived, the cash paid).
  function spForm(id, kind) {
    const it = spItem(id); if (!it) return;
    const T = { use: ['Used how much?', 'Used', '1'], set: ['How much is in the cafe now?', 'Save the count', spNum(it.left)], arrived: ['How much arrived?', 'Add it', it.buy ? spNum(it.buy) : ''] }[kind];
    $('sheet').innerHTML = `<div><form id="sp-form" onsubmit="return false"><h2>${esc(it.name)}</h2><p class="soft">${esc(T[0])} Now: ${esc(spLeft(it))}.</p>
      <label class="f">${esc(it.unit)}<input name="qty" type="number" min="0" step="any" inputmode="decimal" value="${esc(T[2])}" required></label>
      ${kind === 'arrived' ? '<label class="f">Paid with cash from the cafe (Rs, optional)<input name="paid" type="number" min="0" step="any" inputmode="decimal" placeholder="Leave empty if not paid from the drawer"></label>' : ''}
      <div class="btns"><button type="button" class="main" data-sp-save="${esc(kind)}" data-id="${esc(it.id)}">${esc(T[1])}</button><button type="button" data-close-sheet="1">Cancel</button></div></form></div>`;
    $('sheet').hidden = false;
    const inp = $('sp-form').qty; if (inp) setTimeout(() => { inp.focus(); inp.select(); }, 120);
  }
  function spEdit(id) {
    const it = id ? spItem(id) : null;
    const groups = [...new Set((S.sup.items || []).map((v) => v.group))];
    $('sheet').innerHTML = `<div><form id="sp-edit" onsubmit="return false"><h2>${it ? `Change ${esc(it.name)}` : 'Add an item'}</h2>
      <label class="f">Name<input name="name" maxlength="60" value="${esc(it ? it.name : '')}" placeholder="For example: Oat milk" required></label>
      <div class="fields"><label class="f">Counted in<select name="unit">${S.sup.units.map((u) => `<option${(it ? it.unit : 'piece') === u ? ' selected' : ''}>${esc(u)}</option>`).join('')}</select></label>
        <label class="f">Group<input name="group" list="sp-groups" maxlength="40" value="${esc(it ? it.group : 'Other')}"></label></div>
      <datalist id="sp-groups">${groups.map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
      ${it ? '' : '<label class="f">In the cafe now (optional)<input name="left" type="number" min="0" step="any" inputmode="decimal"></label>'}
      <div class="fields"><label class="f">Running low at<input name="low" type="number" min="0" step="any" inputmode="decimal" value="${esc(it ? spNum(it.low) : '')}" placeholder="e.g. 2"></label>
        <label class="f">Usual amount to buy<input name="buy" type="number" min="0" step="any" inputmode="decimal" value="${esc(it ? spNum(it.buy) : '')}"></label></div>
      <label class="f">Where it is bought (optional)<input name="where" maxlength="80" value="${esc(it ? it.where : '')}"></label>
      <label class="f">Note (optional)<input name="note" maxlength="160" value="${esc(it ? it.note : '')}"></label>
      <div class="btns"><button type="button" class="main" data-sp-editsave="${esc(it ? it.id : '')}">${it ? 'Save' : 'Add it'}</button><button type="button" data-close-sheet="1">Cancel</button></div></form></div>`;
    $('sheet').hidden = false;
  }
  function spNeedSheet(itemId) {
    const it = itemId ? spItem(itemId) : null;
    $('sheet').innerHTML = `<div><form id="sp-need" onsubmit="return false"><h2>${it ? `We need ${esc(it.name)}` : 'We need…'}</h2><p class="soft">It goes on the shopping list and the owner is told.</p>
      ${it ? `<input type="hidden" name="itemId" value="${esc(it.id)}">` : '<label class="f">What?<input name="text" maxlength="80" placeholder="For example: Oat milk" required></label>'}
      <label class="f">Note (optional)<input name="note" maxlength="160" placeholder="How much, which brand, by when"></label>
      <div class="btns"><button type="button" class="main" data-sp-needsave="1">Send</button><button type="button" data-close-sheet="1">Cancel</button></div></form></div>`;
    $('sheet').hidden = false;
  }
  async function spClick(d, t) {
    if (d.spPart) { S.stockPart = d.spPart; if (d.spPart === 'supplies') { $('view').innerHTML = stockView(); await loadSup(); } $('view').innerHTML = stockView(); return true; }
    if (d.spOpen) { spOpen(d.spOpen); return true; }
    if (d.spUse) { const it = spItem(d.spUse); await spCall('POST', `/api/desk/supplies/${encodeURIComponent(d.spUse)}/use`, {}, it ? `${it.name}: 1 ${it.unit} used.` : ''); return true; }
    if (d.spUsesheet) { spForm(d.spUsesheet, 'use'); return true; }
    if (d.spCount) { spForm(d.spCount, 'set'); return true; }
    if (d.spArrive) { spForm(d.spArrive, 'arrived'); return true; }
    if (d.spSave) {
      const f = $('sp-form'); if (!f) return true;
      const body = d.spSave === 'set' ? { left: f.qty.value } : { qty: f.qty.value, ...(f.paid && f.paid.value ? { paid: f.paid.value } : {}) };
      t.disabled = true; await spCall('POST', `/api/desk/supplies/${encodeURIComponent(d.id)}/${d.spSave}`, body, 'Saved.'); t.disabled = false; return true;
    }
    if (d.spEdit) { spEdit(d.spEdit); return true; }
    if (d.spAdd) { spEdit(''); return true; }
    if (d.spEditsave !== undefined) {
      const f = $('sp-edit'); if (!f) return true;
      const body = { name: f.name.value, unit: f.unit.value, group: f.group.value, low: f.low.value, buy: f.buy.value, where: f.where.value, note: f.note.value, ...(f.left ? { left: f.left.value } : {}) };
      t.disabled = true; await spCall(d.spEditsave ? 'PATCH' : 'POST', d.spEditsave ? `/api/desk/supplies/${encodeURIComponent(d.spEditsave)}` : '/api/desk/supplies', body, d.spEditsave ? 'Saved.' : 'Added.'); t.disabled = false; return true;
    }
    if (d.spDel) { const it = spItem(d.spDel); if (it && (await ask({ title: `Remove ${it.name} from the list?`, text: 'Its history stays in the desk log.', options: ['Remove', 'Keep it'] })) === 'Remove') await spCall('DELETE', `/api/desk/supplies/${encodeURIComponent(d.spDel)}`, null, 'Removed.'); return true; }
    if (d.spNeedsheet) { spNeedSheet(''); return true; }
    if (d.spNeedit) { spNeedSheet(d.spNeedit); return true; }
    if (d.spNeedsave) { const f = $('sp-need'); if (!f) return true; t.disabled = true; await spCall('POST', '/api/desk/supplies-need', { itemId: f.itemId ? f.itemId.value : '', text: f.text ? f.text.value : '', note: f.note.value }, 'Sent: it is on the shopping list.'); t.disabled = false; return true; }
    if (d.spNeed) { await spCall('POST', `/api/desk/supplies-need/${encodeURIComponent(d.spNeed)}`, { status: d.st }, d.st === 'ordered' ? 'Marked as ordered.' : 'Done.'); return true; }
    return false;
  }
  function menuStockView() {
    const st = S.setup.stock || {};
    const all = [];
    // Only things that come in pieces are counted (cakes, pastries, ramen...), never drinks made to order.
    const groupsOn = Array.isArray(S.setup.stockGroups) ? S.setup.stockGroups : null;
    // Version 2.0 (owner, 1 Dec 2026: "count cigarettes"): cigarettes and every counter-only item can be counted too.
    const CIG = /cigar|surya|shikhar|sikhar|khukuri|marlboro|tobacco/i;
    const pieces = (i) => i.counter || CIG.test(`${i.group} ${i.name}`) || (groupsOn ? groupsOn.includes(i.group) : /cake|pastr|ramen|brownie|muffin|croissant|donut|doughnut|cookie/i.test(`${i.group} ${i.name}`));
    catalogue().forEach((i) => i.prices.forEach((p) => { if (pieces(i) || st[p.key] !== undefined) all.push({ key: p.key, name: i.name + (p.label ? ` (${p.label})` : '') }); }));
    const counted = all.filter((x) => st[x.key] !== undefined);
    return `<div class="setup"><div class="box"><h2>Counted items</h2>
      <details class="hint"><summary aria-label="What is this?">i</summary><p>Type how many are left of things you count, like cake slices. Every bill and every website or app order takes them off. At 0 the website and the app show it as sold out by themselves. Only things that come in pieces can be counted (cakes, pastries, ramen); coffee and other drinks are never counted. When one runs low, the staff phones get a notice.</p></details>
      ${counted.length ? `<table class="stock"><tbody>${counted.map((x) => `<tr><td>${esc(x.name)}</td><td style="width:110px"><input type="number" min="0" step="1" inputmode="numeric" data-stock="${esc(x.key)}" value="${st[x.key]}" aria-label="Left"></td><td><button type="button" class="quiet danger" data-unstock="${esc(x.key)}" aria-label="Stop counting">✕</button></td></tr>`).join('')}</tbody></table>` : '<p class="soft">Nothing is counted yet.</p>'}
      <form id="stock-form" class="typed" style="grid-template-columns:1fr 110px auto"><select name="key" required><option value="">Count another item…</option>${all.filter((x) => st[x.key] === undefined).map((x) => `<option value="${esc(x.key)}">${esc(x.name)}</option>`).join('')}</select><input name="left" type="number" min="0" step="1" inputmode="numeric" placeholder="How many" required><button type="submit">Add</button></form>
    </div></div>`;
  }

  /* ---------- Set-up (owner) ---------- */
  function setupView() {
    const s = S.setup;
    const today = BS.todayAD();
    const show = s.show || {};
    return `<div class="setup">
      <form class="box" id="setup-form">
        <details class="fold" open><summary>Bill paper</summary>
        <details class="hint"><summary aria-label="What is this?">i</summary><p>Everything on the paper is set here. The logo is always printed. After a change, press "Save the set-up", then "Print a test bill".</p></details>
        <div class="logo-set"><div class="slip logo-now">${S.logo ? `<img src="${S.logo.url}" alt="The logo as it prints">` : 'No logo'}</div>
          <div><label class="btn">Upload a logo<input type="file" id="logo-file" accept="image/png,image/jpeg,image/webp" hidden></label>
          ${s.logo ? '<button type="button" data-do="logo-own">Use the cafe\'s round mark again</button>' : ''}
          <details class="hint"><summary aria-label="What is this?">i</summary><p>A black picture on white works best. It is printed in black and white.</p></details></div></div>
        <input type="hidden" name="logo" value="${esc(s.logo || '')}">
        <div class="fields">
          <label>Words under the logo (part of the logo; empty = none)<input name="logoText" maxlength="30" value="${esc(s.logoText || '')}"></label>
          <label>Logo width in mm (15 to 60)<input name="logoWidth" type="number" min="15" max="60" step="1" value="${Math.round((Number(s.logoWidth) || 320) / 8)}"></label>
          <label class="wide">Extra big line under the logo (empty = none)<input name="name" maxlength="40" value="${esc(s.name || '')}"></label>
          <label class="wide">Address line (empty = not printed)<input name="address" maxlength="120" value="${esc(paperAddress())}"></label>
          <label class="wide">Phone (empty = not printed)<input name="phone" maxlength="60" value="${esc(paperPhone())}"></label>
          <label class="wide">More top lines (one per line, for example your PAN number)<textarea name="header" rows="3" maxlength="400">${esc(s.header)}</textarea></label>
          <label class="wide">Bottom lines (one per line)<textarea name="footer" rows="3" maxlength="400">${esc(s.footer)}</textarea></label>
          <label class="check"><input type="checkbox" name="miti"${show.miti !== false ? ' checked' : ''}> Print the Nepali date</label>
          <label class="check"><input type="checkbox" name="ad"${show.ad === true ? ' checked' : ''}> Also print the English date</label>
          <label class="check"><input type="checkbox" name="guestPhoto"${s.guestPhoto !== false ? ' checked' : ''}> Offer a guest photo under dine-in (table) bills</label>
          <label class="wide">Line printed under the guest photo<input name="thanks" maxlength="100" value="${esc(s.thanks || THANKS)}"></label>
          <label>Paper width<select name="paper"><option value="80"${s.paper === 80 ? ' selected' : ''}>80 mm (your ATPOS AT 402)</option><option value="58"${s.paper === 58 ? ' selected' : ''}>58 mm</option></select></label>
          <label>Letters per line (fewer = wider right edge)<input name="cols" type="number" min="24" max="48" step="1" value="${esc(s.cols)}"></label>
          <label>Empty space on the left (letters)<input name="margin" type="number" min="0" max="8" step="1" value="${esc(s.margin)}"></label>
        </div></details>
        <details class="fold"><summary>Payments and discounts</summary><div class="fields">
          <label>Ways to pay (separate with commas)<input name="payments" maxlength="200" value="${esc(s.payments.join(', '))}"></label>
          <label class="wide">Biggest discount staff may give, in % (more needs your password or your login)<input name="maxDiscount" type="number" min="0" max="100" step="any" value="${esc(s.maxDiscount)}"></label>
        </div></details>
        <details class="fold"><summary>Counter-only items</summary>
        <details class="hint"><summary aria-label="What is this?">i</summary><p>Website menu items are already in billing with their website prices, and a price changed on the website changes here within a minute. Add here what is not on the website: candles, party items and so on.</p></details>
        <table id="extra"><tbody>${(s.items || []).map(rowHtml).join('')}</tbody></table>
        <p style="margin:8px 0 14px"><button type="button" data-do="add-row">Add a line</button></p></details>
        <details class="fold"><summary>Tables and stock</summary><div class="fields"><label>How many tables the cafe has<input name="tables" type="number" min="1" max="60" step="1" value="${esc(s.tables || 5)}"></label><label>Low-stock notice at this many left<input name="lowStock" type="number" min="0" max="999" step="1" value="${esc(s.lowStock ?? 3)}"></label><label class="wide">Menu sections that are counted in Stock, with commas (empty = cakes, pastries and ramen by themselves)<input name="stockGroups" maxlength="400" value="${esc((s.stockGroups || []).join(', '))}" placeholder="${esc(groups().slice(0, 3).join(', '))}"></label></div>
        </details>
        <div class="actions"><button class="main" type="submit">Save the set-up</button><button type="button" data-do="test-print">Print a test bill</button></div>
      </form>
      ${ringHtml()}
      <form class="box" id="csv-form"><h2>Download bills for your accountant</h2>
        <div class="fields"><label>From<input type="date" name="from" value="${today}"></label><label>To<input type="date" name="to" value="${today}"></label></div>
        <p style="margin-top:10px"><button type="submit">Download (opens in Excel)</button></p>
      </form>
      <details class="box fold"><summary>Connecting the printer</summary>
        <ul class="help">
          <li><b>Phone app (Android, iPhone):</b> staff log in, open Billing, and the app prints by Bluetooth. On Android, pair the printer in the phone's Bluetooth settings first.</li>
          <li><b>Android phone or tablet in Chrome:</b> install the free "RawBT print service" app, choose the printer in it once, then use "Print (with the RawBT printer app)" here. It prints the logo reliably. "Print by Bluetooth" also works but can break on the logo.</li>
          <li><b>Computer with Bluetooth:</b> open this page in Chrome and choose "Print by Bluetooth".</li>
          <li><b>Computer with the USB cable:</b> choose "Print with this device's print window" and pick the receipt printer.</li>
          <li><b>iPhone in Safari:</b> Safari cannot use Bluetooth printers. Use the phone app instead.</li>
        </ul>
      </details>
    </div>`;
  }
  // Version 18: the login that rings first for a new website or app order (the cafe's own phone).
  /* ---------- version 21: phones and versions; a new app version goes to the test phones first ---------- */
  // Owner only (#phones). Every phone with the staff app: who is signed in, which phone and Android, which version,
  // and whether it updates by itself. A new version is offered only to the test phones until "Release to everyone".
  const whenSeen = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60e3); return m < 2 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} day${Math.round(m / 1440) === 1 ? '' : 's'} ago`; };
  function phonesView() {
    const d = S.vers;
    if (!d) return '<p class="box soft">Loading…</p>';
    const t = d.testing;
    const names = d.testers.map((id) => (d.logins.find((l) => l.id === id) || { name: id }).name);
    const onTest = t ? d.phones.filter((p) => p.tester && p.platform !== 'ios') : [];
    const head = t
      ? `<div class="box verbox test"><h2>Version ${esc(t.version)} is being tested</h2>
          <details class="hint"><summary aria-label="What is this?">i</summary><p>Only the test phones are offered it. Every other phone stays on version ${esc(d.released.version)} until you release it.</p></details>
          ${(t.notes || []).length ? `<ul class="help">${t.notes.slice(0, 6).map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
          <p><b>Test phones:</b> ${onTest.length ? onTest.map((p) => `${esc(p.login)}${p.phone ? ` (${esc(p.phone)})` : ''}: ${p.build >= t.build ? '<span class="okay">has it</span>' : `still on ${esc(p.version)}`}`).join(' · ') : 'no Android phone is signed in with a test login yet'}</p>
          <details class="hint"><summary aria-label="What is this?">i</summary><p>Try it on the test phone first: orders, billing, printing, typing in the chats. When it works:</p></details>
          <p><button type="button" class="main" data-do="ver-release">Release version ${esc(t.version)} to everyone</button></p>
          ${/^https:\/\//.test(t.url || '') ? `<details class="hint"><summary aria-label="What is this?">i</summary><p>To put the test version on another Android phone by hand, open this page in that phone's browser: <a href="${esc(t.url)}">download version ${esc(t.version)}</a>.</p></details>` : ''}</div>`
      : `<div class="box verbox"><h2>Everyone is offered version ${esc(d.released.version)}</h2><details class="hint"><summary aria-label="What is this?">i</summary><p>Nothing is being tested now. The next version goes to the test phones first and waits here for your "Release to everyone".</p></details></div>`;
    const why = (p) => (p.why === 'ask' ? 'Android asked for a tap on this phone' : /^failed/.test(p.why || '') ? `Android refused: ${p.why.slice(7).trim()}` : p.why || '');
    const rows = d.phones.map((p) => {
      const role = p.role === 'owner' ? 'Owner' : p.role === 'driver' ? 'Rider' : 'Staff';
      const phone = p.platform === 'ios' ? `iPhone${p.os ? `, iOS ${p.os}` : ''}` : p.phone ? `${p.phone}${p.os ? `, Android ${p.os}` : ''}` : 'Android phone (the model shows once it has version 1.15)';
      const upd = p.platform === 'ios' ? 'updates through TestFlight' : p.auto === 'yes' ? 'updates by itself' : p.auto === 'no' ? `asks for one tap to update${why(p) ? ` (${why(p)})` : ''}` : '';
      return `<div class="ph"><div class="ph-top"><b>${esc(p.login)}</b><span class="ver${p.behind ? ' old' : ''}">${esc(p.version)}</span></div>
        <div class="ph-sub">${role}${p.tester ? ' · test' : ''} · ${esc(phone)} · ${p.openNow ? '<b class="okay">open now</b>' : esc(whenSeen(p.at))}</div>${p.behind || upd ? `<details class="hint"><summary aria-label="More">i</summary><p>${p.behind ? `Older than version ${esc(d.released.version)}. ` : ''}${esc(upd)}</p></details>` : ''}</div>`;
    }).join('');
    return `<div class="money">${head}
      <div class="box"><h2>Phones and versions</h2>
        <details class="hint"><summary aria-label="What is this?">i</summary><p>Who uses which version of the staff app. Every phone that is signed in, the last one opened first.</p></details>
        ${d.phones.length ? `<div class="phs">${rows}</div>` : '<p class="soft">No phone has signed in yet.</p>'}</div>
      <form class="box" id="tester-form" onsubmit="return false"><h2>Test phones</h2>
        <details class="hint"><summary aria-label="What is this?">i</summary><p>The logins that get a new version first. Choose the login of the phone you test on (the cafe phone). Now: <b>${esc(names.join(', ') || 'nobody')}</b>.</p></details>
        <div class="fields">${d.logins.map((l) => `<label class="check"><input type="checkbox" name="t" value="${esc(l.id)}"${d.testers.includes(l.id) ? ' checked' : ''}> ${esc(l.name)}${l.role === 'driver' ? ' (rider)' : ''}</label>`).join('')}</div>
        <p style="margin-top:10px"><button type="button" class="main" data-do="ver-testers">Save the test phones</button> <button type="button" data-do="ver-reload">Look again</button></p></form></div>`;
  }
  async function versDo(what) {
    try {
      if (what === 'ver-release') {
        const t = S.vers && S.vers.testing; if (!t) return;
        const v = await ask({ title: `Release version ${t.version} to everyone?`, text: 'Every staff and rider phone is offered it now. This cannot be taken back: a phone cannot go to an older version.', options: ['Yes, release it'] });
        if (v !== 'Yes, release it') return;
        await api('POST', '/api/admin/team/release', { build: t.build });
        toast(`Version ${t.version} is released to everyone.`);
      } else if (what === 'ver-testers') {
        const ids = [...document.querySelectorAll('#tester-form input[name=t]:checked')].map((i) => i.value);
        await api('PUT', '/api/admin/team/testers', { ids });
        toast('Test phones saved.');
      }
      S.vers = await api('GET', '/api/admin/team/versions');
      if (S.tab === 'phones') $('view').innerHTML = phonesView();
    } catch (e) { toast(e.message, true); }
  }
  // Build of 9 Dec 2026: what the push service answered the last time this phone was rung.
  function ringCell(p) {
    const l = p.lastRing;
    if (!l) return '<small class="soft">not rung since the server started</small>';
    return l.ok ? `<span class="okay">Delivered to ${p.platform === 'ios' ? 'Apple' : 'Google'}</span><br><small>${esc(dayTime(l.at))}</small>` : `<b class="bad">Failed</b><br><small>${esc(l.err || '')} · ${esc(dayTime(l.at))}</small>`;
  }
  function ringHtml() {
    const r = S.ring; if (!r) return '';
    return `<form class="box" id="ring-form" onsubmit="return false"><h2>Which phone rings first for online orders</h2>
      <details class="hint"><summary aria-label="What is this?">i</summary><p>Choose the login that is signed in on the cafe phone. A new website or app order rings only that login first. If nobody acknowledges it in the waiting time, every other staff phone rings too. If that login is off duty or not signed in anywhere, every phone rings at once.</p></details>
      <div class="fields"><label class="wide">Rings first<select name="staffId"><option value="">Nobody: every phone rings at once</option>${r.logins.map((l) => `<option value="${esc(l.id)}"${l.id === r.staffId ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
        <label>The other phones wait (seconds)<input name="sec" type="number" min="15" max="600" step="5" value="${esc(r.sec)}"></label>
        <label class="check"><input type="checkbox" name="driver"${r.driver ? ' checked' : ''}> The rider's phone waits too</label></div>
      ${r.staffId ? `<p class="help">${r.ringing ? 'That login is signed in on a phone and on duty: it rings first now.' : '<b>That login is not signed in on any phone, or is off duty: every phone rings at once until it is.</b>'}</p>` : ''}
      <p style="margin-top:10px"><button type="button" class="main" data-do="ring-save">Save</button></p>
      <p style="margin-top:14px"><button type="button" data-do="open-phones">Phones and versions ›</button></p>
      <h2 style="margin-top:16px">Phones that can ring</h2>
      <details class="hint"><summary aria-label="What is this?">i</summary><p>Every phone that is signed in to the staff app and allowed to show notifications. A phone that is missing here cannot ring while the app is closed: open the app on it, allow notifications, and look again. The rider's phone, when it waits too, is rung once the order is received or after the wait.</p></details>
      ${(r.phones || []).length ? `<table class="tot-days deps"><tr><th>Login</th><th>Phone</th><th>On duty</th><th>Last ring</th></tr>${r.phones.map((p) => `<tr><td><b>${esc(p.login)}</b>${p.staffId === r.staffId ? '<br><small>rings first</small>' : ''}${p.kind === 'driver' ? '<br><small>rider</small>' : ''}<br><small>signed in ${esc(dayTime(p.at))}</small></td><td>${p.platform === 'ios' ? 'iPhone' : 'Android'}<br><small>${esc(p.app)}${p.tone ? ` · ringtone: ${esc(p.tone)}` : ''}</small></td><td>${p.onDuty ? 'Yes' : '<b class="bad">Off duty: silent</b>'}${p.openNow ? '<br><small>app open now</small>' : ''}</td><td>${ringCell(p)}<br><button type="button" class="quiet" data-do="ring-test" data-id="${esc(p.id || '')}">Test ring</button></td></tr>`).join('')}</table>` : '<p class="soft">No phone has registered for notifications yet.</p>'}
      <h2 style="margin-top:16px">Working hours and sound</h2><details class="hint"><summary aria-label="What is this?">i</summary><p>On duty by the clock: staff and rider phones are on duty by themselves from opening to closing time and cannot switch off; they go off after closing. Ring on silent too: orders ring on the alarm volume, also when a phone is on silent.</p></details>
      <label class="check"><input type="checkbox" data-ring-opt="autoHours"${S.setup && S.setup.autoHours === false ? '' : ' checked'}> On duty by the clock</label>
      <label class="check"><input type="checkbox" data-ring-opt="loudAll"${S.setup && S.setup.loudAll === false ? '' : ' checked'}> Ring on silent too</label>
      <h2 style="margin-top:16px">Fonepay</h2><details class="hint"><summary aria-label="What is this?">i</summary><p>On: choosing Fonepay shows a QR made for the bill's total, and the bill saves itself once Fonepay confirms the money (also the rider's QR at the door). Off: the printed Fonepay QR, as before. If Fonepay does not answer, the printed QR shows by itself.</p></details>
      <label class="check"><input type="checkbox" data-ring-opt="fonepayQr"${S.setup && S.setup.fonepayQr === true ? ' checked' : ''}> Fonepay QR with the amount</label></form>`;
  }
  const rowHtml = (it) => `<tr><td><input data-c="name" maxlength="80" placeholder="Name" value="${esc(it.name || '')}"></td><td><input data-c="group" maxlength="40" placeholder="Group" value="${esc(it.group || '')}"></td><td style="width:96px"><input data-c="price" type="number" min="0" step="any" placeholder="Price" value="${esc(it.price ?? '')}"><input data-c="id" type="hidden" value="${esc(it.id || '')}"></td><td><button type="button" class="quiet danger" data-do="del-row" aria-label="Remove this line">✕</button></td></tr>`;

  /* ---------- what goes on the paper ----------
   * Every paper (bill, order, day report) is a list of rows; the same rows make the on-screen copy and the
   * printer commands, so both always say the same thing.
   * Rows: ['logo'] ['title', text] ['c', text] ['b', text] ['rule'] ['two', left, right] ['big', left, right] ['text', text] */
  function cafe() {
    const b = (S.content && S.content.brand) || {};
    return { name: (b.name || 'Pick Me Cafe').toUpperCase(), address: b.address || '', phone: b.phone || '' };
  }
  const lines = (s) => String(s || '').split(/\r?\n/).map((v) => v.trim()).filter(Boolean);
  function dates(iso) {
    const ad = nepalDay(iso);
    let bs = '';
    try { const v = BS.toBS(ad); if (v) bs = `${v.y}-${String(v.m).padStart(2, '0')}-${String(v.d).padStart(2, '0')} BS`; } catch (e) { /* no BS date */ }
    return { ad, bs, time: timeOf(iso) };
  }
  // The address and phone on the paper: what the owner typed in Set-up, else the website's (without the country).
  const paperAddress = () => (S.setup.address !== undefined ? S.setup.address : cafe().address.replace(/,?\s*Nepal\.?$/i, ''));
  const paperPhone = () => (S.setup.phone !== undefined ? S.setup.phone : cafe().phone);
  function head(rows) {
    rows.push(['logo']);
    if (S.setup.name) rows.push(['title', S.setup.name]);
    if (paperAddress()) rows.push(['c', paperAddress()]);
    if (paperPhone()) rows.push(['c', 'Phone ' + paperPhone()]);
    lines(S.setup.header).forEach((l) => rows.push(['c', l]));
  }
  // The date rows: Nepali date (Miti) by default; the English date only if switched on in Set-up.
  function dateRows(rows, iso) {
    const d = dates(iso); const show = S.setup.show || {};
    const ad = show.ad === true || show.miti === false || !d.bs;
    if (show.miti !== false && d.bs) rows.push(['two', 'Date', `${d.bs.replace(' BS', '')} ${d.time}`]);
    if (ad) rows.push(['two', show.miti !== false && d.bs ? 'Date (AD)' : 'Date', `${d.ad} ${d.time}`]);
  }
  function billRows(b, copy) {
    const rows = [];
    head(rows);
    if (b.cancelled) rows.push(['b', '*** CANCELLED BILL ***']);
    rows.push(['rule'], ['two', 'Bill no', b.no]);
    dateRows(rows, b.at);
    if (b.table) rows.push(['two', 'Table', b.table]);
    if (b.customer.name) rows.push(['two', 'Customer', b.customer.name]);
    if (b.customer.pan) rows.push(['two', 'Customer PAN', b.customer.pan]);
    if (b.customer.phone) rows.push(['two', 'Phone', b.customer.phone]);
    if (b.delivery) rows.push(['two', 'Type', 'Delivery'], ...(b.delivery.address ? [['text', 'Address: ' + b.delivery.address]] : []));
    else if (b.payWhen && b.payWhen !== 'counter') rows.push(['two', 'Type', b.payWhen === 'delivery' ? 'Delivery' : 'Pickup'], ...(b.address ? [['text', 'Address: ' + b.address]] : []));
    rows.push(['rule']);
    b.lines.forEach((l) => { rows.push(['text', l.name + (l.label ? ` (${l.label})` : '')]); if (l.note) rows.push(['text', `  (${l.note})`]); rows.push(['two', `  ${l.qty} x ${l.price}`, money(l.price * l.qty).toFixed(2)]); });
    rows.push(['rule'], ['two', 'Subtotal', b.subtotal.toFixed(2)]);
    if (b.discount.amount) rows.push(['two', 'Discount' + (b.discount.kind === 'percent' ? ` ${b.discount.value}%` : ''), '-' + b.discount.amount.toFixed(2)]);
    if (b.points && b.points.used) rows.push(['two', `Points used (${b.points.used})`, '-' + Number(b.points.value).toFixed(2)]);
    if (b.delivery && b.delivery.fee) rows.push(['two', 'Delivery fee', Number(b.delivery.fee).toFixed(2)]);
    if (b.unpaid) {
      // Version 17: printed now, paid at the door or at pickup.
      rows.push(['big', 'TO PAY Rs', b.total.toFixed(2)], ['c', b.payWhen === 'delivery' ? 'Payment on delivery (cash or QR)' : b.payWhen === 'counter' ? 'Please pay at the counter (cash or QR)' : 'Payment at pickup']);
    } else {
      rows.push(['big', 'TOTAL Rs', b.total.toFixed(2)], ['two', 'Paid by', b.payment]);
      if (b.paidAt && b.payWhen && b.payWhen !== 'counter') { rows.push(['two', 'Paid', b.payWhen === 'delivery' && b.paidVia === 'rider' ? 'at the door' : 'at the counter']); }
    }
    if (b.received) rows.push(['two', 'Received', b.received.toFixed(2)], ['two', 'Change', b.change.toFixed(2)]);
    if (b.points && b.points.earned) rows.push(['two', 'Pick Me points earned', String(b.points.earned)]);
    if (b.note) rows.push(['rule'], ['text', b.note]);
    rows.push(['rule']);
    lines(S.setup.footer).forEach((l) => rows.push(['c', l]));
    if (copy) rows.push(['c', '(Copy)']);
    return rows;
  }
  function orderRows(o) {
    const rows = [];
    head(rows);
    rows.push(['b', 'ORDER'], ['rule'], ['two', 'Order', o.id]);
    dateRows(rows, o.createdAt);
    rows.push(['two', 'Type', (TYPE[o.type] || o.type) + (o.tableNo ? `, table ${o.tableNo}` : '')]);
    if (o.name) rows.push(['two', 'Customer', o.name]);
    if (o.phone) rows.push(['two', 'Phone', o.phone]);
    if (o.address) rows.push(['text', 'Address: ' + o.address]);
    rows.push(['rule']);
    o.lines.forEach((l) => { rows.push(['text', l.name + (l.label ? ` (${l.label})` : '') + (l.extras && l.extras.length ? ` + ${l.extras.join(', ')}` : '')], ['two', `  ${l.qty} x ${l.price}`, money(l.price * l.qty).toFixed(2)]); });
    rows.push(['rule']);
    if (o.deliveryFee) rows.push(['two', 'Delivery', Number(o.deliveryFee).toFixed(2)]);
    if (o.referral && Number(o.referral.welcome) > 0) rows.push(['two', "Friend's welcome", '-' + Number(o.referral.welcome).toFixed(2)]);
    if (o.points && Number(o.points.used) > 0) rows.push(['two', 'Points used', '-' + Number(o.points.value || o.points.used).toFixed(2)]);
    rows.push(['big', 'TOTAL Rs', Number(o.total).toFixed(2)], ['two', 'Payment', o.paid ? 'Paid' : 'Not paid yet']);
    if (o.cakeMessage) rows.push(['text', 'On the cake: ' + o.cakeMessage]);
    if (o.notes) rows.push(['text', 'Notes: ' + o.notes]);
    rows.push(['rule']);
    return rows;
  }
  function reportRows(d) {
    const s = d.summary; const rows = [];
    head(rows);
    const day = dates(d.date + 'T12:00:00+05:45');
    rows.push(['b', "DAY'S REPORT"], ['rule'], ['two', 'Day', (S.setup.show || {}).miti !== false && day.bs ? day.bs.replace(' BS', '') : d.date], ['two', 'Printed', `${dates(new Date().toISOString()).time}`]);
    if (s.first) rows.push(['two', 'Bills', `${s.first} to ${s.last}`]);
    rows.push(['two', 'Number of bills', String(s.count)], ['rule']);
    Object.entries(s.byPayment).forEach(([k, v]) => rows.push(['two', k, Number(v).toFixed(2)]));
    rows.push(['big', 'TOTAL Rs', Number(s.total).toFixed(2)], ['rule'], ['two', 'Discounts given', Number(s.discount).toFixed(2)]);
    if (s.pointsUsed) rows.push(['two', 'Points used', String(s.pointsUsed)]);
    rows.push(['two', 'Cancelled bills', `${s.cancelled} (${Number(s.cancelledTotal || 0).toFixed(2)})`], ['rule'], ['text', 'Cash counted: ____________'], ['text', ''], ['text', 'Signed: ____________'], ['rule']);
    return rows;
  }
  function rowsHtml(rows) {
    const two = (l, r, cls) => `<div class="two${cls ? ' ' + cls : ''}"><span>${esc(l)}</span><span>${esc(r)}</span></div>`;
    return `<div class="rc">${rows.map((r) => ({
      logo: S.logo ? `<img src="${S.logo.url}" alt="Logo" style="width:${Math.round(S.logo.wb * 8 / 576 * 72)}mm;max-width:100%">` : '', title: `<h3>${esc(r[1])}</h3>`, c: `<p class="c">${esc(r[1])}</p>`, b: `<p class="c"><b>${esc(r[1])}</b></p>`,
      photo: S.guest ? `<img class="guest" src="${S.guest.url}" alt="Guest photo">` : '', rule: '<hr>', two: two(r[1], r[2]), big: two(r[1], r[2], 'big'), text: `<p>${esc(r[1]) || '&nbsp;'}</p>`,
    }[r[0]])).join('')}</div>`;
  }
  // The logo as printer dots (black and white). By default the cafe's round mark with the words from Set-up drawn
  // under it; an uploaded logo is used whole, with the words under it if any are set.
  const MARK_PART = 690 / 1048; // the round mark is the top part of /img/print-logo.png (the rest is the old wordmark)
  function loadLogo() {
    return new Promise((resolve) => {
      const own = !S.setup.logo;
      const img = new Image();
      img.onload = () => {
        try {
          const w = Math.max(120, Math.min(480, Math.round((Number(S.setup.logoWidth) || 320) / 8) * 8));
          const words = String(S.setup.logoText || '').trim();
          const srcH = own ? Math.round(img.height * MARK_PART) : img.height;
          const pw = own ? Math.round(w * 0.6) : w;               // the round mark is narrower than the words
          const ph = Math.round(srcH * pw / img.width);
          const c = document.createElement('canvas');
          const g = c.getContext('2d');
          let size = 0;
          if (words) { // letters spread out, fitted to the width
            g.font = '600 100px Georgia, "Times New Roman", serif';
            const spaced = words.split('').join('\u200A');
            size = Math.min(64, Math.floor(100 * (w - 4) / g.measureText(spaced).width));
          }
          const h = ph + (words ? Math.round(size * 1.5) : 0);
          c.width = w; c.height = h;
          g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
          g.drawImage(img, 0, 0, img.width, srcH, Math.round((w - pw) / 2), 0, pw, ph);
          if (words) { g.fillStyle = '#000'; g.font = `600 ${size}px Georgia, "Times New Roman", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(words.split('').join('\u200A'), w / 2, ph + Math.round(size * 0.8)); }
          const px = g.getImageData(0, 0, w, h).data; const wb = w / 8; const bits = new Uint8Array(wb * h);
          for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const i = (y * w + x) * 4; if (px[i + 3] > 80 && (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) < 150) bits[y * wb + (x >> 3)] |= 0x80 >> (x & 7); }
          S.logo = { wb, h, bits, url: c.toDataURL('image/png') };
        } catch (e) { S.logo = null; }
        resolve();
      };
      img.onerror = () => { S.logo = null; resolve(); };
      img.src = S.setup.logo || '/img/print-logo.png';
    });
  }
  // The rows as printer commands (ESC/POS).
  function rowsBytes(rows) {
    const full = S.setup.paper === 58 ? 32 : 48;
    const margin = Math.min(Number(S.setup.margin) || 0, 8);
    const W = Math.max(24, Math.min(Number(S.setup.cols) || 44, full - margin));
    const out = [];
    const put = (...a) => a.forEach((v) => out.push(v));
    const text = (s) => { for (const ch of String(s).replace(/½/g, '1/2').normalize('NFKD').replace(/[̀-ͯ]/g, '')) { const c = ch.charCodeAt(0); out.push(c >= 32 && c < 127 ? c : 63); } };
    const pad = ' '.repeat(margin);
    const line = (s) => { text(pad + (s || '')); put(10); };
    const centre = (s, width) => { s = String(s); const w = width || W; const gap = Math.max(0, Math.floor((w - s.length) / 2)); return ' '.repeat(gap) + s; };
    const wrap = (s, w) => { const res = []; let cur = ''; String(s).split(/\s+/).forEach((word) => { while (word.length > w) { if (cur) { res.push(cur); cur = ''; } res.push(word.slice(0, w)); word = word.slice(w); } if ((cur + ' ' + word).trim().length > w) { res.push(cur); cur = word; } else cur = (cur + ' ' + word).trim(); }); if (cur) res.push(cur); return res.length ? res : ['']; };
    const two = (l, r, w) => { l = String(l); r = String(r); const gap = w - l.length - r.length; if (gap < 1) { const parts = wrap(l, w); return [...parts, ' '.repeat(Math.max(0, w - r.length)) + r]; } return [l + ' '.repeat(gap) + r]; };
    put(27, 64, 27, 97, 0);
    rows.forEach((r) => {
      if (r[0] === 'logo' || r[0] === 'photo') {
        const pic = r[0] === 'logo' ? S.logo : S.guest;
        if (!pic) return;
        // The picture goes in short strips, centred by the printer. Short strips let the printer print while the
        // rest is still arriving, so a slow Bluetooth link cannot overflow it (that printed rubbish on 27 Nov 2026).
        const wb = pic.wb;
        put(27, 97, 1);
        for (let y0 = 0; y0 < pic.h; y0 += 24) {
          const n = Math.min(24, pic.h - y0);
          put(29, 118, 48, 0, wb & 255, wb >> 8, n & 255, n >> 8);
          for (let i = y0 * wb; i < (y0 + n) * wb; i += 1) out.push(pic.bits[i]);
        }
        // The logo gets an empty line after it; under the guest photo the thank-you line follows at once (owner, 30 Nov 2026).
        if (r[0] === 'logo') put(27, 97, 0, 10); else put(27, 97, 0);
      } else if (r[0] === 'title') { put(27, 69, 1, 29, 33, 17); wrap(r[1], Math.floor(W / 2)).forEach((l) => { text(' '.repeat(Math.floor(margin / 2)) + centre(l, Math.floor(W / 2))); put(10); }); put(29, 33, 0, 27, 69, 0); }
      else if (r[0] === 'c') wrap(r[1], W).forEach((l) => line(centre(l)));
      else if (r[0] === 'b') { put(27, 69, 1); wrap(r[1], W).forEach((l) => line(centre(l))); put(27, 69, 0); }
      else if (r[0] === 'rule') line('-'.repeat(W));
      else if (r[0] === 'two') two(r[1], r[2], W).forEach(line);
      else if (r[0] === 'big') { put(27, 69, 1, 29, 33, 1); two(r[1], r[2], W).forEach(line); put(29, 33, 0, 27, 69, 0); }
      else wrap(r[1], W).forEach(line);
    });
    put(10, 10, 10, 10, 29, 86, 66, 0); // feed and cut
    return new Uint8Array(out);
  }
  const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 1) s += String.fromCharCode(bytes[i]); return btoa(s); };

  /* ---------- printing ---------- */
  // Bluetooth printers of this kind (ESC/POS over Bluetooth LE) use one of these services.
  const BLE_SERVICES = ['000018f0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '49535343-fe7d-4ae5-8fa9-9fafd205e455', '0000ff00-0000-1000-8000-00805f9b34fb', '0000fff0-0000-1000-8000-00805f9b34fb', '0000ae30-0000-1000-8000-00805f9b34fb', '0000ffe0-0000-1000-8000-00805f9b34fb'];
  const BT = { device: null, ch: null };
  async function btChannel() {
    if (BT.ch && BT.device && BT.device.gatt.connected) return BT.ch;
    if (!BT.device) BT.device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: BLE_SERVICES });
    const server = await BT.device.gatt.connect();
    for (const id of BLE_SERVICES) {
      let service;
      try { service = await server.getPrimaryService(id); } catch (e) { continue; }
      const chars = await service.getCharacteristics();
      const ch = chars.find((c) => c.properties.writeWithoutResponse) || chars.find((c) => c.properties.write);
      if (ch) { BT.ch = ch; return ch; }
    }
    BT.device = null;
    throw new Error('That device did not accept a bill. Choose the receipt printer from the list.');
  }
  async function printBluetooth(bytes) {
    const ch = await btChannel();
    // Small pieces with pauses, so the printer drops nothing; a piece that fails is tried again.
    let fast = ch.properties.writeWithoutResponse;
    let sent = 0;
    for (let i = 0; i < bytes.length; i += 100) {
      const part = bytes.slice(i, i + 100);
      let ok = false; let last = null;
      for (let attempt = 0; attempt < 6 && !ok; attempt += 1) {
        try { if (fast) await ch.writeValueWithoutResponse(part); else await ch.writeValueWithResponse(part); ok = true; } catch (e) {
          last = e;
          if (attempt === 3 && ch.properties.write && ch.properties.writeWithoutResponse) fast = !fast;
          await new Promise((r) => setTimeout(r, 200));
        }
      }
      if (!ok) { BT.ch = null; throw new Error(`The printer stopped part way. Switch it off and on, then print again. (${String((last && last.message) || '').slice(0, 100)})`); }
      sent += 100;
      await new Promise((r) => setTimeout(r, fast ? 35 : 5));
      if (sent >= 1000) { sent = 0; await new Promise((r) => setTimeout(r, 150)); }
    }
  }
  function printWindow(rows) {
    document.body.classList.toggle('paper58', S.setup.paper === 58);
    $('paper').innerHTML = rowsHtml(rows);
    const img = $('paper').querySelector('img');
    const go = () => window.print();
    if (img && !img.complete) { img.onload = go; img.onerror = go; } else go();
  }
  async function print(rows, how, label) {
    try {
      if (how === 'app') { toApp({ type: 'print', data: b64(rowsBytes(rows)), no: label || '', copies: Math.max(1, Math.min(3, Number(PREF.copies) || 1)) }); }
      else if (how === 'bt') { await printBluetooth(rowsBytes(rows)); toast('Sent to the printer.'); }
      else if (how === 'rawbt') { window.location.href = 'rawbt:base64,' + b64(rowsBytes(rows)); }
      else printWindow(rows);
    } catch (e) {
      if (e && e.name === 'NotFoundError') return; // the printer list was closed
      toast(e.message || 'Could not print. Check that the printer is on and close by.', true);
    }
  }
  // Shows a paper on the screen with the ways to print it. printNow sends it straight to the printer when one is known.
  // guestOk (a fresh dine-in table bill): the sheet offers "Guest photo" and waits for the staff to press Print.
  const THANKS = 'Thank you for giving us an opportunity to serve you!';
  const guestOffer = (o) => Boolean(!NO_PRINT && o && o.guestOk && o.bill && o.bill.table && S.setup.guestPhoto !== false);
  // The rows to print: the bill, and under it the guest photo and the thank-you line when a photo was chosen.
  const paperRows = () => { const o = S.open; return o.guestOk && S.guest ? [...o.rows, ['text', ''], ['photo'], ['c', S.setup.thanks || THANKS]] : o.rows; };
  function openPaper(rows, { label, done, printNow, bill, guestOk, keepGuest, cancelId } = {}) {
    if (!keepGuest) S.guest = null;
    S.open = { rows, label, done, bill, guestOk: Boolean(guestOk), printNow, cancelId: cancelId || '' };
    paintPaper();
    const o = S.open;
    if (printNow && PREF.autoPrint !== false && !NO_PRINT && !guestOffer(o) && (IN_APP || (navigator.bluetooth && BT.device))) print(rows, IN_APP ? 'app' : 'bt', label);
  }
  function paintPaper() {
    const { label, done, bill } = S.open;
    const android = /Android/i.test(navigator.userAgent);
    const hasBt = Boolean(navigator.bluetooth);
    const offer = guestOffer(S.open);
    $('sheet').innerHTML = `<div><div class="slip">${rowsHtml(paperRows())}</div>
      ${offer ? `<div class="guestbox"><p><b>Guest photo</b> <span class="soft">(optional)</span></p><p class="soft">A photo of the guests is printed under the bill with a thank-you line. It is not saved anywhere.</p>
        <input type="file" id="guest-file" accept="image/*" hidden>
        <button type="button" data-do="guest-pick">${S.guest ? 'Choose another photo' : 'Choose a photo from the gallery'}</button>${S.guest ? '<button type="button" data-do="guest-clear">No photo</button>' : ''}</div>` : ''}
      <div class="btns">
      ${NO_PRINT ? '<p class="soft">An iPhone cannot print on the receipt printer. Print this bill from an Android phone (Bills, then the bill, then Print), or send it by WhatsApp.</p>' : ''}
      ${IN_APP && !NO_PRINT ? '<button type="button" class="main" data-print="app">Print</button>' : ''}
      ${!IN_APP && android ? '<button type="button" class="main" data-print="rawbt">Print (with the RawBT printer app)</button>' : ''}
      ${!IN_APP && hasBt ? `<button type="button"${android ? '' : ' class="main"'} data-print="bt">Print by Bluetooth${android ? ' (the logo can fail)' : ''}</button>` : ''}
      ${!IN_APP ? `<button type="button"${hasBt || android ? '' : ' class="main"'} data-print="win">Print with this device's print window</button>` : ''}
      ${bill ? `<button type="button"${NO_PRINT ? ' class="main"' : ''} data-do="wa">${NO_PRINT ? 'Send by WhatsApp' : 'Send by WhatsApp instead'}</button>` : ''}
      ${S.open.cancelId ? `<button type="button" class="quiet danger" data-cancel="${esc(S.open.cancelId)}">Cancel this bill</button>` : ''}
      <button type="button" data-do="close-sheet">${done || 'Close'}</button></div></div>`;
    $('sheet').hidden = false;
    if (offer && S.guest) { // show the photo at the bottom of the slip (again once the picture has loaded)
      const sl = $('sheet').querySelector('.slip'); const im = sl && sl.querySelector('img.guest');
      if (sl) { sl.scrollTop = sl.scrollHeight; if (im) im.onload = () => { sl.scrollTop = sl.scrollHeight; }; }
    }
  }
  // A guest's photo as printer dots: cropped to the middle, made lighter, then dithered (Floyd-Steinberg) because the
  // printer can only print black dots. Everything stays on this phone; nothing is uploaded.
  async function guestDots(file) {
    if (file.size > 25 * 1024 * 1024) throw new Error('That picture is too big. Choose a smaller photo.');
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('That picture could not be opened. Choose a normal JPG or PNG photo.')); i.src = url; });
      const W = S.setup.paper === 58 ? 256 : 384;
      const ar = img.naturalWidth / img.naturalHeight;
      const H = Math.max(96, Math.min(Math.round(W * 1.25), Math.round(W / ar)));
      const want = W / H;
      let sw = img.naturalWidth; let sh = img.naturalHeight; let sx = 0; let sy = 0;
      if (ar > want) { sw = Math.round(sh * want); sx = Math.round((img.naturalWidth - sw) / 2); } else { sh = Math.round(sw / want); sy = Math.round((img.naturalHeight - sh) * 0.35); }
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
      const px = g.getImageData(0, 0, W, H); const d = px.data;
      const gray = new Float32Array(W * H); const hist = new Uint32Array(256);
      for (let i = 0; i < W * H; i += 1) { const v = Math.round(d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11); gray[i] = v; hist[v] += 1; }
      // Stretch the light and dark ends so a dull photo still has contrast, and lighten it a little (paper prints dark).
      let lo = 0; let hi = 255; let n = 0;
      for (let v = 0; v < 256; v += 1) { n += hist[v]; if (n > W * H * 0.02) { lo = v; break; } }
      n = 0; for (let v = 255; v >= 0; v -= 1) { n += hist[v]; if (n > W * H * 0.02) { hi = v; break; } }
      if (hi - lo < 40) { lo = 0; hi = 255; }
      for (let i = 0; i < W * H; i += 1) gray[i] = 255 * Math.pow(Math.max(0, Math.min(1, (gray[i] - lo) / (hi - lo))), 0.8);
      const wb = W / 8; const bits = new Uint8Array(wb * H);
      for (let y = 0; y < H; y += 1) {
        for (let x = 0; x < W; x += 1) {
          const i = y * W + x; const old = gray[i]; const neu = old < 128 ? 0 : 255; const err = old - neu;
          if (neu === 0) bits[y * wb + (x >> 3)] |= 0x80 >> (x & 7);
          const o = neu === 0 ? 0 : 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = o; d[i * 4 + 3] = 255;
          if (x + 1 < W) gray[i + 1] += err * 7 / 16;
          if (y + 1 < H) { if (x > 0) gray[i + W - 1] += err * 3 / 16; gray[i + W] += err * 5 / 16; if (x + 1 < W) gray[i + W + 1] += err * 1 / 16; }
        }
      }
      g.putImageData(px, 0, 0);
      return { wb, h: H, bits, url: c.toDataURL('image/png') };
    } finally { URL.revokeObjectURL(url); }
  }
  // Asks for the owner's password (a discount above the staff limit).
  function askOwner(message, body) {
    S.ownerBody = body;
    return new Promise((resolve) => {
      $('sheet').innerHTML = `<div><form id="owner-form" class="btns"><h2 style="font-size:1.05rem">Owner's password</h2><p class="soft">${esc(message)}</p><input name="pw" type="password" autocomplete="off" required aria-label="Owner's password"><button type="button" data-do="owner-ask">Ask the owner on her phone</button><p class="soft" id="owner-wait" hidden></p><button class="main" type="submit">Allow this discount</button><button type="button" data-do="owner-no">Cancel</button></form></div>`;
      $('sheet').hidden = false;
      S.ownerDone = (v) => { $('sheet').hidden = true; S.ownerDone = null; resolve(v); };
      setTimeout(() => { const i = document.querySelector('#owner-form input'); if (i) i.focus(); }, 50);
    });
  }

  /* ---------- drawing and events ---------- */
  async function show(tab) {
    S.tab = tab;
    document.body.classList.toggle('ordering', tab === 'new');
    if (tab !== 'new') { S.cartOpen = false; document.body.classList.remove('cart-open'); }
    document.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x.dataset.tab === tab));
    // On a phone the tabs are one row that slides sideways: the chosen one is brought into view.
    const onTab = document.querySelector('#tabs button.on'); if (onTab && onTab.scrollIntoView) { try { onTab.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) { /* older web view */ } }
    const v = $('view');
    if (tab === 'new') { v.innerHTML = newView(); paintItems(); paintCart(); paintDock(); paintPicker(); }
    else if (tab === 'orders') { v.innerHTML = ordersView(); }
    else if (tab === 'bills') { v.innerHTML = billsView(); try { await Promise.all([loadCash(), loadBills(S.bills && S.bills.date), loadTotals(S.range || 'today', (S.totals || {}).from, (S.totals || {}).to)]); if (S.tab === 'bills') v.innerHTML = billsView(); } catch (e) { toast(e.message, true); } }
    else if (tab === 'cash') { v.innerHTML = cashView(); try { await loadMoney(); if (S.tab === 'cash') v.innerHTML = cashView(); } catch (e) { toast(e.message, true); } }
    else if (tab === 'stock') { v.innerHTML = stockView(); if (S.stockPart === 'supplies' || !S.sup) { await loadSup(); if (S.tab === 'stock' && $('sheet').hidden) v.innerHTML = stockView(); } }
    else if (tab === 'phones') { v.innerHTML = phonesView(); try { S.vers = await api('GET', '/api/admin/team/versions'); if (S.tab === 'phones') v.innerHTML = phonesView(); } catch (e) { toast(e.message, true); } }
    else if (tab === 'setup') { v.innerHTML = setupView(); if (S.me.role === 'admin') { try { S.ring = await api('GET', '/api/admin/first-ring'); if (S.tab === 'setup') v.innerHTML = setupView(); } catch (e) { /* the rest of the set-up still works */ } } }
  }
  async function loadOrders() {
    try { S.orders = await api('GET', '/api/desk/orders'); } catch (e) { return; }
    countOrders();
    if (S.tab === 'orders' && $('sheet').hidden) $('view').innerHTML = ordersView();
  }
  // Prices, items and stock follow the website: fetched again every minute.
  async function refresh() {
    try {
      const [c, s] = await Promise.all([api('GET', '/api/content'), api('GET', '/api/desk/bill-setup')]);
      const was = JSON.stringify([S.content.menu, S.setup.items, S.setup.stock]);
      S.content = c;
      api('GET', '/api/spin').then((w) => { S.wheel = w; }).catch(() => {});
      if (S.tab !== 'setup') { const logoWas = JSON.stringify([S.setup.logo, S.setup.logoText, S.setup.logoWidth]); S.setup = s; if (logoWas !== JSON.stringify([s.logo, s.logoText, s.logoWidth])) loadLogo(); }
      if (S.tab === 'new' && was !== JSON.stringify([c.menu, s.items, s.stock])) { const pg = $('pages'); if (was.length && pg && JSON.stringify([c.menu, s.items]) === JSON.stringify(JSON.parse(was).slice(0, 2))) paintCounts(); else paintItems(); paintPicker(); }
      if (S.tab === 'stock' && !document.activeElement.matches('input, select')) $('view').innerHTML = stockView();
    } catch (e) { /* next minute */ }
  }
  async function saveBill(andPrint, keepPaid, payLater) {
    if (S.busy) return;
    const b = S.bill;
    if (b.pan && !/^\d{9}$/.test(b.pan.trim())) return toast('A PAN number has 9 digits. Check it, or leave it empty.', true);
    S.busy = true;
    const body = {
      ref: b.ref, lines: b.lines.map(({ key, name, label, price, qty, note }) => ({ key, name, label, price, qty, note })), discount: { kind: b.dKind, value: Number(b.dValue) || 0, reason: b.dReason, ...(b.dWheel ? { wheel: true } : {}) },
      customer: { name: b.name, pan: b.pan.trim(), phone: b.phone }, table: b.table, note: b.note, payment: b.payment, received: Number(b.received) || 0,
      orderId: b.orderId, tabId: keepPaid ? '' : b.tabId, ...(b.tabId && b.tabAt && !keepPaid ? { tabAt: b.tabAt } : {}), usePoints: Math.floor(Number(b.usePoints) || 0),
      ...(b.kind === 'delivery' && !b.orderId ? { delivery: { fee: money(Number(b.fee) || 0), address: b.address } } : {}),
      ...(payLater ? { payLater: true } : {}),
      ...(!payLater && b.fonepayRef ? { fonepayRef: b.fonepayRef } : {}),
    };
    try {
      let saved;
      for (;;) {
        try { saved = await api('POST', '/api/desk/bills', body); break; } catch (e) {
          if (e.code !== 'owner') throw e;
          const pw = await askOwner(e.message, body);
          if (!pw) { S.busy = false; return; }
          if (typeof pw === 'object') body.approvalId = pw.approvalId; else body.ownerPassword = pw;
        }
      }
      // A takeaway that is paid now and collected later stays on the list, marked paid.
      if (keepPaid && b.tabId) { b.paid = saved.no; b.dirty = false; await saveTab(); }
      if (!b.orderId) { S.last = body.lines; try { localStorage.setItem('pm_last_bill', JSON.stringify(S.last)); } catch (e) { /* private mode */ } }
      S.bill = fresh(); S.pts = null; S.cartOpen = false;
      if (saved.unpaid && saved.tabId) { await loadTabs(); openTab(saved.tabId); }
      changed(false);
      // Round 2 (8 Dec 2026): say what really happened: "printed" only when the paper really goes to the printer by
      // itself (the same test as openPaper's auto print); otherwise the paper is only shown.
      const goesOut = andPrint && PREF.autoPrint !== false && !NO_PRINT && (IN_APP || (navigator.bluetooth && BT.device));
      if (saved.unpaid && saved.tabId) toast(goesOut ? `Bill ${saved.no} sent to the printer. The order stays open until it is paid.` : `Bill ${saved.no} made. The order stays open until it is paid. To print it, use a Print button under the paper.`);
      else if (saved.unpaid) toast(goesOut ? `Bill ${saved.no} saved and sent to the printer. It waits for the payment.` : `Bill ${saved.no} saved. It waits for the payment. To print it, use a Print button under the paper.`);
      else toast(`Bill ${saved.no} saved.`);
      openPaper(billRows(saved, false), { label: saved.no, done: 'Done', printNow: andPrint, bill: saved, guestOk: !saved.unpaid }); // a bill before payment prints at once (owner, 14 Dec 2026: "no question asked")
      loadOrders(); loadTabs(); refresh(); loadFreq();
    } catch (e) {
      S.busy = false;
      if (e.code === 'gone' || e.code === 'changed') return payClash(e);
      toast(e.message, true);
    }
    S.busy = false;
  }
  // The order was paid, deleted or changed on another phone while the payment was being taken here.
  async function payClash(e) {
    const paid = S.bill.fonepayRef;
    closeQr(); $('sheet').hidden = true;
    if (e.code === 'gone') {
      await closedElsewhere(e);
      if (paid) await ask({ title: 'The Fonepay payment just taken was not needed', text: `${e.message} Tell the owner: this customer paid twice and gets the second payment back.`, options: ['OK, I will tell the owner'] });
      return;
    }
    if (e.data && e.data.tab && S.bill.tabId === e.data.tab.id) joinTab(e.data.tab);
    S.cartOpen = true; changed(false); await loadTabs();
    toast('Another phone changed this order. Check the new total, then take the payment.', true);
  }
  // Behind the payment sheet: is the order still as this phone shows it?
  async function checkBeforePay() {
    const b = S.bill; const id = b.tabId;
    if (!id || !b.saved) return;
    let list; try { list = await api('GET', '/api/desk/tabs'); } catch (e) { return; }
    if (S.bill !== b || S.busy) return;
    const t = list.find((v) => v.id === id);
    if (t && t.at === b.tabAt) return;
    if (b.fonepayRef || $('qrbox')) return; // the customer is paying already: the server sorts it out
    S.tabs = list; $('sheet').hidden = true;
    if (t) return payClash({ code: 'changed', data: { tab: t } });
    b.dirty = true;
    const r = await saveTab(); // says who closed it
    if (r === false) toast('This order was closed on another phone.', true);
  }
  // The bill as plain words, for WhatsApp.
  const rowsText = (rows) => rows.map((r) => (r[0] === 'logo' ? cafe().name : r[0] === 'rule' ? '----------------' : r[0] === 'two' || r[0] === 'big' ? `${r[1]}: ${r[2]}` : r[1] || '')).filter((v, n, all) => v || all[n - 1]).join('\n');
  async function sendWhatsApp() {
    const o = S.open; if (!o) return;
    let phone = ((o.bill && o.bill.customer && o.bill.customer.phone) || '').replace(/\D/g, '');
    if (phone.length < 10) { const v = await ask({ title: 'Send the bill by WhatsApp', input: { label: "Customer's WhatsApp number", type: 'tel' }, ok: 'Open WhatsApp' }); if (!v) { reopenPaper(); return; } phone = String(v).replace(/\D/g, ''); reopenPaper(); }
    if (phone.length < 10) return toast('That number does not look right.', true);
    const url = `https://wa.me/${phone.length === 10 ? '977' + phone : phone}?text=${encodeURIComponent(rowsText(o.rows))}`; // the photo is not sent
    if (IN_APP) toApp({ type: 'open', url }); else window.open(url, '_blank', 'noopener');
  }
  function reopenPaper() { const o = S.open; if (o) openPaper(o.rows, { label: o.label, done: o.done, bill: o.bill, guestOk: o.guestOk, keepGuest: true }); }

  /* ---------- the cash drawer and the day's summary (Bills tab) ---------- */
  const hm = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kathmandu' });
  // Version 18: the day's cash match. Morning cash + cash bills + cash from the rider - cash taken out - deposit = evening cash.
  const matchLine = (c) => `<p class="soft match">Morning ${rs(c.float)} + cash bills ${rs(c.sales)}${c.drivers ? ` + from the rider ${rs(c.drivers)}` : ''} − taken out ${rs(c.out)} − deposit ${rs(c.deposit || 0)}${c.handed ? ` − handed to the owner ${rs(c.handed)}` : ''} = <b>${rs(c.expected)}</b></p>`;
  function cashHtml() {
    const c = S.cash; if (!c) return '';
    const o = c.open; const last = c.last && c.last[0];
    const lastLine = last ? `${matchLine(last)}<p class="soft">Last count (${hm(last.closedAt)}, ${esc(last.closedBy)}): should be ${rs(last.expected)}, counted ${rs(last.counted)}: <b class="${last.diff < 0 ? 'bad' : ''}">${last.diff === 0 ? 'it matches' : last.diff > 0 ? `over by ${rs(last.diff)}` : `short by ${rs(-last.diff)}`}</b></p>${c.carry ? `<p class="soft">Left in the cafe after that count: <b>${rs(c.carry.expected)}</b>. This morning's cash should be the same.</p>` : ''}` : '';
    const carryLine = o && o.carry && Math.abs(o.carry.diff) >= 1 ? `<p class="warn">This morning's cash (${rs(o.float)}) is ${o.carry.diff > 0 ? 'over' : 'short'} by ${rs(Math.abs(o.carry.diff))} against last night's count (${rs(o.carry.expected)}). The owner has been told.</p>` : '';
    return `<div class="totals cashbox"><div class="tot-top"><b>Cash drawer</b>${o ? `<span class="tag ok">Open since ${hm(o.openedAt)} · ${esc(o.openedBy)}</span>` : '<span class="tag wait">Not opened today</span>'}<button type="button" data-do="summary">Today's summary</button></div>
      ${o ? `<div class="tot-nums"><span>Morning cash <b class="num">${rs(o.float)}</b></span><span>Cash bills <b class="num">${rs(o.sales)}</b></span>${o.drivers ? `<span>From the rider <b class="num">${rs(o.drivers)}</b></span>` : ''}<span>Taken out <b class="num">${rs(o.out)}</b></span><span>Deposit <b class="num">${rs(o.deposit || 0)}</b></span>${o.handed ? `<span>To the owner <b class="num">${rs(o.handed)}</b></span>` : ''}<span>Should hold <b class="num${o.expected < 0 ? ' bad' : ''}">${rs(o.expected)}</b></span></div>${o.expected < 0 ? '<p class="warn">More cash has been taken out, deposited or handed over than the drawer had. Check the entries below: one of them is probably typed wrong or entered twice.</p>' : ''}${carryLine}
        ${(o.payouts || []).length ? `<p class="soft">Taken out: ${o.payouts.map((p) => `${rs(p.amount)} ${esc(p.reason)} (${esc(p.by)})`).join(' · ')}</p>` : ''}
        <p class="soft">"Taken out" is the cash expenses below (and cash taken out the old way).</p>
        <div class="tot-top"><button type="button" data-do="exp-add">Add an expense (milk, gas…)</button><button type="button" data-do="dep-add">Deposit to the bank collector</button><button type="button" data-do="hand-add">Hand cash to the owner</button><button type="button" class="main" data-do="cash-close">Count the evening cash and close</button></div>`
    : `<div class="tot-top"><button type="button" class="main" data-do="cash-open">Count the morning cash and open the drawer</button></div>${lastLine}`}</div>`;
  }
  async function loadCash() { try { S.cash = await api('GET', '/api/desk/cash'); } catch (e) { /* later */ } }
  /* ---------- version 18: the Cash tab (drawer, the daily deposit, online money that goes to the bank) ---------- */
  const dayTime = (iso) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kathmandu' });
  async function loadMoney(bankDay) {
    const [c, dep, bank, exp, hand] = await Promise.all([api('GET', '/api/desk/cash'), api('GET', '/api/desk/deposits'), api('GET', `/api/desk/bank${bankDay || (S.bank && S.bank.day) ? `?day=${bankDay || S.bank.day}` : ''}`), api('GET', '/api/desk/expenses'), api('GET', '/api/desk/handovers').catch(() => null)]);
    S.cash = c; S.deps = dep; S.bank = bank; S.exps = exp; S.hands = hand;
  }
  function depositHtml() {
    const d = S.deps; if (!d) return '';
    const owner = S.me.role === 'admin';
    return `<div class="totals cashbox"><div class="tot-top"><b>Deposit (community bank)</b>${d.today ? `<span class="tag ok">Today: ${rs(d.today)}</span>` : '<span class="tag wait">Not entered today</span>'}<button type="button" class="main" data-do="dep-add">Enter today's deposit</button></div>
      <p class="soft">The cash given to the collector who comes every day. Enter it here each day: it is taken off the drawer and shown in the evening summary. Only the owner can change or remove an entry.</p>
      ${d.rows.length ? `<table class="tot-days deps"><tr><th>When</th><th>Amount</th><th>By</th><th>Receipt / note</th>${owner ? '<th></th>' : ''}</tr>${d.rows.slice(0, 60).map((r) => `<tr class="${r.void ? 'void' : ''}"><td>${esc(dayTime(r.at))}</td><td><b>${rs(r.amount)}</b>${r.edits ? `<br><small>was ${rs(r.edits[0].was)}</small>` : ''}</td><td>${esc(r.name)}</td><td>${esc([r.ref, r.note].filter(Boolean).join(' · '))}${r.void ? `<br><small>removed: ${esc(r.void.reason)}</small>` : r.edits ? `<br><small>changed: ${esc(r.edits[r.edits.length - 1].reason)}</small>` : ''}</td>${owner ? `<td>${r.void ? '' : `<button type="button" class="quiet" data-dep-edit="${esc(r.id)}">Change</button><button type="button" class="quiet danger" data-dep-del="${esc(r.id)}">Remove</button>`}</td>` : ''}</tr>`).join('')}</table><p class="soft">Last 30 days: <b>${rs(d.total)}</b> in ${d.count} deposit${d.count === 1 ? '' : 's'}.</p>` : '<p class="soft">No deposits entered yet.</p>'}</div>`;
  }
  /* ---------- version 20: cash handed to the owner at the end of the day ---------- */
  // Staff keep some change in the cafe and give the rest to the owner. Staff type the amount; the owner taps "Received"
  // on her phone (or here), or says what she really got. Only the owner changes or removes an entry.
  function handHtml() {
    const d = S.hands; if (!d) return '';
    const owner = S.me.role === 'admin';
    const state = (r) => (r.void ? `removed: ${esc(r.void.reason)}` : r.got ? (Math.abs(r.got.amount - r.amount) >= 1 ? `<b class="bad">the owner received ${rs(r.got.amount)}</b>` : `<span class="okay">received by ${esc(r.got.by)}</span>`) : '<b class="bad">waiting for the owner to confirm</b>');
    return `<div class="totals cashbox"><div class="tot-top"><b>Handed to the owner</b>${d.today ? `<span class="tag ok">Today: ${rs(d.today)}</span>` : '<span class="tag">Nothing today</span>'}${d.waiting ? `<span class="tag wait">${d.waiting} waiting for "Received"</span>` : ''}<button type="button" class="main" data-do="hand-add">Hand cash to the owner</button></div>
      <p class="soft">${owner ? 'The cash staff give you at the end of the day. Tap Received when you have it; if the amount is different, say what you got. Only you can change or remove an entry.' : 'At the end of the day, keep the change the cafe needs and enter the cash you give to the owner. It is taken off the drawer, and the owner confirms on her phone that she received it.'}${d.left != null ? ` Change left in the cafe now: <b>${rs(d.left)}</b>.` : ''}</p>
      ${d.rows.length ? `<table class="tot-days deps"><tr><th>When</th><th>Amount</th><th>By</th><th>Owner</th>${owner ? '<th></th>' : ''}</tr>${d.rows.slice(0, 60).map((r) => `<tr class="${r.void ? 'void' : ''}"><td>${esc(dayTime(r.at))}</td><td><b>${rs(r.amount)}</b>${r.edits ? `<br><small>was ${rs(r.edits[0].was)}</small>` : ''}</td><td>${esc(r.name)}${r.note ? `<br><small>${esc(r.note)}</small>` : ''}</td><td>${state(r)}</td>${owner ? `<td>${r.void ? '' : `${r.got ? '' : `<button type="button" class="main" data-hand-ok="${esc(r.id)}">Received</button><button type="button" class="quiet" data-hand-diff="${esc(r.id)}">Other amount</button>`}<button type="button" class="quiet" data-hand-edit="${esc(r.id)}">Change</button><button type="button" class="quiet danger" data-hand-del="${esc(r.id)}">Remove</button>`}</td>` : ''}</tr>`).join('')}</table><p class="soft">Last 30 days: <b>${rs(d.total)}</b> in ${d.count} time${d.count === 1 ? '' : 's'}.</p>` : '<p class="soft">Nothing entered yet.</p>'}</div>`;
  }
  async function handDo(d) {
    try {
      const row = S.hands && S.hands.rows.find((r) => r.id === (d.handOk || d.handDiff || d.handEdit || d.handDel));
      if (d.do === 'hand-add') {
        const left = S.hands && S.hands.left;
        const v = await ask({ title: `Cash handed to ${OWNER()}`, text: `How much cash are you giving to ${OWNER()} now? Keep the change the cafe needs for tomorrow.${left != null ? ` The cafe should hold ${rs(left)} now.` : ''}`, fields: [{ name: 'amount', label: 'Rupees given to the owner', type: 'number', required: true }, { name: 'note', label: 'Note (if any)' }], ok: 'Save' });
        if (!v) return;
        const r = await api('POST', '/api/desk/handovers', { amount: Number(v.amount), note: v.note });
        toast(r.handover && r.handover.got ? 'Saved.' : `Saved. The owner is asked to confirm.${r.left != null ? ` Change left in the cafe: ${rs(r.left)}.` : ''}`);
      } else if (!row) return;
      else if (d.handOk) { await api('POST', `/api/admin/handovers/${row.id}/received`, {}); toast('Marked as received.'); }
      else if (d.handDiff) {
        const v = await ask({ title: 'How much did you receive?', text: `${row.name} entered ${rs(row.amount)}. Type the cash you really got; the difference goes in the log.`, fields: [{ name: 'amount', label: 'Rupees received', type: 'number', required: true }], ok: 'Save' });
        if (!v) return;
        await api('POST', `/api/admin/handovers/${row.id}/received`, { amount: Number(v.amount) });
        toast('Saved.');
      } else if (d.handEdit) {
        const v = await ask({ title: 'Change this entry', text: `Now ${rs(row.amount)}, entered by ${row.name}. The old amount stays in the log.`, fields: [{ name: 'amount', label: 'Right amount', type: 'number', required: true, value: String(row.amount) }, { name: 'reason', label: 'Why is it changed?', required: true }], ok: 'Change it' });
        if (!v) return;
        await api('POST', `/api/admin/handovers/${row.id}`, { amount: Number(v.amount), reason: v.reason });
        toast('Changed.');
      } else if (d.handDel) {
        const v = await ask({ title: 'Remove this entry?', text: `${rs(row.amount)}, entered by ${row.name}. It stays in the list, struck out.`, input: { label: 'Why is it removed?' }, ok: 'Remove it' });
        if (!v) return;
        await api('POST', `/api/admin/handovers/${row.id}`, { remove: true, reason: v });
        toast('Removed.');
      }
      await repaintMoney();
    } catch (e) { toast(e.message, true); }
  }
  function bankHtml() {
    const b = S.bank; if (!b) return '';
    const owner = S.me.role === 'admin';
    return `<div class="totals cashbox"><div class="tot-top"><b>Paid online</b><label>Day <input type="date" id="bank-day" value="${esc(b.day)}"></label></div>
      <p class="soft">Money paid by ${ONLINE()} or card goes straight to the bank. It is never in the drawer and never part of the cash count or the deposit.${owner ? ' Tick it when you have seen it in the bank statement.' : ''}</p>
      ${b.rows.length ? b.rows.map((r) => `<p class="bankrow"><b>${esc(r.payment)}</b> <span class="num">${rs(r.total)}</span> <span class="soft">${r.count} payment${r.count === 1 ? '' : 's'}</span> ${r.seen ? `<span class="tag ok">✓ Seen in the bank · ${esc(r.seen.by)}</span>` : '<span class="tag wait">Not checked in the bank yet</span>'}${owner ? `<button type="button" data-bank="${esc(r.payment)}" data-on="${r.seen ? '0' : '1'}">${r.seen ? 'Undo' : 'Seen in the bank'}</button>` : ''}</p>`).join('') : '<p class="soft">No online payments on this day.</p>'}</div>`;
  }
  // Version 19: expenses. What staff spend for the cafe (milk, gas, a supplier), paid in cash from the drawer or online.
  function expenseHtml() {
    const d = S.exps; if (!d) return '';
    const owner = S.me.role === 'admin';
    const t = d.today;
    return `<div class="totals cashbox"><div class="tot-top"><b>Expenses</b>${t.count ? `<span class="tag ok">Today: ${rs(t.cash + t.online)}</span>` : '<span class="tag">None today</span>'}<button type="button" class="main" data-do="exp-add">Add an expense</button></div>
      <p class="soft">${owner ? 'Everything bought or paid for the cafe: milk, gas, a supplier, repairs. Staff add what is paid with cash from the cafe (it is taken off the drawer). You add what you pay online by Fonepay or the bank (it does not touch the drawer), and only you can change or remove an entry.' : 'Everything bought for the cafe with the cafe\'s cash: milk, gas, a supplier. It is taken off the drawer. Purchases paid online are added by the owner. Only the owner can change or remove an entry.'}</p>
      ${t.count ? `<div class="tot-nums"><span>Cash from the cafe <b class="num">${rs(t.cash)}</b></span><span>Paid online <b class="num">${rs(t.online)}</b></span></div>` : ''}
      ${d.rows.length ? `<table class="tot-days deps"><tr><th>When</th><th>Amount</th><th>What for</th><th>By</th>${owner ? '<th></th>' : ''}</tr>${d.rows.slice(0, 80).map((r) => `<tr class="${r.void ? 'void' : ''}"><td>${esc(dayTime(r.at))}</td><td><b>${rs(r.amount)}</b><br><small>${r.method === 'cash' ? 'cash' : 'online'}</small>${r.edits ? `<br><small>was ${rs(r.edits[0].was)}</small>` : ''}</td><td>${esc(r.what)}${r.note ? `<br><small>${esc(r.note)}</small>` : ''}${r.void ? `<br><small>removed: ${esc(r.void.reason)}</small>` : ''}</td><td>${esc(r.name)}</td>${owner ? `<td>${r.void ? '' : `<button type="button" class="quiet" data-exp-edit="${esc(r.id)}">Change</button><button type="button" class="quiet danger" data-exp-del="${esc(r.id)}">Remove</button>`}</td>` : ''}</tr>`).join('')}</table><p class="soft">Last 30 days: <b>${rs(d.total.cash + d.total.online)}</b> (cash ${rs(d.total.cash)}, online ${rs(d.total.online)}).</p>` : '<p class="soft">No expenses entered yet.</p>'}</div>`;
  }
  function openExpense() {
    $('sheet').innerHTML = `<div><form id="expense-form" class="btns"><h2 style="font-size:1.1rem">Add an expense</h2><p class="soft">Something bought or paid for the cafe.</p>
      <label>How much (Rs)<input name="amount" type="number" inputmode="decimal" min="0" step="any" required autocomplete="off"></label>
      <label>What for<input name="what" maxlength="120" required autocomplete="off" placeholder="Milk, gas, supplier…" list="exp-what"><datalist id="exp-what">${['Milk', 'Gas', 'Vegetables', 'Eggs', 'Sugar', 'Ice', 'Water jars', 'Packaging', 'Cleaning things', 'Repair', 'Transport', 'Staff food'].map((v) => `<option value="${v}">`).join('')}</datalist></label>
      ${S.me.role === 'admin' ? `<p style="font-weight:700">How was it paid?</p>
      <label class="check"><input type="radio" name="method" value="cash" required> Cash from the cafe (taken off the drawer)</label>
      <label class="check"><input type="radio" name="method" value="online" required> Online: ${ONLINE()} or the bank (not from the drawer)</label>` : '<input type="hidden" name="method" value="cash"><p class="moneynote cash">Paid with cash from the cafe: it is taken off the drawer. (A purchase paid online is added by the owner.)</p>'}
      <label>Note (if any)<input name="note" maxlength="120" autocomplete="off"></label>
      <button class="main" type="submit">Save the expense</button><button type="button" data-do="close-sheet">Cancel</button></form></div>`;
    $('sheet').hidden = false;
    setTimeout(() => { const i = document.querySelector('#expense-form input'); if (i) i.focus(); }, 60);
  }
  async function expenseDo(d) {
    try {
      const row = S.exps && S.exps.rows.find((r) => r.id === (d.expEdit || d.expDel)); if (!row) return;
      if (d.expEdit) {
        const v = await ask({ title: 'Change this expense', text: `${row.what}: now ${rs(row.amount)}, entered by ${row.name}. The old amount stays in the log.`, fields: [{ name: 'amount', label: 'Right amount', type: 'number', required: true, value: String(row.amount) }, { name: 'reason', label: 'Why is it changed?', required: true }], ok: 'Change it' });
        if (!v) return;
        await api('POST', `/api/admin/expenses/${row.id}`, { amount: Number(v.amount), reason: v.reason });
      } else {
        const v = await ask({ title: 'Remove this expense?', text: `${row.what}: ${rs(row.amount)}, entered by ${row.name}. It stays in the list, struck out.`, input: { label: 'Why is it removed?' }, ok: 'Remove it' });
        if (!v) return;
        await api('POST', `/api/admin/expenses/${row.id}`, { remove: true, reason: v });
      }
      toast('Saved.'); await repaintMoney();
    } catch (e) { toast(e.message, true); }
  }
  // Version 2.0 (owner, 1 Dec 2026): the Cash tab made short. One big number (the cash that should be in the drawer now)
  // with its sum, four buttons, one list of today's cash movements in time order, the online money by payment type, and
  // the explanations behind small "i" buttons instead of paragraphs. Arpana's own phone says "Arpana", staff phones
  // say "the owner".
  const OWNER = () => (S.me && S.me.role === 'admin' ? 'Arpana' : 'the owner');
  const INFO = {
    drawer: () => `Morning cash + cash bills + cash from the rider − cash expenses − deposit − cash given to ${OWNER()} = what should be in the drawer now. Count it at closing time and it is matched; any difference goes to ${S.me.role === 'admin' ? 'you' : 'the owner'}.`,
    today: () => `Every cash movement of today in time order. ${S.me.role === 'admin' ? 'Tap one to change or remove it (with a reason; the old value stays in the log).' : 'Only the owner can change or remove an entry.'} Online expenses do not touch the drawer.`,
    fee: () => { const F = FEES(); return `Delivery fee for a delivery taken by phone or WhatsApp: ${rs(F.near)} up to ${F.km} km from the cafe, ${rs(F.far)} further, or type another amount. It is added to the total, is never discounted and earns no points.`; },
    online: () => `Money paid by ${ONLINE()} or card goes straight to the bank. It is never in the drawer.${S.me.role === 'admin' ? ' Tick it when you have seen it in the bank statement.' : ''}`,
  };
  const iBtn = (k) => `<button type="button" class="ibtn" data-i="${k}" aria-label="What is this?">i</button>`;
  function infoPop(k) {
    const f = INFO[k]; if (!f) return;
    $('sheet').innerHTML = `<div class="infopop"><p>${esc(f())}</p><div class="btns"><button type="button" data-do="close-sheet">OK</button></div></div>`;
    $('sheet').hidden = false;
  }
  function moneyRows(today) {
    // `today` is one day (YYYY-MM-DD) or a list of days (a drawer left open overnight shows both days).
    const days = Array.isArray(today) ? today : [today];
    const inDays = (d) => days.includes(d);
    const rows = [];
    const o = S.cash && S.cash.open;
    ((S.exps && S.exps.rows) || []).filter((r) => inDays(r.day)).forEach((r) => rows.push({ at: r.at, icon: '🛒', text: `${r.what} · ${r.name}`, amount: -r.amount, off: Boolean(r.void), tag: r.method === 'cash' ? '' : 'online', open: { k: 'exp', id: r.id } }));
    ((S.deps && S.deps.rows) || []).filter((r) => inDays(r.day)).forEach((r) => rows.push({ at: r.at, icon: '🏦', text: `Deposit · ${r.name}`, amount: -r.amount, off: Boolean(r.void), open: { k: 'dep', id: r.id } }));
    ((S.hands && S.hands.rows) || []).filter((r) => inDays(r.day)).forEach((r) => rows.push({ at: r.at, icon: '🤝', text: `To ${OWNER()} · ${r.name}`, amount: -r.amount, off: Boolean(r.void), tag: r.got ? (Math.abs(r.got.amount - r.amount) >= 1 ? `got ${money(r.got.amount)}` : '✓') : 'waiting', open: { k: 'hand', id: r.id } }));
    ((o && o.payouts) || []).forEach((p) => rows.push({ at: p.at, icon: '↗', text: `${p.reason} · ${p.by}`, amount: -p.amount }));
    if (o) rows.push({ at: o.openedAt, icon: '☀', text: `Morning cash · ${o.openedBy}`, amount: o.float });
    return rows.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }
  function entrySheet(k, id) {
    const owner = S.me.role === 'admin';
    const r = k === 'exp' ? S.exps.rows.find((v) => v.id === id) : k === 'dep' ? S.deps.rows.find((v) => v.id === id) : S.hands.rows.find((v) => v.id === id);
    if (!r) return;
    const title = k === 'exp' ? r.what : k === 'dep' ? 'Deposit' : `Cash to ${OWNER()}`;
    const btns = !owner || r.void ? '' : k === 'exp' ? `<button type="button" data-exp-edit="${esc(r.id)}">Change</button><button type="button" class="quiet danger" data-exp-del="${esc(r.id)}">Remove</button>` : k === 'dep' ? `<button type="button" data-dep-edit="${esc(r.id)}">Change</button><button type="button" class="quiet danger" data-dep-del="${esc(r.id)}">Remove</button>` : `${r.got ? '' : `<button type="button" class="main" data-hand-ok="${esc(r.id)}">Received</button><button type="button" data-hand-diff="${esc(r.id)}">Other amount</button>`}<button type="button" data-hand-edit="${esc(r.id)}">Change</button><button type="button" class="quiet danger" data-hand-del="${esc(r.id)}">Remove</button>`;
    $('sheet').innerHTML = `<div><h2>${esc(title)} · ${rs(r.amount)}</h2><p class="soft">${esc(dayTime(r.at))} · ${esc(r.name)}${r.method ? ` · ${r.method === 'cash' ? 'cash from the cafe' : 'paid online'}` : ''}${r.ref ? ` · receipt ${esc(r.ref)}` : ''}</p>${r.note ? `<p>${esc(r.note)}</p>` : ''}${r.got ? `<p class="okay">Received by ${esc(r.got.by)}${Math.abs(r.got.amount - r.amount) >= 1 ? `: ${rs(r.got.amount)}` : ''}</p>` : k === 'hand' ? '<p class="bad">Waiting for "Received"</p>' : ''}${r.edits ? `<p class="soft small">Was ${rs(r.edits[0].was)} (${esc(r.edits[0].reason || '')})</p>` : ''}${r.void ? `<p class="bad">Removed: ${esc(r.void.reason)}</p>` : ''}<div class="btns">${btns}<button type="button" data-do="close-sheet">Close</button></div></div>`;
    $('sheet').hidden = false;
  }
  function cashView() {
    if (!S.cash) return '<p class="box soft">Loading…</p>';
    const today = nepalDay(new Date().toISOString());
    const c = S.cash; const o = c.open; const last = c.last && c.last[0];
    const owner = S.me.role === 'admin';
    // 2 Dec 2026 (owner's screenshot at 1:46 AM): a drawer opened on an earlier day and never closed looked like today's.
    const od = o ? nepalDay(o.openedAt) : today;
    const stale = Boolean(o) && od < today;
    const dlab = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
    const yest = nepalDay(new Date(Date.now() - 86400e3).toISOString());
    const whenOpen = od === yest ? 'yesterday' : dlab(od);
    const ln = (a, b, cls) => `<div class="ln${cls ? ` ${cls}` : ''}"><span>${a}</span><span class="num">${b}</span></div>`;
    const top = o ? `<div class="card drawer">${iBtn('drawer')}${stale ? `<p class="small bad"><b>Not closed</b> · opened ${esc(whenOpen)} (${esc(dlab(od))}), ${hm(o.openedAt)} · ${esc(o.openedBy)}</p><p class="warn small">This is ${esc(whenOpen === 'yesterday' ? "yesterday's" : `the ${dlab(od)}`)} drawer: nobody counted and closed it. Count the cash now and tap <b>Count and close</b>, then count this morning's cash to open today's drawer.</p>` : `<p class="soft small okay">Open since ${hm(o.openedAt)} · ${esc(o.openedBy)}</p>`}<p class="cap">Cash in the drawer now</p><div class="bignum num">${rs(o.expected)}</div>
        ${ln('Morning cash', money(o.float).toLocaleString('en-IN'))}${ln('+ Cash bills', money(o.sales).toLocaleString('en-IN'))}${o.drivers ? ln('+ From the rider', money(o.drivers).toLocaleString('en-IN')) : ''}${ln('− Expenses', money(o.out).toLocaleString('en-IN'))}${ln('− Deposit', money(o.deposit || 0).toLocaleString('en-IN'))}${o.handed ? ln(`− To ${OWNER()}`, money(o.handed).toLocaleString('en-IN')) : ''}
        ${o.carry && Math.abs(o.carry.diff) >= 1 ? `<p class="warn small">This morning's cash is ${o.carry.diff > 0 ? 'over' : 'short'} by ${rs(Math.abs(o.carry.diff))} against last night.</p>` : ''}
        ${o.expected < 0 ? '<p class="warn small">Below zero: an expense, the deposit or cash to the owner was entered twice, or a cash bill is missing.</p>' : ''}</div>`
      : `<div class="card drawer">${iBtn('drawer')}<p class="soft small">${last ? `Closed · ${esc(last.closedBy)} · ${hm(last.closedAt)}` : 'Not opened today'}</p><p class="cap">${last ? 'Last count' : 'Cash in the drawer'}</p><div class="bignum num">${last ? rs(last.counted) : '—'}</div>${last ? ln(last.diff === 0 ? '✓ Matched' : last.diff > 0 ? `Over by ${rs(last.diff)}` : `Short by ${rs(-last.diff)}`, `should be ${money(last.expected).toLocaleString('en-IN')}`, Math.abs(last.diff) >= 1 ? 'bad' : 'ok') : ''}${c.carry ? ln('Change left in the cafe', rs(c.carry.expected)) : ''}</div>`;
    const grid = `<div class="qgrid"><button type="button" data-do="exp-add"><span class="qi">🛒</span>Expense</button><button type="button" data-do="dep-add"><span class="qi">🏦</span>Deposit</button><button type="button" data-do="hand-add"><span class="qi">🤝</span>${owner ? 'Cash to me' : 'Give to the owner'}</button>${o ? '<button type="button" class="main" data-do="cash-close"><span class="qi">🔒</span>Count and close</button>' : '<button type="button" class="main" data-do="cash-open"><span class="qi">☀</span>Count the morning cash</button>'}</div>`;
    const rows = moneyRows(stale ? [od, today] : today);
    const list = `<div class="card">${iBtn('today')}<p class="cap">${stale ? `Since ${esc(dlab(od))} (drawer still open)` : 'Today'}</p>${rows.length ? rows.map((r) => `<${r.open ? 'button type="button"' : 'div'} class="mrow${r.off ? ' off' : ''}"${r.open ? ` data-entry="${r.open.k}:${esc(r.open.id)}"` : ''}><span class="soft num">${stale && nepalDay(r.at) !== today ? `${esc(dlab(nepalDay(r.at)).replace(/^\w+,? /, ''))} ` : ''}${hm(r.at)}</span><span class="mi">${r.icon}</span><span class="mt">${esc(r.text)}${r.tag ? ` <small class="${r.tag === 'waiting' ? 'bad' : 'soft'}">${esc(r.tag)}</small>` : ''}</span><b class="num">${r.amount > 0 ? '+' : '−'}${money(Math.abs(r.amount)).toLocaleString('en-IN')}</b></${r.open ? 'button' : 'div'}>`).join('') : '<p class="empty">Nothing yet today.</p>'}</div>`;
    const b = S.bank;
    const bank = b ? `<div class="card">${iBtn('online')}<p class="cap">Paid online${b.day !== today ? ` · ${esc(b.day)}` : ' today'}</p>${b.rows.length ? b.rows.map((r) => `<div class="ln"><span><b>${esc(r.payment)}</b> <small class="soft">${r.count}×</small> ${r.seen ? '<small class="okay">✓ seen in bank</small>' : ''}</span><span class="num">${rs(r.total)}${owner ? ` <button type="button" class="quiet small" data-bank="${esc(r.payment)}" data-on="${r.seen ? '0' : '1'}">${r.seen ? 'Undo' : 'Seen'}</button>` : ''}</span></div>`).join('') : '<p class="empty">No online payments.</p>'}<label class="small soft">Another day <input type="date" id="bank-day" value="${esc(b.day)}" max="${esc(today)}"></label></div>` : '';
    return `<div class="money v2">${top}${grid}${list}${bank}<button type="button" class="quiet linkish" data-do="last30">Last 30 days ›</button></div>`;
  }
  function last30Sheet() {
    const since = Date.now() - 30 * 86400e3;
    const inRange = (r) => !r.void && Date.parse(r.at) >= since;
    const ex = ((S.exps && S.exps.rows) || []).filter(inRange);
    const dep = ((S.deps && S.deps.rows) || []).filter(inRange);
    const hand = ((S.hands && S.hands.rows) || []).filter(inRange);
    const sum = (l) => l.reduce((n, r) => n + r.amount, 0);
    $('sheet').innerHTML = `<div><h2>Last 30 days</h2><div class="card">
      <div class="ln"><span>Expenses, cash</span><span class="num">${rs(sum(ex.filter((r) => r.method === 'cash')))}</span></div>
      <div class="ln"><span>Expenses, online</span><span class="num">${rs(sum(ex.filter((r) => r.method !== 'cash')))}</span></div>
      <div class="ln"><span>Deposits (${dep.length})</span><span class="num">${rs(sum(dep))}</span></div>
      <div class="ln"><span>Cash to ${OWNER()} (${hand.length})</span><span class="num">${rs(sum(hand))}</span></div></div>
      <div class="btns"><button type="button" data-do="close-sheet">Close</button></div></div>`;
    $('sheet').hidden = false;
  }

  async function repaintMoney() { await loadMoney(); if (S.tab === 'cash') $('view').innerHTML = cashView(); else if (S.tab === 'bills') $('view').innerHTML = billsView(); }
  async function depositDo(d) {
    try {
      if (d.do === 'dep-add') {
        const v = await ask({ title: "Today's deposit", text: 'How much cash was given to the community bank collector?', fields: [{ name: 'amount', label: 'Rupees given', type: 'number', required: true }, { name: 'ref', label: 'Receipt or passbook number (if any)' }, { name: 'note', label: 'Note (if any)' }], ok: 'Save the deposit' });
        if (!v) return;
        await api('POST', '/api/desk/deposits', { amount: Number(v.amount), ref: v.ref, note: v.note });
        toast('Deposit saved.');
      } else if (d.depEdit) {
        const row = S.deps.rows.find((r) => r.id === d.depEdit); if (!row) return;
        const v = await ask({ title: 'Change this deposit', text: `Now ${rs(row.amount)}, entered by ${row.name}. The old amount stays in the log.`, fields: [{ name: 'amount', label: 'Right amount', type: 'number', required: true, value: String(row.amount) }, { name: 'reason', label: 'Why is it changed?', required: true }], ok: 'Change it' });
        if (!v) return;
        await api('POST', `/api/admin/deposits/${row.id}`, { amount: Number(v.amount), reason: v.reason });
        toast('Deposit changed.');
      } else if (d.depDel) {
        const row = S.deps.rows.find((r) => r.id === d.depDel); if (!row) return;
        const v = await ask({ title: 'Remove this deposit?', text: `${rs(row.amount)}, entered by ${row.name}. It stays in the list, struck out.`, input: { label: 'Why is it removed?' }, ok: 'Remove it' });
        if (!v) return;
        await api('POST', `/api/admin/deposits/${row.id}`, { remove: true, reason: v });
        toast('Deposit removed.');
      }
      await repaintMoney();
    } catch (e) { toast(e.message, true); }
  }
  async function cashDo(what) {
    try {
      if (what === 'cash-open') { const v = await ask({ title: 'Morning cash', text: `Count the cash that is in the drawer now.${S.cash && S.cash.carry ? ` Last night's count left ${rs(S.cash.carry.expected)}.` : ''}`, input: { label: 'Rupees in the drawer', type: 'number' }, ok: 'Open' }); if (v === '' || v == null) return; await api('POST', '/api/desk/cash/open', { float: Number(v) }); toast('Drawer opened.'); }
      if (what === 'cash-out') { const v = await ask({ title: 'Take cash out', fields: [{ name: 'amount', label: 'How much', type: 'number', required: true }, { name: 'reason', label: 'What for (milk, gas, supplier…)', required: true }], ok: 'Record it' }); if (!v) return; await api('POST', '/api/desk/cash/out', { amount: Number(v.amount), reason: v.reason }); toast('Recorded.'); }
      if (what === 'cash-close') { const v = await ask({ title: 'Evening cash', text: `Count all the cash in the drawer and type the total. Enter today's deposit first if the collector came.`, input: { label: 'Rupees counted', type: 'number' }, ok: 'Close the drawer' }); if (v === '' || v == null) return; const r = await api('POST', '/api/desk/cash/close', { counted: Number(v) }); const d = r.closed.diff; toast(d === 0 ? 'The cash matches.' : d > 0 ? `Over by ${rs(d)}. The owner is told.` : `Short by ${rs(-d)}. The owner is told.`, d !== 0); }
      if (S.tab === 'cash') await repaintMoney(); else { await loadCash(); if (S.tab === 'bills') $('view').innerHTML = billsView(); }
    } catch (e) { toast(e.message, true); }
  }
  // Version 2.0: the day's summary as cards (it was the plain text of the 8 PM email).
  async function showSummary(dayIso) {
    try {
      const d = dayIso || (S.bills && S.bills.date) || nepalDay(new Date().toISOString());
      const s = await api('GET', `/api/desk/summary?day=${d}`);
      S.sumDay = s.day;
      const today = nepalDay(new Date().toISOString());
      const line = (a, b, cls) => `<div class="ln${cls ? ` ${cls}` : ''}"><span>${a}</span><span class="num">${b}</span></div>`;
      const c = (s.cash || [])[s.cash.length - 1];
      const ex = (s.expenses || []).reduce((n, r) => n + r.amount, 0);
      const dep = (s.deposits || []).reduce((n, r) => n + r.amount, 0);
      const hand = s.handovers || [];
      const max = Math.max(1, ...(s.best || []).map((b) => b.qty));
      const look = [...s.log.filter((r) => r.kind === 'cancel').map((r) => line(esc(r.text), esc(r.name || ''), 'bad')), ...(s.stock || []).map((v) => line(esc(v.name), `${v.left} left`)), ...((s.waiting || []).length ? [line(`${s.waiting.length} waiting for payment`, rs(s.waiting.reduce((n, b) => n + b.total, 0)))] : []), ...(s.sum.discount ? [line('Discounts', rs(s.sum.discount))] : [])];
      $('sheet').innerHTML = `<div class="daysum">
        <div class="dayhead"><button type="button" class="quiet" data-sum-day="${esc(shiftDay(s.day, -1))}" aria-label="The day before">‹</button><b>${esc(dayName(s.day))}</b><button type="button" class="quiet" data-sum-day="${esc(shiftDay(s.day, 1))}" aria-label="The next day"${s.day >= today ? ' disabled' : ''}>›</button></div>
        <div class="card"><p class="cap">Sales</p><div class="bignum num">${rs(s.sum.total)}</div><p class="soft small">${s.sum.bills} bills${s.sum.cancelled ? ` · ${s.sum.cancelled} cancelled` : ''}</p>
          <div class="pays">${Object.entries(s.sum.byPayment || {}).map(([k, v]) => `<div class="${PAYC(k)}"><b class="num">${money(v).toLocaleString('en-IN')}</b><small>${esc(k)}</small></div>`).join('')}</div>
          <div class="pays">${[['Dine-in', s.sum.byType.dinein], ['Pickup', s.sum.byType.pickup], ['Delivery', s.sum.byType.delivery]].map(([k, v]) => `<div><b class="num">${v}</b><small>${k}</small></div>`).join('')}</div></div>
        <div class="card"><p class="cap">Cash match</p>${!c ? '<p class="bad">The drawer was not opened.</p>' : line('Should be in the drawer', rs(c.expected)) + line('Counted', c.closedAt ? rs(c.counted) : 'not yet', c.closedAt ? '' : 'wait') + (c.closedAt ? line(c.diff === 0 ? '✓ Matches' : c.diff > 0 ? `Over by ${rs(c.diff)}` : `Short by ${rs(-c.diff)}`, `${esc(c.closedBy || '')} · ${hm(c.closedAt)}`, Math.abs(c.diff) >= 1 ? 'bad' : 'ok') : '')}</div>
        <div class="card"><p class="cap">Money out</p>${line('Expenses', rs(ex))}${line('Deposit', dep ? rs(dep) : 'not entered', dep ? '' : 'wait')}${line(`Given to ${OWNER()}${hand.length && hand.every((r) => r.got) ? ' ✓' : ''}`, rs(hand.reduce((n, r) => n + r.amount, 0)))}${s.left != null ? line('Change left in the cafe', rs(s.left)) : ''}</div>
        ${(s.online || []).length ? `<div class="card"><p class="cap">Paid online</p>${s.online.map((r) => line(`${esc(r.payment)}${r.seen ? ' ✓' : ''}`, rs(r.total))).join('')}</div>` : ''}
        ${(s.best || []).length ? `<div class="card"><p class="cap">Best sellers</p>${s.best.map((b) => `<div class="barln"><span>${esc(b.name)}</span><i style="width:${Math.round((b.qty / max) * 100)}%"></i><b class="num">${b.qty}</b></div>`).join('')}</div>` : ''}
        ${look.length ? `<div class="card"><p class="cap">To look at</p>${look.join('')}</div>` : ''}
        <div class="btnrow"><button type="button" data-do="sum-share">Share</button>${NO_PRINT ? '' : '<button type="button" data-do="sum-print">Print</button>'}<button type="button" data-do="close-sheet">Close</button></div></div>`;
      $('sheet').hidden = false;
    } catch (e) { toast('Could not load the summary.', true); }
  }


  document.addEventListener('click', async (e) => {
    const t = e.target.closest('button, a, [data-open-tab]');
    if (!t) return;
    buzz();
    const d = t.dataset;
    if (d.ask !== undefined) { if (S.askDone) S.askDone(d.ask); return; }
    if (Object.keys(d).some((k) => k.startsWith('sp')) && (await spClick(d, t))) return;
    if (d.closeSheet) { $('sheet').hidden = true; return; }
    if (d.tab) { if (S.tab === 'new' && d.tab !== 'new' && !(await leaveBill())) return; return show(d.tab); }
    if (d.go) { $('sheet').hidden = true; return route(d.go, false); }
    if (d.wheelPct) { const b = S.bill; b.dKind = 'percent'; b.dValue = d.wheelPct; b.dReason = "Santa's wheel"; b.dWheel = true; S.moreOpen = true; if (b.tabId) b.dirty = true; paintCart(); paintDock(); return; }
    if (d.do === 'pick-order') return openPicker();
    if (d.do === 'resume') { await show('new'); S.cartOpen = true; paintDock(); return; }
    if (d.do === 'item-pic') { const f = $('item-pic'); if (f) f.click(); return; }
    if (d.itemNopic) { try { const r = await api('DELETE', `/api/desk/items/${d.itemNopic}/photo`); S.setup.items = r.items; S.cat0 = null; $('sheet').hidden = true; paintItems(); toast('Picture removed.'); } catch (err) { toast(err.message, true); } return; }
    if (d.do === 'show-items') { S.showItems = !S.showItems; return show(S.tab); }
    if (d.sec) return goSec(Number(d.sec));
    if (d.table) return pickTable(Number(d.table));
    if (d.info) return openInfo(d.info);
    if (d.freq) { try { const r = await api('POST', '/api/desk/frequent', { id: d.freq, on: d.on === '1' }); await loadFreq(); S.freq.added = r.added; $('sheet').hidden = true; paintItems(); toast(d.on === '1' ? 'Added to Frequent for all staff.' : 'Taken off Frequent.'); } catch (err) { toast(err.message, true); } return; }
    if (d.less) {
      let i = -1;
      S.bill.lines.forEach((l, n) => { if (l.key === d.less && (i < 0 || !l.note)) i = n; });
      if (i < 0) return;
      S.bill.lines[i].qty -= 1; if (S.bill.lines[i].qty < 1) S.bill.lines.splice(i, 1);
      return changed();
    }
    if (d.edit) return openLine(Number(d.edit));
    if (d.openTab) { if (S.tab === 'new' && S.bill.tabId !== d.openTab && !(await leaveBill())) return; await show('new'); openTab(d.openTab); S.cartOpen = true; paintDock(); paintPicker(); return; }
    if (d.paym) { S.pay.method = d.paym; const rec = $('pay-rec'); if (rec) S.bill.received = rec.value; const k = $('pay-keep'); if (k) S.pay.keep = k.checked; paintPay(); if (fpOnCounter(d.paym)) openQr(); return; }
    if (d.rec) { S.bill.received = d.rec; return paintPay(); }
    // Version 2.0.1: the delivery fee chips of a phone / WhatsApp delivery.
    if (d.fee !== undefined) {
      let fee = Number(d.fee);
      if (d.fee === 'other') { const v = await ask({ title: 'Delivery fee', input: { label: 'Amount in Rs', type: 'number' }, ok: 'Use it' }); if (v === null || v === undefined || v === '') return; fee = Number(v); }
      if (!(fee >= 0 && fee <= 5000)) return toast('The delivery fee must be between Rs 0 and Rs 5,000.', true);
      S.bill.fee = money(fee); S.bill.feeTyped = d.fee === 'other'; return changed();
    }
    if (d.paybefore !== undefined) { S.bill.payBefore = d.paybefore === '1'; return changed(); }
    if (d.add) {
      const it = catalogue().find((i) => i.id === d.add); const p = it && it.prices[Number(d.n)];
      if (!p) return;
      const have = left(p.key);
      if (have !== null && onBill(p.key) >= have) return toast(have === 0 ? `${it.name} is sold out.` : `Only ${have} left of ${it.name}.`, true);
      return addLine(p.key, it.name, p.label, p.price);
    }
    if (d.qty) {
      const l = S.bill.lines[Number(d.i)]; if (!l) return;
      const have = l.key ? left(l.key) : null;
      if (Number(d.qty) > 0 && have !== null && onBill(l.key) >= have) return toast(`Only ${have} left of ${l.name}.`, true);
      l.qty += Number(d.qty); if (l.qty < 1) S.bill.lines.splice(Number(d.i), 1);
      return changed();
    }
    if (d.del) { S.bill.lines.splice(Number(d.del), 1); return changed(); }
    if (d.pay) { S.bill.payment = d.pay; return paintCart(); }
    if (d.tabOpen) { if (await leaveBill()) openTab(d.tabOpen); return; }
    if (d.billOrder) return billOrder(d.billOrder);
    if (d.printOrder) return printOrderBill(S.orders.find((v) => v.id === d.printOrder) || ((S.bills && S.bills.orders) || []).find((v) => v.id === d.printOrder), true);
    if (d.print) return print(paperRows(), d.print, S.open.label);
    if (d.open) { try { const b = await api('GET', `/api/desk/bills/${d.open}`); openPaper(billRows(b, true), { label: b.no, bill: b, cancelId: S.me.role === 'admin' && !b.cancelled ? b.id : '' }); } catch (err) { toast(err.message, true); } return; }
    if (d.cancel) {
      const reason = window.prompt('Why is this bill cancelled? It stays in the list, marked cancelled.');
      if (!reason) return;
      try { await api('POST', `/api/admin/bills/${d.cancel}/cancel`, { reason }); await show('bills'); toast('Bill cancelled.'); } catch (err) { toast(err.message, true); }
      return;
    }
    if (d.unstock) { try { S.setup.stock = (await api('POST', '/api/desk/stock', { key: d.unstock, left: null })).stock; show('stock'); } catch (err) { toast(err.message, true); } return; }
    if (d.do === 'pay') return openPay();
    if (d.do === 'print-bill') { $('sheet').hidden = true; return printBillNow(); }
    if (d.printTab) { if (S.tab === 'new' && S.bill.tabId !== d.printTab && !(await leaveBill())) return; if (!openTab(d.printTab)) return; return printBillNow(); }
    if (d.do === 'pay-qr') { const rec = $('pay-rec'); if (rec) S.bill.received = rec.value; const k = $('pay-keep'); if (k) S.pay.keep = k.checked; return openQr(); }
    if (d.do === 'qr-back') return closeQr();
    if (d.do === 'fpq-back') { const r = FPQ.ref; closeQr(); if (r) api('POST', `/api/desk/fonepay/${encodeURIComponent(r)}/cancel`, {}).catch(() => {}); FPQ.ref = ''; return; }
    if (d.do === 'fpq-printed') { const r = FPQ.ref; const t = FPQ.total; const dd = FPQ.done; closeQr(); if (r) api('POST', `/api/desk/fonepay/${encodeURIComponent(r)}/cancel`, {}).catch(() => {}); return openQr(t, dd === 'qr-done' ? undefined : dd, dd === 'settle-done' && S.settle ? S.settle.method : undefined, true); }
    if (d.do === 'fpq-new') { const t = FPQ.total; const dd = FPQ.done; return openFpQr(t, dd, dd === 'settle-done' && S.settle ? S.settle.method : S.pay.method); }
    if (d.do === 'qr-done') { closeQr(); const b0 = S.bill; b0.payment = S.pay.method; $('sheet').hidden = true; return saveBill(true, S.pay.keep); }
    if (d.do === 'pay-later') { closeQr(); $('sheet').hidden = true; return saveBill(true, false, true); }
    if (d.settle) return openSettle(d.settle);
    if (d.setm) { S.settle.method = d.setm; paintSettle(); if (fpOnCounter(d.setm)) openQr(S.settle.bill.total, 'settle-done', d.setm); return; }
    if (d.do === 'settle-qr') { const r = $('set-rec'); if (r) S.settle.received = r.value; return openQr(S.settle.bill.total, 'settle-done', S.settle.method); }
    if (d.do === 'settle-done') return doSettle();
    if (d.do === 'pay-done') return doPay(true);
    if (d.do === 'pay-noprint') return doPay(false);
    if (d.do === 'send-delivery') return sendDelivery();
    if (d.do === 'pin-map') return openPinMap();
    if (d.do === 'pin-clear') { S.bill.loc = null; S.bill.km = null; return changed(); }
    if (d.do === 'share-order') return shareOrder(d.id);
    if (d.do === 'save-order') { if ((await saveTab()) === true) toast(`${billTitle()}: order saved.`); return; }
    if (d.do === 'takeaway') return newTakeaway();
    if (d.do === 'later') return newLater();
    if (d.do === 'repeat') { S.bill.lines = (S.last || []).map((l) => ({ ...l })); return changed(); }
    if (d.do === 'wa') return sendWhatsApp();
    if (d.do === 'summary') return showSummary();
    if (d.sumDay) return showSummary(d.sumDay);
    if (d.do === 'sum-share' || d.do === 'sum-print') {
      try {
        const headers = window.PM_TOKEN ? { 'X-PM-Auth': window.PM_TOKEN } : {};
        const text = await (await fetch(`/api/desk/summary.txt?day=${S.sumDay || ''}`, { headers, credentials: 'same-origin' })).text();
        if (d.do === 'sum-print') return print(text.split('\n').map((l) => ['text', l]), IN_APP ? 'app' : 'win', 'summary');
        const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
        if (IN_APP) toApp({ type: 'open', url }); else window.open(url, '_blank');
      } catch (err) { toast(err.message, true); }
      return;
    }
    if (['cash-open', 'cash-out', 'cash-close'].includes(d.do)) return cashDo(d.do);
    if (d.i) return infoPop(d.i);
    if (d.entry) { const [k, id] = d.entry.split(':'); return entrySheet(k, id); }
    if (d.do === 'last30') return last30Sheet();
    if (d.do === 'dep-add' || d.depEdit || d.depDel) return depositDo(d);
    if (['ver-release', 'ver-testers', 'ver-reload'].includes(d.do)) return versDo(d.do);
    if (d.do === 'open-phones') return show('phones');
    if (d.do === 'ring-test') {
      t.disabled = true;
      try {
        const r = await api('POST', '/api/admin/phones/test-ring', { id: d.id });
        toast(r.ok ? 'Sent. Google / Apple accepted it: the phone should ring now. If it does not, the phone\'s own settings stop it.' : `Not delivered: ${r.error}`);
        S.ring = await api('GET', '/api/admin/first-ring');
        if (S.tab === 'setup') $('view').innerHTML = setupView();
      } catch (e) { toast(e.message); }
      t.disabled = false;
      return;
    }
    if (d.do === 'hand-add' || d.handOk || d.handDiff || d.handEdit || d.handDel) return handDo(d);
    if (d.do === 'exp-add') return openExpense();
    if (d.expEdit || d.expDel) return expenseDo(d);
    if (d.bank) { try { S.bank = await api('POST', '/api/admin/bank-seen', { day: S.bank.day, payment: d.bank, on: d.on === '1' }); if (S.tab === 'cash') $('view').innerHTML = cashView(); } catch (err) { toast(err.message, true); } return; }
    if (d.do === 'ring-save') {
      const f = $('ring-form');
      try { S.ring = await api('PUT', '/api/admin/first-ring', { staffId: f.staffId.value, sec: Number(f.sec.value), driver: f.driver.checked }); toast(S.ring.staffId ? 'Saved. New online orders ring that login first.' : 'Saved. Every phone rings at once.'); show('setup'); } catch (err) { toast(err.message, true); }
      return;
    }
    if (d.do === 'move') {
      if (!(await leaveBill())) return;
      const n = Number(S.setup.tables) || 5;
      const v = await ask({ title: 'Move to which table?', text: 'If that table has an order, the two become one.', options: Array.from({ length: n }, (x, i) => String(i + 1)).filter((x) => Number(x) !== S.bill.tableNo) });
      if (!v) return;
      try { const r = await api('POST', `/api/desk/tabs/${S.bill.tabId}/move`, { table: Number(v) }); await loadTabs(); openTab(r.id); toast(`Now on table ${v}.`); } catch (err) { if (err.code === 'gone') await closedElsewhere(err); else toast(err.message, true); }
      return;
    }
    if (d.do === 'collected') { try { await api('DELETE', `/api/desk/tabs/${S.bill.tabId}?done=1`); } catch (err) { return toast(err.message, true); } S.bill = fresh(); S.pts = null; S.cartOpen = false; await loadTabs(); changed(false); return toast('Collected.'); }
    if (d.do === 'new-item') {
      const v = await ask({ title: 'Add an item', text: 'It shows in billing for all staff. It is never shown on the website or in the customers\' app.', fields: [{ name: 'name', label: 'Name', required: true }, { name: 'price', label: 'Price in Rs', type: 'number', required: true }, { name: 'group', label: 'Section (for example Party, Other)', list: groups(), value: (S.secs || [])[S.sec] && !/^__/.test(((S.secs || [])[S.sec] || {}).id || '') ? S.secs[S.sec].name : 'Other' }], ok: 'Add it' });
      if (!v) return;
      try { const r = await api('POST', '/api/desk/items', { name: v.name, price: Number(v.price), group: v.group }); S.setup.items = r.items; S.cat0 = null; paintItems(); addLine(`${r.item.id}|`, r.item.name, '', Number(r.item.price)); toast(r.existed ? 'That item was already on the list. Added to the order.' : 'Item added for all staff, and to this order.'); } catch (err) { toast(err.message, true); }
      return;
    }
    if (d.do === 'clear') { S.bill = fresh(); S.pts = null; changed(false); return; }
    if (d.do === 'drop-tab' || d.drop) {
      const id = d.drop || S.bill.tabId;
      const tab = S.tabs.find((v) => v.id === id);
      const why = await ask({ title: `Delete the order of ${tab ? (tab.kind === 'table' ? `Table ${tab.table}` : tab.title) : billTitle()}?`, text: 'Everything on it is removed. Why?', options: ['Customer left', 'Entered by mistake', 'Customer changed their mind'], input: 'Another reason' });
      if (!why) return;
      let del; try { del = await api('DELETE', `/api/desk/tabs/${id}?reason=${encodeURIComponent(why)}`); } catch (err) { return toast(err.message, true); }
      if (S.bill.tabId === id) { S.bill = fresh(); S.pts = null; S.cartOpen = false; }
      await loadTabs(); if (S.tab === 'orders') $('view').innerHTML = ordersView(); else changed(false);
      return del.gone && del.gone.how !== 'deleted' ? toast(`Nothing to delete: ${del.gone.how === 'paid' ? `it was already paid (bill ${del.gone.billNo}, ${del.gone.name})` : 'it was already closed on another phone'}.`, true) : toast('Order deleted.');
    }
    if (d.do === 'cancel-online' || d.cancelOnline) {
      const id = d.cancelOnline || S.bill.orderId;
      const why = await ask({ title: `Cancel order ${id}?`, text: 'The customer sees the reason on their order page.', options: ['Customer did not answer', 'Customer asked', 'Item not available'], input: 'Another reason' });
      if (!why) return;
      const key = { 'Customer did not answer': 'noanswer', 'Customer asked': 'asked', 'Item not available': 'nostock' }[why];
      try { await api('POST', `/api/desk/orders/${encodeURIComponent(id)}/cancel`, key ? { reason: key } : { reason: 'other', note: why }); } catch (err) { return toast(err.message, true); }
      if (S.bill.orderId === id) { S.bill = fresh(); S.pts = null; S.cartOpen = false; }
      await loadOrders(); if (S.tab === 'orders') $('view').innerHTML = ordersView(); else changed(false);
      return toast('Order cancelled.');
    }
    if (d.do === 'open-cart') { S.cartOpen = true; paintDock(); window.scrollTo(0, 0); return; }
    if (d.do === 'close-cart') { S.cartOpen = false; paintDock(); return; }
    if (d.do === 'guest-pick') { const f = $('guest-file'); if (f) f.click(); return; }
    if (d.do === 'guest-clear') { S.guest = null; if (S.open) paintPaper(); return; }
    if (d.do === 'close-sheet') { $('sheet').hidden = true; return; }
    if (d.do === 'owner-no') { clearInterval(S.apT); if (S.ownerDone) S.ownerDone(''); return; }
    if (d.do === 'owner-ask') {
      const t0 = totals(S.bill);
      try {
        const a = await api('POST', '/api/desk/approvals', { percent: t0.subtotal ? t0.discount / t0.subtotal * 100 : 0, amount: t0.discount, total: t0.subtotal, what: billTitle() });
        const w = $('owner-wait'); if (w) { w.hidden = false; w.textContent = "Asked. The owner's phone rings; waiting for her answer…"; }
        clearInterval(S.apT);
        S.apT = setInterval(async () => {
          try {
            const r = await api('GET', `/api/desk/approvals/${a.id}`);
            if (r.status === 'approved') { clearInterval(S.apT); toast('The owner approved the discount.'); if (S.ownerDone) S.ownerDone({ approvalId: a.id }); }
            if (r.status === 'refused') { clearInterval(S.apT); toast('The owner refused the discount.', true); if (S.ownerDone) S.ownerDone(''); }
          } catch (err) { /* keep waiting */ }
        }, 3000);
      } catch (err) { toast(err.message, true); }
      return;
    }
    if (d.range) { try { await loadTotals(d.range, (S.totals || {}).from, (S.totals || {}).to); if (!$('sheet').hidden) totalsSheet(); else $('view').innerHTML = billsView(); } catch (err) { toast(err.message, true); } return; }
    if (d.do === 'day-report') { if (S.bills) openPaper(reportRows(S.bills), { label: 'report' }); return; }
    if (d.day) { try { await loadBills(d.day); $('view').innerHTML = billsView(); } catch (err) { toast(err.message, true); } return; }
    if (d.bf) { S.bf = d.bf; $('view').innerHTML = billsView(); return; }
    if (d.do === 'waiting') return waitingSheet();
    if (d.do === 'totals') { try { await loadTotals(S.range || 'week'); } catch (err) { return toast(err.message, true); } return totalsSheet(); }
    if (d.do === 'test-print') {
      const now = new Date().toISOString();
      return openPaper(billRows({ no: 'TEST', at: now, table: '4', customer: { name: 'Test customer', pan: '123456789', phone: '' }, lines: [{ name: 'Coconut Snow White Cheese Cake', label: 'Slice', price: 290, qty: 1 }, { name: 'Cappuccino', label: 'Large', price: 220, qty: 2 }], subtotal: 730, discount: { kind: 'percent', value: 10, amount: 73 }, total: 657, payment: 'Cash', received: 1000, change: 343, note: 'This is a test. Save the set-up first to try new settings.' }, false), { label: 'TEST' });
    }
    if (d.do === 'vibe') { try { localStorage.setItem('pm_vibe', vibeOn() ? 'off' : 'on'); } catch (err) { /* private mode */ } paintVibe(); buzz(); return; }
    if (d.do === 'logo-own') { document.querySelector('#setup-form [name=logo]').value = ''; S.setup.logo = ''; await loadLogo(); document.querySelector('.logo-now').innerHTML = S.logo ? `<img src="${S.logo.url}" alt="">` : ''; toast('Press "Save the set-up" to keep it.'); return; }
    if (d.do === 'add-row') { document.querySelector('#extra tbody').insertAdjacentHTML('beforeend', rowHtml({})); return; }
    if (d.do === 'del-row') { t.closest('tr').remove(); return; }
  });
  // A photo that does not load leaves the item's first letter.
  document.addEventListener('error', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.parentNode && t.parentNode.classList.contains('th')) t.remove(); }, true);
  document.addEventListener('toggle', (e) => { if (e.target.classList && e.target.classList.contains('more')) S.moreOpen = e.target.open; }, true);
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'q') { S.q = t.value; S.sec = 0; return paintItems(); }
    if (t.id === 'spq') { S.spq = t.value; const pos = t.selectionStart; $('view').innerHTML = stockView(); const n = $('spq'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) { /* search box */ } } return; }
    if (t.id === 'bq') { S.bq = t.value; const pos = t.selectionStart; $('view').innerHTML = billsView(); const n = $('bq'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (err) { /* old web view */ } } return; }
    if (t.id === 'pay-rec') { const tot = totals(S.bill).total; const c = $('pay-change'); if (c) c.value = Number(t.value) > tot ? rs(money(Number(t.value) - tot)) : ''; return; }
    if (t.dataset.f) {
      const f = t.dataset.f;
      S.bill[f] = t.value;
      if (S.bill.tabId) S.bill.dirty = true;
      if (f === 'dValue' || f === 'dKind') S.bill.dWheel = false;
      if (f === 'phone') { clearTimeout(S.pt); S.pt = setTimeout(lookPoints, 500); }
      // The totals depend on these; redraw after a pause and put the cursor back.
      if (['dValue', 'received', 'usePoints'].includes(f)) { clearTimeout(S.rt); S.rt = setTimeout(() => { const had = document.activeElement === t; paintCart(); paintDock(); if (had) { const n = document.querySelector(`[data-f="${f}"]`); if (n) n.focus(); } }, 700); }
    }
  });
  document.addEventListener('change', async (e) => {
    // Build of 9 Dec 2026: the two ring switches save at once (owner only).
    const opt = e.target.closest && e.target.closest('[data-ring-opt]');
    if (opt) {
      try { S.setup = await api('PUT', '/api/admin/bill-setup', { [opt.dataset.ringOpt]: opt.checked }); toast('Saved.'); } catch (err) { opt.checked = !opt.checked; toast(err.message, true); }
      return;
    }
    const t = e.target;
    if (t.dataset.f === 'dKind') { S.bill.dKind = t.value; S.bill.dWheel = false; paintCart(); paintDock(); }
    if ((t.id === 'tot-from' || t.id === 'tot-to') && $('tot-from').value && $('tot-to').value) { try { await loadTotals('custom', $('tot-from').value, $('tot-to').value); if (!$('sheet').hidden) totalsSheet(); else $('view').innerHTML = billsView(); } catch (err) { toast(err.message, true); } }
    if (t.id === 'day' && t.value) { try { await loadBills(t.value); $('view').innerHTML = billsView(); } catch (err) { toast(err.message, true); } }
    if (t.id === 'bank-day' && t.value) { try { await loadMoney(t.value); if (S.tab === 'cash') $('view').innerHTML = cashView(); } catch (err) { toast(err.message, true); } }
    if (t.id === 'guest-file' && t.files && t.files[0]) {
      const file = t.files[0]; t.value = '';
      try { toast('Making the photo ready…'); S.guest = await guestDots(file); if (S.open) paintPaper(); } catch (err) { toast(err.message, true); }
      return;
    }
    // Version 2.0: a picture for a counter-only item (cigarettes, candles…), made small on the phone, then uploaded.
    if (t.id === 'item-pic' && t.files && t.files[0]) {
      const file = t.files[0]; t.value = '';
      try {
        toast('Uploading the picture…');
        const bmp = await createImageBitmap(file);
        const k = Math.min(1, 600 / Math.max(bmp.width, bmp.height));
        const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
        cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
        const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.85));
        const headers = { 'Content-Type': 'image/jpeg' }; if (window.PM_TOKEN) headers['X-PM-Auth'] = window.PM_TOKEN;
        const up = await fetch(`/api/desk/items/${encodeURIComponent(t.dataset.item)}/photo`, { method: 'POST', headers, body: blob });
        const data = await up.json().catch(() => ({}));
        if (!up.ok) throw new Error(data.error || 'Could not upload the picture.');
        S.setup.items = data.items; S.cat0 = null; $('sheet').hidden = true; paintItems(); toast('Picture saved for all staff.');
      } catch (err) { toast(err.message, true); }
      return;
    }
    if (t.id === 'logo-file' && t.files && t.files[0]) {
      const file = t.files[0];
      if (file.size > 8 * 1024 * 1024) return toast('That picture is too big. Use one under 8 MB.', true);
      try {
        const up = await fetch('/api/admin/upload', { method: 'POST', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file });
        const data = await up.json().catch(() => ({}));
        if (!up.ok) throw new Error(data.error || 'Could not upload the picture.');
        if (/\.svg$/.test(data.url)) throw new Error('Upload the logo as a PNG or JPG picture.');
        document.querySelector('#setup-form [name=logo]').value = data.url;
        S.setup.logo = data.url; await loadLogo();
        document.querySelector('.logo-now').innerHTML = S.logo ? `<img src="${S.logo.url}" alt="">` : '';
        toast('Logo uploaded. Press "Save the set-up" to keep it.');
      } catch (err) { toast(err.message, true); }
      return;
    }
    if (t.dataset.stock) { try { S.setup.stock = (await api('POST', '/api/desk/stock', { key: t.dataset.stock, left: t.value })).stock; toast('Saved.'); } catch (err) { toast(err.message, true); } }
  });
  document.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.id === 'ask-form') {
      if (!S.askDone) return;
      const v = f.querySelector('[name=v]');
      if (v) return S.askDone(v.value.trim());
      const out = {}; f.querySelectorAll('input[name]').forEach((i) => { out[i.name] = i.value.trim(); });
      S.askDone(out);
    } else if (f.id === 'line-form') {
      applyLine(f);
    } else if (f.id === 'owner-form') {
      if (S.ownerDone) S.ownerDone(f.pw.value);
    } else if (f.id === 'expense-form') {
      const method = (f.querySelector('input[name=method]:checked') || f.querySelector('input[name=method][type=hidden]') || {}).value;
      try { await api('POST', '/api/desk/expenses', { amount: Number(f.amount.value), what: f.what.value.trim(), method, note: f.note.value.trim() }); $('sheet').hidden = true; toast('Expense saved.'); if (S.tab !== 'cash') await show('cash'); else await repaintMoney(); } catch (err) { toast(err.message, true); }
    } else if (f.id === 'stock-form') {
      try { S.setup.stock = (await api('POST', '/api/desk/stock', { key: f.key.value, left: f.left.value })).stock; show('stock'); } catch (err) { toast(err.message, true); }
    } else if (f.id === 'gate-form') {
      try {
        await api('POST', '/api/auth/login', { username: f.username.value.trim(), password: f.password.value, remember: f.remember.checked });
        f.password.value = ''; $('gate').hidden = true; start();
      } catch (err) { $('gate-msg').textContent = err.message; }
    } else if (f.id === 'setup-form') {
      const items = [...document.querySelectorAll('#extra tbody tr')].map((tr) => { const g = (c) => tr.querySelector(`[data-c="${c}"]`).value; return { id: g('id'), name: g('name').trim(), group: g('group').trim(), price: Number(g('price')) }; }).filter((it) => it.name);
      try {
        S.setup = await api('PUT', '/api/admin/bill-setup', { header: f.header.value, footer: f.footer.value, paper: Number(f.paper.value), cols: Number(f.cols.value), margin: Number(f.margin.value), maxDiscount: Number(f.maxDiscount.value), tables: Number(f.tables.value), lowStock: Number(f.lowStock.value), ...(f.stockGroups.value.trim() ? { stockGroups: f.stockGroups.value.split(',').map((v) => v.trim()).filter(Boolean) } : {}), show: { miti: f.miti.checked, ad: f.ad.checked }, guestPhoto: f.guestPhoto.checked, thanks: f.thanks.value, logo: f.logo.value, logoText: f.logoText.value, logoWidth: Number(f.logoWidth.value) * 8, name: f.name.value, address: f.address.value, phone: f.phone.value, payments: f.payments.value.split(','), items });
        await loadLogo();
        toast('Set-up saved.'); show('setup');
      } catch (err) { toast(err.message, true); }
    } else if (f.id === 'csv-form') {
      window.location.href = `/api/admin/bills.csv?from=${f.from.value}&to=${f.to.value}`;
    }
  });
  $('logout').addEventListener('click', async () => { await api('POST', '/api/auth/logout').catch(() => {}); gate(''); });
  function paintVibe() { const b = $('vibe'); if (b) b.textContent = vibeOn() ? 'Vibration: on' : 'Vibration: off'; }

  // Where a link leads: #order=<id>, #tab=<id>[&add], #new=table:3 | takeaway | later, #stock, #bills, #orders, #cash,
  // #deposit, #bill=<id>, #setup. Used when the page opens, and by the staff app (version 1.13), which keeps this page
  // open all the time and calls window.PM_GO('<link>') instead of loading the page again: that is what makes Billing instant.
  async function route(hash, first) {
    const m = /^order=(.+)$/.exec(hash);
    const pr = /^print=(.+)$/.exec(hash); // next build (5 Dec 2026): the staff app's one-tap "Print bill" after Receive
    const nw = /^new=(.+)$/.exec(hash);
    const tb = /^tab=([^&]+)(&add|&print)?$/.exec(hash); // &print (14 Dec 2026): one-tap bill before payment
    // 2.0.2 (owner, 3 Dec 2026): tapping Billing in the staff app always opens the Billing home (the orders list),
    // not the page staff left. A table's order with changes is saved first, as when another order is opened.
    if (hash === 'home' && !first) {
      $('sheet').hidden = true; closeQr();
      if (S.tab === 'new' && !(await leaveBill())) return;
      await Promise.all([loadOrders(), loadTabs()]);
      await show('orders'); window.scrollTo(0, 0);
      return;
    }
    if (!first) {
      if (!hash) return; // just "Billing": the page stays as the staff left it
      $('sheet').hidden = true; closeQr();
      // A table's order with changes is saved before another order is opened (as when staff tap another table).
      if ((m || pr || nw || tb) && S.tab === 'new' && !(tb && S.bill.tabId === tb[1]) && !(await leaveBill())) return;
      await Promise.all([loadOrders(), loadTabs()]);
    }
    if (pr) {
      // An unpaid delivery or pickup: its bill is made and printed at once as "pay later" (the rider or the counter
      // takes the money). Anything else opens as before.
      if (first) await Promise.all([loadOrders(), loadTabs()]).catch(() => {});
      const o = S.orders.find((v) => v.id === decodeURIComponent(pr[1]));
      if (!o) { await show('orders'); toast('That order is not in the list any more.', true); } else await printOrderBill(o, true);
    } else if (m) {
      const o = S.orders.find((v) => v.id === m[1]);
      if (o && toBill(o)) billOrder(m[1]); else { await show('orders'); if (o) await printOrderBill(o, false); }
    } else if (hash === 'supplies' || hash === 'shopping') { S.stockPart = 'supplies'; await show('stock'); } else if (['stock', 'bills', 'orders', 'cash'].includes(hash) || (['setup', 'phones'].includes(hash) && S.me.role === 'admin')) await show(hash);
    else if (hash === 'deposit') { await show('cash'); depositDo({ do: 'dep-add' }); }
    else if (hash === 'handover') { await show('cash'); if (S.me.role !== 'admin') handDo({ do: 'hand-add' }); }
    else if (hash === 'expense') { await show('cash'); openExpense(); }
    else if (hash === 'summary') { await show('bills'); showSummary(); }
    else if (/^bill=/.test(hash)) { await show('bills'); try { const bl = await api('GET', `/api/desk/bills/${encodeURIComponent(hash.slice(5))}`); openPaper(billRows(bl, true), { label: bl.no }); } catch (e) { toast(e.message, true); } }
    else if (!nw && !tb) await show('orders');
    else {
      if (first || S.tab !== 'new') await show('new');
      // #tab=<id>&add (staff app "+ Add items"): the menu, with the table's order already open in the bar.
      if (tb && tb[2] === '&print') { if (S.bill.tabId === tb[1] || openTab(tb[1])) await printBillNow(); else toast('That order is not open any more.', true); }
      else if (tb) { if (S.bill.tabId === tb[1] || openTab(tb[1])) { S.cartOpen = !tb[2]; document.body.classList.toggle('cart-open', S.cartOpen); paintCart(); paintDock(); if (tb[2]) toast(`${billTitle()}: tap a price to add it to the order.`); } }
      else if (nw && /^table:\d+$/.test(nw[1])) await pickTable(Number(nw[1].slice(6)));
      else if (nw && nw[1] === 'later') await newLater();
      else if (nw && nw[1] === 'delivery') await newDelivery();
      else if (nw && nw[1] === 'takeaway' && !first) await newTakeaway();
    }
  }
  // The staff app calls these on its always-open billing page.
  let going = Promise.resolve();
  const working = () => { const b = S.bill; const sh = $('sheet'); return Boolean((sh && !sh.hidden) || (b && b.lines.length && (!b.saved || b.dirty))); };
  window.PM_BUSY = working;
  // The phone's Back button inside the staff app (1.15): it closes what is open on this page (the payment QR, a sheet,
  // the open order); when nothing is open the app itself goes back to the Counter.
  window.PM_BACK = () => {
    const sh = $('sheet');
    let handled = true;
    if ($('qrbox')) closeQr();
    else if (sh && !sh.hidden) { if (S.askDone) S.askDone(null); else if (S.ownerDone) S.ownerDone(null); else sh.hidden = true; }
    else if (S.tab === 'new' && S.cartOpen) { S.cartOpen = false; paintDock(); }
    else handled = false;
    if (IN_APP) toApp({ type: 'back', handled });
    return handled;
  };
  // Version 2.0: the staff app's Settings reach this page: night look, print the bill by itself, and copies.
  const PREF = { night: false, autoPrint: true, copies: 1 };
  window.PM_PREFS = (p) => { Object.assign(PREF, p || {}); document.documentElement.classList.toggle('night', Boolean(PREF.night)); };
  if (window.PM_SETTINGS) window.PM_PREFS(window.PM_SETTINGS);
  window.PM_GO = (hash) => { if (!S.ready) { S.pending = String(hash || ''); return; } going = going.then(() => route(String(hash || ''), false)).catch(() => {}); };
  window.PM_FOCUS = () => { if (!S.ready) return; loadOrders(); loadTabs(); if (S.tab === 'bills') show('bills'); else if (S.tab === 'cash') show('cash'); };
  async function start() {
    let me;
    try { me = await api('GET', '/api/auth/me'); } catch (e) { return; }
    if (!me.role || me.role === 'driver') return gate(me.role === 'driver' ? 'Billing is for counter staff.' : '');
    S.me = me;
    $('gate').hidden = true;
    $('who').textContent = me.name ? `· ${me.name}` : '';
    $('to-admin').hidden = me.role !== 'admin' || IN_APP;
    $('tab-setup').hidden = me.role !== 'admin';
    $('vibe').hidden = IN_APP || !navigator.vibrate; // the app has its own vibration setting
    paintVibe();
    if (IN_APP) { $('to-counter').hidden = true; $('logout').hidden = true; }
    try { [S.content, S.setup] = await Promise.all([api('GET', '/api/content'), api('GET', '/api/desk/bill-setup')]); } catch (e) { return toast(e.message, true); }
    api('GET', '/api/spin').then((w) => { S.wheel = w; }).catch(() => {});
    await loadLogo();
    await Promise.all([loadOrders(), loadTabs(), loadFreq()]);
    const hash = decodeURIComponent(window.location.hash.slice(1));
    if (hash) window.history.replaceState(null, '', window.location.pathname);
    await route(hash, true);
    S.ready = true;
    if (S.pending) { const h = S.pending; S.pending = ''; window.PM_GO(h); }
    // The staff app updates itself only when nothing is being worked on: it is told while an order has lines that are
    // not saved yet or a sheet (payment, the paper, a form) is open.
    if (IN_APP) { let was = null; setInterval(() => { const on = working(); if (on !== was) { was = on; toApp({ type: 'busy', on }); } }, 2000); }
    clearInterval(S.poll); S.poll = setInterval(() => { loadOrders(); loadTabs(); }, 15000);
    clearInterval(S.poll3); S.poll3 = setInterval(async () => { await loadFreq(); }, 10 * 60000);
    clearInterval(S.poll2); S.poll2 = setInterval(refresh, 60000);
  }
  // 4 Dec sweep: mark typing so the empty bottom bar steps aside for the keyboard
  const isField = (el) => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit'].includes(el.type)));
  document.addEventListener('focusin', (e) => { if (isField(e.target)) document.body.classList.add('typing'); });
  document.addEventListener('focusout', () => setTimeout(() => { if (!isField(document.activeElement)) document.body.classList.remove('typing'); }, 0));
  window.PM_BILL = { rowsBytes, billRows, loadLogo, guestDots, paperRows, openPaper, state: S }; // for tests
  start();
})();
