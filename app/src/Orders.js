import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Linking, RefreshControl, Alert, Platform, Animated, Easing } from 'react-native';
import { Pressable } from './press';
import { C, SERIF } from './theme';
import { useApp } from './store';
import { STATUS, BOOKING_STATUS, rs, t12, finished } from './logic';
import { Script, Title, Body, Small, Sheet, Button, Card, Note } from './ui';
import { tableCall, cancelOrder } from './api';
import { SpinCard } from './Spin';

const TYPE = { dinein: 'At the cafe', pickup: 'Pickup', delivery: 'Delivery' };
const clock = (iso) => { const d = new Date(iso); if (isNaN(d)) return ''; const h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const statusOf = (o) => {
  if (o.kind !== 'booking' && o.notDelivered) return { label: 'Not delivered', text: 'We could not reach you at your address. Please call the cafe.' };
  // A delivery that has left the cafe reads "On the way", not "Ready".
  if (o.kind !== 'booking' && o.type === 'delivery' && o.status === 'ready' && o.delivery && ['picked', 'onway'].includes(o.delivery.status)) return { label: 'On the way', text: 'Your order has left the cafe.' };
  return (o.kind === 'booking' ? BOOKING_STATUS : STATUS)[o.status] || { label: o.status || 'Sent', text: '' };
};
// Test round 7 Dec 2026 (W1, W2, W4, W8): a delivery follows the server's stage line (delivery.stage) for its words
// and its one arrival time; the rider is named only once he has answered (his minutes to the cafe, or the ride);
// the pill and the steps say "On the way" once he has left the cafe.
const STAGE_LABEL = { onway: 'On the way', near: 'Almost there', arrived: 'Rider is here' };
const ANSWERED = ['toCafe', 'atCafe', 'pickup', 'onway', 'near', 'arrived', 'delivered'];
const riderAnswered = (d) => Boolean(d && (d.toCafe || ['picked', 'onway', 'delivered', 'returned'].includes(d.status) || (d.stage && ANSWERED.includes(d.stage.key))));
const onRide = (o) => o.type === 'delivery' && o.delivery && ['picked', 'onway'].includes(o.delivery.status);
function labelOf(o) {
  const info = statusOf(o);
  if (finished(o) || o.type !== 'delivery' || !o.delivery) return info;
  const st = o.delivery.stage;
  if (st && STAGE_LABEL[st.key]) return { ...info, label: STAGE_LABEL[st.key] };
  return onRide(o) ? { ...info, label: 'On the way' } : info;
}

const color = (o) => (['cancelled', 'declined'].includes(o.status) ? C.bad : ['ready', 'confirmed', 'done', 'seated'].includes(o.status) ? C.ok : C.goldDark);

// Removing past orders asks first: they leave this list (and the account's list), the cafe keeps its own record.
export function askRemove(ids, onYes) {
  const many = ids.length > 1;
  const title = many ? `Delete ${ids.length} past orders?` : 'Delete this order?';
  const text = `${many ? 'They are' : 'It is'} removed from your list on every phone you sign in on. The cafe keeps its own record, and your points stay.`;
  if (Platform.OS === 'web') { if (window.confirm(`${title} ${text}`)) onYes(); return; } // eslint-disable-line no-alert
  Alert.alert(title, text, [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: onYes }]);
}

export default function Orders({ openOrder, go, openChat }) {
  const { orders, checkOrders, removeOrder } = useApp();
  const [busy, setBusy] = useState(false);
  const past = orders.filter(finished).map((o) => o.id);
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 150 }}
      refreshControl={<RefreshControl refreshing={busy} onRefresh={async () => { setBusy(true); await checkOrders(); setBusy(false); }} colors={[C.gold]} />}>
      <Script>Follow along</Script>
      <Title style={{ marginBottom: 12 }}>My orders</Title>
      {!orders.length ? (
        <Card>
          <Body>Orders and table bookings you make in this app show here, with their live status.</Body>
          <Button title="See the menu" onPress={() => go('menu')} style={{ marginTop: 14 }} />
        </Card>
      ) : null}
      {orders.map((o) => {
        const info = labelOf(o);
        return (
          <Pressable key={o.id} onPress={() => openOrder(o.id)} onLongPress={finished(o) ? () => askRemove([o.id], () => removeOrder(o.id)) : undefined} style={({ pressed }) => [s.row, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            <View style={{ flex: 1 }}>
              <Text style={s.id}>{o.kind === 'booking' ? `Table for ${o.people}` : o.hasWhole ? 'Cake order' : TYPE[o.type] || 'Order'} · {o.id}</Text>
              <Small>{o.kind === 'booking' ? `${o.bs || o.date} at ${t12(o.time)}` : `${(o.lines || []).map((l) => `${l.qty}× ${l.name}`).join(', ').slice(0, 70)}`}</Small>
              {o.kind !== 'booking' ? <Text style={s.money}>{rs(o.total)}</Text> : null}
            </View>
            <View style={{ alignItems: 'flex-end', gap: 8 }}>
              <View style={[s.pill, { borderColor: color(o) }]}><Text style={[s.pillText, { color: color(o) }]}>{info.label}</Text></View>
              {o.spin && o.spin.state === 'ready' ? <View style={[s.pill, { borderColor: C.gold, backgroundColor: C.goldSoft }]}><Text style={[s.pillText, { color: C.goldDark }]}>🎡 Spin to win</Text></View> : null}
              {/* Next build (owner, 5 Dec 2026): every order has its own chat with the cafe, about that order. */}
              {o.kind !== 'booking' && o.key && openChat ? (
                <Pressable onPress={() => openChat(o)} style={({ pressed }) => [s.help, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={`Help (Chat with us) about order ${o.id}`} testID={`help-${o.id}`} hitSlop={6}>
                  <Text style={s.helpText}>💬 Help{o.chat && o.chat.unread ? ` · ${o.chat.unread}` : ''}</Text>
                </Pressable>
              ) : null}
            </View>
          </Pressable>
        );
      })}
      {past.length ? (
        <View style={{ marginTop: 8, alignItems: 'center' }}>
          <Small>Press and hold a finished order to delete it.</Small>
          <Button kind="line" title={past.length === 1 ? 'Delete the past order' : `Delete all ${past.length} past orders`} style={{ marginTop: 10, alignSelf: 'stretch' }} onPress={() => askRemove(past, () => removeOrder(past))} />
        </View>
      ) : null}
    </ScrollView>
  );
}

// One order or booking, with its live status.
export function OrderSheet({ id, onClose, openChat }) {
  const { orders, checkOrders, removeOrder, content: c } = useApp();
  const o = orders.find((x) => x.id === id);
  useEffect(() => { if (id) checkOrders(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!o) return null;
  const base = labelOf(o);
  const stage = o.type === 'delivery' && o.delivery && o.delivery.stage && o.delivery.stage.text && !finished(o) ? o.delivery.stage.text : '';
  const info = stage ? { ...base, text: stage } : base;
  const isDelivery = o.kind !== 'booking' && o.type === 'delivery';
  const steps = isDelivery ? ['Placed', 'Received', 'Preparing', 'On the way'] : ['Placed', 'Received', 'Preparing', 'Ready'];
  let at = o.kind === 'booking' ? -2 : (STATUS[o.status] || {}).step;
  if (isDelivery && at >= 0) at = o.status === 'done' || (o.delivery && o.delivery.status === 'delivered') ? 4 : onRide(o) ? 3 : Math.min(at, 2);
  const phone = (c.brand || {}).phone;
  const d = o.delivery;
  const moving = d && ['picked', 'onway'].includes(d.status);
  const unread = o.chat ? o.chat.unread : 0;
  const tableOn = ((c.features || {}).tableButtons !== false) && o.kind !== 'booking' && o.type === 'dinein' && o.tableNo && !finished(o);
  return (
    <Sheet open={Boolean(id)} onClose={onClose} title={o.kind === 'booking' ? 'Your table booking' : o.hasWhole ? 'Your cake order' : 'Your order'}
      footer={<View style={{ flexDirection: 'row', gap: 10 }}>
        <Button kind="soft" title="Call the cafe" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${phone}`)} />
        {finished(o) ? <Button kind="line" title="Delete" style={{ flex: 1 }} onPress={() => askRemove([o.id], () => { removeOrder(o.id); onClose(); })} /> : null}
      </View>}>
      <Text style={s.big}>{o.id}</Text>
      <View style={[s.status, { borderColor: color(o) }]}>
        <Text style={[s.statusLabel, { color: color(o) }]}>{info.label}</Text>
        {info.text ? <Body style={{ textAlign: 'center' }}>{info.text}</Body> : null}
      </View>
      {at >= 0 ? (
        <View style={s.steps}>
          {steps.map((t, n) => (
            <View key={t} style={{ alignItems: 'center', flex: 1 }}>
              <View style={[s.dot, n <= at && { backgroundColor: C.gold, borderColor: C.gold }]}><Text style={{ color: n <= at ? '#fff' : C.muted, fontSize: 12 }}>{n <= at ? '✓' : n + 1}</Text></View>
              <Text style={[s.stepText, n <= at && { color: C.brown }]}>{t}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {o.kind !== 'booking' ? <SpinCard o={o} /> : null}
      {o.type === 'delivery' && d && !finished(o) && (riderAnswered(d) || d.unreach) ? (
        <Card style={{ marginTop: 14 }}>
          {/* Next build (5 Dec 2026): the server's one line of what has really happened (d.stage). */}
          <Text style={s.id}>🛵 {d.driver ? `Your rider: ${d.driver.name}` : 'Your rider'}</Text>
          {moving ? <RideBar progress={d.progress || 0} /> : null}
          {moving && d.etaMin != null && !d.unreach && !(d.stage && d.stage.text) ? <Body style={{ marginTop: 8 }}>Arriving in about <Text style={{ fontWeight: '700' }}>{d.etaMin < 1 ? '1 minute' : `${d.etaMin} minutes`}</Text>{d.arriveAt ? ` (around ${clock(d.arriveAt)})` : ''}</Body> : null}
          {moving && d.arriveAt && d.stage && d.stage.key === 'onway' && !d.unreach ? <Small style={{ marginTop: 6 }}>Around {clock(d.arriveAt)}</Small> : null}
          {!moving && d.toCafe && d.status !== 'delivered' ? <Small style={{ marginTop: 6 }}>Your rider reaches the cafe in about {d.toCafe.min} minutes to pick it up.</Small> : null}
          {d.unreach ? <View style={{ marginTop: 10 }}><Note kind="bad">Your rider is at your address and cannot reach you. Please answer your phone or come to the door. He waits until {clock(d.unreach.until)}.</Note></View> : null}
          {d.driver && d.driver.phone ? <Button kind="soft" title={`Call ${d.driver.name}`} style={{ marginTop: 10 }} onPress={() => Linking.openURL(`tel:${d.driver.phone}`)} /> : null}
        </Card>
      ) : null}
      {o.kind !== 'booking' && o.prep && o.prep.readyAt && ['acknowledged', 'preparing'].includes(o.status) ? (
        <View style={s.time}><Text style={{ color: C.brown, fontSize: 15 }}>{o.type === 'delivery' ? 'Leaves the cafe' : 'Ready'} about <Text style={{ fontWeight: '700' }}>{clock(o.prep.readyAt)}</Text></Text></View>
      ) : null}
      {o.kind !== 'booking' && o.status === 'cancelled' && o.cancelReason ? <View style={{ marginTop: 12 }}><Note kind="bad">Reason: {o.cancelReason}. Questions? Please call the cafe.</Note></View> : null}
      {o.kind !== 'booking' && o.key ? <Button kind="soft" icon="💬" title={unread ? `Help (Chat with us) · ${unread} new` : 'Help (Chat with us)'} style={{ marginTop: 12 }} onPress={() => openChat(o)} /> : null}
      {o.kind !== 'booking' ? <CancelBox o={o} /> : null}
      {tableOn ? <TableButtons table={o.tableNo} /> : null}
      {o.kind === 'booking' ? (
        <Card style={{ marginTop: 14 }}>
          <Body>{o.people} people</Body>
          <Body>{o.bs || o.date} at {t12(o.time)}</Body>
        </Card>
      ) : (
        <Card style={{ marginTop: 14 }}>
          {(o.lines || []).map((l, n) => <Body key={n}>{l.qty} × {l.name}{l.label ? ` (${l.label})` : ''}{(l.extras || []).length ? ` + ${l.extras.join(', ')}` : ''}</Body>)}
          {o.schedule ? <Small style={{ marginTop: 8 }}>For {o.schedule.bs || o.schedule.date} at {t12(o.schedule.time)}</Small> : null}
          <Text style={[s.money, { marginTop: 8 }]}>Total {rs(o.total)}{o.paid ? ' · Paid' : ''}</Text>
          {o.pointsEarned ? <Small style={{ marginTop: 4 }}>🎁 This order gave you {o.pointsEarned} points.</Small> : o.pointsAsked ? <Small style={{ marginTop: 4 }}>🎁 Staff take {o.pointsAsked} points off at the counter.</Small> : null}
        </Card>
      )}
      <Small style={{ marginTop: 12 }}>This page updates by itself. You also get a notification when the status changes while the app is open or was used recently.</Small>
    </Sheet>
  );
}

// The rider as a line: the scooter moves from the cafe to your door as he comes closer (no map needed).
function RideBar({ progress }) {
  const v = useRef(new Animated.Value(progress)).current;
  const [w, setW] = useState(0);
  useEffect(() => { Animated.timing(v, { toValue: Math.max(0, Math.min(1, progress)), duration: 1200, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start(); }, [v, progress]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 26 }} accessibilityLabel={`Your rider is ${Math.round(progress * 100)} percent of the way to you`}>
      <Text style={{ fontSize: 18 }}>☕</Text>
      <View style={{ flex: 1, height: 8, borderRadius: 8, backgroundColor: '#E9DFCB' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        <Animated.View style={{ height: 8, borderRadius: 8, backgroundColor: C.ok, width: v.interpolate({ inputRange: [0, 1], outputRange: [0, w] }) }} />
        <Animated.Text style={{ position: 'absolute', top: -19, fontSize: 24, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-14, Math.max(0, w - 14)] }) }, { scaleX: -1 }] }}>🛵</Animated.Text>
      </View>
      <Text style={{ fontSize: 18 }}>🏠</Text>
    </View>
  );
}

// Cancel your own order in the first minute. After that, call the cafe and staff cancel it (28 Nov 2026).
function CancelBox({ o }) {
  const { checkOrders } = useApp();
  const [, tick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  if (o.status === 'cancelled') return o.cancelledBy === 'customer' ? <View style={{ marginTop: 12 }}><Small>You cancelled this order.</Small></View> : null;
  if (finished(o)) return null;
  const left = o.checkedAt && o.cancelLeft !== undefined ? o.cancelLeft - (Date.now() - o.checkedAt) / 1000 : 60 - (Date.now() - Date.parse(o.createdAt)) / 1000;
  if (o.status !== 'pending' || !(left > 0) || !o.key) return <View style={{ marginTop: 12 }}><Small>To cancel this order, please call the cafe and our staff will help.</Small></View>;
  const run = async () => {
    setBusy(true); setErr('');
    try { await cancelOrder(o.id, o.key); await checkOrders(); } catch (e) { setErr(e.message); checkOrders(); }
    setBusy(false);
  };
  const ask = () => {
    if (Platform.OS === 'web') { if (window.confirm('Cancel this order?')) run(); return; } // eslint-disable-line no-alert
    Alert.alert('Cancel this order?', 'It will not be made.', [{ text: 'No', style: 'cancel' }, { text: 'Cancel order', style: 'destructive', onPress: run }]);
  };
  return (
    <View style={{ marginTop: 12 }}>
      <Button kind="line" title={busy ? 'Cancelling…' : `Cancel this order (${Math.ceil(left)}s)`} onPress={ask} disabled={busy} />
      <Small style={{ marginTop: 6, textAlign: 'center' }}>You can cancel by yourself for 1 minute. After that, please call the cafe and our staff will help.</Small>
      {err ? <View style={{ marginTop: 8 }}><Note kind="bad">{err}</Note></View> : null}
    </View>
  );
}

// Table guests: call staff, ask for the bill or water.
function TableButtons({ table }) {
  const [msg, setMsg] = useState('');
  const send = async (kind, label) => {
    try { await tableCall(table, kind); setMsg(`${label}: sent. Someone is coming to table ${table}.`); } catch (e) { setMsg(e.message); }
  };
  return (
    <Card style={{ marginTop: 14 }}>
      <Text style={s.id}>Table {table}</Text>
      {/* 4 Dec Android 16 run: "Call staff" wrapped onto two lines; the three stay on one line each */}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        <Button kind="soft" fit title="Call staff" style={{ flex: 1, paddingHorizontal: 8 }} onPress={() => send('staff', 'Call staff')} />
        <Button kind="soft" fit title="The bill" style={{ flex: 1, paddingHorizontal: 8 }} onPress={() => send('bill', 'Bring the bill')} />
        <Button kind="soft" fit title="Water" style={{ flex: 1, paddingHorizontal: 8 }} onPress={() => send('water', 'Water please')} />
      </View>
      {msg ? <View style={{ marginTop: 8 }}><Note kind="ok">{msg}</Note></View> : null}
    </Card>
  );
}

const s = StyleSheet.create({
  help: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: C.goldSoft, borderWidth: 1, borderColor: C.gold, justifyContent: 'center' },
  helpText: { color: C.goldDark, fontWeight: '700', fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 14, marginBottom: 10, gap: 10 },
  id: { color: C.brown, fontWeight: '600', fontSize: 15, marginBottom: 2 },
  money: { color: C.goldDark, fontWeight: '600', marginTop: 4 },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  pillText: { fontSize: 12, fontWeight: '700' },
  big: { fontFamily: SERIF, color: C.brown, fontSize: 28, textAlign: 'center', letterSpacing: 2 },
  status: { borderWidth: 1, borderRadius: 20, padding: 16, alignItems: 'center', marginTop: 10, backgroundColor: C.card, gap: 6 },
  statusLabel: { fontFamily: SERIF, fontSize: 24 },
  steps: { flexDirection: 'row', marginTop: 16 },
  dot: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  stepText: { color: C.muted, fontSize: 12, marginTop: 4 },
  time: { marginTop: 12, backgroundColor: '#FBF3DF', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, alignItems: 'center' },
});
