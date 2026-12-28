// What the pages of this part share: the address, how money and amounts are written, and the drafts' small sums.
import { refresh } from '../../core/live';
import { adLabel, bsLabel, today } from '../../core/format';

export const P = '/api/admin/supplier-bills';
export const billPath = (id) => `${P}/${id}`;
// Everything that a saved, paid or deleted bill changes, also in the other parts.
export const refreshAll = (id) => refresh(P, `${P}/count`, `${P}/things`, `${P}/thing`, `${P}/suppliers`, `${P}/setup`, ...(id ? [billPath(id)] : []), '/api/desk/supplies', '/api/desk/expenses');

// Supplier's prices have paisa (a paper cup is Rs 3.40), so these are not rounded to whole rupees like the sales.
export const rp = (n) => { const v = Math.round((Number(n) || 0) * 100) / 100; const s = Math.abs(v).toLocaleString('en-IN', Number.isInteger(v) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return `${v < 0 ? '−' : ''}Rs ${s}`; };
export const amount = (n) => (n === null || n === undefined ? '' : Number(n).toLocaleString('en-IN', { maximumFractionDigits: 3 }));
// A unit after a number: 5 litres, 2 boxes, but 5 kg. Words in Nepali letters stay as they are.
export const units = (u) => (!/^[a-z]+$/i.test(u || '') || /^(kg|g|ml|pcs)$/i.test(u) ? u || '' : /(x|s|ch|sh)$/i.test(u) ? `${u}es` : `${u}s`);
export const howMuch = (n, u) => `${amount(n)} ${n === 1 ? u || '' : units(u)}`.trim();
export const pc = (n) => `${Math.abs(Math.round(n * 10) / 10)}%`;
export const day = (ad) => (ad ? bsLabel(ad) || adLabel(ad) : 'No date');
export const days = (ad) => (ad ? `${day(ad)} (${adLabel(ad)})` : 'No date');
export const inDays = (ad) => { const n = Math.round((Date.parse(ad) - Date.parse(today())) / 864e5); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 0 ? `in ${n} days` : `${-n} days ago`; };

// What she types: commas and Nepali digits are fine. Empty gives null, nonsense gives undefined.
export function toNum(text) {
  const s = String(text === null || text === undefined ? '' : text).replace(/[०-९]/g, (c) => String('०१२३४५६७८९'.indexOf(c))).replace(/[,\s]/g, '');
  if (!s) return null;
  return /^\d*\.?\d*$/.test(s) && s !== '.' ? Number(s) : undefined;
}
export const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
export const known = (n) => typeof n === 'number' && Number.isFinite(n);
export const lineTotal = (l) => (known(l.total) ? l.total : known(l.qty) && known(l.price) ? r2(l.qty * l.price) : 0);
export const sumOf = (lines) => r2((lines || []).reduce((n, l) => n + lineTotal(l), 0));
export const lineName = (l) => l.meaning || l.name || 'Without a name';
// The part of a bill that she may change, as the server takes it.
export const editable = (b) => ({ supplierId: b.supplierId, supplier: b.supplier, phone: b.phone, pan: b.pan, date: b.date, due: b.due, billNo: b.billNo, note: b.note, discount: b.discount, vat: b.vat, total: b.total, unsure: b.unsure || {}, lines: b.lines || [], way: b.way || (b.read && b.read.credit ? 'none' : '') });
