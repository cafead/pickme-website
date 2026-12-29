import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { View, Text, Modal, ScrollView, TextInput, StyleSheet, Image, KeyboardAvoidingView, Platform, Keyboard, Animated, Dimensions, PixelRatio } from 'react-native';
import { FRAME_MAX } from './frame';
import { Pressable } from './press';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, SERIF, S, R, T } from './theme';
import { Icon, hasIcon } from './icons';
import { photoUrl } from './api';
import { useNoelPhoto } from './Xmas';
import { dayChoices, timeChoices } from './logic';

export { Icon };

export const Script = ({ children, style }) => <Text style={[s.script, style]}>{children}</Text>;
export const Title = ({ children, style }) => <Text style={[s.title, style]}>{children}</Text>;
export const Body = ({ children, style, ...p }) => <Text style={[s.body, style]} {...p}>{children}</Text>;
export const Small = ({ children, style, ...p }) => <Text style={[s.small, style]} {...p}>{children}</Text>;
export const Label = ({ children }) => <Text style={s.label}>{children}</Text>;

// `fit`: one line that shrinks a little instead of wrapping (small buttons side by side).
// `icon`: a name from src/icons.js, in the same colour as the words.
export function Button({ title, onPress, kind = 'main', disabled, style, icon, fit }) {
  const ink = kind === 'main' ? '#fff' : kind === 'line' ? C.goldDark : C.brown;
  return (
    <Pressable
      testID={`b-${String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`}
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={String(title || '')}
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={({ pressed }) => [s.btn, kind === 'soft' && s.btnSoft, kind === 'line' && s.btnLine, disabled && { opacity: 0.45 }, pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }, style]}
    >
      {icon && hasIcon(icon) ? <Icon name={icon} color={ink} /> : null}
      <Text style={[s.btnText, { color: ink }]} {...(fit ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.8 } : {})}>{title}</Text>
    </Pressable>
  );
}

// A choice (size, time, payment). `pill`: a filter above a list (menu groups, Veg only), the only round ones.
export function Chip({ text, on, onPress, sub, disabled, style, testID, pill, icon, label }) {
  return (
    <Pressable testID={testID} onPress={disabled ? undefined : onPress} accessibilityRole="button" accessibilityLabel={label || (sub ? `${text}, ${sub}` : String(text))} accessibilityState={{ selected: Boolean(on), disabled: Boolean(disabled) }}
      style={({ pressed }) => [s.chip, pill && s.chipPill, on && s.chipOn, disabled && { opacity: 0.35 }, pressed && !disabled && { opacity: 0.8, transform: [{ scale: 0.97 }] }, style]}>
      {icon ? <Icon name={icon} color={on ? '#fff' : C.brown} /> : null}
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

// One line of a menu: icon, name, a quiet second line, then a switch or an arrow. Rows sit in a <Rows>.
export function Row({ icon, title, sub, onPress, right, danger, last, testID }) {
  const inner = (
    <View style={[s.row, last && { borderBottomWidth: 0 }]}>
      {icon ? <Icon name={icon} color={danger ? C.bad : C.goldDark} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={[s.rowText, danger && { color: C.bad }]}>{title}</Text>
        {sub ? <Small>{sub}</Small> : null}
      </View>
      {right !== undefined ? right : <Icon name="chevron-right" color={C.muted} />}
    </View>
  );
  return onPress ? <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={title} accessibilityHint={typeof sub === 'string' ? sub : undefined} style={({ pressed }) => pressed && { backgroundColor: C.goldSoft }}>{inner}</Pressable> : inner;
}
export const Rows = ({ children, style }) => {
  const list = React.Children.toArray(children);
  return <View style={[s.rows, style]}>{list.map((el, i) => (i === list.length - 1 ? React.cloneElement(el, { last: true }) : el))}</View>;
};

// How many: minus, the number, plus. 44 pt each. `bin`: at 1 the minus takes the line away.
export function Stepper({ n, onLess, onMore, less = 'One less', more = 'One more', bin, min = 0 }) {
  const stop = !bin && n <= min;
  return (
    <View style={s.stepper}>
      <Pressable onPress={onLess} style={[s.step, stop && { opacity: 0.35 }]} accessibilityRole="button" accessibilityLabel={less}><Icon name={bin && n === 1 ? 'trash-2' : 'minus'} /></Pressable>
      <Text style={s.stepN}>{n}</Text>
      <Pressable onPress={onMore} style={s.step} accessibilityRole="button" accessibilityLabel={more}><Icon name="plus" /></Pressable>
    </View>
  );
}

// A status in words, in a small tag. The colour only repeats what the word says.
export const Tag = ({ text, color = C.goldDark, soft = C.goldSoft }) => <View style={[s.tag, { backgroundColor: soft }]}><Text style={[s.tagText, { color }]} numberOfLines={1}>{text}</Text></View>;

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
            <Pressable onPress={onClose} style={s.close} accessibilityRole="button" accessibilityLabel="Close"><Icon name="x" /></Pressable>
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
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingVertical: 4, paddingHorizontal: 20 }}>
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
  <View style={[s.note, kind === 'bad' && { backgroundColor: C.badSoft }, kind === 'ok' && { backgroundColor: C.okSoft }]}>
    <Text style={[s.body, { color: kind === 'bad' ? C.bad : kind === 'ok' ? C.ok : C.brown }]}>{children}</Text>
  </View>
);

export const s = StyleSheet.create({
  script: { fontFamily: SERIF, fontStyle: 'italic', color: C.goldDark, fontSize: 17 },
  title: T.page,
  body: T.body,
  small: T.small,
  label: { ...T.label, marginBottom: 6 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: S.s, minHeight: 48, backgroundColor: C.goldDark, borderRadius: R.s, paddingVertical: 10, paddingHorizontal: S.l },
  btnSoft: { backgroundColor: C.goldSoft },
  btnLine: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#CDBB92' },
  btnText: { color: '#fff', fontSize: 16, lineHeight: 22, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  chip: { minHeight: 44, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: R.s, paddingVertical: 7, paddingHorizontal: S.m, alignItems: 'center', justifyContent: 'center' },
  chipPill: { borderRadius: R.pill, flexDirection: 'row', gap: 6, paddingHorizontal: 14 },
  chipOn: { backgroundColor: C.goldDark, borderColor: C.goldDark },
  chipText: { color: C.brown, fontSize: 14, lineHeight: 19, fontWeight: '500' },
  chipSub: { color: C.muted, fontSize: 12, lineHeight: 16, fontVariant: ['tabular-nums'] },
  rows: { backgroundColor: C.card, borderRadius: R.l, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: S.l, minHeight: 56, paddingVertical: S.m, paddingHorizontal: S.l, borderBottomWidth: 1, borderBottomColor: C.line },
  rowText: { color: C.brown, fontSize: 16, lineHeight: 22, fontWeight: '500' },
  stepper: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderWidth: 1, borderColor: C.line, borderRadius: R.s, backgroundColor: '#fff' },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stepN: { minWidth: 28, textAlign: 'center', color: C.brown, fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  tag: { borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' },
  tagText: { fontSize: 12, lineHeight: 17, fontWeight: '600' },
  input: { minHeight: 48, borderWidth: 1, borderColor: '#D9CCB4', backgroundColor: '#fff', borderRadius: R.s, paddingHorizontal: S.m, paddingVertical: 11, fontSize: 16, color: C.ink },
  shade: { flex: 1, backgroundColor: C.shade },
  sheet: { backgroundColor: C.bg, borderTopLeftRadius: R.sheet, borderTopRightRadius: R.sheet, maxHeight: '92%' },
  grab: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: '#D8CBB3', marginTop: S.s },
  // The ✕ is 44 pt wide with a 20 pt icon, so its own edge sits 12 pt further out to line up with the text below.
  sheetHead: { flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 8, paddingTop: S.xs, paddingBottom: S.s },
  sheetTitle: { flex: 1, ...T.section },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  sheetFoot: { paddingHorizontal: 20, paddingTop: S.m, borderTopWidth: 1, borderTopColor: C.line },
  day: { width: 92, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: R.s, paddingVertical: S.s, alignItems: 'center' },
  dayTop: { color: C.muted, fontSize: 12, lineHeight: 16 },
  dayMid: { color: C.brown, fontSize: 15, lineHeight: 20, fontWeight: '600', marginVertical: 1 },
  daySub: { color: C.muted, fontSize: 12, lineHeight: 16 },
  card: { backgroundColor: C.card, borderRadius: R.l, padding: S.l, borderWidth: 1, borderColor: C.line },
  note: { backgroundColor: C.goldSoft, borderRadius: R.s, padding: S.m, marginBottom: S.m },
});
