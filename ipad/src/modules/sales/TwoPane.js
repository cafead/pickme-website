// A list at the left and the chosen thing at the right, each sliding on its own; on a narrow page only the list.
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { S, useC } from '../../core/theme';
import { useNav } from '../../nav/context';

export const useTwo = () => useNav().width >= 880;
export function TwoPane({ left, right, rightRef }) {
  const C = useC(); const two = useTwo();
  const pad = { paddingBottom: S.xxxl, gap: S.lg };
  const list = <ScrollView style={{ flex: 1 }} contentContainerStyle={[pad, two && { paddingRight: S.lg }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">{left}</ScrollView>;
  if (!two || !right) return list;
  return <View style={{ flex: 1, flexDirection: 'row' }}><View style={{ flex: 1.1 }}>{list}</View><ScrollView ref={rightRef} style={{ flex: 1, borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: C.line }} contentContainerStyle={[pad, { paddingLeft: S.lg }]}>{right}</ScrollView></View>;
}
