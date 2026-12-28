// Santa's wheel: the drawing and how it turns. The cafe's server picks the prize; the wheel only turns to land on it.
// While looking, it makes a sample turn that is worth nothing.
import React, { useContext, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { runOnJS } from 'react-native-worklets';
import { Btn, Icons as I, Txt } from '../../ui';
import { S } from '../../core/theme';
import { Active } from '../../core/live';
import { ask } from './client';
import { useShop } from './store';

// The prizes of both kinds of wheel, spread around it. Slice sizes follow the server's real chances.
const EVERY = ['p5', 'p10', 'p5b', 'p50', 'p5', 'p10', 'p5b'];
const PIECES = { again: 6, p5: 3, p10: 2, p50: 1 };
const PAINT = { again: ['#0F3D2B', '#F3E3B5'], p5: ['#7E1219', '#FFFFFF'], p5b: ['#0F3D2B', '#F3E3B5'], p10: ['#C9A24A', '#2A1D12'], p50: ['#FFD34D', '#7E1219'] };
const tierOf = (k) => (k === 'p5b' ? 'p5' : k);

export function slicesOf(odds) {
  const by = Object.fromEntries((odds || []).map((o) => [o.tier, o]));
  let keys = EVERY.filter((k) => by[tierOf(k)]);
  if (by.again) keys = ['p5', 'again', 'p10', 'again', 'p50', 'again', 'p5', 'again', 'p10', 'again', 'p5', 'again'].filter((k) => by[k]);
  const count = {};
  keys.forEach((k) => { count[tierOf(k)] = (count[tierOf(k)] || 0) + 1; });
  const total = (odds || []).reduce((n, o) => n + o.chances, 0) || 100;
  let at = 0;
  return keys.map((k) => { const o = by[tierOf(k)]; const size = (o.chances / (by.again ? PIECES[k] || count[k] : count[tierOf(k)]) / total) * 360; const one = { tier: tierOf(k), paint: k, percent: o.percent, start: at, size }; at += size; return one; });
}
function turnTo(slices, tier, still) {
  const mine = slices.filter((x) => x.tier === tier);
  const one = mine[Math.floor(Math.random() * mine.length)] || slices[0];
  const inside = one.size < 10 ? one.size / 2 : one.size * (0.25 + Math.random() * 0.5);
  return 360 * (still ? 1 : 7) + ((360 - (one.start + inside)) % 360);
}
export function useWheel() {
  const on = useContext(Active);
  const s = useShop();
  const [w, setW] = useState(null);
  useEffect(() => {
    let here = true;
    if (on && s.device) ask(`/api/spin?device=${s.device}`).then((x) => { if (here) setW(x); }).catch(() => {});
    return () => { here = false; };
  }, [on, s.device, s.account && s.account.me && s.account.me.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return w;
}

const D = 280;
const at = (deg, r) => { const a = ((deg - 90) * Math.PI) / 180; return [D / 2 + r * Math.cos(a), D / 2 + r * Math.sin(a)]; };
// getPrize() gives { tier } from the server; done(prize) runs once the wheel stands still.
export function Wheel({ odds, getPrize, done, looking }) {
  const still = useReducedMotion();
  const turn = useSharedValue(0);
  const slices = React.useMemo(() => slicesOf(odds), [odds]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const got = useRef(null);
  const landed = () => { setBusy(false); done(got.current); };
  const go = async () => {
    setErr(''); setBusy(true);
    try {
      got.current = looking ? { tier: slices[Math.floor(Math.random() * slices.length)].tier, sample: true } : await getPrize();
      turn.value = 0;
      turn.value = withTiming(turnTo(slices, got.current.tier, still), { duration: still ? 900 : 5200, easing: Easing.bezier(0.1, 0.7, 0.12, 1) }, (end) => { if (end) runOnJS(landed)(); });
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  const R1 = D / 2 - 14;
  return (
    <View style={{ alignItems: 'center', gap: S.md }}>
      <View accessibilityLabel="Santa's wheel" style={{ width: D, height: D + 12, paddingTop: 12 }}>
        <Animated.View style={[{ width: D, height: D }, style]}>
          <Svg width={D} height={D}>
            <Circle cx={D / 2} cy={D / 2} r={D / 2} fill="#C9A24A" />
            {Array.from({ length: 20 }, (_, n) => { const [x, y] = at(n * 18, D / 2 - 7); return <Circle key={n} cx={x} cy={y} r={3} fill={n % 2 ? '#E05A4E' : '#FFE9A8'} />; })}
            {slices.map((x, n) => { const [a, b] = at(x.start, R1); const [c, d] = at(x.start + x.size, R1); return <Path key={n} d={`M${D / 2} ${D / 2}L${a} ${b}A${R1} ${R1} 0 ${x.size > 180 ? 1 : 0} 1 ${c} ${d}Z`} fill={PAINT[x.paint][0]} stroke="#8A6A2A" strokeWidth={0.8} />; })}
            {slices.map((x, n) => { const m = x.start + x.size / 2; const [a, b] = at(m, x.size < 10 ? R1 - 10 : R1 * 0.66); return <G key={n} rotation={m} origin={`${a}, ${b}`}>{x.size < 10 ? <Circle cx={a} cy={b} r={13} fill={PAINT.p50[0]} stroke="#8A6A2A" /> : null}<SvgText x={a} y={b + 5} fill={PAINT[x.paint][1]} fontSize={x.size < 10 ? 10 : x.tier === 'again' ? 11 : 17} fontWeight="800" textAnchor="middle">{x.tier === 'again' ? 'Again' : `${x.percent}%`}</SvgText></G>; })}
            <Circle cx={D / 2} cy={D / 2} r={26} fill="#7E1219" stroke="#C9A24A" strokeWidth={3} />
          </Svg>
        </Animated.View>
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: D / 2 - 13 }}><Svg width={26} height={24}><Path d="M0 0H26L13 24Z" fill="#7E1219" stroke="#C9A24A" strokeWidth={1.5} /></Svg></View>
      </View>
      <Btn kind="main" icon={looking ? I.Eye : I.Gift} title={looking ? 'Try how it turns' : 'Spin now'} busy={busy} onPress={() => { go(); }} testID="spin-go" />
      {err ? <Txt t="small" c="bad" center>{err}</Txt> : null}
    </View>
  );
}
