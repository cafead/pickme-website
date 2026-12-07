// One order, with everything the counter can do to it: acknowledge with a time, move it on, check the payment,
// approve points, see the driver and the ride, take the driver's cash, call or message the customer, make the bill.
import React, { useState } from 'react';
import { View, Text, Image, Linking, Alert, StyleSheet, LayoutAnimation } from 'react-native';
import * as api from './api';
import { useApp } from './store';
import { C, STATUS, TYPE, TYPE_ICON, rs, clock, ago, themed } from './theme';
import { Sheet, Btn, Pill, Card, Small, P, H2, Note, Field, Press, Bar, RideBar, useToast, useTick } from './ui';
import { QUICK, planLine } from './Counter';
import { quiet } from './notify';
import { lockedForStaff, holdHint } from './rules';

const NEXT = { acknowledged: ['preparing', 'Start preparing', '👩‍🍳'], preparing: ['ready', 'Mark ready', '✅'], ready: ['done', 'Mark done', '🏁'] };
const PAY = { later: 'Pay later', cod: 'Pay on delivery (cash or QR)', esewa: 'eSewa', fonepay: 'Fonepay' };
const DSTEP = { assigned: 'has the order', picked: 'picked it up', onway: 'is on the way', delivered: 'delivered it', returned: 'brought it back' };

export default function OrderSheet({ id, onClose, openChat, openBill, openMap }) {
  const { data, refresh, session } = useApp();
  const toast = useToast();
  const [min, setMin] = useState('');
  const [busy, setBusy] = useState('');
  const [why, setWhy] = useState(false);
  const [note, setNote] = useState('');
  useTick(15000);
  const o = data.orders.find((x) => x.id === id);
  if (!o) return <Sheet open={Boolean(id)} onClose={onClose} title="Order"><P>This order is no longer in the list.</P></Sheet>;
  const st = STATUS[o.status] || STATUS.pending;
  const closed = ['done', 'cancelled'].includes(o.status);
  const d = o.delivery || {};
  const plan = planLine(o, data.rides);
  const online = ['esewa', 'fonepay'].includes(o.payment.method);
  const run = async (key, fn, ok) => {
    setBusy(key); quiet();
    try { await fn(); LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); if (ok) toast(ok); } catch (e) { toast(e.message, 'bad'); }
    await refresh(); setBusy('');
  };
  const accept = (m) => { if (!(m >= 1)) return toast('Type the minutes the order takes', 'bad'); run('acc', () => api.accept(o.id, m), 'Received: start preparing'); setMin(''); };
  const retime = (m) => { if (!(m >= 1)) return toast('Type the minutes from now', 'bad'); run('time', () => api.newTime(o.id, m), 'New time saved: the customer sees it'); setMin(''); };
  const cancel = () => { setNote(''); setWhy(true); };
  const cancelWith = (reason) => { if (reason === 'other' && !note.trim()) return toast('Write the reason', 'bad'); setWhy(false); run('cancel', () => api.cancelOrder(o.id, reason, note.trim()), 'Order cancelled: the customer sees the reason'); };
  // Android: a delivery paid at the door is closed only by the driver (staff see "Mark done" and "Mark paid" no more).
  const locked = lockedForStaff(o, session && session.role);
  const next = locked && NEXT[o.status] && NEXT[o.status][0] === 'done' ? null : NEXT[o.status];
  const hold = holdHint(o, Number(min) || undefined);
  const askPts = o.points && o.points.asked && o.points.approved === null && !closed;
  const chatRow = data.chats.rows.find((t) => t.id === o.id);
  const ride = data.rides[o.id];
  const others = data.drivers.filter((x) => !o.driver || x.id !== o.driver.id);
  return (
    <Sheet open={Boolean(id)} onClose={onClose} tall title={`${TYPE_ICON[o.type]}  ${o.id}`}
      footer={closed ? null : (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {next ? <Btn title={next[1]} icon={next[2]} style={{ flex: 1 }} busy={busy === 'next'} onPress={() => run('next', () => api.patchOrder(o.id, { status: next[0] }), `Marked ${next[0]}`)} /> : null}
          <Btn kind="dark" title="Bill" icon="🧾" style={next ? {} : { flex: 1 }} onPress={() => openBill(o.id)} />
        </View>
      )}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <Pill text={o.cancelledBy === 'customer' ? 'CANCELLED BY GUEST' : o.notDelivered ? 'NOT DELIVERED' : st.label.toUpperCase()} color={st.color} soft={st.soft} dot={o.status === 'pending'} />
        <Pill text={o.paid ? 'PAID' : 'NOT PAID'} color={o.paid ? C.ok : C.amber} soft={o.paid ? C.okSoft : C.amberSoft} />
        <Small style={{ flex: 1, textAlign: 'right' }}>{TYPE[o.type]}{o.tableNo ? ` · table ${o.tableNo}` : ''} · {ago(o.createdAt)}</Small>
      </View>
      {st.step >= 0 && st.step < 4 ? <Bar value={(st.step + 1) / 4} color={st.color} /> : null}
      {!closed ? <Btn small kind="danger" icon="✕" title="Cancel this order" style={{ marginTop: 12, alignSelf: 'flex-end' }} onPress={cancel} /> : null}
      {plan ? <Note kind={plan.color === C.bad ? 'bad' : plan.color === C.ok ? 'ok' : plan.color === C.amber ? 'warn' : 'info'} style={{ marginTop: 12 }}>{plan.text}</Note> : null}

      {o.status === 'pending' ? (
        <Card style={{ marginTop: 14, backgroundColor: C.dark }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 17 }}>Receive and start preparing: how long does it take?</Text>
          {o.type === 'delivery' && o.driver ? <Text style={{ color: '#D9BF86', marginTop: 4, fontSize: 13 }}>{d.eta ? `${o.driver.name} needs ${d.eta.min} min to reach the cafe. The app works out when to start so it is fresh.` : `${o.driver.name} has not given his time yet. You can acknowledge now; the start time moves when he answers.`}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            {QUICK.map((m) => <Press key={m} onPress={() => accept(m)} style={s.min}><Text style={s.minText}>{m}</Text><Text style={s.minSub}>min</Text></Press>)}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'center' }}>
            <Field value={min} onChangeText={setMin} keyboardType="number-pad" placeholder="other minutes" style={{ flex: 1, marginBottom: 0 }} maxLength={3} />
            <Btn title="OK" busy={busy === 'acc'} onPress={() => accept(Number(min))} />
          </View>
          {hold ? <Text style={{ color: '#F3D08A', marginTop: 10, fontSize: 13, fontWeight: '700' }}>⏱ {hold}</Text> : null}
        </Card>
      ) : null}
      {!closed && o.status !== 'pending' ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'center' }}>
          <Field value={min} onChangeText={setMin} keyboardType="number-pad" placeholder="New time: minutes from now" style={{ flex: 1, marginBottom: 0 }} maxLength={3} />
          <Btn kind="soft" title="Set" busy={busy === 'time'} onPress={() => retime(Number(min))} />
        </View>
      ) : null}
      {!closed && locked ? <Note kind="info" style={{ marginTop: 12 }}>🛵 Pay on delivery: the driver starts the ride, delivers, takes the payment and closes this order. You acknowledge, prepare, print the bill and mark it ready.</Note> : null}

      {online && !o.paid && !closed ? (
        <Card style={{ marginTop: 14, backgroundColor: '#F1EAFB' }}>
          <H2>💜 {PAY[o.payment.method]} payment to check</H2>
          <Small style={{ marginTop: 4 }}>Call the customer, check the money arrived{o.payment.txn ? ` (code ${o.payment.txn})` : ''}, then confirm.</Small>
          {o.payment.proof ? <Image source={{ uri: `${api.BASE}/api/desk/proof/${o.payment.proof}`, headers: { 'X-PM-Auth': api.getToken() } }} style={s.proof} resizeMode="contain" /> : null}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            {o.phone ? <Btn small kind="line" title={`Call ${o.phone}`} style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${o.phone}`)} /> : null}
            <Btn small kind="ok" title="Payment confirmed" style={{ flex: 1 }} busy={busy === 'pay'} onPress={() => run('pay', () => api.patchOrder(o.id, { paid: true }), 'Payment confirmed')} />
          </View>
        </Card>
      ) : null}
      {askPts ? (
        <Card style={{ marginTop: 14, backgroundColor: C.goldSoft }}>
          <H2>🎁 Wants to use {o.points.asked} points</H2>
          <Small style={{ marginTop: 4 }}>Check that {o.phone} is their phone, then approve.</Small>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <Btn small kind="ok" title={`Take ${rs(o.points.asked)} off`} style={{ flex: 1 }} onPress={() => run('pts', () => api.approvePoints(o.id, true), 'Points used')} />
            <Btn small kind="line" title="No points" style={{ flex: 1 }} onPress={() => run('pts', () => api.approvePoints(o.id, false), 'Points not used')} />
          </View>
        </Card>
      ) : null}

      <Card style={{ marginTop: 14 }}>
        {(o.lines || []).map((l, n) => (
          <View key={n} style={s.line}>
            <Text style={s.qty}>{l.qty}×</Text>
            <View style={{ flex: 1 }}><P style={{ fontWeight: '600' }}>{l.name}{l.label ? ` (${l.label})` : ''}</P>{(l.extras || []).length ? <Small>+ {l.extras.join(', ')}</Small> : null}</View>
            <P>{rs(l.qty * l.price)}</P>
          </View>
        ))}
        {o.deliveryFee ? <View style={s.line}><Text style={s.qty} /><P style={{ flex: 1 }}>Delivery</P><P>{rs(o.deliveryFee)}</P></View> : null}
        <View style={[s.line, { borderBottomWidth: 0, paddingTop: 10 }]}><Text style={s.qty} /><H2 style={{ flex: 1 }}>Total</H2><H2>{rs(o.total)}</H2></View>
        <Small>{PAY[o.payment.method] || o.payment.method}{o.payment.change ? ` · bring change for Rs. ${o.payment.change}` : ''}{o.payment.collected ? ` · paid at the door by ${o.payment.collected.method}` : ''}</Small>
        {o.schedule ? <Note kind="warn" style={{ marginTop: 10 }}>For {o.schedule.bs || o.schedule.date} at {o.schedule.time}</Note> : null}
        {o.cakeMessage ? <P style={{ marginTop: 8 }}>On the cake: “{o.cakeMessage}”</P> : null}
        {o.occasion ? <P style={{ marginTop: 4 }}>Occasion: {o.occasion}</P> : null}
        {o.notes ? <Note style={{ marginTop: 10 }}>Note: {o.notes}</Note> : null}
        {o.refPhoto ? <Image source={{ uri: `${api.BASE}/api/desk/proof/${o.refPhoto}`, headers: { 'X-PM-Auth': api.getToken() } }} style={s.proof} resizeMode="contain" /> : null}
      </Card>

      <Card>
        <H2>{o.name || 'Guest'}</H2>
        {o.phone ? <Small>{o.phone}</Small> : null}
        {o.address ? <P style={{ marginTop: 6 }}>📍 {o.address}</P> : null}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          {o.phone ? <Btn small kind="soft" icon="📞" title="Call" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${o.phone}`)} /> : null}
          <Btn small kind="soft" icon="💬" title={`Chat${chatRow && chatRow.unread ? ` (${chatRow.unread})` : ''}`} style={{ flex: 1 }} onPress={() => openChat(o.id)} />
          {o.location ? <Btn small kind="soft" icon="🗺" title="Map" style={{ flex: 1 }} onPress={() => openMap(o)} /> : null}
        </View>
      </Card>

      {o.type === 'delivery' ? (
        <Card>
          <H2>🛵 {o.driver ? `${o.driver.name} ${DSTEP[d.status] || ''}` : 'No driver yet'}</H2>
          {d.eta && !['picked', 'onway', 'delivered', 'returned'].includes(d.status) ? <Small style={{ marginTop: 4 }}>Said {d.eta.min} min at {clock(d.eta.at)}: at the cafe about {clock(new Date(Date.parse(d.eta.at) + d.eta.min * 60e3).toISOString())}</Small> : null}
          {ride ? <RideBar progress={ride.progress} /> : null}
          {ride && ride.etaMin != null ? <Small style={{ marginTop: 4 }}>At the customer in about {ride.etaMin} min ({clock(ride.arriveAt)}){ride.startedAt ? ` · left at ${clock(ride.startedAt)}` : ''}</Small> : null}
          {d.km ? <Small style={{ marginTop: 4 }}>{d.km} km there and back</Small> : null}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            {o.driver && o.driver.phone ? <Btn small kind="soft" icon="📞" title={`Call ${String(o.driver.name).split(' ')[0]}`} onPress={() => Linking.openURL(`tel:${o.driver.phone}`)} /> : null}
            {!closed ? others.map((x) => <Btn key={x.id} small kind="line" title={`Give to ${x.name}`} onPress={() => run('drv', () => api.giveToDriver(o.id, x.id), `Given to ${x.name}`)} />) : null}
          </View>
          {o.payment.cashHeld ? <Btn kind="ok" icon="💵" title={`Cash received: ${rs(o.total)}`} style={{ marginTop: 12 }} onPress={() => run('cash', () => api.cashReceived(o.id), 'Cash received from the driver')} /> : null}
        </Card>
      ) : null}

      {!closed ? (
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
          {locked ? null : <Btn small kind="line" title={o.paid ? 'Mark not paid' : 'Mark paid'} style={{ flex: 1 }} onPress={() => run('paid', () => api.patchOrder(o.id, { paid: !o.paid }), o.paid ? 'Marked not paid' : 'Marked paid')} />}
          <Btn small kind="line" title="Cancel order" style={{ flex: 1 }} onPress={cancel} testID="sheet-cancel" />
        </View>
      ) : null}
      {o.cancelReason ? <Note kind="bad" style={{ marginBottom: 10 }}>Cancelled: {o.cancelReason}</Note> : null}
      <Sheet open={why} onClose={() => setWhy(false)} title="Why is it cancelled?">
        <Small style={{ marginBottom: 10 }}>{o.id} · {rs(o.total)}. The customer sees the reason on their order page.{o.paid ? ' This order is paid: only the owner can cancel it.' : ''}</Small>
        <Btn kind="line" title="Customer did not answer" style={{ marginBottom: 8 }} onPress={() => cancelWith('noanswer')} />
        <Btn kind="line" title="Customer asked" style={{ marginBottom: 8 }} onPress={() => cancelWith('asked')} />
        <Btn kind="line" title="Item not available" style={{ marginBottom: 12 }} onPress={() => cancelWith('nostock')} />
        <Field label="Another reason" value={note} onChangeText={setNote} placeholder="Write it here" maxLength={120} />
        <Btn kind="danger" title="Cancel with this reason" onPress={() => cancelWith('other')} />
      </Sheet>
      <Small style={{ marginBottom: 4, fontWeight: '700' }}>What happened</Small>
      {(o.log || []).slice(-12).map((l, n) => <Small key={n}>{clock(l.at)} · {l.what} · {String(l.by || '').replace(/^(staff|driver):/, '')}</Small>)}
    </Sheet>
  );
}
const s = themed(() => ({
  min: { flex: 1, backgroundColor: C.gold, borderRadius: 14, paddingVertical: 10, alignItems: 'center' },
  minText: { color: '#fff', fontSize: 20, fontWeight: '800' },
  minSub: { color: '#fff', opacity: 0.85, fontSize: 10, fontWeight: '700' },
  line: { flexDirection: 'row', gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line, alignItems: 'flex-start' },
  qty: { width: 30, color: C.goldDark, fontWeight: '800', fontSize: 15 },
  proof: { width: '100%', height: 220, marginTop: 10, borderRadius: 12, backgroundColor: '#EEE7DA' },
}));
