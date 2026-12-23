import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { View, Text, Modal, ScrollView, TextInput, StyleSheet, Image, KeyboardAvoidingView, Platform, Keyboard, Animated, Dimensions, PixelRatio } from 'react-native';
import { FRAME_MAX } from './frame';
import { Pressable } from './press';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, SERIF, shadow } from './theme';
import { photoUrl } from './api';
import { useNoelPhoto } from './Xmas';
import { dayChoices, timeChoices } from './logic';

export const Script = ({ children, style }) => <Text style={[s.script, style]}>{children}</Text>;
export const Title = ({ children, style }) => <Text style={[s.title, style]}>{children}</Text>;
export const Body = ({ children, style, ...p }) => <Text style={[s.body, style]} {...p}>{children}</Text>;
export const Small = ({ children, style }) => <Text style={[s.small, style]}>{children}</Text>;
export const Label = ({ children }) => <Text style={s.label}>{children}</Text>;

// `fit`: one line that shrinks a little instead of wrapping (small buttons side by side).
export function Button({ title, onPress, kind = 'main', disabled, style, icon, fit }) {
  return (
    <Pressable
      testID={`b-${String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`}
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={({ pressed }) => [s.btn, kind === 'soft' && s.btnSoft, kind === 'line' && s.btnLine, disabled && { opacity: 0.45 }, pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }, style]}
    >
      {icon ? <Text style={[s.btnText, kind !== 'main' && { color: C.brown }, { marginRight: 8 }]}>{icon}</Text> : null}
      <Text style={[s.btnText, kind !== 'main' && { color: C.brown }]} {...(fit ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.8 } : {})}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ text, on, onPress, sub, disabled, style, testID }) {
  return (
    <Pressable testID={testID} onPress={disabled ? undefined : onPress} accessibilityRole="button" accessibilityState={{ selected: Boolean(on), disabled: Boolean(disabled) }}
      style={({ pressed }) => [s.chip, on && s.chipOn, disabled && { opacity: 0.35 }, pressed && !disabled && { opacity: 0.8, transform: [{ scale: 0.97 }] }, style]}>
      <Text style={[s.chipText, on && { color: '#fff' }]}>{text}</Text>
      {sub ? <Text style={[s.chipSub, on && { color: '#F7EEDB' }]}>{sub}</Text> : null}
    </Pressable>
  );
}

// 2.0.2 polish: a photo fades in over its gold placeholder once it has loaded, instead of popping in (Android
// already fades by itself; this gives the iPhone the same).
// noel: the Noel Christmas look's reindeer and snowmen may peek out from behind this photo (see useNoelPhoto in Xmas.js).
export function Photo({ uri, style, round, noel }) {
  // The photo is asked for in the size it is shown (a third larger, because photos are cut to fill their box).
  const flat = StyleSheet.flatten(style) || {};
  const wide = typeof flat.width === 'number' ? Math.max(flat.width, Number(flat.height) || 0) : Math.min(Dimensions.get('window').width, FRAME_MAX);
  const src = photoUrl(uri, wide * PixelRatio.get() * 1.3);
  const box = useNoelPhoto(Boolean(noel), round, noel === 'top');
  const v = useRef(new Animated.Value(Platform.OS === 'ios' ? 0 : 1)).current;
  const shown = useRef(Platform.OS !== 'ios');
  // iPhone fades the photo in. 4 Dec iPhone run: photos stayed hidden, so the fade now also starts when loading ends
  // in any way, and after 1.5 s at the latest: a photo can never stay invisible.
  const show = () => { if (shown.current) return; shown.current = true; Animated.timing(v, { toValue: 1, duration: 220, useNativeDriver: true }).start(); };
  useEffect(() => { if (shown.current) return undefined; const t = setTimeout(show, 1500); return () => clearTimeout(t); }, [src]);
  const shape = [style, { backgroundColor: C.goldSoft }, round && { borderRadius: 999 }];
  if (!src) return <View ref={box} collapsable={false} style={shape} />;
  return (
    <View ref={box} collapsable={false} style={[shape, { overflow: 'hidden' }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: v }]}>
        <Image source={{ uri: src }} style={StyleSheet.absoluteFill} resizeMode="cover" onLoad={show} onLoadEnd={show} onError={show} />
      </Animated.View>
    </View>
  );
}

// Each box gets a test name from its label ("Your name" -> f-your-name) for the automatic phone tests.
const fieldId = (label) => `f-${String(label || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
// A tapped box inside a sheet scrolls into view above the keyboard (1 Dec 2026, Android 12 test phone: on a small
// phone the sign-in password box stayed under the keyboard). The sheet hands its scroll view down to its boxes.
const SheetScroll = createContext(null);
export function Field({ label, value, onChangeText, placeholder, keyboardType, multiline, maxLength, hint, autoCapitalize, secure, autoComplete, textContentType }) {
  const scroll = useContext(SheetScroll);
  const box = useRef(null);
  const intoView = () => {
    if (!scroll || !scroll.current || !box.current) return;
    const go = () => {
      try {
        const inner = scroll.current.getInnerViewRef ? scroll.current.getInnerViewRef() : scroll.current;
        box.current.measureLayout(inner, (x, y) => scroll.current && scroll.current.scrollTo({ y: Math.max(0, y - 40), animated: true }), () => {});
      } catch (e) { /* the box stays where it is */ }
    };
    // After the keyboard is up and the sheet has risen above it.
    const k = Keyboard.addListener('keyboardDidShow', () => { k.remove(); setTimeout(go, 60); });
    setTimeout(() => { k.remove(); go(); }, 450);
  };
  return (
    <View style={{ marginBottom: 14 }} ref={box} collapsable={false}>
      {label ? <Label>{label}</Label> : null}
      <TextInput
        onFocus={intoView}
        testID={fieldId(label)}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#B3A593"
        keyboardType={keyboardType}
        multiline={multiline}
        maxLength={maxLength}
        autoCapitalize={autoCapitalize}
        secureTextEntry={Boolean(secure)}
        autoComplete={autoComplete}
        textContentType={textContentType}
        autoCorrect={secure || autoComplete ? false : undefined}
        style={[s.input, multiline && { minHeight: 84, textAlignVertical: 'top', paddingTop: 12 }]}
      />
      {hint ? <Small style={{ marginTop: 4 }}>{hint}</Small> : null}
    </View>
  );
}

// A sheet that slides up from the bottom.
export function Sheet({ open, onClose, onBack, title, children, footer, keepFooter }) {
  const inset = useSafeAreaInsets();
  const scroll = useRef(null);
  // While typing, the footer (totals, Place order) steps aside so the boxes have room on a small phone; it comes back
  // when the keyboard closes (1 Dec 2026, Android 12 test phone: only one box was left in view).
  const [kb, setKb] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const ios = Platform.OS === 'ios';
    const a = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setKb(true));
    const b = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setKb(false));
    return () => { a.remove(); b.remove(); setKb(false); };
  }, [open]);
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onBack || onClose} statusBarTranslucent>
      {/* iPhone's number pad has no Done key and the main button hides while typing: a scroll closes the keyboard
          (23 Dec 2026, phone box in the checkout) */}
      {/* The keyboard: the sheet rises above it on Android too. Android no longer shrinks the window for the keyboard
          (edge to edge), so without this the boxes and the button stayed hidden behind the keyboard: seen in the
          Android Studio emulator, 1 Dec 2026 (sign-in sheet, checkout). */}
      <KeyboardAvoidingView behavior="padding" style={s.shade}>
        {/* the dim area above the sheet: a tap closes it; screen readers use the ✕ button instead (two "Close"s confused TalkBack and the tests) */}
        <Pressable style={{ flex: 1 }} onPress={onClose} accessible={false} importantForAccessibility="no" />
        <View style={[s.sheet, { paddingBottom: Math.max(inset.bottom, 12), width: '100%', maxWidth: FRAME_MAX, alignSelf: 'center' }]}>
          <View style={s.grab} />
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle} numberOfLines={2}>{title}</Text>
            <Pressable onPress={onClose} style={s.close} accessibilityRole="button" accessibilityLabel="Close"><Text style={{ fontSize: 20, color: C.brown }}>✕</Text></Pressable>
          </View>
          <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'on-drag' : 'none'} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12 }}><SheetScroll.Provider value={scroll}>{children}</SheetScroll.Provider></ScrollView>
          {/* keepFooter: the footer holds the box being typed in (the chat), so it must stay while the keyboard is up */}
          {footer && (!kb || keepFooter) ? <View style={s.sheetFoot}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function DatePick({ value, onChange, days = 21, from }) {
  const list = dayChoices(days, from);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
      {list.map((d) => (
        <Pressable key={d.ad} onPress={() => onChange(d)} style={[s.day, value === d.ad && s.chipOn]} accessibilityRole="button" accessibilityLabel={`${d.top}, ${d.bs}`} accessibilityState={{ selected: value === d.ad }}>
          <Text style={[s.dayTop, value === d.ad && { color: '#F7EEDB' }]}>{d.top}</Text>
          <Text style={[s.dayMid, value === d.ad && { color: '#fff' }]}>{d.mid}</Text>
          <Text style={[s.daySub, value === d.ad && { color: '#F7EEDB' }]}>{d.sub}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function TimePick({ content, date, lead, value, onChange }) {
  if (!date) return <Small>Choose a day first.</Small>;
  // Round 2 (8 Dec 2026): times before the notice (now + lead) are left out, not shown greyed, so the list starts at
  // the first time the cafe can really take (the website does the same).
  const list = timeChoices(content, date, lead).filter((t) => t.ok);
  const any = list.length > 0;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {any ? list.map((t) => <Chip key={t.t} text={t.label} on={value === t.t} onPress={() => onChange(t.t)} style={{ minWidth: 92 }} />)
        : <Small>No times left on this day. Please choose another day.</Small>}
    </View>
  );
}

export const Card = ({ children, style }) => <View style={[s.card, style]}>{children}</View>;
export const Note = ({ children, kind }) => (
  <View style={[s.note, kind === 'bad' && { backgroundColor: C.badSoft, borderColor: '#E7B9B0' }, kind === 'ok' && { backgroundColor: C.okSoft, borderColor: '#B9D8C0' }]}>
    <Text style={[s.body, { color: kind === 'bad' ? C.bad : kind === 'ok' ? C.ok : C.brown }]}>{children}</Text>
  </View>
);

export const s = StyleSheet.create({
  script: { fontFamily: SERIF, fontStyle: 'italic', color: C.gold, fontSize: 17 },
  title: { fontFamily: SERIF, color: C.brown, fontSize: 26, letterSpacing: 0.5 },
  body: { color: C.ink, fontSize: 15, lineHeight: 22 },
  small: { color: C.muted, fontSize: 13, lineHeight: 18 },
  label: { color: C.muted, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 6 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: C.gold, borderRadius: 999, paddingVertical: 14, paddingHorizontal: 22, ...shadow },
  btnSoft: { backgroundColor: C.goldSoft, elevation: 0, shadowOpacity: 0 },
  btnLine: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.gold, elevation: 0, shadowOpacity: 0 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '600', letterSpacing: 0.3 },
  chip: { borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: C.gold, borderColor: C.gold },
  chipText: { color: C.brown, fontSize: 14, fontWeight: '500' },
  chipSub: { color: C.muted, fontSize: 12, marginTop: 1 },
  input: { borderWidth: 1, borderColor: C.line, backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: C.ink },
  shade: { flex: 1, backgroundColor: C.shade },
  sheet: { backgroundColor: C.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, maxHeight: '92%' },
  grab: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#D8CBB3', marginTop: 10 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10 },
  sheetTitle: { flex: 1, fontFamily: SERIF, fontSize: 22, color: C.brown },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card },
  sheetFoot: { paddingHorizontal: 20, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line },
  day: { width: 92, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: 16, paddingVertical: 10, alignItems: 'center' },
  dayTop: { color: C.muted, fontSize: 12 },
  dayMid: { color: C.brown, fontSize: 15, fontWeight: '600', marginVertical: 2 },
  daySub: { color: C.muted, fontSize: 12 },
  card: { backgroundColor: C.card, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: C.line },
  note: { backgroundColor: C.goldSoft, borderColor: '#E2D2AE', borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 14 },
});
