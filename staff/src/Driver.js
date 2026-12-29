// The driver's screen. One delivery at a time, in big steps:
//   1. a new delivery rings: say when you can be at the cafe (the kitchen times the order to that);
//   2. "Picked up: start the ride" starts the timer and shares the location with the customer and the counter;
//   3. at the door: cash, eSewa or Fonepay (the QR shows full screen at full brightness), then Done;
//   4. nobody there: "Can't reach customer" starts 10 minutes, then the order goes back to the cafe.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, Linking, Image, Modal, Alert, StyleSheet, LayoutAnimation } from 'react-native';
import { qrBright } from './bright';
import { useKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as api from './api';
import { useApp } from './store';
import { C, SP, R, NUM, rs, clock, minsLeft, themed } from './theme';
import { Top, Card, Pill, Btn, Rise, Pulse, Empty, Skeleton, Small, P, H2, Note, Press, Bar, Sheet, Field, Toggle, Icon, useToast, useTick } from './ui';
import { startSharing, stopSharing, isSharing, locState, fixLoc } from './driverTask';
import { quiet, ring } from './notify';
import ComingUp, { useComingUp } from './ComingUp';

// Next build (owner, 5 Dec 2026): "Received, going to the cafe" with 5 / 10 / 15 / 20 / other minutes (and "Here").
// What he takes at the door: the waiting bill's total when the cafe gave a discount on it (the server's `due`).
const dueOf = (o) => (o.due != null ? o.due : o.total);
const TIMES = [5, 10, 15, 20, 0];
const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const navTo = (o) => {
  const q = o.location ? `${o.location.lat},${o.location.lng}` : encodeURIComponent(`${o.address || ''} Hetauda`);
  Linking.openURL(o.location ? `google.navigation:q=${q}&mode=l` : `https://www.google.com/maps/search/?api=1&query=${q}`).catch(() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`));
};

function Delivery({ o, n, run, busy, onPay, locOk, askLoc }) {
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
      <Card accent={moving ? C.ok : eta ? C.blue : C.bad}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {!eta && !moving ? <Pulse /> : null}
          <Text style={[s.id, { flex: 1 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{o.id}</Text>
          <Text style={s.total}>{rs(dueOf(o))}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: SP.sm, marginTop: SP.xs }}>
          <Small style={{ flex: 1 }} numberOfLines={2}>{o.name || 'Customer'}{o.schedule ? ` · for ${o.schedule.time}` : ''}</Small>
          <Pill text={o.prepaid ? 'Paid online' : o.paid ? 'Paid' : 'Collect cash or QR'} color={o.paid || o.prepaid ? C.ok : C.bad} soft={o.paid || o.prepaid ? C.okSoft : C.badSoft} />
        </View>
        <View style={s.where}><Icon e="📍" color={C.goldDark} /><P style={{ flex: 1 }}>{o.address || 'See the map pin'}</P></View>
        {o.route && o.route.km ? <Small style={{ marginTop: 2, marginLeft: 30 }}>{o.route.km} km by road from the cafe{o.route.min ? ` · about ${o.route.min} min` : ''}</Small> : null}
        {o.payment.change ? <Note kind="warn" style={{ marginTop: 8 }}>Bring change for a Rs. {o.payment.change} note</Note> : null}
        {o.notes ? <Small style={{ marginTop: 6 }}>Note: {o.notes}</Small> : null}
        <Small style={{ marginTop: 6 }}>{(o.lines || []).map((l) => `${l.qty}× ${l.name}`).join(', ')}</Small>

        {!moving && (!eta || retime) ? (
          <View style={s.ask}>
            <H2>Received, going to the cafe</H2>
            <Small style={{ marginTop: 2 }}>I reach the cafe in… The kitchen makes the order fresh for that time.</Small>
            <View style={{ flexDirection: 'row', gap: SP.sm, marginTop: SP.md }}>
              {TIMES.map((m) => <Press key={m} onPress={() => give(m)} style={s.time}><Text style={s.timeN}>{m || 'Here'}</Text><Text style={s.timeL}>{m ? 'min' : 'now'}</Text></Press>)}
            </View>
            <View style={{ flexDirection: 'row', gap: SP.sm, marginTop: SP.md, alignItems: 'center' }}>
              <Field value={other} onChangeText={setOther} keyboardType="number-pad" placeholder="other minutes" style={{ flex: 1, marginBottom: 0 }} maxLength={3} />
              <Btn title="OK" onPress={() => (Number(other) >= 0 && other !== '' ? give(Number(other)) : null)} />
            </View>
          </View>
        ) : null}
        {!moving && eta && !retime ? (
          <View style={{ marginTop: 12 }}>
            <Note kind={o.status === 'ready' ? 'ok' : 'info'}>{o.status === 'ready' ? 'The order is READY at the cafe.' : o.prep && o.prep.readyAt ? (minsLeft(o.prep.readyAt) > 0 ? `Ready at the cafe about ${clock(o.prep.readyAt)} (${minsLeft(o.prep.readyAt)} min)` : `Should be ready at the cafe now (${clock(o.prep.readyAt)})`) : o.status === 'pending' ? 'Waiting for the cafe to acknowledge…' : 'The cafe is on it.'}{o.status === 'ready' || !(o.prep && o.prep.readyAt) ? ' ' : '. '}You said {eta.min} min at {clock(eta.at)}.</Note>
            <View style={{ flexDirection: 'row', gap: SP.sm, marginTop: SP.md }}>
              <Btn small kind="line" title="Need more time" style={{ flex: 1 }} onPress={() => setRetime(true)} />
              {o.phone ? <Btn small kind="soft" icon="📞" title="Customer" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${o.phone}`)} /> : null}
            </View>
            {/* Next build (owner, 5 Dec 2026): the second line says what the tap means; the ride cannot start without location. */}
            <Btn kind="ok" icon="🛵" title="Start ride" sub="(I am leaving the cafe with the order)" testID="start-ride" style={{ marginTop: SP.md }} busy={busy === `go-${o.id}`}
              onPress={() => (locOk ? run(`go-${o.id}`, async () => { await api.driverStep(o.id, 'picked'); await api.driverStep(o.id, 'onway'); }, 'Ride started: the customer can see you', true) : askLoc())} />
            {!locOk ? <Small style={{ marginTop: 6, color: C.bad, fontWeight: '600' }}>Turn location on first, so the customer can see you.</Small> : null}
          </View>
        ) : null}

        {moving ? (
          <View style={{ marginTop: 12 }}>
            <View style={s.ride}>
              <View style={{ flex: 1 }}><Text style={s.rideL}>On the way</Text><Text style={s.rideN}>{started ? mmss(Date.now() - Date.parse(started)) : '0:00'}</Text></View>
              <Btn small kind="blue" icon="🧭" title="Navigate" onPress={() => navTo(o)} />
            </View>
            {un ? (
              <View style={s.wait}>
                <Text style={{ color: C.bad, fontWeight: '600', fontSize: 16 }}>Can't reach the customer</Text>
                <Text style={{ color: C.bad, fontSize: 32, fontWeight: '700', ...NUM, marginVertical: 2 }}>{left > 0 ? mmss(left) : '0:00'}</Text>
                <Bar value={1 - Math.max(0, left) / (10 * 60e3)} color={C.bad} track={C.card} />
                <Small style={{ marginTop: 8 }}>{left > 0 ? 'Keep calling. The cafe is calling too. After 10 minutes you can take the order back.' : 'The 10 minutes are over. Take the order back to the cafe.'}</Small>
                <View style={{ flexDirection: 'row', gap: SP.sm, marginTop: SP.md }}>
                  <Btn small kind="ok" title="Customer is here" style={{ flex: 1 }} onPress={() => run(`un-${o.id}`, () => api.unreachable(o.id, true), 'Good: carry on')} />
                  <Btn small kind="danger" title="Return to cafe" style={{ flex: 1 }} disabled={left > 0} onPress={() => Alert.alert('Take the order back?', 'It will be marked Not delivered.', [{ text: 'No', style: 'cancel' }, { text: 'Return to cafe', style: 'destructive', onPress: () => run(`back-${o.id}`, () => api.giveBack(o.id), 'Marked not delivered') }])} />
                </View>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', gap: SP.sm, marginTop: SP.md }}>
              {o.phone ? <Btn small kind="soft" icon="📞" title="Call customer" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${o.phone}`)} /> : null}
              {!un ? <Btn small kind="line" title="Can't reach customer" style={{ flex: 1 }} onPress={() => run(`un-${o.id}`, () => api.unreachable(o.id, false), 'The cafe is told: 10 minutes start now')} /> : null}
            </View>
            {!d.arrivedAt && !un ? <Btn small kind="soft" icon="🏠" title="I am at the address" style={{ marginTop: SP.md }} busy={busy === `arr-${o.id}`} onPress={() => run(`arr-${o.id}`, () => api.driverArrived(o.id), 'The customer is told you have arrived')} /> : null}
            {o.prepaid ? <Text style={{ marginTop: SP.md, color: C.ok, fontWeight: '600', textAlign: 'center' }}>Paid online · do not take money</Text> : null}
            <Btn kind="gold" icon={o.paid || o.prepaid ? '✅' : '💵'} title={o.paid || o.prepaid ? 'Delivered' : `At the door: take ${rs(dueOf(o))}`} style={{ marginTop: SP.md }} busy={busy === `done-${o.id}`}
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
  // 9 Dec 2026: Fonepay QR with the amount (Billing > Set-up switch on): { ref, qrPng, expiresAt, status }.
  const [fq, setFq] = useState(null);
  const [fqMsg, setFqMsg] = useState('');
  const openFonepay = async () => {
    setFqMsg('');
    try { const v = await api.driverFonepay(o.id); setFq(v); } catch (e) { setFq(null); if (!(e.data && e.data.code === 'off')) setFqMsg(`${e.message} The printed QR shows instead.`); setQr('fonepay'); }
  };
  useEffect(() => { if (!fq) return undefined; qrBright(true); return () => qrBright(false); }, [Boolean(fq)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!fq || fq.status !== 'waiting') return undefined;
    const t = setInterval(async () => {
      try {
        const v = await api.fonepayStatus(fq.ref);
        if (v.status === 'paid') { clearInterval(t); setFq((x) => ({ ...x, ...v })); setBusy(true); await onDone(o, 'fonepay', fq.ref); setBusy(false); setFq(null); }
        else if (v.status !== 'waiting') setFq((x) => ({ ...x, ...v }));
      } catch (e) { /* try again */ }
    }, 2000);
    return () => clearInterval(t);
  }, [fq && fq.ref, fq && fq.status]); // eslint-disable-line react-hooks/exhaustive-deps
  useKeepAwake();
  useEffect(() => { if (o) api.driverPay().then(setPay).catch(() => setPay({})); else { setQr(null); } }, [o]);
  // Full brightness while a QR shows; the phone's own brightness again when it closes (bright.js).
  useEffect(() => { if (!qr) return undefined; qrBright(true); return () => qrBright(false); }, [qr]);
  const finish = async (method) => { setBusy(true); await onDone(o, method); setBusy(false); setQr(null); };
  if (!o) return null;
  const q = qr && pay ? pay[qr] : null;
  return (
    <>
      <Sheet open={Boolean(o) && !qr} onClose={onClose} title={`Take ${rs(dueOf(o))}`}>
        <Small>How does the customer pay?</Small>
        <Btn icon="💵" title="Cash" sub={o.payment.change ? `bring change for Rs. ${o.payment.change}` : undefined} style={{ marginTop: 12 }} busy={busy} onPress={() => Alert.alert(`Got ${rs(dueOf(o))} in cash?`, 'The order will be marked delivered and paid.', [{ text: 'Not yet', style: 'cancel' }, { text: 'Yes, done', onPress: () => finish('cash') }])} />
        {pay && pay.fonepay ? <Btn kind="dark" icon="▣" title="Fonepay QR" style={{ marginTop: SP.md }} onPress={openFonepay} /> : null}
        {fqMsg ? <Note kind="warn" style={{ marginTop: SP.md }}>{fqMsg}</Note> : null}
        {pay && pay.esewa ? <Btn kind="ok" icon="▣" title="eSewa QR" style={{ marginTop: SP.md }} onPress={() => setQr('esewa')} /> : null}
        {pay && !pay.fonepay && !pay.esewa ? <Note kind="warn" style={{ marginTop: SP.md }}>The cafe has no QR picture on the website yet (Admin › Payment). Cash only for now.</Note> : null}
      </Sheet>
      <Modal visible={Boolean(fq)} animationType="fade" onRequestClose={() => { if (fq && fq.status === 'waiting') api.fonepayCancel(fq.ref).catch(() => {}); setFq(null); }} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: fq && fq.status === 'paid' ? '#1F7A3A' : C.card, paddingTop: inset.top + 10, paddingBottom: inset.bottom + 14, paddingHorizontal: 18 }}>
          {fq && fq.status === 'paid' ? (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
              <Icon e="✓" size={72} color="#fff" />
              <Text style={{ fontSize: 40, fontWeight: '700', color: '#fff' }}>{rs(dueOf(o))}</Text>
              <Text style={{ fontSize: 18, color: '#fff', marginTop: 6 }}>Paid · Fonepay confirmed</Text>
            </View>
          ) : (
            <>
              <Text style={{ textAlign: 'center', fontSize: 20, fontWeight: '700', color: C.ink }}>Fonepay · scan to pay</Text>
              <Text style={{ textAlign: 'center', fontSize: 15, color: C.muted, marginTop: 2 }}>Amount (already in the QR)</Text>
              <Text style={{ textAlign: 'center', fontSize: 40, fontWeight: '700', color: C.ink }}>{rs(dueOf(o))}</Text>
              <View style={{ flex: 1, justifyContent: 'center' }}>{fq && fq.qrPng ? <Image source={{ uri: api.imageUrl(fq.qrPng) }} style={{ width: '100%', height: '100%' }} resizeMode="contain" /> : null}</View>
              <Small style={{ textAlign: 'center', marginBottom: 10, color: fq && fq.status !== 'waiting' ? C.bad : C.muted }}>{!fq || fq.status === 'waiting' ? 'Waiting for the payment. This closes by itself when Fonepay confirms the money: no need to look at the customer\'s phone.' : fq.status === 'mismatch' ? 'Fonepay shows a different amount. Do not leave the order: call the cafe.' : 'This QR did not work (ran out or failed). Go back and make a new one, or take cash.'}</Small>
              <Btn kind="ghost" title="Back" style={{ marginTop: 6 }} onPress={() => { if (fq && fq.status === 'waiting') api.fonepayCancel(fq.ref).catch(() => {}); setFq(null); }} />
            </>
          )}
        </View>
      </Modal>
      <Modal visible={Boolean(q)} animationType="fade" onRequestClose={() => setQr(null)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: C.card, paddingTop: inset.top + 10, paddingBottom: inset.bottom + 14, paddingHorizontal: 18 }}>
          <Text style={{ textAlign: 'center', fontSize: 20, fontWeight: '700', color: C.ink }}>{q ? q.name : ''}{q && q.account ? ` · ${q.account}` : ''}</Text>
          <Text style={{ textAlign: 'center', fontSize: 15, color: C.muted, marginTop: 2 }}>Amount to pay</Text>
          <Text style={{ textAlign: 'center', fontSize: 40, fontWeight: '700', color: C.ink }}>{rs(dueOf(o))}</Text>
          <View style={{ flex: 1, justifyContent: 'center' }}>{q ? <Image source={{ uri: api.imageUrl(q.qr) }} style={{ width: '100%', height: '100%' }} resizeMode="contain" /> : null}</View>
          <Small style={{ textAlign: 'center', marginBottom: 10 }}>The customer scans this. Look at the customer's phone: when it shows the payment was successful, tap the green button.</Small>
          <Btn kind="ok" icon="✅" title="Customer paid: done" busy={busy} onPress={() => finish(qr)} />
          <Btn kind="ghost" title="Back" style={{ marginTop: 6 }} onPress={() => setQr(null)} />
        </View>
      </Modal>
    </>
  );
}

// Full screen, over everything, until location is on and allowed all the time (it cannot be closed by hand).
const WHY = {
  services: ['Location is off on this phone', 'Turn it on so the customer can see you.', 'Turn location on'],
  fg: ['Pick Me Cafe Staff may not use your location', 'Allow it so the customer can see you.', 'Allow location'],
  bg: ['Choose "Allow all the time"', 'Otherwise the customer loses you when the screen goes off. In the settings: Permissions > Location > Allow all the time.', 'Open the settings'],
};
function LocGate({ open, st, moving, onFix }) {
  const inset = useSafeAreaInsets();
  const w = WHY[st.why] || WHY.fg;
  return (
    <Modal visible={Boolean(open)} animationType="fade" onRequestClose={() => {}} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: C.dark, paddingTop: inset.top + 30, paddingBottom: inset.bottom + 20, paddingHorizontal: 24, justifyContent: 'center' }} testID="loc-gate">
        <View style={{ alignItems: 'center' }}><Icon e="📍" size={48} color="#D9BF86" /></View>
        <Text style={{ color: '#fff', fontSize: 24, fontWeight: '700', textAlign: 'center', marginTop: 12 }}>Turn on location so the customer can see you</Text>
        <Text style={{ color: '#D9BF86', fontSize: 16, textAlign: 'center', marginTop: SP.md }}>{w[0]}. {w[1]}</Text>
        {moving ? <Text style={{ color: '#F3B4A8', fontSize: 15, textAlign: 'center', marginTop: SP.md, fontWeight: '600' }}>You are on a delivery: the cafe has been told your location is off.</Text> : <Text style={{ color: '#D9BF86', fontSize: 14, textAlign: 'center', marginTop: SP.md }}>Start ride works once it is on.</Text>}
        <Btn kind="gold" title={w[2]} style={{ marginTop: 26 }} onPress={onFix} testID="loc-fix" />
      </View>
    </Modal>
  );
}

export default function Driver({ openRecord }) {
  const { data, loaded, refresh, session, offline, photo } = useApp();
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const [pull, setPull] = useState(false);
  const [paying, setPaying] = useState(null);
  const [share, setShare] = useState(false);
  const [up, reloadUp] = useComingUp(true); // build of 9 Dec 2026: deliveries booked for later
  const [upOpen, setUpOpen] = useState(false);
  const [loc, setLoc] = useState({ ok: true, why: '' });
  const [gate, setGate] = useState(false);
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
  // Next build: during any delivery the location must be on and allowed all the time. Checked every 10 seconds;
  // off in the middle of a ride: the phone rings and the counter is told (the server also notices when nothing comes).
  const told = useRef(false);
  useEffect(() => {
    if (!hasWork) { setGate(false); told.current = false; return undefined; }
    let live = true;
    const look = async () => {
      const st = await locState();
      if (!live) return;
      setLoc(st);
      setGate(!st.ok);
      if (st.ok) { told.current = false; if (!(await isSharing())) { const why = await startSharing(session.token); if (!why) setShare(true); } }
      else if (moving && !told.current) { told.current = true; ring('Turn your location on', 'The customer cannot see you on the way.', 'alarm').catch(() => {}); api.locationOff(st.why).catch(() => {}); }
    };
    look();
    const t = setInterval(look, 10e3);
    return () => { live = false; clearInterval(t); };
  }, [hasWork, moving, session.token]);
  const run = async (key, fn, ok) => {
    setBusy(key); quiet();
    try { await fn(); LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); if (ok) toast(ok); } catch (e) { toast(e.message, 'bad'); }
    await refresh(); setBusy('');
  };
  const paid = async (o, method, fonepayRef) => { await run(`done-${o.id}`, () => api.driverStep(o.id, 'delivered', method, fonepayRef), method === 'cash' ? 'Delivered. Give the cash to the counter.' : 'Delivered and paid. Well done!'); setPaying(null); };
  const setLeave = (v) => run('leave', () => api.driverLeave(v), v ? 'On leave: customers cannot order delivery' : 'Back on duty: delivery is open');
  const done = data.mine.done || [];
  return (
    <View style={{ flex: 1 }}>
      <Top sub={String(session.name || '').split(' ')[0]} title="Deliveries" right={(
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ alignItems: 'center' }}>
            <Toggle value={!leave} onValueChange={(v) => setLeave(!v)} color={C.ok} />
            <Text style={{ color: leave ? '#E6A79C' : '#A9E0BF', fontSize: 12, marginTop: 2 }}>{leave ? 'On leave' : 'On duty'}</Text>
          </View>
        </View>
      )}>
        <View style={{ flexDirection: 'row', gap: SP.sm, marginTop: SP.lg }}>
          <View style={s.stat}><Text style={s.statN}>{active.length}</Text><Text style={s.statL}>To deliver</Text></View>
          <View style={s.stat}><Text style={s.statN}>{done.length}</Text><Text style={s.statL}>Done today</Text></View>
          <View style={[s.stat, { flex: 1.5 }, data.cash.total > 0 && { backgroundColor: C.amber }]}><Text style={s.statN}>{rs(data.cash.total)}</Text><Text style={[s.statL, data.cash.total > 0 && { color: '#fff' }]}>Cash with me</Text></View>
        </View>
      </Top>
      {offline ? <View style={{ backgroundColor: C.bad, paddingVertical: 6 }}><Text style={{ color: '#fff', fontWeight: '700', textAlign: 'center' }}>No internet</Text></View> : null}
      {up && up.rows.length ? <Press testID="coming-up" onPress={() => setUpOpen(true)} style={{ margin: 16, marginBottom: 0, minHeight: 52, borderRadius: R.card, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, paddingHorizontal: SP.lg, flexDirection: 'row', alignItems: 'center', gap: SP.md }}><Icon e="📅" color={C.goldDark} /><Text style={{ flex: 1, color: C.ink, fontSize: 15, fontWeight: '500' }}>{up.rows.length} {up.rows.length === 1 ? 'delivery' : 'deliveries'} booked for later</Text><Icon e="›" color={C.muted} /></Press> : null}
      <ComingUp open={upOpen} onClose={() => setUpOpen(false)} data={up} reload={reloadUp} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 120 }} refreshControl={<RefreshControl refreshing={pull} onRefresh={async () => { setPull(true); await refresh(); setPull(false); }} colors={[C.gold]} />}>
        {leave ? <Note kind="warn" style={{ marginBottom: 12 }}>You are on leave. Customers cannot choose delivery until you switch back to On duty.</Note> : null}
        {data.state.adminOff ? <Note kind="warn" style={{ marginBottom: 12 }}>The owner has switched delivery off on the website.</Note> : null}
        {returning && !moving ? <Card style={{ backgroundColor: C.blueSoft }}><H2>Riding back to the cafe</H2><Small style={{ marginTop: 4 }}>The counter sees you coming back. It stops by itself when you are there.</Small><Btn small kind="blue" title="I am back at the cafe" style={{ marginTop: SP.md }} onPress={() => run('back', () => api.driverBack(), 'Welcome back')} /></Card> : null}
        {share ? <Note kind="ok" style={{ marginBottom: 12 }}>Your location is shared with the cafe while you have a delivery. The customer sees it only while you ride to them.</Note> : null}
        {data.cash.total > 0 ? <Note kind="warn" style={{ marginBottom: 12 }}>You carry {rs(data.cash.total)} of the cafe's cash. Hand it to the counter: they tap "Cash received".</Note> : null}
        {!loaded ? <><Skeleton height={220} /><Skeleton height={120} /></> : null}
        {loaded && !active.length ? <Empty icon="🛵" title="No delivery right now" text="When an order for delivery comes in, this phone rings and it shows here." /> : null}
        {active.map((o, n) => <Delivery key={o.id} o={o} n={n} run={run} busy={busy} onPay={setPaying} locOk={loc.ok} askLoc={() => setGate(true)} />)}
        {done.length ? <H2 style={{ marginTop: SP.md, marginBottom: 10 }}>Delivered today</H2> : null}
        {done.map((o) => (
          <Card key={o.id} style={{ paddingVertical: SP.md, marginBottom: SP.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}><Text style={{ fontWeight: '500', fontSize: 15, color: C.ink }}>{o.id}</Text><Small>{o.address || ''}{o.delivery && o.delivery.km ? ` · ${o.delivery.km} km` : ''}</Small></View>
              <Text style={{ fontWeight: '600', fontSize: 15, color: C.ink, ...NUM }}>{rs(dueOf(o))}</Text>
            </View>
          </Card>
        ))}
        <Btn kind="line" icon="📒" title="My deliveries, km and cash" style={{ marginTop: 8 }} onPress={openRecord} />
      </ScrollView>
      <PaySheet o={paying} onClose={() => setPaying(null)} onDone={paid} />
      <LocGate open={gate && hasWork} st={loc} moving={moving} onFix={async () => { await fixLoc(loc); const st = await locState(); setLoc(st); setGate(!st.ok); }} />
    </View>
  );
}
const s = themed(() => ({
  id: { color: C.ink, fontWeight: '600', fontSize: 16 },
  total: { color: C.ink, fontWeight: '700', fontSize: 20, ...NUM, textAlign: 'right' },
  where: { flexDirection: 'row', gap: SP.sm, marginTop: SP.md },
  ask: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: SP.lg, marginTop: SP.lg },
  time: { flex: 1, height: 56, backgroundColor: C.goldBtn, borderRadius: R.sm, alignItems: 'center', justifyContent: 'center' },
  timeN: { color: C.onFill, fontSize: 18, lineHeight: 22, fontWeight: '600', ...NUM },
  timeL: { color: C.onFill, fontSize: 12, lineHeight: 15 },
  ride: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.okSoft, borderRadius: R.sm, padding: SP.md },
  rideL: { color: C.ok, fontSize: 13, fontWeight: '500' },
  rideN: { color: C.ok, fontSize: 28, fontWeight: '700', ...NUM },
  wait: { backgroundColor: C.badSoft, borderRadius: R.sm, padding: SP.md, marginTop: SP.md },
  stat: { flex: 1, backgroundColor: 'rgba(255,255,255,0.09)', borderRadius: R.btn, paddingVertical: SP.sm, paddingHorizontal: SP.md },
  statN: { color: '#fff', fontSize: 20, fontWeight: '700', ...NUM },
  statL: { color: '#D9BF86', fontSize: 12 },
}));
