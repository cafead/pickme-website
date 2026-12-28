// The bill's photos beside the lines: pinch or double-tap to look closer, drag to move, turn a photo that lies on its side.
// They are private, so each is asked for with the iPad's sign-in. A PDF is shown by iPadOS itself.
import React, { createElement, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { Image } from 'expo-image';
import { WebView } from 'react-native-webview';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDecay, withTiming } from 'react-native-reanimated';
import RotateCw from 'lucide-react-native/icons/rotate-cw';
import ZoomIn from 'lucide-react-native/icons/zoom-in';
import ZoomOut from 'lucide-react-native/icons/zoom-out';
import { S, R, useC } from '../../core/theme';
import { OUT } from '../../core/motion';
import { BASE, authHeader } from '../../core/api';
import { Empty, IconBtn, Press, Txt, Icons as I } from '../../ui';

const source = (f) => (f.uri ? { uri: f.uri } : { uri: BASE + f.url, headers: authHeader(), cacheKey: f.file });
// The same object as long as the file is the same: with a new one at each drawing the picture is asked for again and blinks.
const useSource = (f) => useMemo(() => source(f), [f.file, f.uri, f.url]); // eslint-disable-line react-hooks/exhaustive-deps
export const isPdf = (f) => f.mime === 'application/pdf' || f.type === 'application/pdf';
const MAX = 6;
const clamp = (v, lo, hi) => { 'worklet'; return Math.min(hi, Math.max(lo, v)); };

function Photo({ file, w, h, turn, zoom, name }) {
  const C = useC();
  const still = useReducedMotion(); const from = useSource(file);
  const [state, setState] = useState('loading');
  const k = useSharedValue(1), x = useSharedValue(0), y = useSharedValue(0), k0 = useSharedValue(1), x0 = useSharedValue(0), y0 = useSharedValue(0);
  const side = turn % 2 === 1; // lying: the picture's box is turned, so its width is the frame's height
  const t = { duration: still ? 0 : 220, easing: OUT };
  const edge = (size, scale) => { 'worklet'; return Math.max(0, (size * scale - size) / 2); };
  const to = (scale, px, py) => { 'worklet'; const s = clamp(scale, 1, MAX); const r = s / k.get(); k.set(withTiming(s, t)); x.set(withTiming(clamp((x.get() - px) * r + px, -edge(w, s), edge(w, s)), t)); y.set(withTiming(clamp((y.get() - py) * r + py, -edge(h, s), edge(h, s)), t)); };
  useEffect(() => { k.set(1); x.set(0); y.set(0); }, [turn, w, h, file.file, k, x, y]);
  useEffect(() => { if (zoom.n) to(k.get() * (zoom.by > 0 ? 1.6 : 1 / 1.6), 0, 0); }, [zoom]); // eslint-disable-line react-hooks/exhaustive-deps
  const pinch = Gesture.Pinch().onStart(() => { k0.set(k.get()); x0.set(x.get()); y0.set(y.get()); })
    .onUpdate((e) => { const s = clamp(k0.get() * e.scale, 0.8, MAX); const r = s / k0.get(); const fx = e.focalX - w / 2, fy = e.focalY - h / 2; k.set(s); x.set((x0.get() - fx) * r + fx); y.set((y0.get() - fy) * r + fy); })
    .onEnd(() => { to(k.get(), 0, 0); });
  const drag = Gesture.Pan().maxPointers(1).onStart(() => { x0.set(x.get()); y0.set(y.get()); })
    .onUpdate((e) => { const ex = edge(w, k.get()), ey = edge(h, k.get()); x.set(clamp(x0.get() + e.translationX, -ex, ex)); y.set(clamp(y0.get() + e.translationY, -ey, ey)); })
    .onEnd((e) => { const ex = edge(w, k.get()), ey = edge(h, k.get()); if (!still) { x.set(withDecay({ velocity: e.velocityX, clamp: [-ex, ex] })); y.set(withDecay({ velocity: e.velocityY, clamp: [-ey, ey] })); } });
  const twice = Gesture.Tap().numberOfTaps(2).onEnd((e) => { if (k.get() > 1.2) to(1, 0, 0); else to(2.6, e.x - w / 2, e.y - h / 2); });
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: k.get() }] }));
  if (state === 'failed') return <Empty icon={I.WifiOff} title="The photo did not open" text="It needs the internet the first time." action="Try again" onAction={() => setState('loading')} style={{ flex: 1, justifyContent: 'center' }} />;
  const iw = side ? h : w, ih = side ? w : h;
  return (
    <GestureDetector gesture={Gesture.Race(Gesture.Simultaneous(pinch, drag), twice)}>
      <View collapsable={false} style={{ width: w, height: h, overflow: 'hidden' }} accessible accessibilityRole="image" accessibilityLabel={name}>
        <Animated.View style={[{ width: w, height: h, alignItems: 'center', justifyContent: 'center' }, move]}>
          <Image source={from} contentFit="contain" transition={120} style={{ width: iw, height: ih, transform: [{ rotate: `${turn * 90}deg` }] }} onLoad={() => setState('here')} onError={() => setState('failed')} />
        </Animated.View>
        {state === 'loading' ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: h / 2 - 10 }}><ActivityIndicator color={C.gold} /></View> : null}
      </View>
    </GestureDetector>
  );
}
function Pdf({ file, w, h }) {
  const web = Platform.OS === 'web'; const [url, setUrl] = useState(''); const from = useSource(file);
  useEffect(() => { let u = ''; let on = true; if (web) fetch(BASE + file.url, { headers: authHeader() }).then((r) => r.blob()).then((b) => { u = URL.createObjectURL(b); if (on) setUrl(u); }).catch(() => {}); return () => { on = false; if (u) URL.revokeObjectURL(u); }; }, [web, file.url]);
  if (web) return url ? createElement('iframe', { src: url, title: 'The bill', style: { border: 0, width: w, height: h } }) : <View style={{ height: h }} />;
  return <WebView source={from} style={{ width: w, height: h }} originWhitelist={['https://*', 'http://*']} javaScriptEnabled={false} />;
}

export function Viewer({ files, style }) {
  const C = useC();
  const [box, setBox] = useState({ w: 0, h: 0 }); const [n, setN] = useState(0); const [turns, setTurns] = useState({}); const [zoom, setZoom] = useState({ n: 0, by: 1 });
  const at = Math.min(n, files.length - 1); const f = files[at];
  if (!f) return null;
  const by = (d) => setZoom((z) => ({ n: z.n + 1, by: d }));
  return (
    <View style={[{ borderRadius: R.lg, overflow: 'hidden', backgroundColor: C.sunk }, style]}>
      <View style={{ flex: 1 }} onLayout={(e) => setBox({ w: Math.round(e.nativeEvent.layout.width), h: Math.round(e.nativeEvent.layout.height) })}>
        {box.w ? isPdf(f) ? <Pdf key={f.file} file={f} w={box.w} h={box.h} /> : <Photo key={f.file} file={f} w={box.w} h={box.h} turn={turns[f.file] || 0} zoom={zoom} name={`Photo ${at + 1} of ${files.length} of the bill`} /> : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.sm, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line }}>
        {files.length > 1 ? <><IconBtn icon={I.ChevronLeft} label="The page before" disabled={at === 0} onPress={() => setN(at - 1)} /><Txt t="small" c="soft">Page {at + 1} of {files.length}</Txt><IconBtn icon={I.ChevronRight} label="The next page" disabled={at === files.length - 1} onPress={() => setN(at + 1)} /></> : <Txt t="small" c="faint" style={{ paddingLeft: S.sm }} numberOfLines={1}>{isPdf(f) ? 'PDF' : 'Pinch to look closer'}</Txt>}
        <View style={{ flex: 1 }} />
        {isPdf(f) ? <View style={{ height: 44 }} /> : <><IconBtn icon={ZoomOut} label="Make it smaller" onPress={() => by(-1)} /><IconBtn icon={ZoomIn} label="Look closer" onPress={() => by(1)} testID="zoom-in" /><IconBtn icon={RotateCw} label="Turn the photo" onPress={() => setTurns({ ...turns, [f.file]: ((turns[f.file] || 0) + 1) % 4 })} /></>}
      </View>
    </View>
  );
}
// A small picture of a page.
export function Thumb({ file, size = 88, onPress, label, onRemove }) {
  const C = useC(); const from = useSource(file);
  const box = { width: size, height: size * 1.25, borderRadius: R.md, overflow: 'hidden', backgroundColor: C.sunk, borderWidth: 1, borderColor: C.line };
  const pic = isPdf(file) ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: S.xs }}><I.FileText size={26} color={C.soft} /><Txt t="tiny" c="soft">PDF</Txt></View> : <Image source={from} contentFit="cover" style={{ flex: 1 }} />;
  return (
    <View>
      {onPress ? <Press label={label} onPress={onPress} style={box}>{pic}</Press> : <View accessible accessibilityLabel={label} style={box}>{pic}</View>}
      {onRemove ? <IconBtn icon={I.CircleX} color={C.bad} label={`Take ${label} away`} onPress={onRemove} style={{ position: 'absolute', top: -10, right: -10 }} /> : null}
    </View>
  );
}
