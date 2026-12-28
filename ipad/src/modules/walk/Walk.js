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
import { BASE, authHeader } from '../../core/api';
import { Active } from '../../core/live';
import { useNav } from '../../nav/context';
import { Empty, Press, Txt, Icons as I } from '../../ui';

const here = (u) => { try { const a = new URL(u), b = new URL(BASE); return a.host === b.host; } catch (e) { return /^(about|blob|data):/.test(u || ''); } };
export function cafe(path, name) {
  return function Cafe() {
    const C = useC();
    const on = useContext(Active);
    const { go, setBare } = useNav();
    const inset = useSafeAreaInsets();
    const web = useRef(null);
    const [state, setState] = useState('loading'); // loading | here | failed
    const [n, setN] = useState(0);
    useEffect(() => { setBare(on); if (on && Platform.OS !== 'web') activateKeepAwakeAsync('walk').catch(() => {}); return () => { if (on) { setBare(false); deactivateKeepAwake('walk').catch(() => {}); } }; }, [on, setBare]);
    const again = useCallback(() => { setState('loading'); setN((x) => x + 1); }, []);
    if (!on) return <View style={{ flex: 1, backgroundColor: '#000' }} />;
    return (
      <View style={{ flex: 1, backgroundColor: '#12100D' }}>
        {Platform.OS === 'web' ? <View style={{ flex: 1 }} accessibilityLabel={name} /> : (
          <WebView key={n} ref={web} source={{ uri: `${BASE}/api/auth/hand?next=${encodeURIComponent(path)}`, headers: authHeader() }} style={{ flex: 1, backgroundColor: '#12100D' }}
            originWhitelist={['https://*', 'http://*', 'about:*', 'blob:*']} onShouldStartLoadWithRequest={(r) => here(r.url) || r.url.startsWith('about:')}
            allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} mediaCapturePermissionGrantType="grantIfSameHostElseDeny" sharedCookiesEnabled bounces={false} scrollEnabled={false} contentInsetAdjustmentBehavior="never" allowsBackForwardNavigationGestures={false} webviewDebuggingEnabled={/^http:/.test(BASE)} testID={`web-${name}`}
            onLoadEnd={() => setState((s) => (s === 'failed' ? s : 'here'))} onError={() => setState('failed')} onHttpError={(e) => { if (e.nativeEvent.statusCode >= 400 && e.nativeEvent.url.includes(path)) setState('failed'); }}
            onContentProcessDidTerminate={again} />
        )}
        {state === 'loading' && Platform.OS !== 'web' ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', gap: S.md }]}><ActivityIndicator color="#D0A24A" size="large" /><Txt c="#F4EDE1">Opening {name}</Txt></View> : null}
        {state === 'failed' ? <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, justifyContent: 'center' }]}><Empty icon={I.WifiOff} title="The 3D cafe did not open" text="It needs the internet. Check the connection and try again." action="Try again" onAction={again} /></View> : null}
        <Press onPress={() => go('home')} label="Leave the 3D cafe" testID="walk-leave" style={{ position: 'absolute', top: inset.top + S.sm, left: inset.left + S.md, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(18,16,13,0.62)' }}><I.X size={22} color="#FFFFFF" /></Press>
      </View>
    );
  };
}
