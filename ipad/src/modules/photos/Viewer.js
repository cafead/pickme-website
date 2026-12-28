import React, { useEffect } from 'react';
import { LockCover } from '../../core/lock';
import Layer from '../../core/layer';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDecay, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { S } from '../../core/theme';
import { IconBtn, Icons, Txt } from '../../ui';
import { ratioOf, titleOf } from './choices';
import Shot from './Shot';

const DARK = '#0D0B09'; const LIGHT = '#FFFFFF'; // a picture is looked at on black in both looks
const SPRING = { damping: 26, stiffness: 260 };
const MOST = 5;

// The whole screen for one picture. Two fingers or a double tap make it bigger, a finger moves it; at its normal size a swipe
// to the side shows the next one and a swipe down closes it.
export default function Viewer({ open, onClose, rows, at, onStep }) {
  return (
    <Layer open={open} animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right']}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: DARK }}>{open && rows[at] ? <Look r={rows[at]} rows={rows} at={at} onClose={onClose} onStep={onStep} /> : null}<LockCover /></GestureHandlerRootView>
    </Layer>
  );
}
function Look({ r, rows, at, onClose, onStep }) {
  const { width, height } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const still = useReducedMotion();
  const ratio = ratioOf(r);
  const w = Math.min(width, height * ratio); const h = w / ratio;
  const scale = useSharedValue(1); const from = useSharedValue(1);
  const x = useSharedValue(0); const y = useSharedValue(0); const fx = useSharedValue(0); const fy = useSharedValue(0);
  useEffect(() => { scale.value = 1; from.value = 1; x.value = 0; y.value = 0; }, [r.id, width, height]);
  const most = (size, room, s) => { 'worklet'; return Math.max(0, (size * s - room) / 2); };
  const to = (v, n, speed) => { 'worklet'; v.value = still ? withTiming(n, { duration: 0 }) : withSpring(n, { ...SPRING, velocity: speed || 0 }); };
  const settle = (s) => { 'worklet'; const mx = most(w, width, s); const my = most(h, height, s); to(x, Math.min(mx, Math.max(-mx, x.value))); to(y, Math.min(my, Math.max(-my, y.value))); };

  const count = rows.length; // not the rows themselves: they would be copied to the touch thread at every drawing
  const pinch = Gesture.Pinch()
    .onStart(() => { from.value = scale.value; fx.value = x.value; fy.value = y.value; })
    .onUpdate((e) => {
      const s = Math.min(MOST * 1.15, Math.max(0.8, from.value * e.scale));
      const k = s / from.value; const cx = e.focalX - width / 2; const cy = e.focalY - height / 2; // what is between the fingers stays there
      scale.value = s; x.value = cx - (cx - fx.value) * k; y.value = cy - (cy - fy.value) * k;
    })
    .onEnd(() => { const s = scale.value < 1.05 ? 1 : Math.min(MOST, scale.value); to(scale, s); from.value = s; settle(s); });
  const pan = Gesture.Pan().maxPointers(1).minDistance(6)
    .onStart(() => { fx.value = x.value; fy.value = y.value; from.value = scale.value; })
    .onUpdate((e) => { if (from.value > 1) { x.value = fx.value + e.translationX; y.value = fy.value + e.translationY; } else { x.value = e.translationX; y.value = Math.max(0, e.translationY); } })
    .onEnd((e) => {
      if (from.value > 1) {
        const mx = most(w, width, scale.value); const my = most(h, height, scale.value);
        if (still) { settle(scale.value); return; }
        x.value = withDecay({ velocity: e.velocityX, clamp: [-mx, mx], rubberBandEffect: true }); y.value = withDecay({ velocity: e.velocityY, clamp: [-my, my], rubberBandEffect: true });
        return;
      }
      const side = Math.abs(e.translationX) > Math.abs(e.translationY);
      if (!side && (e.translationY > 120 || e.velocityY > 900)) { scheduleOnRN(onClose); return; }
      const n = side && (Math.abs(e.translationX) > 90 || Math.abs(e.velocityX) > 700) ? (e.translationX < 0 ? 1 : -1) : 0;
      if (n && at + n >= 0 && at + n < count) { scheduleOnRN(onStep, n); return; }
      to(x, 0, e.velocityX); to(y, 0, e.velocityY);
    });
  const twice = Gesture.Tap().numberOfTaps(2).maxDuration(260).onEnd((e) => {
    if (scale.value > 1.05) { to(scale, 1); to(x, 0); to(y, 0); return; }
    const s = 2.5; const mx = most(w, width, s); const my = most(h, height, s);
    to(scale, s); to(x, Math.min(mx, Math.max(-mx, (width / 2 - e.x) * (s - 1)))); to(y, Math.min(my, Math.max(-my, (height / 2 - e.y) * (s - 1))));
  });
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }] }));
  const round = { backgroundColor: 'rgba(13,11,9,0.55)' };
  return (
    <View style={{ flex: 1 }}>
      <GestureDetector gesture={Gesture.Race(twice, Gesture.Simultaneous(pinch, pan))}>
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]} collapsable={false}>
          <Animated.View style={[{ width: w, height: h }, moved]}><Shot bare url={r.url} style={{ height: '100%' }} label={titleOf(r)} /></Animated.View>
        </View>
      </GestureDetector>
      <View pointerEvents="box-none" style={{ position: 'absolute', top: inset.top + S.sm, left: S.lg, right: S.lg, flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <IconBtn icon={Icons.X} label="Close the picture" color={LIGHT} style={round} onPress={onClose} testID="viewer-close" />
        <View style={{ flex: 1 }} />
        <View style={[round, { borderRadius: 12, paddingHorizontal: S.md, paddingVertical: S.xs }]}><Txt t="small" c={LIGHT}>{at + 1} of {rows.length}</Txt></View>
        <IconBtn icon={Icons.ChevronLeft} label="Newer picture" color={LIGHT} style={round} disabled={at < 1} onPress={() => onStep(-1)} />
        <IconBtn icon={Icons.ChevronRight} label="Older picture" color={LIGHT} style={round} disabled={at >= rows.length - 1} onPress={() => onStep(1)} testID="viewer-next" />
      </View>
    </View>
  );
}
