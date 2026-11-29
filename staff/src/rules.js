// Pay-on-delivery rules (owner, 29 Nov 2026): ANDROID ONLY for now. The iPhone copy follows in a later build:
// set DRIVER_ONLY_COD to true for every platform (see claude/pick-me-app-build-log.md, "iPhone later").
//
// 1. A delivery that is paid at the door (pay on delivery / pay later) can only be started, delivered, paid and closed by the
//    delivery driver. Cafe staff keep: acknowledge, prepare, mark ready, print the bill, cancel, take the driver's cash.
//    The owner keeps every button (so a dead driver phone never locks an order).
// 2. A message tells the kitchen when to start if the driver arrives later than the food is ready. Display only: it never
//    stops staff from pressing Preparing or anything else.
import { Platform } from 'react-native';
import { clock } from './theme';

export const DRIVER_ONLY_COD = Platform.OS === 'android';

// The driver takes the money at the door: every delivery that was not paid online.
export const driverCollects = (o) => Boolean(o && o.type === 'delivery' && !['esewa', 'fonepay'].includes((o.payment || {}).method));
// True when THIS login (staff, not the owner) may not start the ride, deliver, take the payment or close this order.
export const lockedForStaff = (o, role) => DRIVER_ONLY_COD && role === 'staff' && driverCollects(o);

// "Prepare food 10 min later": the driver needs more time to reach the cafe than the food takes.
export function holdHint(o, foodMin) {
  if (!DRIVER_ONLY_COD || !o || o.type !== 'delivery' || !o.driver) return null;
  const d = o.delivery || {};
  if (!d.eta || ['preparing', 'ready', 'done', 'cancelled'].includes(o.status) || ['picked', 'onway', 'delivered', 'returned'].includes(d.status)) return null;
  const food = Number(foodMin) || (o.prep && Number(o.prep.min)) || 0;
  if (!(food > 0)) return null;
  const arrive = Date.parse(d.eta.at) + d.eta.min * 60e3;
  const left = Math.ceil((arrive - Date.now()) / 60e3);
  const wait = left - food;
  if (wait < 1) return null;
  const first = String(o.driver.name || 'The driver').split(' ')[0];
  return `${first} reaches the cafe in ${left} min but this order takes ${food} min: prepare the food ${wait} min later (about ${clock(new Date(arrive - food * 60e3).toISOString())}).`;
}
