import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, BackHandler, Animated, ActivityIndicator, Image, Platform, Linking, Keyboard, KeyboardAvoidingView } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as api from './src/api';
import { Pressable } from './src/press';
import { StatusBar } from 'expo-status-bar';
import { xmasLook, useXmasMine, XmasGarland, XmasSnow, XmasSky, noelFeel } from './src/Xmas';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/store';
import { setupNotifications } from './src/notify';
import { C, SERIF, shadow } from './src/theme';
import { frameStyle } from './src/frame';
import { rs } from './src/logic';
import { Button, Body, Sheet, Small } from './src/ui';
import Home, { EventSheet } from './src/Home';
import Menu, { ItemSheet } from './src/Menu';
import Cake from './src/Cake';
import Book from './src/Book';
import Orders, { OrderSheet } from './src/Orders';
import Checkout from './src/Checkout';
import FonepayPay from './src/Fonepay';
import Account, { SignedOut } from './src/Account';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ChatSheet } from './src/Chat';
import { UpdatePrompt } from './src/Updates';
import { askPermission } from './src/notify';

const TABS = [
  { id: 'home', label: 'Home', icon: '⌂' },
  { id: 'menu', label: 'Menu', icon: '☕' },
  { id: 'cake', label: 'Cakes', icon: '🎂' },
  { id: 'book', label: 'Book', icon: '🪑' },
  { id: 'orders', label: 'Orders', icon: '🧾' },
  { id: 'me', label: 'Me', icon: '☺' },
];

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
        <Text onPress={() => this.setState((s) => ({ err: null, n: s.n + 1 }))} accessibilityRole="button" style={{ marginTop: 20, backgroundColor: '#8A6A2A', color: '#fff', fontWeight: '700', fontSize: 16, paddingHorizontal: 26, paddingVertical: 13, borderRadius: 999, overflow: 'hidden' }}>Try again</Text>
      </View>
    );
  }
}

export default function App() {
  useEffect(() => { setupNotifications(); }, []);
  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="dark" />
        <View style={{ flex: 1, backgroundColor: C.bg }}><View style={frameStyle}><Oops><Shell /></Oops></View></View>
      </AppProvider>
    </SafeAreaProvider>
  );
}

// Version 2.0 (owner, 1 Dec 2026): the first time the app opens it asks: sign in, create an account, or go on as a
// guest. Shown once per install; never to someone already signed in. Sign in stays under Me for guests.
function Welcome() {
  const { ready, account, content, setOffers } = useApp();
  const inset = useSafeAreaInsets();
  const [show, setShow] = useState(false);
  const [form, setForm] = useState(''); // '' | 'in' | 'new'
  // Next build (owner 5 Dec, built 7 Dec): "Get offers and news" is ticked here; going on with it ticked is the
  // customer's yes (Apple 4.5.4 needs the customer's own opt-in), then the phone asks for notifications as usual.
  const [news, setNews] = useState(true);
  const said = useRef(false);
  const consent = async () => {
    if (said.current || !news || Platform.OS === 'web') return;
    said.current = true;
    try { if (await askPermission()) await setOffers(true); } catch (e) { /* the switch stays in App settings */ }
  };
  useEffect(() => { AsyncStorage.getItem('pm.welcomed').then((v) => { if (!v) setShow(true); }).catch(() => {}); }, []);
  useEffect(() => { if (account) { setShow(false); AsyncStorage.setItem('pm.welcomed', '1').catch(() => {}); } }, [account]);
  if (!ready || !show || account) return null;
  const done = () => { consent(); AsyncStorage.setItem('pm.welcomed', '1').catch(() => {}); setForm(''); setShow(false); };
  const name = (content && content.brand && content.brand.name) || 'Pick Me Cafe';
  return (
    <View style={[st.welcome, { paddingTop: inset.top + 40, paddingBottom: inset.bottom + 24 }]}>
      <View style={{ alignItems: 'center', flex: 1, justifyContent: 'center' }}>
        <Image source={require('./assets/logo.png')} style={{ width: 120, height: 120, resizeMode: 'contain' }} accessibilityLabel="Pick Me Cafe" />
        <Text style={st.wTitle}>Welcome to {name}</Text>
        <Text style={st.wSub}>Order coffee and cakes, see your order live, and earn points on every order.</Text>
      </View>
      <View style={{ gap: 10 }}>
        {Platform.OS !== 'web' ? (
          <Pressable testID="b-welcome-news" onPress={() => setNews(!news)} accessibilityRole="checkbox" accessibilityState={{ checked: news }} style={st.wNews}>
            <View style={[st.wBox, news && st.wBoxOn]}>{news ? <Text style={{ color: '#fff', fontWeight: '800' }}>✓</Text> : null}</View>
            <View style={{ flex: 1 }}><Text style={st.wNewsT}>Get offers and news</Text><Text style={st.wNewsS}>At most 2 a week. Change it any time in Me &gt; App settings.</Text></View>
          </Pressable>
        ) : null}
        <Button testID="b-welcome-signin" title="Sign in" onPress={() => { consent(); setForm('in'); }} />
        <Button testID="b-welcome-create" kind="line" title="Create an account" onPress={() => { consent(); setForm('new'); }} />
        <Pressable testID="b-welcome-guest" onPress={done} style={{ padding: 14, alignItems: 'center' }} accessibilityRole="button"><Text style={{ color: C.goldDark, fontWeight: '700', fontSize: 16 }}>Continue as a guest</Text></Pressable>
      </View>
      <Sheet open={Boolean(form)} onClose={() => setForm('')} title="Your account">{form ? <SignedOut key={form} start={form} onDone={done} /> : null}</Sheet>
    </View>
  );
}

function Shell() {
  const { content, loadError, refresh, ready, cart, addToCart, orders, device, profile } = useApp();
  const [review, setReview] = useState(null); // { id, url }: "How was your visit?" from a notification
  const inset = useSafeAreaInsets();
  const [tab, setTabState] = useState('home');
  // The tabs the guest came through, so the Android Back button goes one tab back, then out of the app.
  const tabs = useRef(['home']);
  const setTab = useCallback((t) => {
    setTabState((cur) => {
      if (t !== cur) { tabs.current = [...tabs.current.filter((x) => x !== t), t].slice(-8); }
      return t;
    });
  }, []);
  const [cakeId, setCakeId] = useState(null);
  const [pick, setPick] = useState(null);
  const [event, setEvent] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartStep, setCartStep] = useState('cart');
  const [orderId, setOrderId] = useState(null);
  const [chat, setChat] = useState(null); // { id, key, title }
  const [toast, setToast] = useState('');
  const fade = useRef(new Animated.Value(0)).current;

  const go = useCallback((t, id) => { setTab(t); if (t === 'cake' && id) setCakeId(id); }, [setTab]);
  // Chat with the cafe's staff: about an order, or before ordering (kept by this phone's id).
  const openChat = useCallback((o) => setChat(o && o.id ? { id: o.id, key: o.key, title: o.id } : { id: `g-${device}`, key: device, title: '' }), [device]);
  const say = useCallback((text) => {
    setToast(text);
    Animated.sequence([Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }), Animated.delay(1600), Animated.timing(fade, { toValue: 0, duration: 250, useNativeDriver: true })]).start();
  }, [fade]);

  // Version 16: a tap on a notification. Offers open the menu, an item or the cake page; the review ask shows the stars;
  // order updates open the order.
  const pickRef = useRef(null);
  const onTap = useCallback((data) => {
    if (!data) return;
    if (data.kind === 'offer') {
      if (data.id) api.offerOpened(data.id, device).catch(() => {});
      if (data.item && pickRef.current) { if (!pickRef.current(data.item)) setTab('menu'); } else if (data.page === 'cake') setTab('cake'); else if (data.page === 'menu') setTab('menu'); else setTab('home');
    } else if (data.kind === 'review') setReview({ id: data.id || '', url: data.url || '' });
    else if (data.kind === 'referral') setTab('me');
    else if (data.id && /^PM-/.test(String(data.id))) { setTab('orders'); setOrderId(String(data.id)); }
  }, [device, setTab]);
  useEffect(() => {
    if (Platform.OS === 'web' || !content) return undefined;
    let sub;
    try {
      sub = Notifications.addNotificationResponseReceivedListener((r) => onTap(r && r.notification && r.notification.request.content.data));
      Notifications.getLastNotificationResponseAsync().then((r) => { if (r) { onTap(r.notification.request.content.data); Notifications.clearLastNotificationResponseAsync && Notifications.clearLastNotificationResponseAsync().catch(() => {}); } }).catch(() => {});
    } catch (e) { /* no notifications on this build */ }
    return () => { if (sub) sub.remove(); };
  }, [Boolean(content), onTap]); // eslint-disable-line react-hooks/exhaustive-deps

  // Android back button: close what is open, then go back to Home.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pick || event || cartOpen || orderId || chat || review) return false; // the open sheet closes itself
      if (tabs.current.length > 1) {
        tabs.current = tabs.current.slice(0, -1);
        setTabState(tabs.current[tabs.current.length - 1]);
        return true;
      }
      if (tab !== 'home') { tabs.current = ['home']; setTabState('home'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [tab, pick, event, cartOpen, orderId, chat, review]);

  // The keyboard (1 Dec 2026, seen in the Android Studio emulator): Android no longer shrinks the app for the keyboard,
  // so a box near the bottom (Book a table: name, phone) stayed hidden behind it. The screen now ends above the
  // keyboard, and the bottom bar and the order bar step aside while it is up.
  const [kb, setKb] = useState(false);
  // Christmas look: the cafe's switch (content.christmas) and this customer's own (Me > App settings > Christmas look)
  const xmasMine = useXmasMine();
  const [tabsH, setTabsH] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const a = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setKb(true));
    const b = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setKb(false));
    return () => { a.remove(); b.remove(); };
  }, []);

  if (!content) {
    return (
      <View style={[st.center, { paddingTop: inset.top }]}>
        <Image source={require('./assets/logo.png')} style={{ width: 100, height: 100, resizeMode: 'contain' }} />
        <Text style={st.splash}>PICK ME CAFE</Text>
        {loadError && ready ? (
          <View style={{ alignItems: 'center', paddingHorizontal: 30 }}>
            <Body style={{ textAlign: 'center', marginVertical: 14 }}>{loadError}</Body>
            <Button title="Try again" onPress={refresh} />
          </View>
        ) : <ActivityIndicator color={C.gold} style={{ marginTop: 20 }} />}
      </View>
    );
  }

  const tabList = TABS;
  const xm = xmasMine ? xmasLook(content) : null;

  const count = cart.reduce((s, l) => s + l.qty, 0);
  const total = cart.reduce((s, l) => s + l.qty * l.price, 0);
  const live = orders.filter((o) => !['done', 'cancelled', 'declined'].includes(o.status)).length;
  const pickItem = (item, groupId, price) => setPick({ item, groupId, price, n: Date.now() });
  // An offer about one item: open it (false when the item is gone from the menu).
  pickRef.current = (id) => {
    for (const g of (content.menu && content.menu.categories) || []) {
      const it = (g.items || []).find((x) => x.id === id);
      if (it && !it.hidden) { const p = (it.prices || []).find((x) => Number(x.price) > 0); if (p && p.whole) { go('cake', it.id); return true; } if (p) { setTab('menu'); pickItem(it, g.id, p); return true; } }
    }
    return false;
  };
  // "Order my usual": the lines join the order, then checkout opens.
  const orderUsual = (lines) => { const had = cart.length; lines.forEach((l) => addToCart(l)); setCartStep(had ? 'cart' : 'details'); setCartOpen(true); };

  return (
    <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== 'web'} style={{ flex: 1, backgroundColor: C.bg, paddingTop: inset.top }} onTouchStart={(e) => noelFeel(e, false)} onTouchMove={(e) => noelFeel(e, true)}>
      {xm && xm.garland ? <XmasGarland look={xm} /> : null}
      <View style={{ flex: 1 }}>
        {tab === 'home' ? <Home go={go} openEvent={setEvent} orderUsual={orderUsual} /> : null}
        {tab === 'menu' ? <Menu go={go} pickItem={pickItem} /> : null}
        {tab === 'cake' ? <Cake preselect={cakeId} startCheckout={(line) => { addToCart(line); setCartStep('details'); setCartOpen(true); }} /> : null}
        {tab === 'book' ? <Book openOrder={(id) => { setTab('orders'); setOrderId(id); }} /> : null}
        {tab === 'orders' ? <Orders go={go} openOrder={setOrderId} openChat={openChat} /> : null}
        {tab === 'me' ? <Account go={go} openChat={openChat} /> : null}
      </View>

      {count && !kb ? (
        <Pressable onPress={() => { setCartStep('cart'); setCartOpen(true); }} style={[st.cartBar, { bottom: 72 + Math.max(inset.bottom, 8) }]} accessibilityRole="button" accessibilityLabel={`View your order, ${count} ${count === 1 ? 'item' : 'items'}, ${rs(total)}`} testID="view-order">
          <View style={st.cartCount}><Text style={{ color: C.gold, fontWeight: '700' }}>{count}</Text></View>
          <Text style={st.cartText}>View your order</Text>
          <Text style={[st.cartText, { flex: 0, flexShrink: 0 }]} numberOfLines={1}>{rs(total)}</Text>
        </Pressable>
      ) : null}

      {xm && xm.snow ? <XmasSnow look={xm} /> : null}
      {xm && tabsH ? <XmasSky look={xm} top={inset.top} bottom={tabsH} active={!kb} /> : null}
      <View onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h && h !== tabsH) setTabsH(h); }} style={[st.tabs, { paddingBottom: Math.max(inset.bottom, 8) }, xm && { backgroundColor: xm.band, borderTopColor: xm.mark }, kb && { display: 'none' }]}>
        {tabList.map((t) => (
          <Pressable key={t.id} onPress={() => setTab(t.id)} style={st.tab} accessibilityRole="tab" accessibilityState={{ selected: tab === t.id }} accessibilityLabel={t.label}>
            <Text style={[st.tabIcon, tab === t.id && { opacity: 1 }]}>{t.icon}</Text>
            <Text style={[st.tabText, xm && { color: xm.ink }, tab === t.id && { color: xm ? xm.on : C.goldDark, fontWeight: '700' }]}>{t.label}</Text>
            {t.id === 'orders' && live ? <View style={st.badge}><Text style={{ color: '#fff', fontSize: 10, fontWeight: '700' }}>{live}</Text></View> : null}
          </Pressable>
        ))}
      </View>

      {pick ? <ItemSheet key={pick.n} pick={pick} onClose={() => setPick(null)} onAdded={(t) => { setPick(null); say(t); }} /> : null}
      <EventSheet event={event} onClose={() => setEvent(null)} onAdd={(it, groupId, p) => { setEvent(null); if (p.whole) go('cake', it.id); else pickItem(it, groupId, p); }} />
      <Checkout key={cartStep + (cartOpen ? '1' : '0')} open={cartOpen} startAt={cartStep} onClose={() => setCartOpen(false)} onPlaced={(id) => { setCartOpen(false); setTab('orders'); setOrderId(id); }} />
      <FonepayPay onPlaced={(id) => { setCartOpen(false); setTab('orders'); setOrderId(id); }} />
      {/* 2.0: the chat opens once the order sheet has slid away (Android and iPhone drop a sheet that opens while another closes) */}
      <OrderSheet id={orderId} onClose={() => setOrderId(null)} openChat={(o) => { setOrderId(null); setTimeout(() => openChat(o), 450); }} />
      <ChatSheet chat={chat} onClose={() => setChat(null)} name={profile.name} phone={profile.phone} />
      <Sheet open={Boolean(review)} onClose={() => setReview(null)} title="How was your visit?">
        <Small style={{ textAlign: 'center' }}>Tap the stars to rate us on Google. It helps a small cafe a lot.</Small>
        <View style={st.stars}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`} onPress={async () => {
              const r = await api.reviewTapped(review && review.id, device).catch(() => null);
              const url = (review && review.url) || (r && r.url) || ((content.reviews || {}).googleLink) || ((content.visit || {}).mapLink);
              setReview(null);
              if (url) Linking.openURL(url).catch(() => {});
            }}><Text style={st.star}>★</Text></Pressable>
          ))}
        </View>
      </Sheet>

      <Animated.View pointerEvents="none" style={[st.toast, { opacity: fade, bottom: 140 + inset.bottom }]}>
        <Text style={{ color: '#fff', fontWeight: '600' }}>{toast}</Text>
      </Animated.View>
      <Welcome />
      <UpdatePrompt />
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  welcome: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.bg, paddingHorizontal: 24, zIndex: 50, elevation: 50 },
  wTitle: { fontFamily: SERIF, fontSize: 28, color: C.ink, textAlign: 'center', marginTop: 20 },
  wSub: { fontSize: 15, color: C.muted, textAlign: 'center', marginTop: 10, lineHeight: 22, maxWidth: 320 },
  wNews: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 4, marginBottom: 4 },
  wBox: { width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  wBoxOn: { backgroundColor: C.gold },
  wNewsT: { color: C.ink, fontSize: 16, fontWeight: '700' },
  wNewsS: { color: C.muted, fontSize: 13, marginTop: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  splash: { fontFamily: SERIF, fontSize: 26, letterSpacing: 4, color: C.brown, marginTop: 12 },
  tabs: { flexDirection: 'row', backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
  tabIcon: { fontSize: 20, opacity: 0.55 },
  tabText: { fontSize: 11, color: C.muted },
  badge: { position: 'absolute', top: -4, right: '24%', backgroundColor: C.bad, borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  cartBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', backgroundColor: C.brown, borderRadius: 999, paddingVertical: 12, paddingHorizontal: 14, gap: 12, ...shadow },
  cartCount: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  cartText: { color: '#fff', fontWeight: '600', fontSize: 15, flex: 1 },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginVertical: 18 },
  star: { fontSize: 44, color: C.gold },
  toast: { position: 'absolute', alignSelf: 'center', backgroundColor: 'rgba(43,33,24,0.9)', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
});
