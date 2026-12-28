// Putting things in order with a finger: a list (cols = 1) or a grid of photos. The handle is dragged; the others make room with a
// short slide, the dragged one follows the finger and keeps its speed when it is let go. For VoiceOver and Full Keyboard Access
// the handle has "Move up" and "Move down".
import React, { createContext, useContext, useEffect, useLayoutEffect, useRef } from 'react';
import { View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useC } from '../../core/theme';
import { OUT } from '../../core/motion';
import { tick } from '../../core/haptic';
import { Icons as I } from '../../ui';

export const ScrollCtx = createContext(null);
const SPRING = { damping: 30, stiffness: 320, mass: 0.9 };
const EDGE = 110;

function Cell({ k, i, ids, cols, gap, live, children }) {
  const { act, to, x, y, box } = live;
  const still = useReducedMotion();
  const style = useAnimatedStyle(() => {
    const a = act.value;
    if (a < 0) return { transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }], zIndex: 0 };
    if (a === i) return { transform: [{ translateX: x.value }, { translateY: y.value }, { scale: 1.02 }], zIndex: 10 };
    const t = to.value;
    const goal = i > a && i <= t ? i - 1 : i < a && i >= t ? i + 1 : i;
    const me = box.value[k]; const there = box.value[ids[goal]]; const moved = box.value[ids[a]];
    let dx = 0; let dy = 0;
    if (goal !== i && me && there && moved) { if (cols === 1) dy = (goal < i ? -1 : 1) * (moved.height + gap); else { dx = there.x - me.x; dy = there.y - me.y; } }
    const go = (v) => (still ? v : withTiming(v, { duration: 200, easing: OUT }));
    return { transform: [{ translateX: go(dx) }, { translateY: go(dy) }, { scale: 1 }], zIndex: 0 };
  }, [i, k, ids, cols, gap, still]);
  return (
    <Animated.View onLayout={(e) => { const l = e.nativeEvent.layout; box.value = { ...box.value, [k]: { x: l.x, y: l.y, width: l.width, height: l.height } }; }} style={[cols > 1 && { width: `${100 / cols}%`, padding: gap / 2 }, style]}>
      {children}
    </Animated.View>
  );
}
function Grip({ i, ids, cols, live, onMove, label, style }) {
  const C = useC();
  const { height } = useWindowDimensions();
  const scroll = useContext(ScrollCtx);
  const { act, to, x, y, extra, box } = live;
  const run = useRef(0);
  const drift = (dir) => { // near the top or bottom edge the page moves along
    clearInterval(run.current); run.current = 0;
    if (!dir || !scroll || !scroll.ref.current) return;
    let was = scroll.y.current;
    run.current = setInterval(() => { extra.value += scroll.y.current - was; was = scroll.y.current; scroll.ref.current.scrollTo({ y: Math.max(0, was + dir * 9), animated: false }); }, 16);
  };
  useEffect(() => () => clearInterval(run.current), []);
  const drop = (from, at) => { drift(0); if (from === at) { act.value = -1; return; } tick(); onMove(from, at); };
  const pan = Gesture.Pan().minDistance(2).hitSlop(6)
    .onStart(() => { act.value = i; to.value = i; x.value = 0; y.value = 0; extra.value = 0; scheduleOnRN(tick); })
    .onUpdate((e) => {
      x.value = cols === 1 ? 0 : e.translationX; y.value = e.translationY + extra.value;
      const me = box.value[ids[i]]; if (!me) return;
      const cx = me.x + me.width / 2 + x.value; const cy = me.y + me.height / 2 + y.value;
      let best = i; let near = 1e12;
      for (let n = 0; n < ids.length; n += 1) { const b = box.value[ids[n]]; if (b) { const d = (b.x + b.width / 2 - cx) ** 2 + (b.y + b.height / 2 - cy) ** 2; if (d < near) { near = d; best = n; } } }
      to.value = best;
      const dir = e.absoluteY < EDGE ? -1 : e.absoluteY > height - EDGE ? 1 : 0;
      if (dir !== live.dir.value) { live.dir.value = dir; scheduleOnRN(drift, dir); }
    })
    .onEnd((e) => {
      const a = i; const t = to.value; const me = box.value[ids[a]]; const there = box.value[ids[t]];
      live.dir.value = 0;
      if (!me || !there) { scheduleOnRN(drop, a, a); return; }
      x.value = withSpring(there.x - me.x, { ...SPRING, velocity: cols === 1 ? 0 : e.velocityX });
      y.value = withSpring(t > a ? there.y + there.height - me.y - me.height : there.y - me.y, { ...SPRING, velocity: e.velocityY }, () => scheduleOnRN(drop, a, t));
    });
  const step = (n) => { const t = i + n; if (t >= 0 && t < ids.length) onMove(i, t); };
  return (
    <GestureDetector gesture={pan}>
      <View accessible accessibilityRole="adjustable" accessibilityLabel={`Move ${label}`} accessibilityHint="Drag to change its place" accessibilityActions={[{ name: 'increment', label: 'Move down' }, { name: 'decrement', label: 'Move up' }]} onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        testID={`grip-${i}`} style={[{ width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', cursor: 'grab', touchAction: 'none' }, style]}>
        <I.GripVertical size={18} color={C.faint} />
      </View>
    </GestureDetector>
  );
}
// render(item, grip, i): put {grip} where the handle belongs.
export default function Sort({ data, keyOf = (x) => x.id, labelOf, render, onMove, cols = 1, gap = 0, gripStyle }) {
  const act = useSharedValue(-1); const to = useSharedValue(-1); const x = useSharedValue(0); const y = useSharedValue(0); const extra = useSharedValue(0); const dir = useSharedValue(0); const box = useSharedValue({});
  const live = useRef(null); if (!live.current) live.current = { act, to, x, y, extra, dir, box };
  const ids = data.map((d, i) => keyOf(d, i));
  const order = ids.join('|');
  useLayoutEffect(() => { act.value = -1; }, [order, act]); // the list is drawn in its new order: no more shifting
  return (
    <View style={cols > 1 ? { flexDirection: 'row', flexWrap: 'wrap', margin: -gap / 2 } : { gap }}>
      {data.map((d, i) => <Cell key={ids[i]} k={ids[i]} i={i} ids={ids} cols={cols} gap={gap} live={live.current}>{render(d, data.length > 1 ? <Grip i={i} ids={ids} cols={cols} live={live.current} onMove={onMove} label={labelOf ? labelOf(d, i) : ''} style={gripStyle} /> : null, i)}</Cell>)}
    </View>
  );
}
