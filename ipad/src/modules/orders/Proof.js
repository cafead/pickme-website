// A picture a customer sent (payment screenshot, cake design). The server gives these only to a signed-in login, so the
// iPad's sign-in goes with the request. A tap opens it large; there two fingers make it bigger.
import React, { useEffect, useState } from 'react';
import { Image, Platform, ScrollView, View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { authHeader, BASE } from '../../core/api';
import { shareFromServer } from '../../core/out';
import { act, Btn, Press, Sheet, Txt, Icons as I } from '../../ui';

const path = (file) => `/api/desk/proof/${encodeURIComponent(file)}`;
function useSource(file) {
  const [src, setSrc] = useState(null);
  const web = Platform.OS === 'web'; // a browser's <img> cannot send the sign-in, so it is fetched first
  useEffect(() => {
    if (!web || !file) return undefined;
    let url = ''; let on = true;
    fetch(BASE + path(file), { headers: authHeader() }).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => { if (on) { url = URL.createObjectURL(b); setSrc({ uri: url }); } }).catch(() => { if (on) setSrc({ bad: true }); });
    return () => { on = false; if (url) URL.revokeObjectURL(url); };
  }, [file, web]);
  return web ? src : { uri: BASE + path(file), headers: authHeader() };
}
export function Proof({ file, title }) {
  const C = useC();
  const src = useSource(file);
  const [open, setOpen] = useState(false); const [bad, setBad] = useState(false); const [size, setSize] = useState(null);
  if (bad || (src && src.bad)) return <Txt t="small" c="soft">The picture could not be loaded. It may have been removed.</Txt>;
  return (
    <>
      <Press onPress={() => setOpen(true)} label={`${title}, open it large`} testID="proof" style={{ width: 132, height: 132, borderRadius: R.md, overflow: 'hidden', backgroundColor: C.sunk }}>
        {src ? <Image source={src} onError={() => setBad(true)} style={{ width: 132, height: 132 }} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
      </Press>
      <Sheet open={open} onClose={() => setOpen(false)} title={title} wide scroll={false}>
        <ScrollView maximumZoomScale={5} minimumZoomScale={1} centerContent contentContainerStyle={{ flexGrow: 1, padding: S.lg, gap: S.lg }} onLayout={(e) => setSize(e.nativeEvent.layout)}>
          {size && src ? <Image source={src} style={{ width: size.width - S.xxl, height: size.height - 90 }} resizeMode="contain" accessibilityLabel={title} accessibilityIgnoresInvertColors /> : null}
          <View style={{ alignItems: 'center' }}><Btn small icon={I.Share} title="Save or share the picture" onPress={() => act(() => shareFromServer(path(file), file))} /></View>
        </ScrollView>
      </Sheet>
    </>
  );
}
