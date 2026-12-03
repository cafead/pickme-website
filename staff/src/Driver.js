// The driver's screen. One delivery at a time, in big steps:
//   1. a new delivery rings: say when you can be at the cafe (the kitchen times the order to that);
//   2. "Picked up: start the ride" starts the timer and shares the location with the customer and the counter;
//   3. at the door: cash, eSewa or Fonepay (the QR shows full screen at full brightness), then Done;
//   4. nobody there: "Can't reach customer" starts 10 minutes, then the order goes back to the cafe.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, Linking, Image, Modal, Alert, StyleSheet, LayoutAnimation } from 'react-native';
import * as Brightness from 'expo-brightness';
import { useKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as api from './api';
import { useApp } from './store';
import { C, rs, clock, minsLeft, shadow, themed } from './theme';
import { Top, Card, Pill, Btn, Rise, Pulse, Empty, Skeleton, Small, P, H2, Note, Press, Bar, Sheet, Field, Toggle, Avatar, useToast, useTick } from './ui';
import { startSharing, stopSharing, isSharing } from './driverTask';
import { quiet } from './notify';

const TIMES = [0, 5, 10, 15, 20, 30, 45];
const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const navTo = (o) => {
  const q = o.location ? `${o.location.lat},${o.location.lng}` : encodeURIComponent(`${o.address || ''} Hetauda`);
  Linking.openURL(o.location ? `google.navigation:q=${q}&mode=l` : `https://www.google.com/maps/search/?api=1&query=${q}`).catch(() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`));
};

function Delivery({ o, n, run, busy, onPay }) {
  useTick(1000);
  const [other, setOther] = useState('');
  const [retime, setRetime] = useState(false);
  const d = o.delivery || {};
  const moving = ['picked', 'onway'].includes(d.status);
  const eta = d.eta;
  const un = d.unreach;
  const left = un ? Date.parse(un.at) + 10 * 60e3 - Date.now() : 0;
  const started = d.pickedAt || d.onwayAt;
  const give = (m) => { setRetime(false); setOther(''); run(`eta-${o.id}`, () => api.driverEta(o.id, m), m ? `Told the cafe: ${m} min` : 'Told the cafe: you are there'); };
  return (
    <Rise delay={n * 70}>
      <Card accent={moving ? C.ok : eta ? C.blue : C.bad} style={{ padding: 18 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {!eta && !moving ? <Pulse /> : null}
          <Text style={[s.id, { flex: 1 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{o.id}</Text>
          <Text style={s.total}>{rs(o.total)}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
          <Small style={{ flex: 1 }} numberOfLines={2}>{o.name || 'Customer'}{o.schedule ? ` · for ${o.schedule.time}` : ''}</Small>
          <Pill text={o.prepaid ? 'PAID ONLINE' : o.paid ? 'PAID' : 'COLLECT: CASH OR QR'} color={o.paid || o.prepaid ? C.ok : C.bad} soft={o.paid || o.prepaid ? C.okSoft : C.badSoft} />
        </View>
        <P style={{ marginTop: 10 }}>📍 {o.address || 'See the map pin'}</P>
        {o.payment.change ? <Note kind="warn" style={{ marginTop: 8 }}>Bring change for a Rs. {o.payment.change} note</Note> : null}
        {o.notes ? <Small style={{ marginTop: 6 }}>Note: {o.notes}</Small> : null}
        <Small style={{ marginTop: 6 }}>{(o.lines || []).map((l) => `${l.qty}× ${l.name}`).join(', ')}</Small>

        {!moving && (!eta || retime) ? (
          <View style={s.ask}>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 17 }}>When can you be at the cafe?</Text>
            <Text style={{ color: '#D9BF86', fontSize: 13, marginTop: 2 }}>The kitchen makes the order fresh for that time.</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              {TIMES.map((m) => <Press key={m} onPress={() => give(m)} style={s.time}><Text style={s.timeN}>{m || 'Here'}</Text><Text style={s.timeL}>{m ? 'min' : 'now'}</Text></Press>)}
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'center' }}>
              <Field value={other} onChangeText={setOther} keyboardType="number-pad" placeholder="other minutes" style={{ flex: 1, marginBottom: 0 }} maxLength={3} />
              <Btn title="OK" onPress={() => (Number(other) >= 0 && other !== '' ? give(Number(other)) : null)} />
            </View>
          </View>
        ) : null}
        {!moving && eta && !retime ? (
          <View style={{ marginTop: 12 }}>
            <Note kind={o.status === 'ready' ? 'ok' : 'info'}>{o.status === 'ready' ? 'The order is READY at the cafe.' : o.prep && o.prep.readyAt ? (minsLeft(o.prep.readyAt) > 0 ? `Ready at the cafe about ${clock(o.prep.readyAt)} (${minsLeft(o.prep.readyAt)} min)` : `Should be ready at the cafe now (${clock(o.prep.readyAt)})`) : o.status === 'pending' ? 'Waiting for the cafe to acknowledge…' : 'The cafe is on it.'}{o.status === 'ready' || !(o.prep && o.prep.readyAt) ? ' ' : '. '}You said {eta.min} min at {clock(eta.at)}.</Note>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <Btn small kind="line" title="Need more time" style={{ flex: 1 }} onPress={() => setRetime(true)} />
              {o.phone ? <Btn small kind="soft" icon="📞" title="Customer" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${o.phone}`)} /> : null}
            </View>
            <Btn kind="ok" icon="🛵" title="Picked up: start the ride" style={{ marginTop: 10 }} busy={busy === `go-${o.id}`} onPress={() => run(`go-${o.id}`, async () => { await api.driverStep(o.id, 'picked'); await api.driverStep(o.id, 'onway'); }, 'Ride started: the customer can see you', true)} />
          </View>
        ) : null}

        {moving ? (
          <View style={{ marginTop: 12 }}>
            <View style={s.ride}>
              <View style={{ flex: 1 }}><Text style={s.rideL}>ON THE WAY</Text><Text style={s.rideN}>{started ? mmss(Date.now() - Date.parse(started)) : '0:00'}</Text></View>
              <Btn small kind="blue" icon="🧭" title="Navigate" onPress={() => navTo(o)} />
            </View>
            {un ? (
              <View style={s.wait}>
                <Text style={{ color: C.bad, fontWeight: '800', fontSize: 16 }}>Can't reach the customer</Text>
                <Text style={{ color: C.bad, fontSize: 34, fontWeight: '800', marginVertical: 2 }}>{left > 0 ? mmss(left) : '0:00'}</Text>
                <Bar value={1 - Math.max(0, left) / (10 * 60e3)} color={C.bad} track="#F3CFC7" />
                <Small style={{ marginTop: 8 }}>{left > 0 ? 'Keep calling. The cafe is calling too. After 10 minutes you can take the order back.' : 'The 10 minutes are over. Take the order back to the cafe.'}</Small>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  <Btn small kind="ok" title="Customer is here" style={{ flex: 1 }} onPress={() => run(`un-${o.id}`, () => api.unreachable(o.id, true), 'Good: carry on')} />
                  <Btn small kind="danger" title="Return to cafe" style={{ flex: 1 }} disabled={left > 0} onPress={() => Alert.alert('Take the order back?', 'It will be marked Not delivered.', [{ text: 'No', style: 'cancel' }, { text: 'Return to cafe', style: 'destructive', onPress: () => run(`back-${o.id}`, () => api.giveBack(o.id), 'Marked not delivered') }])} />
                </View>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              {o.phone ? <Btn small kind="soft" icon="📞" title="Call customer" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${o.phone}`)} /> : null}
              {!un ? <Btn small kind="line" title="Can't reach customer" style={{ flex: 1 }} onPress={() => run(`un-${o.id}`, () => api.unreachable(o.id, false), 'The cafe is told: 10 minutes start now')} /> : null}
            </View>
            {o.prepaid ? <Text style={{ marginTop: 10, color: C.ok, fontWeight: '800', textAlign: 'center' }}>Paid online · do not take money</Text> : null}
            <Btn kind="gold" icon={o.paid || o.prepaid ? '✅' : '💵'} title={o.paid || o.prepaid ? 'Delivered' : `At the door: take ${rs(o.total)}`} style={{ marginTop: 10 }} busy={busy === `done-${o.id}`}
              onPress={() => (o.paid || o.prepaid ? run(`done-${o.id}`, () => api.driverStep(o.id, 'delivered'), 'Delivered. Well done!') : onPay(o))} />
          </View>
        ) : null}
      </Card>
    </Rise>
  );
}

// At the door: how the customer pays. A QR opens full screen with the brightness turned all the way up.
function PaySheet({ o, onClose, onDone }) {
  const inset = useSafeAreaInsets();
  const [pay, setPay] = useState(null);
  const [qr, setQr] = useState(null); // 'esewa' | 'fonepay'
  const [busy, setBusy] = useState(false);
  const before = useRef(null);
  useKeepAwake();
  useEffect(() => { if (o) api.driverPay().then(setPay).catch(() => setPay({})); else { setQr(null); } }, [o]);
  useEffect(() => {
    (async () => {
      try {
        if (qr) { before.current = await Brightness.getBrightnessAsync(); await Brightness.setBrightnessAsync(1); } else if (before.current != null) { await Brightness.setBrightnessAsync(before.current); before.current = null; }
      } catch (e) { /* the screen stays as it is */ }
    })();
  }, [qr]);
  useEffect(() => () => { if (before.current != null) Brightness.setBrightnessAsync(before.current).catch(() => {}); }, []);
  const finish = async (method) => { setBusy(true); await onDone(o, method); setBusy(false); setQr(null); };
  if (!o) return null;
  const q = qr && pay ? pay[qr] : null;
  return (
    <>
      <Sheet open={Boolean(o) && !qr} onClose={onClose} title={`Take ${rs(o.total)}`}>
        <Small>How does the customer pay?</Small>
        <Btn icon="💵" title="Cash" sub={o.payment.change ? `bring change for Rs. ${o.payment.change}` : undefined} style={{ marginTop: 12 }} busy={busy} onPress={() => Alert.alert(`Got ${rs(o.total)} in cash?`, 'The order will be marked delivered and paid.', [{ text: 'Not yet', style: 'cancel' }, { text: 'Yes, done', onPress: () => finish('cash') }])} />
        {pay && pay.fonepay ? <Btn kind="dark" icon="▣" title="Fonepay QR" style={{ marginTop: 10 }} onPress={() => setQr('fonepay')} /> : null}
        {pay && pay.esewa ? <Btn kind="ok" icon="▣" title="eSewa QR" style={{ marginTop: 10 }} onPress={() => setQr('esewa')} /> : null}
        {pay && !pay.fonepay && !pay.esewa ? <Note kind="warn" style={{ marginTop: 10 }}>The cafe has no QR picture on the website yet (Admin › Payment). Cash only for now.</Note> : null}
      </Sheet>
      <Modal visible={Boolean(q)} animationType="fade" onRequestClose={() => setQr(null)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: C.card, paddingTop: inset.top + 10, paddingBottom: inset.bottom + 14, paddingHorizontal: 18 }}>
          <Text style={{ textAlign: 'center', fontSize: 20, fontWeight: '800', color: C.ink }}>{q ? q.name : ''}{q && q.account ? ` · ${q.account}` : ''}</Text>
          <Text style={{ textAlign: 'center', fontSize: 15, color: C.muted, marginTop: 2 }}>Amount to pay</Text>
          <Text style={{ textAlign: 'center', fontSize: 40, fontWeight: '800', color: C.ink }}>{rs(o.total)}</Text>
          <View style={{ flex: 1, justifyContent: 'center' }}>{q ? <Image source={{ uri: api.imageUrl(q.qr) }} style={{ width: '100%', height: '100%' }} resizeMode="contain" /> : null}</View>
          <Small style={{ textAlign: 'center', marginBottom: 10 }}>The customer scans this. Look at the customer's phone: when it shows the payment was successful, tap the green button.</Small>
          <Btn kind="ok" icon="✅" title="Customer paid: done" busy={busy} onPress={() => finish(qr)} />
          <Btn kind="ghost" title="Back" style={{ marginTop: 6 }} onPress={() => setQr(null)} />
        </View>
      </Modal>
    </>
  );
}

export default function Driver({ openRecord }) {
  const { data, loaded, refresh, session, offline, photo } = useApp();
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const [pull, setPull] = useState(false);
  const [paying, setPaying] = useState(null);
  const [share, setShare] = useState(false);
  const active = data.mine.active || [];
  const moving = active.some((o) => o.delivery && ['picked', 'onway'].includes(o.delivery.status));
  const leave = Boolean(data.state.leave);
  const returning = Boolean(data.state.returning);
  // Version 17 (1.8): the location is shared while he has any delivery (the counter sees "at the cafe" / "2 km away"), and on the way back.
  const hasWork = active.length > 0;
  useEffect(() => {
    (async () => {
      const on = await isSharing();
      // Shared while a delivery is on the road, and on the way back to the cafe.
      if ((hasWork || returning) && !on) { const why = await startSharing(session.token); if (why) toast(why, 'bad'); }
      if (!hasWork && !returning && on && loaded) { await stopSharing(); api.driverStop().catch(() => {}); }
      setShare(await isSharing());
    })();
  }, [hasWork, returning, loaded, session.token, toast]);
  const run = async (key, fn, ok) => {
    setBusy(key); quiet();
    try { await fn(); LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); if (ok) toast(ok); } catch (e) { toast(e.message, 'bad'); }
    await refresh(); setBusy('');
  };
  const paid = async (o, method) => { await run(`done-${o.id}`, () => api.driverStep(o.id, 'delivered', method), method === 'cash' ? 'Delivered. Give the cash to the counter.' : 'Delivered and paid. Well done!'); setPaying(null); };
  const setLeave = (v) => run('leave', () => api.driverLeave(v), v ? 'On leave: customers cannot order delivery' : 'Back on duty: delivery is open');
  const done = data.mine.done || [];
  return (
    <View style={{ flex: 1 }}>
      <Top sub={String(session.name || '').split(' ')[0]} title="Deliveries" right={(
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ alignItems: 'center' }}>
            <Toggle value={!leave} onValueChange={(v) => setLeave(!v)} color={C.ok} />
            <Text style={{ color: leave ? '#E6A79C' : '#A9E0BF', fontSize: 11, fontWeight: '800' }}>{leave ? 'ON LEAVE' : 'ON DUTY'}</Text>
          </View>
        </View>
      )}>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
          <View style={s.stat}><Text style={s.statN}>{active.length}</Text><Text style={s.statL}>To deliver</Text></View>
          <View style={s.stat}><Text style={s.statN}>{done.length}</Text><Text style={s.statL}>Done today</Text></View>
          <View style={[s.stat, { flex: 1.5 }, data.cash.total > 0 && { backgroundColor: C.amber }]}><Text style={s.statN}>{rs(data.cash.total)}</Text><Text style={[s.statL, data.cash.total > 0 && { color: '#fff' }]}>Cash with me</Text></View>
        </View>
      </Top>
      {offline ? <View style={{ backgroundColor: C.bad, paddingVertical: 6 }}><Text style={{ color: '#fff', fontWeight: '700', textAlign: 'center' }}>No internet</Text></View> : null}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 120 }} refreshControl={<RefreshControl refreshing={pull} onRefresh={async () => { setPull(true); await refresh(); setPull(false); }} colors={[C.gold]} />}>
        {leave ? <Note kind="warn" style={{ marginBottom: 12 }}>You are on leave. Customers cannot choose delivery until you switch back to On duty.</Note> : null}
        {data.state.adminOff ? <Note kind="warn" style={{ marginBottom: 12 }}>The owner has switched delivery off on the website.</Note> : null}
        {returning && !moving ? <Card style={{ backgroundColor: C.blueSoft }}><H2>🛵 Riding back to the cafe</H2><Small style={{ marginTop: 4 }}>The counter sees you coming back. It stops by itself when you are there.</Small><Btn small kind="blue" title="I am back at the cafe" style={{ marginTop: 10 }} onPress={() => run('back', () => api.driverBack(), 'Welcome back')} /></Card> : null}
        {share ? <Note kind="ok" style={{ marginBottom: 12 }}>📡 Your location is shared with the cafe while you have a delivery. The customer sees it only while you ride to them.</Note> : null}
        {data.cash.total > 0 ? <Note kind="warn" style={{ marginBottom: 12 }}>💵 You carry {rs(data.cash.total)} of the cafe's cash. Hand it to the counter: they tap "Cash received".</Note> : null}
        {!loaded ? <><Skeleton height={220} /><Skeleton height={120} /></> : null}
        {loaded && !active.length ? <Empty icon="🛵" title="No delivery right now" text="When an order for delivery comes in, this phone rings and it shows here." /> : null}
        {active.map((o, n) => <Delivery key={o.id} o={o} n={n} run={run} busy={busy} onPay={setPaying} />)}
        {done.length ? <H2 style={{ marginTop: 10, marginBottom: 10 }}>Delivered today</H2> : null}
        {done.map((o) => (
          <Card key={o.id} style={{ paddingVertical: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}><Text style={{ fontWeight: '800', color: C.ink }}>{o.id}</Text><Small>{o.address || ''}{o.delivery && o.delivery.km ? ` · ${o.delivery.km} km` : ''}</Small></View>
              <Text style={{ fontWeight: '800', color: C.ink }}>{rs(o.total)}</Text>
            </View>
          </Card>
        ))}
        <Btn kind="line" icon="📒" title="My deliveries, km and cash" style={{ marginTop: 8 }} onPress={openRecord} />
      </ScrollView>
      <PaySheet o={paying} onClose={() => setPaying(null)} onDone={paid} />
    </View>
  );
}
const s = themed(() => ({
  id: { color: C.ink, fontWeight: '800', fontSize: 18 },
  total: { color: C.ink, fontWeight: '800', fontSize: 18, marginBottom: 4 },
  ask: { backgroundColor: C.dark, borderRadius: 18, padding: 16, marginTop: 14 },
  time: { width: '22.5%', backgroundColor: C.gold, borderRadius: 14, paddingVertical: 10, alignItems: 'center' },
  timeN: { color: '#fff', fontSize: 19, fontWeight: '800' },
  timeL: { color: '#fff', opacity: 0.85, fontSize: 10, fontWeight: '700' },
  ride: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.okSoft, borderRadius: 16, padding: 14 },
  rideL: { color: C.ok, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  rideN: { color: C.ok, fontSize: 30, fontWeight: '800' },
  wait: { backgroundColor: C.badSoft, borderRadius: 16, padding: 14, marginTop: 10 },
  stat: { flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 10 },
  statN: { color: '#fff', fontSize: 20, fontWeight: '800' },
  statL: { color: '#D9BF86', fontSize: 11, fontWeight: '700' },
}));
