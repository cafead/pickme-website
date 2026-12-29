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
import { C, SERIF, shadow, S, R, T, NUM } from './src/theme';
import { frameStyle } from './src/frame';
import { rs, finished } from './src/logic';
import { Button, Body, Sheet, Small, Icon } from './src/ui';
import Home, { EventSheet } from './src/Home';
import Menu, { ItemSheet } from './src/Menu';
import Cake from './src/Cake';
import BookSheet from './src/Book';
import Messages from './src/Messages';
import Orders, { OrderSheet } from './src/Orders';
import Checkout from './src/Checkout';
import FonepayPay from './src/Fonepay';
import Account, { SignedOut } from './src/Account';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ChatSheet } from './src/Chat';
import { UpdatePrompt } from './src/Updates';
import { askPermission } from './src/notify';

const TABS = [
  { id: 'home', label: 'Home', icon: 'house' },
  { id: 'menu', label: 'Menu', icon: 'coffee' },
  { id: 'cake', label: 'Cakes', icon: 'cake' },
  { id: 'chat', label: 'Messages', icon: 'message-circle' }, // 29 Dec 2026 (owner): every chat with the cafe; Book a table moved to Home, Orders and Me
  { id: 'orders', label: 'Orders', icon: 'receipt-text' },
  { id: 'me', label: 'Me', icon: 'user-round' },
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
        <Text onPress={() => this.setState((s) => ({ err: null, n: s.n + 1 }))} accessibilityRole="button" style={{ marginTop: 20, backgroundColor: '#8A6A2A', color: '#fff', fontWeight: '700', fontSize: 16, paddingHorizontal: 26, paddingVertical: 13, borderRadius: 8, overflow: 'hidden' }}>Try again</Text>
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
            <View style={[st.wBox, news && st.wBoxOn]}>{news ? <Icon name="check" size={16} color="#fff" /> : null}</View>
            <View style={{ flex: 1 }}><Text style={st.wNewsT}>Get offers and news</Text><Text style={st.wNewsS}>At most 2 a week. Change it any time in Me &gt; App settings.</Text></View>
          </Pressable>
        ) : null}
        <Button testID="b-welcome-signin" title="Sign in" onPress={() => { consent(); setForm('in'); }} />
        <Button testID="b-welcome-create" kind="line" title="Create an account" onPress={() => { consent(); setForm('new'); }} />
        <Pressable testID="b-welcome-guest" onPress={done} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button"><Text style={{ color: C.goldDark, fontWeight: '600', fontSize: 16 }}>Continue as a guest</Text></Pressable>
      </View>
      <Sheet open={Boolean(form)} onClose={() => setForm('')} title="Your account">{form ? <SignedOut key={form} start={form} onDone={done} /> : null}</Sheet>
    </View>
  );
}

function Shell() {
  const { content, loadError, refresh, ready, cart, addToCart, orders, device, profile, chatInfo, unreadOf, seeChat, generalId } = useApp();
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
  const [bookOpen, setBookOpen] = useState(false); // Book a table: a sheet since 29 Dec 2026, opened with go('book')
  const [chat, setChat] = useState(null); // { id, key, title }
  const [toast, setToast] = useState('');
  const fade = useRef(new Animated.Value(0)).current;

  const go = useCallback((t, id) => { if (t === 'book') { setBookOpen(true); return; } setTab(t); if (t === 'cake' && id) setCakeId(id); }, [setTab]);
  // Chat with the cafe's staff: about an order, or before ordering (kept by this phone's id).
  const openChat = useCallback((o) => setChat(o && o.id ? { id: o.id, key: o.key, title: o.id } : { id: `g-${device}`, key: device, title: '' }), [device]);
  // Reading a chat clears its number: when it opens, and again when it closes (what came in while it was open).
  useEffect(() => { if (!chat) return undefined; seeChat(chat.id); return () => seeChat(chat.id); }, [chat, seeChat]);
  const say = useCallback((text) => {
    setToast(text);
    Animated.sequence([Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }), Animated.delay(1600), Animated.timing(fade, { toValue: 0, duration: 250, useNativeDriver: true })]).start();
  }, [fade]);

  // Version 16: a tap on a notification. Offers open the menu, an item or the cake page; the review ask shows the stars;
  // order updates open the order.
  const pickRef = useRef(null);
  const ordersRef = useRef(orders); ordersRef.current = orders;
  const onTap = useCallback((data) => {
    if (!data) return;
    if (data.kind === 'offer') {
      if (data.id) api.offerOpened(data.id, device).catch(() => {});
      if (data.item && pickRef.current) { if (!pickRef.current(data.item)) setTab('menu'); } else if (data.page === 'cake') setTab('cake'); else if (data.page === 'menu') setTab('menu'); else setTab('home');
    } else if (data.kind === 'review') setReview({ id: data.id || '', url: data.url || '' });
    else if (data.kind === 'referral') setTab('me');
    // A message from the cafe: straight into its chat, with the Messages tab behind it.
    else if (data.kind === 'chat' && data.id) {
      const id = String(data.id);
      const o = ordersRef.current.find((x) => x.id === id);
      setTab('chat');
      if (/^g-/.test(id)) openChat(null); else if (o && o.key) openChat(o); else if (/^PM-/.test(id)) { setTab('orders'); setOrderId(id); }
    }
    else if (data.id && /^PM-/.test(String(data.id))) { setTab('orders'); setOrderId(String(data.id)); }
  }, [device, setTab, openChat]);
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
      if (pick || event || cartOpen || orderId || chat || review || bookOpen) return false; // the open sheet closes itself
      if (tabs.current.length > 1) {
        tabs.current = tabs.current.slice(0, -1);
        setTabState(tabs.current[tabs.current.length - 1]);
        return true;
      }
      if (tab !== 'home') { tabs.current = ['home']; setTabState('home'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [tab, pick, event, cartOpen, orderId, chat, review, bookOpen]);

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
  const live = orders.filter((o) => !finished(o) && o.status !== 'cancelled').length;
  const unread = ((chatInfo[generalId] || {}).unread || 0) + orders.reduce((n, o) => n + (o.kind === 'booking' ? 0 : unreadOf(o)), 0);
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
        {tab === 'home' ? <Home go={go} openEvent={setEvent} orderUsual={orderUsual} pickRef={pickRef} /> : null}
        {tab === 'menu' ? <Menu go={go} pickItem={pickItem} /> : null}
        {tab === 'cake' ? <Cake preselect={cakeId} startCheckout={(line) => { addToCart(line); setCartStep('details'); setCartOpen(true); }} /> : null}
        {tab === 'chat' ? <Messages openChat={openChat} /> : null}
        {tab === 'orders' ? <Orders go={go} openOrder={setOrderId} openChat={openChat} /> : null}
        {tab === 'me' ? <Account go={go} openChat={openChat} /> : null}
      </View>

      {count && !kb ? (
        <Pressable onPress={() => { setCartStep('cart'); setCartOpen(true); }} style={[st.cartBar, { bottom: (tabsH || 64) + S.s }]} accessibilityRole="button" accessibilityLabel={`View your order, ${count} ${count === 1 ? 'item' : 'items'}, ${rs(total)}`} testID="view-order">
          <View style={st.cartCount}><Text style={[{ color: C.brown, fontWeight: '700', fontSize: 14 }, NUM]}>{count}</Text></View>
          <Text style={st.cartText}>View your order</Text>
          <Text style={[st.cartText, NUM, { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' }]} numberOfLines={1}>{rs(total)}</Text>
        </Pressable>
      ) : null}

      {xm && xm.snow ? <XmasSnow look={xm} /> : null}
      {xm && tabsH ? <XmasSky look={xm} top={inset.top} bottom={tabsH} active={!kb} /> : null}
      <View onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h && h !== tabsH) setTabsH(h); }} style={[st.tabs, { paddingBottom: Math.max(inset.bottom, 8) }, xm && { backgroundColor: xm.band, borderTopColor: xm.mark }, kb && { display: 'none' }]}>
        {tabList.map((t) => {
          const on = tab === t.id;
          const ink = on ? (xm ? xm.on : C.goldDark) : (xm ? xm.ink : C.muted);
          const n = t.id === 'orders' ? live : t.id === 'chat' ? unread : 0;
          return (
            <Pressable key={t.id} onPress={() => setTab(t.id)} style={st.tab} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t.label} accessibilityHint={n ? (t.id === 'chat' ? `${n} new` : `${n} open`) : undefined}>
              <View>
                <Icon name={t.icon} color={ink} />
                {n ? <View style={[st.badge, t.id === 'orders' && { backgroundColor: C.goldDark }]}><Text style={st.badgeText}>{n > 99 ? '99+' : n}</Text></View> : null}
              </View>
              <Text style={[st.tabText, { color: ink }, on && { fontWeight: '700' }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{t.label}</Text>
              <View style={[st.tabMark, on && { backgroundColor: ink }]} />
            </Pressable>
          );
        })}
      </View>

      {pick ? <ItemSheet key={pick.n} pick={pick} onClose={() => setPick(null)} onAdded={(t) => { setPick(null); say(t); }} /> : null}
      <EventSheet event={event} onClose={() => setEvent(null)} onAdd={(it, groupId, p) => { setEvent(null); if (p.whole) go('cake', it.id); else pickItem(it, groupId, p); }} />
      <Checkout key={cartStep + (cartOpen ? '1' : '0')} open={cartOpen} startAt={cartStep} onClose={() => setCartOpen(false)} onPlaced={(id) => { setCartOpen(false); setTab('orders'); setOrderId(id); }} />
      <FonepayPay onPlaced={(id) => { setCartOpen(false); setTab('orders'); setOrderId(id); }} />
      {/* 2.0: the chat opens once the order sheet has slid away (Android and iPhone drop a sheet that opens while another closes) */}
      <OrderSheet id={orderId} onClose={() => setOrderId(null)} openChat={(o) => { setOrderId(null); setTimeout(() => openChat(o), 450); }} />
      {/* the booking's own page opens once this sheet has slid away */}
      <BookSheet open={bookOpen} onClose={() => setBookOpen(false)} openOrder={(id) => { setBookOpen(false); setTab('orders'); setTimeout(() => setOrderId(id), 450); }} />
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
            }} style={st.star}><Icon name="star-fill" size={40} color={C.gold} /></Pressable>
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
  welcome: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.bg, paddingHorizontal: S.xl, zIndex: 50, elevation: 50 },
  wTitle: { ...T.page, color: C.ink, textAlign: 'center', marginTop: S.xl },
  wSub: { ...T.body, color: C.muted, textAlign: 'center', marginTop: S.s, maxWidth: 300 },
  wNews: { flexDirection: 'row', alignItems: 'center', gap: S.m, minHeight: 56, paddingVertical: S.s, marginBottom: S.xs },
  wBox: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: C.goldDark, alignItems: 'center', justifyContent: 'center' },
  wBoxOn: { backgroundColor: C.goldDark },
  wNewsT: { ...T.head, color: C.ink },
  wNewsS: T.small,
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  splash: { fontFamily: SERIF, fontSize: 24, letterSpacing: 3, color: C.brown, marginTop: S.m },
  tabs: { flexDirection: 'row', backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.s },
  tab: { flex: 1, alignItems: 'center', gap: 3, minHeight: 48 },
  tabText: { fontSize: 11, lineHeight: 15, fontWeight: '500' },
  tabMark: { width: 16, height: 2, borderRadius: 1 },
  badge: { position: 'absolute', top: -6, left: 11, backgroundColor: C.bad, borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeText: { color: '#fff', fontSize: 11, lineHeight: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  cartBar: { position: 'absolute', left: S.l, right: S.l, flexDirection: 'row', alignItems: 'center', backgroundColor: C.brown, borderRadius: R.m, minHeight: 52, paddingHorizontal: S.l, gap: S.m, ...shadow },
  cartCount: { minWidth: 28, height: 28, borderRadius: R.s, paddingHorizontal: 6, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  cartText: { color: '#fff', fontWeight: '600', fontSize: 16, flexGrow: 1, flexShrink: 1 },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: S.s, marginVertical: S.l },
  star: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  toast: { position: 'absolute', alignSelf: 'center', backgroundColor: C.ink, borderRadius: R.s, paddingHorizontal: S.l, paddingVertical: 10 },
});
