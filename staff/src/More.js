// Everything else: billing and stock, sold out and points, totals, the driver's record, the printer, this phone's
// alerts, updates, logging out.
import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import * as IntentLauncher from 'expo-intent-launcher';
import * as api from './api';
import { useApp } from './store';
import { C, rs, shadow } from './theme';
import { Top, Card, Btn, Rise, Small, P, H2, Note, Press, Sheet, Chip, Bar, Field, Toggle, Avatar, useToast } from './ui';
import { VERSION, ring, registerForPush, TONES, getTone, setTone, playTone, getLoud, setLoud } from './notify';
import { vibeOn, setVibe } from './press';
import * as printer from './printer';
import { checkUpdate, sweep, hold } from './update';

const np = (ms) => new Date(ms + 345 * 60e3).toISOString().slice(0, 10);

function Tile({ icon, title, sub, onPress, color = C.gold, n }) {
  return (
    <Rise delay={n * 45} style={{ width: '48%' }}>
      <Press onPress={onPress} scale={0.95} style={s.tile}>
        <View style={[s.tileIcon, { backgroundColor: color }]}><Text style={{ fontSize: 22 }}>{icon}</Text></View>
        <Text style={s.tileT}>{title}</Text>
        <Text style={s.tileS} numberOfLines={2}>{sub}</Text>
      </Press>
    </Rise>
  );
}
// Bills between two days: total, cash apart from online, day by day.
export function Totals({ open, onClose }) {
  const [range, setRange] = useState('today');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [t, setT] = useState(null);
  const [err, setErr] = useState('');
  const load = async (r, a, b) => {
    const today = np(Date.now());
    const f = r === 'today' ? today : r === 'week' ? np(Date.now() - 6 * 86400e3) : r === 'month' ? `${today.slice(0, 8)}01` : a;
    const e = r === 'custom' ? b : today;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f || '') || !/^\d{4}-\d{2}-\d{2}$/.test(e || '')) return setErr('Type both days like 2026-11-28.');
    setErr('');
    try { setT(await api.billsSummary(f, e)); } catch (x) { setErr(x.message); }
  };
  useEffect(() => { if (open) load(range, from, to); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (r) => { setRange(r); if (r !== 'custom') load(r); };
  const max = t ? Math.max(1, ...t.days.map((d) => d.total)) : 1;
  return (
    <Sheet open={open} onClose={onClose} title="Bill totals" tall>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
        <Chip text="Today" on={range === 'today'} onPress={() => pick('today')} />
        <Chip text="7 days" on={range === 'week'} onPress={() => pick('week')} />
        <Chip text="This month" on={range === 'month'} onPress={() => pick('month')} />
        <Chip text="Dates" on={range === 'custom'} onPress={() => pick('custom')} />
      </ScrollView>
      {range === 'custom' ? (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <Field label="From (year-month-day)" value={from} onChangeText={setFrom} placeholder="2026-11-01" style={{ flex: 1 }} maxLength={10} />
          <Field label="To" value={to} onChangeText={setTo} placeholder="2026-11-28" style={{ flex: 1 }} maxLength={10} />
          <Btn title="Show" style={{ marginBottom: 12 }} onPress={() => load('custom', from, to)} />
        </View>
      ) : null}
      {err ? <Note kind="bad" style={{ marginBottom: 12 }}>{err}</Note> : null}
      {t ? (
        <>
          <Card style={{ backgroundColor: C.dark }}>
            <Text style={{ color: '#D9BF86', fontWeight: '700' }}>{t.from === t.to ? t.from : `${t.from} to ${t.to}`} · {t.sum.count} bills</Text>
            <Text style={{ color: '#fff', fontSize: 34, fontWeight: '800', marginTop: 2 }}>{rs(t.sum.total)}</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <View style={s.split}><Text style={s.splitL}>💵 CASH</Text><Text style={s.splitN}>{rs(t.sum.cash)}</Text></View>
              <View style={s.split}><Text style={s.splitL}>📱 ONLINE</Text><Text style={s.splitN}>{rs(t.sum.online)}</Text></View>
            </View>
            {t.sum.total > 0 ? <View style={{ marginTop: 12 }}><Bar value={t.sum.cash / t.sum.total} color="#7FD4A0" track="#6E8FD8" height={8} /></View> : null}
          </Card>
          {Object.entries(t.sum.byPayment).length ? <Card>{Object.entries(t.sum.byPayment).map(([k, v]) => <View key={k} style={s.rowLine}><P style={{ flex: 1 }}>{k}</P><P style={{ fontWeight: '700' }}>{rs(v)}</P></View>)}{t.sum.discount ? <View style={s.rowLine}><P style={{ flex: 1, color: C.muted }}>Discounts given</P><P>{rs(t.sum.discount)}</P></View> : null}{t.sum.cancelled ? <View style={s.rowLine}><P style={{ flex: 1, color: C.muted }}>Cancelled bills</P><P>{t.sum.cancelled}</P></View> : null}</Card> : null}
          {t.days.length > 1 ? <Card><H2 style={{ marginBottom: 8 }}>Day by day</H2>{t.days.map((d) => (
            <View key={d.day} style={{ marginBottom: 10 }}>
              <View style={{ flexDirection: 'row' }}><P style={{ flex: 1 }}>{d.day} · {d.count} bills</P><P style={{ fontWeight: '700' }}>{rs(d.total)}</P></View>
              <Bar value={d.total / max} height={5} />
              <Small>Cash {rs(d.cash)} · Online {rs(d.online)}</Small>
            </View>
          ))}</Card> : null}
          {!t.sum.count ? <Small>No bills in these days.</Small> : null}
        </>
      ) : null}
    </Sheet>
  );
}
// The driver's deliveries, km and cash (for his pay).
export function Record({ open, onClose }) {
  const [r, setR] = useState(null);
  const [month, setMonth] = useState(0);
  useEffect(() => {
    if (!open) return;
    const d = new Date(Date.now() + 345 * 60e3);
    d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - month);
    const from = d.toISOString().slice(0, 10);
    const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
    setR(null);
    api.driverRecord(from, end).then(setR).catch(() => setR({ sum: { count: 0, km: 0, cash: 0, online: 0, notDelivered: 0 }, days: [], from, to: end }));
  }, [open, month]);
  return (
    <Sheet open={open} onClose={onClose} title="Deliveries record" tall>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
        <Chip text="This month" on={month === 0} onPress={() => setMonth(0)} />
        <Chip text="Last month" on={month === 1} onPress={() => setMonth(1)} />
        <Chip text="2 months ago" on={month === 2} onPress={() => setMonth(2)} />
      </ScrollView>
      {r ? (
        <>
          <Card style={{ backgroundColor: C.dark }}>
            <Text style={{ color: '#D9BF86', fontWeight: '700' }}>{r.from} to {r.to}</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <View style={s.split}><Text style={s.splitL}>DELIVERIES</Text><Text style={s.splitN}>{r.sum.count}</Text></View>
              <View style={s.split}><Text style={s.splitL}>KM</Text><Text style={s.splitN}>{r.sum.km}</Text></View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <View style={s.split}><Text style={s.splitL}>CASH HANDLED</Text><Text style={s.splitN}>{rs(r.sum.cash)}</Text></View>
              <View style={s.split}><Text style={s.splitL}>NOT DELIVERED</Text><Text style={s.splitN}>{r.sum.notDelivered}</Text></View>
            </View>
          </Card>
          {r.days.map((d) => <Card key={d.day} style={{ paddingVertical: 12 }}><View style={{ flexDirection: 'row' }}><P style={{ flex: 1, fontWeight: '700' }}>{d.day}</P><P>{d.count} deliveries · {d.km} km</P></View><Small>Cash {rs(d.cash)}{d.online ? ` · QR ${rs(d.online)}` : ''}{d.notDelivered ? ` · ${d.notDelivered} not delivered` : ''}</Small></Card>)}
          {!r.days.length ? <Small>No deliveries in this month.</Small> : null}
        </>
      ) : <Small>Loading…</Small>}
    </Sheet>
  );
}

export default function More({ openWeb, openTotals, openRecord, openUpdate, update, auto, openOwner }) {
  const { session, logout, working, setWorking, pushProblem, data, refresh, photo, setPhoto } = useApp();
  const [sum, setSum] = useState(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const toast = useToast();
  const [vibe, setV] = useState(vibeOn());
  const [tone, setToneState] = useState(getTone());
  const chooseTone = async (id) => { setToneState(id); await setTone(id); playTone(id); };
  const [loud, setLoudState] = useState(getLoud());
  const [saved, setSaved] = useState(null);
  const upd = update;
  const [push, setPush] = useState(pushProblem);
  const [bye, setBye] = useState(false); // "Log out?" is asked first: a wrong tap would silence the cafe phone
  const driver = session.role === 'driver';
  const owner = session.role === 'admin';
  useEffect(() => { printer.savedPrinter().then(setSaved); }, []);
  useEffect(() => { setPush(pushProblem); }, [pushProblem]);
  const look = async () => { const v = await checkUpdate(); if (v) openUpdate(); else toast(Platform.OS === 'ios' ? 'On an iPhone the app updates from the App Store or TestFlight' : 'This is the newest version'); };
  const clean = async () => { const n = await sweep(upd ? upd.build : 0); toast(n > 50000 ? `Cleared ${(n / 1048576).toFixed(1)} MB of old files` : 'Nothing old to clear'); };
  const battery = () => IntentLauncher.startActivityAsync('android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', { data: 'package:np.com.pickmecafe.staff' }).catch(() => IntentLauncher.startActivityAsync('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch(() => Linking.openSettings()));
  const leaveOf = (d) => api.driverLeave(!d.leave, d.id).then(() => { toast(d.leave ? `${d.name} is back on duty` : `${d.name} set on leave`); refresh(); }).catch((e) => toast(e.message, 'bad'));
  const choosePhoto = async () => {
    try {
      hold(5 * 60e3); // the app leaves the screen for the photo picker: no update just then
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 });
      if (r.canceled || !r.assets || !r.assets[0]) return;
      setPhotoBusy(true);
      setPhoto(await api.uploadPhoto(r.assets[0].uri, r.assets[0].mimeType || 'image/jpeg'));
      toast('Profile picture saved');
    } catch (e) { toast(e.message || 'The photo could not be saved', 'bad'); }
    setPhotoBusy(false);
  };
  const showSum = async () => { setSum('Loading…'); try { setSum(await api.summaryText()); } catch (e) { setSum('Could not load the summary. Check the internet.'); } };
  let n = 0;
  return (
    <View style={{ flex: 1 }}>
      <Top sub={owner ? 'Owner' : driver ? 'Delivery driver' : 'Counter staff'} title={session.name || 'Pick Me Cafe'} right={(
        <Press onPress={choosePhoto} scale={0.92} style={{ alignItems: 'center' }}>
          <Avatar uri={photo ? api.imageUrl(photo) : ''} name={session.name} size={62} ring />
          <Text style={{ color: '#D9BF86', fontSize: 11, fontWeight: '700', marginTop: 4 }}>{photoBusy ? 'Saving…' : photo ? 'Change photo' : 'Add photo'}</Text>
        </Press>
      )} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        {owner && openOwner ? (
          <Rise><Press testID="owner-dash" onPress={openOwner} scale={0.98} style={{ backgroundColor: C.dark, borderRadius: 22, padding: 16, marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 14, ...shadow }}>
            <Text style={{ fontSize: 30 }}>👑</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 18 }}>Owner dashboard</Text>
              <Text style={{ color: '#D9BF86', fontSize: 13, marginTop: 2 }}>Menu and prices, reports, cash, staff, backups</Text>
            </View>
            <Text style={{ color: '#D9BF86', fontSize: 24, fontWeight: '700' }}>›</Text>
          </Press></Rise>
        ) : null}
        {upd ? (
          <Rise><Card style={{ backgroundColor: C.blueSoft }}>
            <H2>⬆️ {upd.test ? 'Test version' : 'Version'} {upd.version || `1.${upd.build}`} {auto ? 'is coming' : 'is ready'}</H2>
            {upd.test ? <Small style={{ marginBottom: 4 }}>This phone is a test phone: it gets a new version before the others. Tell the owner what is wrong.</Small> : null}
            {(upd.notes || []).slice(0, 4).map((x) => <Small key={x}>• {x}</Small>)}
            {auto ? <Small style={{ marginTop: 6 }}>It installs by itself when nothing is open on this phone. Nothing to tap.</Small> : null}
            <Btn kind="blue" title="Update now" style={{ marginTop: 12 }} onPress={openUpdate} />
          </Card></Rise>
        ) : null}
        {!driver ? (
          <View style={s.grid}>
            <Tile n={n++} icon="📊" title="Totals" sub="Day, week or any dates · cash and online" color="#2D6CDF" onPress={openTotals} />
            <Tile n={n++} icon="💵" title="Cash" sub="Morning and evening count, deposit, cash to the owner" color="#D98A1B" onPress={() => openWeb('/bill#cash', 'Cash')} />
            <Tile n={n++} icon="🧾" title="Bills" sub="Today's bills, print one again, the day's report" onPress={() => openWeb('/bill#bills', 'Bills')} />
            <Tile n={n++} icon="📋" title="Today's summary" sub="Sales, cancellations, discounts, stock" color="#4A3220" onPress={showSum} />
            <Tile n={n++} icon="📦" title="Stock" sub="Cakes, pastries, ramen: what is left" color="#2F8F5B" onPress={() => openWeb('/bill#stock', 'Stock')} />
            <Tile n={n++} icon="🚫" title="Sold out · points" sub="Sold out today, points lookup" color="#C2412D" onPress={() => openWeb('/counter', 'Counter tools')} />
            <Tile n={n++} icon="🛵" title="Driver record" sub="Deliveries, km and cash" color="#7A4FD0" onPress={openRecord} />
            {owner ? <Tile n={n++} icon="🌐" title="Website admin" sub="The whole admin, with the design editor" color="#2B2118" onPress={() => openWeb('/admin', 'Admin')} /> : <Tile n={n++} icon="🌐" title="Website" sub="See what customers see" color="#2B2118" onPress={() => Linking.openURL(api.BASE)} />}
          </View>
        ) : null}
        {!driver && (data.state.drivers || []).length ? (
          <Card>
            <H2>Delivery</H2>
            <Small style={{ marginTop: 2 }}>{data.state.adminOff ? 'Switched off on the website (Admin › Delivery area and drivers).' : data.state.deliveryOff ? 'Closed for customers: the driver is on leave.' : 'Open for customers.'}</Small>
            {data.state.drivers.map((d) => (
              <View key={d.id} style={s.setRow}><View style={{ flex: 1 }}><P style={{ fontWeight: '700' }}>{d.name}</P><Small>{d.leave ? 'On leave' : 'On duty'}</Small></View><Toggle value={!d.leave} onValueChange={() => leaveOf(d)} color={C.ok} /></View>
            ))}
          </Card>
        ) : null}
        <Card>
          <H2>This phone</H2>
          {!driver ? <View style={s.setRow}><View style={{ flex: 1 }}><P style={{ fontWeight: '700' }}>Working at the cafe</P><Small>Off = this phone does not ring for orders</Small></View><Toggle value={working} onValueChange={setWorking} /></View> : null}
          <View style={s.setRow}><View style={{ flex: 1 }}><P style={{ fontWeight: '700' }}>Vibration</P></View><Toggle value={vibe} onValueChange={(v) => { setVibe(v); setV(v); }} /></View>
          <View style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
            <P style={{ fontWeight: '700' }}>Ringtone for orders</P>
            <Small>Tap one to hear it. It is this phone's ring for new orders, deliveries and table calls.</Small>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              {TONES.map((t) => <Chip key={t.id} text={`${tone === t.id ? '✓ ' : '♪ '}${t.name}`} on={tone === t.id} onPress={() => chooseTone(t.id)} />)}
            </View>
          </View>
          {Platform.OS === 'android' ? <View style={s.setRow}><View style={{ flex: 1 }}><P style={{ fontWeight: '700' }}>Ring on silent too</P><Small>{loud ? 'On: orders ring on the ALARM volume, even when the phone is on silent or vibrate. No sound? Turn the alarm volume up.' : 'Off: orders ring like any other app, on the notification volume.'}</Small></View><Toggle value={loud} onValueChange={async (v) => { setLoudState(v); await setLoud(v); playTone(tone); }} /></View> : null}
          {push ? <Note kind="warn" style={{ marginTop: 10 }}>Alerts with the app closed are not working on this phone yet: {push} The phone still rings while the app is open.</Note> : <Note kind="ok" style={{ marginTop: 10 }}>Alerts are set up on this phone.</Note>}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <Btn small kind="soft" title="Test the ring" style={{ flex: 1 }} onPress={() => ring('Test: new order', 'This is how a new order sounds.')} />
            <Btn small kind="soft" title="Set up again" style={{ flex: 1 }} onPress={async () => { const p = await registerForPush(); setPush(p); toast(p ? 'Still not working' : 'Alerts are set up', p ? 'bad' : 'ok'); }} />
          </View>
          {Platform.OS === 'android' ? <Btn small kind="line" title="Let the app run in the background (battery)" style={{ marginTop: 8 }} onPress={battery} /> : null}
          {Platform.OS === 'android' ? <Small style={{ marginTop: 6 }}>Choose "Allow" so Android does not put the app to sleep and miss an order.</Small> : null}
          {Platform.OS === 'ios' ? <Small style={{ marginTop: 6 }}>On an iPhone, orders ring on the ringer volume: keep the switch on the side of the phone off silent, and allow notifications with sound for this app.</Small> : null}
        </Card>
        {!driver ? (
          <Card>
            <H2>Receipt printer</H2>
            <Small style={{ marginTop: 2 }}>{Platform.OS === 'ios' ? 'An iPhone cannot print on the receipt printer (Apple gives apps no classic Bluetooth). Make the bill here, then print it from an Android phone (Bills, the bill, Print) or send it by WhatsApp.' : saved ? `Chosen: ${saved.name}` : 'Not chosen yet. Open Billing and print a bill: the app asks which printer.'}</Small>
            {saved ? <Btn small kind="line" title="Forget this printer" style={{ marginTop: 10 }} onPress={async () => { await printer.forgetPrinter(); setSaved(null); toast('Printer forgotten'); }} /> : null}
          </Card>
        ) : null}
        <Card>
          <H2>App</H2>
          <P style={{ marginTop: 2, fontWeight: '700' }}>Pick Me Cafe Staff · version {VERSION}</P>
          {Platform.OS === 'android' ? <Small style={{ marginTop: 4 }}>{auto ? 'Updates install by themselves on this phone.' : 'This phone asks for one tap on Install for each update.'} Old update files are cleared by themselves.</Small> : null}
          {Platform.OS === 'ios' ? <Small style={{ marginTop: 4 }}>On an iPhone, new versions come from the App Store (or TestFlight). Switch on automatic app updates in the iPhone's Settings › App Store.</Small> : <Btn small kind="soft" title="Check for an update" style={{ marginTop: 10 }} onPress={look} />}
          {Platform.OS === 'android' ? <Btn small kind="line" title="Clear old files now" style={{ marginTop: 8 }} onPress={clean} /> : null}
          <Btn small kind="line" title="Log out" style={{ marginTop: 8 }} onPress={() => setBye(true)} />
        </Card>
      </ScrollView>
      <Sheet open={bye} onClose={() => setBye(false)} title="Log out of this phone?">
        <Small style={{ marginBottom: 14 }}>{driver ? 'Deliveries will not ring on this phone until you log in again.' : 'Orders will not ring on this phone until someone logs in again with a login ID and password.'}</Small>
        <Btn kind="danger" title="Log out" onPress={() => { setBye(false); logout(); }} />
        <Btn kind="ghost" title="Stay logged in" style={{ marginTop: 6 }} onPress={() => setBye(false)} />
      </Sheet>
      <Sheet open={sum !== null} onClose={() => setSum(null)} title="Today's summary" tall>
        <Text style={{ color: C.ink, fontSize: 14, lineHeight: 21 }} selectable>{sum}</Text>
      </Sheet>
    </View>
  );
}
const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12, marginBottom: 14 },
  tile: { backgroundColor: '#fff', borderRadius: 22, padding: 16, minHeight: 132, ...shadow },
  tileIcon: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  tileT: { color: C.ink, fontWeight: '800', fontSize: 16 },
  tileS: { color: C.muted, fontSize: 12, marginTop: 2, lineHeight: 16 },
  setRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line },
  split: { flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 14, padding: 12 },
  splitL: { color: '#D9BF86', fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  splitN: { color: '#fff', fontSize: 20, fontWeight: '800', marginTop: 2 },
  rowLine: { flexDirection: 'row', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: C.line },
});
