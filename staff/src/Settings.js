// Version 2.0 (owner, 1 Dec 2026): everything about this phone in one Settings screen, opened from More: working,
// ringtone, vibration, which alerts ring here, ring until answered, keep the screen on, text size, night look,
// printing, the printer, the chat sound, the password, the app version and "Report a problem".
// Long explanations sit behind a small "i".
import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Linking, Platform, Image } from 'react-native';
import * as IntentLauncher from 'expo-intent-launcher';
import * as api from './api';
import { useApp } from './store';
import { C, themed } from './theme';
import { Btn, Small, P, Note, Press, Sheet, Chip, Field, Toggle, useToast } from './ui';
import { VERSION, ring, registerForPush, TONES, getTone, setTone, playTone, getLoud, setLoud, sendPrefs } from './notify';
import { vibeOn, setVibe } from './press';
import * as printer from './printer';
import * as prefs from './prefs';
import { checkUpdate, sweep, fromPlay } from './update';
import * as keep from './keepalive';
import { getPushToken, ringChannel } from './notify';
import { logText } from './log';
import { lastShot, forgetShot } from './shot';

// The kinds of alerts a phone can switch off (the server's push kinds). Approvals, cash for Arpana and app updates
// always come.
export const ALERTS = [
  { key: 'order', kinds: ['order', 'cancel', 'tab', 'start'], label: 'New orders' },
  { key: 'call', kinds: ['call'], label: 'Table calls' },
  { key: 'chat', kinds: ['chat'], label: 'Customer chats' },
  { key: 'team', kinds: ['team'], label: 'Team chat' },
  { key: 'stock', kinds: ['stock'], label: 'Low stock' },
  { key: 'rider', kinds: ['delivery', 'eta', 'unreach'], label: 'Rider updates' },
  { key: 'cash', kinds: ['remind', 'cash'], label: 'Cash reminders' },
];

function Row({ title, info, children, onInfo, last }) {
  return (
    <View style={[s.row, last && { borderBottomWidth: 0 }]}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <P style={{ fontWeight: '700' }}>{title}</P>
        {info ? <Press onPress={() => onInfo(info)} style={s.i} scale={0.9}><Text style={s.iT}>i</Text></Press> : null}
      </View>
      {children}
    </View>
  );
}
const Group = ({ title, children }) => (
  <View style={{ marginBottom: 14 }}>
    <Text style={s.group}>{title}</Text>
    <View style={s.card}>{children}</View>
  </View>
);

export default function Settings({ open, onClose, update, openUpdate, auto }) {
  const { session, working, setWorking, pushProblem, lock } = useApp();
  const [keepOn, setKeepOn] = useState(keep.isOn());
  const [checks, setChecks] = useState({ battery: true, dnd: true });
  useEffect(() => { if (open) { setKeepOn(keep.isOn()); setChecks({ battery: keep.batteryOk(), dnd: keep.dndOk() }); } }, [open]);
  const flipKeep = async (v) => { await prefs.set('keepRunning', v); if (v) keep.start(getPushToken(), ringChannel()); else keep.stop(); setTimeout(() => setKeepOn(keep.isOn()), 400); };
  const untilText = lock && lock.until ? new Date(lock.until).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kathmandu' }) : '8 PM';
  const p = prefs.useP();
  const toast = useToast();
  const [info, setInfo] = useState('');
  const [vibe, setV] = useState(vibeOn());
  const [tone, setToneState] = useState(getTone());
  const [loud, setLoudState] = useState(getLoud());
  const [tones, setTones] = useState(false);
  const [saved, setSaved] = useState(null);
  const [push, setPush] = useState(pushProblem);
  const [pw, setPw] = useState(null); // { cur, next }
  const [prob, setProb] = useState(null); // the note for "Report a problem"
  const [withShot, setWithShot] = useState(true); // send the picture of the screen (13 Dec 2026)
  const shot = prob !== null ? lastShot() : null;
  const [busy, setBusy] = useState(false);
  const driver = session.role === 'driver';
  const owner = session.role === 'admin';
  const android = Platform.OS === 'android';
  useEffect(() => { if (open) printer.savedPrinter().then(setSaved); }, [open]);
  useEffect(() => { setPush(pushProblem); }, [pushProblem]);
  const mute = p.mute || [];
  const isOn = (a) => !a.kinds.every((k) => mute.includes(k));
  const flip = async (a, on) => { const next = on ? mute.filter((k) => !a.kinds.includes(k)) : [...new Set([...mute, ...a.kinds])]; await prefs.set('mute', next); sendPrefs(); };
  const chooseTone = async (id) => { setToneState(id); await setTone(id); playTone(id); };
  const battery = () => IntentLauncher.startActivityAsync('android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', { data: 'package:np.com.pickmecafe.staff' }).catch(() => IntentLauncher.startActivityAsync('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch(() => Linking.openSettings()));
  const look = async () => { const v = await checkUpdate(); if (v) openUpdate(); else toast(fromPlay ? 'Google Play updates this app by itself' : android ? 'This is the newest version' : 'On an iPhone the app updates from the App Store or TestFlight'); };
  const clean = async () => { const n = await sweep(update ? update.build : 0); toast(n > 50000 ? `Cleared ${(n / 1048576).toFixed(1)} MB of old files` : 'Nothing old to clear'); };
  const savePw = async () => {
    if (!pw || !pw.cur || (pw.next || '').length < 6) return toast('The new password needs at least 6 characters', 'bad');
    setBusy(true);
    try { await api.changePassword(pw.cur, pw.next); setPw(null); toast('Password changed'); } catch (e) { toast(e.message, 'bad'); }
    setBusy(false);
  };
  const sendProblem = async () => {
    setBusy(true);
    try {
      let log = '';
      try { log = await logText(); } catch (e) { /* no log */ }
      const r = await api.reportProblem({ note: prob || '', app: `Staff ${VERSION}`, phone: `${Platform.OS} ${Platform.Version}`, log, ...(withShot && shot ? { shot } : {}) });
      forgetShot();
      setProb(null);
      toast(`Sent (${r.id}). Thank you`);
    } catch (e) { toast(e.message, 'bad'); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Settings" tall>
      <Group title="This phone">
        {!driver ? (lock && lock.locked && !owner
          ? <Row title="Working at the cafe" info="From opening to closing time every staff phone is on duty by itself and rings for orders. It goes off at closing time and comes on again at opening time." onInfo={setInfo}><Small style={{ color: C.ok, fontWeight: '700' }}>On until {untilText}</Small></Row>
          : <Row title="Working at the cafe" info="On from opening to closing time by itself, off after closing. Staff cannot switch it off during the day; the owner can. After closing you can switch it on by hand." onInfo={setInfo}><Toggle value={working} onValueChange={setWorking} /></Row>) : null}
        <Row title="Vibration" onInfo={setInfo}><Toggle value={vibe} onValueChange={(v) => { setVibe(v); setV(v); }} /></Row>
        <Press onPress={() => setTones((x) => !x)} style={s.row}>
          <P style={{ flex: 1, fontWeight: '700' }}>Ringtone</P>
          <Small>{(TONES.find((t) => t.id === tone) || TONES[0]).name}  {tones ? '▴' : '›'}</Small>
        </Press>
        {tones ? (
          <View style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {TONES.map((t) => <Chip key={t.id} text={`${tone === t.id ? '✓ ' : '♪ '}${t.name}`} on={tone === t.id} onPress={() => chooseTone(t.id)} />)}
            </View>
            <Btn small kind="soft" title="Test the ring" style={{ marginTop: 8 }} onPress={() => ring('Test: new order', 'This is how a new order sounds.')} />
          </View>
        ) : null}
        {android ? <Row title="Ring on silent too" info="On (the cafe's choice): orders ring on the ALARM volume, also when the phone is on silent or vibrate. Turn the alarm volume up for it." onInfo={setInfo}><Toggle value={loud} onValueChange={async (v) => { setLoudState(v); await setLoud(v); playTone(tone); }} /></Row> : null}
        {keep.available() ? <Row title="Keep the app always running" info="A fixed line stays in the notification pane, so Android never puts the app to sleep. It checks for new orders every 10 seconds and rings at once, also if notifications from the internet are late. Starts again by itself after the phone restarts. Meant for the cafe phone." onInfo={setInfo}><Toggle testID="keep-running" value={keepOn} onValueChange={(v) => { setKeepOn(v); flipKeep(v); }} /></Row> : null}
        {keep.available() && (!checks.battery || !checks.dnd) ? (
          <View style={{ paddingVertical: 8, gap: 8, borderBottomWidth: 1, borderBottomColor: C.line }}>
            {!checks.battery ? <Btn small kind="soft" title="Let the app run without battery limits" onPress={() => keep.openBattery()} /> : null}
            {!checks.dnd ? <Btn small kind="soft" title="Let orders ring during Do Not Disturb" onPress={() => keep.openDnd()} /> : null}
            <Small>Some phones (Xiaomi, Oppo, Vivo, Realme, Samsung) also have their own "Autostart" or "Battery" page for each app: set Pick Me Cafe Staff to no limits there too.</Small>
          </View>
        ) : null}
        {!driver ? <Row title="Ring until answered" info="A new order keeps ringing on this phone every 25 seconds until someone opens it." onInfo={setInfo}><Toggle value={p.ringUntil !== false} onValueChange={(v) => prefs.set('ringUntil', v)} /></Row> : null}
        <Row title="Softer sound for chats" info="Customer and team messages get a short, soft sound, so they never sound like a new order." onInfo={setInfo} last><Toggle value={p.softChat !== false} onValueChange={async (v) => { await prefs.set('softChat', v); sendPrefs(); }} /></Row>
      </Group>
      <Group title="Alerts on this phone">
        {ALERTS.filter((a) => !driver || ['team', 'rider'].includes(a.key)).map((a, n, list) => (
          <Row key={a.key} title={a.label} last={n === list.length - 1} onInfo={setInfo}><Toggle value={isOn(a)} onValueChange={(v) => flip(a, v)} /></Row>
        ))}
      </Group>
      <Group title="Screen">
        <Row title="Keep the screen on" info="While the app is open the screen does not go dark. Meant for the cafe phone at the counter." onInfo={setInfo}><Toggle value={Boolean(p.awake)} onValueChange={(v) => prefs.set('awake', v)} /></Row>
        <View style={s.row}><P style={{ flex: 1, fontWeight: '700' }}>Text size</P><Chip text="Normal" on={!p.large} onPress={() => prefs.set('large', false)} /><Chip text="Large" on={Boolean(p.large)} onPress={() => prefs.set('large', true)} /></View>
        {/* 10 Dec 2026: the label sits above its three choices, so "After 6 PM" no longer drops to a line of its own at 360 px. */}
        <View style={[s.row, { borderBottomWidth: 0, flexDirection: 'column', alignItems: 'stretch', gap: 8 }]}><P style={{ fontWeight: '700' }}>Night look</P><View style={{ flexDirection: 'row', gap: 8 }}><Chip text="Off" on={p.night === 'off' || !p.night} onPress={() => prefs.set('night', 'off')} /><Chip text="On" on={p.night === 'on'} onPress={() => prefs.set('night', 'on')} /><Chip text="After 6 PM" on={p.night === 'auto'} onPress={() => prefs.set('night', 'auto')} /></View></View>
      </Group>
      {!driver ? (
        <Group title="Printing">
          {android ? (
            <>
              <Row title="Print the bill by itself" info="After payment the bill goes to the printer at once. Off: press Print on the bill." onInfo={setInfo}><Toggle value={p.autoPrint !== false} onValueChange={(v) => prefs.set('autoPrint', v)} /></Row>
              <View style={s.row}><P style={{ flex: 1, fontWeight: '700' }}>Copies</P><Chip text="1" on={(p.copies || 1) === 1} onPress={() => prefs.set('copies', 1)} /><Chip text="2" on={p.copies === 2} onPress={() => prefs.set('copies', 2)} /></View>
              <View style={[s.row, { borderBottomWidth: 0 }]}><P style={{ flex: 1, fontWeight: '700' }}>Printer</P><Small>{saved ? saved.name : 'chosen at the first print'}</Small>{saved ? <Btn small kind="ghost" title="Forget" onPress={async () => { await printer.forgetPrinter(); setSaved(null); toast('Printer forgotten'); }} /> : null}</View>
            </>
          ) : <Small style={{ padding: 12 }}>An iPhone cannot print on the receipt printer. Print from an Android phone, or send the bill by WhatsApp.</Small>}
        </Group>
      ) : null}
      {push ? <Note kind="warn" style={{ marginBottom: 10 }}>Alerts with the app closed are not working on this phone: {push}</Note> : null}
      {push ? <Btn small kind="soft" title="Set up the alerts again" style={{ marginBottom: 10 }} onPress={async () => { const x = await registerForPush(); setPush(x); toast(x ? 'Still not working' : 'Alerts are set up', x ? 'bad' : 'ok'); }} /> : null}
      {android && push ? <Btn small kind="line" title="Let the app run in the background (battery)" style={{ marginBottom: 14 }} onPress={battery} /> : null}
      <Group title="Account and app">
        {!owner || session.second ? <Press onPress={() => setPw({ cur: '', next: '' })} style={s.row}><P style={{ flex: 1, fontWeight: '700' }}>Change my password</P><Small>›</Small></Press> : null}
        <View style={s.row}><P style={{ flex: 1, fontWeight: '700' }}>Version {VERSION}</P>{android ? <Btn small kind="ghost" title={update ? 'Update' : 'Check'} onPress={update ? openUpdate : look} /> : <Small>App Store</Small>}</View>
        {android ? <Press onPress={clean} style={s.row}><P style={{ flex: 1, fontWeight: '700' }}>Clear old files</P><Small>{auto ? 'updates install by themselves' : ''}</Small></Press> : null}
        <Press testID="report" onPress={() => setProb('')} style={[s.row, { borderBottomWidth: 0 }]}><P style={{ flex: 1, fontWeight: '700' }}>Report a problem</P><Small>›</Small></Press>
      </Group>
      <Sheet open={Boolean(info)} onClose={() => setInfo('')} title="What is this?"><P style={{ lineHeight: 22 }}>{info}</P><Btn kind="soft" title="OK" style={{ marginTop: 14 }} onPress={() => setInfo('')} /></Sheet>
      <Sheet open={Boolean(pw)} onClose={() => setPw(null)} title="Change my password" footer={<Btn title="Save" busy={busy} onPress={savePw} />}>
        <Field label="Current password" secureTextEntry value={pw ? pw.cur : ''} onChangeText={(v) => setPw((x) => ({ ...x, cur: v }))} autoFocus />
        <Field label="New password (6 or more letters)" secureTextEntry value={pw ? pw.next : ''} onChangeText={(v) => setPw((x) => ({ ...x, next: v }))} />
      </Sheet>
      <Sheet open={prob !== null} onClose={() => setProb(null)} title="Report a problem" footer={<Btn title="Send" busy={busy} onPress={sendProblem} />}>
        <Small style={{ marginBottom: 10 }}>Say what went wrong. The phone's model, the app version and its recent log are sent with it, so it can be fixed.</Small>
        <Field label="What happened?" value={prob || ''} onChangeText={setProb} multiline placeholder="The printer stopped, a button did nothing…" maxLength={1000} autoFocus />
        {shot ? (
          <Press testID="report-shot" onPress={() => setWithShot((x) => !x)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 }} accessibilityRole="checkbox" accessibilityState={{ checked: withShot }} accessibilityLabel="Send a picture of the screen you were on">
            <Image source={{ uri: shot }} style={{ width: 54, height: 96, borderRadius: 8, borderWidth: 1, borderColor: C.line, opacity: withShot ? 1 : 0.35 }} />
            <View style={{ flex: 1 }}>
              <P style={{ fontWeight: '700' }}>{withShot ? '☑' : '☐'} Send this picture of the screen</P>
              <Small>The screen you were on before More. Tap to {withShot ? 'leave it out' : 'add it'}.</Small>
            </View>
          </Press>
        ) : null}
      </Sheet>
    </Sheet>
  );
}
const s = themed(() => ({
  group: { color: C.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 6, marginLeft: 4 },
  card: { backgroundColor: C.card, borderRadius: 18, paddingHorizontal: 14, borderWidth: 1, borderColor: C.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line },
  i: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: '#B8A68C', alignItems: 'center', justifyContent: 'center' },
  iT: { color: '#8A7458', fontSize: 11, fontStyle: 'italic', fontWeight: '700' },
}));
