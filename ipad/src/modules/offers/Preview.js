// The offer as it lands on a customer's phone: an iPhone's lock screen, or an Android phone's list of notifications.
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { S, R, T, useC } from '../../core/theme';
import { Txt } from '../../ui';

const LOGO = require('../../../assets/icon.png');
export default function Preview({ title, body, android }) {
  const C = useC();
  const size = android ? 26 : 38;
  const words = (
    <View style={{ flex: 1, gap: S.xxs }}>
      {android ? <Text style={[T.tiny, { color: C.soft }]}>Pick Me Cafe  now</Text> : null}
      <View style={{ flexDirection: 'row', gap: S.sm }}><Text style={[T.small, { color: C.ink, fontWeight: '600', flex: 1 }]} numberOfLines={1}>{title || 'Your title'}</Text>{android ? null : <Text style={[T.tiny, { color: C.faint }]}>now</Text>}</View>
      <Text style={[T.small, { color: title || body ? C.ink : C.faint }]} numberOfLines={android ? 2 : 4}>{body || 'Your message'}</Text>
    </View>
  );
  return (
    <View accessible accessibilityLabel={`On ${android ? 'an Android phone' : 'an iPhone'}: ${title || 'no title yet'}. ${body || 'no message yet'}`} style={{ backgroundColor: C.sunk, borderRadius: R.lg, padding: S.md, gap: S.md }}>
      <Txt t="tiny" c="faint" center>{android ? 'Android' : 'iPhone'}</Txt>
      <View style={{ flexDirection: 'row', alignItems: android ? 'flex-start' : 'center', gap: S.md, backgroundColor: C.card, borderRadius: android ? R.lg + S.xs : R.lg, padding: S.md, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line }}>
        <Image source={LOGO} style={{ width: size, height: size, borderRadius: android ? size / 2 : R.sm }} />{words}
      </View>
    </View>
  );
}
