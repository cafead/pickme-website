// The bill as it looks on paper, on the screen. Paper is white in the dark look too.
import React from 'react';
import { Image, View } from 'react-native';
import { S } from '../../core/theme';
import { Txt } from '../../ui';
import { logoOf } from './paper';

const INK = '#1A1A1A'; const PAPER = '#FFFFFF'; const MM = 4.1; // 80 mm of paper on 330 points
const T = (p) => <Txt t="small" {...p} style={[{ color: INK }, p.style]} />;
export default function PaperView({ rows, setup }) {
  const L = logoOf(setup);
  const row = (r, i) => {
    if (r[0] === 'logo') return <View key={i} style={{ alignItems: 'center', marginBottom: S.xs }}><View style={{ width: L.mm * MM, height: L.own ? L.high * MM : L.mm * MM * 0.6, overflow: 'hidden' }}><Image source={{ uri: L.uri }} resizeMode={L.own ? 'cover' : 'contain'} style={{ width: L.mm * MM, height: L.own ? L.mm * MM * (1048 / 1036) : L.mm * MM * 0.6 }} accessibilityLabel="The cafe's logo" /></View>{L.words ? <T t="head" style={{ letterSpacing: 1.5 }}>{L.words}</T> : null}</View>;
    if (r[0] === 'rule') return <View key={i} style={{ borderTopWidth: 1, borderColor: '#9A9A9A', borderStyle: 'dashed', marginVertical: S.sm }} />;
    if (r[0] === 'two' || r[0] === 'big') return <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: S.md, marginVertical: r[0] === 'big' ? S.xs : 0 }}><T t={r[0] === 'big' ? 'head' : 'small'} style={{ flexShrink: 1 }}>{r[1]}</T><T t={r[0] === 'big' ? 'head' : 'small'} style={{ fontVariant: ['tabular-nums'], textAlign: 'right', flexShrink: 1 }}>{r[2]}</T></View>;
    return <T key={i} center={r[0] !== 'text'} style={r[0] === 'title' || r[0] === 'b' ? { fontWeight: '700' } : null}>{r[1]}</T>;
  };
  return <View testID="paper" style={{ width: 330, maxWidth: '100%', backgroundColor: PAPER, padding: S.lg, borderRadius: 4, boxShadow: '0 2px 14px rgba(33,26,19,0.16)' }}>{rows.map(row)}</View>;
}
