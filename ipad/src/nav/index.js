// The way around the app. The list at the left has every part (src/modules/index.js). Each part keeps its own pages, so going
// to another part and back shows it as it was left. go('orders', 'order', { id }) opens a page of a part from anywhere.
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions, Pressable, Platform } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavigationContainer, NavigationIndependentTree, StackActions, CommonActions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { S, R, T, useC } from '../core/theme';
import { Active, useLive } from '../core/live';
import { Guard, setWhere } from '../core/crash';
import { Badge, Empty, IconBtn, ToastHost, Words, Icons as I } from '../ui';
import { MODULES, GROUPS } from '../modules';
import { usePush } from '../modules/notices/push';
import { From, Nav } from './context';

const FULL = 244, SLIM = 72;
const SMALL = 560; // a window narrower than this has the parts along the bottom, so the page keeps the whole width
const refs = {};

const Stack = createNativeStackNavigator();
function Part({ mod, first }) {
  const C = useC();
  const names = Object.keys(mod.screens);
  const theme = useMemo(() => ({ dark: C.dark, colors: { primary: C.gold, background: C.bg, card: C.card, text: C.ink, border: C.line, notification: C.bad }, fonts: { regular: { fontFamily: 'System', fontWeight: '400' }, medium: { fontFamily: 'System', fontWeight: '500' }, bold: { fontFamily: 'System', fontWeight: '700' }, heavy: { fontFamily: 'System', fontWeight: '800' } } }), [C]);
  return (
    <NavigationIndependentTree>
      <NavigationContainer theme={theme} ref={(r) => { refs[mod.id] = r; }} documentTitle={{ enabled: false }}
        initialState={first && first.screen && first.screen !== 'main' ? { routes: [{ name: 'main' }, { name: first.screen, params: first.params }] } : first && first.params ? { routes: [{ name: 'main', params: first.params }] } : undefined}
        onStateChange={(s) => setWhere(`${mod.id}/${s.routes[s.index].name}`)}>
        <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg }, animation: Platform.OS === 'web' ? 'none' : 'default' }}>
          {names.map((n) => <Stack.Screen key={n} name={n} component={wrap(mod, n)} options={mod.options && mod.options[n]} />)}
        </Stack.Navigator>
      </NavigationContainer>
    </NavigationIndependentTree>
  );
}
// Every page gets { params, push(screen, params), back() } and is guarded: a fault shows a friendly note, not a dead app.
const wrapped = new Map();
function wrap(mod, name) {
  const key = `${mod.id}/${name}`;
  if (!wrapped.has(key)) {
    const Page = mod.screens[name];
    wrapped.set(key, function Wrapped({ route, navigation }) {
      const push = useCallback((s, p) => navigation.push(s, p), [navigation]);
      const back = useCallback(() => { if (navigation.canGoBack()) navigation.goBack(); }, [navigation]);
      const partOn = useContext(Active);
      const [front, setFront] = useState(true);
      useEffect(() => { const a = navigation.addListener('focus', () => setFront(true)); const b = navigation.addListener('blur', () => setFront(false)); return () => { a(); b(); }; }, [navigation]);
      const st = navigation.getState(); const here = st.routes.findIndex((r) => r.key === route.key);
      return (
        <From.Provider value={here === 1 ? mod.name : ''}><Active.Provider value={partOn && front}>
          <Guard where={key} fallback={(again) => <Empty icon={I.TriangleAlert} title="Something went wrong on this page" text="It has been reported by itself. The rest of the app still works." action="Open it again" onAction={again} style={{ flex: 1, justifyContent: 'center' }} />}>
            <Page params={route.params || {}} push={push} back={name === 'main' ? undefined : back} navigation={navigation} />
          </Guard>
        </Active.Provider></From.Provider>
      );
    });
  }
  return wrapped.get(key);
}

function useCount(mod) { return mod.useCount ? mod.useCount() : 0; } // eslint-disable-line react-hooks/rules-of-hooks
// Gold says "something waits"; red only for orders nobody has received yet.
const useRed = (mod) => (useLive(mod.id === 'orders' ? '/api/desk/orders' : null, 8).data || []).some((o) => o.status === 'pending');
function Item({ mod, on, onPress }) {
  const C = useC();
  const n = useCount(mod); const red = useRed(mod);
  const Icon = mod.icon;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={n ? `${mod.name}, ${n} waiting` : mod.name} accessibilityState={{ selected: on }} testID={`nav-${mod.id}`}
      style={({ pressed, hovered }) => ({ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 44, borderRadius: R.md, paddingHorizontal: S.md, backgroundColor: on ? C.goldSoft : pressed || hovered ? C.sunk : 'transparent' })}>
      <Icon size={20} color={on ? C.goldText : C.soft} strokeWidth={1.9} />
      <Words style={[T.side, { flex: 1, fontWeight: on ? '600' : '500', color: on ? C.goldText : C.ink }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{mod.name}</Words><Badge n={n} tone={red ? 'bad' : 'gold'} />
    </Pressable>
  );
}
// Upright and on half a screen: a narrow strip with the five parts she needs most, each with its name, the part she is in when
// it is another one, and "All" for the whole list.
const MOST = ['home', 'orders', 'billing', 'chats', 'money'].map((id) => MODULES.find((m) => m.id === id));
const REST = MODULES.filter((m) => !MOST.includes(m) && !m.hidden);
// Short names, where the first word of a part's name would not say which one it is.
const NAMES = { notices: 'Alerts', ask: 'Claude', requests: 'Requests', ideas: 'Ideas', shop: 'Guest view', photos: 'Photos', studio: 'Studio', site: 'Website', paper: 'Paper', supplierbills: 'Suppliers', walk: '3D cafe', newcafe: 'New cafe' };
function Tab({ name, label, icon: Icon, on, n, red, onPress, testID }) {
  const C = useC();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={n ? `${label || name}, ${typeof n === 'number' ? `${n} waiting` : 'something waits'}` : label || name} accessibilityState={{ selected: on }} testID={testID}
      style={({ pressed, hovered }) => ({ alignItems: 'center', justifyContent: 'center', gap: S.xs, minHeight: 56, paddingVertical: S.xs, borderRadius: R.md, backgroundColor: on ? C.goldSoft : pressed || hovered ? C.sunk : 'transparent' })}>
      <View><Icon size={22} color={on ? C.goldText : C.soft} strokeWidth={1.9} />{n ? <View style={{ position: 'absolute', top: -S.xs, right: -S.xs, width: 10, height: 10, borderRadius: R.pill, backgroundColor: red ? C.bad : C.gold, borderWidth: 2, borderColor: on ? C.goldSoft : C.side }} /> : null}</View>
      <Words style={[T.tab, { fontWeight: on ? '600' : '500', color: on ? C.goldText : C.soft, textAlign: 'center' }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{name}</Words>
    </Pressable>
  );
}
function PartTab({ mod, on, onPress }) { const n = useCount(mod); const red = useRed(mod); return <Tab name={NAMES[mod.id] || mod.short || mod.name.split(' ')[0]} label={mod.name} icon={mod.icon} n={n} red={red} on={on} onPress={onPress} testID={`nav-${mod.id}`} />; }
function AllTab({ onPress }) { let any = false; for (const m of REST) if (useCount(m)) any = true; return <Tab name="All" label="Show every part of the app" icon={I.PanelLeft} n={any} onPress={onPress} testID="side-toggle" />; } // eslint-disable-line react-hooks/rules-of-hooks
function Rail({ at, go, onOpen }) {
  const C = useC();
  const other = MOST.some((m) => m.id === at) ? null : MODULES.find((m) => m.id === at);
  return (
    <SafeAreaView edges={['top', 'left', 'bottom']} style={{ width: SLIM, backgroundColor: C.side, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: C.line }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: S.xs, paddingVertical: S.md, gap: S.sm }}>
        <AllTab onPress={onOpen} />
        <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginHorizontal: S.sm }} />
        {MOST.map((m) => <PartTab key={m.id} mod={m} on={at === m.id} onPress={() => go(m.id)} />)}
        {other ? <><View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginHorizontal: S.sm }} /><PartTab key={other.id} mod={other} on onPress={() => go(other.id)} /></> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
// A small window (Slide Over, a third of the screen, a window pulled small): four parts and the whole list along the bottom.
function Bar({ at, go, onOpen }) {
  const C = useC();
  const few = MOST.slice(0, 4); const other = few.some((m) => m.id === at) ? null : MODULES.find((m) => m.id === at);
  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={{ backgroundColor: C.side, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line }}>
      <View style={{ flexDirection: 'row', paddingHorizontal: S.xs, paddingVertical: S.xs, gap: S.xxs }}>
        {few.map((m) => <View key={m.id} style={{ flex: 1 }}><PartTab mod={m} on={at === m.id} onPress={() => go(m.id)} /></View>)}
        {other ? <View key={other.id} style={{ flex: 1 }}><PartTab mod={other} on onPress={() => go(other.id)} /></View> : null}
        <View style={{ flex: 1 }}><AllTab onPress={onOpen} /></View>
      </View>
    </SafeAreaView>
  );
}
function Side({ at, go, onToggle }) {
  const C = useC();
  // The part she is in stays in sight, also when a link or a card on the homepage opened it.
  const scroll = useRef(null); const places = useRef({}); const box = useRef({ y: 0, h: 0 }); const shown = useRef('');
  const show = () => {
    const mod = MODULES.find((m) => m.id === at); const p = places.current; const b = box.current;
    if (shown.current === at || !mod || !b.h || p[mod.group] === undefined || p[at] === undefined) return;
    shown.current = at; const y = p[mod.group] + p[at];
    if (y < b.y || y + 44 > b.y + b.h) scroll.current.scrollTo({ y: Math.max(0, y - b.h / 2), animated: false });
  };
  useEffect(show, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <SafeAreaView edges={['top', 'left', 'bottom']} style={{ width: FULL, backgroundColor: C.side, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: C.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: 64, paddingLeft: S.xl - S.xs, paddingRight: S.md }}>
        <Words style={[T.name, { flex: 1, color: C.goldText }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>Pick Me</Words>
        <IconBtn icon={I.PanelLeft} label="Make the list narrow" onPress={onToggle} testID="side-toggle" />
      </View>
      <ScrollView ref={scroll} onLayout={(e) => { box.current.h = e.nativeEvent.layout.height; show(); }} onScroll={(e) => { box.current.y = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={32} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: S.sm, paddingBottom: S.xl, gap: S.xxs }}>
        {GROUPS.map((grp) => {
          const list = MODULES.filter((m) => m.group === grp.id && !m.hidden);
          if (!list.length) return null;
          return <View key={grp.id} onLayout={(e) => { places.current[grp.id] = e.nativeEvent.layout.y; show(); }} style={{ gap: S.xxs, marginTop: grp.name ? S.lg : 0 }}>{grp.name ? <Words accessibilityRole="header" style={[T.tiny, { color: C.faint, fontWeight: '600', paddingHorizontal: S.md, paddingBottom: S.xs }]}>{grp.name}</Words> : null}{list.map((m) => <View key={m.id} onLayout={(e) => { places.current[m.id] = e.nativeEvent.layout.y; show(); }}><Item mod={m} on={at === m.id} onPress={() => go(m.id)} /></View>)}</View>;
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

export default function Shell() {
  const C = useC();
  const { width } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const roomy = width >= 1000; const small = width < SMALL;
  const [slimPick, setSlimPick] = useState(null); // her own choice, for wide windows
  const [over, setOver] = useState(false); // the full list laid over a narrow window
  const [at, setAt] = useState('home');
  const [opened, setOpened] = useState({ home: {} });
  const [bare, setBare] = useState(false); // the 3D cafes fill the whole screen
  const [moved, setMoved] = useState(0); // counts every move, so an open sheet knows that the page behind it changed
  const go = useCallback((id, screen, params) => {
    const mod = MODULES.find((m) => m.id === id);
    if (!mod) { console.error(`No part of the app is called "${id}"`); return; }
    setOver(false); setMoved((n) => n + 1);
    setOpened((o) => (o[id] ? o : { ...o, [id]: { screen, params } }));
    setAt((was) => {
      const ref = refs[id];
      if (ref && ref.isReady && ref.isReady()) {
        // From another part a page opens straight above the part's first page, so Back never leads to an old one.
        if (screen && screen !== 'main') { if (was !== id && ref.canGoBack()) ref.dispatch(StackActions.popToTop()); ref.dispatch(StackActions.push(screen, params)); }
        else if (was === id || params) {
          if (ref.canGoBack()) ref.dispatch(StackActions.popToTop());
          // What an earlier visit asked for (a form, a filter) must not come back with this one.
          if (params) { const old = (ref.getRootState().routes[0] || {}).params || {}; ref.dispatch(CommonActions.setParams({ ...Object.fromEntries(Object.keys(old).map((k) => [k, undefined])), ...params })); }
        }
      }
      return id;
    });
    setWhere(id);
  }, []);
  usePush(go); // notifications while the app is closed, and what a tap on one opens
  const slim = roomy ? slimPick === true : true;
  const pane = width - (bare || small ? 0 : slim ? SLIM : FULL) - inset.right;
  const nav = useMemo(() => ({ go, moved, at, width: pane, setBare, slim }), [moved, go, at, pane, slim]);
  // Made wide again with the list open: the list has its own place there.
  useEffect(() => { if (roomy) setOver(false); }, [roomy]);
  useEffect(() => { if (typeof window !== 'undefined' && window.document) window.PM_GO = go; }, [go]); // for the tests in a browser
  return (
    <Nav.Provider value={nav}>
      <View style={{ flex: 1, flexDirection: small ? 'column' : 'row', backgroundColor: C.bg }}>
        {bare || small ? null : slim ? <Rail at={at} go={go} onOpen={() => (roomy ? setSlimPick(false) : setOver(true))} /> : <Side at={at} go={go} onToggle={() => setSlimPick(true)} />}
        <View style={{ flex: 1, paddingTop: bare ? 0 : inset.top, paddingRight: bare ? 0 : inset.right }}>
          {MODULES.filter((m) => opened[m.id]).map((m) => (
            <View key={m.id} style={[{ flex: 1 }, at !== m.id && { display: 'none' }]} accessibilityElementsHidden={at !== m.id} importantForAccessibility={at === m.id ? 'auto' : 'no-hide-descendants'}>
              <Active.Provider value={at === m.id}><Part mod={m} first={opened[m.id]} /></Active.Provider>
            </View>
          ))}
          <ToastHost />
        </View>
        {small && !bare ? <Bar at={at} go={go} onOpen={() => setOver(true)} /> : null}
        {over && !bare ? (
          <View style={StyleSheet.absoluteFill}>
            <Pressable accessibilityLabel="Close the list" onPress={() => setOver(false)} style={[StyleSheet.absoluteFill, { backgroundColor: C.shade }]} />
            <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0 }}><Side at={at} go={go} onToggle={() => setOver(false)} /></View>
          </View>
        ) : null}
      </View>
    </Nav.Provider>
  );
}
