// Small pieces several pages of this part share.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { Chips, Field, Txt, Icons as I } from '../../ui';

// A coloured box for something that needs a person now. The words say it, the colour helps.
export function Notice({ icon: Icon = I.TriangleAlert, tone = 'warn', title, text, children, testID }) {
  const C = useC();
  return (
    <View testID={testID} style={{ gap: S.md, padding: S.lg, borderRadius: R.lg, backgroundColor: C[`${tone}Soft`] }}>
      <View style={{ flexDirection: 'row', gap: S.md, alignItems: 'flex-start' }}>
        <Icon size={20} color={tone === 'gold' ? C.goldText : C[tone]} style={{ marginTop: 1 }} />
        <View style={{ flex: 1, gap: 2 }}><Txt t="strong">{title}</Txt>{text ? <Txt t="small" c="soft">{text}</Txt> : null}</View>
      </View>
      {children ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>{children}</View> : null}
    </View>
  );
}
// Minutes: the usual ones as chips, any other number typed. value is a number, or null while nothing is chosen.
export function Minutes({ options, value, onChange, label, min = 1, max = 600, zero }) {
  const [typing, setTyping] = useState(false);
  return (
    <View style={{ gap: S.sm }}>
      {label ? <Txt t="small" c="soft" style={{ fontWeight: '600' }}>{label}</Txt> : null}
      <Chips value={typing ? 'other' : value} onChange={(v) => { if (v === 'other') { setTyping(true); onChange(null); } else { setTyping(false); onChange(v); } }} options={[...options.map((m) => [m, m === 0 ? zero : `${m} min`]), ['other', 'Other']]} />
      {typing ? <Field label="Minutes" keyboardType="number-pad" autoFocus maxLength={3} value={value === null ? '' : String(value)} onChangeText={(t) => { const d = t.replace(/\D/g, ''); onChange(d === '' ? null : Math.max(min, Math.min(max, Number(d)))); }} style={{ maxWidth: 160 }} testID="minutes" /> : null}
    </View>
  );
}
// Label at the left, words at the right.
export function Fact({ label, children, c }) {
  return <View style={{ flexDirection: 'row', gap: S.md }}><Txt t="small" c="soft" style={{ width: 104 }}>{label}</Txt><Txt t="small" c={c} style={{ flex: 1 }}>{children}</Txt></View>;
}
// The rider as a dot on the line from the cafe to the customer (the same line customers see).
export function RideLine({ progress, back }) {
  const C = useC(); const p = Math.max(0, Math.min(1, progress || 0));
  return (
    <View accessible accessibilityLabel={back ? 'Coming back to the cafe' : `${Math.round(p * 100)} percent of the way to the customer`} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 32 }}>
      <I.Coffee size={18} color={C.goldText} />
      <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: C.sunk, marginHorizontal: S.lg }}>
        <View style={{ width: `${p * 100}%`, height: 6, borderRadius: 3, backgroundColor: C.ok }} />
        <View style={{ position: 'absolute', left: `${p * 100}%`, top: -11, marginLeft: -14, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.okSoft, borderWidth: 1, borderColor: C.ok }}><I.Bike size={16} color={C.ok} style={back ? { transform: [{ scaleX: -1 }] } : null} /></View>
      </View>
      <I.House size={18} color={C.goldText} />
    </View>
  );
}
