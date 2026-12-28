import React from 'react';
import { View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { Press, Txt } from '../../ui';
import { SHAPE } from './choices';

// Post, story, wide, menu: drawn as they are, so nobody has to know what 4 to 5 means.
export default function Shapes({ value, onChange }) {
  const C = useC();
  return (
    <View style={{ flexDirection: 'row', gap: S.sm }}>
      {SHAPE.map(([id, name, ratio]) => {
        const on = id === value;
        const h = ratio >= 1 ? 34 / ratio : 34;
        return (
          <Press key={id} label={name} state={{ selected: on }} onPress={() => onChange(id)} testID={`shape-${id}`} style={{ flex: 1, alignItems: 'center', gap: S.xs, paddingVertical: S.md, borderRadius: R.md, borderWidth: 1, borderColor: on ? C.gold : C.line, backgroundColor: on ? C.goldSoft : C.card }}>
            <View style={{ height: 34, justifyContent: 'center' }}><View style={{ height: h, width: h * ratio, borderRadius: 4, borderWidth: 1.8, borderColor: on ? C.gold : C.faint }} /></View>
            <Txt t="small" c={on ? 'goldText' : 'soft'} style={{ fontWeight: '600' }} maxFontSizeMultiplier={1.3}>{name}</Txt>
          </Press>
        );
      })}
    </View>
  );
}
