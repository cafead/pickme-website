// What this part knows: offer notifications and review asks (server/grow.js) and Santa's wheel (server/spin.js).
import { addDays, dayOf, hourNow, plural, t12, time, today, adLabel, weekday } from '../../core/format';

export const OFFERS = '/api/admin/offers', ASKS = '/api/admin/review-asks', SPIN = '/api/admin/spin';
export const WHO = { all: ['Everyone who allowed offers', 'Everyone'], lapsed: ['Not ordered for 30 days', 'Not ordered for 30 days'], birthday: ['Birthday this week', 'Birthday this week'] };
export const WHO_NOTE = { all: 'Phones with "Offers and news" switched on in the app.', lapsed: 'They ordered before, but not in the last 30 days.', birthday: 'Three days before to three days after the birthday.' };
export const phones = (n) => plural(n, 'phone');
export const opens = (o, items) => (o.item ? (items[o.item] || {}).name || 'An item of the menu' : { menu: 'The menu', cake: 'Cake pre-order' }[o.page] || 'The home page');
export function itemsOf(content) { const out = {}; (((content || {}).menu || {}).categories || []).forEach((g) => g.items.forEach((x) => { out[x.id] = { ...x, group: g.name }; })); return out; }

/* ---------- when ---------- */
export const at = (day, hm) => new Date(`${day}T${hm}:00+05:45`).toISOString();
export const moment = (iso) => { const d = dayOf(iso); const t = today(); const name = d === t ? 'Today' : d === addDays(t, 1) ? 'Tomorrow' : d === addDays(t, -1) ? 'Yesterday' : `${weekday(d)}, ${adLabel(d)}`; return `${name}, ${time(iso)}`; };
export const lower = (t) => t.replace(/^To/, 'to'); // "today" and "tomorrow" inside a sentence
// The ready-made times that are still to come.
export const presets = () => [['now', 'Now'], hourNow() < 16.9 && ['today17', `Today, ${t12('17:00')}`], ['next10', `Tomorrow, ${t12('10:00')}`], ['next17', `Tomorrow, ${t12('17:00')}`], ['other', 'Another time']].filter(Boolean);
export const presetTime = (k) => ({ today17: () => at(today(), '17:00'), next10: () => at(addDays(today(), 1), '10:00'), next17: () => at(addDays(today(), 1), '17:00') }[k] || (() => null))();
export const late = (iso) => { const h = Number(new Date(Date.parse(iso || new Date().toISOString()) + 345 * 60e3).toISOString().slice(11, 13)); return h >= 21 || h < 8; };

/* ---------- at most 2 in any 7 days (the server's own rule, asked here first so she is told before writing) ---------- */
const DAY = 864e5;
export function tooMany(offers, t) {
  const times = offers.map((o) => Date.parse(o.sentAt || o.at)).filter(Number.isFinite);
  return [...times, t].flatMap((v) => [v - 7 * DAY + 1, v]).some((from) => t >= from && t < from + 7 * DAY && times.filter((v) => v >= from && v < from + 7 * DAY).length >= 2);
}
// The first half hour, between 8 AM and 9 PM, that is allowed again.
export function nextFree(offers, from = Date.now()) {
  for (let t = Math.ceil(from / 18e5) * 18e5, i = 0; i < 48 * 15; i += 1, t += 18e5) { const iso = new Date(t).toISOString(); if (!late(iso) && !tooMany(offers, t)) return iso; }
  return null;
}

/* ---------- Santa's wheel ---------- */
export const isDiscount = (w) => w.rules === 'discount';
// What one spin gives away on average, in percent of the food: the true cost of the rules.
export const average = (odds) => odds.reduce((s, o) => s + (o.percent * o.chances) / 100, 0);
export const spinName = (r) => (r.v === 2 ? `${r.percent}% off` : r.percent ? `${r.percent}% cashback` : 'Try again');
export function spinState(r) {
  if (r.v === 2) return r.used ? (r.used.kind === 'cafe' ? ['Used at the cafe', 'ok'] : ['Taken off an order', 'ok']) : Date.now() - Date.parse(r.at) > 30 * 60e3 ? ['Not used in time', 'plain'] : ['Open now', 'gold'];
  if (r.reversed) return ['Taken back', 'plain'];
  if (r.owed) return ['To give by hand', 'bad'];
  if (r.givenAt) return ['Given by hand', 'ok'];
  return r.credited ? ['Points given', 'ok'] : ['No prize', 'plain'];
}
