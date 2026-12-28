// What the homepage knows, put together from the cafe's own live lists. Every card asks for its own; what several need is
// asked once (core/live.js).
import { useEffect, useState } from 'react';
import { useLive } from '../../core/live';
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
// Everything that waits for her, most urgent first. Each: { key, icon, tone, title, sub, button, to:[part, page, params] | run }
export function useNeeds() {
  const orders = useLive('/api/desk/orders', FAST); const duties = useLive('/api/desk/duties', CALM); const asks = useLive('/api/desk/approvals', FAST);
  const calls = useLive('/api/desk/calls', FAST); const chats = useLive('/api/desk/chats', 15); const bookings = useLive('/api/desk/bookings', CALM); const stock = useLive('/api/desk/supplies', SLOW);
  const out = [];
  const fresh = (orders.data || []).filter((o) => o.status === 'pending');
  if (fresh.length) out.push({ key: 'fresh', icon: 'Receipt', tone: 'bad', title: `${plural(fresh.length, 'new order')} not received yet`, sub: fresh.slice(0, 2).map((o) => `${o.tableNo ? `Table ${o.tableNo}` : o.name || 'Guest'}, ${rs(o.total)}`).join(' and '), button: 'Open', to: ['orders'] });
  (asks.data || []).filter((a) => a.status === 'waiting').forEach((a) => out.push({ key: `ask-${a.id}`, icon: 'Percent', tone: 'bad', title: `${a.by} asks for ${a.percent}% off`, sub: [a.what, `${rs(a.amount)} off a bill of ${rs(a.total)}`].filter(Boolean).join(', '), ask: a }));
  (calls.data || []).forEach((c) => out.push({ key: `call-${c.id}`, icon: 'Bell', tone: 'warn', title: `Table ${c.table}: ${c.label}`, sub: 'A guest is waiting', call: c }));
  const d = duties.data;
  if (d) {
    ((d.handover || {}).waiting || []).forEach((h) => out.push({ key: `hand-${h.id}`, icon: 'HandCoins', tone: 'gold', title: `${h.name} handed you ${rs(h.amount)}`, sub: h.note || 'Press when the money is in your hands', hand: h }));
    if (d.openCash) out.push({ key: 'open', icon: 'Banknote', tone: 'warn', title: 'Morning cash is not counted', sub: 'The drawer needs its first count', button: 'Count', to: ['money', 'main'] });
    if (d.staleCash) out.push({ key: 'stale', icon: 'Banknote', tone: 'warn', title: 'Yesterday\'s drawer is still open', sub: 'It was never counted in the evening', button: 'Open', to: ['money', 'main'] });
    if (d.closeCash) out.push({ key: 'close', icon: 'Banknote', tone: 'warn', title: 'Evening cash is not counted', sub: 'Count the drawer before leaving', button: 'Count', to: ['money', 'main'] });
  }
  const book = (bookings.data || []).filter((b) => b.status === 'pending');
  if (book.length) out.push({ key: 'book', icon: 'CalendarDays', tone: 'gold', title: `${plural(book.length, 'booking')} to confirm`, sub: book.slice(0, 2).map((b) => b.name).join(' and '), button: 'Open', to: ['bookings'] });
  if (chats.data && chats.data.unread) out.push({ key: 'chat', icon: 'MessageCircle', tone: 'blue', title: `${plural(chats.data.unread, 'unread message')} from customers`, sub: ((chats.data.rows || []).find((r) => r.unread) || {}).name || '', button: 'Read', to: ['chats'] });
  const low = lowOnes(stock.data);
  if (low.length) out.push({ key: 'low', icon: 'Package', tone: low.some((i) => i.out) ? 'bad' : 'warn', title: low.length === 1 ? `${low[0].name} is running low` : `${low.length} things are running low`, sub: low.slice(0, 3).map((i) => i.name).join(', '), button: 'Open', to: ['stock'] });
  return { list: out, ready: Boolean(orders.data && duties.data), orders, duties, stock };
}
