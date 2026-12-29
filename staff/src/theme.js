import { StyleSheet } from 'react-native';

// Espresso and gold: the cafe's colours, darker and bolder than the customers' app so the two are never mixed up.
const DAY = {
  bg: '#F6F1E8',
  card: '#FFFFFF',
  ink: '#241A12',
  muted: '#6E5F4E',
  line: '#E8DFCF',
  dark: '#2B2118',
  dark2: '#4A3220',
  gold: '#B8913E',
  goldDark: '#8A6A2A',
  goldSoft: '#F3E9D2',
  ok: '#2F8F5B',
  okSoft: '#E1F3E8',
  bad: '#C2412D',
  badSoft: '#FBE6E1',
  blue: '#2D6CDF',
  blueSoft: '#E3ECFC',
  amber: '#96590A',
  amberSoft: '#FCEFD9',
  purple: '#7A4FD0',
  shade: 'rgba(20,14,8,0.5)',
  // 2.0.2 polish: one neutral for quiet surfaces (loading blocks, bar tracks, plain pills, round ✕), day and night
  soft2: '#EFE8DC',
  // 2.3.0: the gold of a main button (white words on it can be read), what is written on a filled button, the inside of a
  // typing box and its hint
  goldBtn: '#94702A', onFill: '#FFFFFF', field: '#FFFDF9', hint: '#8F8170',
};
// Version 2.0: the night look (Settings): darker colours with the same meanings.
const NIGHT = {
  bg: '#16110D', card: '#231B15', ink: '#F1E8DA', muted: '#B3A592', line: '#3A3027', dark: '#0E0A07', dark2: '#2E2219',
  gold: '#C9A24E', goldDark: '#E0BF73', goldSoft: '#3A2E1C', ok: '#5DBB86', okSoft: '#1D3326', bad: '#E06A55', badSoft: '#3D201A',
  blue: '#6E9BEF', blueSoft: '#1B2740', amber: '#E8A84A', amberSoft: '#3A2C16', purple: '#A88BEA', shade: 'rgba(0,0,0,0.6)', soft2: '#2E261E',
  goldBtn: '#C9A24E', onFill: '#16110D', field: '#1C1510', hint: '#8D806F',
};
export const C = { ...DAY };
// 2.3.0: one set of measures for the whole app (DESIGN.md says when to use which).
export const SP = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 }; // gaps and padding
export const R = { sm: 8, btn: 10, card: 14, sheet: 20, pill: 999 }; // corners: small things, main buttons, cards, sheets, tags
export const ICON = { sm: 16, md: 20 }; // beside small text; everywhere else
export const NUM = { fontVariant: ['tabular-nums'] }; // money and counts: every figure equally wide, so columns line up
// Styles that follow the colours: `themed(() => ({ ... }))` instead of StyleSheet.create; a change of look makes new
// sheets the next time a style is read (the app shows its screens again after setNight).
let themeV = 0;
export const isNight = () => C.bg === NIGHT.bg;
export function setNight(on) {
  if (Boolean(on) === isNight()) return false;
  Object.assign(C, on ? NIGHT : DAY);
  Object.values(STATUS).forEach((v) => { const k = v.key; v.color = C[k[0]]; v.soft = k[1] ? C[k[1]] : C.soft2; });
  themeV += 1;
  return true;
}
// "Large" text (Settings): every font size in the styles is made 12% bigger.
let big = 1;
export function setLarge(on) { const f = on ? 1.12 : 1; if (f === big) return false; big = f; themeV += 1; return true; }
const grow = (o) => {
  if (big === 1) return o;
  const out = {};
  Object.entries(o).forEach(([k, st]) => { out[k] = st && typeof st === 'object' ? { ...st, ...(st.fontSize ? { fontSize: Math.round(st.fontSize * big * 10) / 10 } : {}), ...(st.lineHeight ? { lineHeight: Math.round(st.lineHeight * big) } : {}) } : st; });
  return out;
};
export function themed(fn) {
  let v = -1;
  let sheet = null;
  return new Proxy({}, { get(_, k) { if (v !== themeV) { sheet = StyleSheet.create(grow(fn())); v = themeV; } return sheet[k]; } });
}
// One colour per order status, used on cards, pills and the progress line.
export const STATUS = {
  pending: { label: 'New', color: C.bad, soft: C.badSoft, step: 0, key: ['bad', 'badSoft'] },
  acknowledged: { label: 'Received', color: C.blue, soft: C.blueSoft, step: 1, key: ['blue', 'blueSoft'] },
  preparing: { label: 'Preparing', color: C.amber, soft: C.amberSoft, step: 2, key: ['amber', 'amberSoft'] },
  ready: { label: 'Ready', color: C.ok, soft: C.okSoft, step: 3, key: ['ok', 'okSoft'] },
  done: { label: 'Done', color: C.muted, soft: C.soft2, step: 4, key: ['muted'] },
  cancelled: { label: 'Cancelled', color: C.muted, soft: C.soft2, step: -1, key: ['muted'] },
};
export const TYPE = { dinein: 'At the cafe', pickup: 'Pickup', delivery: 'Delivery' };
export const TYPE_ICON = { dinein: '🍽', pickup: '🛍', delivery: '🛵' };
export const shadow = { elevation: 2, shadowColor: '#3B2A1A', shadowOpacity: 0.07, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } };
export const rs = (n) => `Rs. ${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
export const clock = (iso) => {
  if (!iso) return '';
  const d = new Date(Date.parse(iso) + 345 * 60e3);
  const h = d.getUTCHours();
  return `${((h + 11) % 12) + 1}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
export const ago = (iso) => {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
};
export const minsLeft = (iso) => Math.round((Date.parse(iso) - Date.now()) / 60e3);
