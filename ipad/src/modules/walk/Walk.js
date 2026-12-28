// The two 3D cafes, in their original build (owner, 28 Dec 2026: "no no compromise. add both 3D in its original build and it
// changes once we update it in website"). The website's own 3D runs full screen, so a new version there is here at once,
// with everything it can do: walking, choosing looks, calls and being together. Only one runs at a time, and it stops when
// its page is left, so the iPad stays quick and cool.
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { S, useC } from '../../core/theme';
import { BASE, authHeader, post } from '../../core/api';
import { Active, refresh, useLive } from '../../core/live';
import { ago } from '../../core/format';
import { useNav } from '../../nav/context';
import { Btn, Empty, Press, Row, Sheet, Txt, act, ask, Icons as I } from '../../ui';

const here = (u) => { try { const a = new URL(u), b = new URL(BASE); return a.host === b.host; } catch (e) { return /^(about|blob|data):/.test(u || ''); } };
const STATE = '/api/admin/walk/state';
// What is showing, what waits for the owner's "Show it", and the version before, for one of the two places.
const usePlace = (path) => { const { data } = useLive(STATE, 300); return data ? data.places.find((p) => p.page === path) : null; };
export const waits = (path) => function useCount() { const p = usePlace(path); return p && p.waiting ? 1 : 0; };
const about = (v) => [v.note, v.at ? `sent ${ago(v.at)}` : ''].filter(Boolean).join(', ');
const FAULTS = {
  net: ['The 3D cafe did not open', 'It needs the internet. Check the connection and try again.', I.WifiOff],
  out: ['Your sign-in has ended', 'Lock the app, sign in again and come back.', I.Lock],
  server: ["The cafe's server had a problem", 'It is not the internet. Wait a minute and try again.', I.TriangleAlert],
  memory: ['The iPad is short of memory', 'The 3D cafe closed again and again. Close other apps, then try again.', I.TriangleAlert],
};
// The browser copy of the app (for looking at it) shows the same page in an iframe.
function BrowserFrame({ url, name, onState }) {
  const [src, setSrc] = useState('');
  useEffect(() => { fetch(`${BASE}/api/auth/hand?next=/api/auth/me`, { headers: authHeader() }).then((r) => { if (r.ok) setSrc(url); else onState('out'); }).catch(() => onState('net')); }, [url, onState]);
  return src ? React.createElement('iframe', { src, title: name, onLoad: () => onState('here'), style: { border: 0, width: '100%', height: '100%' } }) : <View style={{ flex: 1 }} />;
}
export function cafe(path, name) {
  return function Cafe() {
    const C = useC();
    const on = useContext(Active);
    const { go, setBare } = useNav();
    const inset = useSafeAreaInsets();
    const web = useRef(null);
    const [state, setState] = useState('loading'); // loading | here | one of FAULTS
    const [n, setN] = useState(0);
    useEffect(() => { setBare(on); if (on && Platform.OS !== 'web') activateKeepAwakeAsync('walk').catch(() => {}); return () => { if (on) { setBare(false); deactivateKeepAwake('walk').catch(() => {}); } }; }, [on, setBare]);
    const place = usePlace(path);
    const [look, setLook] = useState(''); // the waiting version she is looking at first
    const [sheet, setSheet] = useState(false);
    const ended = useRef([]); // when iPadOS closed the page to save memory
    const again = useCallback(() => { ended.current = []; setState('loading'); setN((x) => x + 1); }, []);
    // Twice in five minutes it comes back by itself; then it says why, or it would load for ever.
    const closed = useCallback(() => { const now = Date.now(); ended.current = [...ended.current.filter((t) => now - t < 300e3), now]; if (ended.current.length > 2) { setState('memory'); return; } setState('loading'); setN((x) => x + 1); }, []);
    const see = (v) => { setSheet(false); setLook(v); again(); };
    const choose = async (what, v, said) => { if (await act(() => post(`/api${path}${what}`, { version: v }), said)) { await refresh(STATE); see(''); } };
    const drop = async (v) => { if (await ask('Remove the new version?', 'It will not be shown and cannot be brought back. Customers never saw it, and the version showing now stays.', 'Remove it')) await choose('drop', v, 'The new version is removed'); };
    const waiting = place && place.waiting, before = place && place.before;
    const url = look ? `${path}${look}/` : path;
    if (!on) return <View style={{ flex: 1, backgroundColor: '#000' }} />;
    return (
      <View style={{ flex: 1, backgroundColor: '#12100D' }}>
        {Platform.OS === 'web' ? <BrowserFrame key={n} url={url} name={name} onState={setState} /> : (
          <WebView key={n} ref={web} source={{ uri: `${BASE}/api/auth/hand?next=${encodeURIComponent(url)}`, headers: authHeader() }} style={{ flex: 1, backgroundColor: '#12100D' }}
            originWhitelist={['https://*', 'http://*', 'about:*', 'blob:*']} onShouldStartLoadWithRequest={(r) => here(r.url) || r.url.startsWith('about:')}
            allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} mediaCapturePermissionGrantType="grantIfSameHostElseDeny" sharedCookiesEnabled bounces={false} scrollEnabled={false} contentInsetAdjustmentBehavior="never" allowsBackForwardNavigationGestures={false} webviewDebuggingEnabled={/^http:/.test(BASE)} testID={`web-${name}`}
            onLoadEnd={() => setState((s) => (FAULTS[s] ? s : 'here'))} onError={() => setState('net')}
            onHttpError={(e) => { const { statusCode: code, url: at } = e.nativeEvent; if (code >= 400 && (at.includes('/api/auth/hand') || at.replace(/[?#].*$/, '').endsWith(url))) setState(code === 401 || code === 403 ? 'out' : 'server'); }}
            onContentProcessDidTerminate={closed} />
        )}
        {state === 'loading' && Platform.OS !== 'web' ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', gap: S.md }]}><ActivityIndicator color="#D0A24A" size="large" /><Txt c="#F4EDE1">Opening {name}</Txt></View> : null}
        {FAULTS[state] ? <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, justifyContent: 'center' }]}><Empty icon={FAULTS[state][2]} title={FAULTS[state][0]} text={FAULTS[state][1]} action="Try again" onAction={again} /></View> : null}
        <Press onPress={() => go('home')} label="Leave the 3D cafe" testID="walk-leave" style={{ position: 'absolute', top: inset.top + S.sm, left: inset.left + S.md, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(18,16,13,0.62)' }}><I.X size={22} color="#FFFFFF" /></Press>
        {waiting || before ? <Press onPress={() => setSheet(true)} label="Versions of the 3D cafe" testID="walk-versions" style={{ position: 'absolute', top: inset.top + S.sm, left: inset.left + S.md + 52, height: 44, borderRadius: 22, paddingHorizontal: waiting ? S.lg : 0, minWidth: 44, flexDirection: 'row', gap: S.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: waiting ? C.goldFill : 'rgba(18,16,13,0.62)' }}>
          {waiting ? <Txt t="small" c="onGold" style={{ fontWeight: '600' }}>{look ? 'You are looking at the new version' : 'A new version is ready'}</Txt> : <I.History size={20} color="#FFFFFF" />}</Press> : null}
        <Sheet open={sheet} onClose={() => setSheet(false)} title={waiting ? 'A new version is ready' : 'Versions'}>
          {waiting ? <Txt c="soft">{about(waiting) || 'It waits until you show it.'}</Txt> : null}
          {waiting ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
            <Btn kind="main" title="Show it" onPress={() => choose('show', waiting.version, 'The new version is showing')} testID="walk-show" />
            {look ? <Btn title="Back to the one showing now" onPress={() => see('')} /> : <Btn title="Look first" onPress={() => see(waiting.version)} testID="walk-look" />}
            <Btn kind="bad" title="Remove it" onPress={() => drop(waiting.version)} testID="walk-drop" />
          </View> : null}
          <View>
            {place && place.now ? <Row icon={I.Check} title="Showing now" sub={about(place.now)} last={!before} /> : null}
            {before ? <Row icon={I.Undo2} title="Go back to the version before" sub={about(before)} onPress={() => choose('back', before.version, 'The version before is showing again')} last testID="walk-back" /> : null}
          </View>
        </Sheet>
      </View>
    );
  };
}
