// Settings > Check for updates (version 16).
// Most updates come over the air (EAS Update, about 1-3 MB): the app checks by itself when it opens, and here the
// customer can check now, see the download and restart to use it. When the new version needs new native parts
// (another runtime label), Android downloads the new APK with a progress bar and opens the installer; iPhone opens
// the App Store page.
import React, { useState } from 'react';
import { View, Text, StyleSheet, Platform, Linking } from 'react-native';
import * as Updates from 'expo-updates';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { C } from './theme';
import { Small, Button, Note } from './ui';
import * as api from './api';

const runNo = (r) => Number(String(r || '').replace(/\D/g, '')) || 0;
const myRuntime = () => Updates.runtimeVersion || (Constants.expoConfig && Constants.expoConfig.runtimeVersion) || '';
const newer = (a, b) => { const x = String(a).split('.').map(Number); const y = String(b).split('.').map(Number); for (let i = 0; i < 3; i += 1) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };

export function versionText() {
  const v = Application.nativeApplicationVersion || (Constants.expoConfig && Constants.expoConfig.version) || '';
  const u = Updates.updateId && !Updates.isEmbeddedLaunch ? ` · update ${String(Updates.createdAt ? new Date(Updates.createdAt).toISOString().slice(0, 10) : Updates.updateId.slice(0, 8))}` : '';
  return `Version ${v}${u}`;
}

export default function UpdateSheet() {
  const [phase, setPhase] = useState('idle'); // idle | checking | none | downloading | ready | apk | apkdown | store | error
  const [progress, setProgress] = useState(0);
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  const upd = Platform.OS !== 'web' ? Updates.useUpdates() : {};
  const shown = phase === 'downloading' && typeof upd.downloadProgress === 'number' ? upd.downloadProgress : progress;

  const check = async () => {
    setErr(''); setPhase('checking'); setProgress(0);
    try {
      if (Platform.OS === 'web') { setPhase('none'); return; }
      // 1. Does this phone need a whole new app (new native parts)?
      if (Platform.OS === 'android') {
        const v = await api.appVersion().catch(() => null);
        const a = v && v.android;
        if (a && a.url && a.runtime && runNo(a.runtime) > runNo(myRuntime())) { setInfo(a); setPhase('apk'); return; }
      } else if (Platform.OS === 'ios') {
        const r = await fetch(`https://itunes.apple.com/lookup?bundleId=${encodeURIComponent(Application.applicationId || 'np.com.pickmecafe.app')}&country=np&t=${Date.now()}`).then((x) => x.json()).catch(() => null);
        const store = r && r.results && r.results[0];
        if (store && store.version && newer(store.version, Application.nativeApplicationVersion || '0')) { setInfo({ version: store.version, url: store.trackViewUrl || 'https://apps.apple.com/app/id6838835257' }); setPhase('store'); return; }
      }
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
          <Note kind="ok">Version {info.version} is in the App Store.</Note>
          <Button title="Open the App Store" onPress={() => Linking.openURL(info.url)} style={{ marginTop: 12 }} />
        </>
      ) : null}
      {err ? <View style={{ marginTop: 10 }}><Note kind="bad">{err}</Note></View> : null}
    </View>
  );
}

const s = StyleSheet.create({
  t: { color: C.brown, fontWeight: '600', marginBottom: 8 },
  track: { height: 10, borderRadius: 5, backgroundColor: C.line, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5, backgroundColor: C.gold },
});
