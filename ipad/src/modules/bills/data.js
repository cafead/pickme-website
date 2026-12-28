// What the pages of this part share: addresses of the lists, names of things, and asking again after a change.
import { refresh, useLive } from '../../core/live';
import { useContent } from '../../core/content';
import { dayOf, plural } from '../../core/format';
import { cash } from '../billing/rules';

// Money to the paisa when there is any, the same as in Billing.
export const rs = cash;

export const SETUP = '/api/desk/bill-setup';
export const billPath = (id) => `/api/desk/bills/${encodeURIComponent(id)}`;
export const useDayBills = (day) => useLive(`/api/desk/bills?date=${day}`, 20);
// The set-up and the website's content: both are needed to draw a paper.
export function usePaper() { const setup = useLive(SETUP, 120); const web = useContent(300); return { setup, web, ready: Boolean(setup.data && web.data) }; }
export const again = (...ids) => refresh('/api/desk/bills', '/api/desk/bills-summary', '/api/desk/orders', '/api/desk/tabs', '/api/desk/cash', '/api/desk/bank', '/api/desk/summary', '/api/admin/summary', ...ids.filter(Boolean).map(billPath)); // a bill page may be open by its id or its number

export const isCash = (m) => /cash/i.test(m || '');
export const isFonepay = (m) => /fone/i.test(m || '');
const payKey = (m) => (/esewa/i.test(m) ? 'esewa' : isFonepay(m) ? 'fonepay' : '');
// eSewa or Fonepay that is switched off on the website is not offered here either.
export const ways = (setup, content) => (setup.payments || []).filter((m) => { const p = ((content && content.payment) || {})[payKey(m)]; return !(p && p.enabled === false); });
export const printedQr = (m, content) => { const p = ((content && content.payment) || {})[payKey(m)]; return p && p.enabled !== false && p.qr ? p : null; };

// The day's list says what a bill was; one bill asked for alone does not, so it is read from what is on it.
export const typeOf = (b) => b.type || (b.delivery || b.payWhen === 'delivery' || b.address || b.lines.some((l) => l.name === 'Delivery charge') ? 'delivery' : b.table ? 'dinein' : 'pickup');
export const TYPE = { dinein: 'At the cafe', pickup: 'Pickup', delivery: 'Delivery', preorder: 'Pre-order' };
export const placeOf = (b) => (typeOf(b) === 'dinein' && b.table ? `Table ${b.table}` : TYPE[typeOf(b)] || 'Pickup');
export const payAt = (b) => (b.payWhen === 'delivery' ? 'to be paid at the door' : b.payWhen === 'counter' ? `to be paid at the counter${b.table ? `, table ${b.table}` : ''}` : 'to be paid at pickup');
export const WAITS = { delivery: 'At the door', counter: 'At the counter', pickup: 'At pickup' };
// 'staff:niruta' is how the server writes who did something.
export const person = (by) => { const [kind, name] = String(by || '').split(':'); const n = name ? name[0].toUpperCase() + name.slice(1) : ''; return kind === 'driver' ? `${n || 'the rider'}, rider` : n || 'Owner'; };

const hourOf = (iso) => Number(new Date(Date.parse(iso) + 345 * 60e3).toISOString().slice(11, 13));
const PARTS = [['Evening', (h) => h >= 17], ['Afternoon', (h) => h >= 12 && h < 17], ['Morning', (h) => h < 12]];
export const byPart = (list) => PARTS.map(([name, hit]) => ({ name, rows: list.filter((b) => hit(hourOf(b.at))).sort((a, b) => (a.at < b.at ? 1 : -1)) })).filter((g) => g.rows.length);
// Paid on this day, whichever day it was made. The day's money is made of these.
export const countsOn = (b, day) => !b.cancelled && !b.unpaid && dayOf(b.paidAt || b.at) === day;
export const taken = (list, day) => list.filter((b) => countsOn(b, day || dayOf(b.at))).reduce((t, b) => t + b.total, 0);
export function hits(b, q, f) {
  if (f === 'cancelled' ? !b.cancelled : f === 'waiting' ? !(b.unpaid && !b.cancelled) : ['dinein', 'pickup', 'delivery'].includes(f) ? typeOf(b) !== f : f.startsWith('p:') ? b.payment !== f.slice(2) || b.cancelled : false) return false;
  const words = q.trim().toLowerCase();
  return !words || [b.no, b.customer.name, b.customer.phone, b.customer.pan, b.byName, b.table ? `table ${b.table}` : '', b.note, ...b.lines.map((l) => l.name)].some((v) => String(v || '').toLowerCase().includes(words));
}
// The same colour for a way to pay everywhere, however the set-up's list is sorted. Other ways are grey.
export const payColours = (names) => [/cash/i, /fone/i, /esewa/i, /card/i].map((way) => names.find((n) => way.test(n)) || way.source);
// Lowest and highest number among the paid bills: the server's list is in the order of paying.
export function numbersOf(d) { const no = d.bills.filter((b) => countsOn(b, d.date)).map((b) => b.no).sort((a, b) => Number(a.replace(/\D/g, '')) - Number(b.replace(/\D/g, ''))); return no.length ? [...new Set([no[0], no[no.length - 1]])] : []; }
// "3 bills, 1 paid another day, 1 not paid, 1 cancelled": the sum beside it is made of the ones paid on this day only.
export function countOf(list, day) { const off = list.filter((b) => b.cancelled).length; const wait = list.filter((b) => b.unpaid && !b.cancelled).length; const paid = list.filter((b) => countsOn(b, day)).length; const other = list.length - off - wait - paid; return [paid || !list.length ? plural(paid, 'bill') : '', other ? `${other} paid another day` : '', wait ? `${wait} not paid` : '', off ? `${off} cancelled` : ''].filter(Boolean).join(', '); }
