import { BS } from './bs';

const NP = 345 * 60e3; // Nepal is UTC+5:45, wherever the iPad is
export const rs = (n) => { const v = Math.round(Number(n) || 0); return `${v < 0 ? '-' : ''}Rs\u00a0${Math.abs(v).toLocaleString('en-IN')}`; };
// To the paisa when there are some (Rs 160.75), so that parts and their sum agree on one page.
export const exact = (n) => { const v = Math.round((Number(n) || 0) * 100) / 100; if (Number.isInteger(v)) return rs(v); return `${v < 0 ? '-' : ''}Rs\u00a0${Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; };
// A typed number: commas only part the thousands ("1,250", "1,25,000"). Not a number gives NaN, an empty box too.
export const numOf = (t) => { const s = String(t ?? '').replace(/[,\s]/g, ''); return s ? Number(s) : NaN; };
export const num = (n) => Math.round(Number(n) || 0).toLocaleString('en-IN');
export const rsShort = (n) => { const v = Number(n) || 0; return v >= 1e5 ? `${(v / 1e5).toFixed(1).replace(/\.0$/, '')}L` : v >= 1000 ? `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(Math.round(v)); };
export const npNow = () => new Date(Date.now() + NP);
export const today = () => npNow().toISOString().slice(0, 10);
export const hourNow = () => { const d = npNow(); return d.getUTCHours() + d.getUTCMinutes() / 60; };
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const dayOf = (iso) => new Date(Date.parse(iso) + NP).toISOString().slice(0, 10);
export const time = (iso) => t12(new Date(Date.parse(iso) + NP).toISOString().slice(11, 16));
export function t12(hm) { const [h, m] = String(hm || '').split(':').map(Number); return Number.isFinite(h) ? `${h % 12 || 12}:${String(m || 0).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` : ''; }
export const h12 = (h) => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const weekday = (day) => DAYS[new Date(`${day}T00:00:00Z`).getUTCDay()];
export const adLabel = (day) => { const d = new Date(`${day}T00:00:00Z`); return `${d.getUTCDate()} ${BS.AD_MONTHS[d.getUTCMonth()]}`; };
export const bsLabel = (day) => { const b = BS.toBS(day); return b ? `${b.d} ${BS.MONTHS[b.m - 1]} ${b.y}` : ''; };
export function dayName(day) { const t = today(); return day === t ? 'Today' : day === addDays(t, 1) ? 'Tomorrow' : day === addDays(t, -1) ? 'Yesterday' : `${weekday(day)}, ${adLabel(day)}`; }
export function ago(iso) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60e3));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.floor(m / 60)} h ago`;
  const d = Math.floor(m / 1440); return d === 1 ? 'yesterday' : `${d} days ago`;
}
export const lines = (list) => (list || []).map((l) => `${l.qty}× ${l.name}${l.label ? ` (${l.label})` : ''}`).join(', ');
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many || `${one}s`}`;
export const newId = (p) => { let s = ''; const c = 'abcdefghijklmnopqrstuvwxyz0123456789'; for (let i = 0; i < 12; i += 1) s += c[Math.floor(Math.random() * 36)]; return `${p}${Date.now().toString(36)}${s}`; };
