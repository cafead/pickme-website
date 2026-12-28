// What this part knows about customers, from the website's own lists (server/customers.js and server/grow.js).
import { useLive } from '../../core/live';
import { addDays, adLabel, dayName, dayOf, rs, time, today } from '../../core/format';
import { BS } from '../../core/bs';

export const PEOPLE = '/api/admin/customers', LEDGER = '/api/admin/points', FRIENDS = '/api/admin/referrals', ORDERS = '/api/desk/orders', CONFIG = '/api/account/config';
export const pointsPath = (phone) => `/api/desk/points/${phone}`;
export const usePeople = () => useLive(PEOPLE, 60);
// The rules of the points as they are now: { percent, rupeesPerPoint, minSpend, expiryMonths, birthdayPoints, birthdayDays }.
export function useRules() { const live = useLive(CONFIG, 600); return { live, on: !live.data || live.data.points, ...((live.data && live.data.loyalty) || {}) }; }
export const worth = (points, rules) => rs(points * (Number(rules.rupeesPerPoint) || 1));

// A Nepali number as its 10 digits, the way the server compares phones.
export function phone10(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 13 && d.startsWith('977')) d = d.slice(3);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d.length >= 7 && d.length <= 15 ? d : '';
}
export const nameOf = (c) => (c && (c.name || c.username || c.email || c.phone)) || 'Without a name';
export const initials = (c) => (c && c.name ? c.name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() : '');
export const signsIn = (c) => [c.phoneVerified && 'a code to the phone', c.hasPassword && 'a password', c.google && 'Google', c.apple && 'Apple'].filter(Boolean).join(', ') || 'a code by email';
export const when = (iso) => `${dayName(dayOf(iso))}, ${time(iso)}`;
export const date = (iso) => { const d = dayOf(iso); return `${adLabel(d)} ${d.slice(0, 4)}`; };
export const points = (n) => `${Math.abs(n).toLocaleString('en-IN')} ${Math.abs(n) === 1 ? 'point' : 'points'}`;
export const signed = (n) => `${n > 0 ? '+' : '−'}${Math.abs(n).toLocaleString('en-IN')}`;

/* ---------- one change of points ---------- */
export const WHAT = { earn: 'Order', spend: 'Used on an order', refund: 'Given back, order cancelled', reverse: 'Taken back, order cancelled', adjust: 'By hand', birthday: 'Birthday gift', closed: 'Account closed', referral: 'Referred a friend', cashback: 'Santa\'s wheel' };
export const whatOf = (l) => (l.kind === 'adjust' ? (l.amount > 0 ? 'Added by hand' : 'Taken away by hand') : l.kind === 'referral' && l.amount < 0 ? 'Referral taken back' : WHAT[l.kind] || l.kind);
// "staff:niruta" is for the server's log; people read "Niruta". What the website did by itself needs no name.
export const byWhom = (by) => { const t = String(by || ''); if (t === 'owner' || t.startsWith('owner:')) return t === 'owner' ? 'by the owner' : `by ${cap(t.slice(6))}`; const m = t.match(/^(staff|driver):(.+)$/); return m ? `by ${cap(m[2])}` : ''; };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- finding and ordering ---------- */
export const SORTS = [['new', 'Newest first'], ['points', 'Most points'], ['spent', 'Spent most'], ['seen', 'Last signed in'], ['name', 'Name']];
export const FILTERS = [['', 'Everyone'], ['points', 'With points'], ['confirm', 'Phone not confirmed'], ['offers', 'Offers allowed'], ['guests', 'Points, no account']];
export function listOf(data, { q, sort, only }, spent) {
  const all = [...data.customers, ...data.guests.map((g) => ({ ...g, guest: true, id: `p${g.phone}`, name: '' }))];
  const t = q.trim().toLowerCase(); const digits = q.replace(/\D/g, '');
  const hit = (c) => !t || [c.name, c.email, c.username, c.refCode].some((v) => String(v || '').toLowerCase().includes(t)) || (digits.length > 2 && !/[a-z]/i.test(t) && String(c.phone || '').includes(phone10(digits) || digits));
  const keep = { '': (c) => !c.guest || t, points: (c) => c.points > 0, confirm: (c) => !c.guest && c.phone && !c.phoneVerified, offers: (c) => c.prefs && c.prefs.offers, guests: (c) => c.guest }[only] || (() => true);
  const down = (f) => (a, b) => (f(a) < f(b) ? 1 : f(a) > f(b) ? -1 : 0);
  const by = { new: down((c) => c.createdAt || ''), points: down((c) => c.points || 0), spent: down((c) => spent(c)), seen: down((c) => c.lastLoginAt || ''), name: (a, b) => nameOf(a).localeCompare(nameOf(b)) }[sort];
  return all.filter((c) => hit(c) && keep(c)).sort(by);
}
// The orders of a person among the newest 400 the server gives.
export const ordersOf = (orders, c) => (orders || []).filter((o) => (c.id && o.customerId === c.id) || (c.phone && phone10(o.phone) === c.phone));
export const spentOn = (list) => list.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + (Number(o.total) || 0), 0);

/* ---------- birthdays ("MM-DD", the English calendar) ---------- */
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const birthday = (md) => { const [m, d] = String(md || '').split('-').map(Number); return m && d ? `${d} ${MONTHS[m - 1]}` : ''; };
export function nextBirthday(md) {
  if (!/^\d{2}-\d{2}$/.test(md || '')) return null;
  const t = today(); const y = Number(t.slice(0, 4));
  const on = (year) => { const leap = md === '02-29' && !(year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)); return `${year}-${leap ? '03-01' : md}`; };
  const day = on(y) >= t ? on(y) : on(y + 1);
  return { day, inDays: Math.round((Date.parse(day) - Date.parse(t)) / 864e5) };
}
export function comingBirthdays(people, days = 60) {
  return people.map((c) => ({ c, next: nextBirthday(c.birthday) })).filter((x) => x.next && x.next.inDays <= days).sort((a, b) => a.next.inDays - b.next.inDays);
}

/* ---------- points, day by day ---------- */
// The ledger gives the newest 500 changes, so the graph stops where they stop.
export function pointDays(ledger, days = 14) {
  const from = addDays(today(), -(days - 1)); const oldest = ledger.length >= 500 ? dayOf(ledger[ledger.length - 1].at) : '';
  const out = {}; for (let i = 0; i < days; i += 1) { const d = addDays(from, i); if (d > oldest) out[d] = { given: 0, used: 0 }; }
  ledger.forEach((l) => { const d = out[dayOf(l.at)]; if (!d) return; if (l.kind === 'spend') d.used -= l.amount; else if (l.amount > 0 && l.kind !== 'refund') d.given += l.amount; });
  return Object.keys(out).sort().map((d) => ({ key: d, label: BS.WEEK[new Date(`${d}T00:00:00Z`).getUTCDay()].slice(0, 2), name: dayName(d), what: 'Given', value: out[d].given, more: [['transparent', 'Used', String(out[d].used)]] }));
}
