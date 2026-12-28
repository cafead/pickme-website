// A small native map: OpenStreetMap's free pictures laid side by side (the same map as on the website), so the app needs no
// map package. `still` shows marks and fits them; otherwise one finger moves it and the middle is the chosen spot (onMove).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { S, R, useC } from '../../core/theme';
import { IconBtn, Txt, Icons as I } from '../../ui';

const T0 = 256; const MIN = 9; const MAX = 18;
const toX = (lng, z) => ((lng + 180) / 360) * T0 * 2 ** z;
const toY = (lat, z) => { const s = Math.sin((lat * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * T0 * 2 ** z; };
const toLng = (x, z) => (x / (T0 * 2 ** z)) * 360 - 180;
const toLat = (y, z) => { const n = Math.PI - (2 * Math.PI * y) / (T0 * 2 ** z); return (180 / Math.PI) * Math.atan(Math.sinh(n)); };
export const kmBetween = (a, b) => { const r = Math.PI / 180; const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
// OpenStreetMap asks every app to say who it is.
export const from = (uri) => (Platform.OS === 'web' ? { uri } : { uri, headers: { 'User-Agent': 'PickMeOwner-iPad/1.0 (pickmecafe.com.np)' } });

// The closest look that still shows every mark.
function fit(marks, w, h) {
  const la = marks.map((m) => m.lat); const ln = marks.map((m) => m.lng);
  const mid = { lat: (Math.min(...la) + Math.max(...la)) / 2, lng: (Math.min(...ln) + Math.max(...ln)) / 2 };
  let z = 16;
  while (z > MIN && (toX(Math.max(...ln), z) - toX(Math.min(...ln), z) > w - 90 || toY(Math.min(...la), z) - toY(Math.max(...la), z) > h - 90)) z -= 1;
  return { ...mid, z };
}
function Mark({ kind, label, x, y }) {
  const C = useC();
  const [Icon, bg] = { cafe: [I.Coffee, C.goldFill], home: [I.House, C.blue], rider: [I.Bike, C.ok] }[kind];
  return <View accessible accessibilityLabel={label} style={{ position: 'absolute', left: x - 17, top: y - 17, width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, borderWidth: 2, borderColor: C.card }}><Icon size={17} color={C.card} /></View>;
}
export function TileMap({ marks = [], at, onMove, still, height = 220, style }) {
  const C = useC();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [view, setView] = useState(at ? { ...at, z: at.z || 15 } : null);
  const dx = useSharedValue(0); const dy = useSharedValue(0);
  const key = marks.map((m) => `${m.kind}${m.lat.toFixed(4)},${m.lng.toFixed(4)}`).join('|');
  const auto = useMemo(() => (still && box.w && marks.length ? fit(marks, box.w, box.h) : null), [still, key, box]); // eslint-disable-line react-hooks/exhaustive-deps
  // Told to go somewhere else (a place found by its name).
  useEffect(() => { if (at) setView((v) => ({ lat: at.lat, lng: at.lng, z: at.z || (v ? v.z : 15) })); }, [at && at.lat, at && at.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  const v = still ? auto : view;
  const now = useRef(v); now.current = v;
  useEffect(() => { dx.set(0); dy.set(0); }, [v && v.lat, v && v.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  const move = (next) => { setView(next); if (onMove) onMove({ lat: next.lat, lng: next.lng }); };
  const zoom = (by) => { const c = now.current; const z = Math.max(MIN, Math.min(MAX, c.z + by)); if (z !== c.z) setView({ ...c, z }); };
  const pan = Gesture.Pan().runOnJS(true).onUpdate((e) => { dx.set(e.translationX); dy.set(e.translationY); })
    .onEnd((e) => { const c = now.current; move({ z: c.z, lat: toLat(toY(c.lat, c.z) - e.translationY, c.z), lng: toLng(toX(c.lng, c.z) - e.translationX, c.z) }); });
  const pinch = Gesture.Pinch().runOnJS(true).onEnd((e) => zoom(Math.round(Math.log2(e.scale || 1))));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: dx.get() }, { translateY: dy.get() }] }));
  const cx = v ? toX(v.lng, v.z) - box.w / 2 : 0; const cy = v ? toY(v.lat, v.z) - box.h / 2 : 0;
  const tiles = [];
  if (v && box.w) {
    const edge = still ? 0 : 1; const n = 2 ** v.z; // one more picture on each side, so a moving map has no holes
    for (let x = Math.floor(cx / T0) - edge; x <= Math.floor((cx + box.w) / T0) + edge; x += 1) for (let y = Math.floor(cy / T0) - edge; y <= Math.floor((cy + box.h) / T0) + edge; y += 1) if (y >= 0 && y < n) tiles.push({ x, y, u: `https://tile.openstreetmap.org/${v.z}/${((x % n) + n) % n}/${y}.png` });
  }
  const inside = (
    <Animated.View style={[{ flex: 1 }, slide]}>
      {tiles.map((t) => <Image key={t.u} source={from(t.u)} style={{ position: 'absolute', left: t.x * T0 - cx, top: t.y * T0 - cy, width: T0, height: T0, opacity: C.dark ? 0.75 : 1 }} accessibilityIgnoresInvertColors accessible={false} />)}
      {v ? marks.map((m) => <Mark key={m.kind} {...m} x={toX(m.lng, v.z) - cx} y={toY(m.lat, v.z) - cy} />) : null}
    </Animated.View>
  );
  return (
    <View onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={[{ height, borderRadius: R.md, overflow: 'hidden', backgroundColor: C.sunk }, style]} testID="map">
      {still ? inside : <GestureDetector gesture={Gesture.Simultaneous(pan, pinch)}><View style={{ flex: 1 }} accessible accessibilityLabel="Map. Move it until the pin is on the house">{inside}</View></GestureDetector>}
      {still ? null : (
        <>
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}><View style={{ marginBottom: 36 }}><I.MapPin size={40} color={C.card} fill={C.bad} strokeWidth={1.6} /></View></View>
          <View style={{ position: 'absolute', right: S.md, top: S.md, borderRadius: R.md, backgroundColor: C.card, overflow: 'hidden' }}><IconBtn icon={I.Plus} label="Closer" onPress={() => zoom(1)} testID="map-closer" /><IconBtn icon={I.Minus} label="Further away" onPress={() => zoom(-1)} /></View>
        </>)}
      <View pointerEvents="none" style={{ position: 'absolute', right: 0, bottom: 0, paddingHorizontal: S.sm, backgroundColor: C.card, borderTopLeftRadius: R.sm }}><Txt t="tiny" c="soft">© OpenStreetMap</Txt></View>
    </View>
  );
}
