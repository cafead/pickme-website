// A line to slide along: sizes, zoom, percent, colours. It takes only sideways movement, so the page still scrolls under it.
import React, { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { LinearGradient } from 'expo-linear-gradient';
import { R, useC } from '../../core/theme';
import { tick } from '../../core/haptic';

const KNOB = 26;
export default function Slide({ value, onChange, min = 0, max = 100, step = 1, label, say = String, colors, flip }) {
  const C = useC();
  const [w, setW] = useState(0);
  const now = useRef({});
  now.current = { w, value, onChange, min, max, step, flip };
  const v = Math.min(max, Math.max(min, Number(value) || 0));
  const part = flip ? 1 - (v - min) / (max - min) : (v - min) / (max - min);
  const gesture = useMemo(() => {
    const go = (x) => {
      const n = now.current;
      if (!n.w) return;
      let p = Math.min(1, Math.max(0, (x - KNOB / 2) / (n.w - KNOB)));
      if (n.flip) p = 1 - p;
      const next = Number((Math.round((n.min + p * (n.max - n.min)) / n.step) * n.step).toFixed(4));
      const inside = Math.min(n.max, Math.max(n.min, next));
      if (inside !== n.value) { if (inside === n.min || inside === n.max) tick(); n.onChange(inside); }
    };
    const pan = Gesture.Pan().runOnJS(true).activeOffsetX([-4, 4]).failOffsetY([-12, 12]).onUpdate((e) => go(e.x));
    const tap = Gesture.Tap().runOnJS(true).onEnd((e) => go(e.x));
    return Gesture.Exclusive(pan, tap);
  }, []);
  const move = (d) => onChange(Math.min(max, Math.max(min, Number((v + d * step).toFixed(4)))));
  return (
    <GestureDetector gesture={gesture}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min, max, now: v, text: say(v) }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => move(e.nativeEvent.actionName === 'increment' ? 1 : -1)} style={{ height: 44, justifyContent: 'center' }}>
        {colors ? <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 14, borderRadius: R.pill }} /> : (
          <View style={{ height: 6, borderRadius: R.pill, backgroundColor: C.line, overflow: 'hidden' }}><View style={{ height: 6, width: `${part * 100}%`, backgroundColor: C.gold }} /></View>
        )}
        {w ? <View style={{ position: 'absolute', left: part * (w - KNOB), width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: C.dark ? C.ink : C.card, borderWidth: 1, borderColor: C.line, boxShadow: '0 1px 4px rgba(33,26,19,0.22)' }} /> : null}
      </View>
    </GestureDetector>
  );
}
