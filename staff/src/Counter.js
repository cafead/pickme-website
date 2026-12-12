// The counter: every order as it comes in, table calls, table bookings. A new order pulses red until somebody
// acknowledges it with the time it takes; the card then says when to start making it and when the driver arrives.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, StyleSheet, LayoutAnimation, Linking, Share, Platform } from 'react-native';
import PayQr from './PayQr';
import * as api from './api';
import { useApp } from './store';
import { C, STATUS, TYPE, TYPE_ICON, rs, clock, ago, minsLeft, themed } from './theme';
import { Top, Card, Pill, Chip, Btn, Rise, Pulse, Empty, Skeleton, Small, P, H2, Press, Bar, Toggle, Avatar, RideBar, Sheet, Field, useToast, useTick } from './ui';
import { Approvals, Handovers } from './Owner';
import { quiet } from './notify';
import { holdHint } from './rules';
import ComingUp, { useComingUp } from './ComingUp';

const NP_DAY = (iso) => new Date(Date.parse(iso) + 345 * 60e3).toISOString().slice(0, 10);
export const QUICK = [5, 10, 15, 20, 30];
const hello = () => { const h = new Date(Date.now() + 345 * 60e3).getUTCHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

// One line that says what to do next with this order.
export function planLine(o, rides) {
  const d = o.delivery || {};
  if (o.notDelivered) return { text: 'Not delivered: brought back to the cafe', color: C.bad };
  if (!['done', 'cancelled'].includes(o.status)) {
    if (d.unreach) return { text: `Driver cannot reach the customer: call ${o.phone}`, color: C.bad };
    // Next build (5 Dec 2026): the rider's location off during a ride, and the rider at the customer's door.
    if (d.locOff && ['picked', 'onway'].includes(d.status)) return { text: `${o.driver ? o.driver.name : 'The rider'}'s location is OFF: the customer cannot see him. Call him.`, color: C.bad };
    if (d.arrivedAt && ['picked', 'onway'].includes(d.status)) return { text: `${o.driver ? o.driver.name : 'The rider'} is at the customer's address`, color: C.ok };
    const r = rides && rides[o.id];
    if (r && r.etaMin != null) return { text: `On the way · at the customer in ${r.etaMin} min (${clock(r.arriveAt)})`, color: C.ok };
    if (['picked', 'onway'].includes(d.status)) return { text: `On the way with ${o.driver ? o.driver.name : 'the driver'}`, color: C.ok };
    if (o.status === 'pending' && o.type === 'delivery' && o.driver) {
      if (d.eta) return { text: `${o.driver.name} can be here in ${Math.max(0, minsLeft(new Date(Date.parse(d.eta.at) + d.eta.min * 60e3).toISOString()))} min`, color: C.blue };
      return d.noAnswer ? null : { text: `Waiting for ${o.driver.name}'s time…`, color: C.muted };
    }
    if (o.type === 'delivery' && o.driver && o.status === 'ready' && !['picked', 'onway'].includes(d.status)) return { text: `Ready · waiting for ${o.driver.name} to start the ride`, color: C.ok };
    const hold = holdHint(o);
    if (hold && o.status === 'acknowledged') return { text: hold, color: C.amber };
    if (o.status === 'acknowledged' && o.prep && !o.prep.rang) return { text: `Start making at ${clock(o.prep.startAt)} · ready ${clock(o.prep.readyAt)}`, color: C.amber };
    if (o.prep && o.prep.readyAt && ['acknowledged', 'preparing'].includes(o.status)) { const m = minsLeft(o.prep.readyAt); return { text: m >= 0 ? `Ready in ${m} min (${clock(o.prep.readyAt)})` : `Should be ready: ${-m} min late`, color: m >= 0 ? C.blue : C.bad }; }
  }
  if (o.payment && o.payment.cashHeld) return { text: `Cash with the driver: ${rs(o.total)}`, color: C.amber };
  return null;
}

// Version 17 (1.8): where the rider is, and a red box with Call and "He told me on the phone" when he has not answered.
const seen = (sec) => (sec < 90 ? 'just now' : sec < 3600 ? `${Math.round(sec / 60)} min ago` : 'over an hour ago');
function RiderBox({ o, r, onPhone }) {
  if (!r || ['done', 'cancelled'].includes(o.status)) return null;
  const red = r.noAnswer || r.late;
  const first = String(r.driver || '').split(' ')[0];
  let txt;
  if (r.seenSec == null) txt = `${first}: location not shared yet`;
  else if (r.seenSec > 300) txt = `${first}: location not seen for ${Math.round(r.seenSec / 60)} min`;
  else if (['picked', 'onway'].includes(r.step)) txt = `${first} is on the road${r.km != null ? `, ${r.km} km from the cafe` : ''} · seen ${seen(r.seenSec)}`;
  else if (r.atCafe) txt = `${first} is at the cafe · seen ${seen(r.seenSec)}`;
  else txt = `${first} is about ${r.km} km away · seen ${seen(r.seenSec)}`;
  const map = r.where ? `https://www.google.com/maps?q=${r.where.lat},${r.where.lng}` : '';
  return (
    <View style={[s.rider, red && s.riderRed]}>
      {red ? <Text style={s.riderHead}>{r.noAnswer ? `${first} hasn't answered. Call him.` : `${first} is late. Call him.`}</Text> : null}
      <Press onPress={map ? () => Linking.openURL(map) : undefined}><Text style={[s.riderT, red && { color: C.bad }, r.seenSec > 300 && { color: C.bad, fontWeight: '800' }]}>🛵 {txt}{map ? '  ›' : ''}</Text></Press>
      {red ? (
        <View style={{ gap: 8, marginTop: 8 }}>
          {r.phone ? <Btn small kind="danger" title={`📞 Call ${first}`} onPress={() => Linking.openURL(`tel:${r.phone}`)} /> : null}
          <Btn small kind="dark" title="He told me on the phone" onPress={() => onPhone(o)} />
        </View>
      ) : null}
    </View>
  );
}
function MoneyLines({ o, act }) {
  const p = o.payment || {};
  const col = p.collected;
  return (
    <>
      {p.toCheck ? (
        <View style={s.moneyRow}><Text style={[s.plan, { color: C.purple, flex: 1, marginTop: 0 }]}>Check the {col && col.method === 'esewa' ? 'eSewa' : 'Fonepay'} statement for {rs(o.total)} (paid at the door)</Text><Btn small kind="ok" title="Seen" onPress={() => act(() => api.qrSeen(o.id), 'Payment checked')} /></View>
      ) : null}
      {o.refund && o.refund.need ? (
        <View style={{ marginTop: 8 }}>
          <Text style={[s.plan, { color: C.bad, marginTop: 0 }]}>Paid {rs(o.refund.amount)}: refund needed</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            <Btn small kind="line" title="Refunded" style={{ flex: 1 }} onPress={() => act(() => api.refundDone(o.id, 'refunded'), 'Marked as refunded')} />
            <Btn small kind="line" title="Keep as points" style={{ flex: 1 }} onPress={() => act(() => api.refundDone(o.id, 'credit'), 'Kept as Pick Me points')} />
          </View>
        </View>
      ) : null}
      {o.billNo && !o.paid ? <Text style={[s.plan, { color: C.blue }]}>Bill {o.billNo} printed · waiting for payment{o.type === 'delivery' ? ' (rider closes it at the door)' : ''}</Text> : null}
    </>
  );
}

// 2.0.1: the phone's share sheet (WhatsApp, Viber, SMS, Messenger...) with the order's tracking link.
async function shareLink(id) {
  try { const r = await api.orderLink(id); await Share.share({ message: r.text }); } catch (e) { /* closed, or no internet */ }
}
function OrderCard({ o, rides, onOpen, onAccept, onCancel, n, riderSt, onPhone, act, onPrint, canStart, onChat }) {
  const st = STATUS[o.status] || STATUS.pending;
  const plan = planLine(o, rides);
  const fresh = o.status === 'pending';
  const toCheck = ['esewa', 'fonepay'].includes(o.payment.method) && !o.paid && !['done', 'cancelled'].includes(o.status);
  const rs0 = riderSt && riderSt[o.id];
  return (
    <Rise delay={Math.min(n, 6) * 55}>
      <Card accent={st.color} onPress={() => onOpen(o.id)} buttons>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 22 }}>{TYPE_ICON[o.type]}</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.id} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{o.tableNo ? `Table ${o.tableNo} · ` : ''}{o.id}</Text>
            <Small><Text style={{ color: C.blue, fontWeight: '800' }}>{o.source === 'app' ? 'APP' : o.source === 'phone' ? 'PHONE' : 'ONLINE'}</Text> · {TYPE[o.type]}{o.hasWhole ? ' · Cake' : ''} · {ago(o.createdAt)}{o.name ? ` · ${o.name}` : ''}</Small>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <Pill text={o.cancelledBy === 'customer' ? 'CANCELLED BY GUEST' : o.notDelivered ? 'NOT DELIVERED' : st.label.toUpperCase()} color={st.color} soft={st.soft} dot={fresh} />
            <Text style={s.total}>{rs(o.total)}</Text>
          </View>
        </View>
        <Text style={s.lines} numberOfLines={2}>{(o.lines || []).map((l) => `${l.qty}× ${l.name}${l.label ? ` (${l.label})` : ''}`).join(', ')}</Text>
        {st.step >= 0 && st.step < 4 ? <View style={{ marginTop: 10 }}><Bar value={(st.step + 1) / 4} color={st.color} height={5} /></View> : null}
        {o.hush ? <Text style={[s.plan, { color: C.blue }]}>The cafe phone has this order first. This phone rings if it is not acknowledged in time.</Text> : null}
        {plan ? <Text style={[s.plan, { color: plan.color }]}>{plan.text}</Text> : null}
        {rides && rides[o.id] ? <RideBar progress={rides[o.id].progress} /> : null}
        {onPhone ? <RiderBox o={o} r={rs0} onPhone={onPhone} /> : null}
        {act ? <MoneyLines o={o} act={act} /> : null}
        {toCheck ? <Text style={[s.plan, { color: C.purple }]}>Online payment to check: call {o.phone}</Text> : null}
        {/* 2.0.1: the customer's tracking link (steps and the rider), to send in WhatsApp, Viber, SMS... */}
        {/* Next build (owner, 5 Dec 2026): every delivery card has Chat, which opens that customer's chat (about this order). */}
        {o.type === 'delivery' && !['done', 'cancelled'].includes(o.status) ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <Btn small kind="soft" icon="🔗" title="Send the tracking link" onPress={() => shareLink(o.id)} />
            {onChat ? <Btn testID={`order-chat-${o.id}`} small kind="soft" icon="💬" title={o.chat && o.chat.unread ? `Chat (${o.chat.unread})` : 'Chat'} onPress={() => onChat(o.id)} /> : null}
          </View>
        ) : null}
        {o.ack && !['done', 'cancelled'].includes(o.status) ? <Small style={{ marginTop: 4 }}>Received by {o.ack.name}</Small> : null}
        {/* Next build (owner, 5 Dec 2026): right after Receive, the bill in one tap (Android prints; iPhone cannot). */}
        {onPrint && !fresh && !o.billNo && ['delivery', 'pickup'].includes(o.type) && !['done', 'cancelled'].includes(o.status) ? <Btn kind="dark" icon="🖨" title="Print bill" testID="print-bill" style={{ marginTop: 10 }} onPress={() => onPrint(o)} /> : null}
        {/* Owner and counter staff can start the ride for the rider (it also starts by itself when his phone leaves the cafe). */}
        {act && canStart && canStart(o) ? <Btn kind="ok" icon="🛵" title={`Start the ride for ${String(o.driver.name).split(' ')[0]}`} sub="(he is leaving the cafe with the order)" testID="start-ride-counter" style={{ marginTop: 10 }} onPress={() => act(() => api.startRide(o.id), 'Ride started: the customer sees it on the way')} /> : null}
        {fresh ? (
          <View style={{ marginTop: 12 }}>
            <Small style={{ marginBottom: 6, fontWeight: '700', color: C.ink }}>Receive and start preparing · ready in</Small>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {QUICK.map((m) => <Press key={m} onPress={() => onAccept(o, m)} style={s.min}><Text style={s.minText}>{m}</Text><Text style={s.minSub}>min</Text></Press>)}
              <Press onPress={() => onOpen(o.id)} style={[s.min, { backgroundColor: C.goldSoft }]}><Text style={[s.minText, { color: C.goldDark }]}>…</Text><Text style={[s.minSub, { color: C.goldDark }]}>other</Text></Press>
            </View>
          </View>
        ) : null}
        {/* Cancel sits last, under the times, so the first thing under a new order is acknowledging it. */}
        {!['done', 'cancelled'].includes(o.status) && onCancel ? <Press onPress={() => onCancel({ kind: 'online', id: o.id, title: o.id, total: o.total, paid: o.paid })} style={s.xbtn} testID="card-cancel"><Text style={s.xbtnT}>✕ Cancel order</Text></Press> : null}
      </Card>
    </Rise>
  );
}

// An order taken at the cafe (a table, or a takeaway for later): gold, so it is never mixed up with an online order (blue).
function CafeCard({ t, n, onOpen, onAdd, onCancel }) {
  const total = t.lines.reduce((a, l) => a + l.price * l.qty, 0) + (t.kind === 'delivery' ? Number(t.fee) || 0 : 0);
  const later = t.kind === 'later' && t.schedule;
  return (
    <Rise delay={Math.min(n, 6) * 55}>
      <Card accent={C.gold} onPress={() => onOpen(t)} style={{ backgroundColor: '#FFFBF1' }} buttons>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={s.tableBadge}><Text style={s.tableN}>{t.kind === 'table' ? t.table : t.kind === 'delivery' ? '🛵' : '🛍'}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={s.id}>{t.kind === 'table' ? `Table ${t.table}` : t.kind === 'delivery' ? `Delivery${t.fee ? ` · fee ${rs(t.fee)}` : ''}` : later ? `Takeaway at ${t.schedule.time}` : t.title}</Text>
            <Small><Text style={{ color: C.goldDark, fontWeight: '800' }}>CAFE</Text> · {ago(t.openedAt)}{t.name ? ` · ${t.name}` : ''}{t.byName ? ` · by ${String(t.byName).split(' ')[0]}` : ''}</Small>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <Pill text={t.paid ? 'PAID' : 'NOT PAID'} color={t.paid ? C.ok : C.amber} soft={t.paid ? C.okSoft : C.amberSoft} />
            <Text style={s.total}>{rs(total)}</Text>
          </View>
        </View>
        <Text style={s.lines} numberOfLines={2}>{t.lines.map((l) => `${l.qty}× ${l.name}${l.label ? ` (${l.label})` : ''}`).join(', ')}</Text>
        <Text style={[s.plan, { color: C.goldDark }]}>{t.paid ? 'Tap when it is collected' : 'Tap to see the order or take the payment'}</Text>
        <View style={s.cardBtns}>
          {!t.paid && onAdd ? <Press onPress={() => onAdd(t)} style={s.addBtn}><Text style={s.addBtnT}>+ Add items</Text></Press> : null}
          {!t.paid && onCancel ? <Press onPress={() => onCancel({ kind: 'cafe', id: t.id, title: t.kind === 'table' ? `Table ${t.table}` : t.title, total })} style={[s.xbtn, { marginTop: 0 }]}><Text style={s.xbtnT}>✕ Delete order</Text></Press> : null}
        </View>
      </Card>
    </Rise>
  );
}

// Version 18 (1.11): a bill printed today, with what it was: at a table (dine-in), a pickup / takeaway, or a delivery.
const BILL_KIND = { dinein: { icon: '🍽', label: 'DINE-IN', color: C.goldDark, soft: C.goldSoft }, pickup: { icon: '🛍', label: 'PICKUP', color: C.blue, soft: C.blueSoft }, delivery: { icon: '🛵', label: 'DELIVERY', color: C.purple, soft: '#EFE7F7' } };
function BillCard({ b, n, onOpen }) {
  const k = BILL_KIND[b.type] || BILL_KIND.pickup;
  return (
    <Rise delay={Math.min(n, 6) * 45}>
      <Card accent={b.cancelled ? C.bad : k.color} onPress={() => onOpen(b)}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 22 }}>{k.icon}</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.id}>{b.no}{b.type === 'dinein' && b.table ? ` · Table ${b.table}` : ''}</Text>
            <Small>{clock(b.at)}{b.customer && b.customer.name ? ` · ${b.customer.name}` : ''}{b.byName ? ` · by ${String(b.byName).split(' ')[0]}` : ''}{b.orderId ? ` · ${b.orderId}` : ''}</Small>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <Pill text={k.label} color={k.color} soft={k.soft} />
            <Text style={s.total}>{rs(b.total)}</Text>
          </View>
        </View>
        <Text style={s.lines} numberOfLines={2}>{(b.lines || []).map((l) => `${l.qty}× ${l.name}${l.label ? ` (${l.label})` : ''}`).join(', ')}</Text>
        <Text style={[s.plan, { color: b.cancelled ? C.bad : b.unpaid ? C.amber : C.ok }]}>{b.cancelled ? 'Cancelled bill' : b.unpaid ? 'Printed · waiting for payment' : `Paid · ${b.payment}${/cash/i.test(b.payment || '') ? '' : ' (goes to the bank)'}`}</Text>
      </Card>
    </Rise>
  );
}
// The bell: what rang or pinged in the last days (new orders, low stock, cancellations, the rider, reminders), to look back at.
function Bell({ open, onClose, onSeen }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    if (!open) return;
    setRows(null);
    api.notices().then((d) => { setRows(d.rows || []); api.noticesSeen().then(onSeen).catch(() => {}); }).catch(() => setRows([]));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const icon = { order: '🧾', cancel: '✕', stock: '📦', remind: '⏰', cash: '💵', eta: '🛵', start: '👩‍🍳', unreach: '🚪', call: '🛎', tab: '🛍', owner: '👑' };
  return (
    <Sheet open={open} onClose={onClose} title="Notifications" tall>
      {rows === null ? <><Skeleton height={64} /><Skeleton height={64} /><Skeleton height={64} /></> : null}
      {rows && !rows.length ? <Empty icon="🔔" title="Nothing yet" text="Low stock, new orders, cancellations, the rider and reminders are listed here." /> : null}
      {(rows || []).map((r) => (
        <View key={r.id} style={[s.note, r.unread && { backgroundColor: '#FFF6E3' }]}>
          <Text style={{ fontSize: 20 }}>{icon[r.kind] || '🔔'}</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 15 }}>{r.title}{r.to === 'owner' ? '  👑' : ''}</Text>
            {r.body ? <Text style={{ color: C.ink, fontSize: 13.5, marginTop: 2 }}>{r.body}</Text> : null}
            <Small style={{ marginTop: 2 }}>{ago(r.at)} · {clock(r.at)}</Small>
          </View>
          {r.unread ? <View style={s.dot} /> : null}
        </View>
      ))}
    </Sheet>
  );
}

export default function Counter({ openOrder, openChat, openWeb, toTop }) {
  const listRef = useRef(null);
  useEffect(() => { if (toTop && listRef.current) listRef.current.scrollTo({ y: 0, animated: true }); }, [toTop]);
  const { data, loaded, refresh, session, working, setWorking, offline, photo } = useApp();
  const [pick, setPick] = useState(false);
  // Build of 9 Dec 2026: bookings, later orders and cake pre-orders, day by day.
  const [up, reloadUp] = useComingUp(true);
  const [upOpen, setUpOpen] = useState(false);
  const [bell, setBell] = useState(false);
  const [qrOpen, setQrOpen] = useState(false); // 2.0.1: the cafe's Fonepay QR, full screen
  const [readAt, setReadAt] = useState(0); // the bell was opened: its number goes away until something new comes
  const [gone, setGone] = useState(null); // the order being cancelled: { kind, id, title, total }
  const [why, setWhy] = useState('');
  const toast = useToast();
  const [view, setView] = useState('live');
  const [busy, setBusy] = useState(false);
  useTick(20000);
  const today = NP_DAY(new Date().toISOString());
  const live = useMemo(() => data.orders.filter((o) => !['done', 'cancelled'].includes(o.status)).sort((a, b) => (b.status === 'pending') - (a.status === 'pending') || String(b.createdAt).localeCompare(String(a.createdAt))), [data.orders]);
  const done = useMemo(() => data.orders.filter((o) => ['done', 'cancelled'].includes(o.status) && NP_DAY(o.createdAt) === today), [data.orders, today]);
  const books = data.bookings.filter((b) => b.status === 'pending');
  const fresh = live.filter((o) => o.status === 'pending').length;
  const out = live.filter((o) => o.delivery && ['picked', 'onway'].includes(o.delivery.status)).length;
  const accept = async (o, min) => {
    quiet();
    try { const r = await api.accept(o.id, min); LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); toast(r.prep && !r.prep.rang ? `Received. Start making at ${clock(r.prep.startAt)}` : `Received. Ready about ${clock(r.prep.readyAt)}`); } catch (e) { toast(e.message, 'bad'); }
    refresh();
  };
  const act = async (fn, ok) => { try { await fn(); LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); if (ok) toast(ok); } catch (e) { toast(e.message, 'bad'); } refresh(); };
  const cancelWith = (reason) => {
    const g = gone;
    if (reason === 'other' && !why.trim()) return toast('Write the reason', 'bad');
    setGone(null);
    const text = { noanswer: 'Customer did not answer', asked: 'Customer asked', nostock: 'Item not available', left: 'Customer left', mistake: 'Entered by mistake' }[reason] || why.trim();
    act(() => (g.kind === 'online' ? api.cancelOrder(g.id, ['noanswer', 'asked', 'nostock'].includes(reason) ? reason : 'other', ['noanswer', 'asked', 'nostock'].includes(reason) ? '' : text) : api.dropTab(g.id, text)), g.kind === 'online' ? 'Order cancelled' : 'Order deleted');
  };
  const askCancel = (g) => { setWhy(''); setGone(g); };
  const [phoneAsk, setPhoneAsk] = useState(null);
  const [rMin, setRMin] = useState('');
  const [fMin, setFMin] = useState('');
  const askPhone = (o) => { setRMin(''); setFMin(o.prep && o.prep.min ? String(o.prep.min) : ''); setPhoneAsk(o); };
  const savePhone = () => {
    const o = phoneAsk;
    const a = Number(rMin); const b = Number(fMin);
    if (!(rMin !== '' && a >= 0)) return toast('How many minutes does he need to reach the cafe?', 'bad');
    if (!(b >= 1)) return toast('How many minutes does the food take?', 'bad');
    setPhoneAsk(null);
    act(() => api.riderPhone(o.id, a, b), 'Saved. The rider and the other phones are told.');
  };
  const tables = data.calls.length + books.length;
  // Version 2.0: a cafe order still open 3 hours after it was taken leaves this list (it stays in Billing > Orders,
  // and the person who opened it is told to close it).
  const staleTab = (t) => Boolean(t.stale) || (t.lines.length && !(t.kind === 'later' && t.paid) && Date.now() - Date.parse(t.kind === 'later' && t.schedule ? `${t.schedule.date}T${t.schedule.time}:00+05:45` : (t.openedAt || t.at)) > 3 * 3600e3);
  const cafes = data.tabs.filter((t) => !staleTab(t)).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const openCafe = (t) => openWeb(`/bill#tab=${encodeURIComponent(t.id)}`, t.kind === 'table' ? `Table ${t.table}` : 'Takeaway');
  // "+ Add items": the billing menu with this order already open, ready to tap more items.
  const addCafe = (t) => openWeb(`/bill#tab=${encodeURIComponent(t.id)}&add`, t.kind === 'table' ? `Table ${t.table}: add items` : 'Add items');
  const start = (what) => { setPick(false); openWeb(`/bill#new=${what}`, what === 'takeaway' ? 'Takeaway' : what === 'later' ? 'Takeaway for later' : what === 'delivery' ? 'Delivery' : `Table ${what.slice(6)}`); };
  const backs = Object.values(data.rides).filter((r) => r.back);
  const du = data.duties || {};
  // Version 2.0: one tap on the bell and its number is gone (the list is marked seen at once).
  const unread = readAt && Date.now() - readAt < 20000 ? 0 : du.unread || 0;
  const dep = du.deposit || { today: 0, count: 0 };
  const exp = du.expense || { cash: 0, online: 0, count: 0 };
  const hand = du.handover || { today: 0, count: 0, waiting: [] }; // 1.14: cash handed to the owner
  const admin = session.role === 'admin';
  // Next build: one-tap bill (Android only: iPhones cannot print over classic Bluetooth) and the owner's "Start the ride".
  const onPrint = Platform.OS === 'android' ? (o) => openWeb(`/bill#print=${encodeURIComponent(o.id)}`, `Bill for ${o.id}`) : null;
  const canStart = (o) => o.type === 'delivery' && o.driver && !['picked', 'onway', 'delivered', 'returned'].includes((o.delivery || {}).status) && ['acknowledged', 'preparing', 'ready'].includes(o.status); // owner and counter staff (owner, 7 Dec 22:28)
  const riders = useMemo(() => { const m = new Map(); for (const r of data.cash.rows || []) { const k = r.driverId || r.driver; const g = m.get(k) || { id: r.driverId, name: r.driver, total: 0, rows: [] }; g.total += r.total; g.rows.push(r); m.set(k, g); } return [...m.values()]; }, [data.cash.rows]);
  const bills = data.bills || [];
  const goodBills = bills.filter((b) => !b.cancelled && !b.unpaid);
  const billed = new Set(bills.map((b) => b.orderId).filter(Boolean));
  const noBill = done.filter((o) => !billed.has(o.id));
  // Today's sales: every bill paid today, and the online orders finished without a bill.
  const sales = goodBills.reduce((n, x) => n + x.total, 0) + noBill.filter((o) => o.status === 'done').reduce((n, o) => n + o.total, 0);
  return (
    <View style={{ flex: 1 }}>
      <Top sub={`${hello()}, ${session.role === 'admin' && !session.second ? 'Arpana' : String(session.name || '').split(' ')[0]}`} title="Counter" right={(
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Press testID="payqr" onPress={() => setQrOpen(true)} style={s.bell} scale={0.9} accessibilityLabel="Show the Fonepay QR">
            <Text style={{ fontSize: 13, color: '#fff', fontWeight: '900', letterSpacing: 0.5 }}>QR</Text>
          </Press>
          <Press testID="bell" onPress={() => { setBell(true); setReadAt(Date.now()); api.noticesSeen().then(() => refresh()).catch(() => {}); }} style={s.bell} scale={0.9}>
            <Text style={{ fontSize: 22 }}>🔔</Text>
            {unread ? <View style={s.bellN}><Text style={s.bellT}>{unread > 99 ? '99+' : unread}</Text></View> : null}
          </Press>
          <View style={{ alignItems: 'center' }}>
            <Toggle value={working} onValueChange={(v) => { setWorking(v); toast(v ? 'Working: this phone rings for orders' : 'Off duty: this phone stays quiet'); }} />
            <Text style={{ color: working ? '#D9BF86' : '#A89886', fontSize: 11, fontWeight: '700' }}>{working ? 'WORKING' : 'OFF DUTY'}</Text>
          </View>
        </View>
      )}>
        <View style={s.stats}>
          <Stat n={fresh} label="New" hot={fresh > 0} />
          <Stat n={cafes.filter((t) => !t.paid).length} label="Tables" />
          <Stat n={live.length - fresh} label="Online" />
          <Stat n={out} label="Riding" />
          <Stat n={rs(sales).replace('Rs. ', '')} label="Sales" onPress={() => openWeb('/bill#bills', 'Bills')} />
        </View>
      </Top>
      {offline ? <View style={s.offline}><Text style={{ color: '#fff', fontWeight: '700', textAlign: 'center' }}>No internet: showing the last orders</Text></View> : null}
      <View style={{ paddingVertical: 12 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16 }}>
          <Chip text="Live" on={view === 'live'} onPress={() => setView('live')} count={fresh} />
          <Chip text="Tables" on={view === 'tables'} onPress={() => setView('tables')} count={tables} />
          <Chip text="Messages" on={false} onPress={() => openChat('')} count={data.chats.unread} />
        </ScrollView>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" ref={listRef} testID="counter-list" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120 }} refreshControl={<RefreshControl refreshing={busy} onRefresh={async () => { setBusy(true); await refresh(); setBusy(false); }} colors={[C.gold]} />}>
        {admin && view === 'live' && ((data.approvals || []).length || (hand.waiting || []).length) ? <View><Approvals /><Handovers /></View> : null}
        {!loaded ? <><Skeleton height={130} /><Skeleton height={130} /><Skeleton height={130} /></> : null}
        {loaded && view === 'live' ? (
          <>
            <Press testID="take-order" onPress={() => setPick(true)} style={s.take} scale={0.97}>
              <Text style={s.takeIcon}>＋</Text>
              <View style={{ flex: 1 }}><Text style={s.takeT}>Take a new order</Text><Text style={s.takeS}>A table, a takeaway, later, or a delivery</Text></View>
              <Text style={{ color: '#fff', fontSize: 22 }}>›</Text>
            </Press>
            <Press testID="coming-up" onPress={() => setUpOpen(true)} style={s.upRow} scale={0.98} accessibilityRole="button" accessibilityLabel="Coming up: bookings and orders for later">
              <Text style={{ fontSize: 22 }}>📅</Text>
              <View style={{ flex: 1 }}>
                <Text style={s.upT}>Coming up</Text>
                <Text style={s.upS} numberOfLines={1}>{!up ? 'Bookings and orders for later' : !up.rows.length ? 'Nothing booked ahead' : `${up.rows.filter((r) => r.date === up.today).length} today · ${up.rows.filter((r) => r.date !== up.today).length} later`}</Text>
              </View>
              <Text style={{ color: C.muted, fontSize: 22 }}>›</Text>
            </Press>
            {du.staleCash || du.openCash || du.closeCash ? (
              <Card style={{ backgroundColor: C.badSoft }} accent={C.bad} onPress={() => openWeb('/bill#cash', 'Cash')}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Pulse />
                  <View style={{ flex: 1 }}>
                    <H2>{du.staleCash ? "Yesterday's cash drawer is still open" : du.openCash ? 'Count the morning cash' : 'Count the evening cash'}</H2>
                    <Small>{du.staleCash ? 'Count the cash and close it, then open the drawer for today. Tap here.' : du.openCash ? 'Count the cash in the drawer and type it. Tap here.' : 'Closing time: count all the cash and close the drawer. Tap here.'}</Small>
                  </View>
                </View>
              </Card>
            ) : null}
          </>
        ) : null}
        {loaded && data.cash.total > 0 && view === 'live' ? (
          <Rise><Card style={{ backgroundColor: C.amberSoft }}>
            <H2>💵 Cash with the rider: {rs(data.cash.total)}</H2>
            <Small style={{ marginTop: 2 }}>Each order closes when you take its cash.</Small>
            {riders.map((g) => (
              <View key={g.id || g.name}>
                {g.rows.length > 1 ? <Btn kind="ok" icon="💵" title={`All from ${String(g.name || 'the rider').split(' ')[0]}: ${rs(g.total)}`} sub={`${g.rows.length} orders received at once`} testID="cash-all" style={{ marginTop: 10 }} onPress={() => act(() => api.cashReceivedAll(g.id, g.rows.map((r) => r.id)), `${rs(g.total)} received: ${g.rows.length} orders closed`)} /> : null}
                {g.rows.map((r) => (
                  <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 10 }}>
                    <P style={{ flex: 1 }}>{r.id} · {rs(r.total)}{r.driver ? ` · ${r.driver}` : ''}</P>
                    <Btn small kind="ok" title="Cash received" onPress={() => act(() => api.cashReceived(r.id), 'Cash received from the rider')} />
                  </View>
                ))}
              </View>
            ))}
          </Card></Rise>
        ) : null}
        {loaded && view === 'live' ? backs.map((r) => <Card key={r.order} style={{ backgroundColor: C.blueSoft }}><H2>🛵 {r.driver} is coming back</H2><RideBar back progress={r.progress} /></Card>) : null}
        {loaded && view === 'live' ? live.filter((o) => o.status === 'pending').map((o, n) => <OrderCard key={o.id} o={o} n={n} rides={data.rides} riderSt={data.riderSt} onPhone={askPhone} act={act} onOpen={openOrder} onAccept={accept} onCancel={askCancel} onPrint={onPrint} canStart={canStart} onChat={openChat} />) : null}
        {loaded && view === 'live' ? cafes.map((t, n) => <CafeCard key={t.id} t={t} n={n} onOpen={openCafe} onAdd={addCafe} onCancel={askCancel} />) : null}
        {loaded && view === 'live' ? live.filter((o) => o.status !== 'pending').map((o, n) => <OrderCard key={o.id} o={o} n={n} rides={data.rides} riderSt={data.riderSt} onPhone={askPhone} act={act} onOpen={openOrder} onAccept={accept} onCancel={askCancel} onPrint={onPrint} canStart={canStart} onChat={openChat} />) : null}
        {loaded && view === 'live' && !live.length && !cafes.length ? <Empty icon="☕" title="All quiet" text="Online orders show here and this phone rings." /> : null}
        {loaded && view === 'done' ? (
          <>
            {bills.length ? (
              <View style={s.doneHead}>
                <H2>Bills printed today: {bills.length}</H2>
                <Small>{rs(goodBills.reduce((a, b) => a + b.total, 0))} paid · 🍽 {bills.filter((b) => b.type === 'dinein').length} dine-in · 🛍 {bills.filter((b) => b.type === 'pickup').length} pickup · 🛵 {bills.filter((b) => b.type === 'delivery').length} delivery</Small>
              </View>
            ) : null}
            {bills.map((b, n) => <BillCard key={b.id} b={b} n={n} onOpen={(x) => openWeb(`/bill#bill=${encodeURIComponent(x.id)}`, `Bill ${x.no}`)} />)}
            {noBill.length ? <View style={s.doneHead}><H2>Online orders without a bill: {noBill.length}</H2><Small>Finished or cancelled today</Small></View> : null}
            {noBill.map((o, n) => <OrderCard key={o.id} o={o} n={n} rides={data.rides} onOpen={openOrder} onAccept={accept} />)}
            {!bills.length && !noBill.length ? <Empty icon="🌙" title="Nothing finished yet today" text="Every bill printed today shows here, marked dine-in, pickup or delivery." /> : null}
          </>
        ) : null}
        {loaded && view === 'tables' ? (
          <>
            {data.calls.map((c, n) => (
              <Rise key={c.id} delay={n * 60}><Card style={{ backgroundColor: C.badSoft }} accent={C.bad}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Pulse />
                  <View style={{ flex: 1 }}><H2>Table {c.table}: {c.label}</H2><Small>{ago(c.at || c.createdAt)}</Small></View>
                  <Btn small kind="dark" title="Done" onPress={() => act(() => api.callDone(c.id), 'Sorted')} />
                </View>
              </Card></Rise>
            ))}
            {books.map((b, n) => (
              <Rise key={b.id} delay={(n + data.calls.length) * 60}><Card accent={C.purple}>
                <H2>🪑 Table for {b.people} · {b.bs || b.date} at {b.time}</H2>
                <Small style={{ marginTop: 2 }}>{b.name || 'Guest'}{b.phone ? ` · ${b.phone}` : ''}{b.seating ? ` · ${b.seating}` : ''}</Small>
                {b.remarks ? <P style={{ marginTop: 6 }}>{b.remarks}</P> : null}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                  <Btn small kind="ok" title="Confirm" style={{ flex: 1 }} onPress={() => act(() => api.patchBooking(b.id, { status: 'confirmed' }), 'Booking confirmed')} />
                  <Btn small kind="line" title="Decline" style={{ flex: 1 }} onPress={() => act(() => api.patchBooking(b.id, { status: 'declined' }), 'Booking declined')} />
                  {b.phone ? <Btn small kind="soft" title="Call" onPress={() => Linking.openURL(`tel:${b.phone}`)} /> : null}
                </View>
              </Card></Rise>
            ))}
            {!tables ? <Empty icon="🛎" title="No table calls or bookings waiting" text="Guests who tap Call staff, The bill or Water at their table show here." /> : null}
          </>
        ) : null}
      </ScrollView>
      <Bell open={bell} onClose={() => setBell(false)} onSeen={() => { setReadAt(Date.now()); refresh(); }} />
      <PayQr open={qrOpen} onClose={() => setQrOpen(false)} />
      <ComingUp open={upOpen} onClose={() => setUpOpen(false)} data={up} reload={reloadUp} />
      <Sheet open={Boolean(gone)} onClose={() => setGone(null)} title={gone && gone.kind === 'online' ? 'Cancel this order?' : 'Delete this order?'}>
        {gone ? <Small style={{ marginBottom: 12 }}>{gone.title} · {rs(gone.total)}. {gone.kind === 'online' ? `The customer sees the reason.${gone.paid ? ' It is paid: only the owner can cancel it.' : ''}` : 'Everything on it is removed.'} Why?</Small> : null}
        {gone && gone.kind === 'online' ? <><Btn kind="line" title="Customer did not answer" style={{ marginBottom: 8 }} onPress={() => cancelWith('noanswer')} /><Btn kind="line" title="Customer asked" style={{ marginBottom: 8 }} onPress={() => cancelWith('asked')} /><Btn kind="line" title="Item not available" style={{ marginBottom: 12 }} onPress={() => cancelWith('nostock')} /></> : <><Btn kind="line" title="Customer left" style={{ marginBottom: 8 }} onPress={() => cancelWith('left')} /><Btn kind="line" title="Entered by mistake" style={{ marginBottom: 8 }} onPress={() => cancelWith('mistake')} /><Btn kind="line" title="Customer asked" style={{ marginBottom: 12 }} onPress={() => cancelWith('asked')} /></>}
        <Field label="Another reason" value={why} onChangeText={setWhy} placeholder="Write it here" maxLength={120} />
        <Btn kind="danger" title={gone && gone.kind === 'online' ? 'Cancel with this reason' : 'Delete with this reason'} onPress={() => cancelWith('other')} />
      </Sheet>
      <Sheet open={Boolean(phoneAsk)} onClose={() => setPhoneAsk(null)} title="He told me on the phone">
        {phoneAsk ? <Small style={{ marginBottom: 12 }}>{phoneAsk.id}{phoneAsk.driver ? ` · ${phoneAsk.driver.name}` : ''}. Your name is saved with it.</Small> : null}
        <Field label="He reaches the cafe in how many minutes?" value={rMin} onChangeText={setRMin} keyboardType="number-pad" placeholder="e.g. 10" maxLength={3} />
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>{[0, 5, 10, 15, 20].map((m) => <Chip key={m} text={m ? `${m} min` : 'Here now'} on={rMin === String(m)} onPress={() => setRMin(String(m))} />)}</View>
        <Field label="The food is ready in how many minutes?" value={fMin} onChangeText={setFMin} keyboardType="number-pad" placeholder="e.g. 15" maxLength={3} />
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>{QUICK.map((m) => <Chip key={m} text={`${m} min`} on={fMin === String(m)} onPress={() => setFMin(String(m))} />)}</View>
        <Btn kind="gold" title="Save" onPress={savePhone} />
      </Sheet>
      <Sheet open={pick} onClose={() => setPick(false)} title="New order">
        <Small style={{ marginBottom: 10 }}>Which table is it for?</Small>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {Array.from({ length: data.tables }, (x, i) => i + 1).map((n) => {
            const busy = data.tabs.find((t) => t.kind === 'table' && t.table === n);
            return (
              <Press key={n} onPress={() => (busy ? (setPick(false), openCafe(busy)) : start(`table:${n}`))} style={[s.tbl, busy && { backgroundColor: '#FFF1D6', borderColor: '#E2B85C' }]}>
                <Text style={s.tblN}>{n}</Text>
                <Text style={[s.tblS, busy && { color: '#8A5A00', fontWeight: '800' }]}>{busy ? rs(busy.lines.reduce((a, l) => a + l.price * l.qty, 0)) : 'free'}</Text>
              </Press>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
          <Btn kind="dark" icon="🛍" title="Takeaway" sub="pay now" style={{ flex: 1 }} onPress={() => start('takeaway')} />
          <Btn kind="soft" icon="🕒" title="Takeaway later" sub="with a pick-up time" style={{ flex: 1 }} onPress={() => start('later')} />
        </View>
        {/* Version 2.0.1: a delivery taken by phone or WhatsApp, with its delivery fee (Rs 150 / 250 or typed). */}
        <Btn kind="soft" icon="🛵" title="Delivery" sub="phone / WhatsApp" style={{ marginTop: 10 }} onPress={() => start('delivery')} />
      </Sheet>
    </View>
  );
}
function Stat({ n, label, hot, wide, onPress }) {
  const inner = (
    <>
      <Text style={s.statN} numberOfLines={1} adjustsFontSizeToFit>{n}</Text>
      <Text style={[s.statL, hot && { color: '#fff' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{label}</Text>
    </>
  );
  // 4 Dec iPhone run: a tappable tile came out narrower than the others. The tile is now always the same box, and the
  // button fills it from the inside.
  const box = [s.stat, wide && { flex: 1.5 }, hot && { backgroundColor: C.bad }];
  if (onPress) return <View style={[box, { padding: 0, overflow: 'hidden' }]}><Press onPress={onPress} scale={0.95} style={s.statIn}>{inner}</Press></View>;
  // 10 Dec 2026: every tile has its padding inside, so all five are the same width (the tappable Sales tile was 20 px
  // narrower, and its label was cut to "S…" on a 360 px phone).
  return <View style={[box, { padding: 0 }]}><View style={s.statPad}>{inner}</View></View>;
}
const s = themed(() => ({
  upRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, marginBottom: 12, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 18, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  upT: { color: C.ink, fontWeight: '800', fontSize: 16 },
  upS: { color: C.muted, fontSize: 13, marginTop: 1 },
  stats: { flexDirection: 'row', gap: 8, marginTop: 14 },
  stat: { flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 10 },
  statIn: { flex: 1, paddingVertical: 10, paddingHorizontal: 8 },
  statPad: { paddingVertical: 10, paddingHorizontal: 8 }, // no flex: flex 1 in a box of no set height came out 0 high on Android (run 30: empty tiles)
  statN: { color: '#fff', fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'], alignSelf: 'stretch' },
  // 4 Dec iPhone run: "Sales" showed as "Sal..." in its tappable tile. Both lines take the tile's full width and shrink a little rather than cut.
  statL: { color: '#D9BF86', fontSize: 11, fontWeight: '700', alignSelf: 'stretch' },
  id: { color: C.ink, fontWeight: '800', fontSize: 16 },
  total: { color: C.ink, fontWeight: '800', fontSize: 15, fontVariant: ['tabular-nums'] },
  lines: { color: C.ink, fontSize: 14, marginTop: 10, lineHeight: 20 },
  plan: { marginTop: 8, fontWeight: '700', fontSize: 14 },
  // Version 2.0: a slim row of times instead of big dark squares.
  min: { flex: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 2, backgroundColor: C.goldSoft, borderWidth: 1, borderColor: '#E2CD9C', borderRadius: 999, paddingVertical: 7 },
  minText: { color: C.goldDark, fontSize: 15, fontWeight: '800' },
  minSub: { color: C.goldDark, fontSize: 10, fontWeight: '700' },
  offline: { backgroundColor: C.bad, paddingVertical: 6 },
  rider: { marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: '#FBF7EE', borderWidth: 1, borderColor: '#E8DCC2' },
  riderRed: { backgroundColor: C.badSoft, borderColor: C.bad },
  riderHead: { color: C.bad, fontWeight: '800', marginBottom: 4 },
  riderT: { color: C.ink, fontSize: 13.5 },
  moneyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  cardBtns: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginTop: 10 },
  addBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, backgroundColor: C.gold },
  addBtnT: { color: '#fff', fontWeight: '800', fontSize: 14 },
  xbtn: { alignSelf: 'flex-end', marginTop: 8, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: C.badSoft },
  xbtnT: { color: C.bad, fontWeight: '800', fontSize: 13 },
  tableBadge: { width: 46, height: 46, borderRadius: 14, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  tableN: { color: '#fff', fontSize: 22, fontWeight: '800' },
  fab: { position: 'absolute', right: 18, bottom: 92, width: 64, height: 64, borderRadius: 32, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center', elevation: 10, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
  fabT: { color: '#fff', fontSize: 38, fontWeight: '300', marginTop: -4 },
  plus: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  plusT: { color: '#fff', fontSize: 28, fontWeight: '400', marginTop: -3 },
  bell: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  bellN: { position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  bellT: { color: '#fff', fontSize: 11, fontWeight: '800' },
  take: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.gold, borderRadius: 20, paddingVertical: 16, paddingHorizontal: 18, marginBottom: 12, elevation: 5, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  takeIcon: { color: '#fff', fontSize: 30, fontWeight: '300', marginTop: -2 },
  takeT: { color: '#fff', fontSize: 19, fontWeight: '800' },
  takeS: { color: 'rgba(255,255,255,0.88)', fontSize: 12.5, marginTop: 1 },
  quick: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  hand: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, paddingVertical: 10, paddingHorizontal: 14, marginBottom: 12 },
  q: { flex: 1, backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, paddingVertical: 12, paddingHorizontal: 4, alignItems: 'center' },
  qI: { fontSize: 22 },
  qT: { color: C.ink, fontWeight: '800', fontSize: 13, marginTop: 4, textAlign: 'center' },
  qS: { color: C.muted, fontSize: 11, marginTop: 1, textAlign: 'center' },
  doneHead: { marginTop: 4, marginBottom: 12 },
  note: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 12, paddingHorizontal: 10, borderRadius: 14, borderBottomWidth: 1, borderBottomColor: C.line },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.bad, marginTop: 6 },
  tbl: { width: 74, height: 74, borderRadius: 18, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  tblN: { fontSize: 26, fontWeight: '800', color: C.ink },
  tblS: { fontSize: 11, color: C.muted, fontWeight: '600' },
}));
