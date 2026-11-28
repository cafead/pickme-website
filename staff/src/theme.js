// Espresso and gold: the cafe's colours, darker and bolder than the customers' app so the two are never mixed up.
export const C = {
  bg: '#F6F1E8',
  card: '#FFFFFF',
  ink: '#241A12',
  muted: '#7C6C5A',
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
  amber: '#D98A1B',
  amberSoft: '#FCEFD9',
  purple: '#7A4FD0',
  shade: 'rgba(20,14,8,0.5)',
};
// One colour per order status, used on cards, pills and the progress line.
export const STATUS = {
  pending: { label: 'New', color: C.bad, soft: C.badSoft, step: 0 },
  acknowledged: { label: 'Accepted', color: C.blue, soft: C.blueSoft, step: 1 },
  preparing: { label: 'Preparing', color: C.amber, soft: C.amberSoft, step: 2 },
  ready: { label: 'Ready', color: C.ok, soft: C.okSoft, step: 3 },
  done: { label: 'Done', color: C.muted, soft: '#EFEAE2', step: 4 },
  cancelled: { label: 'Cancelled', color: C.muted, soft: '#EFEAE2', step: -1 },
};
export const TYPE = { dinein: 'At the cafe', pickup: 'Pickup', delivery: 'Delivery' };
export const TYPE_ICON = { dinein: '🍽', pickup: '🛍', delivery: '🛵' };
export const shadow = { elevation: 3, shadowColor: '#3B2A1A', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } };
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
