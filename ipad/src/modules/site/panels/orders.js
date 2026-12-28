import { Bike, CreditCard, Bell, MessageCircle, Send, ListChecks } from '../../../ui/icons';
import { rs } from '../../../core/format';
import { area, block, num, own, photo, pick, text, way, yes } from '../f';
import { DeliveryPreview, SpotOnMap } from '../previews';
import SmsTest from '../SmsTest';
import { example, parts } from '../sms';

const sms = (k, l, when) => [yes(`sms.${k}`, l), area(`sms.${k}Text`, 'Its text', { when, say: (v, c) => `${v.length} letters, ${parts(v)}. Reads: "${example(v, c)}"` })];
const FEE = 'Rs';

export default [
  { id: 'ways', name: 'Ways to order', icon: ListChecks, see: false, words: 'ordering delivery pickup takeaway dine in at the cafe features switches on off fonepay checkout cod cash google map pin sold out live status order again', say: (c) => [c.ordering.delivery !== false && 'Delivery', c.ordering.pickup !== false && 'Pickup', c.ordering.dinein !== false && 'At the cafe'].filter(Boolean).join(', ') || 'No online orders', note: 'Switch any of these off at once if it does not work as it should. Nothing is lost.', blocks: [
    block('Online orders', [yes('ordering.delivery', 'Delivery', { now: way('ordering.delivery', 'Delivery') }), yes('ordering.pickup', 'Pickup', { now: way('ordering.pickup', 'Pickup'), hint: 'Whole cakes can always be picked up' }), yes('ordering.dinein', 'At the cafe', { now: way('ordering.dinein', 'Orders at the cafe'), hint: 'Guests who scan the QR on their table can always order' })]),
    block('Checkout', [yes('features.fonepayCheckout', 'Customers pay with Fonepay', { def: false, hint: 'A QR with the amount; the order is sent once Fonepay confirms. While off, only you see it, to try it.' }), yes('features.cod', 'Cash on delivery', { hint: 'With change for one note' }), yes('features.mapPin', 'Customers pin the delivery spot on a map'), yes('features.googleMap', 'Use the Google map', { hint: 'With satellite and place search, when it is set up. Off: the free map.' })]),
    block('After ordering', [yes('features.liveStatus', 'Customers follow their order live'), yes('features.driverTracking', 'Customers see the rider on a map while he is on the way'), yes('features.orderAgain', '"Order again" on past orders'), yes('features.soldOut', '"Sold out today" from the counter')]),
  ] },
  { id: 'delivery', name: 'Delivery and riders', icon: Bike, see: false, words: 'delivery fee charge price area radius km distance rider driver address hetauda zone', say: (c) => (c.delivery.on === false ? 'Off' : `Up to ${c.delivery.radiusKm} km, ${rs(c.payment.deliveryFee)}`), top: DeliveryPreview, blocks: [
    block('', [yes('delivery.on', 'Delivery is available', { now: way('delivery.on', 'Delivery'), hint: 'The rider can also set himself on leave' })]),
    block('Charges', [num('payment.deliveryFee', 'Delivery charge', { half: true, unit: FEE, max: 5000 }), num('payment.farFee', 'Charge further away', { half: true, unit: FEE, max: 5000 }), num('payment.farKm', 'Further away is more than', { half: true, unit: 'km', step: 0.5, max: 100 }), text('payment.deliveryNote', 'Delivery note', { hint: 'Customers read it at checkout' })]),
    block('Area', [num('delivery.radiusKm', 'We deliver up to', { unit: 'km', step: 0.5, min: 0.5, max: 100, hint: 'Pins outside this circle are refused' }), num('delivery.lat', 'Latitude of the cafe', { half: true, step: 0.000001, min: -90, max: 90 }), num('delivery.lng', 'Longitude of the cafe', { half: true, step: 0.000001, min: -180, max: 180, hint: 'In Google Maps, hold a finger on the cafe to read both' }), own(SpotOnMap, { k: 'delivery' })]),
    block('Rider', [pick('delivery.noAnswerMin', 'If he does not answer a new delivery, ring the counter after', { normal: '1', options: [['1', '1 minute'], ['2', '2 minutes'], ['3', '3 minutes']] })], 'Rider sign-ins are under Team, his deliveries under Orders and riders.'),
  ] },
  { id: 'payment', name: 'Payment QR codes', icon: CreditCard, see: false, words: 'esewa fonepay qr code pay money account bank instructions', say: (c) => [c.payment.fonepay.enabled && 'Fonepay', c.payment.esewa.enabled && 'eSewa'].filter(Boolean).join(' and ') || 'No online payment', note: 'A payment that is off is hidden everywhere: website, apps, billing and the rider.', blocks: [
    block('Fonepay', [yes('payment.fonepay.enabled', 'Accept Fonepay', { def: false }), photo('payment.fonepay.qr', 'Fonepay QR', { keep: true, ratio: 0.8 }), text('payment.fonepay.account', 'Name shown under the QR')]),
    block('eSewa', [yes('payment.esewa.enabled', 'Accept eSewa', { def: false }), photo('payment.esewa.qr', 'eSewa QR', { keep: true, ratio: 0.8 }), text('payment.esewa.account', 'Name or number shown under the QR')]),
    block('For customers', [area('payment.instructions', 'How to pay')]),
  ] },
  { id: 'table', name: 'Table buttons and Wi-Fi', icon: Bell, see: false, words: 'wifi password internet call staff bring bill water qr table', say: (c) => (c.tableHelp.wifiName ? `Wi-Fi: ${c.tableHelp.wifiName}` : 'No Wi-Fi name yet'), note: 'Guests who scan the QR on their table see these at the top.', blocks: [
    block('Buttons', [yes('features.tableButtons', 'Guests can call from their table', { hint: 'Calls ring at the counter' }), yes('tableHelp.show', 'Show Call staff, Bring the bill and Water please')]),
    block('Wi-Fi', [text('tableHelp.wifiName', 'Wi-Fi name', { half: true, hint: 'Empty: not shown', input: { autoCapitalize: 'none', autoCorrect: false } }), text('tableHelp.wifiPassword', 'Wi-Fi password', { half: true, input: { autoCapitalize: 'none', autoCorrect: false } })]),
  ] },
  { id: 'sms', name: 'SMS about orders', icon: MessageCircle, see: false, words: 'sparrow text message received ready on the way cancelled', say: (c) => (c.sms && c.sms.orders ? 'On' : 'Off'), note: 'Sent to Nepali mobiles only. Each SMS costs money. In a text, {id} is the order number, {link} the page to follow it, {rider} the rider\'s name and phone, {phone} the cafe\'s phone.', blocks: [
    block('', [yes('sms.orders', 'Send SMS about orders', { def: false })]),
    block('Received', sms('received', 'When the counter receives the order', (i, c) => c.sms && c.sms.received !== false)),
    block('Ready', sms('ready', 'When a pickup order is ready', (i, c) => c.sms && c.sms.ready !== false)),
    block('On the way', sms('onway', 'When the rider leaves with a delivery', (i, c) => c.sms && c.sms.onway !== false)),
    block('Cancelled', sms('cancelled', 'When the cafe cancels an order', (i, c) => c.sms && c.sms.cancelled !== false)),
  ] },
  { id: 'smstest', name: 'SMS test and last messages', icon: Send, see: false, words: 'sparrow test sms sent today month limit log', say: () => 'Try it on your own phone', blocks: [block('', [own(SmsTest)])] },
];
