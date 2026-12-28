// Choosing a colour: the cafe's own colours as dots, and any other one with hue, strength and brightness, or typed.
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { LinearGradient } from 'expo-linear-gradient';
import { R, S, useC } from '../../core/theme';
import { Field, Press, Txt, Icons as I } from '../../ui';
import { Slider } from './Slider';

const two = (n) => Math.round(n).toString(16).padStart(2, '0');
export function hexOf({ h, s, v }) {
  const f = (n) => { const k = (n + h / 60) % 6; return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255; };
  return `#${two(f(5))}${two(f(3))}${two(f(1))}`.toUpperCase();
}
export function hsvOf(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex || '');
  if (!m) return { h: 40, s: 0, v: 0 };
  const [r, g, b] = m.slice(1, 4).map((x) => parseInt(x, 16) / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b);
  const h = !d ? 0 : v === r ? ((g - b) / d) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: v ? d / v : 0, v };
}
const RAINBOW = ['#FF0000', '#FFFF00', '#00FF00', '#00FFFF', '#0000FF', '#FF00FF', '#FF0000'];

function Any({ value, onPick }) {
  const C = useC();
  const [c, setC] = useState(() => hsvOf(value));
  const [w, setW] = useState(0);
  const [typed, setTyped] = useState(null);
  useEffect(() => { if (hexOf(c) !== String(value).toUpperCase()) setC(hsvOf(value)); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (next) => { const n = { ...c, ...next }; setC(n); onPick(hexOf(n)); };
  const H = 132, lim = (x) => Math.max(0, Math.min(1, x));
  const touch = (e) => set({ s: lim(e.x / Math.max(1, w)), v: 1 - lim(e.y / H) });
  const drag = Gesture.Pan().runOnJS(true).minDistance(0).onBegin(touch).onUpdate(touch);
  const type = () => { if (typed !== null && /^#?[0-9a-f]{6}$/i.test(typed.trim())) set(hsvOf(typed.trim())); setTyped(null); };
  return (
    <View style={{ gap: S.xs, padding: S.md, borderRadius: R.md, backgroundColor: C.sunk }}>
      <GestureDetector gesture={drag}>
        <View onLayout={(e) => setW(e.nativeEvent.layout.width)} accessible accessibilityLabel="Strength and brightness of the colour" testID="colour-field" style={{ height: H, borderRadius: R.sm, overflow: 'hidden', backgroundColor: hexOf({ h: c.h, s: 1, v: 1 }) }}>
          <LinearGradient colors={['#FFFFFF', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
          <LinearGradient colors={['rgba(0,0,0,0)', '#000000']} style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={{ position: 'absolute', left: c.s * w - 12, top: (1 - c.v) * H - 12, width: 24, height: 24, borderRadius: 12, borderWidth: 3, borderColor: '#FFFFFF', backgroundColor: hexOf(c), boxShadow: '0 1px 4px rgba(0,0,0,0.4)' }} />
        </View>
      </GestureDetector>
      <Slider label="Hue" value={Math.round(c.h)} min={0} max={359} unit="°" onMove={(h) => set({ h })} track={<LinearGradient colors={RAINBOW} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 12, borderRadius: 6 }} />} />
      <Field label="Colour code" value={typed === null ? hexOf(c) : typed} onChangeText={setTyped} onBlur={type} onSubmitEditing={type} autoCapitalize="characters" autoCorrect={false} maxLength={7} />
    </View>
  );
}
export function Color({ label, value, any, dots, onPick }) {
  const C = useC();
  const [more, setMore] = useState(false);
  const own = value && value[0] === '#' && !dots.some((d) => d.v === value);
  const dot = (key, name, on, press, inside) => (
    <Press key={key} label={name} state={{ selected: on }} onPress={press} hitSlop={{ top: 5, bottom: 5, left: 2, right: 2 }} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: on ? C.gold : 'transparent' }}>{inside}</Press>
  );
  const ball = (c) => <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c, borderWidth: 1, borderColor: C.line }} />;
  return (
    <View style={{ gap: S.xs }}>
      <Txt t="small" c="soft">{label}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginLeft: -5 }}>
        {dots.map((d) => dot(d.v || 'none', `${label}: ${d.name}`, value === d.v, () => onPick(d.v), d.v ? ball(d.c) : <I.CircleX size={26} color={C.faint} strokeWidth={1.4} />))}
        {dot('any', `${label}: another colour`, own || more, () => setMore(!more), own ? ball(value) : <LinearGradient colors={RAINBOW} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 28, height: 28, borderRadius: 14 }} />)}
      </View>
      {more ? <Any value={any} onPick={onPick} /> : null}
    </View>
  );
}
