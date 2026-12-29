// The app's building blocks. Everything that moves is here: buttons that press in, cards that rise into place,
// a pulsing dot for things that wait, sheets that slide up, a toast that drops in.
import React, { useEffect, useRef, useState, useSyncExternalStore, createContext, useContext, useCallback } from 'react';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Reanimated, { useAnimatedStyle } from 'react-native-reanimated';
import { View, Text, Animated, Easing, Modal, ScrollView, TextInput, StyleSheet, Pressable as RNPressable, KeyboardAvoidingView, ActivityIndicator, Switch, Image, Keyboard, Platform, ToastAndroid } from 'react-native';
import { FRAME_MAX } from './frame';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Font from 'expo-font';
import { C, SP, R, ICON, NUM, isNight, shadow, themed } from './theme';
import { GLYPH } from './icons';
import { tap } from './press';

// 2.3.0: the app's icons are thin lines, all from one small font (assets/icons.ttf, Lucide). `e` is the emoji the icon
// took the place of; that emoji is shown while the font loads, and if it ever fails. An icon is decoration: the words
// beside it are what a screen reader (and the tests) hear.
let iconsOk = false;
const iconWait = new Set();
Font.loadAsync({ pmicons: require('../assets/icons.ttf') }).then(() => { iconsOk = true; iconWait.forEach((f) => f()); }).catch(() => { /* the emoji stay */ });
const useIcons = () => useSyncExternalStore((f) => { iconWait.add(f); return () => iconWait.delete(f); }, () => iconsOk, () => false);
export function Icon({ e, size = ICON.md, color = C.ink, style }) {
  const ok = useIcons();
  const g = ok && GLYPH[String(e || '').replace('\ufe0f', '')];
  return (
    <Text allowFontScaling={false} accessible={false} accessibilityElementsHidden importantForAccessibility="no" aria-hidden selectable={false}
      style={[{ width: size + 2, textAlign: 'center', color, includeFontPadding: false }, g ? { fontFamily: 'pmicons', fontSize: size, lineHeight: size + 2, fontWeight: 'normal' } : { fontSize: size * 0.8, lineHeight: size + 2 }, style]}>{g || e}</Text>
  );
}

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
  return <Animated.View style={[{ height, borderRadius: R.card, backgroundColor: C.soft2, opacity: v, marginBottom: 12 }, style]} />;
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
// `accent` is a thin outline in the colour of what the card is (red waiting, gold cafe, blue online); the card always says
// the same thing in words too.
export function Card({ children, style, accent, onPress, buttons }) {
  const body = <View style={[s.card, accent && { borderWidth: 1, borderColor: accent }, style]}>{children}</View>;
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
// Read each time, so the buttons follow the night look.
const kindOf = (kind) => ({
  gold: { bg: C.goldBtn, fg: C.onFill }, dark: { bg: C.dark, fg: '#fff', border: isNight() ? C.line : undefined }, ok: { bg: C.ok, fg: C.onFill }, danger: { bg: C.bad, fg: C.onFill }, blue: { bg: C.blue, fg: C.onFill },
  soft: { bg: C.goldSoft, fg: C.goldDark }, bad: { bg: C.badSoft, fg: C.bad }, line: { bg: C.card, fg: C.ink, border: C.line }, ghost: { bg: 'transparent', fg: C.goldDark },
}[kind]);
export function Btn({ title, onPress, kind = 'gold', icon, busy, disabled, style, small, sub, testID }) {
  const k = kindOf(kind) || kindOf('gold');
  return (
    <Press testID={testID} accessibilityRole="button" accessibilityLabel={`${title}${sub ? ` ${sub}` : ''}`} onPress={busy ? undefined : onPress} disabled={disabled} style={[s.btn, small && s.btnSmall, { backgroundColor: k.bg, borderColor: k.border || k.bg, borderWidth: k.border ? 1 : 0 }, style]}>
      {busy ? <ActivityIndicator color={k.fg} /> : (
        <View style={{ alignItems: 'center', maxWidth: '100%' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: small ? 6 : SP.sm, maxWidth: '100%' }}>
            {icon ? <Icon e={icon} size={small ? ICON.sm : ICON.md} color={k.fg} /> : null}
            <Text style={[s.btnText, small && s.btnTextSmall, { color: k.fg, flexShrink: 1 }]} numberOfLines={1}>{title}</Text>
          </View>
          {sub ? <Text style={{ color: k.fg, opacity: 0.9, fontSize: 12, marginTop: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{sub}</Text> : null}
        </View>
      )}
    </Press>
  );
}
export function Chip({ text, on, onPress, color = isNight() ? C.ink : C.dark, count }) { // at night the chosen one is light: dark on dark did not show
  return (
    <Press onPress={onPress} style={[s.chip, on && { backgroundColor: color, borderColor: color }]}>
      <Text style={[s.chipText, on && { color: color === C.dark ? '#fff' : isNight() ? C.bg : C.onFill }]}>{text}</Text>
      {count ? <View style={[s.count, on && { backgroundColor: C.card }]}><Text style={[s.countText, on && { color }]}>{count}</Text></View> : null}
    </Press>
  );
}
export const H1 = ({ children, style }) => <Text style={[s.h1, style]}>{children}</Text>;
export const H2 = ({ children, style, ...r }) => <Text style={[s.h2, style]} {...r}>{children}</Text>;
export const P = ({ children, style, ...r }) => <Text style={[s.p, style]} {...r}>{children}</Text>;
export const Small = ({ children, style, ...r }) => <Text style={[s.small, style]} {...r}>{children}</Text>;
export function Note({ children, kind = 'info', style }) {
  const k = { info: [C.blueSoft, C.blue], ok: [C.okSoft, C.ok], bad: [C.badSoft, C.bad], warn: [C.amberSoft, C.amber] }[kind];
  return <View style={[{ backgroundColor: k[0], borderRadius: R.sm, padding: SP.md }, style]}><Text style={{ color: k[1], fontSize: 14, lineHeight: 20, fontWeight: '500' }}>{children}</Text></View>;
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
      <TextInput ref={ref} placeholderTextColor={C.hint} {...rest} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} style={[s.input, focus && { borderColor: C.gold, backgroundColor: C.card }, rest.multiline && { minHeight: 80, textAlignVertical: 'top' }]} />
    </View>
  );
}
export function Empty({ icon = '☕', title, text }) {
  return (
    <Rise style={{ alignItems: 'center', paddingVertical: 56, paddingHorizontal: 30 }}>
      <View style={s.emptyIcon}><Icon e={icon} size={28} color={C.goldDark} /></View>
      <Text style={[s.h2, { textAlign: 'center', marginTop: 14 }]}>{title}</Text>
      {text ? <Text style={[s.small, { textAlign: 'center', marginTop: 6 }]}>{text}</Text> : null}
    </Rise>
  );
}
// The dark top of each screen.
export function Top({ title, sub, right, children }) {
  const inset = useSafeAreaInsets();
  return (
    <LinearGradient colors={['#241A12', '#33241A']} style={{ paddingTop: inset.top + SP.md, paddingHorizontal: SP.lg, paddingBottom: SP.lg, borderBottomLeftRadius: R.sheet, borderBottomRightRadius: R.sheet }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          {sub ? <Text style={{ color: '#D9BF86', fontSize: 13, fontWeight: '500' }}>{sub}</Text> : null}
          <Text style={{ color: '#fff', fontSize: 24, fontWeight: '700', letterSpacing: -0.3 }}>{title}</Text>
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
const ToastLine = ({ msg }) => {
  const c = msg.kind === 'bad' ? C.onFill : '#fff';
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SP.sm }}><Icon e={msg.kind === 'bad' ? '⚠' : '✓'} color={c} /><Text style={{ color: c, fontWeight: '500', fontSize: 15, lineHeight: 20, flexShrink: 1 }}>{msg.text}</Text></View>;
};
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
      <ToastLine msg={msg} />
    </Animated.View>
  );
}
export function Sheet({ open, onClose, title, icon, children, footer, tall }) {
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
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: SP.lg, paddingBottom: SP.sm }}>
              {icon ? <Icon e={icon} color={C.muted} style={{ marginRight: SP.sm }} /> : null}
              <Text testID="sheet-title" style={[s.h1, { flex: 1, fontSize: 20 }]} accessibilityRole="header">{title}</Text>
              <Press testID="sheet-x" accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={onClose} style={s.x}><Icon e="✕" color={C.muted} /></Press>
            </View>
          ) : null}
          <ScrollView contentContainerStyle={{ paddingHorizontal: SP.lg, paddingBottom: SP.md }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
          {footer ? <View style={{ paddingHorizontal: SP.lg, paddingTop: SP.sm }}>{footer}</View> : null}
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
          <ToastLine msg={msg} />
        </Animated.View>
      ) : null}
    </ToastCtx.Provider>
  );
}
// An on/off switch that buzzes when it is flipped (when Vibration is on), like every button.
export function Toggle({ value, onValueChange, color = C.gold, testID }) {
  return <Switch testID={testID} value={value} onValueChange={(v) => { tap(); onValueChange(v); }} trackColor={{ true: color, false: isNight() ? '#4A3F34' : '#CFC4B2' }} thumbColor="#fff" {...(Platform.OS === 'web' ? { activeThumbColor: '#fff' } : {})} />;
}
// A round profile picture, or the first letter of the name.
export function Avatar({ uri, name, size = 44, ring }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: ring ? 2 : 0, borderColor: '#E8D5A8' }}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} /> : <Text style={{ color: '#fff', fontWeight: '600', fontSize: size * 0.42 }}>{String(name || '?').slice(0, 1).toUpperCase()}</Text>}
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
      {label ? <Text style={{ color: C.muted, fontSize: 13, marginBottom: 14 }}>{label}</Text> : <View style={{ height: 12 }} />}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon e="☕" size={ICON.sm} color={C.muted} />
        <View style={{ flex: 1, height: 6, borderRadius: 6, backgroundColor: C.soft2 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          <Animated.View style={{ height: 6, borderRadius: 6, backgroundColor: back ? C.blue : C.ok, width: v.interpolate({ inputRange: [0, 1], outputRange: [0, w] }) }} />
          <Animated.View style={{ position: 'absolute', top: -11, width: 28, height: 28, borderRadius: 14, backgroundColor: back ? C.blue : C.ok, alignItems: 'center', justifyContent: 'center', transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.max(0, w - 28)] }) }] }}><Icon e="🛵" size={ICON.sm} color={C.onFill} /></Animated.View>
        </View>
        <Icon e="🏠" size={ICON.sm} color={C.muted} />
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
    <View style={[{ flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: R.btn, padding: SP.xs, gap: SP.xs }, style]}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Press key={it.key} testID={`seg-${it.key}`} onPress={() => onChange(it.key)} scale={0.97} style={{ flex: 1, height: 40, borderRadius: R.sm, backgroundColor: on ? '#fff' : 'transparent', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 }}>
            <Text style={{ color: on ? '#241A12' : '#E9DCC3', fontWeight: '600', fontSize: 14 }}>{it.label}</Text>
            {it.count ? <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{it.count > 99 ? '99+' : it.count}</Text></View> : null}
          </Press>
        );
      })}
    </View>
  );
}
export function useTick(ms = 1000) { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(t); }, [ms]); }

const s = themed(() => ({
  card: { backgroundColor: C.card, borderRadius: R.card, padding: SP.lg, marginBottom: SP.md, ...shadow },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: SP.xs, alignSelf: 'flex-start' },
  pillText: { fontSize: 12, fontWeight: '600' },
  btn: { minHeight: 48, borderRadius: R.btn, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SP.lg },
  btnSmall: { minHeight: 40, borderRadius: R.sm, paddingHorizontal: SP.md },
  btnText: { fontSize: 16, fontWeight: '600' },
  btnTextSmall: { fontSize: 14 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: R.pill, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, paddingHorizontal: 14, minHeight: 40, marginRight: SP.sm },
  chipText: { color: C.ink, fontWeight: '500', fontSize: 14 },
  count: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  countText: { color: C.onFill, fontSize: 12, fontWeight: '600', ...NUM },
  h1: { color: C.ink, fontSize: 22, fontWeight: '700', letterSpacing: -0.2 },
  h2: { color: C.ink, fontSize: 17, fontWeight: '600' },
  p: { color: C.ink, fontSize: 15, lineHeight: 21 },
  small: { color: C.muted, fontSize: 13, lineHeight: 18 },
  label: { color: C.muted, fontSize: 13, fontWeight: '500', marginBottom: 6 },
  input: { backgroundColor: C.field, borderWidth: 1, borderColor: C.line, borderRadius: R.sm, paddingHorizontal: SP.md, paddingVertical: SP.md, fontSize: 16, color: C.ink },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.goldSoft, alignItems: 'center', justifyContent: 'center' },
  sheet: { backgroundColor: C.bg, borderTopLeftRadius: R.sheet, borderTopRightRadius: R.sheet, paddingTop: 10 },
  grab: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: C.line, marginBottom: SP.sm },
  x: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.soft2, alignItems: 'center', justifyContent: 'center' },
  toast: { position: 'absolute', left: SP.lg, right: SP.lg, borderRadius: R.btn, paddingVertical: SP.md, paddingHorizontal: SP.lg, ...shadow, elevation: 12, zIndex: 99 },
}));
