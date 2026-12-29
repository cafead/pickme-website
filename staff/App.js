// Pick Me Cafe Staff: the cafe team's app. The login decides what it shows. Since 1.14 the bottom bar has four
// things for counter staff and the owner: Counter, Billing, Chats (Customers | Team, two separate conversations) and
// More (the owner's dashboard is inside More). The delivery driver gets Deliveries, Chats (the team) and More.
import { grabSoon } from './src/shot';
import './src/log'; // version 2.0: keeps the last log lines for "Report a problem" (first, so it sees everything)
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Animated, StyleSheet, UIManager, Platform, ActivityIndicator, Keyboard, AppState, BackHandler } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardProvider, KeyboardEvents } from 'react-native-keyboard-controller';
import { Provider, useApp } from './src/store';
import { C, shadow, themed, setNight, setLarge } from './src/theme';
import { frameStyle } from './src/frame';
import * as prefs from './src/prefs';
import { quoteFor } from './src/quotes';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { whereTo } from './src/where';
import { ToastHost, Press, Btn, Seg, backSheet, onSheetGone, Icon } from './src/ui';
import { setupNotifications, onTap, quiet, clearShade } from './src/notify';
import './src/driverTask';
import Login from './src/Login';
import Counter from './src/Counter';
import OrderSheet from './src/OrderSheet';
import Chats from './src/Chats';
import Driver from './src/Driver';
import More, { Totals, Record } from './src/More';
import WebPage, { BillingTab } from './src/WebPage';
import Team from './src/Team';
import Owner from './src/Owner';
import { checkUpdate, loadAuto, noteResult, free, prepareSilent, commitSilent, silentReady, idleFor, touched, sweep } from './src/update';
import Updater from './src/Updater';
import * as api from './src/api';

SplashScreen.preventAutoHideAsync().catch(() => {});
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) UIManager.setLayoutAnimationEnabledExperimental(true);

function TabBar({ tabs, tab, setTab }) {
  const inset = useSafeAreaInsets();
  const x = useRef(new Animated.Value(0)).current;
  const [w, setW] = useState(0);
  const i = Math.max(0, tabs.findIndex((t) => t.key === tab));
  useEffect(() => { Animated.spring(x, { toValue: i, useNativeDriver: true, speed: 18, bounciness: 7 }).start(); }, [i, x]);
  const each = w / tabs.length;
  return (
    <View style={[s.bar, { paddingBottom: inset.bottom + 8 }]} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w ? <Animated.View style={[s.blob, { width: each - 12, transform: [{ translateX: x.interpolate({ inputRange: [0, Math.max(1, tabs.length - 1)], outputRange: [6, 6 + each * Math.max(1, tabs.length - 1)] }) }] }]} /> : null}
      {tabs.map((t) => (
        <Press key={t.key} testID={`tab-${t.key}`} onPress={() => setTab(t.key)} style={s.tab} scale={0.9} accessibilityRole="tab" accessibilityState={{ selected: tab === t.key }}>
          <View>
            <Icon e={t.icon} size={22} color={tab === t.key ? '#fff' : '#B9A896'} />
            {t.badge ? <View style={s.badge}><Text style={s.badgeText}>{t.badge > 99 ? '99+' : t.badge}</Text></View> : null}
          </View>
          <Text style={[s.tabText, tab === t.key && { color: '#fff' }]} numberOfLines={1}>{t.label}</Text>
        </Press>
      ))}
    </View>
  );
}

// One tab's screen. Screens stay mounted once opened, so going back to one is instant; the one coming in fades up
// quickly on the native thread. `plain` (Billing, a web view) just appears: nothing to wait for.
function Screen({ on, plain, children }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { if (on && !plain) { v.setValue(0); Animated.timing(v, { toValue: 1, duration: 170, useNativeDriver: true }).start(); } }, [on, plain, v]);
  // An idle screen is moved off the display instead of being unmounted or hidden: it keeps its place and its web page.
  const where = on ? { left: 0 } : { left: -20000 };
  if (plain) return <View pointerEvents={on ? 'auto' : 'none'} style={[s.screen, where]}>{children}</View>;
  return <Animated.View pointerEvents={on ? 'auto' : 'none'} style={[s.screen, where, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>{children}</Animated.View>;
}

// Version 2.0 (owner, 1 Dec 2026): Arpana's kind word of the day, the first time she opens the app that day. A moment,
// not a page: tap anywhere and it is gone until tomorrow.
const npDay = () => new Date(Date.now() + 345 * 60e3).toISOString().slice(0, 10);
// 2.0.2: only Arpana's own login (the owner password). A second owner (Dipendra) gets no greeting.
function Greeting({ on }) {
  const [show, setShow] = useState(false);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) return;
    // Build of 9 Dec 2026 (owner: "on website too but once a day"): the server keeps the day it was seen, so seen on
    // the website = not again on the phone that day (and the other way round). Offline: the phone's own day.
    AsyncStorage.getItem('pms.greetDay').then(async (d) => {
      if (d === npDay()) return;
      try { const g = await api.greeting(); if (g && g.show === false) { AsyncStorage.setItem('pms.greetDay', npDay()).catch(() => {}); return; } } catch (e) { /* offline: show it */ }
      setShow(true);
    }).catch(() => {});
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  // 2.0.2: start the fade-in only once the card is on the screen. Started before (in the same moment as setShow),
  // the iPhone never showed the card: it stayed invisible but still caught the first tap after logging in
  // (3 Dec iPhone 17e test: "Other amount" and the Chats tab needed two taps).
  useEffect(() => { if (show) Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 10, bounciness: 6 }).start(); }, [show]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!show) return null;
  const q = quoteFor(npDay());
  const bye = () => { AsyncStorage.setItem('pms.greetDay', npDay()).catch(() => {}); api.greetingSeen().catch(() => {}); Animated.timing(v, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => setShow(false)); };
  const h = new Date(Date.now() + 345 * 60e3).getUTCHours();
  return (
    <Animated.View style={[s.greetWrap, { opacity: v }]}>
      <Press onPress={bye} scale={1} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      <Press onPress={bye} scale={0.98} style={{ width: '84%' }}>
        <Animated.View style={[s.greet, { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] }]}>
          <Text style={{ fontSize: 34, textAlign: 'center' }}>🌸</Text>
          <Text style={s.greetHi}>Good {h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'}, Arpana</Text>
          <Text style={s.greetQ}>{q.text}</Text>
          {q.by ? <Text style={s.greetBy}>{q.by}</Text> : null}
          <Text style={s.greetTap}>{h < 12 ? 'Tap to start the day' : 'Tap to go on'}</Text>
        </Animated.View>
      </Press>
    </Animated.View>
  );
}

function Shell() {
  const { ready, session, data, refresh } = useApp();
  const inset = useSafeAreaInsets();
  const driver = session && session.role === 'driver';
  const [tab, setTabState] = useState('home');
  const [opened, setOpened] = useState({ home: true });
  const [order, setOrder] = useState('');
  const [thread, setThread] = useState('');
  const [side, setSide] = useState('cust'); // the Chats tab: 'cust' (customers' messages) | 'team' (the team's own chat)
  const [room, setRoom] = useState('team'); // version 2.0.1: inside Team, 'team' (everyone) or a private chat with the owner
  const [ownerOpen, setOwnerOpen] = useState(false); // the owner's dashboard, opened from More
  const [bill, setBill] = useState({ n: 0, hash: '' }); // a link handed to the always-open billing page
  const [web, setWeb] = useState({ open: false, path: '/counter', title: '' });
  const [totals, setTotals] = useState(false);
  const [record, setRecord] = useState(false);
  const [upd, setUpd] = useState(null);
  const [updOpen, setUpdOpen] = useState(false);
  const [kb, setKb] = useState(false);
  // 2.0.1: tapping Counter again while on it goes back to the top of the list (like most apps; the GitHub tests use it too).
  const [homeTop, setHomeTop] = useState(0);
  const setTab = (k) => { setOpened((o) => (o[k] ? o : { ...o, [k]: true })); setTabState(k); };

  useEffect(() => { setupNotifications(); }, []);
  // Version 2.0: this phone's settings: night look, large text, keep the screen on. A change of look draws the
  // screens again (the key below).
  const pf = prefs.useP();
  const [look, setLook] = useState(0);
  useEffect(() => { prefs.load(); }, []);
  useEffect(() => {
    const apply = () => { const a = setNight(prefs.nightNow(pf)); const b = setLarge(Boolean(pf.large)); if (a || b) setLook((n) => n + 1); };
    apply();
    const t = setInterval(apply, 5 * 60e3); // "After 6 PM" turns on (and off at 6 AM) by itself
    return () => clearInterval(t);
  }, [pf.night, pf.large]);
  useEffect(() => { if (pf.awake) activateKeepAwakeAsync('pm').catch(() => {}); else { try { Promise.resolve(deactivateKeepAwake('pm')).catch(() => {}); } catch (e) { /* it was not on */ } } }, [pf.awake]);
  // Opening the app clears its notifications from the phone (the scooter line stays while a delivery is out).
  useEffect(() => {
    if (!session) return undefined;
    clearShade();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') clearShade(); });
    return () => sub.remove();
  }, [session]);
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);
  useEffect(() => { setTabState('home'); setOpened({ home: true }); setOrder(''); setThread(''); setSide('cust'); setOwnerOpen(false); }, [session && session.token]); // eslint-disable-line react-hooks/exhaustive-deps
  // The bottom bar steps aside while the keyboard is up (typing a message, a number in billing).
  // 2.1.1 (owner, 8 Dec 2026: "as soon as the keyboard appears, the typing box should move above it"): React Native
  // only says "keyboardDidShow" on Android, AFTER the keyboard has slid up, so the bar left late and the chat grew under
  // the keyboard after the typing box had been placed. react-native-keyboard-controller says "keyboardWillShow" on
  // Android too, at the start of the keyboard's movement, so the bar goes and comes back together with the keyboard.
  useEffect(() => {
    const subs = Platform.OS === 'web'
      ? [Keyboard.addListener('keyboardDidShow', () => setKb(true)), Keyboard.addListener('keyboardDidHide', () => setKb(false))]
      : [KeyboardEvents.addListener('keyboardWillShow', () => setKb(true)), KeyboardEvents.addListener('keyboardWillHide', () => setKb(false)),
        // Build of 9 Dec 2026 (emulator run 48288691043, flow 05): a sheet (its own window) closed while its keyboard was
        // up never told the main window the keyboard went, so the bottom bar stayed hidden. React Native's own
        // "keyboardDidHide" comes for every window: the bar comes back on it too.
        Keyboard.addListener('keyboardDidHide', () => setKb(false))];
    const off = onSheetGone(() => setTimeout(() => { if (!(Keyboard.isVisible && Keyboard.isVisible())) setKb(false); }, 350));
    return () => { subs.forEach((x) => x && x.remove && x.remove()); off(); };
  }, []);
  // The phone's Back button (1.15): one step back inside the app instead of closing it. In a conversation: the list.
  // In the owner's dashboard: More. In Billing: the page closes its sheet or order first. On any other tab: the Counter.
  // On the Counter itself Android does what it always does (the app goes to the background).
  const [backN, setBackN] = useState(0);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!session) return false;
      if (backSheet()) return true;
      if (tab === 'bill') { setBackN((n) => n + 1); return true; }
      if (tab === 'chat' && thread && !(driver || side === 'team')) { setThread(''); return true; }
      if (tab === 'chat' && room !== 'team' && (driver || side === 'team')) { setRoom('team'); return true; }
      if (tab === 'more' && ownerOpen) { setOwnerOpen(false); return true; }
      if (tab !== 'home') { setTabState('home'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [session, tab, thread, side, driver, ownerOpen, room]);
  // Billing: the page is already open in its tab; a link only tells it where to go.
  const openBill = (hash) => { setBill((v) => ({ n: v.n + 1, hash: hash || '' })); setTab('bill'); };
  const openWeb = (path, title) => {
    if (!driver && /^\/bill(#|$)/.test(path || '')) return openBill((path.split('#')[1] || ''));
    setWeb({ open: true, path, title });
  };
  // A tap on a notification opens what it is about.
  // It listens only once the login is known: a tap that opened the app waits for it (notify.js).
  useEffect(() => (ready && session ? onTap((d) => {
    quiet();
    if (!d) return;
    if (d.kind === 'chat' && d.id) { setThread(String(d.id)); setSide('cust'); setTab('chat'); }
    else if (d.kind === 'team' || d.kind === 'mention') { setSide('team'); setRoom('team'); setTab('chat'); } // 'mention': @name in the team room (next build)
    else if (d.kind === 'dm') { setSide('team'); setRoom(String(d.id || 'owner')); setTab('chat'); } // a private message (2.0.1)
    else if (d.kind === 'update' && d.page === 'phones') openWeb('/bill#phones', 'Phones and versions'); // the owner: a version waits for her test and her "Release to everyone"
    else if (d.kind === 'update') { setOwnerOpen(false); setTab('more'); }
    else if (d.kind === 'approval' || d.kind === 'handover') setTab('home'); // the request is on top of the owner's Counter
    else {
      // 2.3.0: the owner's notices (a booking, a review, supplies, security…) open their own page (src/where.js).
      const to = driver ? null : whereTo(d, session.role === 'admin');
      if (to && to.web) openWeb(...to.web); else { setTab('home'); if (to && to.order) setOrder(to.order); }
    }
  }) : undefined), [ready, session && session.token]); // eslint-disable-line react-hooks/exhaustive-deps
  // Looks for a newer version when the app opens, and every half hour. What is of no use any more is cleared then too.
  useEffect(() => {
    if (!session) return undefined;
    const look = () => checkUpdate().then((v) => { setUpd(v); sweep(v ? v.build : 0); });
    look();
    const t = setInterval(look, 30 * 60e3);
    return () => clearInterval(t);
  }, [session]);
  // Version 1.14: the update installs by itself, with nothing to confirm, where Android allows it. It is downloaded
  // and made ready in the background, then installed when the phone is put down (the app leaves the screen), or when
  // nobody has touched it for 10 minutes and nothing is waiting. Never in the middle of work.
  const [auto, setAuto] = useState(false); // this phone can update itself with nothing to tap
  useEffect(() => { loadAuto().then(() => setAuto(noteResult())); }, []);
  const quietRef = useRef(true);
  quietRef.current = !(data.orders || []).some((o) => !['done', 'cancelled'].includes(o.status)) && !(data.calls || []).length && !((data.mine && data.mine.active) || []).length;
  const silent = Boolean(upd) && auto;
  useEffect(() => {
    if (!upd || !auto) return undefined;
    let wait = null;
    // The moment to install: the update is ready, nothing is being worked on, and the app is off the screen (or
    // nobody has touched the phone for 10 minutes).
    const tryNow = () => { if (silentReady(upd) && quietRef.current && free() && (AppState.currentState !== 'active' || idleFor() > 10 * 60e3)) commitSilent(); };
    prepareSilent(upd).then(tryNow); // it may have become ready after the phone was put down
    const sub = AppState.addEventListener('change', (st) => {
      clearTimeout(wait);
      if (st === 'active') { setAuto(noteResult()); return; } // Android wanted a tap after all: back to the Update button
      // At once: on Android the app's timers stop while it is off the screen, so a "wait 3 seconds" never came
      // (found on the test phones, 1 Dec 2026: version 1.14 did not install when the app was left).
      tryNow();
    });
    const t = setInterval(() => { if (!silentReady(upd)) prepareSilent(upd).then(tryNow); else tryNow(); }, 60e3);
    return () => { sub.remove(); clearInterval(t); clearTimeout(wait); };
  }, [upd && upd.build, auto]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return <View style={{ flex: 1, backgroundColor: C.dark, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={C.gold} size="large" /></View>;
  if (!session) return <Login />;
  const fresh = data.orders.filter((o) => o.status === 'pending').length + data.calls.length;
  const openTabs = data.tabs.filter((t) => !t.paid).length;
  const teamNew = ((data.team || {}).muted ? 0 : ((data.team || {}).unread || 0)) + ((((data.team || {}).dms) || {}).unread || 0); // the team room + private chats (a muted room adds nothing)
  const custNew = (data.chats || {}).unread || 0;
  const owner = session.role === 'admin';
  const tabs = driver
    ? [{ key: 'home', icon: '🛵', label: 'Deliveries', badge: (data.mine.active || []).length }, { key: 'chat', icon: '💬', label: 'Chats', badge: teamNew }, { key: 'more', icon: '☰', label: 'More' }]
    : [{ key: 'home', icon: '🛎', label: 'Counter', badge: fresh + (owner ? data.approvals.length + ((((data.duties || {}).handover || {}).waiting || []).length) : 0) }, { key: 'bill', icon: '🧾', label: 'Billing', badge: openTabs }, { key: 'chat', icon: '💬', label: 'Chats', badge: custNew + teamNew }, { key: 'more', icon: '☰', label: 'More' }];
  const pad = kb ? 0 : 72 + inset.bottom; // the room the bottom bar takes
  const go = (k) => {
    if (k === tab && k === 'home') setHomeTop((n) => n + 1); if (k === tab && k === 'chat') setThread(''); if (k === 'more' && tab === 'more') setOwnerOpen(false);
    // The screen they leave for More is kept for "Report a problem" (src/shot.js).
    if (k === 'more' && tab !== 'more') { grabSoon().finally(() => setTab(k)); return; }
    setTab(k);
  };
  // The Chats tab: the driver only has the team's chat; everyone else switches between the customers' messages and
  // the team's chat. They stay two separate conversations; only the tab is shared.
  const teamSide = driver || side === 'team';
  const switcher = driver ? null : <Seg style={{ marginTop: 12 }} value={side} onChange={setSide} items={[{ key: 'cust', label: 'Customers', count: custNew }, { key: 'team', label: 'Team', count: teamNew }]} />;
  const toCust = (t) => { setThread(t || ''); setSide('cust'); setTab('chat'); };
  const openMap = (o) => setWeb({ open: true, path: `/m/track?id=${encodeURIComponent(o.id)}&key=${encodeURIComponent(o.key)}`, title: `Map · ${o.id}` });
  return (
    <View key={look} style={{ flex: 1, backgroundColor: C.bg }} onTouchStart={touched}>
      <View style={{ flex: 1, overflow: 'hidden' }}>
        <Screen on={tab === 'home'}>{driver ? <Driver openRecord={() => setRecord(true)} /> : <Counter openOrder={setOrder} openChat={toCust} openWeb={openWeb} toTop={homeTop} />}</Screen>
        {!driver ? <Screen on={tab === 'bill'} plain><BillingTab key={session.token} active={tab === 'bill'} pad={pad} cmd={bill} back={backN} onLeave={() => setTabState('home')} /></Screen> : null}
        {!driver && opened.chat ? <Screen on={tab === 'chat' && !teamSide}><Chats open={tab === 'chat' && !teamSide} thread={thread} pad={pad} onClose={() => setTab('home')} onThread={setThread} switcher={switcher} /></Screen> : null}
        {opened.chat ? <Screen on={tab === 'chat' && teamSide}><Team active={tab === 'chat' && teamSide} pad={pad} switcher={switcher} room={room} onRoom={setRoom} /></Screen> : null}
        {opened.more && owner && ownerOpen ? <Screen on={tab === 'more'}><Owner openWeb={openWeb} onBack={() => setOwnerOpen(false)} /></Screen> : null}
        {opened.more ? <Screen on={tab === 'more' && !(owner && ownerOpen)}><More openUpdate={() => setUpdOpen(true)} update={upd} auto={auto} openOwner={() => setOwnerOpen(true)} openWeb={openWeb} openTotals={() => setTotals(true)} openRecord={() => setRecord(true)} /></Screen> : null}
      </View>
      {upd && tab === 'home' ? (
        <View style={s.update}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#fff', fontWeight: '600' }}>{upd.test ? 'Test version' : 'Version'} {upd.version || `1.${upd.build}`} {silent ? 'is coming' : 'is ready'}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12 }}>{silent ? 'It installs by itself when nothing is open. Nothing to tap.' : 'Takes a minute. Tap Install when Android asks.'}</Text>
          </View>
          <Btn small kind="soft" title={silent ? 'Now' : 'Update'} onPress={() => setUpdOpen(true)} />
        </View>
      ) : null}
      {kb ? null : <TabBar tabs={tabs} tab={tab} setTab={go} />}
      {!driver ? <OrderSheet id={order} onClose={() => setOrder('')} openChat={(t) => { setOrder(''); toCust(t); }} openBill={(id) => { setOrder(''); openBill(`order=${id}`); }} openMap={(o) => { setOrder(''); openMap(o); }} /> : null}
      <WebPage open={web.open} path={web.path} title={web.title} onClose={() => { setWeb((v) => ({ ...v, open: false })); refresh(); }} />
      <Updater update={upd} open={updOpen} onClose={() => setUpdOpen(false)} />
      <Totals open={totals} onClose={() => setTotals(false)} />
      <Record open={record} onClose={() => setRecord(false)} />
      <Greeting on={owner && !session.second} />
    </View>
  );
}

// 13 Dec 2026: a screen that breaks shows "Something went wrong" with Try again, instead of a white screen.
class Oops extends React.Component {
  constructor(props) { super(props); this.state = { err: null, n: 0 }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error('Screen error:', err && err.message); }
  render() {
    if (!this.state.err) return <React.Fragment key={this.state.n}>{this.props.children}</React.Fragment>;
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, backgroundColor: '#FAF6EF' }}>
        <Text style={{ fontSize: 20, fontWeight: '700', color: '#2B2118', textAlign: 'center' }}>Something went wrong</Text>
        <Text style={{ fontSize: 15, color: '#7A6A58', textAlign: 'center', marginTop: 8, lineHeight: 21 }}>Nothing you did. Tap Try again; if it keeps happening, close the app and open it again.</Text>
        <Text onPress={() => this.setState((s) => ({ err: null, n: s.n + 1 }))} accessibilityRole="button" style={{ marginTop: 20, backgroundColor: '#8A6A2A', color: '#fff', fontWeight: '700', fontSize: 16, paddingHorizontal: 26, paddingVertical: 13, borderRadius: 10, overflow: 'hidden' }}>Try again</Text>
      </View>
    );
  }
}

export default function App() {
  return (
    <SafeAreaProvider>
      <KeyboardProvider>
      <StatusBar style="light" />
      <Provider>
        <ToastHost><View style={{ flex: 1, backgroundColor: C.bg }}><View style={frameStyle}><Oops><Shell /></Oops></View></View></ToastHost>
      </Provider>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}
const s = themed(() => ({
  screen: { position: 'absolute', top: 0, bottom: 0, width: '100%' },
  bar: { position: 'absolute', left: 12, right: 12, bottom: 0, flexDirection: 'row', backgroundColor: C.dark, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 8, paddingHorizontal: 0, ...shadow, elevation: 16 },
  blob: { position: 'absolute', top: 6, height: 56, borderRadius: 14, backgroundColor: 'rgba(184,145,62,0.38)' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 56 },
  tabText: { color: '#B9A896', fontSize: 12, fontWeight: '500', marginTop: 2 },
  badge: { position: 'absolute', top: -5, right: -14, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '600', fontVariant: ['tabular-nums'] },
  greetWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20,14,8,0.62)', alignItems: 'center', justifyContent: 'center', elevation: 30 },
  greet: { backgroundColor: C.card, borderRadius: 20, paddingVertical: 28, paddingHorizontal: 24, ...shadow },
  greetHi: { color: C.goldDark, fontSize: 15, fontWeight: '600', textAlign: 'center', marginTop: 8 },
  greetQ: { color: C.ink, fontSize: 22, fontWeight: '700', textAlign: 'center', marginTop: 12, lineHeight: 30 },
  greetBy: { color: C.muted, fontSize: 13, textAlign: 'center', marginTop: 8, fontStyle: 'italic' },
  greetTap: { color: C.muted, fontSize: 12, textAlign: 'center', marginTop: 18 },
  update: { position: 'absolute', left: 12, right: 12, bottom: 92, backgroundColor: C.blue, borderRadius: 14, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, ...shadow, elevation: 14 },
}));
