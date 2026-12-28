// Choosing a colour: the ones already on the website, three sliders, or its code. Says when words in it would be hard to read.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { Field, Press, Txt, Icons as I } from '../../ui';
import Slide from './Slide';

export const good = (v) => /^#[0-9a-f]{6}$/i.test(v || '');
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const hex = (h, s, l) => { // hue 0-360, the rest 0-100
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  return `#${[0, 8, 4].map((n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }).join('')}`.toUpperCase();
};
export const hsl = (v) => {
  const [r, g, b] = rgb(v).map((x) => x / 255);
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const d = max - min; const l = (max + min) / 2;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round(h * 60), d ? Math.round((d / (1 - Math.abs(2 * l - 1))) * 100) : 0, Math.round(l * 100)];
};
const light = (v) => rgb(v).map((x) => x / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((n, x, i) => n + x * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// on = the colour behind the words (or the words on it), to warn when both are too close. swatches = the website's own colours.
export default function Colour({ label, value, onChange, hint, on, swatches = [] }) {
  const C = useC();
  const [open, setOpen] = useState(false);
  const v = good(value) ? value.toUpperCase() : '#FFFFFF';
  const [at, setAt] = useState(() => hsl(v)); // kept apart: black and white have no hue of their own to read back
  const [code, setCode] = useState(v);
  useEffect(() => { if (hex(...at) !== v) setAt(hsl(v)); setCode(v); }, [v]);
  const put = (i, n) => { const x = at.slice(); x[i] = n; setAt(x); onChange(hex(...x)); };
  const weak = good(on) && contrast(v, on) < 3.5;
  const [h, s, l] = at;
  return (
    <View style={{ gap: S.sm }}>
      <Press still label={`${label}: ${v}`} state={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 56 }}>
        <View style={{ width: 44, height: 44, borderRadius: R.md, backgroundColor: v, borderWidth: 1, borderColor: C.line }} />
        <View style={{ flex: 1 }}><Txt>{label}</Txt><Txt t="small" c={weak ? 'warn' : 'faint'}>{weak ? 'Hard to read: too close to the colour beside it' : hint || v}</Txt></View>
        {open ? <I.ChevronUp size={18} color={C.faint} /> : <I.ChevronDown size={18} color={C.faint} />}
      </Press>
      {open ? (
        <View style={{ gap: S.sm, paddingBottom: S.md, maxWidth: 460 }}>
          {swatches.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{swatches.map((x) => <Press key={x} label={`Use ${x}`} state={{ selected: x === v }} hitSlop={2} onPress={() => onChange(x)} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: x, borderWidth: x === v ? 3 : 1, borderColor: x === v ? C.gold : C.line }} />)}</View> : null}
          <Txt t="small" c="soft">Colour</Txt>
          <Slide label={`${label}, colour`} value={h} max={359} onChange={(n) => put(0, n)} colors={[0, 60, 120, 180, 240, 300, 359].map((x) => hex(x, Math.max(s, 40), 50))} />
          <Txt t="small" c="soft">Strength</Txt>
          <Slide label={`${label}, strength`} value={s} onChange={(n) => put(1, n)} colors={[hex(h, 0, l), hex(h, 100, l)]} />
          <Txt t="small" c="soft">Light</Txt>
          <Slide label={`${label}, light`} value={l} onChange={(n) => put(2, n)} colors={['#000000', hex(h, s, 50), '#FFFFFF']} />
          <Field label="Colour code" value={code} maxLength={7} autoCapitalize="characters" autoCorrect={false} style={{ maxWidth: 160 }} error={good(code) ? '' : 'A # and six letters or numbers'} onChangeText={(t) => { const x = `#${t.replace(/[^0-9a-f]/gi, '').slice(0, 6)}`.toUpperCase(); setCode(x); if (good(x)) onChange(x); }} />
        </View>
      ) : null}
    </View>
  );
}
