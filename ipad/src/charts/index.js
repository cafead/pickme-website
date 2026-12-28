// The graphs. Thin lines, quiet grid, one axis, words in the text colours (never in the line's colour), a value where the
// finger is. Each has a spoken description, so VoiceOver reads the figures instead of "image".
import React, { useEffect, useId, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedReaction, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, Defs, Line as SLine, LinearGradient, Path, Stop } from 'react-native-svg';
import { S, R, T, thin, useC } from '../core/theme';
import { OUT } from '../core/motion';
import { adLabel, exact, h12, num, rs, rsShort, weekday } from '../core/format';

const APath = Animated.createAnimatedComponent(Path);
const useWidth = () => { const [w, setW] = useState(0); return [w, (e) => setW(Math.round(e.nativeEvent.layout.width))]; };
const nice = (max) => { if (max <= 0) return 1000; const p = 10 ** Math.floor(Math.log10(max)); const m = max / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };

// A figure that counts up to its value when it changes (about 12 steps, then still).
export function Count({ value, format = rs, style, ...rest }) {
  const reduced = useReducedMotion();
  const v = useSharedValue(reduced ? value : 0);
  const [shown, setShown] = useState(reduced ? value : 0);
  useEffect(() => { v.set(reduced ? value : withTiming(value || 0, { duration: 700, easing: OUT })); if (reduced) setShown(value); }, [value, reduced, v]);
  const step = Math.max(1, Math.abs((value || 0) - shown) / 12);
  useAnimatedReaction(() => v.get(), (now, was) => { if (was === null || Math.floor(now / step) !== Math.floor(was / step) || now === value) scheduleOnRN(setShown, now); }, [value, step]);
  const C = useC();
  return <Text accessibilityLabel={format(value)} style={thin(C, style)} {...rest}>{format(shown === value ? value : Math.round(shown))}</Text>;
}

// Sales through the day, adding up. today / before: 24 money totals by hour. `now` = the hour with its part (13.5), null for a day that is over.
export function SalesCurve({ today, before, now, from = 7, to = 21, height = 230, beforeName = 'Last week', todayName = 'Today' }) {
  const C = useC();
  const [w, onLayout] = useWidth();
  const [at, setAt] = useState(null);
  const id = useId().replace(/:/g, '');
  const reduced = useReducedMotion();
  const drawn = useSharedValue(reduced ? 1 : 0);
  useEffect(() => { if (w) drawn.set(reduced ? 1 : withDelay(120, withTiming(1, { duration: 900, easing: OUT }))); }, [w, reduced, drawn]);
  const g = useMemo(() => {
    const first = (list) => (list || []).findIndex((x) => x > 0);
    const last = (list) => (list || []).reduce((m, x, i) => (x > 0 ? i : m), -1);
    const a = Math.min(from, ...[first(today), first(before)].filter((x) => x >= 0));
    const b = Math.min(24, Math.max(to, last(today) + 1, last(before) + 1));
    const sum = (list, end) => { const out = [[a, 0]]; let t = 0; for (let h = a; h < Math.min(b, Math.ceil(end)); h += 1) { t += (list || [])[h] || 0; out.push([Math.min(h + 1, end), t]); } return out; };
    // The other day's line ends with its last sale: after closing time it would only run on flat.
    const T1 = sum(today, now === null || now === undefined ? b : Math.min(Math.max(now, a), b)); const T0 = before ? sum(before, Math.min(b, Math.max(a, last(before) + 1))) : [];
    const max = nice(Math.max(1, ...T1.map((p) => p[1]), ...T0.map((p) => p[1])));
    return { a, b, T1, T0, max };
  }, [today, before, now, from, to]);
  const L = 48, B = 24, TOP = 12, RIGHT = 12;
  const X = (h) => L + ((h - g.a) / (g.b - g.a)) * (w - L - RIGHT); const Y = (v) => TOP + (1 - v / g.max) * (height - TOP - B);
  // Straight between hours, rounded a little, never dipping below what was sold (monotone curve).
  const curve = (pts) => pts.map((p, i) => { const x = X(p[0]), y = Y(p[1]); if (!i) return `M${x},${y}`; const px = X(pts[i - 1][0]), py = Y(pts[i - 1][1]); const m = (px + x) / 2; return `C${m},${py} ${m},${y} ${x},${y}`; }).join('');
  const len = w * 1.6 + height * 2;
  const line = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - drawn.get()) }), [len]);
  const wash = useAnimatedProps(() => ({ fillOpacity: Math.max(0, drawn.get() * 2 - 1) }));
  const value = (pts, h) => { let v = null; for (let i = 1; i < pts.length; i += 1) if (h >= pts[i - 1][0] && h <= pts[i][0]) { const k = (h - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0] || 1); v = pts[i - 1][1] + k * (pts[i][1] - pts[i - 1][1]); } if (v === null && pts.length && h > pts[pts.length - 1][0]) v = pts[pts.length - 1][1]; return v; };
  const pick = (x) => { const h = g.a + ((x - L) / Math.max(1, w - L - RIGHT)) * (g.b - g.a); const hh = Math.round(Math.max(g.a, Math.min(g.b, h))); setAt((o) => (o === hh ? o : hh)); };
  const touch = Gesture.Pan().minDistance(0).activeOffsetX([-6, 6]).failOffsetY([-14, 14]).runOnJS(true).onBegin((e) => pick(e.x)).onUpdate((e) => pick(e.x)).onFinalize(() => setAt(null));
  const hover = Gesture.Hover().runOnJS(true).onUpdate((e) => pick(e.x)).onEnd(() => setAt(null));
  const end = g.T1[g.T1.length - 1]; const ticks = []; for (let h = g.a; h <= g.b; h += Math.ceil((g.b - g.a) / (w > 520 ? 7 : 4))) ticks.push(h);
  const atHour = at === null ? null : Math.min(at, end[0]); const v1 = at === null ? null : at <= Math.ceil(end[0]) ? value(g.T1, atHour) : null; const v0 = at === null || !before ? null : value(g.T0, at);
  return (
    <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={`${todayName}: ${rs(end[1])}${now ? ' so far' : ''}.${before ? ` ${beforeName}: ${rs(value(g.T0, end[0]) || 0)} by the same time, ${rs(g.T0[g.T0.length - 1][1])} in all.` : ''}`}>
      <GestureDetector gesture={Gesture.Simultaneous(touch, hover)}>
        <View style={{ height }} collapsable={false}>
          {w ? (
            <Svg width={w} height={height}>
              <Defs><LinearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={C.gold} stopOpacity={C.dark ? 0.3 : 0.22} /><Stop offset="1" stopColor={C.gold} stopOpacity={0} /></LinearGradient></Defs>
              {[0, 0.5, 1].map((k) => <SLine key={k} x1={L} x2={w - RIGHT} y1={Y(g.max * k)} y2={Y(g.max * k)} stroke={C.grid} strokeWidth={1} />)}
              {before && g.T0.length > 1 ? <Path d={curve(g.T0)} fill="none" stroke={C.before} strokeWidth={2} strokeLinecap="round" strokeDasharray="1.5,5" /> : null}
              {g.T1.length > 1 ? <APath animatedProps={wash} d={`${curve(g.T1)}L${X(end[0])},${Y(0)}L${X(g.a)},${Y(0)}Z`} fill={`url(#g${id})`} /> : null}
              {g.T1.length > 1 ? <APath animatedProps={line} d={curve(g.T1)} fill="none" stroke={C.gold} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${len},${len}`} /> : null}
              {at !== null ? <SLine x1={X(at)} x2={X(at)} y1={TOP} y2={Y(0)} stroke={C.faint} strokeWidth={1} /> : null}
              {v0 !== null && at !== null ? <Circle cx={X(at)} cy={Y(v0)} r={4} fill={C.before} stroke={C.card} strokeWidth={2} /> : null}
              {v1 !== null && at !== null ? <Circle cx={X(atHour)} cy={Y(v1)} r={5} fill={C.gold} stroke={C.card} strokeWidth={2} /> : null}
            </Svg>
          ) : null}
          {w && now && at === null && g.T1.length > 1 ? <Beat x={X(end[0])} y={Y(end[1])} color={C.gold} ring={C.card} still={reduced} /> : null}
          {w ? [0.5, 1].map((k) => <Text key={k} style={[T.tiny, { position: 'absolute', left: 0, width: L - 8, textAlign: 'right', top: Y(g.max * k) - 8, color: C.faint, fontVariant: ['tabular-nums'] }]} numberOfLines={1} maxFontSizeMultiplier={1.1}>{rsShort(g.max * k)}</Text>) : null}
          {w ? ticks.map((h) => <Text key={h} style={[T.tiny, { position: 'absolute', width: 60, textAlign: h === g.a ? 'left' : 'center', left: X(h) - (h === g.a ? 0 : 30), bottom: 0, color: C.faint }]} maxFontSizeMultiplier={1.1}>{h12(h)}</Text>) : null}
          {at !== null ? <Tip x={X(at)} w={w} title={`By ${h12(at)}`} rows={[v1 !== null && [C.gold, todayName, rs(v1)], v0 !== null && [C.before, beforeName, rs(v0)]].filter(Boolean)} /> : null}
        </View>
      </GestureDetector>
    </View>
  );
}
const BEAT = { from: { transform: [{ scale: 0.6 }], opacity: 0.5 }, to: { transform: [{ scale: 2.4 }], opacity: 0 } };
function Beat({ x, y, color, ring, still }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x - 7, top: y - 7, width: 14, height: 14 }}>
      {still ? null : <Animated.View style={{ position: 'absolute', width: 14, height: 14, borderRadius: R.pill, backgroundColor: color, animationName: BEAT, animationDuration: '2000ms', animationIterationCount: 'infinite', animationTimingFunction: 'ease-out' }} />}
      <View style={{ width: 14, height: 14, borderRadius: R.pill, backgroundColor: color, borderWidth: 2.5, borderColor: ring }} />
    </View>
  );
}
function Tip({ x, w, title, rows }) {
  const C = useC(); const W = 176;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: Math.max(0, Math.min(w - W, x > w / 2 ? x - W - 12 : x + 12)), width: W, padding: S.md, gap: S.xs, borderRadius: R.sm, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, boxShadow: '0 6px 18px rgba(33,26,19,0.12)' }}>
      <Text style={[T.tiny, { color: C.soft }]}>{title}</Text>
      {rows.map(([c, n, v]) => <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><View style={{ width: 10, height: 3, borderRadius: R.pill, backgroundColor: c }} /><Text style={[T.tiny, { color: C.soft, flex: 1 }]} numberOfLines={1}>{n}</Text><Text style={[T.tiny, { color: C.ink, fontWeight: '700', fontVariant: ['tabular-nums'] }]}>{v}</Text></View>)}
    </View>
  );
}

// Bars that grow from the floor. rows: [{ key, value, label, name }]; the last (or `on`) is the strong one.
export function Bars({ rows, height = 150, format = rs, on, onPick, name }) {
  const C = useC();
  const [w, onLayout] = useWidth();
  const [tip, setTip] = useState(null);
  const max = Math.max(1, ...rows.map((r) => r.value));
  const strong = on === undefined ? (rows[rows.length - 1] || {}).key : on;
  const each = rows.length ? w / rows.length : 0;
  const bar = Math.min(26, Math.max(4, each * 0.58));
  const i = rows.findIndex((r) => r.key === tip); const every = Math.max(1, Math.ceil(38 / Math.max(1, each)));
  return (
    <View onLayout={onLayout} accessibilityLabel={name}>
      <View style={{ height, flexDirection: 'row', alignItems: 'flex-end' }}>
        {w ? rows.map((r, n) => (
          <Pressable key={r.key} accessibilityRole={onPick ? 'button' : 'text'} accessibilityLabel={`${r.name || r.label}: ${format(r.value)}`} onPress={() => { setTip(r.key); if (onPick) onPick(r.key); }} onHoverIn={() => setTip(r.key)} onHoverOut={() => setTip(null)} style={{ width: each, height, alignItems: 'center', justifyContent: 'flex-end' }}>
            <Grow h={Math.max(r.value > 0 ? 4 : 2, (r.value / max) * (height - 34))} w={bar} n={n} color={r.value <= 0 ? C.line : r.key === strong ? C.gold : tip === r.key ? C.goldText : C.bar} />
            <Text style={[T.tiny, { color: r.key === strong ? C.ink : C.faint, fontWeight: r.key === strong ? '700' : '400', height: 20, marginTop: S.xs, width: each * every, textAlign: 'center' }]} numberOfLines={1} maxFontSizeMultiplier={1.1}>{(rows.length - 1 - n) % every === 0 ? r.label : ' '}</Text>
          </Pressable>
        )) : null}
      </View>
      {i >= 0 ? <Tip x={each * i + each / 2} w={w} title={rows[i].name || rows[i].label} rows={[[C.gold, rows[i].what || 'Sales', format(rows[i].value)], ...(rows[i].more || [])]} /> : null}
    </View>
  );
}
// The movement is written once, outside: a new one at each drawing starts the bars again from nothing (a bar was seen missing).
const GROW = { from: { transform: [{ scaleY: 0.02 }] }, to: { transform: [{ scaleY: 1 }] } };
const Grow = React.memo(function Grow({ h, w, n, color }) {
  const reduced = useReducedMotion();
  return <Animated.View style={{ width: w, height: h, borderTopLeftRadius: Math.min(R.xs, w / 2), borderTopRightRadius: Math.min(R.xs, w / 2), backgroundColor: color, transformOrigin: 'bottom', ...(reduced ? {} : { animationName: GROW, animationDuration: '520ms', animationDelay: `${Math.min(n, 20) * 22}ms`, animationFillMode: 'backwards', animationTimingFunction: 'ease-out' }) }} />;
});
// days: { '2026-12-28': { total, orders } }
export function DayBars({ days, height, onPick, on }) {
  const rows = Object.keys(days || {}).sort().map((d) => ({ key: d, value: days[d].total, label: weekday(d).slice(0, 2), name: `${weekday(d)}, ${adLabel(d)}`, more: days[d].orders !== undefined ? [['transparent', 'Orders', num(days[d].orders)]] : [] }));
  return <Bars rows={rows} height={height} onPick={onPick} on={on} name="Sales day by day" />;
}
export const HourBars = ({ hours, height, from = 7, to = 21, format = num }) => <Bars height={height} format={format} on={(hours || []).indexOf(Math.max(...(hours || [0])))} name="Orders by hour" rows={(hours || []).slice(from, to).map((v, k) => ({ key: k + from, value: v, label: h12(k + from).replace(' ', '').toLowerCase(), name: `${h12(k + from)} to ${h12(k + from + 1)}`, what: 'Orders' }))} />;

// A tiny line without axes, for beside a figure.
export function Spark({ values, w = 84, h = 28, color }) {
  const C = useC();
  if (!values || values.length < 2) return null;
  const hi = Math.max(...values), lo = Math.min(...values, 0); const x = (i) => 3 + (i / (values.length - 1)) * (w - 6); const y = (v) => 3 + (1 - (v - lo) / (hi - lo || 1)) * (h - 6);
  return <Svg width={w} height={h} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Path d={values.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join('')} fill="none" stroke={color || C.before} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /><Circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={3} fill={C.gold} /></Svg>;
}
// Parts of a whole: one bar and its list. parts: [{ name, value }] ; keeps the colour of a name through `order`.
// Ways to pay keep their colour everywhere, whatever their order in the set-up.
const WAYS = ['Cash', 'Fonepay', 'Card', 'eSewa'];
const ONLINE = ['Fonepay', 'eSewa', 'Card'];
export function Split({ parts, format = exact, order }) {
  const C = useC();
  const list = parts.filter((p) => p.value > 0); const all = list.reduce((t, p) => t + p.value, 0);
  const given = parts.map((p) => p.name); const names = order || (given.some((n) => WAYS.includes(n)) ? [...WAYS, ...given.filter((n) => !WAYS.includes(n))] : given); const color = (n) => (ONLINE.includes(n) ? C.blues[ONLINE.indexOf(n)] : C.series[names.indexOf(n)] || C.before); // online money is blue everywhere
  if (!all) return null;
  return (
    <View style={{ gap: S.md }}>
      <View style={{ flexDirection: 'row', gap: S.xxs, height: 12 }}>{list.map((p) => <Animated.View key={p.name} style={{ flexGrow: p.value, flexBasis: 0, minWidth: 4, borderRadius: R.xs, backgroundColor: color(p.name) }} />)}</View>
      <View style={{ gap: S.sm }}>{list.map((p) => <View key={p.name} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><View style={{ width: 10, height: 10, borderRadius: R.xs, backgroundColor: color(p.name) }} /><Text style={[T.small, { color: C.soft, flex: 1 }]} numberOfLines={1}>{p.name}</Text><Text style={[T.small, { color: C.faint, fontVariant: ['tabular-nums'] }]}>{Math.round((p.value / all) * 100)}%</Text><Text style={[T.small, { color: C.ink, fontWeight: '600', minWidth: 74, textAlign: 'right', fontVariant: ['tabular-nums'] }]}>{format(p.value)}</Text></View>)}</View>
    </View>
  );
}
// How much of something is left or done. value 0 to 1. tone: gold ok warn bad plain
export function Level({ value, tone = 'gold', h = 6, style }) {
  const C = useC(); const v = Math.max(0, Math.min(1, value || 0));
  return <View style={[{ height: h, borderRadius: h / 2, backgroundColor: C.sunk, overflow: 'hidden' }, style]}><Animated.View style={{ height: h, width: `${v * 100}%`, borderRadius: h / 2, backgroundColor: tone === 'plain' ? C.before : C[tone], transitionProperty: 'width', transitionDuration: 500, transitionTimingFunction: 'ease-out' }} /></View>;
}
// A ring of ticks, with words in the middle.
export function Gauge({ value, size = 120, children, tone = 'gold' }) {
  const C = useC(); const N = 40, r = size / 2, v = Math.max(0, Math.min(1, value || 0));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>{Array.from({ length: N }, (_, i) => { const a = (i / N) * 2 * Math.PI - Math.PI / 2; const on = i / N < v; return <SLine key={i} x1={r + Math.cos(a) * (r - 12)} y1={r + Math.sin(a) * (r - 12)} x2={r + Math.cos(a) * (r - 2)} y2={r + Math.sin(a) * (r - 2)} stroke={on ? C[tone] : C.line} strokeWidth={2.5} strokeLinecap="round" />; })}</Svg>
      {children}
    </View>
  );
}

