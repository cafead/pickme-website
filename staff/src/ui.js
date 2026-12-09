// The app's building blocks. Everything that moves is here: buttons that press in, cards that rise into place,
// a pulsing dot for things that wait, sheets that slide up, a toast that drops in.
import React, { useEffect, useRef, useState, createContext, useContext, useCallback } from 'react';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Reanimated, { useAnimatedStyle } from 'react-native-reanimated';
import { View, Text, Animated, Easing, Modal, ScrollView, TextInput, StyleSheet, Pressable as RNPressable, KeyboardAvoidingView, ActivityIndicator, Switch, Image, Keyboard, Platform, ToastAndroid } from 'react-native';
import { FRAME_MAX } from './frame';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, shadow, themed } from './theme';
import { tap } from './press';

// A touchable that springs in a little when pressed and buzzes.
const OUTER = ['flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'width', 'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical', 'position', 'top', 'left', 'right', 'bottom', 'zIndex'];
export function Press({ onPress, onLongPress, style, children, disabled, scale = 0.96, quiet, ...rest }) {
  const v = useRef(new Animated.Value(1)).current;
  const to = (n) => Animated.spring(v, { toValue: n, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  // Where the button sits (flex, width, margins) belongs to the touchable; how it looks belongs to the part that moves.
  const flat = StyleSheet.flatten(style) || {};
  const outer = {}; const inner = {};
  Object.keys(flat).forEach((k) => { (OUTER.includes(k) ? outer : inner)[k] = flat[k]; });
  if (outer.flex != null || outer.width != null) { if (inner.height == null && outer.flex != null && flat.flexDirection !== 'row') inner.alignSelf = 'stretch'; }
  return (
    <RNPressable disabled={disabled} onPressIn={() => to(scale)} onPressOut={() => to(1)} onLongPress={onLongPress} style={outer}
      onPress={onPress ? (e) => { if (!quiet) tap(); onPress(e); } : undefined} {...rest}>
      <Animated.View style={[inner, { transform: [{ scale: v }] }, disabled && { opacity: 0.45 }]}>{children}</Animated.View>
    </RNPressable>
  );
}
// Rises and fades into place; `delay` staggers a list.
export function Rise({ delay = 0, from = 16, style, children }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 380, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [v, delay]);
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]}>{children}</Animated.View>;
}
// A dot with a ring that keeps spreading: "this is waiting for you".
export function Pulse({ color = C.bad, size = 10 }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1300, easing: Easing.out(Easing.quad), useNativeDriver: true })); a.start(); return () => a.stop(); }, [v]);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: color, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 3.2] }) }] }} />
      <View style={{ width: size, height: size, borderRadius: size, backgroundColor: color }} />
    </View>
  );
}
// A soft grey block that breathes while something loads.
export function Skeleton({ height = 90, style }) {
  const v = useRef(new Animated.Value(0.5)).current;
  useEffect(() => { const a = Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: 700, useNativeDriver: true }), Animated.timing(v, { toValue: 0.5, duration: 700, useNativeDriver: true })])); a.start(); return () => a.stop(); }, [v]);
  return <Animated.View style={[{ height, borderRadius: 20, backgroundColor: C.soft2, opacity: v, marginBottom: 12 }, style]} />;
}
// A bar that fills smoothly (order progress, countdowns, downloads). `value` is 0 to 1.
export function Bar({ value, color = C.gold, height = 6, track }) {
  // 2.0.2 polish: the fill slides on the native thread (it used to resize on the JS thread, which stuttered while a
  // list was loading). A full-width bar is moved in from the left instead of growing.
  const v = useRef(new Animated.Value(value || 0)).current;
  const [w, setW] = useState(0);
  useEffect(() => { Animated.timing(v, { toValue: Math.max(0, Math.min(1, value || 0)), duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [v, value]);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height, borderRadius: height, backgroundColor: track || C.soft2, overflow: 'hidden' }}>
      {w ? <Animated.View style={{ height, width: w, borderRadius: height, backgroundColor: color, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-w, 0] }) }] }} /> : null}
    </View>
  );
}

// `buttons`: the card holds buttons of its own. On an iPhone a tappable card is one accessibility element that hides
// what is inside it (4 Dec iPhone run: VoiceOver and the tests could not reach "Cancel order" or "5 min"), so such a
// card lets its buttons be reached one by one.
export function Card({ children, style, accent, onPress, buttons }) {
  const body = <View style={[s.card, accent && { borderLeftWidth: 5, borderLeftColor: accent }, style]}>{children}</View>;
  return onPress ? <Press onPress={onPress} scale={0.98} accessible={buttons ? false : undefined}>{body}</Press> : body;
}
export function Pill({ text, color = C.gold, soft, dot }) {
  return (
    <View style={[s.pill, { backgroundColor: soft || C.soft2 }]}>
      {dot ? <Pulse color={color} size={7} /> : null}
      <Text style={[s.pillText, { color }]}>{text}</Text>
    </View>
  );
}
const KIND = {
  gold: { bg: C.gold, fg: '#fff' }, dark: { bg: C.dark, fg: '#fff' }, ok: { bg: C.ok, fg: '#fff' }, danger: { bg: C.bad, fg: '#fff' }, blue: { bg: C.blue, fg: '#fff' },
  soft: { bg: C.goldSoft, fg: C.goldDark }, line: { bg: 'transparent', fg: C.ink, border: C.line }, ghost: { bg: 'transparent', fg: C.goldDark },
};
export function Btn({ title, onPress, kind = 'gold', icon, busy, disabled, style, small, sub, testID }) {
  const k = KIND[kind] || KIND.gold;
  return (
    <Press testID={testID} onPress={busy ? undefined : onPress} disabled={disabled} style={[s.btn, small && s.btnSmall, { backgroundColor: k.bg, borderColor: k.border || k.bg, borderWidth: k.border ? 1 : 0 }, kind !== 'line' && kind !== 'ghost' && kind !== 'soft' && shadow, style]}>
      {busy ? <ActivityIndicator color={k.fg} /> : (
        <View style={{ alignItems: 'center' }}>
          <Text style={[s.btnText, small && { fontSize: 14 }, { color: k.fg }]} numberOfLines={1}>{icon ? `${icon}  ` : ''}{title}</Text>
          {sub ? <Text style={{ color: k.fg, opacity: 0.85, fontSize: 11, marginTop: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{sub}</Text> : null}
        </View>
      )}
    </Press>
  );
}
export function Chip({ text, on, onPress, color = C.dark, count }) {
  return (
    <Press onPress={onPress} style={[s.chip, on && { backgroundColor: color, borderColor: color }]}>
      <Text style={[s.chipText, on && { color: '#fff' }]}>{text}</Text>
      {count ? <View style={[s.count, on && { backgroundColor: C.card }]}><Text style={[s.countText, on && { color }]}>{count}</Text></View> : null}
    </Press>
  );
}
export const H1 = ({ children, style }) => <Text style={[s.h1, style]}>{children}</Text>;
export const H2 = ({ children, style }) => <Text style={[s.h2, style]}>{children}</Text>;
export const P = ({ children, style, ...r }) => <Text style={[s.p, style]} {...r}>{children}</Text>;
export const Small = ({ children, style, ...r }) => <Text style={[s.small, style]} {...r}>{children}</Text>;
export function Note({ children, kind = 'info', style }) {
  const k = { info: [C.blueSoft, C.blue], ok: [C.okSoft, C.ok], bad: [C.badSoft, C.bad], warn: [C.amberSoft, '#9A5D08'] }[kind];
  return <View style={[{ backgroundColor: k[0], borderRadius: 14, padding: 12 }, style]}><Text style={{ color: k[1], fontSize: 14, lineHeight: 20, fontWeight: '500' }}>{children}</Text></View>;
}
// `inputRef` lets a screen move the typing to this box (the keyboard's Next key on the login).
export function Field({ label, style, inputRef, ...rest }) {
  const [focus, setFocus] = useState(false);
  // autoFocus inside a sheet: an iPhone ignores it while the sheet is still sliding up (seen on the iPhone simulator,
  // 1 Dec 2026: "Other amount" opened without its keyboard). The box is focused again once the sheet is up.
  const own = useRef(null);
  const ref = inputRef || own;
  useEffect(() => { if (!rest.autoFocus) return undefined; const t = setTimeout(() => { try { if (ref.current && !ref.current.isFocused()) ref.current.focus(); } catch (e) { /* no keyboard */ } }, 400); return () => clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={[{ marginBottom: 12 }, style]}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <TextInput ref={ref} placeholderTextColor="#B3A794" {...rest} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} style={[s.input, focus && { borderColor: C.gold, backgroundColor: C.card }, rest.multiline && { minHeight: 80, textAlignVertical: 'top' }]} />
    </View>
  );
}
export function Empty({ icon = '☕', title, text }) {
  return (
    <Rise style={{ alignItems: 'center', paddingVertical: 56, paddingHorizontal: 30 }}>
      <View style={s.emptyIcon}><Text style={{ fontSize: 34 }}>{icon}</Text></View>
      <Text style={[s.h2, { textAlign: 'center', marginTop: 14 }]}>{title}</Text>
      {text ? <Text style={[s.small, { textAlign: 'center', marginTop: 6 }]}>{text}</Text> : null}
    </Rise>
  );
}
// The dark top of each screen.
export function Top({ title, sub, right, children }) {
  const inset = useSafeAreaInsets();
  return (
    <LinearGradient colors={['#1F1610', '#3A2819', '#5A3F26']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingTop: inset.top + 10, paddingHorizontal: 18, paddingBottom: 16, borderBottomLeftRadius: 26, borderBottomRightRadius: 26 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          {sub ? <Text style={{ color: '#D9BF86', fontSize: 13, fontWeight: '600', letterSpacing: 0.4 }}>{sub}</Text> : null}
          <Text style={{ color: '#fff', fontSize: 26, fontWeight: '800', letterSpacing: -0.4 }}>{title}</Text>
        </View>
        {right}
      </View>
      {children}
    </LinearGradient>
  );
}
// A sheet that slides up from the bottom.
// How many sheets are open: a sheet is its own window on Android, above the app's toast, so while one is open a
// message ("Write the reason", "Marked paid") is shown as Android's own toast, which sits above everything.
let sheetsOpen = 0;
// Build of 9 Dec 2026: the app is told when a sheet has closed (the bottom bar checks the keyboard is really gone).
const sheetGone = new Set();
export const onSheetGone = (f) => { sheetGone.add(f); return () => sheetGone.delete(f); };
// 2.0.2 (Round 4, finding A): on Android 12 and 13 the phone's Back went past an open sheet (the bell) and closed the
// app. The app's own Back handler now asks here first: the top sheet closes and the app stays.
const sheetStack = [];
export function backSheet() { const f = sheetStack[sheetStack.length - 1]; if (!f) return false; if (f.current) f.current(); return true; }
// iPhone: a sheet covers the app's toast too, and there is no system toast. So an open sheet shows the message itself.
const sheetToasts = new Set();
function SheetToast() {
  const inset = useSafeAreaInsets();
  const [msg, setMsg] = useState(null);
  const v = useRef(new Animated.Value(0)).current;
  const timer = useRef(null);
  useEffect(() => {
    const show = (text, kind) => {
      clearTimeout(timer.current);
      setMsg({ text, kind: kind || 'ok' });
      Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 8 }).start();
      timer.current = setTimeout(() => Animated.timing(v, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => setMsg(null)), kind === 'bad' ? 4500 : 2600);
    };
    sheetToasts.add(show);
    return () => { sheetToasts.delete(show); clearTimeout(timer.current); };
  }, [v]);
  if (!msg) return null;
  return (
    <Animated.View pointerEvents="none" style={[s.toast, { top: inset.top + 10, backgroundColor: msg.kind === 'bad' ? C.bad : C.dark, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-40, 0] }) }] }]}>
      <Text style={{ color: '#fff', fontWeight: '600', fontSize: 15, textAlign: 'center' }}>{msg.kind === 'bad' ? '⚠︎  ' : '✓  '}{msg.text}</Text>
    </Animated.View>
  );
}
export function Sheet({ open, onClose, title, children, footer, tall }) {
  const inset = useSafeAreaInsets();
  const v = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(open);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => { if (!open) return undefined; sheetStack.push(closeRef); return () => { const i = sheetStack.lastIndexOf(closeRef); if (i >= 0) sheetStack.splice(i, 1); }; }, [open]);
  useEffect(() => {
    if (open) { setShown(true); Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 4 }).start(); } else Animated.timing(v, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => setShown(false));
  }, [open, v]);
  useEffect(() => { if (!shown) return undefined; sheetsOpen += 1; return () => { sheetsOpen = Math.max(0, sheetsOpen - 1); sheetGone.forEach((f) => f()); }; }, [shown]);
  if (!shown) return null;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.shade, opacity: v }]}><RNPressable style={{ flex: 1 }} onPress={onClose} /></Animated.View>
        <Animated.View style={[s.sheet, { width: '100%', maxWidth: FRAME_MAX, alignSelf: 'center', maxHeight: tall ? '94%' : '88%', paddingBottom: inset.bottom + 12, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [500, 0] }) }] }]}>
          <View style={s.grab} />
          {title ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 8 }}>
              <Text style={[s.h1, { flex: 1, fontSize: 22 }]}>{title}</Text>
              <Press testID="sheet-x" onPress={onClose} style={s.x}><Text style={{ fontSize: 16, color: C.muted, fontWeight: '700' }}>✕</Text></Press>
            </View>
          ) : null}
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
          {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>{footer}</View> : null}
        </Animated.View>
        {Platform.OS === 'ios' ? <SheetToast /> : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}
// Short messages that drop in from the top.
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastHost({ children }) {
  const inset = useSafeAreaInsets();
  const [msg, setMsg] = useState(null);
  const v = useRef(new Animated.Value(0)).current;
  const timer = useRef(null);
  const show = useCallback((text, kind) => {
    if (Platform.OS === 'android' && sheetsOpen > 0) { try { ToastAndroid.showWithGravity(String(text), kind === 'bad' ? ToastAndroid.LONG : ToastAndroid.SHORT, ToastAndroid.TOP); return; } catch (e) { /* the app's own toast */ } }
    if (Platform.OS === 'ios' && sheetToasts.size) { Array.from(sheetToasts).pop()(String(text), kind); return; } // the sheet on top shows it
    clearTimeout(timer.current);
    setMsg({ text, kind: kind || 'ok' });
    Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 8 }).start();
    timer.current = setTimeout(() => Animated.timing(v, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => setMsg(null)), kind === 'bad' ? 4500 : 2600);
  }, [v]);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg ? (
        <Animated.View pointerEvents="none" style={[s.toast, { top: inset.top + 10, backgroundColor: msg.kind === 'bad' ? C.bad : C.dark, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-40, 0] }) }] }]}>
          <Text style={{ color: '#fff', fontWeight: '600', fontSize: 15, textAlign: 'center' }}>{msg.kind === 'bad' ? '⚠︎  ' : '✓  '}{msg.text}</Text>
        </Animated.View>
      ) : null}
    </ToastCtx.Provider>
  );
}
// An on/off switch that buzzes when it is flipped (when Vibration is on), like every button.
export function Toggle({ value, onValueChange, color = C.gold, testID }) {
  return <Switch testID={testID} value={value} onValueChange={(v) => { tap(); onValueChange(v); }} trackColor={{ true: color, false: '#CFC4B2' }} thumbColor="#fff" />;
}
// A round profile picture, or the first letter of the name.
export function Avatar({ uri, name, size = 44, ring }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: ring ? 2 : 0, borderColor: '#E8D5A8' }}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} /> : <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.42 }}>{String(name || '?').slice(0, 1).toUpperCase()}</Text>}
    </View>
  );
}
// Where the delivery is, as one line: the cafe on the left, the customer on the right, the scooter in between.
// `back` = he is riding back to the cafe (the scooter faces the other way).
export function RideBar({ progress = 0, back, label }) {
  const v = useRef(new Animated.Value(progress)).current;
  const [w, setW] = useState(0);
  useEffect(() => { Animated.timing(v, { toValue: Math.max(0, Math.min(1, progress)), duration: 1200, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start(); }, [v, progress]);
  return (
    <View style={{ marginTop: 10 }}>
      {label ? <Text style={{ color: C.muted, fontSize: 12, fontWeight: '700', marginBottom: 14 }}>{label}</Text> : <View style={{ height: 12 }} />}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ fontSize: 18 }}>☕</Text>
        <View style={{ flex: 1, height: 8, borderRadius: 8, backgroundColor: '#E9DFCB' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          <Animated.View style={{ height: 8, borderRadius: 8, backgroundColor: back ? C.blue : C.ok, width: v.interpolate({ inputRange: [0, 1], outputRange: [0, w] }) }} />
          <Animated.Text style={{ position: 'absolute', top: -19, fontSize: 24, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-14, Math.max(0, w - 14)] }) }, { scaleX: back ? 1 : -1 }] }}>🛵</Animated.Text>
        </View>
        <Text style={{ fontSize: 18 }}>🏠</Text>
      </View>
    </View>
  );
}
// Re-draws every second (for countdowns).
// The keyboard. A screen with a typing box at its bottom is wrapped in this: the box and Send rise above the
// keyboard. (1.14 added the keyboard's own height by hand and came out short by the system bar under it: seen on the
// Android 12 to 15 test phones, 1 Dec 2026. React Native's KeyboardAvoidingView measures where the keyboard's top
// really is on the screen, which is right both when Android resizes the window and when it does not.)
// 2.1.1 (owner, 8 Dec 2026): react-native-keyboard-controller's KeyboardAvoidingView. It follows the keyboard frame by
// frame while it opens (React Native's own one waited for "keyboardDidShow" on Android, after the animation, and with
// Android's edge-to-edge screens the window no longer shrinks for the keyboard), so the typing box and Send rise
// together with the keyboard and sit right on top of it.
// 2.1.0 build 26 (8 Dec 2026, Android 16 emulator run 24): that KeyboardAvoidingView still left the typing box under the
// keyboard. It works out how far the keyboard covers it from its own place INSIDE ITS PARENT, and the chat sits below
// the screen's header (about 230 points down), so it lifted the box that much too little. Now no measuring at all: an
// empty block at the bottom of the screen grows exactly as tall as the keyboard, frame by frame while it opens, and
// pushes the typing box and Send up on top of it. This is right because every screen that uses it reaches the bottom
// of the phone's screen while the keyboard is up (the bottom bar steps aside then: App.js `kb`).
function KeyboardSpace({ off }) {
  const { height } = useReanimatedKeyboardAnimation();
  const st = useAnimatedStyle(() => ({ height: off ? 0 : Math.max(0, -height.value) }), [off]);
  return <Reanimated.View pointerEvents="none" style={st} />;
}
export function KeyboardLift({ style, children, off }) {
  if (Platform.OS === 'web') return <View style={style}>{children}</View>;
  return (
    <View style={style}>
      {children}
      <KeyboardSpace off={off} />
    </View>
  );
}
// A switch between two (or three) sides of one screen, for a dark header: Customers | Team.
export function Seg({ items, value, onChange, style }) {
  return (
    <View style={[{ flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 16, padding: 4, gap: 4 }, style]}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Press key={it.key} testID={`seg-${it.key}`} onPress={() => onChange(it.key)} scale={0.97} style={{ flex: 1, height: 38, borderRadius: 12, backgroundColor: on ? '#fff' : 'transparent', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 }}>
            <Text style={{ color: on ? C.ink : '#E9DCC3', fontWeight: '800', fontSize: 14 }}>{it.label}</Text>
            {it.count ? <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{it.count > 99 ? '99+' : it.count}</Text></View> : null}
          </Press>
        );
      })}
    </View>
  );
}
export function useTick(ms = 1000) { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(t); }, [ms]); }

const s = themed(() => ({
  card: { backgroundColor: C.card, borderRadius: 22, padding: 16, marginBottom: 12, ...shadow },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, alignSelf: 'flex-start' },
  pillText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.3 },
  btn: { minHeight: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  btnSmall: { minHeight: 40, borderRadius: 12, paddingHorizontal: 14 },
  btnText: { fontSize: 16, fontWeight: '700' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, paddingHorizontal: 14, paddingVertical: 9, marginRight: 8 },
  chipText: { color: C.ink, fontWeight: '700', fontSize: 14 },
  count: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  countText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  h1: { color: C.ink, fontSize: 24, fontWeight: '800', letterSpacing: -0.3 },
  h2: { color: C.ink, fontSize: 17, fontWeight: '700' },
  p: { color: C.ink, fontSize: 15, lineHeight: 21 },
  small: { color: C.muted, fontSize: 13, lineHeight: 18 },
  label: { color: C.muted, fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: { backgroundColor: '#FBF8F2', borderWidth: 1.5, borderColor: C.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: C.ink },
  emptyIcon: { width: 76, height: 76, borderRadius: 38, backgroundColor: C.goldSoft, alignItems: 'center', justifyContent: 'center' },
  sheet: { backgroundColor: C.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10 },
  grab: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#D8CDBA', marginBottom: 10 },
  x: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.soft2, alignItems: 'center', justifyContent: 'center' },
  toast: { position: 'absolute', left: 16, right: 16, borderRadius: 16, paddingVertical: 13, paddingHorizontal: 16, ...shadow, elevation: 12, zIndex: 99 },
}));
