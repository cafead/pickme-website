// The paper letter by letter, as the receipt printer at the counter writes it.
import React, { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { S, R, useC } from '../../../core/theme';
import { Logo } from '../Paper';
import { printerLines } from '../rows';

const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
export default function PrinterView({ rows, setup }) {
  const C = useC();
  const [w, setW] = useState(0);
  const { lines, full } = printerLines(rows, setup);
  // Spaces that cannot be squeezed together keep the columns straight. A letter of these typefaces is 0.602 as wide as it is high; the whole line of the printer fills the paper.
  const size = w ? (w - S.lg * 2) / full / 0.605 : 0;
  const style = { fontFamily: MONO, fontSize: size, lineHeight: size * 1.45, color: C.ink };
  return (
    <View onLayout={(e) => setW(Math.min(430, e.nativeEvent.layout.width))} accessible accessibilityLabel="The bill as the receipt printer writes it" style={{ width: '100%', maxWidth: 430, alignSelf: 'center', backgroundColor: C.card, borderRadius: R.sm, borderWidth: 1, borderColor: C.line, padding: S.lg }}>
      {size ? lines.map(([kind, text], i) => {
        if (kind === 'logo') return <Logo key={i} setup={setup} ink={C.ink} perMm={(w - S.lg * 2) / (setup.paper === 58 ? 48 : 72)} />;
        if (kind === 'title') return <Text key={i} allowFontScaling={false} style={[style, { fontSize: size * 2, lineHeight: size * 2.7, textAlign: 'center', fontWeight: '700' }]}>{text}</Text>;
        return <Text key={i} allowFontScaling={false} numberOfLines={1} ellipsizeMode="clip" style={[style, kind === 'b' || kind === 'big' ? { fontWeight: '700' } : null, kind === 'big' ? { lineHeight: size * 2.4 } : null]}>{(text || ' ').replace(/ /g, '\u00A0')}</Text>;
      }) : null}
    </View>
  );
}
