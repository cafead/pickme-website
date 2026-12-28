// How the price of one thing moved: steps, because a price holds until the next bill. A finger on it reads each bill.
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { R, S, useC } from '../../core/theme';
import { adLabel } from '../../core/format';
import { Txt } from '../../ui';
import { day, rp } from './data';

const H = 170, LEFT = 64, RIGHT = 14, TOP = 12, BOTTOM = 24;
// rows: [{ date, price, supplier, supplierId }] from old to new.
export default function PriceLine({ rows, unit, name }) {
  const C = useC();
  const [w, setW] = useState(0); const [at, setAt] = useState(null);
  const shops = useMemo(() => [...new Set(rows.map((r) => r.supplierId))], [rows]);
  const color = (r) => C.series[shops.indexOf(r.supplierId)] || C.before;
  const prices = rows.map((r) => r.price); const hi0 = Math.max(...prices), lo0 = Math.min(...prices); const room = Math.max((hi0 - lo0) * 0.18, hi0 * 0.03);
  const hi = hi0 + room, lo = Math.max(0, lo0 - room); const t0 = Date.parse(rows[0].date), t1 = Date.parse(rows[rows.length - 1].date);
  const X = (r) => (t1 === t0 ? LEFT + (w - LEFT - RIGHT) / 2 : LEFT + ((Date.parse(r.date) - t0) / (t1 - t0)) * (w - LEFT - RIGHT)); const Y = (v) => TOP + (1 - (v - lo) / (hi - lo || 1)) * (H - TOP - BOTTOM);
  const path = rows.map((r, i) => (i ? `L${X(r)},${Y(rows[i - 1].price)}L${X(r)},${Y(r.price)}` : `M${X(r)},${Y(r.price)}`)).join('');
  const pick = (x) => { let best = 0; rows.forEach((r, i) => { if (Math.abs(X(r) - x) < Math.abs(X(rows[best]) - x)) best = i; }); setAt((o) => (o === best ? o : best)); };
  const touch = Gesture.Pan().minDistance(0).activeOffsetX([-6, 6]).failOffsetY([-14, 14]).runOnJS(true).onBegin((e) => pick(e.x)).onUpdate((e) => pick(e.x));
  const hover = Gesture.Hover().runOnJS(true).onUpdate((e) => pick(e.x));
  const r = rows[at === null || !rows[at] ? rows.length - 1 : at]; const marks = [hi0, ...(hi0 > lo0 ? [lo0] : [])];
  return (
    <View style={{ gap: S.sm }}>
      <View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} accessible accessibilityRole="image" accessibilityLabel={`The price of ${name}: ${rows.map((q) => `${day(q.date)} ${rp(q.price)}`).join(', ')}`}>
        <GestureDetector gesture={Gesture.Simultaneous(touch, hover)}>
          <View style={{ height: H }} collapsable={false}>
            {w ? <Svg width={w} height={H}>
              {marks.map((m) => <Line key={m} x1={LEFT} x2={w - RIGHT} y1={Y(m)} y2={Y(m)} stroke={C.grid} strokeWidth={1} />)}
              <Path d={path} fill="none" stroke={C.gold} strokeWidth={2} strokeLinejoin="round" />
              <Line x1={X(r)} x2={X(r)} y1={TOP} y2={H - BOTTOM} stroke={C.line} strokeWidth={1} />
              {rows.map((q, i) => <Circle key={i} cx={X(q)} cy={Y(q.price)} r={q === r ? 6 : 4} fill={color(q)} stroke={C.card} strokeWidth={2} />)}
            </Svg> : null}
            {w ? marks.map((m) => <Txt key={m} t="tiny" c="faint" maxFontSizeMultiplier={1.1} style={{ position: 'absolute', left: 0, width: LEFT - S.sm, textAlign: 'right', top: Y(m) - 8 }} numberOfLines={1}>{rp(m)}</Txt>) : null}
            {w ? <Txt t="tiny" c="faint" maxFontSizeMultiplier={1.1} style={{ position: 'absolute', left: LEFT, bottom: 0 }}>{day(rows[0].date)}</Txt> : null}
            {w && rows.length > 1 ? <Txt t="tiny" c="faint" maxFontSizeMultiplier={1.1} style={{ position: 'absolute', right: 0, bottom: 0 }}>{day(rows[rows.length - 1].date)}</Txt> : null}
          </View>
        </GestureDetector>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><View style={{ width: 10, height: 10, borderRadius: R.pill, backgroundColor: color(r) }} /><Txt t="small" c="soft" style={{ flex: 1 }}>{day(r.date)} ({adLabel(r.date)}), {r.supplier}</Txt><Txt t="strong">{rp(r.price)} for one {unit}</Txt></View>
    </View>
  );
}
