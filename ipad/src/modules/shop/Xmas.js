// The Christmas look customers get while the website's switch is on and its dates run: a garland with lights and falling snow.
// Drawn here, so it costs nothing to load. The colours belong to the drawing, not to the app's theme.
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { today } from '../../core/format';
import { useC } from '../../core/theme';
import { useShop } from './store';

const NAMES = { velvetroyal: 'Velvet and royal red', velvet: 'Green velvet', royal: 'Royal red', frost: 'Frost', noel: 'Noel' };
const PINE = '#2F5D3A', PINE2 = '#4C7C52', RED = '#A3121B', GOLD = '#D9B25A', WARM = '#FFE3A0', SNOW = '#FFFFFF', SNOW_EDGE = '#C9D3DF';

// What the website shows today: { name, snow, garland } or null.
export function xmasOf(c) {
  const x = c && c.christmas;
  if (!x || !x.on || (x.from && today() < x.from) || (x.to && today() > x.to)) return null;
  return { name: NAMES[x.look] || NAMES.velvetroyal, snow: x.snow !== false, garland: x.garland !== false };
}
function useXmas() {
  const s = useShop();
  if (!s.content || s.xmas === 'off') return null;
  return s.xmas === 'on' ? { snow: true, garland: true } : xmasOf(s.content);
}

const SWAG = 130;
export function XmasTop() {
  const x = useXmas();
  const [w, setW] = useState(0);
  if (!x || !x.garland) return null;
  const n = Math.ceil(w / SWAG);
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: 44 }}>
      {w ? <Svg width={w} height={44}>{Array.from({ length: n }, (_, i) => <Swag key={i} x={i * SWAG} i={i} />)}</Svg> : null}
    </View>
  );
}
function Swag({ x, i }) {
  const at = (t) => [x + t * SWAG, 6 + 22 * 4 * t * (1 - t)];
  const needles = [];
  for (let k = 0; k <= 26; k += 1) { const [a, b] = at(k / 26); const s = k % 2 ? 1 : -1; needles.push(`M${a} ${b}l${-5 + (k % 3)} ${7 * s}M${a} ${b}l${5 - (k % 3)} ${6 * s}`); }
  return (
    <G>
      <Path d={needles.join('')} stroke={PINE} strokeWidth={2.4} strokeLinecap="round" />
      <Path d={needles.filter((_, k) => k % 2).join('')} stroke={PINE2} strokeWidth={1.4} strokeLinecap="round" />
      {[0.18, 0.36, 0.64, 0.82].map((t, k) => { const [a, b] = at(t); return <G key={t}><Circle cx={a} cy={b + 4} r={4.5} fill={WARM} opacity={0.45} /><Circle cx={a} cy={b + 4} r={2} fill={k % 2 ? GOLD : WARM} /></G>; })}
      <Circle cx={at(0.5)[0]} cy={at(0.5)[1] + 8} r={5.5} fill={i % 2 ? GOLD : RED} />
      <Path d={`M${x} 6c-9 -7 -12 3 0 1c12 2 9 -8 0 -1l-5 11M${x} 6l5 11`} stroke={RED} strokeWidth={3} fill="none" strokeLinecap="round" />
    </G>
  );
}

export function XmasSnow() {
  const x = useXmas();
  const still = useReducedMotion();
  const C = useC();
  const [box, setBox] = useState(null);
  const flakes = useMemo(() => Array.from({ length: 12 }, (_, i) => ({ left: (i * 37 + 11) % 100, r: 2 + (i % 3), sec: 11 + (i * 7) % 9, wait: -((i * 5) % 20), sway: i % 2 ? 24 : -24 })), []);
  if (!x || !x.snow || still) return null;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onLayout={(e) => setBox(e.nativeEvent.layout)} style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      {box ? flakes.slice(0, box.width < 480 ? 6 : 12).map((f, i) => (
        <Animated.View key={i} style={{ position: 'absolute', top: -10, left: `${f.left}%`, width: f.r * 2, height: f.r * 2, borderRadius: f.r, backgroundColor: SNOW, borderWidth: C.dark ? 0 : 0.5, borderColor: SNOW_EDGE, opacity: 0.7,
          animationName: { from: { transform: [{ translateY: 0 }, { translateX: 0 }] }, to: { transform: [{ translateY: box.height + 20 }, { translateX: f.sway }] } }, animationDuration: `${f.sec}s`, animationDelay: `${f.wait}s`, animationIterationCount: 'infinite', animationTimingFunction: 'linear' }} />
      )) : null}
    </View>
  );
}
