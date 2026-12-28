// The app's own building blocks. Every screen is made of these, so the whole app looks and behaves as one (DESIGN.md).
import React, { useCallback, useRef, useState } from 'react';
import { ActionSheetIOS, ActivityIndicator, Alert, Image as RNImage, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, View, findNodeHandle, useWindowDimensions } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Image as Photo } from 'expo-image';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { S, R, T, Raised, styles, thin, useC } from '../core/theme';
import { LockCover } from '../core/lock';
import { OUT, appear, enter } from '../core/motion';
import { imageUrl } from '../core/api';
import { useOffline } from '../core/live';
import { ago } from '../core/format';
import Layer, { useUp } from '../core/layer';
import { From, Nav, useNav } from '../nav/context';
import * as I from './icons';

/* ---------- words ---------- */
// <Txt t="head" c="soft">…</Txt>   t: title hero figure head body strong small tiny;  c: a colour name of the theme
export function Txt({ t = 'body', c = 'ink', center, style, children, ...rest }) {
  const C = useC();
  return <Text style={thin(C, [T[t], { color: C[c] || c }, center && { textAlign: 'center' }, style])} maxFontSizeMultiplier={t === 'hero' || t === 'title' ? 1.3 : 1.8} {...rest}>{children}</Text>;
}

// Words that are not a <Txt>: the same thinner weight in the dark version.
export const Words = ({ style, ...rest }) => { const C = useC(); return <Text style={thin(C, style)} {...rest} />; };

/* ---------- touch ---------- */
const APress = Animated.createAnimatedComponent(Pressable);
// Anything that is pressed. It shrinks a touch under the finger. Always at least 44 points tall (hitSlop when it looks smaller).
export function Press({ children, style, onPress, disabled, label, role = 'button', still, state, ...rest }) {
  const [down, setDown] = useState(false);
  return (
    <APress
      accessibilityRole={role} accessibilityLabel={label} accessibilityState={{ disabled: Boolean(disabled), ...state }}
      disabled={disabled} onPress={onPress} onPressIn={() => setDown(true)} onPressOut={() => setDown(false)} pressRetentionOffset={20}
      style={[style, { transform: [{ scale: down && !still ? 0.97 : 1 }], opacity: disabled ? 0.45 : down && still ? 0.6 : 1, transitionProperty: ['transform', 'opacity'], transitionDuration: 120, transitionTimingFunction: 'ease-out' }]}
      {...rest}
    >
      {children}
    </APress>
  );
}
// kind: main (one per screen or card) | plain | quiet | bad.  Press runs `onPress`; while a promise runs the button waits.
// Buttons in a page's heading (Screen `actions`) are all of one size and stand on the page itself, so they get a card's colours.
const Head = React.createContext(false);
export function Btn({ title, onPress, kind = 'plain', icon: Icon, small: little, busy, disabled, style, testID, label }) {
  const s = useBtn();
  const C = useC();
  const head = React.useContext(Head); const small = little && !head;
  const [wait, setWait] = useState(false);
  const alive = useRef(true);
  React.useEffect(() => () => { alive.current = false; }, []);
  const go = useCallback(async () => {
    const r = onPress && onPress();
    if (r && r.then) { setWait(true); try { await r; } finally { if (alive.current) setWait(false); } }
  }, [onPress]);
  const color = kind === 'main' ? C.onGold : kind === 'bad' ? C.bad : kind === 'quiet' ? C.goldText : C.ink;
  const waiting = busy || wait;
  return (
    <Press onPress={go} disabled={disabled || waiting} label={label || title} testID={testID} hitSlop={small ? S.xs : 0} style={[s.btn, s[kind], small && s.small, head && kind === 'plain' && s.head, style]}>
      {waiting ? <ActivityIndicator size="small" color={color} /> : Icon ? <Icon size={small ? 16 : 18} color={color} strokeWidth={2} /> : null}
      <Words style={[small ? T.small : T.strong, { color, fontWeight: '600' }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>{title}</Words>
    </Press>
  );
}
const useBtn = styles((C) => ({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: S.sm, minHeight: 44, paddingHorizontal: S.lg, borderRadius: R.md },
  small: { minHeight: 36, paddingHorizontal: S.md, borderRadius: R.sm, gap: S.sm }, head: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  main: { backgroundColor: C.goldFill }, plain: { backgroundColor: C.sunk }, quiet: { backgroundColor: 'transparent', paddingHorizontal: S.sm }, bad: { backgroundColor: C.badSoft },
}));
export function IconBtn({ icon: Icon, label, onPress, on, color, size = 20, style, testID, disabled, dot }) {
  const C = useC();
  const head = React.useContext(Head);
  return (
    <Press onPress={onPress} label={label} disabled={disabled} testID={testID} state={on === undefined ? undefined : { selected: on }} style={[{ width: 44, height: 44, borderRadius: R.md, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.goldSoft : 'transparent' }, head && { backgroundColor: on ? C.goldSoft : C.card, borderWidth: 1, borderColor: on ? C.gold : C.line }, style]}>
      <Icon size={size} color={color || (on ? C.goldText : C.soft)} strokeWidth={1.9} />
      {dot ? <View style={{ position: 'absolute', top: S.sm, right: S.sm, width: 10, height: 10, borderRadius: R.pill, backgroundColor: C.gold, borderWidth: 2, borderColor: C.card }} /> : null}
    </Press>
  );
}

/* ---------- surfaces ---------- */
export function Card({ children, style, pad = S.lg, onPress, label, testID }) {
  const s = useCard();
  if (onPress) return <Press onPress={onPress} label={label} testID={testID} style={[s.card, { padding: pad }, style]}>{children}</Press>;
  return <View testID={testID} style={[s.card, { padding: pad }, style]}>{children}</View>;
}
const useCard = styles((C) => ({ card: { backgroundColor: C.card, borderRadius: R.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, ...(C.dark ? { borderTopWidth: 1, borderTopColor: C.edge } : {}) } }));
// A card with its heading, an optional line under it, and one action at the right.
// `bleed`: the content runs to the card's edges (a strip that slides sideways, a full-width list), the heading keeps its space.
const mid = { flexDirection: 'row', alignItems: 'center', gap: S.md, flexShrink: 0 }; // a sign stands in the middle of its line, whatever it is
export function Section({ title, note, action, onAction, right, children, style, pad = S.lg, gap = S.md, bleed, testID }) {
  return (
    <Card style={[{ gap }, bleed && { paddingVertical: S.lg }, style]} pad={bleed ? 0 : pad} testID={testID}>
      {title ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 24, paddingHorizontal: bleed ? S.lg : 0 }}>
          <View style={{ flex: 1 }}>
            <Txt t="head" accessibilityRole="header">{title}</Txt>
            {note ? <Txt t="small" c="faint">{note}</Txt> : null}
          </View>
          {right ? <View style={mid}>{right}</View> : null}
          {action ? <Btn kind="quiet" small title={action} onPress={onAction} /> : null}
        </View>
      ) : null}
      {children}
    </Card>
  );
}
export const Line = ({ style }) => { const C = useC(); return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: C.line }, style]} />; };
// A card or block that rises in when its page opens; n = its place in the order. Not for rows of a long list.
export function Rise({ n = 0, children, style }) {
  const still = useReducedMotion();
  return <Animated.View style={[style, still ? null : enter(n)]}>{children}</Animated.View>;
}
// Two columns on a wide page, one under the other when there is less than `at` points of room. share = how much wider the left is.
export function Columns({ left, right, share = 1.62, at = 880, gap = S.lg, style }) {
  const [w, setW] = useState(0);
  const side = w >= at;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={[{ gap }, side && { flexDirection: 'row', alignItems: 'flex-start' }, style]}>
      {w ? <><View style={[{ gap }, side && { flex: share }]}>{left}</View><View style={[{ gap }, side && { flex: 1 }]}>{right}</View></> : null}
    </View>
  );
}
// Children in equal columns; as many as fit with each at least `min` wide. `even`: no card is left alone in a half-empty last
// row: the number of columns that fills the rows best is taken, and the last row spreads over the whole width.
export function Grid({ min = 260, gap = S.lg, even, children, style }) {
  const [w, setW] = useState(0);
  const items = React.Children.toArray(children).filter(Boolean);
  const most = w ? Math.max(1, Math.min(items.length, Math.floor((w + gap) / (min + gap)))) : 1;
  let n = most;
  if (even) while (n > 2 && items.length % n && items.length % n < n - 1) n -= 1;
  if (n < 2 || (items.length % n && items.length % n < n - 1)) n = most;
  const over = even ? items.length % n : 0; const wide = over ? Math.floor((w - gap * (over - 1)) / over) : 0;
  const each = w ? Math.floor((w - gap * (n - 1)) / n) : 0;
  return (
    <View onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))} style={[{ flexDirection: 'row', flexWrap: 'wrap', gap }, style]}>
      {w ? items.map((c, i) => <View key={c.key || i} style={{ width: over && i >= items.length - over ? wide : each }}>{c}</View>) : null}
    </View>
  );
}

/* ---------- small signs ---------- */
// tone: gold ok bad warn blue plain. Never colour alone: the word says it too.
export function Pill({ text, tone = 'plain', icon: Icon, style }) {
  const C = useC();
  const [bg, fg] = { gold: [C.goldSoft, C.goldText], ok: [C.okSoft, C.ok], bad: [C.badSoft, C.bad], warn: [C.warnSoft, C.warn], blue: [C.blueSoft, C.blue], plain: [C.sunk, C.soft] }[tone];
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: S.xs, backgroundColor: bg, borderRadius: R.pill, paddingHorizontal: S.sm, paddingVertical: S.xs, alignSelf: 'flex-start' }, style]}>
      {Icon ? <Icon size={13} color={fg} strokeWidth={2.2} /> : null}
      <Words style={[T.tiny, { color: fg, fontWeight: '600' }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>{text}</Words>
    </View>
  );
}
export function Badge({ n, tone = 'gold' }) {
  const C = useC();
  if (!n) return null;
  return <View style={{ minWidth: 24, height: 24, borderRadius: R.pill, paddingHorizontal: S.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: tone === 'bad' ? C.bad : C.goldSoft }}><Words style={[T.tiny, { fontWeight: '700', fontVariant: ['tabular-nums'], color: tone === 'bad' ? C.card : C.goldText }]} maxFontSizeMultiplier={1.2}>{n > 99 ? '99+' : n}</Words></View>;
}
// The icon has no box behind it; `tone` colours it only when it says something (bad, warn, ok, blue, gold), so long lists stay calm.
// A row in a list: picture or icon, title, second line, something at the right. onPress adds the chevron.
// `plain`: a press does something at once (a menu, a row with its own button), so no arrow to another page.
export function Row({ icon: Icon, image, tone, title, sub, right, value, onPress, style, last, testID, lines = 2, plain }) {
  const C = useC();
  const inside = (
    <>
      {image !== undefined ? <Pic uri={image} size={44} /> : Icon ? <View style={{ width: 24, alignItems: 'flex-start' }}><Icon size={20} color={tone === 'gold' ? C.goldText : ['bad', 'warn', 'ok', 'blue'].includes(tone) ? C[tone] : C.soft} strokeWidth={1.9} /></View> : null}
      <View style={{ flex: 1, gap: S.xxs }}>
        <Txt t="strong" numberOfLines={lines}>{title}</Txt>
        {sub ? <Txt t="small" c="soft" numberOfLines={lines}>{sub}</Txt> : null}
      </View>
      {value !== undefined ? <Txt t="strong" style={{ fontVariant: ['tabular-nums'] }}>{value}</Txt> : null}
      {right ? <View style={mid}>{right}</View> : null}
      {onPress && !plain ? <I.ChevronRight size={18} color={C.faint} /> : null}
    </>
  );
  const st = [{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 56, paddingVertical: S.sm }, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }, style];
  return onPress ? <Press still onPress={onPress} label={[title, sub, value].filter((x) => typeof x === 'string').join(', ')} testID={testID} style={st}>{inside}</Press> : <View testID={testID} style={st}>{inside}</View>;
}
export function Pic({ uri, size = 44, round, style, icon: Icon = I.Image }) {
  const C = useC();
  const [bad, setBad] = useState('');
  const box = { width: size, height: size, borderRadius: round ? size / 2 : Math.min(R.md, size / 4), backgroundColor: C.sunk };
  if (!uri || bad === uri) return <View style={[box, { alignItems: 'center', justifyContent: 'center' }, style]}><Icon size={size * 0.4} color={C.faint} strokeWidth={1.6} /></View>;
  return <RNImage source={{ uri: imageUrl(uri, size > 200 ? 960 : 320) }} onError={() => setBad(uri)} style={[box, C.dark && { opacity: C.photo }, style]} accessibilityIgnoresInvertColors />;
}

/* ---------- typing and choosing ---------- */
export const Field = React.forwardRef(function Field({ label, hint, error, style, box, multiline, onBlur, onFocus, right, onChangeText, autoFocus, ...rest }, ref) {
  const s = useField();
  const typed = React.useContext(Typed);
  const C = useC();
  const [on, setOn] = useState(false);
  const up = useUp(); const here = useRef(null); // the first box of a panel gets the keyboard once the panel has slid in
  React.useEffect(() => { if (autoFocus && up && here.current) here.current.focus(); }, [up]); // eslint-disable-line react-hooks/exhaustive-deps
  const both = useCallback((r) => { here.current = r; if (typeof ref === 'function') ref(r); else if (ref) ref.current = r; }, [ref]);
  return (
    <View style={[{ gap: S.sm }, style]}>
      {label ? <Txt t="small" c="soft" style={{ fontWeight: '600' }}>{label}</Txt> : null}
      <View style={[s.box, on && s.on, error && s.err, box]}>
        <TextInput ref={both} accessibilityLabel={label} placeholderTextColor={C.faint} selectionColor={C.gold} multiline={multiline} style={[T.body, s.input, multiline && { minHeight: 96, textAlignVertical: 'top', paddingTop: S.md }]} keyboardAppearance={C.dark ? 'dark' : 'light'} onChangeText={(t) => { if (typed) typed(); if (onChangeText) onChangeText(t); }} onFocus={(e) => { setOn(true); if (onFocus) onFocus(e); }} onBlur={(e) => { setOn(false); if (onBlur) onBlur(e); }} {...rest} />
        {right}
      </View>
      {error ? <Txt t="small" c="bad" accessibilityLiveRegion="polite">{error}</Txt> : hint ? <Txt t="small" c="faint">{hint}</Txt> : null}
    </View>
  );
});
const useField = styles((C) => ({
  box: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.sunk, borderRadius: R.md, borderWidth: 1.5, borderColor: 'transparent' },
  on: { borderColor: C.gold, backgroundColor: C.card }, err: { borderColor: C.bad },
  input: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: S.md, paddingVertical: S.sm, color: C.ink, lineHeight: undefined, outlineStyle: 'none' },
}));
export function SearchBox({ value, onChange, placeholder = 'Search', style }) {
  const C = useC();
  return <View style={[{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.sunk, borderRadius: R.md, paddingLeft: S.md, minHeight: 44 }, style]}><I.Search size={18} color={C.faint} /><TextInput value={value} onChangeText={onChange} placeholder={placeholder} accessibilityLabel={placeholder} placeholderTextColor={C.faint} autoCorrect={false} returnKeyType="search" style={[T.body, { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: S.sm, color: C.ink, lineHeight: undefined, outlineStyle: 'none' }]} />{value ? <IconBtn icon={I.X} label="Clear the search" size={18} onPress={() => onChange('')} /> : null}</View>;
}
// Two to five choices side by side. options: [['day', 'Day'], …] or ['Day', …]
export function Seg({ options, value, onChange, style, small }) {
  const C = useC();
  return (
    <View accessibilityRole="tablist" style={[{ flexDirection: 'row', flexWrap: 'wrap', backgroundColor: C.sunk, borderRadius: R.md, padding: S.xs, alignSelf: 'flex-start', maxWidth: '100%' }, style]}>
      {options.map((o) => { const [v, t, n] = Array.isArray(o) ? o : [o, o]; const on = v === value; return (
        <Pressable key={String(v)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t} onPress={() => onChange(v)} hitSlop={small ? S.sm : S.xs} style={{ flexDirection: 'row', gap: S.sm, minHeight: small ? 32 : 36, paddingHorizontal: small ? S.md : S.lg, borderRadius: R.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.card : 'transparent', ...(on && !C.dark ? { boxShadow: '0 1px 3px rgba(33,26,19,0.14)' } : on ? { backgroundColor: C.line } : {}) }}>
          <Words style={[T.small, { fontWeight: on ? '600' : '500', color: on ? C.ink : C.soft }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{t}</Words>{n ? <Badge n={n} /> : null}
        </Pressable>); })}
    </View>
  );
}
// The one row over a long list: the search, and a button that opens a panel with what is changed rarely (a gold dot when
// something is chosen there). <Filters value={q} onChange={setQ} set={kind !== 'all'} onClear={…}><FilterGroup label="Kind"><Chips … /></FilterGroup></Filters>
export function Filters({ value, onChange, placeholder, set, onClear, title = 'What to show', children, style, testID = 'filter' }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: S.sm }, style]}>
      {onChange ? <SearchBox value={value} onChange={onChange} placeholder={placeholder} style={{ flex: 1 }} /> : null}
      <IconBtn icon={I.SlidersHorizontal} label={set ? 'Filter, something is chosen' : 'Filter'} on={Boolean(set)} dot={Boolean(set)} onPress={() => setOpen(true)} testID={testID} />
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        {children}
        {set && onClear ? <Btn title="Show everything" onPress={() => { onClear(); setOpen(false); }} style={{ alignSelf: 'flex-start' }} testID={`${testID}-clear`} /> : null}
      </Sheet>
    </View>
  );
}
export const FilterGroup = ({ label, children }) => <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>{label}</Txt>{children}</View>;
// Filter chips that wrap to more lines.
export function Chips({ options, value, onChange, style, many }) {
  const C = useC();
  const has = (v) => (many ? (value || []).includes(v) : value === v);
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }, style]}>
      {options.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; const on = has(v); return (
        <Press key={String(v)} label={t} state={{ selected: on }} hitSlop={4} onPress={() => onChange(many ? (on ? value.filter((x) => x !== v) : [...(value || []), v]) : v)} style={{ minHeight: 36, paddingHorizontal: S.md, borderRadius: R.sm, justifyContent: 'center', backgroundColor: on ? C.goldSoft : C.card, borderWidth: 1, borderColor: on ? C.gold : C.line }}>
          <Words style={[T.small, { fontWeight: '600', color: on ? C.goldText : C.soft }]} maxFontSizeMultiplier={1.3}>{t}</Words>
        </Press>); })}
    </View>
  );
}
export function Toggle({ title, note, value, onChange, last, disabled }) {
  const C = useC();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 56, paddingVertical: S.sm }, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }]}>
      <View style={{ flex: 1 }}><Txt t="body">{title}</Txt>{note ? <Txt t="small" c="faint">{note}</Txt> : null}</View>
      <Switch value={Boolean(value)} onValueChange={onChange} disabled={disabled} accessibilityLabel={title} trackColor={{ true: C.gold, false: C.line }} thumbColor={C.knob} ios_backgroundColor={C.line} {...(Platform.OS === 'web' ? { activeThumbColor: C.knob } : {})} />
    </View>
  );
}
export function Stepper({ value, onChange, min = 0, max = 9999, label }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center' }}><IconBtn icon={I.Minus} label={`Less ${label || ''}`} disabled={value <= min} onPress={() => onChange(Math.max(min, value - 1))} /><Txt t="strong" center style={{ minWidth: 34, fontVariant: ['tabular-nums'] }}>{value}</Txt><IconBtn icon={I.Plus} label={`More ${label || ''}`} disabled={value >= max} onPress={() => onChange(Math.min(max, value + 1))} /></View>;
}

// "More": things that are done rarely, in the iPad's own small menu beside the button. items: [{ title, onPress, icon, bad, disabled }]
export function MoreBtn({ items, label = 'More', icon = I.Ellipsis, style, testID = 'more' }) {
  const C = useC();
  const here = useRef(null); const [at, setAt] = useState(null);
  const list = items.filter(Boolean); if (!list.length) return null;
  const open = () => {
    if (Platform.OS !== 'ios') { here.current.measureInWindow((x, y, w, h) => setAt({ x, right: x + w, y: y + h })); return; }
    ActionSheetIOS.showActionSheetWithOptions({
      options: [...list.map((i) => i.title), 'Cancel'], cancelButtonIndex: list.length, anchor: findNodeHandle(here.current), userInterfaceStyle: C.dark ? 'dark' : 'light',
      destructiveButtonIndex: list.map((i, n) => (i.bad ? n : -1)).filter((n) => n >= 0), disabledButtonIndices: list.map((i, n) => (i.disabled ? n : -1)).filter((n) => n >= 0),
    }, (n) => { if (list[n]) list[n].onPress(); });
  };
  return (
    <View ref={here} collapsable={false} style={style}>
      <IconBtn icon={icon} label={label} onPress={open} testID={testID} />
      {at ? (
        <Modal transparent visible onRequestClose={() => setAt(null)}><Raised>
          <Pressable accessibilityLabel="Close the menu" onPress={() => setAt(null)} style={StyleSheet.absoluteFill} />
          <MenuBox at={at} rows={list.length}>{list.map((i, n) => <Row plain key={i.title} icon={i.icon} tone={i.bad ? 'bad' : undefined} title={i.title} last={n === list.length - 1} testID={i.testID} onPress={i.disabled ? undefined : () => { setAt(null); i.onPress(); }} />)}</MenuBox>
        </Raised></Modal>) : null}
    </View>
  );
}
// Under its button: from the button's left edge where there is room, else up to its right edge; never past the bottom of the window.
const MENU = 280;
const MenuBox = ({ at, rows, children }) => { const C = useC(); const win = useWindowDimensions(); return <View style={{ position: 'absolute', top: Math.max(S.sm, Math.min(at.y + S.xs, win.height - rows * 57 - S.lg)), left: at.x + MENU + S.sm <= win.width ? at.x : Math.max(S.sm, at.right - MENU), width: MENU, paddingHorizontal: S.lg, borderRadius: R.md, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, boxShadow: '0 6px 18px rgba(33,26,19,0.12)' }}>{children}</View>; };
// Under every photo that can be changed: the same buttons with the same words. `has`: there is a photo. Leave out what is not possible.
export function PhotoButtons({ has, name = 'the photo', busy, onChoose, onCamera, onMove, moving, onLink, onRemove }) {
  const off = async () => { if (await ask('Take the photo off?', 'The place stays without a photo until you choose another one.', 'Take it off')) onRemove(); };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: S.xs }}>
      <View style={{ flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.sm }}>
      <Btn small icon={I.Image} title={has ? 'Change the photo' : 'Choose a photo'} label={`${has ? 'Change' : 'Choose'}: ${name}`} busy={busy} onPress={onChoose} testID="photo-choose" />
      {onCamera ? <Btn small icon={I.Camera} title="Take a photo" disabled={busy} onPress={onCamera} /> : null}
      {has && onMove ? <Btn small icon={I.Move} title={moving ? 'Done moving' : 'Move and zoom'} onPress={onMove} testID="photo-adjust" /> : null}
      </View>
      <MoreBtn label={`More for ${name}`} testID="photo-more" items={[onLink && { title: 'Use a web link', icon: I.Link, onPress: onLink, testID: 'photo-link' }, has && onRemove && { title: 'Take the photo off', icon: I.Trash2, bad: true, onPress: off, testID: 'photo-remove' }]} />
    </View>
  );
}

/* ---------- a panel over the screen ---------- */
// For one short job (add, edit, choose). Cancel at the top left, the job's own button at the top right.
// Closing it with typed words asks first; `typed`: something else was changed (a tick, a colour), so it asks too. `keeps`: what is typed is kept anyway (it saves by itself), so nothing is asked.
const Typed = React.createContext(null);
export function Sheet(props) { return <Raised><Panel {...props} /></Raised>; }
function Panel({ open, onClose, title, action, onAction, actionOff, busy, children, wide, scroll = true, keeps, typed: more }) {
  const C = useC();
  const typed = useRef(false);
  const mark = useCallback(() => { typed.current = true; }, []);
  React.useEffect(() => { typed.current = false; }, [open]);
  const close = async () => { if ((typed.current || more) && !keeps && !(await ask('Close without saving?', 'What you typed here is lost.', 'Close', { no: 'Go on writing' }))) return; if (onClose) onClose(); };
  // Another page behind it (a notification was tapped): the sheet closes too, and still asks when words would be lost.
  const { moved } = React.useContext(Nav); const seen = useRef(moved);
  React.useEffect(() => { if (seen.current !== moved) { seen.current = moved; if (open) close(); } }, [moved]); // eslint-disable-line react-hooks/exhaustive-deps
  const Body = scroll ? ScrollView : View;
  const fit = Platform.OS === 'web' && scroll ? { flexGrow: 0, flexShrink: 1 } : { flex: 1 }; // in a browser a short job makes a short panel
  return (
    <Layer open={open} transparent={Platform.OS === 'web'} animationType="slide" presentationStyle={Platform.OS === 'web' ? undefined : wide ? 'pageSheet' : 'formSheet'} onRequestClose={close}>
      <GestureHandlerRootView style={[{ flex: 1 }, Platform.OS === 'web' && { backgroundColor: C.shade, alignItems: 'center', justifyContent: 'center' }]}>
        <View accessibilityViewIsModal style={[{ backgroundColor: C.bg }, Platform.OS === 'web' ? { width: wide ? 760 : 560, maxWidth: '94%', ...(scroll ? { maxHeight: '86%' } : { height: '86%' }), borderRadius: R.lg, overflow: 'hidden' } : { flex: 1 }]}>
          <SheetTop title={title} onClose={close} action={action} onAction={onAction} actionOff={actionOff} busy={busy} />
          <KeyboardAvoidingView style={fit} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={60}>
            <Typed.Provider value={mark}><Head.Provider value={false}><Body style={fit} {...(scroll ? { contentContainerStyle: { padding: S.xl, gap: S.lg, paddingBottom: S.xxxl }, keyboardShouldPersistTaps: 'handled', keyboardDismissMode: 'interactive' } : {})}>{open ? children : null}</Body></Head.Provider></Typed.Provider>
          </KeyboardAvoidingView>
          <ToastHost under={60} />
          <LockCover />
        </View>
      </GestureHandlerRootView>
    </Layer>
  );
}
function SheetTop({ title, onClose, action, onAction, actionOff, busy }) {
  const C = useC(); const side = useWindowDimensions().width < 480 ? 72 : 112;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingHorizontal: S.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line, backgroundColor: C.card }}>
      <View style={{ minWidth: side, alignItems: 'flex-start' }}><Btn kind="quiet" title={action ? 'Cancel' : 'Close'} onPress={onClose} testID="sheet-close" /></View>
      <Txt t="head" center numberOfLines={side < 112 ? 2 : 1} style={{ flex: 1 }} accessibilityRole="header">{title}</Txt>
      <View style={{ minWidth: side, alignItems: 'flex-end' }}>{action ? <Btn kind="main" title={action} onPress={onAction} disabled={actionOff} busy={busy} testID="sheet-action" /> : null}</View>
    </View>
  );
}
// ask('Cancel this bill?', 'It stays in the list as cancelled.', 'Cancel the bill') gives true or false. `bad` colours it red.
let asking = null; // the question now on the screen
export function ask(title, text, yes, { bad = true, no = 'Keep it' } = {}) {
  if (Platform.OS === 'web') return Promise.resolve(window.__ask ? window.__ask(title) : window.confirm(`${title}\n\n${text || ''}`));
  if (asking && asking.title === title) return Promise.resolve(false); // a double tap: the question is on the screen already
  return new Promise((ok) => {
    const me = asking = { title };
    const say = (v) => () => { if (asking === me) asking = null; ok(v); };
    Alert.alert(title, text, [{ text: no, style: 'cancel', onPress: say(false) }, { text: yes, style: bad ? 'destructive' : 'default', onPress: say(true) }], { cancelable: false });
  });
}

/* ---------- a short word at the bottom ---------- */
let say = []; let last = null; // the panel on top shows it; when that panel closes, the page under it goes on with it
const LASTS = { bad: 6000, ok: 3200 };
export function toast(text, tone = 'ok') { last = { text, tone, at: Date.now() }; (say[say.length - 1] || (() => {}))(last); }
// At the top, so it never lies over the buttons she wants to press next; in a sheet under its title.
export function ToastHost({ under = 0 }) {
  const C = useC();
  const [m, setM] = useState(null);
  React.useEffect(() => {
    say = [...say, setM];
    return () => { const top = say[say.length - 1] === setM; say = say.filter((f) => f !== setM); if (top && last && Date.now() - last.at < LASTS[last.tone] - 800 && say.length) say[say.length - 1](last); };
  }, []);
  React.useEffect(() => { if (!m) return undefined; const t = setTimeout(() => setM(null), Math.max(800, LASTS[m.tone] - (Date.now() - m.at))); return () => clearTimeout(t); }, [m]);
  if (!m) return null;
  const Icon = m.tone === 'bad' ? I.TriangleAlert : I.CircleCheck;
  return (
    <SafeAreaView edges={under ? [] : ['top']} pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: under + S.md, alignItems: 'center' }} /* never over Back at the left */>
      <Animated.View key={m.at} entering={appear}>
        <Pressable onPress={() => { last = null; setM(null); }} accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, maxWidth: 520, marginHorizontal: S.lg, backgroundColor: C.dark ? C.edge : C.ink, borderRadius: R.md, paddingHorizontal: S.lg, paddingVertical: S.md }}>
          <Icon size={18} color={m.tone === 'bad' ? C.badOnInk : C.okOnInk} /><Words style={[T.small, { color: C.onInk, fontWeight: '500', flexShrink: 1 }]}>{m.text}</Words>
        </Pressable>
      </Animated.View>
    </SafeAreaView>
  );
}
// await act(() => post(...), 'Saved') : runs it, says it worked ('Saved', or a function of the answer), or says why not. Gives the answer, or null when it failed.
export async function act(run, ok) { try { const r = await run(); if (ok) toast(typeof ok === 'function' ? ok(r) : ok); return r === undefined || r === null ? true : r; } catch (e) { toast(e.message, 'bad'); return null; } }

/* ---------- nothing yet, waiting, not working ---------- */
// `quiet`: the page's header already has this button, so it is not shown a second time here.
// Something she wrote that can be long: its first lines, and the rest when she wants it.
export function Long({ text, lines = 6, t }) {
  const [all, setAll] = useState(false);
  const long = String(text || '').length > lines * 90 || String(text || '').split('\n').length > lines;
  return <View style={{ gap: S.xs }}><Txt t={t} numberOfLines={long && !all ? lines : undefined}>{text}</Txt>{long ? <Btn small kind="quiet" title={all ? 'Show less' : 'Show all'} onPress={() => setAll(!all)} style={{ alignSelf: 'flex-start', marginLeft: -S.md }} testID="show-all" /> : null}</View>;
}
export function Empty({ icon: Icon = I.Coffee, title, text, action, onAction, quiet, style }) {
  const C = useC();
  return (
    <View style={[{ alignItems: 'center', gap: S.sm, paddingVertical: S.xxl, paddingHorizontal: S.lg }, style]}>
      <View style={{ marginBottom: S.xs }}><Icon size={28} color={C.faint} strokeWidth={1.6} /></View>
      <Txt t="head" center>{title}</Txt>
      {text ? <Txt t="small" c="soft" center style={{ maxWidth: 380 }}>{text}</Txt> : null}
      {action && !quiet ? <Btn title={action} onPress={onAction} style={{ marginTop: S.sm }} /> : null}
    </View>
  );
}
const PULSE = { '0%': { opacity: 0.55 }, '50%': { opacity: 1 }, '100%': { opacity: 0.55 } };
export function Bone({ w = '100%', h = 16, r = 8, style }) { const C = useC(); return <Animated.View style={[{ width: w, height: h, borderRadius: r, backgroundColor: C.sunk, animationName: PULSE, animationDuration: '1400ms', animationIterationCount: 'infinite', animationTimingFunction: 'ease-in-out' }, style]} />; }
export const Bones = ({ rows = 4 }) => <View accessibilityLabel="Loading" style={{ gap: S.md }}>{Array.from({ length: rows }, (_, i) => <View key={i} style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}><Bone w={24} h={24} r={R.sm} /><View style={{ flex: 1, gap: S.sm }}><Bone w={`${70 - (i % 3) * 12}%`} h={14} /><Bone w={`${45 - (i % 2) * 10}%`} h={11} /></View></View>)}</View>;
// <Load of={live}>{(data) => …}</Load> : grey shapes first, then the data; a fault with nothing kept says so with Try again.
export function Load({ of, rows, children, empty }) {
  if (of.data !== null && of.data !== undefined) { const e = empty && empty(of.data); return e || children(of.data); }
  if (of.error) return <Empty icon={of.offline ? I.WifiOff : I.TriangleAlert} title={of.offline ? 'No internet connection' : 'This could not be loaded'} text={of.offline ? 'It has not been opened on this iPad before, so there is nothing kept to show.' : of.error} action="Try again" onAction={of.reload} />;
  return <Bones rows={rows} />;
}

// One box for "not switched on yet" and similar. tone: warn | blue | gold | ok | bad. `action`: at most one next step.
export function Notice({ title, text, tone = 'warn', icon, action, onAction, children, style }) {
  const C = useC();
  const Icon = icon || { bad: I.TriangleAlert, ok: I.CircleCheck }[tone] || I.Info;
  const [bg, fg] = { gold: [C.goldSoft, C.goldText], ok: [C.okSoft, C.ok], bad: [C.badSoft, C.bad], blue: [C.blueSoft, C.blue] }[tone] || [C.warnSoft, C.warn];
  return (
    <View accessible={!action && !children} style={[{ flexDirection: 'row', gap: S.md, padding: S.lg, borderRadius: R.md, backgroundColor: bg }, style]}>
      <Icon size={20} color={fg} strokeWidth={1.9} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: S.xs }}>
        {title ? <Txt t="strong">{title}</Txt> : null}
        {text ? <Txt t="small" c="soft">{text}</Txt> : null}
        {action ? <Btn title={action} onPress={onAction} style={{ alignSelf: 'flex-start', marginTop: S.sm, backgroundColor: C.card }} /> : null}
        {children}
      </View>
    </View>
  );
}
// White paper and previews of white pages: clearly dimmer in the dark version, with a thin edge so they stand on the page.
export function Dim({ children, style }) {
  const C = useC();
  return <View style={[{ borderRadius: R.sm, overflow: 'hidden', borderWidth: C.dark ? 1 : StyleSheet.hairlineWidth, borderColor: C.edge }, C.dark && { opacity: C.paper }, style]}>{children}</View>;
}

/* ---------- a whole screen ---------- */
// At most two buttons with words stand in a heading under 900 points; the others go into one "More" by themselves.
const flat = (x) => React.Children.toArray(x).flatMap((c) => (c && c.type === React.Fragment ? flat(c.props.children) : [c]));
function fold(actions, room) {
  if (room >= 900) return actions;
  const all = flat(actions); const words = all.filter((c) => c.type === Btn);
  if (words.length < 3) return actions;
  const keep = [...words].sort((a, b) => (b.props.kind === 'main') - (a.props.kind === 'main')).slice(0, 2);
  const rest = words.filter((c) => !keep.includes(c));
  return <>{all.filter((c) => !rest.includes(c)).map((c, i) => React.cloneElement(c, { key: c.key || i }))}<MoreBtn items={rest.map(({ props: p }) => ({ title: p.title, icon: p.icon, bad: p.kind === 'bad', disabled: p.disabled || p.busy, onPress: p.onPress, testID: p.testID }))} /></>;
}
const LETTER = T.title.fontSize * 0.45; // about how wide a letter of the title is: buttons go under a title that would break beside them
// Title at the top left (serif), a line under it, actions at the right. `back` shows the way back. Its content scrolls.
// `narrow`: a page that is one form or one list of facts, so that a label and its value stand near each other.
export function Screen({ title, note, back, actions, children, scroll = true, live, wide, narrow, head, padded = true, testID, scrollRef, onScroll, wash }) {
  const C = useC();
  const offline = useOffline(); const { width: room } = useNav(); const edge = room < 480 ? S.lg : S.xl; // the space at the sides
  const lives = (Array.isArray(live) ? live : live ? [live] : []);
  const at = lives.map((l) => l.at).filter(Boolean).sort()[0];
  const [pull, setPull] = useState(false);
  const from = React.useContext(From);
  const gone = offline && at;
  const top = (
    <View style={{ gap: S.xs, paddingBottom: S.md }}>
      {back ? (
        <Press onPress={back} label={from ? `Back to ${from}` : 'Back'} testID="back" hitSlop={{ top: S.sm, bottom: S.sm, left: S.md, right: S.md }} style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs, minHeight: 32, alignSelf: 'flex-start', marginLeft: -6 }}>
          <I.ChevronLeft size={20} color={C.goldText} strokeWidth={2} /><Txt t="small" c="goldText" style={{ fontWeight: '600' }} numberOfLines={1}>{from || 'Back'}</Txt>
        </Press>) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: S.lg, rowGap: S.md, flexWrap: 'wrap' }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: Math.max(220, Math.min(480, String(title || '').length * LETTER)), gap: S.xxs }}>
          <Txt t="title" accessibilityRole="header" numberOfLines={2}>{title}</Txt>
          {gone ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><I.WifiOff size={14} color={C.warn} /><Txt t="small" c="warn" style={{ flexShrink: 1 }}>No internet. This is how it was {ago(new Date(at).toISOString())}.</Txt></View> : note ? <Txt t="small" c="soft">{note}</Txt> : null}
        </View>
        {actions ? <Head.Provider value><View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, flexWrap: 'wrap', maxWidth: '100%' }}>{fold(actions, room)}</View></Head.Provider> : null}
      </View>
    </View>
  );
  const width = narrow ? { width: '100%', maxWidth: 760 + edge * 2, alignSelf: 'flex-start' } : { width: '100%', maxWidth: wide ? undefined : 1180, alignSelf: 'center' };
  if (!scroll) return <View testID={testID} style={{ flex: 1, backgroundColor: C.bg, paddingHorizontal: padded ? edge : 0, paddingTop: S.lg }}><View style={padded ? null : { paddingHorizontal: edge }}>{top}{head}</View>{children}</View>;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {wash && C.dark ? <Wash uri={wash} /> : null}
      <ScrollView ref={scrollRef} onScroll={onScroll} scrollEventThrottle={16} testID={testID} style={{ flex: 1 }} contentContainerStyle={[{ paddingHorizontal: edge, paddingTop: S.lg, paddingBottom: S.xxxl, gap: S.lg }, width]} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
        refreshControl={lives.length && Platform.OS !== 'web' ? <RefreshControl refreshing={pull} tintColor={C.gold} onRefresh={async () => { setPull(true); await Promise.all(lives.map((l) => l.reload())).catch(() => {}); setPull(false); }} /> : undefined}>
        <View>{top}{head}</View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
// Dark version only: the colour of a photo, very soft, behind the heading.
function Wash({ uri }) {
  const C = useC();
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 300, overflow: 'hidden' }}>
      <Photo source={{ uri: imageUrl(uri, 320) }} blurRadius={60} contentFit="cover" transition={600} style={{ position: 'absolute', top: -40, left: -40, right: -40, bottom: -40, opacity: 0.55 }} accessibilityElementsHidden />
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none"><Defs><LinearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={C.bg} stopOpacity={0.25} /><Stop offset="1" stopColor={C.bg} stopOpacity={1} /></LinearGradient></Defs><Rect width="100%" height="100%" fill="url(#wash)" /></Svg>
    </View>
  );
}
export { OUT };
