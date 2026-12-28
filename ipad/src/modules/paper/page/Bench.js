// The work table of the editors: what she changes at the left, the paper at the right, always in view.
// Where there is no room for both (half a screen), one or the other.
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { S, R, useC } from '../../../core/theme';
import { Seg } from '../../../ui';
import { RATIO } from './Preview';

export function Bench({ children, paper, under, editName = 'Change', scrollRef, wide }) {
  const C = useC();
  const [box, setBox] = useState(null);
  const [tab, setTab] = useState('edit');
  const side = box && box.w >= 700;
  const room = box ? box.h - (side ? 0 : 56) - 52 - S.lg : 0; // 52: the line under the paper
  const w = !box ? 0 : side ? Math.floor(Math.min(box.w * (wide || 0.52), room / RATIO)) : box.w;
  const seePaper = side || tab === 'paper';
  const seeEdit = side || tab === 'edit';
  return (
    <View style={{ flex: 1 }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {!box ? null : (
        <View style={[{ flex: 1, gap: side ? S.xl : S.md }, side && { flexDirection: 'row' }]}>
          {side ? null : <Seg options={[['edit', editName], ['paper', 'The paper']]} value={tab} onChange={setTab} />}
          <View style={[{ flex: 1, minWidth: 0 }, !seeEdit && { display: 'none' }]}>
            <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ gap: S.lg, paddingBottom: S.xxxl }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets>{children}</ScrollView>
          </View>
          {seePaper ? (
            <View style={{ width: w, gap: S.sm }}>
              <View style={{ width: w, height: Math.min(Math.floor(w * RATIO), Math.max(200, room)), borderRadius: R.sm, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, backgroundColor: C.sunk }}>{paper}</View>
              {under}
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}
