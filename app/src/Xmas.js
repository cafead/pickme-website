// Christmas look for the customers' app (13 Dec 2026): the same switch, look and dates as the website
// (content.christmas, Admin > Christmas look). JavaScript only (no new native module), so it goes over the air.
// The tab bar turns into a velvet band, a pine garland with lights hangs under the status bar, and snow falls
// (not for phones that ask for less motion).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

export const LOOKS = {
  velvetroyal: { band: '#0F3D2B', band2: '#0A2E20', ink: '#F3E3B5', on: '#FFFFFF', mark: '#C9A24A' },
  velvet: { band: '#14492F', band2: '#0E3824', ink: '#F3E3B5', on: '#FFFFFF', mark: '#C9A24A' },
  royal: { band: '#7E1219', band2: '#5E0D13', ink: '#F7E2B8', on: '#FFFFFF', mark: '#E2BF6A' },
  frost: { band: '#E9EEF5', band2: '#DCE4EE', ink: '#24324A', on: '#A3121B', mark: '#A3121B' },
  noel: { band: '#16223D', band2: '#0E172C', ink: '#F3E3B5', on: '#FFFFFF', mark: '#C9A25E' },
};

function nepalDay() {
  const d = new Date(Date.now() + (5 * 60 + 45) * 60000);
  return d.toISOString().slice(0, 10);
}

// The look in use now, or null.
export function xmasLook(content) {
  const x = content && content.christmas;
  if (!x || !x.on) return null;
  const day = nepalDay();
  if (x.from && day < x.from) return null;
  if (x.to && day > x.to) return null;
  const id = LOOKS[x.look] ? x.look : 'velvetroyal';
  return { id, ...LOOKS[id], snow: x.snow !== false, garland: x.garland !== false };
}

function useReduceMotion() {
  const [r, setR] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (live) setR(Boolean(v)); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener && AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => setR(Boolean(v)));
    return () => { live = false; if (sub && sub.remove) sub.remove(); };
  }, []);
  return r;
}

const BULBS = ['#B3121E', '#D4A93A', '#1F6B45', '#E8E2D0', '#B3121E', '#D4A93A'];

// A pine garland with bulbs and a few red bows, drawn with plain views.
export function XmasGarland() {
  const { width } = useWindowDimensions();
  const reduce = useReduceMotion();
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) { glow.setValue(0.5); return undefined; }
    const a = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [reduce, glow]);
  const n = Math.max(8, Math.round(width / 34));
  const needles = useMemo(() => Array.from({ length: Math.round(width / 4) }, (_, i) => ({ x: i * 4 - 6, r: (i * 37) % 70 - 35, y: (i * 13) % 8 })), [width]);
  const a = glow.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
  const b = glow.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55] });
  return (
    <View pointerEvents="none" style={gs.wrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={gs.rope} />
      {needles.map((p, i) => (
        <View key={i} style={[gs.needle, { left: p.x, top: 2 + p.y, transform: [{ rotate: `${p.r}deg` }], backgroundColor: i % 3 ? '#1E5C3A' : '#2E7A4C' }]} />
      ))}
      {Array.from({ length: n }, (_, i) => {
        const left = (i + 0.5) * (width / n) - 5;
        if (i % 4 === 2) return <Text key={i} style={[gs.bow, { left: left - 6 }]}>🎀</Text>;
        return (
          <Animated.View key={i} style={[gs.bulbWrap, { left, opacity: i % 2 ? a : b }]}>
            <View style={gs.cap} />
            <View style={[gs.bulb, { backgroundColor: BULBS[i % BULBS.length] }]} />
          </Animated.View>
        );
      })}
    </View>
  );
}

// Falling snow over the whole screen (touches pass through).
export function XmasSnow({ count = 26 }) {
  const { width, height } = useWindowDimensions();
  const reduce = useReduceMotion();
  const flakes = useMemo(() => Array.from({ length: count }, (_, i) => ({
    x: ((i * 97) % 100) / 100 * width,
    size: 3 + (i % 4),
    dur: 9000 + ((i * 731) % 7000),
    delay: (i * 613) % 9000,
    drift: ((i % 5) - 2) * 14,
    v: new Animated.Value(0),
  })), [count, width]);
  useEffect(() => {
    if (reduce) return undefined;
    const loops = flakes.map((f) => {
      f.v.setValue(0);
      const l = Animated.loop(Animated.timing(f.v, { toValue: 1, duration: f.dur, easing: Easing.linear, useNativeDriver: true }));
      const t = setTimeout(() => l.start(), f.delay);
      return { l, t };
    });
    return () => loops.forEach(({ l, t }) => { clearTimeout(t); l.stop(); });
  }, [reduce, flakes]);
  if (reduce) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {flakes.map((f, i) => (
        <Animated.View key={i} style={[gs.flake, {
          left: f.x, width: f.size, height: f.size, borderRadius: f.size,
          transform: [
            { translateY: f.v.interpolate({ inputRange: [0, 1], outputRange: [-20, height + 20] }) },
            { translateX: f.v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, f.drift, 0] }) },
          ],
        }]} />
      ))}
    </View>
  );
}

const gs = StyleSheet.create({
  wrap: { height: 32, overflow: 'hidden' },
  rope: { position: 'absolute', left: 0, right: 0, top: 4, height: 9, backgroundColor: '#123F28', borderRadius: 4 },
  needle: { position: 'absolute', width: 15, height: 3.5, borderRadius: 2 },
  bulbWrap: { position: 'absolute', top: 12, alignItems: 'center' },
  cap: { width: 4, height: 3, backgroundColor: '#C9A24A', borderRadius: 1 },
  bulb: { width: 9, height: 11, borderRadius: 5, borderWidth: 0.5, borderColor: 'rgba(0,0,0,0.25)' },
  bow: { position: 'absolute', top: 3, fontSize: 16 },
  flake: { position: 'absolute', top: 0, backgroundColor: '#FFFFFF', borderWidth: 0.5, borderColor: 'rgba(120,120,140,0.35)', opacity: 0.9 },
});
