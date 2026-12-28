// What Billing does with the cafe's server: open orders (kept as "tabs" there), printed bills, payments. The rules for the
// same order open on two devices are the website's: nothing added is lost, and nothing is paid twice.
import { del, get, post, put } from '../../core/api';
import { change as show, refresh } from '../../core/live';
import { toast } from '../../ui';
import { addLines, badPan, badPhone, cash, cents, copyLines, discountFault, discountOf, fees, fresh, fromTab, joinTab, kindOf, newHere, notOn, phone10, pointsFault, sameAsPrinted, tabId, takeTab, titleOf, totals } from './rules';
import { bill, change, clear, hands, lookPoints, open, remember, dropSide } from './store';
import { asking, choose } from './Choice';

export const TABS = '/api/desk/tabs';
export const ORDERS = '/api/desk/orders';
export const SETUP = '/api/desk/bill-setup';
export const OFTEN = '/api/desk/frequent';
export const BILLS = '/api/desk/bills';
const tabUrl = (id) => `${TABS}/${encodeURIComponent(id)}`;

async function loadTabs() { const list = await get(TABS); show(TABS, () => list); return list; }
export async function loadOrders() { const list = await get(ORDERS); show(ORDERS, () => list); return list; }

/* ---------- following other devices ---------- */
// The list of open orders was read again. When the order on this screen was changed, paid or deleted elsewhere, it follows.
export async function follow(list) {
  const same = () => { const b = bill(); return b.tabId && b.saved && !b.dirty && !b.sent && !hands.busy && !hands.paying && !asking() ? b : null; };
  const b = same();
  if (!b || !list) return;
  const t = list.find((v) => v.id === b.tabId);
  const billOf = (v) => (v && v.bill && !v.bill.stale ? v.bill.id : '');
  if (t && t.at === b.tabAt && billOf(t) === billOf({ bill: b.printed })) return;
  // The list may be older than what was just saved here, so it is asked once more before anything changes.
  let now; try { now = await loadTabs(); } catch (e) { return; }
  if (same() !== b) return;
  const n = now.find((v) => v.id === b.tabId);
  if (n) {
    // Its bill was printed on another device: that bill's discount and points are the order's now.
    const { dKind, dValue, dReason, dWheel, usePoints, phone, name, pan, note } = fromTab(n);
    const other = billOf(n) && billOf(n) !== billOf({ bill: b.printed }) ? { dKind, dValue, dReason, dWheel, usePoints } : {};
    if (phone10(phone) !== phone10(b.phone)) change({ phone }, false); // first: another number takes the points off
    change({ ...takeTab(b, n), name, pan, note, phone, ...other }, false);
    return;
  }
  clear();
  toast(`${titleOf(b)} was closed on another device.`);
}

/* ---------- an open order ---------- */
// This order cannot be saved: it was closed elsewhere, or its table got another order first. What was added here goes where
// she says. true = the order is left, 'moved' = the added items are on another order now, null = she stays here.
async function closedElsewhere(e) {
  const b = bill();
  const add = newHere(b);
  const gone = e.data && e.data.gone;
  const list = await loadTabs().catch(() => []);
  const other = gone && gone.into ? list.find((t) => t.id === gone.into) : b.kind === 'table' ? list.find((t) => t.kind === 'table' && t.table === b.tableNo && t.id !== b.tabId && !t.paid) : null;
  if (!add.length) { clear(); toast(e.message, 'bad'); return true; }
  const join = other ? `Add them to ${other.title}` : 'Make a new order with them';
  const drop = 'Leave them out';
  const v = await choose({ title: 'This order was closed', text: `${e.message} Added here and not saved: ${add.map((l) => `${l.qty} × ${l.name}${l.label ? ` (${l.label})` : ''}`).join(', ')}.`, options: [join, drop], bad: drop });
  if (!v) return null;
  if (v === drop) { clear(); return true; }
  if (other) { const o = fromTab(other); open({ ...o, lines: addLines(o.lines, add), dirty: true }); } else open({ ...fresh(), ...b, ref: fresh().ref, lines: add, base: [], tabId: tabId(), tabAt: '', saved: false, dirty: true, paid: '', paidRef: null, sent: null, qrs: [], printed: null, dValue: '', dReason: '', dWheel: false, usePoints: '' });
  const ok = await saveTab();
  if (ok === true) toast(`${titleOf(bill())}: saved with the added items.`);
  return ok ? 'moved' : ok;
}
const WHY = ['Tapped by mistake', 'Customer changed their mind', 'Not available'];
// Is less of anything on the order than when it was saved? Extras do not count.
const fewer = (b) => { const n = {}; const id = (l) => l.key || l.name; b.lines.forEach((l) => { n[id(l)] = (n[id(l)] || 0) + l.qty; }); b.base.forEach((l) => { n[id(l)] = (n[id(l)] || 0) - l.qty; }); return Object.values(n).some((v) => v < 0); };
// Keeps the order on the server. true = saved, 'moved' = saved on another order, null = she stays here, false = not possible now.
export async function saveTab(reason) {
  const b = bill();
  if (!b.tabId) return false;
  if (b.sent) { const v = await lookSent(); if (v) return v === 'unknown' ? false : 'moved'; }
  if (!b.lines.length) { toast('Add at least one item first.', 'bad'); return false; }
  hands.busy = true;
  try {
    const t = await put(tabUrl(b.tabId), {
      title: b.tabTitle, kind: kindOf(b.kind), table: b.tableNo, schedule: b.schedule, name: b.name, pan: b.pan, phone: b.phone, note: b.note, reason, paid: b.paid,
      ...(b.kind === 'delivery' ? { fee: cents(b.fee), address: b.address, loc: b.loc, km: b.km, payBefore: b.payBefore, feeTyped: b.feeTyped } : {}),
      lines: b.lines.map(({ key, name, label, price, qty, note }) => ({ key, name, label, price, qty, note })),
      ...(b.saved && b.tabAt && !b.paid ? { base: b.tabAt } : {}),
    });
    // Anything tapped while it was being saved stays "not saved yet".
    change((n) => ({ saved: true, tabAt: t.at || '', base: copyLines(b.lines), dirty: n !== b, openedAt: t.openedAt || '', byName: t.byName || '' }), false);
    await loadTabs().catch(() => {});
    return true;
  } catch (e) {
    if (e.code === 'reason') {
      // For the server an item with another extra is another item. Nothing left the order then: the reason is known.
      if (!fewer(b)) return saveTab('Extras changed');
      const why = await choose({ title: 'Why is it taken off the order?', text: ((e.data && e.data.removed) || []).map((x) => `${x.qty} × ${x.name}`).join(', '), options: WHY, other: 'Another reason' });
      return why ? saveTab(why) : null;
    }
    if (e.code === 'changed' && e.data.tab) {
      const { name, pan, note, phone } = fromTab(e.data.tab);
      change((v) => ({ ...joinTab(v, e.data.tab), name: v.name || name, pan: v.pan || pan, note: v.note || note, ...(v.phone ? {} : { phone }) }), false);
      toast('Another device changed this order too. Both changes are on it now.');
      return bill().dirty ? saveTab(reason) : true;
    }
    if (e.code === 'gone' || e.code === 'busy') { const r = await closedElsewhere(e); return r === true ? 'moved' : r; }
    toast(e.message, 'bad');
    return false;
  } finally { hands.busy = false; }
}
// Makes a plain takeaway an order that stays in the list.
const keepTakeaway = () => { const hm = new Date(Date.now() + 345 * 60e3).toISOString().slice(11, 16); const [h, m] = hm.split(':').map(Number); change((b) => ({ tabId: tabId(), kind: 'tab', dirty: true, tabTitle: `Takeaway ${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}${b.name ? ` ${b.name}` : ''}`.slice(0, 30) }), false); };
// Before going to another order: what is on this one is kept. She is never locked in.
export async function leave({ next } = {}) {
  const b = bill();
  if (!b.lines.length && !(b.saved && b.dirty)) return true;
  while (bill().sent) {
    const v = await lookSent(); // eslint-disable-line no-await-in-loop
    if (v && v !== 'unknown') return true;
    if (!v) break;
    const again = 'Try again'; const out = 'Leave it';
    const say = await choose({ title: 'Is the bill saved?', text: `The cafe did not answer when the bill of ${cash(b.sent.total)} was saved, so it may be saved already. ${b.tabId || b.orderId ? 'It is asked again when this order is opened.' : 'Look in Bills before you make it again.'}`, options: [again, out], bad: out }); // eslint-disable-line no-await-in-loop
    if (!say) return false;
    if (say === out) { clear(); return true; }
  }
  if (!b.tabId) { if (!next || b.orderId) return true; keepTakeaway(); }
  if (!bill().dirty || b.paid) return true;
  for (;;) {
    const ok = bill().lines.length ? await saveTab() : false; // eslint-disable-line no-await-in-loop
    if (ok) return true;
    if (ok === null) return false;
    const again = 'Try again'; const out = 'Leave without saving';
    const v = await choose({ title: `${titleOf(b)} is not saved`, text: b.lines.length ? 'It could not be saved just now. What was changed here would be lost.' : 'Everything was taken off. To remove the whole order, open it and choose Delete this order.', options: b.lines.length ? [again, out] : [out], bad: out }); // eslint-disable-line no-await-in-loop
    if (!v) return false;
    if (v === out) { clear(); return true; }
  }
}

/* ---------- starting and opening ---------- */
export async function startTable(n, tabs) {
  if (bill().kind === 'table' && bill().tableNo === n && bill().tabId) return true;
  if (!(await leave({ next: true }))) return false;
  const t = (tabs || []).find((v) => v.kind === 'table' && v.table === n);
  open(t ? fromTab(t) : fresh({ kind: 'table', tableNo: n, table: String(n), tabId: tabId(), tabTitle: `Table ${n}` }));
  return true;
}
export async function openTab(t) {
  if (bill().tabId === t.id) return true;
  if (!(await leave({ next: true }))) return false;
  open(fromTab(t)); return true;
}
export async function startNew(over) { if (!(await leave({ next: true }))) return false; open(fresh(over)); return true; }
export const laterBill = (v) => ({ kind: 'later', schedule: { date: v.date, time: v.time }, name: v.name.trim(), phone: v.phone.trim(), tabId: tabId(), tabTitle: `Takeaway ${v.time} ${v.name.trim()}`.slice(0, 30) });
export const deliveryBill = (v, content) => ({ kind: 'delivery', name: v.name.trim(), phone: v.phone.trim(), address: v.address.trim(), fee: fees(content).near, tabId: tabId(), tabTitle: `Delivery ${v.name.trim()}`.slice(0, 30) });

/* ---------- moving, deleting, collecting ---------- */
export async function moveTo(n) {
  if (bill().dirty && (await saveTab()) !== true) return false;
  const was = bill(); const off = totals(was);
  try {
    const t = await post(`${tabUrl(bill().tabId)}/move`, { table: n });
    const joined = t.id !== bill().tabId;
    open(fromTab(t)); if (joined) dropSide(was);
    loadTabs().catch(() => {});
    toast(joined ? `Joined with the order of table ${n}.${off.discount || off.points ? ` ${[off.discount && `The discount of ${cash(off.discount)}`, off.points && `the ${off.usePoints} points`].filter(Boolean).join(' and ').replace(/^t/, 'T')} did not come along: give it again if it still holds.` : ''}` : `Moved to table ${n}.`);
    return true;
  } catch (e) { if (e.code === 'gone') await closedElsewhere(e); else toast(e.message, 'bad'); return false; }
}
export async function deleteTab(t) {
  const why = await choose({ title: `Delete the order of ${t.title}?`, text: `${t.lines.map((l) => `${l.qty} × ${l.name}`).join(', ')}. ${t.bill ? `Its bill ${t.bill.no} is cancelled with it. ` : ''}Choose the reason; it is kept in the desk log.`, options: ['Customer left', 'Entered by mistake', 'Customer changed their mind'], other: 'Another reason', otherYes: 'Delete the order' });
  if (!why) return false;
  try {
    const r = await del(`${tabUrl(t.id)}?reason=${encodeURIComponent(why)}`);
    if (bill().tabId === t.id) clear();
    await loadTabs().catch(() => {});
    refresh(BILLS);
    toast(r.gone ? `${t.title} was already closed on another device.` : `Order of ${t.title} deleted.`);
    return true;
  } catch (e) { toast(e.message, 'bad'); return false; }
}
export async function collected(t) {
  try { await del(`${tabUrl(t.id)}?done=1`); if (bill().tabId === t.id) clear(); await loadTabs().catch(() => {}); toast(`${t.title}: collected.`); return true; } catch (e) { toast(e.message, 'bad'); return false; }
}

/* ---------- making the bill ---------- */
export const printedOf = (b, tabs) => { const t = b.tabId && (tabs || []).find((v) => v.id === b.tabId); return t && t.bill ? t.bill : null; };
// The printed bill, when it is still right: the same items and the same total. A discount or points given after printing make a
// new bill, which replaces it.
export const printedFresh = (b, tabs) => { const p = printedOf(b, tabs); return p && !p.stale && !b.dirty && sameAsPrinted(b, p) ? p : null; };
export const oneBill = (id) => get(`${BILLS}/${encodeURIComponent(id)}`);
const after = () => refresh(ORDERS, BILLS, SETUP, OFTEN, TABS);
const plain = (lines) => lines.map(({ key, name, label, price, qty, note }) => ({ key, name, label, price, qty, note }));

// What stands in the way of a payment or a printed bill; '' when nothing does. Points are counted once more first.
export async function fault() {
  if (discountFault(bill())) return discountFault(bill());
  if (!bill().orderId && badPhone(bill().phone)) return `${badPhone(bill().phone)} Check it, or leave it empty.`;
  if (badPan(bill())) return 'A PAN number has 9 digits. Check it, or leave it empty.';
  if (bill().orderId || !Number(bill().usePoints)) return '';
  await lookPoints(true);
  if (bill().have === null && !pointsFault(bill())) return 'The points could not be checked just now. Try again, or use none.';
  return pointsFault(bill());
}

// The bill as the server gets it. It is kept as it was when a QR was shown for it or a save got no answer.
export function bodyOf(b, { payLater, keepPaid } = {}) {
  return {
    ref: b.ref, lines: plain(b.lines), discount: discountOf(b), customer: { name: b.name, pan: b.pan.trim(), phone: b.phone }, table: b.table, note: b.note, orderId: b.orderId, tabId: keepPaid ? '' : b.tabId,
    ...(b.tabId && b.tabAt && !keepPaid ? { tabAt: b.tabAt } : {}), usePoints: totals(b).usePoints,
    ...(b.kind === 'delivery' && !b.orderId ? { delivery: { fee: cents(b.fee), address: b.address } } : {}),
    ...(payLater ? { payLater: true } : {}),
  };
}
const costs = (body) => cents(body.lines.reduce((n, l) => n + l.price * l.qty, 0) + ((body.delivery && body.delivery.fee) || 0));
// The same bill for exactly the money that came in: the difference is a discount and no points are used.
export const evenOut = (body, paid) => (costs(body) >= paid ? { ...body, usePoints: 0, discount: { kind: 'amount', value: cents(costs(body) - paid), reason: 'Paid with Fonepay' } } : null);

let failed = false; // a red note about this bill is still on the screen
const goneWell = (no) => { if (failed) toast(`Bill ${no} is saved.`); failed = false; };
const wentWrong = (text) => { failed = true; toast(text, 'bad'); };
// The bill is on the server. What is on the screen and not on that bill stays open as an order of its own.
async function made(b, body, saved, keepPaid) {
  goneWell(saved.no);
  // An earlier try may have been the one that was saved: then the bill itself says what is on it.
  const same = saved.lines.length === body.lines.length && saved.lines.every((l, i) => l.name === body.lines[i].name && l.qty === body.lines[i].qty);
  const has = { lines: same ? body.lines : saved.lines };
  const more = notOn(bill(), has);
  if (keepPaid && b.tabId) { change({ paid: saved.no, dirty: false, sent: null }, false); await saveTab(); }
  if (!b.orderId) remember(body.lines);
  dropSide(b);
  const list = b.tabId ? await loadTabs().catch(() => []) : [];
  const t = !keepPaid && list.find((v) => v.id === b.tabId);
  if (t) {
    const o = fromTab(t);
    open(more.length ? { ...o, lines: joinTab({ ...bill(), saved: true, lines: more, base: notOn({ lines: b.base }, has) }, t).lines, dirty: true } : o);
  } else if (more.length && !b.orderId) {
    open({ ...fresh(), kind: b.kind, tableNo: b.tableNo, table: b.table, tabTitle: b.tabTitle, schedule: b.schedule, name: b.name, phone: b.phone, lines: more, ...(b.tabId ? { tabId: tabId(), dirty: true } : {}) });
    toast(`Bill ${saved.no} of ${cash(saved.total)} is saved. What was added after it is still open here.`);
  } else clear();
  if (saved.total !== undefined && !same) toast(`Bill ${saved.no} was saved before the last change: it is ${cash(saved.total)}.`, 'bad');
  after();
  return saved;
}
// A save that got no answer: did the server make the bill? The saved bill; null = it did not, so it can be sent; 'unknown' =
// nobody can say yet.
export async function lookSent() {
  const b = bill();
  if (!b.sent) return null;
  if (hands.busy) return 'unknown';
  hands.busy = true;
  try {
    let saved;
    try { saved = await oneBill(b.sent.body.ref); } catch (e) {
      if (e.status !== 404) return 'unknown';
      if (bill().ref === b.ref) change({ sent: null }, false);
      return null;
    }
    if (bill().ref !== b.ref) return null;
    return await made(b, b.sent.body, saved, b.sent.keepPaid);
  } finally { hands.busy = false; }
}

// Saves the bill. payLater: printed now, paid later. keepPaid: a takeaway paid now and collected later stays in the list.
// body: the bill as it was when its QR was shown. The answer is the saved bill; null when it was not made (a note says why);
// { stop } when another device was first.
export async function makeBill({ payLater, keepPaid, payment = '', received = 0, fonepayRef = '', body } = {}) {
  if (bill().sent) {
    const v = await lookSent();
    if (v === 'unknown') { toast('No answer from the cafe yet, so nobody can say if the bill is saved. Press again, it will not be saved twice.', 'bad'); return null; }
    // It was a printed bill that got no answer, and now it is paid.
    if (v && v.unpaid && !payLater) { if (!bill().lines.length || printedFresh(bill(), await loadTabs().catch(() => []))) return settle(v, { payment, received, fonepayRef }); } else if (v) return v;
  }
  const b = bill();
  if (hands.busy) return null;
  hands.busy = true;
  const send = body || bodyOf(b, { payLater, keepPaid });
  try {
    const saved = await post(BILLS, { ...send, payment, received: Number(received) || 0, ...(!payLater && fonepayRef ? { fonepayRef } : {}) });
    return await made(b, send, saved, keepPaid);
  } catch (e) {
    hands.busy = false;
    if (!e.status) {
      if (bill().ref === b.ref) change({ sent: { body: send, total: totals(b).total, keepPaid: Boolean(keepPaid) } }, false);
      wentWrong('No answer from the cafe. Press again, it will not be saved twice.');
      return null;
    }
    // Its bill was made a moment ago on another device: that one is shown, or paid.
    const have = b.orderId && !fonepayRef && e.data && e.data.billNo ? await oneBill(e.data.billNo).catch(() => null) : null;
    if (have) { clear(); after(); toast(`This order has its bill already, ${have.no}.${have.unpaid && !payLater ? ' Take the payment on it.' : ''}`); return have; }
    if (e.code === 'gone' || e.code === 'changed') { await clash(e, fonepayRef); return { stop: true }; }
    if (b.orderId) refresh(ORDERS); // paid or billed elsewhere: the page then shows it
    if (fonepayRef) return { no: e.message };
    wentWrong(e.message);
    return null;
  } finally { hands.busy = false; }
}
// The order was paid, deleted or changed on another device while the payment was taken here.
async function clash(e, paid) {
  if (e.code === 'gone') {
    await closedElsewhere(e);
    if (paid) await choose({ title: 'This customer paid twice', text: `${e.message} The Fonepay payment just taken was not needed: give it back to the customer.`, options: ['I will give it back'] });
    return;
  }
  if (e.data && e.data.tab && bill().tabId === e.data.tab.id) change(joinTab(bill(), e.data.tab), false);
  await loadTabs().catch(() => {});
  toast('Another device changed this order. Check the new total, then take the payment.', 'bad');
}
// The customer's bill before the payment: one tap makes it, the order stays open until it is paid.
// An order that is paid already gets its bill with the way it was paid.
export async function billFirst(tabs, order) {
  if (bill().sent) { const v = await lookSent(); if (v) { if (v === 'unknown') toast('No answer from the cafe yet. Press again, it will not be saved twice.', 'bad'); return v === 'unknown' ? null : v; } }
  const b = bill();
  if (!b.lines.length) return null;
  const p = printedFresh(b, tabs);
  if (p) { try { return await oneBill(p.id); } catch (e) { toast(e.message, 'bad'); return null; } }
  const why = await fault();
  if (why) { toast(why, 'bad'); return null; }
  if (b.orderId) return makeBill({ payLater: !(order && order.paid) });
  if (!b.tabId) keepTakeaway();
  if ((bill().dirty || !bill().saved) && (await saveTab()) !== true) return null;
  return makeBill({ payLater: true });
}
// The payment page is open: is the order still as this iPad shows it?
export async function stillSame() {
  const b = bill();
  if (!b.tabId || !b.saved || b.dirty || b.sent) return true;
  let list; try { list = await loadTabs(); } catch (e) { return true; }
  if (bill() !== b || hands.busy) return true;
  const t = list.find((v) => v.id === b.tabId);
  if (t && t.at === b.tabAt) return true;
  if (t) { await clash({ code: 'changed', data: { tab: t } }); return false; }
  clear();
  toast(`${titleOf(b)} was closed on another device.`, 'bad');
  return false;
}
// Paying a bill that was printed before.
const tried = new Set();
export async function settle(one, { payment, received = 0, fonepayRef = '' }) {
  if (hands.busy) return null;
  hands.busy = true;
  try {
    let paid;
    try { paid = await post(`${BILLS}/${encodeURIComponent(one.id)}/settle`, { payment, received: Number(received) || 0, ...(fonepayRef ? { fonepayRef } : {}) }); } catch (e) {
      // No answer now or a moment ago: the payment may be on the bill already.
      if (!e.status) tried.add(one.id); else if (!tried.has(one.id)) throw e;
      const now = await oneBill(one.id).catch(() => null);
      if (!now || now.unpaid || now.cancelled) throw e.status ? e : new Error('No answer from the cafe. Press again, it will not be paid twice.');
      paid = now;
    }
    tried.delete(one.id); goneWell(paid.no);
    if (paid.tabId && bill().tabId === paid.tabId) clear();
    await loadTabs().catch(() => {});
    after();
    return paid;
  } catch (e) {
    if (e.status && !e.code && fonepayRef && !/already paid/.test(e.message)) return { no: e.message };
    wentWrong(e.message);
    if (e.code === 'changed' && e.data && e.data.tab && bill().tabId === e.data.tab.id) change(joinTab(bill(), e.data.tab), false);
    if (e.code || /already paid/.test(e.message)) { await loadTabs().catch(() => {}); return { stop: true }; }
    return null;
  } finally { hands.busy = false; }
}

/* ---------- a delivery taken by phone or WhatsApp ---------- */
export async function sendDelivery() {
  const b = bill();
  if (!b.lines.length) { toast('Add the items first.', 'bad'); return null; }
  if (!b.name.trim() || !b.phone.trim()) { toast('Write the customer\'s name and phone first.', 'bad'); return null; }
  if (!b.address.trim() && !b.loc) { toast('Write the address or pin it on the map.', 'bad'); return null; }
  if (hands.busy) return null;
  hands.busy = true;
  try {
    // The extras are in the item's name already; sending them again would write them twice on the order.
    const r = await post(`${ORDERS}/phone`, { name: b.name, phone: b.phone, address: b.address, location: b.loc, fee: cents(b.fee), pay: b.payBefore ? 'paid' : 'cod', notes: b.note, lines: b.lines.map((l) => ({ key: l.key, name: l.name, label: l.label, price: l.price, qty: l.qty, note: l.note })) });
    if (b.saved) await del(`${tabUrl(b.tabId)}?done=1`).catch(() => {});
    clear();
    loadTabs().catch(() => {}); refresh(ORDERS, SETUP);
    return { id: r.id, link: r.link, name: b.name, phone: b.phone, first: true };
  } catch (e) { toast(e.message, 'bad'); return null; } finally { hands.busy = false; }
}
export const orderLink = async (o) => { const r = await get(`${ORDERS}/${encodeURIComponent(o.id)}/link`); return { id: o.id, link: r.link, name: r.name, phone: r.phone }; };

/* ---------- a website or app order ---------- */
const NO = { 'The customer does not answer': 'noanswer', 'The customer asked for it': 'asked', 'Something is not available': 'nostock' };
export async function cancelOrder(o) {
  const why = await choose({ title: `Cancel order ${o.id}?`, text: `${o.name || 'The customer'} is told that it is cancelled.${o.paid ? ' It is paid already: the money has to go back.' : ''} Choose the reason.`, options: Object.keys(NO), other: 'Another reason', otherYes: 'Cancel the order' });
  if (!why) return false;
  try { await post(`${ORDERS}/${encodeURIComponent(o.id)}/cancel`, NO[why] ? { reason: NO[why] } : { reason: 'other', note: why }); if (bill().orderId === o.id) clear(); refresh(ORDERS); toast(`Order ${o.id} cancelled.`); return true; } catch (e) { toast(e.message, 'bad'); return false; }
}
export const toPay = (o) => !o.paid && !o.billNo && o.status !== 'cancelled';
export const openOrders = (list) => (list || []).filter((o) => o.status !== 'cancelled' && (o.status !== 'done' || (!o.paid && !o.back)));
