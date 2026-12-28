// Days put together into weeks or Nepali months, beside the same place in the days they are compared with.
import { BS } from '../../core/bs';
import { addDays, adLabel, weekday } from '../../core/format';
import { daysIn } from './period';

const month = (d) => { const b = BS.toBS(d); return b ? [`${b.y}-${b.m}`, BS.MONTHS[b.m - 1], b.y] : [d.slice(0, 7), BS.AD_MONTHS[Number(d.slice(5, 7)) - 1], d.slice(0, 4)]; };
// Gives [{ key, from, to, value, orders, was, label, name }]; by = 'day' | 'week' | 'month'
export function group({ from, to, days, wasFrom, wasDays, by }) {
  const out = []; const n = daysIn(from, to);
  for (let i = 0; i < n; i += 1) {
    const d = addDays(from, i); const m = by === 'month' ? month(d) : null; const key = by === 'day' ? d : by === 'week' ? `w${Math.floor(i / 7)}` : m[0];
    let g = out[out.length - 1];
    if (!g || g.key !== key) { g = { key, from: d, to: d, value: 0, orders: 0, was: 0, label: by === 'month' ? m[1] : adLabel(d), title: m && `${m[1]} ${m[2]}` }; out.push(g); }
    const now = days[d]; const was = (wasDays || {})[addDays(wasFrom || d, i)];
    g.to = d; if (now) { g.value += now.total; g.orders += now.orders; } if (was) g.was += was.total;
  }
  return out.map((g) => ({ ...g, value: Math.round(g.value), was: Math.round(g.was), name: g.title || (g.from === g.to ? `${weekday(g.from)}, ${adLabel(g.from)}` : `${adLabel(g.from)} to ${adLabel(g.to)}`) }));
}
export const byFor = (n) => (n <= 45 ? 'day' : n <= 120 ? 'week' : 'month');
