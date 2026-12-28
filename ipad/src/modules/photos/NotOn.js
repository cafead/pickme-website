import React from 'react';
import { View } from 'react-native';
import { S, SERIF, useC } from '../../core/theme';
import { Card, Icons, Txt } from '../../ui';

// Before the cafe's key is on the server: what this page will do, and what is missing.
export default function NotOn() {
  const C = useC();
  const point = (Icon, text) => <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, flexGrow: 1, flexBasis: 200 }}><Icon size={18} color={C.goldText} strokeWidth={1.8} /><Txt t="small" c="soft" style={{ flex: 1 }}>{text}</Txt></View>;
  return (
    <Card pad={S.xl} style={{ gap: S.lg }} testID="photo-off">
      <View style={{ gap: S.xs }}>
        <Txt style={{ fontFamily: SERIF, fontSize: 26, lineHeight: 32 }} accessibilityRole="header">Almost ready</Txt>
        <Txt c="soft">The photo maker is not switched on yet. Dipendra has to put the cafe's free Cloudflare key on the server once. You can already try the choices below; what you write is kept.</Txt>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
        {point(Icons.WandSparkles, 'About 90 pictures a day, free')}
        {point(Icons.Image, 'From words, or from your own photo')}
        {point(Icons.Palette, 'Straight into the design studio')}
      </View>
    </Card>
  );
}
