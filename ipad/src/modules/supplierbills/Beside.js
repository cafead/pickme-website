// The photo beside the words: left and right in landscape, one above the other in portrait. The photo stays where it is
// while the lines scroll, so a figure can be compared without going up and down.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { S, useC } from '../../core/theme';
import { useNav } from '../../nav/context';
import { Btn, Icons as I } from '../../ui';
import { Viewer } from './Viewer';

export default function Beside({ files, footer, children }) {
  const C = useC(); const { width } = useNav();
  const side = width >= 760; const [shown, setShown] = useState(true); const has = files.length > 0;
  const words = (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={24}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: S.xl, paddingBottom: S.xxl, gap: S.lg, width: '100%', maxWidth: 780, alignSelf: 'center' }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">{children}</ScrollView>
      {footer ? <View style={{ paddingHorizontal: S.xl, paddingVertical: S.md, backgroundColor: C.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line }}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
  if (!has) return words;
  if (side) return <View style={{ flex: 1, flexDirection: 'row' }}><View style={{ flex: 1, paddingLeft: S.xl, paddingBottom: S.xl }}><Viewer files={files} style={{ flex: 1 }} /></View><View style={{ flex: 1.3 }}>{words}</View></View>;
  return (
    <View style={{ flex: 1, gap: S.sm }}>
      <View style={{ paddingHorizontal: S.xl, height: shown ? '38%' : undefined }}>{shown ? <Viewer files={files} style={{ flex: 1 }} /> : null}<Btn small kind="quiet" icon={shown ? I.ChevronUp : I.ChevronDown} title={shown ? 'Hide the photo' : 'Show the photo'} onPress={() => setShown(!shown)} style={{ alignSelf: 'flex-end' }} /></View>
      {words}
    </View>
  );
}
