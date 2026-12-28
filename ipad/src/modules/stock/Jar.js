// The level picture: a small jar that is as full as the shelf is. The thin line is the low level. The colour follows the
// words beside it (green enough, amber low, red finished); a dashed jar was never counted.
import React from 'react';
import { View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useC } from '../../core/theme';
import { fill, fullOf, stateOf } from './data';

export function Jar({ item, w = 30, label }) {
  const C = useC();
  const still = useReducedMotion();
  const state = stateOf(item); const v = fill(item); const h = Math.round(w * 1.3); const r = Math.round(w * 0.24); const edge = w > 60 ? 3 : 2;
  const color = state === 'ok' ? (item.low ? C.ok : C.before) : state === 'low' ? C.warn : C.bad;
  const line = item.low && state !== 'unknown' ? item.low / fullOf(item) : 0; const inner = h - edge * 2;
  return (
    <View accessibilityElementsHidden={!label} accessible={Boolean(label)} accessibilityLabel={label} style={{ width: w, alignItems: 'center' }}>
      <View style={{ width: w * 0.62, height: Math.max(4, w * 0.13), borderRadius: 2, backgroundColor: state === 'unknown' ? C.line : color, opacity: 0.9, marginBottom: 2 }} />
      <View style={{ width: w, height: h, borderRadius: r, borderWidth: edge, borderStyle: state === 'unknown' ? 'dashed' : 'solid', borderColor: state === 'unknown' ? C.before : color, backgroundColor: C.sunk, overflow: 'hidden' }}>
        {v ? <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: inner, backgroundColor: color, opacity: 0.55, transformOrigin: 'bottom', transform: [{ scaleY: Math.max(0.06, v) }], ...(still ? {} : { transitionProperty: 'transform', transitionDuration: 280, transitionTimingFunction: 'ease-out' }) }} /> : null}
        {line ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: Math.round(line * inner), height: w > 60 ? 2 : 1, backgroundColor: C.ink, opacity: 0.45 }} /> : null}
      </View>
    </View>
  );
}
