// The lists of the Sales page as CSV files, which Numbers and Excel open.
import { addDays, bsLabel, weekday } from '../../core/format';
import { daysIn } from './period';

// A text that starts like a formula gets a quote in front, so a spreadsheet never runs it.
const cell = (v) => { const s = String(v == null ? '' : v); const safe = typeof v !== 'number' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
export const csv = (rows) => `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
export const daysCsv = (d) => csv([['Date', 'Nepali date', 'Weekday', 'Bills and orders', 'Sold (Rs)', 'Compared with', 'Bills and orders then', 'Sold then (Rs)'], ...Array.from({ length: daysIn(d.from, d.to) }, (_, i) => {
  const day = addDays(d.from, i); const old = addDays(d.was.from, i); const a = d.now.days[day] || { orders: 0, total: 0 }; const b = d.was.days[old] || { orders: 0, total: 0 };
  return [day, bsLabel(day), weekday(day), a.orders, a.total, old, b.orders, b.total];
})]);
export const itemsCsv = (d) => csv([['Item', 'Section', 'Sold', 'Money (Rs)', 'Sold before', 'Money before (Rs)', 'Last sold'], ...d.items.map((i) => [i.name, i.section, i.qty, i.total, i.wasQty, i.wasTotal, i.last])]);
export const partsCsv = (d, names) => csv([['Group', 'Name', 'Bills and orders', 'Sold (Rs)', 'Sold before (Rs)'], ...names.flatMap(([title, parts]) => parts.map((p) => [title, p.name, p.orders, p.total, p.was])), ...d.sections.map((s) => ['Menu section (before discounts)', s.name, '', s.total, s.wasTotal])]);
