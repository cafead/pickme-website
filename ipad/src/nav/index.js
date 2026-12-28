// The way around the app. The list at the left has every part (src/modules/index.js). Each part keeps its own pages, so going
// to another part and back shows it as it was left. go('orders', 'order', { id }) opens a page of a part from anywhere.
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions, Pressable, Platform } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavigationContainer, NavigationIndependentTree, StackActions, CommonActions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { S, R, T, SERIF, useC } from '../core/theme';
import { Active } from '../core/live';
import { Guard, setWhere } from '../core/crash';
import { Badge, Empty, IconBtn, ToastHost, Words, Icons as I } from '../ui';
import { MODULES, GROUPS } from '../modules';
import { usePush } from '../modules/notices/push';
import { Nav } from './context';

const FULL = 244, SLIM = 72;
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
      return (
        <Active.Provider value={partOn && front}>
          <Guard where={key} fallback={(again) => <Empty icon={I.TriangleAlert} title="Something went wrong on this page" text="It has been reported by itself. The rest of the app still works." action="Open it again" onAction={again} style={{ flex: 1, justifyContent: 'center' }} />}>
            <Page params={route.params || {}} push={push} back={name === 'main' ? undefined : back} navigation={navigation} />
          </Guard>
        </Active.Provider>
      );
    });
  }
  return wrapped.get(key);
}

function useCount(mod) { return mod.useCount ? mod.useCount() : 0; } // eslint-disable-line react-hooks/rules-of-hooks
function Item({ mod, on, slim, onPress }) {
  const C = useC();
  const n = useCount(mod);
  const Icon = mod.icon;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={n ? `${mod.name}, ${n} waiting` : mod.name} accessibilityState={{ selected: on }} testID={`nav-${mod.id}`}
      style={({ pressed, hovered }) => ({ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 44, borderRadius: R.md, paddingHorizontal: slim ? 0 : S.md, justifyContent: slim ? 'center' : 'flex-start', backgroundColor: on ? C.goldSoft : pressed || hovered ? C.sunk : 'transparent' })}>
      <Icon size={20} color={on ? C.goldText : C.soft} strokeWidth={on ? 2.1 : 1.8} />
      {slim ? (n ? <View style={{ position: 'absolute', top: 6, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: C.bad, borderWidth: 1.5, borderColor: C.side }} /> : null) : <><Words style={[T.body, { flex: 1, fontSize: 15, fontWeight: on ? '600' : '500', color: on ? C.goldText : C.ink }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{mod.name}</Words><Badge n={n} /></>}
    </Pressable>
  );
}
function Side({ at, go, slim, onToggle }) {
  const C = useC();
  return (
    <SafeAreaView edges={['top', 'left', 'bottom']} style={{ width: slim ? SLIM : FULL, backgroundColor: C.side, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: C.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: 60, paddingHorizontal: slim ? 0 : S.lg, justifyContent: slim ? 'center' : 'flex-start' }}>
        {slim ? null : <Words style={{ flex: 1, fontFamily: SERIF, fontSize: 26, color: C.goldText }} numberOfLines={1} maxFontSizeMultiplier={1.2}>Pick Me</Words>}
        <IconBtn icon={I.PanelLeft} label={slim ? 'Show the names in the list' : 'Make the list narrow'} onPress={onToggle} testID="side-toggle" style={slim ? null : { marginRight: -8 }} />
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: S.sm, paddingBottom: S.xl, gap: 2 }}>
        {GROUPS.map((grp) => {
          const list = MODULES.filter((m) => m.group === grp.id && !m.hidden);
          if (!list.length) return null;
          return <View key={grp.id} style={{ gap: 2, marginTop: grp.name ? S.md : 0 }}>{grp.name ? slim ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginHorizontal: S.md, marginBottom: S.sm }} /> : <Words accessibilityRole="header" style={[T.tiny, { color: C.faint, fontWeight: '600', paddingHorizontal: S.md, paddingBottom: 4 }]}>{grp.name}</Words> : null}{list.map((m) => <Item key={m.id} mod={m} slim={slim} on={at === m.id} onPress={() => go(m.id)} />)}</View>;
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

export default function Shell() {
  const C = useC();
  const { width } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const roomy = width >= 1000;
  const [slimPick, setSlimPick] = useState(null); // her own choice, for wide windows
  const [over, setOver] = useState(false); // the full list laid over a narrow window
  const [at, setAt] = useState('home');
  const [opened, setOpened] = useState({ home: {} });
  const [bare, setBare] = useState(false); // the 3D cafes fill the whole screen
  const go = useCallback((id, screen, params) => {
    const mod = MODULES.find((m) => m.id === id);
    if (!mod) { console.error(`No part of the app is called "${id}"`); return; }
    setOver(false);
    setOpened((o) => (o[id] ? o : { ...o, [id]: { screen, params } }));
    setAt((was) => {
      const ref = refs[id];
      if (ref && ref.isReady && ref.isReady()) {
        if (screen && screen !== 'main') ref.dispatch(StackActions.push(screen, params));
        else if (was === id || params) { if (ref.canGoBack()) ref.dispatch(StackActions.popToTop()); if (params) ref.dispatch(CommonActions.setParams(params)); }
      }
      return id;
    });
    setWhere(id);
  }, []);
  usePush(go); // notifications while the app is closed, and what a tap on one opens
  const slim = roomy ? slimPick === true : true;
  const pane = width - (bare ? 0 : slim ? SLIM : FULL) - inset.right;
  const nav = useMemo(() => ({ go, at, width: pane, setBare }), [go, at, pane]);
  useEffect(() => { if (typeof window !== 'undefined' && window.document) window.PM_GO = go; }, [go]); // for the tests in a browser
  return (
    <Nav.Provider value={nav}>
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: C.bg }}>
        {bare ? null : <Side at={at} go={go} slim={slim} onToggle={() => (roomy ? setSlimPick(!slim) : setOver(true))} />}
        <View style={{ flex: 1, paddingTop: bare ? 0 : inset.top, paddingRight: bare ? 0 : inset.right }}>
          {MODULES.filter((m) => opened[m.id]).map((m) => (
            <View key={m.id} style={[{ flex: 1 }, at !== m.id && { display: 'none' }]} accessibilityElementsHidden={at !== m.id} importantForAccessibility={at === m.id ? 'auto' : 'no-hide-descendants'}>
              <Active.Provider value={at === m.id}><Part mod={m} first={opened[m.id]} /></Active.Provider>
            </View>
          ))}
          <ToastHost />
        </View>
        {over && !bare ? (
          <View style={StyleSheet.absoluteFill}>
            <Pressable accessibilityLabel="Close the list" onPress={() => setOver(false)} style={[StyleSheet.absoluteFill, { backgroundColor: C.shade }]} />
            <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0 }}><Side at={at} go={go} slim={false} onToggle={() => setOver(false)} /></View>
          </View>
        ) : null}
      </View>
    </Nav.Provider>
  );
}
