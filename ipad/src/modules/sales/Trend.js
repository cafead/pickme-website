// Sales over many days: a line for these days, a dotted one for the days they are compared with. The figures of the touched
// day are read out in the line above the graph, where the finger does not cover them.
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, Defs, Line as SLine, LinearGradient, Path, Stop } from 'react-native-svg';
import { S, T, useC } from '../../core/theme';
import { rs, rsShort } from '../../core/format';
import { Txt } from '../../ui';

const L = 44; const TOP = 10; const B = 22; const RIGHT = 8;
const top = (v) => { const p = 10 ** Math.floor(Math.log10(Math.max(1, v))); const m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };

// The line above a graph: what the colours mean, or the figures of the touched point.
export function ReadOut({ title, now, was, nowName, wasName, dotted }) {
  const C = useC();
  const Key = ({ color, name, value, dots }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
      <View style={{ flexDirection: 'row', gap: 2 }}>{dots ? [0, 1, 2].map((k) => <View key={k} style={{ width: 4, height: 3, borderRadius: 2, backgroundColor: color }} />) : <View style={{ width: 16, height: 3, borderRadius: 2, backgroundColor: color }} />}</View>
      <Txt t="small" c="soft">{name}</Txt>{value !== undefined ? <Txt t="small" style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>{value}</Txt> : null}
    </View>
  );
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: S.lg, rowGap: S.xxs, minHeight: 20 }}>{title ? <Txt t="small" style={{ fontWeight: '600' }}>{title}</Txt> : null}<Key color={C.gold} name={nowName} value={now} />{wasName ? <Key color={C.before} name={wasName} value={was} dots={dotted !== false} /> : null}</View>;
}

// points: [{ key, value, was, label (short, on the axis), name (full) }]
export function Trend({ points, nowName, wasName, height = 220, onPick }) {
  const C = useC(); const [w, setW] = useState(0); const [at, setAt] = useState(null);
  const max = useMemo(() => top(Math.max(1, ...points.map((p) => p.value), ...points.map((p) => p.was || 0))), [points]);
  const X = (i) => L + (points.length < 2 ? 0.5 : i / (points.length - 1)) * (w - L - RIGHT); const Y = (v) => TOP + (1 - v / max) * (height - TOP - B);
  const path = (get) => points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(get(p) || 0).toFixed(1)}`).join('');
  const pick = (x) => setAt(Math.max(0, Math.min(points.length - 1, Math.round(((x - L) / Math.max(1, w - L - RIGHT)) * (points.length - 1)))));
  const pan = Gesture.Pan().minDistance(0).activeOffsetX([-6, 6]).failOffsetY([-14, 14]).runOnJS(true).onBegin((e) => pick(e.x)).onUpdate((e) => pick(e.x));
  const hover = Gesture.Hover().runOnJS(true).onUpdate((e) => pick(e.x));
  const p = at === null ? null : points[at]; const every = Math.ceil(points.length / (w > 560 ? 7 : 4)); const line = path((q) => q.value);
  const sum = (f) => points.reduce((n, q) => n + (q[f] || 0), 0);
  React.useEffect(() => { setAt(null); }, [points]);
  React.useEffect(() => { if (onPick) onPick(p ? p.key : ''); }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ gap: S.sm }}>
      <ReadOut title={p && p.name} nowName={p ? 'Sold' : nowName} wasName={wasName && (p ? 'Before' : wasName)} now={p ? rs(p.value) : undefined} was={p ? rs(p.was) : undefined} />
      <View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} accessible accessibilityRole="image" accessibilityLabel={`${nowName}: ${rs(sum('value'))}.${wasName ? ` ${wasName}: ${rs(sum('was'))}.` : ''} The list shows each day.`}>
        <GestureDetector gesture={Gesture.Simultaneous(pan, hover)}>
          <View style={{ height }} collapsable={false} testID="trend">
            {w ? (
              <Svg width={w} height={height}>
                <Defs><LinearGradient id="trend" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={C.gold} stopOpacity={C.dark ? 0.26 : 0.18} /><Stop offset="1" stopColor={C.gold} stopOpacity={0} /></LinearGradient></Defs>
                {[0, 0.5, 1].map((k) => <SLine key={k} x1={L} x2={w - RIGHT} y1={Y(max * k)} y2={Y(max * k)} stroke={C.grid} strokeWidth={1} />)}
                {wasName ? <Path d={path((q) => q.was)} fill="none" stroke={C.before} strokeWidth={2} strokeLinecap="round" strokeDasharray="1.5,5" /> : null}
                <Path d={`${line}L${X(points.length - 1)},${Y(0)}L${X(0)},${Y(0)}Z`} fill="url(#trend)" /><Path d={line} fill="none" stroke={C.gold} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
                {p ? <SLine x1={X(at)} x2={X(at)} y1={TOP} y2={Y(0)} stroke={C.faint} strokeWidth={1} /> : null}
                {p && wasName ? <Circle cx={X(at)} cy={Y(p.was || 0)} r={4} fill={C.before} stroke={C.card} strokeWidth={2} /> : null}
                {p ? <Circle cx={X(at)} cy={Y(p.value)} r={5} fill={C.gold} stroke={C.card} strokeWidth={2} /> : null}
              </Svg>
            ) : null}
            {w ? [0.5, 1].map((k) => <Txt key={k} t="tiny" c="faint" maxFontSizeMultiplier={1.1} style={{ position: 'absolute', left: 0, width: L - 8, textAlign: 'right', top: Y(max * k) - 8, fontVariant: ['tabular-nums'] }}>{rsShort(max * k)}</Txt>) : null}
            {w ? points.map((q, i) => (i % every || (i > points.length - every / 2 && i !== points.length - 1) ? null : <Txt key={q.key} t="tiny" c="faint" numberOfLines={1} maxFontSizeMultiplier={1.1} style={[T.tiny, { position: 'absolute', bottom: 0, width: 72, left: Math.min(w - 72, Math.max(0, X(i) - 36)), textAlign: X(i) + 36 > w ? 'right' : 'center' }]}>{q.label}</Txt>)) : null}
          </View>
        </GestureDetector>
      </View>
    </View>
  );
}
