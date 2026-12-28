// What the homepage knows, put together from the cafe's own live lists. Every card asks for its own; what several need is
// asked once (core/live.js).
import { useEffect, useState } from 'react';
import { useLive } from '../../core/live';
import { isNew, kindOf, useMessages, useReviews } from '../bookings/data';
import { shopping } from '../stock/data';
import { addDays, hourNow, plural, rs, today, weekday } from '../../core/format';

export const FAST = 8, CALM = 30, SLOW = 120;
export function useNow(ms = 60000) { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set((x) => x + 1), ms); return () => clearInterval(t); }, [ms]); return { day: today(), hour: hourNow() }; }
export const useDay = (d, every) => useLive(`/api/admin/summary?from=${d}&to=${d}`, every);
export function useSales() {
  const { day, hour } = useNow();
  const old = addDays(day, -7);
  const now = useDay(day, CALM); const before = useDay(old, 3600);
  const month = useLive(`/api/admin/summary?from=${addDays(day, -13)}&to=${day}`, SLOW);
  const t = now.data; const b = before.data;
  const total = t ? t.total : 0;
  // Last week's money by this time of day: whole hours, and the running hour by its part.
  const by = b ? (b.hourTotals || []).reduce((s, v, h) => s + (h + 1 <= hour ? v : h < hour ? v * (hour - h) : 0), 0) : null;
  const days = {}; if (month.data) for (let i = 13; i >= 0; i -= 1) { const d = addDays(day, -i); days[d] = (month.data.days || {})[d] || { orders: 0, total: 0 }; }
  return { day, hour, now, before, month, total, by, change: by > 0 ? Math.round(((total - by) / by) * 100) : null, weekday: weekday(old), days };
}
export const OPEN = ['pending', 'acknowledged', 'preparing', 'ready'];
export const openOrders = (list) => (list || []).filter((o) => OPEN.includes(o.status)).sort((a, b) => (OPEN.indexOf(a.status) - OPEN.indexOf(b.status)) || (a.createdAt < b.createdAt ? -1 : 1));
export const STEP = { pending: ['New', 'bad', 1], acknowledged: ['Received', 'gold', 2], preparing: ['Preparing', 'warn', 3], ready: ['Ready', 'ok', 4] };
export const KIND = { dinein: 'At the cafe', pickup: 'Pickup', delivery: 'Delivery', preorder: 'Pre-order' };

const items = (stock) => (stock && stock.items ? stock.items : []);
export const lowOnes = (stock) => items(stock).filter((i) => i.lowNow || i.out).sort((a, b) => (b.out - a.out) || (a.name < b.name ? -1 : 1));
const online = (o) => ['esewa', 'fonepay'].includes((o.payment || {}).method);
const who = (o) => (o.tableNo ? `Table ${o.tableNo}` : o.name || 'Guest');
// One thing opens itself, several open their list.
const orderPage = (list) => (list.length === 1 ? ['orders', 'order', { id: list[0].id }] : ['orders', 'main', { tab: 'live' }]);
// Orders that still need a person after they were received: a payment to check, points to approve, money to give back.
// The badge beside Orders may use the same list.
export const troubled = (list) => (list || []).map((o) => {
  if (o.refund && o.refund.need) return { o, kind: 'refund', icon: 'Undo2', tone: 'bad', title: `Give ${rs(o.refund.amount)} back to ${who(o)}`, sub: 'The order was paid and then cancelled' };
  if (!OPEN.includes(o.status) || o.status === 'pending') return null;
  if (online(o) && !o.paid) return { o, kind: 'pay', icon: 'QrCode', tone: 'warn', title: `Check the payment of ${who(o)}`, sub: `${rs(o.total)} should be in Fonepay or eSewa` };
  if (o.points && o.points.asked && o.points.approved === null) return { o, kind: 'points', icon: 'Star', tone: 'gold', title: `${who(o)} wants to use points`, sub: `${o.points.asked} points, order of ${rs(o.total)}` };
  return null;
}).filter(Boolean);
// Everything that waits for her, most urgent first. Each: { key, icon, tone, title, sub, to: [part, page, params] } and for the
// things that are answered here: ask (a discount), hand (cash handed over), call (a table).
export function useNeeds() {
  const orders = useLive('/api/desk/orders', FAST); const duties = useLive('/api/desk/duties', CALM); const asks = useLive('/api/desk/approvals', FAST);
  const calls = useLive('/api/desk/calls', FAST); const chats = useLive('/api/desk/chats', 15); const bookings = useLive('/api/desk/bookings', CALM); const stock = useLive('/api/desk/supplies', SLOW);
  const riders = useLive('/api/desk/rider-status', FAST);
  const messages = useMessages(); const reviews = useReviews();
  const walks = useLive('/api/admin/walk/state', 300);
  const out = [];
  const fresh = (orders.data || []).filter((o) => o.status === 'pending');
  (asks.data || []).filter((a) => a.status === 'waiting').forEach((a) => out.push({ key: `ask-${a.id}`, icon: 'Percent', tone: 'bad', title: `${a.by} asks for ${a.percent}% off`, sub: [a.what, `${rs(a.amount)} off a bill of ${rs(a.total)}`].filter(Boolean).join(', '), ask: a }));
  if (fresh.length) out.push({ key: 'fresh', icon: 'Receipt', tone: 'bad', title: `${plural(fresh.length, 'order')} not received yet`, sub: fresh.length > 2 ? `${fresh.slice(0, 2).map(who).join(', ')} and ${fresh.length - 2} more` : fresh.map((o) => `${who(o)}, ${rs(o.total)}`).join(' and '), to: orderPage(fresh) });
  (calls.data || []).forEach((c) => out.push({ key: `call-${c.id}`, icon: 'Bell', tone: 'warn', title: `Table ${c.table}: ${c.label}`, sub: 'A guest is waiting', call: c }));
  // One rider with several deliveries is one row.
  const slow = {}; Object.entries(riders.data || {}).filter(([, r]) => r && (r.noAnswer || r.late)).forEach(([id, r]) => { const k = `${r.driver || 'The rider'} ${r.noAnswer ? 'has not answered' : 'is late'}`; (slow[k] = slow[k] || []).push(id); });
  Object.entries(slow).forEach(([title, ids]) => { const about = ids.map((id) => (orders.data || []).find((o) => o.id === id)).filter(Boolean).map(who);
    out.push({ key: `rider-${title}`, icon: 'Bike', tone: 'bad', title: ids.length > 1 ? `${title}, ${ids.length} deliveries` : title, sub: about.length ? `Call him about ${about.slice(0, 2).join(' and ')}${about.length > 2 ? ` and ${about.length - 2} more` : ''}` : 'Call him about the delivery', to: ids.length === 1 ? ['orders', 'order', { id: ids[0] }] : ['orders', 'main', { tab: 'live' }] }); });
  troubled(orders.data).forEach((x) => out.push({ key: `${x.kind}-${x.o.id}`, icon: x.icon, tone: x.tone, title: x.title, sub: x.sub, to: ['orders', 'order', { id: x.o.id }] }));
  const d = duties.data;
  if (d) {
    ((d.handover || {}).waiting || []).forEach((h) => out.push({ key: `hand-${h.id}`, icon: 'HandCoins', tone: 'gold', title: `${h.name} handed you ${rs(h.amount)}`, sub: h.note || 'Press when the money is in your hands', hand: h, to: ['money', 'main', {}] }));
    if (d.openCash) out.push({ key: 'open', icon: 'Banknote', tone: 'warn', title: 'Count the morning cash', sub: 'The drawer needs its first count', to: ['money', 'main', { do: 'open' }] });
    if (d.staleCash) out.push({ key: 'stale', icon: 'Banknote', tone: 'warn', title: 'Yesterday\'s drawer is still open', sub: 'It was never counted in the evening', to: ['money', 'main', {}] });
    if (d.closeCash) out.push({ key: 'close', icon: 'Banknote', tone: 'warn', title: 'Count the evening cash', sub: 'The drawer, before leaving', to: ['money', 'main', { do: 'close' }] });
  }
  const book = (bookings.data || []).filter((b) => b.status === 'pending').sort((a, b) => (`${a.date}${a.time}` < `${b.date}${b.time}` ? -1 : 1));
  if (book.length) out.push({ key: 'book', icon: 'CalendarDays', tone: 'gold', title: `${plural(book.length, 'booking')} to confirm`, sub: book.length > 2 ? `${book.slice(0, 2).map((b) => b.name).join(', ')} and ${book.length - 2} more` : book.map((b) => b.name).join(' and '), to: ['bookings', 'main', { tab: 'tables', day: book[0].date }] });
  const said = ((chats.data || {}).rows || []).filter((r) => r.unread);
  if (chats.data && chats.data.unread) out.push({ key: 'chat', icon: 'MessageCircle', tone: 'blue', title: `${plural(chats.data.unread, 'unread message')}`, sub: said.length ? `From ${said.slice(0, 2).map((r) => r.name || 'a guest').join(' and ')}` : 'From customers', to: ['chats', 'main', said.length ? { id: said[0].id } : {}] });
  const post = (messages.data || []).filter((m) => !m.read); const rated = (reviews.data || []).filter(isNew);
  if (post.length) out.push({ key: 'post', icon: 'Mail', tone: 'blue', title: post.length === 1 ? `${kindOf(post[0])} from ${post[0].name || 'the website'}` : `${post.length} messages from the website`, sub: post.length === 1 ? 'Sent from the website, not answered yet' : `From ${post.slice(0, 2).map((m) => m.name || 'a guest').join(' and ')}`, to: ['bookings', 'main', { tab: 'messages' }] });
  if (rated.length) out.push({ key: 'rated', icon: 'Star', tone: 'gold', title: `${plural(rated.length, 'guest review')} to read`, sub: 'You decide whether the website shows it', to: ['bookings', 'main', { tab: 'reviews' }] });
  const low = lowOnes(stock.data);
  const asked = stock.data && stock.data.needs ? shopping(stock.data).buy.filter((r) => r.need && !low.some((i) => r.item && i.id === r.item.id)) : [];
  if (asked.length) out.push({ key: 'asked', icon: 'ShoppingBasket', tone: 'gold', title: asked.length === 1 ? `Staff asked for ${asked[0].name}` : `Staff asked for ${asked.length} things`, sub: asked.length === 1 ? 'It is on the shopping list' : asked.slice(0, 3).map((r) => r.name).join(', '), to: ['stock', 'shopping'] });
  if (low.length) out.push({ key: 'low', icon: 'Package', tone: low.some((i) => i.out) ? 'bad' : 'warn', title: low.length === 1 ? `${low[0].name} is running low` : `${low.length} things are running low`, sub: low.slice(0, 3).map((i) => i.name).join(', '), to: ['stock', 'shopping'] });
  (((walks.data || {}).places) || []).filter((p) => p.waiting).forEach((p) => out.push({ key: `walk-${p.id}`, icon: 'Rotate3d', tone: 'gold', title: `${p.id === 'new-cafe' ? 'New cafe in 3D' : 'Cafe and garden in 3D'}: a new version is ready`, sub: 'It shows only after you say so', to: [p.id === 'new-cafe' ? 'newcafe' : 'walk'] }));
  // What could not be asked is named, and never hides what is known.
  const parts = [['orders', orders], ['the cash', duties], ['discount requests', asks], ['table calls', calls], ['chats', chats], ['bookings', bookings], ['stock', stock]];
  const dead = parts.filter(([, l]) => l.data == null && l.error);
  return { list: out, ready: parts.every(([, l]) => l.data != null || l.error), missing: dead.map(([n]) => n), again: () => Promise.all(dead.map(([, l]) => l.reload())), orders, duties, stock };
}
