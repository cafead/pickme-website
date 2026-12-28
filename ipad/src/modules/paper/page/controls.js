// Small settings in a row: a number that goes up and down, one choice out of many, a colour. All 44 points high to touch.
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { S, R, useC } from '../../../core/theme';
import { tick } from '../../../core/haptic';
import { Chips, Field, IconBtn, Press, Txt, Icons as I } from '../../../ui';

function Line({ label, note, last, children }) {
  const C = useC();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 52, paddingVertical: S.xs }, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }]}>
      <View style={{ flex: 1 }}><Txt>{label}</Txt>{note ? <Txt t="small" c="faint">{note}</Txt> : null}</View>
      {children}
    </View>
  );
}
function Hold({ icon: Icon, label, onStep, off }) {
  const C = useC();
  const t = useRef(null); const run = useRef(onStep); run.current = onStep;
  const stop = () => clearInterval(t.current);
  useEffect(() => stop, []);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={off} onPress={() => { tick(); run.current(); }} delayLongPress={350} onLongPress={() => { stop(); t.current = setInterval(() => run.current(), 90); }} onPressOut={stop}
      style={({ pressed }) => ({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: R.md, backgroundColor: pressed ? C.line : C.sunk, opacity: off ? 0.4 : 1 })}><Icon size={18} color={C.ink} strokeWidth={2} /></Pressable>
  );
}
// A number with a unit. Holding a button goes on by itself.
export function Nudge({ label, note, value, onChange, step = 0.5, min = -999, max = 999, unit = '', digits = 2, last }) {
  const v = Number(value) || 0;
  const to = (by) => { const n = Math.min(max, Math.max(min, Math.round((v + by) * 10 ** digits) / 10 ** digits)); if (n !== v) onChange(n); };
  return (
    <Line label={label} note={note} last={last}>
      <Hold icon={I.Minus} label={`${label}: less`} off={v <= min} onStep={() => to(-step)} />
      <Txt t="strong" center style={{ minWidth: 66, fontVariant: ['tabular-nums'] }} accessibilityLabel={`${label}: ${v} ${unit}`}>{Math.round(v * 100) / 100}{unit ? ` ${unit}` : ''}</Txt>
      <Hold icon={I.Plus} label={`${label}: more`} off={v >= max} onStep={() => to(step)} />
    </Line>
  );
}
// One out of many: the row shows the choice, a touch opens the others under it. options: [[value, name], …]
export function Choose({ label, note, value, options, onChange, last }) {
  const C = useC();
  const [open, setOpen] = useState(false);
  const now = options.find((o) => o[0] === value) || options[0];
  return (
    <View style={!last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }}>
      <Press still onPress={() => setOpen(!open)} label={`${label}: ${now ? now[1] : ''}`} state={{ expanded: open }}>
        <Line label={label} note={note} last><Txt c="soft" numberOfLines={2} style={{ maxWidth: '55%', textAlign: 'right' }}>{now ? now[1] : ''}</Txt>{open ? <I.ChevronUp size={18} color={C.faint} /> : <I.ChevronDown size={18} color={C.faint} />}</Line>
      </Press>
      {open ? <Chips options={options} value={value} onChange={(v) => { tick(); onChange(v); }} style={{ paddingBottom: S.md }} /> : null}
    </View>
  );
}
const COLOURS = ['#231F20', '#4A4544', '#8A827C', '#C9C9C9', '#FFFFFF', '#FBF7EE', '#5E3A1E', '#7A5C14', '#A8842C', '#D9C48F', '#9B2C1F', '#C2583B', '#22724A', '#1D4E3A', '#2B5FA8', '#1A2A6C', '#5B3A86', '#B03A6E'];
const NAMES = ['Black', 'Dark grey', 'Grey', 'Light grey', 'White', 'Cream', 'Coffee', 'Bronze', 'Gold', 'Light gold', 'Red', 'Terracotta', 'Green', 'Dark green', 'Blue', 'Navy', 'Purple', 'Pink'];
export function Colour({ label, value, onChange, last }) {
  const C = useC();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState(null);
  const now = String(value || '#231F20').toUpperCase(); const at = COLOURS.indexOf(now);
  const dot = (c, size) => <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c, borderWidth: 1, borderColor: C.line }} />;
  return (
    <View style={!last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }}>
      <Press still onPress={() => { setOpen(!open); setCode(null); }} label={`${label}: ${NAMES[at] || now}`} state={{ expanded: open }}>
        <Line label={label} last><Txt c="soft">{NAMES[at] || now}</Txt>{dot(now, 24)}{open ? <I.ChevronUp size={18} color={C.faint} /> : <I.ChevronDown size={18} color={C.faint} />}</Line>
      </Press>
      {open ? (
        <View style={{ gap: S.sm, paddingBottom: S.md }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{COLOURS.map((c, i) => <Press key={c} label={NAMES[i]} state={{ selected: c === now }} onPress={() => { tick(); setCode(null); onChange(c); }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, borderWidth: 2, borderColor: c === now ? C.gold : 'transparent' }}>{dot(c, 30)}</Press>)}</View>
          <Field label="Or a colour code" value={code === null ? now : code} autoCapitalize="characters" autoCorrect={false} maxLength={7} hint="Six signs after #, for example #A8842C" onChangeText={(t) => { setCode(t); if (/^#[0-9a-f]{6}$/i.test(t)) onChange(t.toUpperCase()); }} />
        </View>
      ) : null}
    </View>
  );
}
// Up and down in a list.
export const Arrows = ({ i, n, onMove, name }) => <View style={{ flexDirection: 'row' }}><IconBtn icon={I.ArrowUp} label={`Move ${name} up`} disabled={i === 0} onPress={() => onMove(-1)} /><IconBtn icon={I.ArrowDown} label={`Move ${name} down`} disabled={i === n - 1} onPress={() => onMove(1)} /></View>;
// The top of a panel: the way back, its name, and what may be done with it.
export const PanelTop = ({ title, note, onBack, right }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs, minHeight: 44 }}>
    {onBack ? <IconBtn icon={I.ChevronLeft} label="Back" size={24} onPress={onBack} style={{ marginLeft: -12 }} testID="panel-back" /> : null}
    <View style={{ flex: 1 }}><Txt t="head" accessibilityRole="header" numberOfLines={2}>{title}</Txt>{note ? <Txt t="small" c="faint">{note}</Txt> : null}</View>
    {right}
  </View>
);
