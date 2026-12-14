import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, StyleSheet, Modal, Image, ScrollView, Linking, AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable } from './press';
import { C, SERIF } from './theme';
import { useApp } from './store';
import { imageUrl, fonepayStatus, fonepayAgain, fonepayInstead } from './api';
import { rs } from './logic';
import { Button, Small, Body } from './ui';
import { useFrame } from './frame';
import { CAN } from './native';

/* Fonepay checkout (9 Dec 2026). The order waits on the server until Fonepay itself confirms the money; this screen
 * shows the QR with the amount already in it, the bank apps (a tap opens the bank app with the payment filled in), a
 * 10-minute clock, and asks the server every 3 s (and at once when the app comes back from the bank app). Paid ->
 * the order joins the Orders tab and the cart is emptied. The pending payment is kept on the phone (pm.fp), so a
 * phone that closed the app while paying picks it up on the next start. JavaScript only (no new native code). */
const KEY = 'pm.fp';
const BANKS = require('./fonepay-banks.json');
const ESEWA_PKG = BANKS.esewa;
// code -> { pkg, scheme } of the bank apps this app declares (it may ask the phone only about these).
const KNOWN = Object.fromEntries(BANKS.banks.map(([code, pkg, scheme]) => [code, { pkg, scheme: scheme.toLowerCase() }]));
const schemeOf = (b) => String((b && b.scheme) || '').split(':')[0].toLowerCase();
// Owner, 9 Dec 2026 23:31: "list only the apps on my phone". Declared banks are asked about; any other bank stays listed.
async function installedOnly(list) {
  if (Platform.OS === 'web') return list;
  const out = await Promise.all(list.map(async (b) => {
    const k = KNOWN[b.code];
    if (!k || k.scheme !== schemeOf(b)) return b;
    try { return (await Linking.canOpenURL(`${schemeOf(b)}://payment`)) ? b : null; } catch (e) { return b; }
  }));
  return out.filter(Boolean);
}
let showIt = null; // set by <FonepayPay/>
export async function startFonepay(pend) {
  try { await AsyncStorage.setItem(KEY, JSON.stringify(pend)); } catch (e) { /* storage full */ }
  if (showIt) showIt(pend);
}
const left = (exp) => { const ms = Date.parse(exp || 0) - Date.now(); if (!(ms > 0)) return '0:00'; const t = Math.ceil(ms / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const bankLink = (b, qr) => { const base = String((b && b.scheme) || '').replace(/\/+$/, ''); return /^[a-z][a-z0-9+.-]*:\/\//i.test(base) && qr ? `${base}/?qrPayload=${encodeURIComponent(qr)}` : ''; };

export default function FonepayPay({ onPlaced }) {
  const { addOrder, clearCart, content } = useApp();
  // eSewa is offered only while Admin > Payment > Accept eSewa is on (owner 10 Dec 2026: hidden for now).
  const esewaOn = Boolean(content && content.payment && content.payment.esewa && content.payment.esewa.enabled !== false);
  const [pend, setPend] = useState(null);
  const [v, setV] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [find, setFind] = useState('');
  const [choose, setChoose] = useState(true); // owner 9 Dec 23:20: the app chooser opens first, as soon as the QR is ready
  const [esewa, setEsewa] = useState(false);
  const [saved, setSaved] = useState(''); // eSewa: QR saved to the photos ('yes' | 'no' | '')
  const [mine, setMine] = useState(null); // the bank apps on this phone (null = still checking)
  const [, tick] = useState(0);
  const live = useRef(null);
  live.current = pend;
  const { width, height } = useFrame();

  const drop = () => AsyncStorage.removeItem(KEY).catch(() => {});
  const finish = useCallback((p, paid) => {
    drop();
    addOrder({ ...p.order, status: 'pending', ...(paid ? { paid: true, fonepay: true } : {}) });
    clearCart();
    setPend(null); setV(null); setMsg('');
    if (onPlaced) onPlaced(p.id);
  }, [addOrder, clearCart, onPlaced]);

  const poll = useCallback(async () => {
    const p = live.current; if (!p) return;
    try {
      const r = await fonepayStatus(p.ref, p.key);
      setV((x) => ({ ...(x || {}), ...r }));
      if (r.status === 'paid' && r.committed) finish(p, true);
    } catch (e) { if (e.status === 404) { drop(); setPend(null); } }
  }, [finish]);

  // Shown from Checkout, and picked up again after the app was closed.
  useEffect(() => {
    showIt = (p) => { setChoose(true); setEsewa(false); setSaved(''); setPend(p); setV({ status: 'waiting', expiresAt: p.expiresAt, qrPng: p.qrPng }); setMsg(''); };
    AsyncStorage.getItem(KEY).then(async (raw) => {
      const p = raw ? JSON.parse(raw) : null;
      if (!p || !p.ref) return;
      try {
        const r = await fonepayStatus(p.ref, p.key);
        if (r.status === 'paid' && r.committed) { finish(p, true); return; }
        if (r.committed) { drop(); return; }
        if (['waiting', 'expired', 'failed', 'cancelled'].includes(r.status) && Date.now() - Date.parse(p.at || 0) < 60 * 60e3) { setPend(p); setV(r); } else drop();
      } catch (e) { /* offline: next start */ }
    }).catch(() => {});
    return () => { showIt = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let live = true;
    if (pend && pend.banks) installedOnly(pend.banks).then((l) => { if (live) setMine(l); }).catch(() => {});
    return () => { live = false; };
  }, [pend && pend.ref]); // eslint-disable-line react-hooks/exhaustive-deps
  // 13 Dec 2026 (owner): one bank app on the phone (and eSewa off) -> it opens at once; none -> the QR straight away.
  const autoFor = useRef('');
  useEffect(() => {
    if (!pend || mine == null || Platform.OS === 'web' || autoFor.current === pend.ref) return;
    const list = mine.filter((b) => bankLink(b, pend.qr));
    if (esewaOn) return;
    autoFor.current = pend.ref;
    if (list.length === 1) openBank(list[0]);
    else if (!list.length) setChoose(false);
  }, [mine, pend && pend.ref]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!pend) return undefined;
    let n = 0;
    const t = setInterval(() => { tick((k) => k + 1); n += 1; if (n % 3 === 0) poll(); }, 1000);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') poll(); });
    return () => { clearInterval(t); sub.remove(); };
  }, [pend, poll]);

  if (!pend) return null;
  const st = (v && v.status) || 'waiting';
  const over = ['expired', 'failed', 'cancelled'].includes(st);
  const banks = (mine || pend.banks || []).filter((b) => bankLink(b, pend.qr));
  const insteadText = pend.type === 'delivery' ? 'Pay the rider at the door instead' : pend.type === 'pickup' ? 'Pay at pickup instead' : 'Pay at the counter instead';
  const size = Math.min(width - 80, height * 0.38, 300);

  const again = async () => {
    setBusy(true); setMsg('');
    try {
      const r = await fonepayAgain(pend.ref, pend.key);
      const p = { ...pend, ref: r.ref, expiresAt: r.expiresAt, qrPng: r.qrPng, qr: r.qr || pend.qr, banks: r.banks && r.banks.length ? r.banks : pend.banks, at: new Date().toISOString() };
      await AsyncStorage.setItem(KEY, JSON.stringify(p)).catch(() => {});
      setPend(p); setV(r); setChoose(true); setEsewa(false);
    } catch (e) { setMsg(e.message); }
    setBusy(false);
  };
  const instead = async () => {
    setBusy(true); setMsg('');
    try { const r = await fonepayInstead(pend.ref, pend.key); finish(pend, r.status === 'paid'); } catch (e) { setMsg(e.message); }
    setBusy(false);
  };
  // Android: open the bank app by its package (Fonepay asks for it); not installed -> its Play Store page.
  const store = (pkg) => Linking.openURL(`https://play.google.com/store/apps/details?id=${pkg}`).catch(() => {});
  const openBank = async (b) => {
    const url = bankLink(b, pend.qr);
    setMsg('');
    const pkg = (KNOWN[b.code] && KNOWN[b.code].pkg) || (b.pkg && !/\.activities\./.test(b.pkg) ? b.pkg : '');
    if (Platform.OS === 'android' && pkg) {
      try { await require('expo-intent-launcher').startActivityAsync('android.intent.action.VIEW', { data: url, packageName: pkg }); return; } catch (e) { /* not installed, or no package match */ } // eslint-disable-line global-require
      try { await Linking.openURL(url); return; } catch (e) { store(pkg); return; }
    }
    Linking.openURL(url).catch(() => setMsg(`${b.name} did not open. Is its app on this phone? You can also take a screenshot of the QR and scan it from your gallery.`));
  };
  // eSewa pays Fonepay QR by scanning it: take a screenshot first, then eSewa opens (Android) or the customer opens it.
  // 13 Dec 2026 (owner): the QR is saved in the phone's photos by itself, so eSewa's Scan > gallery finds it at once.
  const saveQr = async () => {
    if (!CAN.saveQr || !v || !v.qrPng) return false; // the store app 2.1.0: the screenshot steps instead
    try {
      const ML = require('expo-media-library'); // eslint-disable-line global-require
      const perm = await ML.requestPermissionsAsync(true, ['photo']);
      if (!perm.granted) { setSaved('no'); return false; }
      const FS = require('expo-file-system/legacy'); // eslint-disable-line global-require
      const to = `${FS.cacheDirectory}pickme-pay-${pend.ref}.png`;
      const got = await FS.downloadAsync(imageUrl(v.qrPng), to);
      await ML.saveToLibraryAsync(got.uri);
      setSaved('yes');
      return true;
    } catch (e) { setSaved('no'); return false; }
  };
  const openEsewa = () => {
    setEsewa(true);
    saveQr();
  };
  // eSewa opens by its own start screen (never the Play Store while it is on the phone): first the package's launch
  // intent, then an explicit MAIN / LAUNCHER intent; only when both fail is it not installed.
  const goEsewa = async () => {
    if (Platform.OS !== 'android') return;
    const IL = require('expo-intent-launcher'); // eslint-disable-line global-require
    try { await IL.openApplication(ESEWA_PKG); return; } catch (e) { /* try the launcher intent */ }
    try { await IL.startActivityAsync('android.intent.action.MAIN', { packageName: ESEWA_PKG, category: 'android.intent.category.LAUNCHER', flags: 0x10000000 }); return; } catch (e) { /* not installed */ }
    setMsg('eSewa is not on this phone. Install it from the Play Store, or choose another app.');
  };

  return (
    <Modal visible animationType="slide" onRequestClose={() => setPend(null)} statusBarTranslucent>
      <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={s.wrap}>
        <Text style={s.title}>Pay with Fonepay</Text>
        <Text style={s.amount}>{rs(pend.total)}</Text>
        <Small style={s.center}>Order {pend.id} · it is sent to us once Fonepay confirms the payment</Small>
        {st === 'paid' ? (
          <Body style={s.center}>Paid ✓ Sending your order to the cafe…</Body>
        ) : st === 'mismatch' ? (
          <Body style={[s.center, s.bad]}>Fonepay shows a different amount for this payment. Please call the cafe: we will sort it out.</Body>
        ) : over ? (
          <View style={{ gap: 10, alignSelf: 'stretch' }}>
            <Body style={[s.center, s.bad]}>{st === 'failed' ? 'The payment did not go through.' : 'This QR has run out.'} If money did leave your account, your order is made as soon as Fonepay tells us.</Body>
            <Button title="Make a new QR" onPress={again} disabled={busy} />
            <Button title={insteadText} kind="line" onPress={instead} disabled={busy} />
          </View>
        ) : (
          <View style={{ gap: 12, alignItems: 'center', alignSelf: 'stretch' }}>
            <Text style={s.wait} accessibilityLiveRegion="polite">Waiting for your payment · {left(v && v.expiresAt)} left</Text>
            {esewa ? (
              <View style={{ alignSelf: 'stretch', gap: 10 }}>
                <Text style={s.h}>Pay with eSewa</Text>
                {saved === 'yes' ? <Text style={[s.h, { color: C.ok }]}>✓ QR saved to your photos</Text> : null}
                <Body style={s.center}>{saved === 'yes' ? '1. Open eSewa and tap Scan.\n2. Choose the QR from your gallery (the newest photo).\n3. Pay ' : '1. Take a screenshot of this QR.\n2. Open eSewa, tap Scan and choose the screenshot from your gallery.\n3. Pay '}{rs(pend.total)}. This screen changes by itself.</Body>
                <View style={[s.qrBox, { alignSelf: 'center' }]}>
                  {v && v.qrPng ? <Image source={{ uri: imageUrl(v.qrPng) }} style={{ width: size, height: size }} accessibilityLabel={`Fonepay QR for ${rs(pend.total)}`} /> : null}
                </View>
                {Platform.OS === 'android' ? <Button title="Open eSewa" onPress={goEsewa} /> : null}
                {saved === 'no' ? <Button title="Save the QR to my photos" kind="line" onPress={saveQr} /> : null}
                <Button title="Choose another app" kind="line" onPress={() => setEsewa(false)} />
              </View>
            ) : choose && banks.length ? (
              <View style={{ alignSelf: 'stretch', gap: 8 }}>
                <Text style={s.h}>Pay {rs(pend.total)} with</Text>
                {banks.length > 8 ? <TextInput value={find} onChangeText={setFind} placeholder="Find your bank" placeholderTextColor="#9A8B7A" style={s.find} accessibilityLabel="Find your bank" autoCorrect={false} /> : null}
                <View style={s.banks}>
                  {esewaOn && (!find.trim() || 'esewa'.includes(find.trim().toLowerCase())) ? (
                    <Pressable onPress={openEsewa} accessibilityRole="button" accessibilityLabel="Pay with eSewa" style={({ pressed }) => [s.bank, pressed && { opacity: 0.7 }]}>
                      <View style={[s.ini, { backgroundColor: '#60BB46' }]}><Text style={{ fontWeight: '700', color: '#fff' }}>e</Text></View>
                      <Text style={s.bankName}>eSewa</Text>
                    </Pressable>
                  ) : null}
                  {banks.filter((b) => !find.trim() || b.name.toLowerCase().includes(find.trim().toLowerCase())).map((b) => (
                    <Pressable key={b.code || b.name} onPress={() => openBank(b)} accessibilityRole="button" accessibilityLabel={`Pay in ${b.name}`} style={({ pressed }) => [s.bank, pressed && { opacity: 0.7 }]}>
                      {b.icon ? <Image source={{ uri: b.icon }} style={s.bankIcon} /> : <View style={s.ini}><Text style={{ fontWeight: '700', color: C.brown }}>{b.name.slice(0, 1)}</Text></View>}
                      <Text style={s.bankName} numberOfLines={2}>{b.name}</Text>
                    </Pressable>
                  ))}
                </View>
                <Small style={s.center}>A bank app opens with Pick Me Cafe and {rs(pend.total)} already filled in: just confirm. Khalti or another wallet: show the QR, take a screenshot and scan it from your gallery in that app.</Small>
                <Button title="Show the QR" kind="line" onPress={() => setChoose(false)} />
              </View>
            ) : banks.length ? (
              <Button title="‹ Choose an app instead" kind="line" onPress={() => setChoose(true)} />
            ) : (
              <Small style={s.center}>Take a screenshot of the QR and scan it from your gallery in any bank or wallet app that pays with Fonepay. The amount is already filled in.</Small>
            )}
            {!esewa && !(choose && banks.length) ? (
              <View style={s.qrBox}>
                {v && v.qrPng ? <Image source={{ uri: imageUrl(v.qrPng) }} style={{ width: size, height: size }} accessibilityLabel={`Fonepay QR for ${rs(pend.total)}`} /> : null}
              </View>
            ) : null}
            <Button title={insteadText} kind="line" onPress={instead} disabled={busy} style={{ alignSelf: 'stretch' }} />
          </View>
        )}
        {msg ? <Body style={[s.center, s.bad]}>{msg}</Body> : null}
        <Button title="Close" kind="soft" onPress={() => setPend(null)} style={{ alignSelf: 'stretch' }} />
        {Platform.OS !== 'web' ? <Small style={s.center}>Closed by mistake? Open the app again: this payment comes back while its QR is valid.</Small> : null}
      </ScrollView>
    </Modal>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 20, paddingTop: 56, paddingBottom: 40, gap: 12, alignItems: 'center' },
  title: { fontFamily: SERIF, fontSize: 28, color: C.ink },
  amount: { fontFamily: SERIF, fontSize: 34, color: C.brown, fontVariant: ['tabular-nums'] },
  center: { textAlign: 'center' },
  bad: { color: '#9A2B1F' },
  qrBox: { backgroundColor: '#fff', padding: 12, borderRadius: 16, borderWidth: 1, borderColor: C.line },
  wait: { fontSize: 15, color: C.ink, fontVariant: ['tabular-nums'] },
  h: { fontWeight: '600', color: C.ink, textAlign: 'center' },
  banks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bank: { flexBasis: '48%', flexGrow: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff' },
  bankIcon: { width: 28, height: 28, resizeMode: 'contain' },
  bankName: { flex: 1, fontSize: 14, color: C.ink },
  find: { alignSelf: 'stretch', minHeight: 44, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff', color: C.ink, fontSize: 15 },
  ini: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#F3EBDD', alignItems: 'center', justifyContent: 'center' },
});
