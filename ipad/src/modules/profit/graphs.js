// Two graphs only this part needs: from sales to profit in steps, and the days above or below zero.
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { S, useC } from '../../core/theme';
import { adLabel, rsShort, weekday } from '../../core/format';
import { Txt } from '../../ui';
import { money } from './bits';

const useWidth = () => { const [w, setW] = useState(0); return [w, (e) => setW(Math.round(e.nativeEvent.layout.width))]; };
const GROW = { from: { transform: [{ scaleY: 0.02 }] }, to: { transform: [{ scaleY: 1 }] } };
function Bar({ top, h, w, x, color, n, up = true, dim }) {
  const still = useReducedMotion(); const r = Math.min(4, h / 2);
  return <Animated.View style={{ position: 'absolute', left: x, top, width: w, height: h, backgroundColor: color, opacity: dim ? 0.55 : 1, borderTopLeftRadius: up ? r : 0, borderTopRightRadius: up ? r : 0, borderBottomLeftRadius: up ? 0 : r, borderBottomRightRadius: up ? 0 : r, transformOrigin: up ? 'bottom' : 'top', ...(still ? {} : { animationName: GROW, animationDuration: '280ms', animationDelay: `${Math.min(n, 14) * 30}ms`, animationFillMode: 'both', animationTimingFunction: 'ease-out' }) }} />;
}

// steps: [{ id, name, value, kind: 'start' | 'less' | 'end', about }]. Each step begins where the one before it ended. The words
// about the pressed step stand under the graph, so nothing is hidden behind a finger.
export function Steps({ steps, height = 240, hint }) {
  const C = useC();
  const [w, onLayout] = useWidth(); const [held, setHeld] = useState(null); const [under, setUnder] = useState(null); const on = under || held; // pressed, or under the trackpad's pointer
  let run = 0;
  const bars = steps.map((s) => { const from = s.kind === 'less' ? run : 0; const to = s.kind === 'less' ? run - s.value : s.value; run = to; return { ...s, hi: Math.max(from, to), lo: Math.min(from, to), to }; });
  const hi = Math.max(1, ...bars.map((b) => b.hi)); const lo = Math.min(0, ...bars.map((b) => b.lo));
  const TOP = 32, FOOT = lo < 0 ? 32 : 4; const y = (v) => TOP + ((hi - v) / (hi - lo)) * (height - TOP - FOOT);
  const each = w / bars.length; const bw = Math.min(64, each * 0.6);
  const color = (b) => (b.kind === 'start' ? C.gold : b.kind === 'less' ? C.before : b.value < 0 ? C.bad : b.calm ? C.before : C.ok);
  const pick = bars.find((b) => b.id === on);
  return (
    <View onLayout={onLayout} style={{ gap: S.sm }}>
      <View style={{ height }}>
        {w ? <View style={{ position: 'absolute', left: 0, right: 0, top: y(0), height: 1, backgroundColor: C.line }} /> : null}
        {w ? bars.map((b, i) => (i < bars.length - 1 ? <View key={`l${b.id}`} style={{ position: 'absolute', left: each * i + (each + bw) / 2, width: each - bw, top: y(b.to), height: 1, backgroundColor: C.faint, opacity: 0.6 }} /> : null)) : null}
        {w ? bars.map((b, i) => { const down = b.kind === 'end' && b.value < 0; return <Bar key={b.id} n={i} x={each * i + (each - bw) / 2} w={bw} top={y(b.hi)} h={Math.max(2, y(b.lo) - y(b.hi))} color={color(b)} up={!down} dim={on && on !== b.id} />; }) : null}
        {w ? bars.map((b, i) => { const down = b.kind === 'end' && b.value < 0; return <Txt key={`v${b.id}`} t="small" center numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ position: 'absolute', left: each * i, width: each, top: down ? y(b.lo) + S.sm : y(b.hi) - 20 - S.sm, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{b.kind === 'less' && b.value > 0 ? `-${w < 520 ? rsShort(b.value) : money(b.value)}` : w < 520 ? (b.value < 0 ? `-${rsShort(-b.value)}` : rsShort(b.value)) : money(b.value)}</Txt>; }) : null}
        {w ? bars.map((b, i) => <Pressable key={`p${b.id}`} accessibilityRole="button" accessibilityLabel={`${b.name}: ${money(b.value)}. ${b.about || ''}`} onPress={() => setHeld(held === b.id ? null : b.id)} onHoverIn={() => setUnder(b.id)} onHoverOut={() => setUnder(null)} style={{ position: 'absolute', left: each * i, width: each, top: 0, bottom: 0 }} testID={`step-${b.id}`} />) : null}
      </View>
      <View style={{ flexDirection: 'row' }}>{bars.map((b) => <Txt key={b.id} t="small" c={on === b.id ? 'ink' : 'soft'} center style={{ flex: 1, paddingHorizontal: S.xxs }} maxFontSizeMultiplier={1.2}>{b.name}</Txt>)}</View>
      <Txt t="small" c={pick ? 'soft' : 'faint'} center style={{ minHeight: 19 }}>{pick ? pick.about : hint}</Txt>
    </View>
  );
}

// days: [{ day, profit, sales }]. Up = profit, down = loss.
export function DayProfit({ sure = true, days, on, onPick, height = 170 }) {
  const C = useC();
  const [w, onLayout] = useWidth(); const [tip, setTip] = useState(null);
  const hi = Math.max(0, ...days.map((d) => d.profit)); const lo = Math.min(0, ...days.map((d) => d.profit)); const span = hi - lo || 1;
  const LEFT = 48, FOOT = 20, TOP = 8; const y = (v) => TOP + ((hi - v) / span) * (height - TOP - FOOT);
  const each = (w - LEFT) / days.length; const bw = Math.min(24, Math.max(4, each * 0.6)); const every = Math.max(1, Math.ceil(28 / Math.max(1, each)));
  const tall = (d) => Math.max(d.profit ? 3 : 1, Math.abs(y(d.profit) - y(0)));
  const shown = days.find((d) => d.day === tip) || days.find((d) => d.day === on) || days[days.length - 1];
  return (
    <View style={{ gap: S.sm }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: S.md }}><Txt t="small" style={{ fontWeight: '600' }}>{weekday(shown.day)}, {adLabel(shown.day)}</Txt><Txt t="small" c={shown.profit < 0 ? 'bad' : sure ? 'ok' : 'ink'} style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{!sure ? (shown.profit < 0 ? 'Short of' : 'Left so far') : shown.profit < 0 ? 'Loss' : 'Profit'} {money(Math.abs(shown.profit))}</Txt><Txt t="small" c="soft" style={{ fontVariant: ['tabular-nums'] }}>of {money(shown.sales)} sales</Txt></View>
      <View onLayout={onLayout} style={{ height }}>
        {w ? [hi, 0, lo].filter((v, i) => i === 1 || Math.abs(y(v) - y(0)) > 16).map((v) => <React.Fragment key={v}><View style={{ position: 'absolute', left: LEFT, right: 0, top: y(v), height: 1, backgroundColor: v === 0 ? C.faint : C.grid }} /><Txt t="tiny" c="faint" maxFontSizeMultiplier={1.1} style={{ position: 'absolute', left: 0, width: LEFT - 8, textAlign: 'right', top: y(v) - 8, fontVariant: ['tabular-nums'] }}>{v < 0 ? `-${rsShort(-v)}` : rsShort(v)}</Txt></React.Fragment>) : null}
        {w ? days.map((d, i) => <Bar key={d.day} n={i} x={LEFT + each * i + (each - bw) / 2} w={bw} top={d.profit >= 0 ? y(0) - tall(d) : y(0) + 1} h={tall(d)} color={d.profit < 0 ? C.bad : sure ? C.ok : C.before} up={d.profit >= 0} dim={shown.day !== d.day} />) : null}
        {w ? days.map((d, i) => <Pressable key={`p${d.day}`} accessibilityRole="button" accessibilityLabel={`${adLabel(d.day)}: ${d.profit < 0 ? 'loss' : sure ? 'profit' : 'left so far'} ${money(Math.abs(d.profit))}`} onPress={() => onPick(d.day)} onHoverIn={() => setTip(d.day)} onHoverOut={() => setTip(null)} style={{ position: 'absolute', left: LEFT + each * i, width: each, top: 0, bottom: 0, justifyContent: 'flex-end' }}>{(days.length - 1 - i) % every === 0 ? <Txt t="tiny" c={shown.day === d.day ? 'ink' : 'faint'} center numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ marginHorizontal: -8 }}>{days.length > 14 ? String(Number(d.day.slice(8))) : weekday(d.day).slice(0, 2)}</Txt> : null}</Pressable>) : null}
      </View>
    </View>
  );
}
