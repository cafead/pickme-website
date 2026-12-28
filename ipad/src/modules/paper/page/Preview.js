// The live paper: an embedded view of exactly the page that is printed. It is paper, not a page of the website.
//   <Preview parts={{ css, fonts }} body={html} onTap={(key) => …} pick={key} onFit onMoved />      parts = null while loading
// New words are put into the open page, so it never blinks. Two fingers make it bigger.
import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { Platform, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Bone } from '../../../ui';
import { pageHtml } from './frame';

const web = Platform.OS === 'web';
export const RATIO = 297 / 210;

export const Preview = React.forwardRef(function Preview({ parts, body, onTap, onFit, onMoved, pick, still, label = 'The page as it is printed', style }, ref) {
  const view = useRef(null);
  const ready = useRef(false);
  const last = useRef('');
  const wait = useRef(null);
  const now = useRef({}); now.current = { onTap, onFit, onMoved, body, pick };
  // The page itself is made again only when its fonts or its look change; words go in through send().
  const doc = useMemo(() => { ready.current = false; last.current = body; return parts && body ? pageHtml(parts, body, { live: true, tap: Boolean(onTap) }) : ''; }, [parts, Boolean(body), Boolean(onTap)]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = useCallback((m) => {
    if (!view.current) return;
    if (web) { const w = view.current.contentWindow; if (w && w.pmPaper) w.pmPaper(m); } else view.current.injectJavaScript(`window.pmPaper && window.pmPaper(${JSON.stringify(m).replace(/\u2028|\u2029/g, ' ')}); true;`);
  }, []);
  const hear = useCallback((text) => {
    let m; try { m = JSON.parse(text); } catch (e) { return; }
    const n = now.current;
    if (m.ready) { ready.current = true; if (n.body !== last.current) { last.current = n.body; send({ body: n.body }); } if (n.pick) send({ pick: n.pick }); if (wait.current) send({ picture: wait.current.ask }); }
    if (m.tap && n.onTap) n.onTap(m.tap);
    if (m.fit && n.onFit) n.onFit(m.fit);
    if (m.moved && n.onMoved) n.onMoved(m.moved, m.x, m.y);
    if ((m.picture || m.failed) && wait.current) { const w = wait.current; wait.current = null; if (m.picture) w.ok(m); else w.no(new Error(m.failed)); }
  }, [send]);
  useEffect(() => {
    if (!web) return undefined;
    const f = (e) => { if (view.current && e.source === view.current.contentWindow && typeof e.data === 'string') hear(e.data); };
    window.addEventListener('message', f); return () => window.removeEventListener('message', f);
  }, [hear]);
  useEffect(() => {
    if (!ready.current || body === last.current) return undefined;
    const t = setTimeout(() => { last.current = body; send({ body }); }, 90);
    return () => clearTimeout(t);
  }, [body, send]);
  useEffect(() => { if (ready.current) send({ pick: pick || '' }); }, [pick, send]);
  useImperativeHandle(ref, () => ({
    picture: (ask) => new Promise((ok, no) => {
      const t = setTimeout(() => { wait.current = null; no(new Error('It took too long.')); }, 60000);
      wait.current = { ask, ok: (m) => { clearTimeout(t); ok(m); }, no: (e) => { clearTimeout(t); no(e); } };
      if (ready.current) send({ picture: ask });
    }),
  }), [send]);
  return (
    <View style={[{ backgroundColor: '#FFFFFF', overflow: 'hidden' }, style]} accessibilityLabel={label} pointerEvents={still ? 'none' : 'auto'}>
      {!doc ? <Bone h="100%" r={0} /> : web ? React.createElement('iframe', { ref: view, srcDoc: doc, title: label, tabIndex: still ? -1 : 0, style: { border: 0, width: '100%', height: '100%', display: 'block' } }) : (
        <WebView ref={view} source={{ html: doc }} originWhitelist={['about:*']} onMessage={(e) => hear(e.nativeEvent.data)} style={{ flex: 1, backgroundColor: '#FFFFFF' }} scrollEnabled={!still} bounces={false} automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never" showsVerticalScrollIndicator={false} dataDetectorTypes="none" textInteractionEnabled={false} onContentProcessDidTerminate={() => { ready.current = false; if (view.current) view.current.reload(); }} />
      )}
    </View>
  );
});
