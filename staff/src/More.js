// Everything else: billing and stock, sold out and points, totals, the driver's record, the printer, this phone's
// alerts, updates, logging out.
import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import * as IntentLauncher from 'expo-intent-launcher';
import * as api from './api';
import { useApp } from './store';
import { C, rs, shadow, themed } from './theme';
import { Top, Card, Btn, Rise, Small, P, H2, Note, Press, Sheet, Chip, Bar, Field, Toggle, Avatar, useToast } from './ui';
import { VERSION } from './notify';
import { hold } from './update';
import Settings from './Settings';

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

// Version 2.0 (owner, 1 Dec 2026): More is a short page of rows. Bills, cash, stock and the summary live in Billing;
// everything about this phone is in Settings. Arpana's own phone shows her name and her dashboard.
export default function More({ openWeb, openRecord, openUpdate, update, auto, openOwner }) {
  const { session, logout, data, refresh, photo, setPhoto } = useApp();
  const [photoBusy, setPhotoBusy] = useState(false);
  const [settings, setSettings] = useState(false);
  const [bye, setBye] = useState(false); // "Log out?" is asked first: a wrong tap would silence the cafe phone
  const toast = useToast();
  const upd = update;
  const driver = session.role === 'driver';
  const owner = session.role === 'admin';
  const name = owner && !session.second ? 'Arpana' : session.name || 'Pick Me Cafe';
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
  const Row = ({ icon, title, sub, onPress, last, testID }) => (
    <Press testID={testID} onPress={onPress} style={[s.row, last && { borderBottomWidth: 0 }]} scale={0.98}>
      <Text style={s.rowI}>{icon}</Text>
      <P style={{ flex: 1, fontWeight: '700' }}>{title}</P>
      {sub ? <Small>{sub}</Small> : null}
      <Text style={s.chev}>›</Text>
    </Press>
  );
  const tools = [
    ...(!driver ? [['🚫', 'Sold out today', () => openWeb('/counter#soldout', 'Sold out today')], ['⭐', 'Points lookup', () => openWeb('/counter#points', 'Points lookup')]] : []),
    ['🛵', driver ? 'My deliveries record' : 'Driver record', openRecord],
    ...(!driver && !owner ? [['🌐', 'The website', () => Linking.openURL(api.BASE)]] : []),
  ];
  return (
    <View style={{ flex: 1 }}>
      <Top sub={owner ? 'Owner' : driver ? 'Delivery driver' : 'Counter staff'} title={name} right={(
        <Press onPress={choosePhoto} scale={0.92} style={{ alignItems: 'center' }}>
          <Avatar uri={photo ? api.imageUrl(photo) : ''} name={name} size={56} ring />
          <Text style={{ color: '#D9BF86', fontSize: 11, fontWeight: '700', marginTop: 4 }}>{photoBusy ? 'Saving…' : 'Change photo'}</Text>
        </Press>
      )} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        {owner && openOwner ? (
          <Rise><Press testID="owner-dash" onPress={openOwner} scale={0.98} style={s.dash}>
            <Text style={{ fontSize: 24 }}>👑</Text>
            <Text style={{ flex: 1, color: '#fff', fontWeight: '800', fontSize: 17 }}>{session.second ? 'Owner dashboard' : "Arpana's dashboard"}</Text>
            <Text style={{ color: '#D9BF86', fontSize: 22, fontWeight: '700' }}>›</Text>
          </Press></Rise>
        ) : null}
        {upd ? (
          <Press onPress={openUpdate} style={[s.card, { backgroundColor: C.blueSoft, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
            <Text style={{ fontSize: 20 }}>⬆️</Text>
            <P style={{ flex: 1, fontWeight: '700' }}>{upd.test ? 'Test version' : 'Version'} {upd.version || upd.build} {auto ? 'is coming' : 'is ready'}</P>
            <Text style={s.chev}>›</Text>
          </Press>
        ) : null}
        <Text style={s.group}>Tools</Text>
        <View style={s.card}>{tools.map(([i, t, f], n) => <Row key={t} icon={i} title={t} onPress={f} last={n === tools.length - 1} />)}</View>
        {!driver && (data.state.drivers || []).length ? (
          <>
            <Text style={s.group}>Delivery</Text>
            <View style={s.card}>
              {owner ? <View style={s.row}><Text style={s.rowI}>🛵</Text><P style={{ flex: 1, fontWeight: '700' }}>Open for customers</P><Small>{data.state.adminOff ? 'off on the website' : data.state.deliveryOff ? 'closed' : 'open'}</Small></View> : null}
              {data.state.drivers.map((d, n) => (
                <View key={d.id} style={[s.row, n === data.state.drivers.length - 1 && { borderBottomWidth: 0 }]}><Text style={s.rowI}>👤</Text><View style={{ flex: 1 }}><P style={{ fontWeight: '700' }}>{d.name}</P><Small>{d.leave ? 'On leave' : 'On duty'}</Small></View><Toggle value={!d.leave} onValueChange={() => leaveOf(d)} color={C.ok} /></View>
              ))}
            </View>
          </>
        ) : null}
        <Text style={s.group}>This phone</Text>
        <View style={s.card}><Row testID="settings" icon="⚙️" title="Settings" sub="ring, alerts, screen, printing" onPress={() => setSettings(true)} last /></View>
        <Press testID="logout" onPress={() => setBye(true)} style={{ alignSelf: 'center', padding: 14, marginTop: 6 }}><Text style={{ color: C.bad, fontWeight: '700', fontSize: 15 }}>Log out</Text></Press>
        <Small style={{ textAlign: 'center' }}>Pick Me Cafe Staff · version {VERSION}</Small>
      </ScrollView>
      <Settings open={settings} onClose={() => setSettings(false)} update={upd} openUpdate={() => { setSettings(false); openUpdate(); }} auto={auto} />
      <Sheet open={bye} onClose={() => setBye(false)} title="Log out of this phone?">
        <Small style={{ marginBottom: 14 }}>{driver ? 'Deliveries will not ring on this phone until you log in again.' : 'Orders will not ring on this phone until someone logs in again with a login ID and password.'}</Small>
        <Btn kind="danger" title="Log out" onPress={() => { setBye(false); logout(); }} />
        <Btn kind="ghost" title="Stay logged in" style={{ marginTop: 6 }} onPress={() => setBye(false)} />
      </Sheet>
    </View>
  );
}
const s = themed(() => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12, marginBottom: 14 },
  tile: { backgroundColor: C.card, borderRadius: 22, padding: 16, minHeight: 132, ...shadow },
  tileIcon: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  tileT: { color: C.ink, fontWeight: '800', fontSize: 16 },
  tileS: { color: C.muted, fontSize: 12, marginTop: 2, lineHeight: 16 },
  setRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line },
  split: { flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 14, padding: 12 },
  splitL: { color: '#D9BF86', fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  splitN: { color: '#fff', fontSize: 20, fontWeight: '800', marginTop: 2 },
  rowLine: { flexDirection: 'row', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: C.line },
  group: { color: C.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 6, marginLeft: 4, marginTop: 4 },
  card: { backgroundColor: C.card, borderRadius: 18, paddingHorizontal: 14, borderWidth: 1, borderColor: C.line, marginBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line },
  rowI: { fontSize: 18, width: 26, textAlign: 'center' },
  chev: { color: C.muted, fontSize: 20, fontWeight: '700' },
  dash: { backgroundColor: C.dark, borderRadius: 18, padding: 16, marginBottom: 14, flexDirection: 'row', alignItems: 'center', gap: 12, ...shadow },
}));
