// The drawing surface: the website studio's own drawing code in one embedded page (enginePage.js, made by
// ipad/scripts/studio-bundle.js). It only draws the design and its handles; every list and button around it is native.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { S, useC } from '../../core/theme';
import { BASE, getToken } from '../../core/api';
import { isOffline } from '../../core/live';
import { report } from '../../core/crash';
import { Empty, Txt, ask, toast, Icons as I } from '../../ui';
import { ENGINE_HTML } from './enginePage';
import { answer, attach, call, on, open, put, receive, tap, useLink } from './link';
import { piece } from './files';

const NO_NET = 'No internet connection. Try again when it is back.';
async function start() {
  try {
    open(await call('init', getToken()));
  } catch (e) { put('fault', isOffline() || /fetch|load failed|network|connection/i.test(e.message || '') ? NO_NET : e.message || 'The studio did not open.'); }
}
let lastOpen = null; // the design to show again when iPadOS closed the page to save memory
on('ready', start);
on('out', start);
on('flash', ({ text, bad }) => { if (text) toast(text, bad ? 'bad' : 'ok'); });
on('prompt', (d, id) => put('asking', { ...d, id }));
on('newer', (d, id) => put('newer', { ...d, id }));
on('confirm', async ({ text }, id) => { const [head, ...more] = text.split('? '); answer(id, await ask(more.length ? `${head}?` : text, more.join('? '), 'Delete')); });
on('piece', async (d, id) => { try { answer(id, await piece(d)); } catch (e) { answer(id, { error: 'The iPad could not keep the file. It may be short of storage.' }); } });
on('fault', ({ text }) => { if (__DEV__) console.warn(text); report(new Error(text), 'studio, drawing page'); }); // eslint-disable-line no-console

function Frame({ again }) {
  const web = useRef(null);
  useEffect(() => { attach((m) => web.current && web.current.injectJavaScript(`window.PM_IN(${JSON.stringify(m).replace(/\u2028|\u2029/g, ' ')}); true;`)); }, []);
  return (
    <WebView ref={web} source={{ html: ENGINE_HTML, baseUrl: `${BASE}/` }} style={{ flex: 1, backgroundColor: 'transparent' }} originWhitelist={['https://*', 'http://*', 'about:*', 'blob:*', 'data:*']}
      onMessage={(e) => receive(JSON.parse(e.nativeEvent.data))} onContentProcessDidTerminate={again} onError={() => put('fault', isOffline() ? NO_NET : 'The studio did not open.')}
      allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} sharedCookiesEnabled bounces={false} scrollEnabled={false} contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} hideKeyboardAccessoryView keyboardDisplayRequiresUserAction={false} allowsBackForwardNavigationGestures={false} allowsLinkPreview={false} textInteractionEnabled webviewDebuggingEnabled={/^http:/.test(BASE)} testID="studio-canvas" />
  );
}
// The browser copy of the app (for looking at it) shows the same page in an iframe.
function BrowserFrame() {
  const frame = useRef(null);
  useEffect(() => {
    attach((m) => frame.current && frame.current.contentWindow && frame.current.contentWindow.PM_IN(m));
    const hear = (e) => { if (e.data && e.data.pmStudio && frame.current && e.source === frame.current.contentWindow) receive(e.data.pmStudio); };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, []);
  return React.createElement('iframe', { ref: frame, srcDoc: ENGINE_HTML, title: 'Design', allow: 'autoplay', style: { border: 0, width: '100%', height: '100%', background: 'transparent' } });
}
export function Engine({ style, hidden }) {
  const C = useC();
  const [n, setN] = useState(0);
  const ready = useLink('ready'), fault = useLink('fault'), state = useLink('state');
  useEffect(() => { if (state) lastOpen = state.id; }, [state]);
  const again = useCallback(() => {
    const id = !hidden && lastOpen;
    put('ready', false);
    setN((x) => x + 1);
    if (!hidden && !id) put('lost', Date.now()); // a design that was never saved cannot be opened again
    if (id) { toast('The studio had to start again. Your design is opened as it was last saved.'); setTimeout(() => tap('open', 'designs', id), 0); }
  }, [hidden]);
  const Page = Platform.OS === 'web' ? BrowserFrame : Frame;
  return (
    <View style={[style, { backgroundColor: C.sunk, overflow: 'hidden' }, hidden && { opacity: 0 }]} pointerEvents={hidden ? 'none' : 'auto'} accessibilityElementsHidden={hidden}>
      <Page key={n} again={again} />
      {fault ? <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, justifyContent: 'center' }]}><Empty icon={I.WifiOff} title="The studio did not open" text={fault} action="Try again" onAction={() => setN((x) => x + 1)} /></View>
        : !ready ? <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', gap: S.md }]}><ActivityIndicator color={C.gold} /><Txt c="soft">Opening the studio</Txt></View> : null}
    </View>
  );
}
