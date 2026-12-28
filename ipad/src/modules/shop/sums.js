// The money of a customer's order, worked out as in their app. The server works it out again and has the last word.
import { rs } from '../../core/format';
import { lineSum } from './logic';

const digits = (v) => String(v || '').replace(/\D/g, '').slice(-10);
export const samePhone = (a, b) => digits(a).length > 6 && digits(a) === digits(b);

export function kmApart(a, b) {
  const r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export const areaOf = (c) => ({ lat: 27.4287, lng: 85.0322, radiusKm: 9, ...(c.delivery || {}) });
const farOf = (c) => { const p = c.payment || {}; return Number(p.farKm) > 0 && Number(p.farFee) > 0 ? { km: Number(p.farKm), fee: Number(p.farFee) } : null; };
export function feeFor(c, pin) {
  const near = Number((c.payment || {}).deliveryFee) || 0; const far = farOf(c);
  if (!pin) return near;
  if (Number.isFinite(pin.fee)) return pin.fee; // the server's own answer for this spot
  return far && kmApart(pin, areaOf(c)) > far.km ? far.fee : near;
}
export const feeRule = (c) => { const near = Number((c.payment || {}).deliveryFee) || 0; const far = farOf(c); return far ? `${rs(near)} up to ${far.km} km by road, ${rs(far.fee)} further` : rs(near); };

// points = { balance, sure } for the phone number typed; sure = the account may spend them by itself.
export function sums({ c, cart, type, pin, method, points, usePoints, welcomeDue, spin, maxRs }) {
  const L = c.loyalty || {};
  const each = Number(L.rupeesPerPoint) || 1;
  const food = lineSum(cart);
  const fee = type === 'delivery' ? feeFor(c, pin) : 0;
  const welcome = Math.min(Number(welcomeDue) || 0, food);
  const most = Math.min(points.balance, Math.floor((food - welcome) / each));
  const canPoints = most >= Math.max(1, Number(L.minSpend) || 0) && (points.sure || method === 'later' || method === 'cod');
  const pointsOff = canPoints && usePoints && points.sure ? most * each : 0;
  const wheelOff = spin ? Math.min(Math.floor(Math.max(0, food - pointsOff - welcome) * spin.percent / 100), Number(maxRs) > 0 ? Number(maxRs) : Infinity) : 0;
  return {
    food, fee, welcome, pointsOff, wheelOff, canPoints, pointsUse: canPoints ? most : 0, pointsWorth: most * each,
    earn: Math.floor(Math.max(0, food - pointsOff - welcome) * (Number(L.percent) || 0) / 100 / each),
    total: Math.max(0, food + fee - pointsOff - welcome - wheelOff),
  };
}
