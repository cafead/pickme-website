// The receipt on the screen: the rows of rows.js as a piece of paper, with the cafe's mark on top and a torn edge below.
import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { R, S, SERIF, useC } from '../../core/theme';
import { Txt } from '../../ui';
import { logoMm, logoUrl, MARK_PART } from './logo';

const NUM = { fontVariant: ['tabular-nums'] };
export function Logo({ setup, perMm = 2.6, ink }) {
  const C = useC();
  const [ratio, setRatio] = useState(1); // height for each unit of width, for an uploaded logo
  const url = logoUrl(setup); const own = Boolean(setup.logo);
  useEffect(() => { if (!own) return undefined; let on = true; Image.getSize(url, (w, h) => { if (on && w) setRatio(h / w); }, () => {}); return () => { on = false; }; }, [url, own]);
  const words = String(setup.logoText || '').trim(); const color = ink || C.goldText;
  const full = Math.min(240, logoMm(setup) * perMm); const w = setup.logo ? full : full * 0.6;
  return (
    <View accessible accessibilityLabel={`Logo${words ? `, ${words}` : ''}`} style={{ alignItems: 'center', gap: S.xs }}>
      {/* an uploaded logo is black on nothing: the dark look gives it a light ground */}
      <View style={{ width: w, height: w * (setup.logo ? ratio : MARK_PART), overflow: 'hidden', backgroundColor: own && C.dark ? C.ink : undefined, borderRadius: own ? R.sm : 0 }}>
        <Image source={{ uri: url }} resizeMode={setup.logo ? 'contain' : 'stretch'} style={[{ width: w, height: setup.logo ? '100%' : w * (1048 / 1036) }, setup.logo ? null : { tintColor: color }]} />
      </View>
      {words ? <Txt center style={{ fontFamily: SERIF, fontSize: 21, lineHeight: 26, letterSpacing: 2.4, color, marginRight: -2.4 }}>{words}</Txt> : null}
    </View>
  );
}
function Dashes() { const C = useC(); return <View style={{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: C.line, marginVertical: S.sm }} />; }
function Pair({ l, r, big, c = 'soft' }) {
  return (
    <View accessible style={{ flexDirection: 'row', justifyContent: 'space-between', gap: S.md, paddingVertical: big ? S.sm : S.xxs }}>
      <Txt t={big ? 'figure' : 'small'} c={big ? 'ink' : 'soft'} style={{ flexShrink: 1 }}>{l}</Txt>
      <Txt t={big ? 'figure' : 'small'} c={big ? 'ink' : c} style={[NUM, { textAlign: 'right', flexShrink: 1 }]}>{r}</Txt>
    </View>
  );
}
function Item({ r }) {
  return (
    <View accessible style={{ flexDirection: 'row', gap: S.md, paddingVertical: S.xs }}>
      <Txt t="strong" c="goldText" style={[NUM, { minWidth: 26 }]}>{r[2]}×</Txt>
      <View style={{ flex: 1 }}><Txt>{r[1]}</Txt>{r[5] ? <Txt t="small" c="soft">{r[5]}</Txt> : null}{r[2] > 1 ? <Txt t="tiny" c="faint" style={NUM}>{r[3]} each</Txt> : null}</View>
      <Txt t="strong" style={NUM}>{r[4]}</Txt>
    </View>
  );
}
function Torn({ w }) {
  const C = useC(); const n = Math.max(1, Math.round(w / 14)); const s = w / n;
  if (!w) return <View style={{ height: 9 }} />;
  const edge = Array.from({ length: n }, (_, i) => `L${(i + 0.5) * s},8 L${(i + 1) * s},1`).join('');
  return <Svg width={w} height={9} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Path d={`M0,0 L0,1 ${edge} L${w},0 Z`} fill={C.card} /><Path d={`M0,1 ${edge}`} fill="none" stroke={C.line} strokeWidth={1} /></Svg>;
}
export default function Paper({ rows, setup, photo, style }) {
  const C = useC();
  const [w, setW] = useState(0);
  const draw = (r, i) => {
    switch (r[0]) {
      case 'logo': return <Logo key={i} setup={setup} />;
      case 'photo': return photo ? <Image key={i} source={{ uri: photo }} accessibilityLabel="Guest photo" style={{ width: '78%', aspectRatio: 1, alignSelf: 'center', borderRadius: S.sm, marginVertical: S.sm }} /> : null;
      case 'title': return <Txt key={i} t="head" center>{r[1]}</Txt>;
      case 'c': return <Txt key={i} t="small" c="soft" center>{r[1]}</Txt>;
      case 'b': return <Txt key={i} t="strong" c={/CANCELLED/.test(r[1]) ? 'bad' : 'ink'} center style={{ marginTop: S.xs }}>{r[1]}</Txt>;
      case 'rule': return <Dashes key={i} />;
      case 'item': return <Item key={i} r={r} />;
      case 'big': return <Pair key={i} l={r[1]} r={r[2]} big />;
      case 'two': return <Pair key={i} l={r[1]} r={r[2]} c={/^-/.test(r[2]) ? 'ok' : 'ink'} />;
      default: return <Txt key={i} t="small" c="soft">{r[1] || ' '}</Txt>;
    }
  };
  return (
    <View style={[{ width: '100%', maxWidth: 430, alignSelf: 'center' }, style]} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
      <View style={{ backgroundColor: C.card, borderWidth: StyleSheet.hairlineWidth, borderBottomWidth: 0, borderColor: C.line, borderTopLeftRadius: S.sm, borderTopRightRadius: S.sm, paddingHorizontal: S.xl, paddingTop: S.xl, paddingBottom: S.md, gap: S.xxs }}>{rows.map(draw)}</View>
      <Torn w={w} />
    </View>
  );
}
