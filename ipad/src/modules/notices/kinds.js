// What each notice is about: its picture, its colour, the filter it belongs to, and the page that answers it. The bell's
// list and a tap on a notification (push.js) use the same table.
import { Icons as I } from '../../ui';
import { MODULES } from '..';

const ORDER = /^PM-\d{6}-\w+$/;
const PROBLEM = /^\d{4}-\d{2}-\d{2}-[a-f0-9]{8}$/;
const order = (id) => (ORDER.test(id) ? ['orders', 'order', { id }] : ['orders', 'main', { tab: 'live' }]);

// kind: [icon, tone, filter, where(id)]
const KINDS = {
  order: [I.Receipt, 'gold', 'orders', order], start: [I.ChefHat, 'gold', 'orders', order], cancel: [I.CircleX, 'bad', 'orders', order], status: [I.Receipt, 'gold', 'orders', order], info: [I.Info, 'blue', 'other', order],
  eta: [I.Bike, 'blue', 'orders', order], delivery: [I.Bike, 'blue', 'orders', order], ride: [I.Bike, 'blue', 'orders', order], unreach: [I.Phone, 'bad', 'orders', order], call: [I.Bell, 'bad', 'orders', () => ['orders', 'main', { tab: 'live' }]],
  tab: [I.Armchair, 'gold', 'orders', (id) => ['billing', 'main', { tab: id }]],
  cash: [I.Wallet, 'bad', 'money', () => ['money']], remind: [I.Wallet, 'warn', 'money', () => ['money']], handover: [I.HandCoins, 'gold', 'money', () => ['money']], fonepay: [I.QrCode, 'warn', 'money', (id) => ['money', 'fonepay', { ref: id }]],
  stock: [I.Package, 'warn', 'stock', () => ['stock', 'main', { tab: 'menu' }]], supply: [I.ShoppingBasket, 'warn', 'stock', () => ['stock', 'shopping']],
  approval: [I.Percent, 'bad', 'other', () => ['team']], update: [I.Phone, 'blue', 'other', () => ['team', 'phones']], test: [I.Bell, 'blue', 'other', () => ['team', 'ringing']],
  booking: [I.CalendarDays, 'gold', 'other', (id) => ['bookings', 'booking', { id }]], message: [I.Mail, 'blue', 'other', (id) => ['bookings', 'message', { id }]], review: [I.Star, 'gold', 'other', () => ['bookings', 'main', { tab: 'reviews' }]],
  chat: [I.MessageCircle, 'blue', 'other', (id) => ['chats', 'main', { id }]], team: [I.Users, 'blue', 'other', () => ['chats', 'main', { room: 'team' }]], mention: [I.Users, 'blue', 'other', () => ['chats', 'main', { room: 'team' }]], dm: [I.MessageCircle, 'blue', 'other', (id) => ['chats', 'main', { dm: id }]],
};
// Notices made for the owner alone carry no kind of their own; a push says its page, in the list the title has to.
const OWN = [
  [/^SMS:/, 'sms', [I.MessageCircle, 'warn', () => ['site']]],
  [/^iPad app:/, 'ipad', [I.Lightbulb, 'blue', () => ['requests']]],
  [/data file|website had errors|refused again/i, 'history', [I.TriangleAlert, 'bad', () => ['safety', 'log']]],
  [/reported a problem$/, '', [I.Bug, 'bad', (id) => (PROBLEM.test(id) ? ['team', 'problem', { id }] : ['team', 'problems'])]],
];
export const FILTERS = [['', 'All'], ['orders', 'Orders'], ['money', 'Money'], ['stock', 'Stock'], ['other', 'The rest']];

// n: a row of the list, or the data that came with a notification ({ kind, id, page }).
export function about(n) {
  const id = String(n.ref || n.id || '');
  const own = OWN.find(([title, page]) => (n.page ? n.page === page : title.test(n.title || '')));
  if (own && !(KINDS[n.kind] && n.kind !== 'owner')) { const [icon, tone, where] = own[2]; return { icon, tone, filter: 'other', to: where(id) }; }
  const [icon, tone, filter, where] = KINDS[n.kind] || [I.Bell, 'gold', 'other', null];
  return { icon, tone, filter, to: where ? where(id) : null };
}
// Opens it. A page another part does not have (yet) falls back to that part's first page.
export function open(go, to) {
  if (!to) return;
  const [part, page = 'main', params] = to;
  const mod = MODULES.find((m) => m.id === part);
  if (!mod) return;
  const there = Boolean(mod.screens[page]);
  go(part, there ? page : 'main', { ...(there ? params : {}), at: Date.now() });
}
// "Owner" in the server's words is Arpana's sign-in; the second owner is written with his name. (8)
const arpana = (t) => t.replace(/\b(by|from) Owner\b/g, '$1 Arpana').replace(/^((?:PM-[\w-]+: )?)Owner (?=called|started|wrote|gave|took)/, '$1Arpana ');
// The server writes for the staff phones; here the app's own words are used.
export const plain = (t) => arpana(String(t || '')).replace(/ ?\((LESS|MORE) by Rs\.? ?([\d,.]+)\)/g, (w, k, n) => `, Rs ${n} ${k === 'LESS' ? 'less' : 'more'} than handed over`).replace(/acknowledged/gi, (w) => (w[0] === 'A' ? 'Received' : 'received')).replace(/\bdriver\b/g, 'rider').replace(/\bDriver\b/g, 'Rider').replace(/Rs\.? ?(?=\d)/g, 'Rs\u00a0').replace(/ · /g, ', ').replace(/\bNOT\b/g, 'not').replace(/\bSHORT\b/g, 'short').replace(/\bCANCELLED\b/g, 'cancelled').replace(/ — |—/g, ', ');
