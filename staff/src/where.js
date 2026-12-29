// 2.3.0: where a notice leads, the same for a tap on the phone's notification and on a row behind the bell.
// `page` comes with the owner's notices (server: ALERTS.owner); rows kept from before only have a kind.
const ORDER = ['order', 'eta', 'start', 'unreach', 'cancel'];
const WEB = {
  stock: ['/bill#stock', 'Update inventory'],
  cash: ['/bill#cash', 'Cash'],
  supply: ['/bill#supplies', 'Supplies'],
  supplies: ['/bill#supplies', 'Supplies'],
};
// Pages of the website's admin: the owner's login only.
const ADMIN = {
  booking: ['/admin#view=bookings', 'Bookings'],
  review: ['/admin#view=reviews', 'Reviews'],
  message: ['/admin#view=messages', 'Messages'],
  security: ['/admin#view=security', 'Staff and security'],
  fonepay: ['/admin#view=security', 'Fonepay payments'],
  history: ['/admin#view=history', 'History and backup'],
  ipad: ['/admin#view=ipad', 'iPad wishes'],
  sms: [`/admin#edit=${encodeURIComponent('SMS to customers|SMS: test')}`, 'SMS to customers'],
  phones: ['/bill#phones', 'Phones and versions'],
};
export function whereTo(d, owner) {
  if (!d) return null;
  if (ORDER.includes(d.kind) && d.id) return { order: String(d.id) };
  const w = WEB[d.page] || WEB[d.kind] || (owner ? ADMIN[d.page] || ADMIN[d.kind] : null);
  return w ? { web: w } : null;
}
