// Settings > Check for updates (version 16).
// Most updates come over the air (EAS Update, about 1-3 MB): the app checks by itself when it opens, and here the
// customer can check now, see the download and restart to use it. When the new version needs new native parts
// (another runtime label), Android downloads the new APK with a progress bar and opens the installer; iPhone opens
// the App Store page.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Platform, Linking, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { C } from './theme';
import { Small, Button, Note, Sheet, Body } from './ui';
import * as api from './api';

const runNo = (r) => Number(String(r || '').replace(/\D/g, '')) || 0;
const myRuntime = () => Updates.runtimeVersion || (Constants.expoConfig && Constants.expoConfig.runtimeVersion) || '';
const newer = (a, b) => { const x = String(a).split('.').map(Number); const y = String(b).split('.').map(Number); for (let i = 0; i < 3; i += 1) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };

// Where this copy of the app came from: 'store' (Google Play / App Store, built by EAS) or 'github' (an APK from
// pickmecafe.com.np/app). Store apps must update through their store (scripts/store-build.js).
const dist = () => (Constants.expoConfig && Constants.expoConfig.extra && Constants.expoConfig.extra.dist) || (Platform.OS === 'ios' ? 'store' : 'github');
const PLAY_ID = 'np.com.pickmecafe.app';
const openPlay = (url) => Linking.openURL(`market://details?id=${PLAY_ID}`).catch(() => Linking.openURL(url || `https://play.google.com/store/apps/details?id=${PLAY_ID}`));

// A whole new app (not an over-the-air update) newer than this one? { kind: 'apk' | 'store', version, url, ... } or null.
export async function newerApp() {
  if (Platform.OS === 'android') {
    const v = await api.appVersion().catch(() => null);
    if (!v) return null;
    if (dist() === 'store') {
      const p = v.play;
      return p && Number(p.build) > (Number(Application.nativeBuildVersion) || 0) ? { kind: 'store', version: p.version, url: p.url, build: p.build } : null;
    }
    const a = v.android;
    return a && a.url && a.runtime && runNo(a.runtime) > runNo(myRuntime()) ? { kind: 'apk', ...a } : null;
  }
  if (Platform.OS === 'ios') {
    const r = await fetch(`https://itunes.apple.com/lookup?bundleId=${encodeURIComponent(Application.applicationId || PLAY_ID)}&country=np&t=${Date.now()}`).then((x) => x.json()).catch(() => null);
    const store = r && r.results && r.results[0];
    return store && store.version && newer(store.version, Application.nativeApplicationVersion || '0') ? { kind: 'store', version: store.version, url: store.trackViewUrl || 'https://apps.apple.com/app/id6838835257' } : null;
  }
  return null;
}
const storeName = () => (Platform.OS === 'ios' ? 'the App Store' : 'Google Play');
const openStore = (info) => (Platform.OS === 'ios' ? Linking.openURL(info.url) : openPlay(info.url));

export function versionText() {
  const v = Application.nativeApplicationVersion || (Constants.expoConfig && Constants.expoConfig.version) || '';
  const u = Updates.updateId && !Updates.isEmbeddedLaunch ? ` · update ${String(Updates.createdAt ? new Date(Updates.createdAt).toISOString().slice(0, 10) : Updates.updateId.slice(0, 8))}` : '';
  return `Version ${v}${u}`;
}

export default function UpdateSheet({ start }) {
  const [phase, setPhase] = useState('idle'); // idle | checking | none | downloading | ready | apk | apkdown | store | error
  const [progress, setProgress] = useState(0);
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  const upd = Platform.OS !== 'web' ? Updates.useUpdates() : {};
  const shown = phase === 'downloading' && typeof upd.downloadProgress === 'number' ? upd.downloadProgress : progress;
  useEffect(() => { if (start) check(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const check = async () => {
    setErr(''); setPhase('checking'); setProgress(0);
    try {
      if (Platform.OS === 'web') { setPhase('none'); return; }
      // 1. Does this phone need a whole new app (new native parts, or a newer store version)?
      const n = await newerApp();
      if (n) { setInfo(n); setPhase(n.kind); return; }
      // 2. A small update over the air?
      if (!Updates.isEnabled) { setPhase('none'); return; }
      const r = await Updates.checkForUpdateAsync();
      if (!r.isAvailable) { setPhase('none'); return; }
      setPhase('downloading');
      const f = await Updates.fetchUpdateAsync();
      setPhase(f.isNew || f.isRollBackToEmbedded ? 'ready' : 'none');
    } catch (e) { setErr(e.message || 'Could not check. Please check the internet and try again.'); setPhase('error'); }
  };

  const apk = async () => {
    setErr(''); setPhase('apkdown'); setProgress(0);
    try {
      const FileSystem = require('expo-file-system/legacy'); // eslint-disable-line global-require
      const IntentLauncher = require('expo-intent-launcher'); // eslint-disable-line global-require
      const file = `${FileSystem.cacheDirectory}PickMeCafe-${info.build || 'new'}.apk`;
      const job = FileSystem.createDownloadResumable(info.url, file, {}, (p) => {
        const total = p.totalBytesExpectedToWrite > 0 ? p.totalBytesExpectedToWrite : Number(info.size) || 0;
        setProgress(total ? Math.min(1, p.totalBytesWritten / total) : 0);
      });
      const done = await job.downloadAsync();
      if (!done || (done.status && done.status >= 400)) throw new Error('The new app could not be downloaded. Check the internet and try again.');
      const uri = await FileSystem.getContentUriAsync(done.uri);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', { data: uri, type: 'application/vnd.android.package-archive', flags: 1 | 0x10000000 });
      setPhase('apk');
    } catch (e) { setErr(e.message || 'The new app could not be installed.'); setPhase('apk'); }
  };

  const bar = (n) => (
    <View style={s.track}><View style={[s.fill, { width: `${Math.round(Math.max(0.03, n) * 100)}%` }]} /></View>
  );
  return (
    <View>
      <Small style={{ marginBottom: 12 }}>{versionText()}</Small>
      {phase === 'idle' || phase === 'error' ? <Button title="Check for updates" onPress={check} /> : null}
      {phase === 'checking' ? <Button title="Checking…" disabled onPress={() => {}} /> : null}
      {phase === 'none' ? (
        <>
          <Note kind="ok">{Platform.OS === 'web' ? 'This version updates itself when you reload the page.' : 'You have the newest version.'}</Note>
          <Button kind="soft" title="Check again" onPress={check} style={{ marginTop: 12 }} />
        </>
      ) : null}
      {phase === 'downloading' ? (
        <>
          <Text style={s.t}>Downloading the update… {Math.round(shown * 100)}%</Text>
          {bar(shown)}
          <Small style={{ marginTop: 8 }}>Usually 1 to 3 MB.</Small>
        </>
      ) : null}
      {phase === 'ready' ? (
        <>
          <Note kind="ok">The update is ready.</Note>
          <Button title="Restart to use it" onPress={() => Updates.reloadAsync().catch(() => {})} style={{ marginTop: 12 }} />
          <Small style={{ marginTop: 8 }}>Or it is used the next time you open the app.</Small>
        </>
      ) : null}
      {phase === 'apk' ? (
        <>
          <Note kind="ok">A new version of the app is ready{info && info.version ? ` (${info.version})` : ''}. It needs a full download this time.</Note>
          <Button title="Download and install" onPress={apk} style={{ marginTop: 12 }} />
          <Small style={{ marginTop: 8 }}>Android asks you to tap Install. Your orders and sign-in stay.</Small>
        </>
      ) : null}
      {phase === 'apkdown' ? (
        <>
          <Text style={s.t}>Downloading the new app… {Math.round(progress * 100)}%</Text>
          {bar(progress)}
        </>
      ) : null}
      {phase === 'store' ? (
        <>
          <Note kind="ok">A new version{info.version ? ` (${info.version})` : ''} is in {storeName()}.</Note>
          <Button title={Platform.OS === 'ios' ? 'Open the App Store' : 'Update in Google Play'} onPress={() => openStore(info)} style={{ marginTop: 12 }} />
        </>
      ) : null}
      {err ? <View style={{ marginTop: 10 }}><Note kind="bad">{err}</Note></View> : null}
    </View>
  );
}

// 4 Dec 2026 (owner): "open a popup as soon as a new app version is available". When the app opens or comes back
// to the screen (at most every 6 hours): an over-the-air update that is downloaded -> "Restart to use it"; a newer
// store version -> "Update in Google Play / the App Store"; a newer APK (website installs) -> "Download and install"
// (Settings > Check for updates does the download). "Later" hides the same version for a day.
export function UpdatePrompt() {
  const [apkOpen, setApkOpen] = useState(false);
  const [show, setShow] = useState(null); // { kind: 'ota' | 'store' | 'apk', version, url }
  const last = useRef(0);
  const upd = Platform.OS !== 'web' ? Updates.useUpdates() : {};
  const snoozed = async (key) => { try { const v = JSON.parse((await AsyncStorage.getItem('pm.updLater')) || 'null'); return v && v.key === key && Date.now() - v.at < 864e5; } catch (e) { return false; } };
  const later = async () => { if (show) await AsyncStorage.setItem('pm.updLater', JSON.stringify({ key: show.key, at: Date.now() })).catch(() => {}); setShow(null); };
  const look = async () => {
    // Test builds (GitHub simulators) talk to a test server: Apple's real store version would pop this over every flow.
    if (process.env.EXPO_PUBLIC_PM_SERVER) return;
    if (Platform.OS === 'web' || Date.now() - last.current < 6 * 3600e3) return;
    last.current = Date.now();
    const n = await newerApp().catch(() => null);
    if (n) { const key = `${n.kind}:${n.version || n.build || n.runtime}`; if (!(await snoozed(key))) setShow({ ...n, key }); return; }
    if (Updates.isEnabled) { try { const r = await Updates.checkForUpdateAsync(); if (r.isAvailable) await Updates.fetchUpdateAsync(); } catch (e) { /* offline */ } }
  };
  useEffect(() => {
    const t = setTimeout(look, 4000);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') look(); });
    return () => { clearTimeout(t); sub.remove(); };
  }, []);
  useEffect(() => {
    if (!upd.isUpdatePending || show) return;
    const key = `ota:${(upd.downloadedUpdate && upd.downloadedUpdate.updateId) || 'new'}`;
    snoozed(key).then((s2) => { if (!s2) setShow({ kind: 'ota', key }); });
  }, [upd.isUpdatePending]);
  if (apkOpen) return <Sheet open onClose={() => setApkOpen(false)} title="Update the app"><UpdateSheet start /></Sheet>;
  if (!show) return null;
  const go = () => {
    const k = show.kind; setShow(null);
    if (k === 'ota') Updates.reloadAsync().catch(() => {});
    else if (k === 'store') openStore(show);
    else setTimeout(() => setApkOpen(true), 450); // the download sheet opens once this one has slid away
  };
  return (
    <Sheet open onClose={later} title="A new version is ready"
      footer={<View style={{ gap: 8 }}>
        <Button title={show.kind === 'ota' ? 'Restart to use it' : show.kind === 'store' ? (Platform.OS === 'ios' ? 'Update in the App Store' : 'Update in Google Play') : 'Download and install'} onPress={go} />
        <Button kind="soft" title="Later" onPress={later} />
      </View>}>
      <Body>{show.kind === 'ota' ? 'We have improved the Pick Me Cafe app. It takes a second and your orders and sign-in stay.' : `Pick Me Cafe ${show.version || ''} is out. Update to get the newest menu features and fixes.`}</Body>
    </Sheet>
  );
}

const s = StyleSheet.create({
  t: { color: C.brown, fontWeight: '600', marginBottom: 8 },
  track: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: C.goldDark },
});
