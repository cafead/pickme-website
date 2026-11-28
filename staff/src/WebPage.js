// A page of the cafe's website inside the app, already logged in: billing (bills, stock, day and date-range totals,
// set-up), the counter's sold-out and points tools, and the owner's admin. Bills are printed by this phone's
// Bluetooth on the cafe's receipt printer.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Modal, ActivityIndicator, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BASE, getToken } from './api';
import { C } from './theme';
import { Btn, Small, Note, Sheet, Press } from './ui';
import * as printer from './printer';
import { tap } from './press';

export default function WebPage({ open, onClose, path, title }) {
  const inset = useSafeAreaInsets();
  const [msg, setMsg] = useState(null);
  const [choose, setChoose] = useState(false);
  const [found, setFound] = useState([]);
  const [looking, setLooking] = useState(false);
  const [saved, setSaved] = useState(null);
  const waiting = useRef(null);
  const web = useRef(null);
  const token = getToken();
  useEffect(() => { if (open) { setMsg(null); printer.savedPrinter().then(setSaved); } }, [open]);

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
  const onMessage = (raw) => { try { const m = JSON.parse(raw); if (m.type === 'print' && typeof m.data === 'string') send(m.data); else if (m.type === 'tap') tap(); } catch (e) { /* not ours */ } };
  // The login goes in both ways the website reads it: the token for the billing page, the cookie for the others.
  const inject = `window.PM_TOKEN = ${JSON.stringify(token)}; try { document.cookie = 'pm_auth=' + ${JSON.stringify(token)} + '; path=/; max-age=31536000; secure; samesite=lax'; } catch (e) {} true;`;
  const isBill = /^\/bill/.test(path || '');
  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: C.dark, paddingTop: inset.top }}>
        <View style={s.top}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>{title}</Text>
            {isBill ? <Press onPress={() => { setChoose(true); look(); }}><Text style={{ color: '#D9BF86', fontSize: 13 }}>{saved ? `🖨  ${saved.name} · change` : '🖨  Choose the printer'}</Text></Press> : null}
          </View>
          <Btn small kind="soft" title="Close" onPress={onClose} />
        </View>
        {msg ? <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}><Note kind={msg.kind}>{msg.text}</Note></View> : null}
        {open ? (
          <WebView ref={web} source={{ uri: `${BASE}${path}`, headers: { 'X-PM-Auth': token, Cookie: `pm_auth=${token}` } }} injectedJavaScriptBeforeContentLoaded={inject} onMessage={(e) => onMessage(e.nativeEvent.data)}
            style={{ flex: 1, backgroundColor: C.bg }} startInLoadingState renderLoading={() => <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator color={C.gold} size="large" /></View>}
            setSupportMultipleWindows={false} originWhitelist={['https://*']} sharedCookiesEnabled thirdPartyCookiesEnabled domStorageEnabled pullToRefreshEnabled />
        ) : null}
        <View style={{ height: inset.bottom, backgroundColor: C.bg }} />
      </View>
      <Sheet open={choose} onClose={() => setChoose(false)} title="Choose the printer">
        <Small>These are the devices paired with this phone. If the printer is not here: switch it on, pair it in the phone's Bluetooth settings (Settings › Bluetooth), then tap "Look again".</Small>
        <View style={{ height: 12 }} />
        {found.map((d) => <View key={d.id} style={{ marginBottom: 8 }}><Btn kind="line" title={`🖨  ${d.name}`} onPress={() => pick(d)} /></View>)}
        {looking ? <ActivityIndicator color={C.gold} style={{ marginVertical: 12 }} /> : <Btn title={found.length ? 'Look again' : 'Look for printers'} onPress={look} />}
        {!looking && !found.length ? <Small style={{ marginTop: 10 }}>No paired Bluetooth device yet.</Small> : null}
        {msg && msg.kind === 'bad' ? <Note kind="bad" style={{ marginTop: 10 }}>{msg.text}</Note> : null}
      </Sheet>
    </Modal>
  );
}
const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
  title: { fontSize: 20, fontWeight: '800', color: '#fff' },
});
