import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Linking, RefreshControl, Alert, Platform, Animated, Easing } from 'react-native';
import { Pressable } from './press';
import { C, SERIF, S, R, T, NUM } from './theme';
import { useApp } from './store';
import { STATUS, BOOKING_STATUS, rs, t12, finished } from './logic';
import { Title, Body, Small, Sheet, Button, Card, Note, Icon, Tag } from './ui';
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

const color = (o) => (finished(o) && !['cancelled', 'declined'].includes(o.status) ? C.muted : ['cancelled', 'declined'].includes(o.status) ? C.bad : ['ready', 'confirmed', 'done', 'seated'].includes(o.status) ? C.ok : C.goldDark);

// Removing past orders asks first: they leave this list (and the account's list), the cafe keeps its own record.
export function askRemove(ids, onYes) {
  const many = ids.length > 1;
  const title = many ? `Delete ${ids.length} past orders?` : 'Delete this order?';
  const text = `${many ? 'They are' : 'It is'} removed from your list on every phone you sign in on. The cafe keeps its own record, and your points stay.`;
  if (Platform.OS === 'web') { if (window.confirm(`${title} ${text}`)) onYes(); return; } // eslint-disable-line no-alert
  Alert.alert(title, text, [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: onYes }]);
}

const soft = (o) => ({ [C.bad]: C.badSoft, [C.ok]: C.okSoft, [C.muted]: '#F1EBDF' }[color(o)] || C.goldSoft);

export default function Orders({ openOrder, go, openChat }) {
  const { orders, checkOrders, removeOrder } = useApp();
  const [busy, setBusy] = useState(false);
  const past = orders.filter(finished).map((o) => o.id);
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: S.l, paddingTop: S.s, paddingBottom: 150 }}
      refreshControl={<RefreshControl refreshing={busy} onRefresh={async () => { setBusy(true); await checkOrders(); setBusy(false); }} colors={[C.gold]} />}>
      <Title style={{ marginBottom: S.l }}>My orders</Title>
      {!orders.length ? (
        <Card>
          <Body>Orders and table bookings you make in this app show here, with their live status.</Body>
          <Button title="See the menu" onPress={() => go('menu')} style={{ marginTop: S.l }} />
        </Card>
      ) : null}
      {orders.map((o) => {
        const info = labelOf(o);
        const booking = o.kind === 'booking';
        const n = o.chat && o.chat.unread;
        return (
          <View key={o.id} style={s.row}>
            <Pressable onPress={() => openOrder(o.id)} onLongPress={finished(o) ? () => askRemove([o.id], () => removeOrder(o.id)) : undefined} style={({ pressed }) => [{ padding: S.l, paddingBottom: S.m }, pressed && { opacity: 0.7 }]} accessibilityRole="button">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }}>
                <Text style={[T.head, { flex: 1 }]} numberOfLines={1}>{booking ? `Table for ${o.people}` : o.hasWhole ? 'Cake order' : TYPE[o.type] || 'Order'}</Text>
                <Tag text={info.label} color={color(o)} soft={soft(o)} />
              </View>
              <Body style={{ marginTop: S.xs }} numberOfLines={2}>{booking ? `${o.bs || o.date} at ${t12(o.time)}` : (o.lines || []).map((l) => `${l.qty} × ${l.name}`).join(', ')}</Body>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: S.s }}>
                <Small style={{ flex: 1, ...NUM }}>{o.id}</Small>
                {!booking ? <Text style={T.price}>{rs(o.total)}</Text> : null}
              </View>
              {o.spin && o.spin.state === 'ready' ? <View style={s.spin}><Icon name="ferris-wheel" color={C.goldDark} /><Text style={s.link}>Spin to win</Text></View> : null}
            </Pressable>
            {/* Next build (owner, 5 Dec 2026): every order has its own chat with the cafe, about that order. */}
            {!booking && o.key && openChat ? (
              <Pressable onPress={() => openChat(o)} style={({ pressed }) => [s.help, pressed && { backgroundColor: C.goldSoft }]} accessibilityRole="button" accessibilityLabel={`Help (Chat with us) about order ${o.id}${n ? `, ${n} new` : ''}`} testID={`help-${o.id}`}>
                <Icon name="message-circle" color={C.goldDark} />
                <Text style={s.link}>Help</Text>
                {n ? <Text style={s.new}>{n} new</Text> : null}
              </Pressable>
            ) : null}
          </View>
        );
      })}
      <Button kind="soft" icon="calendar-days" title="Book a table" onPress={() => go('book')} style={{ marginTop: orders.length ? S.xs : S.m }} />
      {past.length ? (
        <View style={{ marginTop: S.xl, alignItems: 'center' }}>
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
  // A delivery has the website's six steps (DFLOW in public/js/app.js).
  const steps = isDelivery ? ['Placed', 'Received', 'Preparing', 'Ready', 'On the way', 'Delivered'] : ['Placed', 'Received', 'Preparing', 'Ready'];
  let at = o.kind === 'booking' ? -2 : (STATUS[o.status] || {}).step;
  if (isDelivery && at >= 0) at = o.status === 'done' || (o.delivery && o.delivery.status === 'delivered') ? 5 : onRide(o) ? 4 : Math.min(at, 3);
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
      <Small style={NUM}>{o.kind === 'booking' ? '' : `${o.hasWhole ? 'Cake order' : TYPE[o.type] || 'Order'} · `}{o.id}</Small>
      <Text style={[s.statusLabel, { color: color(o) === C.goldDark ? C.brown : color(o) }]} accessibilityRole="header">{info.label}</Text>
      {info.text ? <Body style={{ marginTop: S.xs }}>{info.text}</Body> : null}
      {at >= 0 ? <Steps steps={steps} at={at} /> : null}
      {o.kind !== 'booking' ? <SpinCard o={o} /> : null}
      {o.type === 'delivery' && d && !finished(o) && (riderAnswered(d) || d.unreach) ? (
        <Card style={{ marginTop: S.l }}>
          {/* Next build (5 Dec 2026): the server's one line of what has really happened (d.stage). */}
          <Text style={T.head}>{d.driver ? `Your rider: ${d.driver.name}` : 'Your rider'}</Text>
          {moving ? <RideBar progress={d.progress || 0} /> : null}
          {moving && d.etaMin != null && !d.unreach && !(d.stage && d.stage.text) ? <Body style={{ marginTop: 8 }}>Arriving in about <Text style={{ fontWeight: '600' }}>{d.etaMin < 1 ? '1 minute' : `${d.etaMin} minutes`}</Text>{d.arriveAt ? ` (around ${clock(d.arriveAt)})` : ''}</Body> : null}
          {moving && d.arriveAt && d.stage && d.stage.key === 'onway' && !d.unreach ? <Small style={{ marginTop: 6 }}>Around {clock(d.arriveAt)}</Small> : null}
          {!moving && d.toCafe && d.status !== 'delivered' ? <Small style={{ marginTop: 6 }}>Your rider reaches the cafe in about {d.toCafe.min} minutes to pick it up.</Small> : null}
          {d.unreach ? <View style={{ marginTop: 10 }}><Note kind="bad">Your rider is at your address and cannot reach you. Please answer your phone or come to the door. He waits until {clock(d.unreach.until)}.</Note></View> : null}
          {d.driver && d.driver.phone ? <Button kind="soft" title={`Call ${d.driver.name}`} style={{ marginTop: 10 }} onPress={() => Linking.openURL(`tel:${d.driver.phone}`)} /> : null}
        </Card>
      ) : null}
      {o.kind !== 'booking' && o.prep && o.prep.readyAt && ['acknowledged', 'preparing'].includes(o.status) ? (
        <View style={s.time}><Text style={{ color: C.brown, fontSize: 15 }}>{o.type === 'delivery' ? 'Leaves the cafe' : 'Ready'} about <Text style={{ fontWeight: '600' }}>{clock(o.prep.readyAt)}</Text></Text></View>
      ) : null}
      {o.kind !== 'booking' && o.status === 'cancelled' && o.cancelReason ? <View style={{ marginTop: S.m }}><Note kind="bad">Reason: {o.cancelReason}. Questions? Please call the cafe.</Note></View> : null}
      {o.kind !== 'booking' && o.key ? <Button kind="soft" icon="message-circle" title={unread ? `Help (Chat with us) · ${unread} new` : 'Help (Chat with us)'} style={{ marginTop: S.m }} onPress={() => openChat(o)} /> : null}
      {o.kind !== 'booking' ? <CancelBox o={o} /> : null}
      {tableOn ? <TableButtons table={o.tableNo} /> : null}
      {o.kind === 'booking' ? (
        <Card style={{ marginTop: S.l }}>
          <Body>{o.people} people</Body>
          <Body>{o.bs || o.date} at {t12(o.time)}</Body>
        </Card>
      ) : (
        <Card style={{ marginTop: S.l }}>
          {(o.lines || []).map((l, n) => <Body key={n}>{l.qty} × {l.name}{l.label ? ` (${l.label})` : ''}{(l.extras || []).length ? ` + ${l.extras.join(', ')}` : ''}</Body>)}
          {o.schedule ? <Small style={{ marginTop: 8 }}>For {o.schedule.bs || o.schedule.date} at {t12(o.schedule.time)}</Small> : null}
          <View style={s.total}><Text style={[T.head, { flex: 1 }]}>Total{o.paid ? ' · Paid' : ''}</Text><Text style={T.price}>{rs(o.total)}</Text></View>
          {o.pointsEarned ? <Small style={{ marginTop: 4 }}>This order gave you {o.pointsEarned} points.</Small> : o.pointsAsked ? <Small style={{ marginTop: 4 }}>Staff take {o.pointsAsked} points off at the counter.</Small> : null}
        </Card>
      )}
      <Small style={{ marginTop: S.m }}>This page updates by itself. You also get a notification when the status changes while the app is open or was used recently.</Small>
    </Sheet>
  );
}

// The steps of an order on one line, also six of them on a 360 pt wide phone: dots joined by a line, words of 11 pt
// as wide as they need. The words do not grow with the phone's text size (the status above them does).
function Steps({ steps, at }) {
  return (
    <View style={s.steps} accessible accessibilityLabel={`Step ${Math.min(at + 1, steps.length)} of ${steps.length}: ${steps[Math.min(at, steps.length - 1)]}`}>
      <View style={s.track} />
      {steps.map((t, n) => (
        <View key={t} style={{ alignItems: 'center' }}>
          <View style={s.dotBox}>
            <View style={[s.dot, n <= at && { backgroundColor: C.goldDark, borderColor: C.goldDark }]}>{n <= at ? <Icon name="check" size={14} color="#fff" /> : null}</View>
          </View>
          <Text style={[s.stepText, n <= at && { color: C.brown }, n === at && { fontWeight: '700' }]} numberOfLines={1} maxFontSizeMultiplier={1}>{t}</Text>
        </View>
      ))}
    </View>
  );
}

// The rider as a line: the scooter moves from the cafe to your door as he comes closer (no map needed).
function RideBar({ progress }) {
  const v = useRef(new Animated.Value(progress)).current;
  const [w, setW] = useState(0);
  useEffect(() => { Animated.timing(v, { toValue: Math.max(0, Math.min(1, progress)), duration: 1200, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start(); }, [v, progress]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.m, marginTop: S.l }} accessible accessibilityLabel={`Your rider is ${Math.round(progress * 100)} percent of the way to you`}>
      <Icon name="coffee" color={C.goldDark} />
      <View style={{ flex: 1, height: 32, justifyContent: 'center' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: C.line }}>
          <Animated.View style={{ height: 4, borderRadius: 2, backgroundColor: C.ok, width: v.interpolate({ inputRange: [0, 1], outputRange: [0, w] }) }} />
        </View>
        <Animated.View style={{ position: 'absolute', top: 0, width: 32, height: 32, borderRadius: 16, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center', transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.max(0, w - 32)] }) }] }}><Icon name="bike" color="#fff" /></Animated.View>
      </View>
      <Icon name="house" color={C.goldDark} />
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
  if (o.status === 'cancelled') return o.cancelledBy === 'customer' ? <View style={{ marginTop: S.m }}><Small>You cancelled this order.</Small></View> : null;
  if (finished(o)) return null;
  const left = o.checkedAt && o.cancelLeft !== undefined ? o.cancelLeft - (Date.now() - o.checkedAt) / 1000 : 60 - (Date.now() - Date.parse(o.createdAt)) / 1000;
  if (o.status !== 'pending' || !(left > 0) || !o.key) return <View style={{ marginTop: S.m }}><Small>To cancel this order, please call the cafe and our staff will help.</Small></View>;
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
    <View style={{ marginTop: S.m }}>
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
    <Card style={{ marginTop: S.l }}>
      <Text style={T.head}>Table {table}</Text>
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
  row: { backgroundColor: C.card, borderRadius: R.l, borderWidth: 1, borderColor: C.line, marginBottom: S.m, overflow: 'hidden' },
  help: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: S.s, paddingHorizontal: S.l, borderTopWidth: 1, borderTopColor: C.line },
  link: { color: C.goldDark, fontSize: 15, lineHeight: 20, fontWeight: '600' },
  new: { marginLeft: 'auto', color: C.bad, fontSize: 13, fontWeight: '600' },
  spin: { flexDirection: 'row', alignItems: 'center', gap: S.s, marginTop: S.m },
  total: { flexDirection: 'row', alignItems: 'center', marginTop: S.m, paddingTop: S.m, borderTopWidth: 1, borderTopColor: C.line },
  statusLabel: { fontFamily: SERIF, fontSize: 28, lineHeight: 35, marginTop: S.xs },
  steps: { flexDirection: 'row', justifyContent: 'space-between', marginTop: S.xl, marginBottom: S.s },
  track: { position: 'absolute', left: 16, right: 16, top: 11, height: 2, backgroundColor: C.line },
  dotBox: { backgroundColor: C.bg, paddingHorizontal: 4 },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: '#CDBB92', alignItems: 'center', justifyContent: 'center', backgroundColor: C.card },
  stepText: { color: C.muted, fontSize: 11, lineHeight: 15, marginTop: S.xs },
  time: { marginTop: S.m, backgroundColor: C.goldSoft, borderRadius: R.s, paddingVertical: S.m, paddingHorizontal: S.l },
});
