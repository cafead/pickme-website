// When the cafe is busy: an average week, each weekday by hour. One colour, darker = more. Sliding a finger reads each square.
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { S, useC } from '../../core/theme';
import { h12, plural, rs } from '../../core/format';
import { Seg, Txt } from '../../ui';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const STEPS = [0, 0.16, 0.34, 0.54, 0.76, 1]; const LEFT = 40; const CELL = 30; const GAP = 2;
export function WeekMap({ week }) {
  const C = useC(); const [what, setWhat] = useState('totals'); const [w, setW] = useState(0); const [on, setOn] = useState(null);
  const m = useMemo(() => {
    const busy = Array.from({ length: 24 }, (_, h) => h).filter((h) => week.orders.some((r) => r[h] > 0)); const from = Math.min(...busy, 23); const to = Math.max(...busy, 0);
    const cells = week[what].flatMap((r, d) => r.map((v, h) => ({ d, h, v }))); const best = cells.reduce((a, b) => (b.v > a.v ? b : a), { v: 0 });
    return { from, to, hours: Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i), max: best.v, best };
  }, [week, what]);
  if (!m.max) return null;
  const each = w ? (w - LEFT) / m.hours.length : 0; const step = (v) => (v <= 0 ? 0 : Math.min(5, Math.max(1, Math.ceil((v / m.max) * 5))));
  const say = (c) => `${DAYS[c.d]}, ${h12(c.h)} to ${h12((c.h + 1) % 24)}`;
  const pick = (e) => { const h = m.hours[Math.floor((e.x - LEFT) / each)]; const d = Math.floor(e.y / (CELL + GAP)); if (h !== undefined && d >= 0 && d < 7) setOn((o) => (o && o.d === d && o.h === h ? o : { d, h })); };
  const pan = Gesture.Pan().minDistance(0).activeOffsetX([-6, 6]).failOffsetY([-14, 14]).runOnJS(true).onBegin(pick).onUpdate(pick); const hover = Gesture.Hover().runOnJS(true).onUpdate(pick);
  const c = on || m.best; const every = each >= 42 ? 1 : each >= 21 ? 2 : 3;
  return (
    <View style={{ gap: S.md }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, alignItems: 'center' }}>
        <View style={{ flexGrow: 1, flexBasis: 220 }}>
          <Txt t="strong">{on ? say(c) : `Busiest: ${say(c)}`}</Txt>
          <Txt t="small" c="soft">{week.days[c.d] ? `${rs(week.totals[c.d][c.h])} and ${plural(week.orders[c.d][c.h], 'sale')} on an average ${DAYS[c.d]}` : `No ${DAYS[c.d]} with sales in these days`}</Txt>
        </View>
        <Seg small value={what} onChange={setWhat} options={[['totals', 'Money'], ['orders', 'Sales']]} />
      </View>
      <GestureDetector gesture={Gesture.Simultaneous(pan, hover)}>
        <View testID="week-map" collapsable={false} onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))} accessible accessibilityRole="image" accessibilityLabel={`An average week by hour. Busiest: ${say(m.best)}.`} style={{ gap: GAP }}>
          {w ? DAYS.map((name, d) => (
            <View key={name} style={{ flexDirection: 'row', alignItems: 'center', height: CELL }}>
              <Txt t="tiny" c={c.d === d ? 'ink' : 'soft'} style={{ width: LEFT }} maxFontSizeMultiplier={1.1}>{name.slice(0, 3)}</Txt>
              {m.hours.map((h) => { const k = step(week[what][d][h]); const me = c.d === d && c.h === h; return (
                <View key={h} style={{ width: each - GAP, marginRight: GAP, height: CELL, borderRadius: 5, backgroundColor: C.sunk, overflow: 'hidden', borderWidth: me ? 2 : 0, borderColor: C.ink }}>{k ? <View style={{ flex: 1, backgroundColor: C.gold, opacity: STEPS[k] }} /> : null}</View>); })}
            </View>
          )) : null}
          <View style={{ height: 18 }}>{w ? m.hours.map((h, i) => (i % every ? null : <Txt key={h} t="tiny" c="faint" center maxFontSizeMultiplier={1.1} numberOfLines={1} style={{ position: 'absolute', width: 44, left: LEFT + each * i + each / 2 - 22 }}>{h12(h).replace(' ', '').toLowerCase()}</Txt>)) : null}</View>
        </View>
      </GestureDetector>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}><Txt t="tiny" c="faint" style={{ marginRight: S.xs }}>Quiet</Txt>{STEPS.map((o, i) => <View key={o} style={{ width: 18, height: 10, borderRadius: 3, backgroundColor: C.sunk, overflow: 'hidden' }}>{i ? <View style={{ flex: 1, backgroundColor: C.gold, opacity: o }} /> : null}</View>)}<Txt t="tiny" c="faint" style={{ marginLeft: S.xs }}>Busy</Txt></View>
    </View>
  );
}
