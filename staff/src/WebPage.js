// A page of the cafe's website inside the app, already logged in: billing (bills, stock, day and date-range totals,
// set-up), the counter's sold-out and points tools, and the owner's admin. Bills are printed by this phone's
// Bluetooth on the cafe's receipt printer.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Modal, ActivityIndicator, StyleSheet, Linking, Platform, Share } from 'react-native';
import { qrBright } from './bright';
import { WebView } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BASE, ORIGINS, getToken } from './api';
import { C, themed } from './theme';
import { Btn, Small, Note, Sheet, Press, KeyboardLift, Icon } from './ui';
import * as printer from './printer';
import { tap } from './press';
import { DRIVER_ONLY_COD } from './rules';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BUILD } from './notify';
import { touched, setBusy } from './update';
import * as prefs from './prefs';

// What a website page inside the app needs from the phone: the receipt printer, a buzz on taps, full brightness for
// a payment QR, WhatsApp links. Shared by the overlay page and the Billing tab.
function useBridge(active) {
  const [msg, setMsg] = useState(null);
  const [choose, setChoose] = useState(false);
  const [found, setFound] = useState([]);
  const [looking, setLooking] = useState(false);
  const [saved, setSaved] = useState(null);
  const waiting = useRef(null);
  const lit = useRef(false);
  // The payment QR shows at full brightness; the phone's own brightness comes back afterwards (bright.js).
  const bright = (on) => { if (Boolean(on) === lit.current) return; lit.current = Boolean(on); qrBright(lit.current); };
  useEffect(() => () => bright(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!active) bright(false); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  const token = getToken();
  useEffect(() => { if (active) { setMsg(null); printer.savedPrinter().then(setSaved); } }, [active]);
  const look = async () => {
    setFound([]); setLooking(true); setMsg(null);
    try { setFound(await printer.paired()); } catch (e) { setMsg({ kind: 'bad', text: e.message }); }
    setLooking(false);
  };
  const send = async (data) => {
    waiting.current = data;
    setMsg({ kind: 'ok', text: 'Printing…' });
    try {
      await printer.print(data);
      waiting.current = null;
      setMsg({ kind: 'ok', text: 'Sent to the printer.' });
      setTimeout(() => setMsg((m) => (m && m.text === 'Sent to the printer.' ? null : m)), 2500);
    } catch (e) { if (e.choose) { setMsg(null); setChoose(true); look(); } else setMsg({ kind: 'bad', text: e.message }); }
  };
  const pick = async (d) => { await printer.choosePrinter(d); setSaved(d); setChoose(false); if (waiting.current) send(waiting.current); };
  // Version 2.0: "Copies" in Settings: the same bill is sent again for a second copy.
  const sendCopies = async (data, n) => { for (let i = 0; i < Math.max(1, Math.min(3, Number(n) || 1)); i += 1) await send(data); };
  const onMessage = (raw) => { touched(); try { const m = JSON.parse(raw); if (m.type === 'print' && typeof m.data === 'string') sendCopies(m.data, m.copies); else if (m.type === 'busy') setBusy(m.on); else if (m.type === 'tap') tap(); else if (m.type === 'bright') bright(Boolean(m.on)); else if (m.type === 'share' && typeof m.text === 'string') Share.share({ message: m.text.slice(0, 1000) }).catch(() => {}); else if (m.type === 'open' && /^https:\/\/wa\.me\//.test(m.url || '')) Linking.openURL(m.url).catch(() => setMsg({ kind: 'bad', text: 'WhatsApp could not be opened on this phone.' })); } catch (e) { /* not ours */ } };
  // The login goes in both ways the website reads it: the token for the billing page, the cookie for the others.
  const p = prefs.all();
  const settings = JSON.stringify({ night: prefs.nightNow(p), autoPrint: p.autoPrint !== false, copies: p.copies || 1 });
  const inject = `window.PM_SETTINGS = ${settings}; window.PM_TOKEN = ${JSON.stringify(token)}; window.PM_DRIVER_ONLY = ${DRIVER_ONLY_COD ? 'true' : 'false'}; window.PM_NO_PRINT = ${Platform.OS === 'ios' ? 'true' : 'false'}; try { document.cookie = 'pm_auth=' + ${JSON.stringify(token)} + '; path=/; max-age=31536000; secure; samesite=lax'; } catch (e) {} true;`;
  return { msg, setMsg, choose, setChoose, found, looking, saved, look, pick, onMessage, bright, inject, token };
}
function PrinterSheet({ b }) {
  return (
    <Sheet open={b.choose} onClose={() => b.setChoose(false)} title="Choose the printer">
      <Small>These are the devices paired with this phone. If the printer is not here: switch it on, pair it in the phone's Bluetooth settings (Settings › Bluetooth), then tap "Look again".</Small>
      <View style={{ height: 12 }} />
      {b.found.map((d) => <View key={d.id} style={{ marginBottom: 8 }}><Btn kind="line" icon="🖨" title={d.name} onPress={() => b.pick(d)} /></View>)}
      {b.looking ? <ActivityIndicator color={C.gold} style={{ marginVertical: 12 }} /> : <Btn title={b.found.length ? 'Look again' : 'Look for printers'} onPress={b.look} />}
      {!b.looking && !b.found.length ? <Small style={{ marginTop: 10 }}>No paired Bluetooth device yet.</Small> : null}
      {b.msg && b.msg.kind === 'bad' ? <Note kind="bad" style={{ marginTop: 10 }}>{b.msg.text}</Note> : null}
    </Sheet>
  );
}
// Under the title: which printer this phone uses. An iPhone cannot print (no classic Bluetooth for apps), so it says so.
function PrinterLine({ b }) {
  if (Platform.OS === 'ios') return <Text style={{ color: '#D9BF86', fontSize: 13 }}>Bills print from an Android phone</Text>;
  return <Press onPress={() => { b.setChoose(true); b.look(); }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon e="🖨" size={16} color="#D9BF86" /><Text style={{ color: '#D9BF86', fontSize: 13 }}>{b.saved ? `${b.saved.name} · change` : 'Choose the printer'}</Text></View></Press>;
}
const Loading = () => <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator color={C.gold} size="large" /></View>;

export default function WebPage({ open, onClose, path, title }) {
  const inset = useSafeAreaInsets();
  const b = useBridge(open);
  const isBill = /^\/bill/.test(path || '');
  const quit = () => { b.bright(false); onClose(); };
  return (
    <Modal visible={open} animationType="slide" onRequestClose={quit} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: C.dark, paddingTop: inset.top }}>
        <View style={s.top}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>{title}</Text>
            {isBill ? <PrinterLine b={b} /> : null}
          </View>
          <Btn small kind="soft" title="Close" onPress={quit} />
        </View>
        {b.msg ? <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}><Note kind={b.msg.kind}>{b.msg.text}</Note></View> : null}
        {open ? (
          <WebView key={path} source={{ uri: `${BASE}/api/auth/hand?next=${encodeURIComponent(path)}`, headers: { 'X-PM-Auth': b.token } }} injectedJavaScriptBeforeContentLoaded={b.inject} onMessage={(e) => b.onMessage(e.nativeEvent.data)}
            style={{ flex: 1, backgroundColor: C.bg }} startInLoadingState renderLoading={Loading}
            setSupportMultipleWindows={false} originWhitelist={ORIGINS} sharedCookiesEnabled thirdPartyCookiesEnabled domStorageEnabled pullToRefreshEnabled />
        ) : null}
        <View style={{ height: inset.bottom, backgroundColor: C.bg }} />
      </View>
      <PrinterSheet b={b} />
    </Modal>
  );
}

// Billing as a tab of its own (version 1.13). The billing page is loaded once, when the app opens, and then stays
// open behind the other tabs: going to Billing is instant, with nothing to load again. A link into billing (a table,
// an order, Stock, Deposit...) is handed to the open page (window.PM_GO), which does not reload either.
// `back` (1.15): a number that grows with each press of the phone's Back button while Billing is shown. The page
// closes what it has open; when it has nothing open, `onLeave` takes the app back to the Counter.
export function BillingTab({ active, pad, cmd, back, onLeave }) {
  const inset = useSafeAreaInsets();
  const b = useBridge(active);
  const web = useRef(null);
  const loaded = useRef(false);
  const queue = useRef([]);
  const [failed, setFailed] = useState(false);
  const run = (js) => { if (loaded.current && web.current) web.current.injectJavaScript(`${js} true;`); else queue.current.push(js); };
  // 2.0.2 (owner, 3 Dec 2026): opening the Billing tab always shows the Billing home, not the page left last time.
  // Only a link from elsewhere in the app (cmd, e.g. Sales on the Counter) opens another page instead.
  const usedCmd = useRef(cmd && cmd.n);
  const wasActive = useRef(false);
  useEffect(() => {
    if (!(cmd && cmd.n)) return;
    if (wasActive.current) usedCmd.current = cmd.n; // the tab was already open: this link is used up now
    run(`window.PM_GO && window.PM_GO(${JSON.stringify(cmd.hash || '')});`);
  }, [cmd && cmd.n]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    wasActive.current = active;
    if (!active) return;
    if (cmd && cmd.n && cmd.n !== usedCmd.current) { usedCmd.current = cmd.n; run('window.PM_FOCUS && window.PM_FOCUS();'); }
    else run("window.PM_GO && window.PM_GO('home');");
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  // Version 2.0: Settings (night look, printing) reach the open page at once.
  const pf = prefs.useP();
  useEffect(() => { run(`window.PM_PREFS && window.PM_PREFS(${JSON.stringify({ night: prefs.nightNow(pf), autoPrint: pf.autoPrint !== false, copies: pf.copies || 1 })});`); }, [pf.night, pf.autoPrint, pf.copies]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (back) { if (loaded.current && web.current) web.current.injectJavaScript("if (window.PM_BACK) window.PM_BACK(); else window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'back', handled: false })); true;"); else if (onLeave) onLeave(); } }, [back]); // eslint-disable-line react-hooks/exhaustive-deps
  const onMsg = (raw) => { try { const m = JSON.parse(raw); if (m && m.type === 'back') { if (!m.handled && onLeave) onLeave(); return; } } catch (e) { /* not ours */ } b.onMessage(raw); };
  // After an app update, the web view's stored copies of old pages and scripts are cleared, once.
  useEffect(() => {
    AsyncStorage.getItem('pms.cacheBuild').then((b) => {
      if (String(b) === String(BUILD)) return;
      AsyncStorage.setItem('pms.cacheBuild', String(BUILD)).catch(() => {});
      if (b && web.current && web.current.clearCache) { web.current.clearCache(true); web.current.reload(); }
    }).catch(() => {});
  }, []);
  const done = () => { loaded.current = true; const q = queue.current; queue.current = []; q.forEach((js) => web.current && web.current.injectJavaScript(`${js} true;`)); };
  const again = () => { setFailed(false); loaded.current = false; if (web.current) web.current.reload(); };
  return (
    <KeyboardLift off={Platform.OS !== 'android' || !active} style={{ flex: 1, backgroundColor: C.dark, paddingTop: inset.top }}>{/* Android: the page ends above the keyboard, so a box near the bottom stays in view */}
      <View style={[s.top, { paddingVertical: 8 }]}>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>Billing</Text>
          <PrinterLine b={b} />
        </View>
        <Press onPress={again} scale={0.85} style={{ padding: 8 }} accessibilityLabel="Load billing again"><Icon e="↻" color="#E8D5A8" /></Press>
      </View>
      {b.msg ? <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}><Note kind={b.msg.kind}>{b.msg.text}</Note></View> : null}
      <View style={{ flex: 1, backgroundColor: C.bg, paddingBottom: pad }}>
        <WebView ref={web} source={{ uri: `${BASE}/api/auth/hand?next=${encodeURIComponent('/bill')}`, headers: { 'X-PM-Auth': b.token } }} injectedJavaScriptBeforeContentLoaded={b.inject} onMessage={(e) => onMsg(e.nativeEvent.data)}
          onLoadEnd={done} onError={() => setFailed(true)} onHttpError={(e) => { if (e.nativeEvent.statusCode >= 500) setFailed(true); }}
          style={{ flex: 1, backgroundColor: C.bg }} startInLoadingState renderLoading={Loading} cacheEnabled textZoom={pf.large ? 112 : 100}
          setSupportMultipleWindows={false} originWhitelist={ORIGINS} sharedCookiesEnabled thirdPartyCookiesEnabled domStorageEnabled />
        {failed ? (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 30 }]}>
            <Icon e="📶" size={28} color={C.muted} />
            <Text style={{ color: C.ink, fontWeight: '600', fontSize: 18, marginTop: 10, textAlign: 'center' }}>Billing could not load</Text>
            <Small style={{ textAlign: 'center', marginTop: 6, marginBottom: 14 }}>Check the internet on this phone, then try again.</Small>
            <Btn title="Try again" onPress={again} />
          </View>
        ) : null}
      </View>
      <PrinterSheet b={b} />
    </KeyboardLift>
  );
}
const s = themed(() => ({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
  title: { fontSize: 24, fontWeight: '700', color: '#fff' },
}));
