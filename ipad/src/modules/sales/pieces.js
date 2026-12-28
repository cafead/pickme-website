// Small pieces of the Sales pages: a figure with its change, and parts of a whole beside the days before.
import React, { useState } from 'react';
import { View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { rs } from '../../core/format';
import { Bars, Press, Txt, Icons as I } from '../../ui';

// "12% more" or "8% less" than before. `calm`: neither good nor bad (discounts, cancelled), so no green or red.
export function changeOf(now, was) {
  if (!was && !now) return { text: 'Same as before', dir: 0 };
  if (!was) return { text: 'None before', dir: 0 };
  const p = Math.round(((now - was) / was) * 100);
  if (!p) return { text: 'Same as before', dir: 0 };
  return { text: p >= 200 ? `${Math.round((now / was) * 10) / 10} times as much` : `${Math.abs(p)}% ${p > 0 ? 'more' : 'less'}`, dir: p > 0 ? 1 : -1 };
}
export function Change({ now, was, calm, t = 'small', than }) {
  const C = useC(); const { text, dir } = changeOf(now, was); const c = !dir ? 'faint' : calm ? 'soft' : dir > 0 ? 'ok' : 'bad'; const Icon = dir > 0 ? I.ArrowUp : I.ArrowDown;
  if (was === undefined || (!now && !was)) return null; // nothing to compare with
  return <View style={{ flexDirection: 'row', gap: S.xs }}>{dir ? <View style={{ flexShrink: 0, marginTop: t === 'tiny' ? 1 : 3 }}><Icon size={14} color={C[c]} strokeWidth={2.4} /></View> : null}<Txt t={t} c={c} style={{ fontWeight: '600', flexShrink: 1 }}>{than ? versus(now, was, than) : text}</Txt></View>;
}
// The same as a sentence: "54% more than Rs 21,445 on Sunday".
const versus = (now, was, than) => { const { text, dir } = changeOf(now, was); return !dir ? `The same as ${than}` : /times/.test(text) ? `${text} as ${than}` : `${text} than ${than}`; };
// Grey label, big figure, small caption.
export function Figure({ label, value, note, now, was, calm, onPress }) {
  const inside = (
    <>
      <Txt t="small" c="soft">{label}</Txt>
      <Txt t="figureSmall" adjustsFontSizeToFit numberOfLines={1} minimumFontScale={0.7}>{value}</Txt>
      {now !== undefined ? <Change now={now} was={was} calm={calm} t="tiny" /> : null}
      {note ? <Txt t="tiny" c="faint">{note}</Txt> : null}
    </>
  );
  const box = { gap: S.xxs, minHeight: 72 };
  return onPress ? <Press still onPress={onPress} label={`${label}: ${value}. ${note || ''}`} style={box}>{inside}</Press> : <View accessible style={box}>{inside}</View>;
}
// Parts of a whole: a bar for each, in the order given, its share, and the change (`plain` leaves the change out). parts: [{ key, name, orders, total, was }]
export function Shares({ parts, unit = 'sale', plain }) {
  const C = useC(); const all = parts.reduce((n, p) => n + p.total, 0); const top = Math.max(1, ...parts.map((p) => p.total));
  return (
    <View style={{ gap: S.md }}>
      {parts.map((p) => (
        <View key={p.key} accessible accessibilityLabel={`${p.name}: ${rs(p.total)}, ${p.orders} ${unit}s${plain ? '' : `, ${changeOf(p.total, p.was).text}`}`} style={{ gap: S.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.sm }}><Txt t="small" style={{ flex: 1, fontWeight: '600' }}>{p.name}</Txt><Txt t="small" style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{rs(p.total)}</Txt></View>
          <View style={{ height: 8, borderRadius: R.xs, backgroundColor: C.sunk, overflow: 'hidden' }}><View style={{ height: 8, width: `${(p.total / top) * 100}%`, borderRadius: R.xs, backgroundColor: C.gold }} /></View>
          <View style={{ flexDirection: 'row', gap: S.sm }}><Txt t="tiny" c="faint" style={{ flex: 1 }}>{all ? Math.round((p.total / all) * 100) : 0}% of the money, {p.orders} {p.orders === 1 ? unit : `${unit}s`}</Txt>{plain ? null : <Change now={p.total} was={p.was} t="tiny" />}</View>
        </View>
      ))}
    </View>
  );
}
// The kit's bars with whole words under them: the kit cuts a label to the width of its bar, so these are drawn over the floor.
export function WideBars({ rows, on, ...rest }) {
  const [w, setW] = useState(0); const each = rows.length ? w / rows.length : 0; const every = Math.max(1, Math.ceil(40 / Math.max(1, each)));
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Bars rows={rows.map((r) => ({ ...r, name: r.name || r.label, label: ' ' }))} on={on} {...rest} />
      {w ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 20 }}>{rows.map((r, i) => ((rows.length - 1 - i) % every ? null : <Txt key={r.key} t="tiny" c={r.key === on ? 'ink' : 'faint'} center numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ position: 'absolute', width: 48, left: Math.max(-4, Math.min(w - 44, each * i + each / 2 - 24)), fontWeight: r.key === on ? '700' : '400' }}>{r.label}</Txt>))}</View> : null}
    </View>
  );
}
