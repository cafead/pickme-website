// Events and the yearly calendar behind them (same rules as the website's admin page).
import { BS } from '../../core/bs';
import { addDays, adLabel, today } from '../../core/format';
import { uid } from './f';

const good = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
export const between = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const inDays = (n) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
const pad = (n) => String(n).padStart(2, '0');

// Something that shows for a number of days (an event, an album). key: starting | showing | ended | none
export function stateOf(start, days) {
  if (!good(start)) return { key: 'none', text: 'No first day yet' };
  const end = addDays(start, Math.max(1, Number(days) || 1));
  const t = today();
  if (t < start) return { key: 'starting', text: `Starts ${inDays(between(t, start))}` };
  if (t >= end) return { key: 'ended', text: 'Ended' };
  const left = between(t, end);
  return { key: 'showing', text: left === 1 ? 'Showing, last day today' : `Showing, ${left} days left` };
}
export const eventState = (e) => (e.enabled === false ? { key: 'off', text: 'Switched off' } : stateOf(e.start, e.days));
export const spanText = (start, days) => { if (!good(start)) return ''; const end = addDays(start, Math.max(1, Number(days) || 1) - 1); return end === start ? adLabel(start) : `${adLabel(start)} to ${adLabel(end)}`; };

// The website uses the first photo of an event as its main photo.
export function keepMain(c) {
  const items = c.events && c.events.items;
  if (!Array.isArray(items) || items.every((e) => !Array.isArray(e.photos) || (e.image || '') === ((e.photos[0] || {}).image || ''))) return c;
  return { ...c, events: { ...c.events, items: items.map((e) => (Array.isArray(e.photos) ? { ...e, image: (e.photos[0] || {}).image || '' } : e)) } };
}
// The coming dates of a day in the calendar, from `from` on.
export function dates(t, from = today()) {
  const y0 = Number(from.slice(0, 4));
  const out = [];
  if (t.rule === 'fixed' && /^\d{2}-\d{2}$/.test(t.md || '')) out.push(`${y0}-${t.md}`, `${y0 + 1}-${t.md}`);
  if (t.rule === 'nth') {
    for (const y of [y0, y0 + 1]) {
      const [m, wd, n] = [Number(t.month), Number(t.weekday), Number(t.n)];
      if (!(m >= 1 && m <= 12 && wd >= 0 && wd <= 6 && n >= 1 && n <= 5)) break;
      const d = 1 + ((wd - new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 7) % 7) + (n - 1) * 7;
      if (d <= new Date(Date.UTC(y, m, 0)).getUTCDate()) out.push(`${y}-${pad(m)}-${pad(d)}`);
    }
  }
  if (t.rule === 'bs' && /^\d{2}-\d{2}$/.test(t.md || '')) {
    const b = BS.toBS(from);
    const [m, d] = t.md.split('-').map(Number);
    if (b) for (const y of [b.y, b.y + 1]) { try { if (y <= 2090) out.push(BS.toAD(y, m, d)); } catch (e) { /* outside the calendar */ } }
  }
  if (t.rule === 'dates') out.push(...String(t.dates || '').split(',').map((x) => x.trim()).filter(good));
  return out.filter((d) => d && d >= from).sort();
}
export const madeFor = (c, t, date) => ((c.events || {}).items || []).find((e) => e.template === t.key && e.start && e.start <= date && addDays(e.start, Number(e.days) || 1) > date);
// Days she should think about now: close enough, no event for them yet, and not waved away on this iPad.
export function reminders(c, away = []) {
  return (c.eventTemplates || []).map((t) => ({ t, d: dates(t)[0] })).filter(({ d }) => d).map((r) => ({ ...r, left: between(today(), r.d), key: `${r.t.key}:${r.d}` }))
    .filter((r) => r.left <= (Number(r.t.remind) || 14) && !madeFor(c, r.t, r.d) && !away.includes(r.key)).sort((a, b) => a.left - b.left);
}
export function fromTemplate(t, date) {
  const first = addDays(date, -Math.max(0, Number(t.before) || 7));
  const start = first < today() ? today() : first;
  return {
    id: uid('event'), template: t.key, enabled: true, tag: t.tag || t.name, title: t.title || t.name, text: t.text || '', image: '', button: 'See the specials', link: '',
    start, days: between(start, date) + 1, message: t.message || '', menuTitle: `${t.name} specials`, photos: [], menu: [],
  };
}
// Puts the event in and shows the events section when it was hidden.
export const addEvent = (c, e) => ({ ...c, events: { ...c.events, items: [...c.events.items, e] }, sections: c.sections.map((s) => (s.id === 'events' ? { ...s, show: true } : s)) });
export const blankEvent = () => ({ id: uid('event'), template: '', enabled: true, tag: '', title: 'New event', text: '', image: '', button: 'See the specials', link: '', start: today(), days: 7, message: '', menuTitle: '', photos: [], menu: [] });
