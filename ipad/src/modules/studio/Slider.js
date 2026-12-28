// A slider: name and figure on one line, a wide track under it. The finger may start anywhere on the track. The design
// follows while it moves (sent about 25 times a second); the figure can also be typed.
import React, { useEffect, useRef, useState } from 'react';
import { TextInput, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { T, useC } from '../../core/theme';
import { Press, Txt } from '../../ui';

const KNOB = 26;
export function Slider({ label, value, min = 0, max = 100, step = 1, unit = '', onMove, onDone, track, style }) {
  const C = useC();
  const [w, setW] = useState(0);
  const [v, setV] = useState(value);
  const [typing, setTyping] = useState(null);
  const held = useRef(false), sent = useRef(0), live = useRef(value);
  useEffect(() => { if (!held.current) { setV(value); live.current = value; } }, [value]);
  const digits = step < 1 ? Math.min(2, String(step).split('.')[1].length) : 0;
  const fit = (x) => Number(Math.max(min, Math.min(max, min + Math.round((x - min) / step) * step)).toFixed(2));
  const move = (x, last) => {
    const n = fit(x);
    if (n !== live.current) { live.current = n; setV(n); }
    if (last || Date.now() - sent.current > 40) { sent.current = Date.now(); onMove(live.current); }
    if (last && onDone) onDone(live.current);
  };
  const at = (px) => min + ((px - KNOB / 2) / Math.max(1, w - KNOB)) * (max - min);
  // Up and down stays with the list around it; only a sideways finger moves the knob.
  const pan = Gesture.Pan().runOnJS(true).activeOffsetX([-3, 3]).failOffsetY([-10, 10]).onStart((e) => { held.current = true; move(at(e.x)); }).onUpdate((e) => move(at(e.x))).onFinalize((e, ok) => { if (ok) move(at(e.x), true); held.current = false; });
  const tapped = Gesture.Tap().runOnJS(true).onEnd((e) => move(at(e.x), true));
  const twice = Gesture.Tap().numberOfTaps(2).runOnJS(true).onEnd(() => { if (min <= 0 && max >= 0) move(0, true); });
  const part = (v - min) / Math.max(1e-6, max - min), left = part * Math.max(0, w - KNOB), zero = min < 0 && max > 0 ? (-min / (max - min)) * Math.max(0, w - KNOB) + KNOB / 2 : 0;
  const type = () => { if (typing === null) return; const n = Number(typing.replace(',', '.')); if (typing.trim() && Number.isFinite(n)) move(n, true); setTyping(null); };
  return (
    <View style={style}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 28 }}>
        <Txt t="small" c="soft" style={{ flex: 1 }}>{label}</Txt>
        {typing === null ? <Press still onPress={() => setTyping(String(Number(v.toFixed(digits))))} label={`${label}, ${v}. Type a number`} hitSlop={10} style={{ minWidth: 44, alignItems: 'flex-end' }}><Txt t="small" style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{Number(v.toFixed(digits))}{unit}</Txt></Press>
          : <TextInput autoFocus selectTextOnFocus value={typing} onChangeText={setTyping} onBlur={type} onSubmitEditing={type} keyboardType="numbers-and-punctuation" accessibilityLabel={label} style={[T.small, { minWidth: 56, textAlign: 'right', color: C.ink, borderBottomWidth: 1, borderBottomColor: C.gold, padding: 0, lineHeight: undefined, outlineStyle: 'none' }]} />}
      </View>
      <GestureDetector gesture={Gesture.Race(pan, Gesture.Exclusive(twice, tapped))}>
        <View onLayout={(e) => setW(e.nativeEvent.layout.width)} accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min, max, now: v }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => move(v + (e.nativeEvent.actionName === 'increment' ? 1 : -1) * Math.max(step, (max - min) / 20), true)} testID={`slider-${label}`} style={{ height: 44, justifyContent: 'center' }}>
          {track || <View style={{ height: 6, borderRadius: 3, backgroundColor: C.line }}><View style={{ position: 'absolute', height: 6, borderRadius: 3, backgroundColor: C.gold, left: Math.min(zero, left + KNOB / 2), width: Math.abs(left + KNOB / 2 - zero) }} /></View>}
          <View pointerEvents="none" style={{ position: 'absolute', left, width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.line, boxShadow: '0 1px 4px rgba(0,0,0,0.22)' }} />
        </View>
      </GestureDetector>
    </View>
  );
}
