// What this part knows about orders: the live lists it reads, the words for each step, and what is still to do on an order.
// The rules are the staff app's own (staff/src/Counter.js, rules.js) and the counter page's.
import { useEffect, useState } from 'react';
import { refresh, useLive } from '../../core/live';
import { act } from '../../ui';
import { done } from '../../core/haptic';
import { bsLabel, dayName, dayOf, plural, rs, t12, time, today } from '../../core/format';
import { FAST, CALM, OPEN, STEP as OPEN_STEP } from '../home/data';

export { FAST, CALM, OPEN };
export { openOrders, KIND } from '../home/data';
export const LIVE = '/api/desk/orders';
export const STEP = { ...OPEN_STEP, done: ['Done', 'ok', 5], cancelled: ['Cancelled', 'bad', 0] };
export const FROM = { web: 'Website', app: 'App', phone: 'Phone' };
export const PAY = { later: 'Pay later', cod: 'Pay on delivery (cash or QR)', esewa: 'eSewa', fonepay: 'Fonepay', cash: 'Cash' };
export const QUICK = [5, 10, 15, 20, 30];
export const ORDER_PATHS = [LIVE, '/api/desk/rider-status', '/api/desk/rides', '/api/desk/driver-cash', '/api/desk/drivers', '/api/desk/duties', '/api/team/coming-up'];

export const useOrders = () => useLive(LIVE, FAST);
export const useRides = () => useLive('/api/desk/rides', FAST);
export const useRiderStatus = () => useLive('/api/desk/rider-status', FAST);
export const useRiders = () => useLive('/api/desk/drivers', CALM);
// A clock for "ready in 4 min": draws the page again every few seconds.
export function useTick(ms = 10000) { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(t); }, [ms]); }
// The day is written inside the number (PM-261228-…), so an order of any age is found again.
export const dayInId = (id) => { const m = String(id || '').match(/-(\d{2})(\d{2})(\d{2})-/); return m ? `20${m[1]}-${m[2]}-${m[3]}` : ''; };
export function useOrder(id) {
  const live = useOrders();
  const near = (live.data || []).find((o) => o.id === id);
  const old = useLive(id && live.data && !near && dayInId(id) ? `${LIVE}?date=${dayInId(id)}` : null, CALM);
  const found = near || (old.data || []).find((o) => o.id === id) || null;
  return { order: found, live: near || !old.data ? live : old, looking: !found && (live.loading || Boolean(live.data && dayInId(id) && old.loading)) };
}
// A double tap is one step: the next button stands in the same place as soon as the first one is done.
let stepped = 0;
export function oneStep(run) { if (Date.now() - stepped < 1000) return null; stepped = Date.now(); return run(); }
// Who did it: she reads "you" for her own, the server writes "Owner".
export const byName = (by, name, second) => (by === 'owner' ? (second ? 'Arpana' : 'you') : name === 'Owner' ? 'the owner' : name || 'somebody');
// What this card shows, sent along with every step: when the order has moved on meanwhile the server says who did what, and
// nothing goes backwards. How much of it matters for this step: 1 its status, 2 and the ride, 3 and whose ride it is.
export const seen = (o, much = 3) => `?from=${[o.status, (o.delivery || {}).status || '', (o.driver || {}).id || ''].slice(0, much).map(encodeURIComponent).join('.')}`;
export const owes = (o) => o.status === 'done' && !o.paid && !o.back; // the customer has it and has not paid (back: he paid and got it back)
export const settled = (o) => Boolean(o.refund && !o.refund.need); // the money is back with the customer, or kept as points
// Does it, says it, and asks for everything about orders again.
export async function doIt(run, text, ...more) {
  const r = await act(run, text);
  if (r !== null) done();
  await refresh(...ORDER_PATHS, ...more);
  return r;
}

export const first = (name, or = 'The rider') => String(name || '').trim().split(' ')[0] || or;
export const who = (o) => (o.tableNo ? `Table ${o.tableNo}` : o.name || 'Guest');
export const isOpen = (o) => OPEN.includes(o.status);
export const online = (o) => ['esewa', 'fonepay'].includes((o.payment || {}).method);
export const riding = (o) => ['picked', 'onway'].includes((o.delivery || {}).status);
export const toCheck = (o) => online(o) && !o.paid && isOpen(o);
export const asksPoints = (o) => Boolean(o.points && o.points.asked && o.points.approved === null && isOpen(o));
export const canStart = (o) => o.type === 'delivery' && Boolean(o.driver) && ['acknowledged', 'preparing', 'ready'].includes(o.status) && !['picked', 'onway', 'delivered', 'returned'].includes((o.delivery || {}).status);
export const dueText = (s) => (s ? `${dayName(s.date)}, ${t12(s.time)}${s.bs || bsLabel(s.date) ? ` (${s.bs || bsLabel(s.date)})` : ''}` : 'As soon as possible');
export const statusOf = (o) => (isOpen(o) && riding(o) ? ['On the way', 'ok'] : o.notDelivered ? ['Not delivered', 'bad'] : o.cancelledBy === 'customer' ? ['Cancelled by the guest', 'bad'] : STEP[o.status] || [o.status, 'plain']);
const left = (iso) => Math.round((Date.parse(iso) - Date.now()) / 60e3);
export const arrivesAt = (eta) => new Date(Date.parse(eta.at) + eta.min * 60e3).toISOString();
export const agoSec = (s) => (s < 90 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : 'over an hour ago');

// "Prepare the food 10 min later": the rider needs longer to reach the cafe than the food takes.
export function holdHint(o, minutes) {
  const d = o.delivery || {};
  if (o.type !== 'delivery' || !o.driver || !d.eta || !['pending', 'acknowledged'].includes(o.status) || riding(o)) return '';
  const food = Number(minutes) || (o.prep && Number(o.prep.min)) || 0;
  const come = Math.ceil((Date.parse(arrivesAt(d.eta)) - Date.now()) / 60e3);
  if (!(food > 0) || come - food < 1) return '';
  return `${first(o.driver.name)} reaches the cafe in ${come} min but this order takes ${food} min. Start the food ${plural(come - food, 'minute')} later, about ${time(new Date(Date.now() + (come - food) * 60e3).toISOString())}.`;
}
// A time, with its day when that is not today.
const when = (iso) => (dayOf(iso) === today() ? time(iso) : `${dayName(dayOf(iso)).replace(/^(Tomorrow|Yesterday)/, (w) => w.toLowerCase())}, ${time(iso)}`);
export const isLater = (o) => Boolean(o.schedule && Date.parse(`${o.schedule.date}T${o.schedule.time}:00+05:45`) - Date.now() > 60 * 60e3);
// One line that says where the order stands: [text, tone].
export function planLine(o, ride) {
  const d = o.delivery || {}; const name = o.driver ? first(o.driver.name) : 'The rider';
  if (o.notDelivered) return ['Brought back to the cafe', 'bad'];
  if (!isOpen(o)) return o.payment && o.payment.cashHeld ? [`${name} still has the cash, ${rs(o.total)}`, 'warn'] : null;
  if (d.unreach) return [`${name} cannot reach the customer. Please call ${o.phone}`, 'bad'];
  if (d.locOff && riding(o)) return [`${name}'s location is off, the customer cannot see him. Call him`, 'bad'];
  if (d.arrivedAt && riding(o)) return [`${name} is at the customer's address`, 'ok'];
  if (ride && ride.etaMin !== null && ride.etaMin !== undefined) return [`On the way, there in about ${ride.etaMin} min (${time(ride.arriveAt)})`, 'ok'];
  if (riding(o)) return [`On the way with ${name}`, 'ok'];
  if (o.status === 'pending') {
    if (o.type !== 'delivery' || !o.driver || d.noAnswer) return null;
    return d.eta ? [`${name} can be here in ${Math.max(0, left(arrivesAt(d.eta)))} min`, 'blue'] : [`Waiting for ${name} to say when he comes`, 'soft'];
  }
  if (o.status === 'ready') return o.type === 'delivery' && o.driver ? [`Ready, waiting for ${name} to start the ride`, 'ok'] : ['Ready for the customer', 'ok'];
  const hold = o.status === 'acknowledged' && holdHint(o);
  if (hold) return [hold, 'warn'];
  if (o.status === 'acknowledged' && o.prep && o.prep.startAt && !o.prep.rang) return [`Start making it ${dayOf(o.prep.startAt) === today() ? 'at ' : ''}${when(o.prep.startAt)}, ready at ${time(o.prep.readyAt)}`, isLater(o) ? 'soft' : 'warn'];
  if (o.prep && o.prep.readyAt) { const m = left(o.prep.readyAt); return m > 90 ? [`Ready ${dayOf(o.prep.readyAt) === today() ? 'at ' : ''}${when(o.prep.readyAt)}`, 'blue'] : m >= 0 ? [`Ready in ${m} min (${time(o.prep.readyAt)})`, 'blue'] : [`Should be ready, ${-m} min late`, 'bad']; }
  return null;
}
// What still waits for a person on this order: short words for the list, most urgent first.
export function waits(o, st) {
  const p = o.payment || {}; const d = o.delivery || {}; const out = [];
  if (isOpen(o)) {
    if (d.unreach) out.push(['Customer not reached', 'bad']);
    if (st && st.noAnswer) out.push(['Rider has not answered', 'bad']);
    if (st && st.late) out.push(['Rider is late', 'bad']);
    if (d.locOff && riding(o)) out.push(['Location off', 'bad']);
    if (toCheck(o)) out.push(['Payment to check', 'bad']);
    if (asksPoints(o)) out.push(['Wants to use points', 'warn']);
    if (o.type === 'delivery' && !o.driver) out.push(['No rider yet', 'warn']);
  }
  if (p.toCheck) out.push(['Check the QR payment', 'warn']);
  if (p.cashHeld) out.push(['Cash with the rider', 'warn']);
  if (owes(o)) out.push(['Not paid', 'warn']);
  if (o.refund && o.refund.need) out.push(['Refund to give', 'bad']);
  return out;
}
// Everything on an open or just finished order that needs her: the number beside "Orders and riders".
export const needsHer = (o, st) => (isOpen(o) && (o.status === 'pending' || toCheck(o) || asksPoints(o) || Boolean((o.delivery || {}).unreach) || Boolean(st && st.noAnswer))) || Boolean(o.refund && o.refund.need);
export const leftOver = (o) => !isOpen(o) && (owes(o) || Boolean((o.payment && (o.payment.toCheck || o.payment.cashHeld)) || (o.refund && o.refund.need)));
export function hits(o, q) {
  const t = q.trim().toLowerCase(); if (!t) return true;
  const digits = t.replace(/\D/g, '');
  return [o.id, o.name, o.address, o.tableNo && `table ${o.tableNo}`, o.billNo, o.driver && o.driver.name, ...(o.lines || []).map((l) => l.name)].some((v) => String(v || '').toLowerCase().includes(t)) || (digits.length >= 4 && String(o.phone || '').replace(/\D/g, '').includes(digits));
}
