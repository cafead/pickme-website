// What a customer is told about an order: only what has really happened.
import { BOOKING_STATUS, STATUS, finished } from './logic';

export const KIND = { dinein: 'At the cafe', pickup: 'Pickup', delivery: 'Delivery' };
export const nameOf = (o) => (o.kind === 'booking' ? `Table for ${o.people}` : o.hasWhole ? 'Cake order' : KIND[o.type] || 'Order');
export const riding = (o) => o.type === 'delivery' && o.delivery && ['picked', 'onway'].includes(o.delivery.status);
// The rider is named once he has answered or has the food, never before.
export const riderKnown = (d) => Boolean(d && (d.toCafe || ['picked', 'onway', 'delivered', 'returned'].includes(d.status) || (d.stage && ['toCafe', 'atCafe', 'pickup', 'onway', 'near', 'arrived', 'delivered'].includes(d.stage.key))));
const STAGE = { onway: 'On the way', near: 'Almost there', arrived: 'The rider is here' };

export function saying(o) {
  if (o.notDelivered) return { label: 'Not delivered', text: 'The rider could not reach the customer at the address.', tone: 'bad' };
  const base = (o.kind === 'booking' ? BOOKING_STATUS : STATUS)[o.status] || { label: 'Sent', text: '' };
  const stage = !finished(o) && o.type === 'delivery' && o.delivery && o.delivery.stage;
  const label = (stage && STAGE[stage.key]) || (riding(o) && !finished(o) ? 'On the way' : base.label);
  const tone = ['cancelled', 'declined'].includes(o.status) ? 'bad' : ['ready', 'confirmed', 'seated', 'done'].includes(o.status) ? 'ok' : 'gold';
  return { label, text: (stage && stage.text) || base.text, tone };
}
export function stepsOf(o) {
  const way = o.type === 'delivery';
  const names = way ? ['Placed', 'Received', 'Preparing', 'On the way', 'Delivered'] : ['Placed', 'Received', 'Preparing', 'Ready', 'Done'];
  let at = (STATUS[o.status] || {}).step;
  if (o.kind === 'booking' || at === undefined || at < 0) return null;
  if (o.status === 'done' || (way && o.delivery && o.delivery.status === 'delivered')) at = 4;
  else if (way) at = riding(o) ? 3 : Math.min(at, 2);
  return { names, at };
}
