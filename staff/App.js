// Pick Me Cafe Staff: the cafe team's app. Counter staff and the owner get Counter, Messages and More (billing,
// stock, totals, admin); the delivery driver gets Deliveries and More. The login decides.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Animated, StyleSheet, UIManager, Platform, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Provider, useApp } from './src/store';
import { C, shadow } from './src/theme';
import { ToastHost, Press, Bar, Btn } from './src/ui';
import { setupNotifications, onTap, quiet } from './src/notify';
import './src/driverTask';
import Login from './src/Login';
import Counter from './src/Counter';
import OrderSheet from './src/OrderSheet';
import Chats from './src/Chats';
import Driver from './src/Driver';
import More, { Totals, Record } from './src/More';
import WebPage from './src/WebPage';
import Owner from './src/Owner';
import { checkUpdate } from './src/update';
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
    <View style={[s.bar, { paddingBottom: inset.bottom + 8 }]} onLayout={(e) => setW(e.nativeEvent.layout.width - 24)}>
      {w ? <Animated.View style={[s.blob, { width: each - 12, transform: [{ translateX: x.interpolate({ inputRange: [0, Math.max(1, tabs.length - 1)], outputRange: [6, 6 + each * Math.max(1, tabs.length - 1)] }) }] }]} /> : null}
      {tabs.map((t) => (
        <Press key={t.key} onPress={() => setTab(t.key)} style={s.tab} scale={0.9}>
          <View>
            <Text style={{ fontSize: 21, textAlign: 'center' }}>{t.icon}</Text>
            {t.badge ? <View style={s.badge}><Text style={s.badgeText}>{t.badge > 99 ? '99+' : t.badge}</Text></View> : null}
          </View>
          <Text style={[s.tabText, tab === t.key && { color: '#fff' }]}>{t.label}</Text>
        </Press>
      ))}
    </View>
  );
}

function Shell() {
  const { ready, session, data, refresh } = useApp();
  const driver = session && session.role === 'driver';
  const [tab, setTab] = useState('home');
  const [order, setOrder] = useState('');
  const [chat, setChat] = useState({ open: false, thread: '' });
  const [web, setWeb] = useState({ open: false, path: '/bill', title: 'Billing' });
  const [totals, setTotals] = useState(false);
  const [record, setRecord] = useState(false);
  const [upd, setUpd] = useState(null);
  const [updOpen, setUpdOpen] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => { setupNotifications(); }, []);
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);
  useEffect(() => { setTab('home'); setOrder(''); }, [session && session.token]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { fade.setValue(0); Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start(); }, [tab, fade]);
  // A tap on a notification opens what it is about.
  useEffect(() => onTap((d) => {
    quiet();
    if (!d) return;
    if (d.kind === 'chat' && d.id) setChat({ open: true, thread: String(d.id) });
    else if (d.kind === 'update') setTab('more');
    else if (d.kind === 'approval') setTab('owner');
    else if (d.id && ['order', 'eta', 'start', 'unreach', 'cancel'].includes(d.kind)) { setTab('home'); setOrder(String(d.id)); } else setTab('home');
  }), []);
  // Looks for a newer version when the app opens, and every half hour.
  useEffect(() => {
    if (!session) return undefined;
    const look = () => checkUpdate().then(setUpd);
    look();
    const t = setInterval(look, 30 * 60e3);
    return () => clearInterval(t);
  }, [session]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: C.dark, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={C.gold} size="large" /></View>;
  if (!session) return <Login />;
  const fresh = data.orders.filter((o) => o.status === 'pending').length + data.calls.length;
  const openTabs = data.tabs.filter((t) => !t.paid).length;
  const tabs = driver
    ? [{ key: 'home', icon: '🛵', label: 'Deliveries', badge: (data.mine.active || []).length }, { key: 'more', icon: '☰', label: 'More' }]
    : [{ key: 'home', icon: '🛎', label: 'Counter', badge: fresh }, { key: 'bill', icon: '🧾', label: 'Billing', badge: openTabs }, { key: 'chat', icon: '💬', label: 'Messages', badge: data.chats.unread }, ...(session.role === 'admin' ? [{ key: 'owner', icon: '👑', label: 'Owner', badge: data.approvals.length }] : []), { key: 'more', icon: '☰', label: 'More', badge: upd ? 1 : 0 }];
  const go = (k) => {
    if (k === 'bill') return setWeb({ open: true, path: '/bill', title: 'Billing' });
    if (k === 'chat') return setChat({ open: true, thread: '' });
    setTab(k);
  };
  const openMap = (o, livePos) => setWeb({ open: true, path: livePos ? `/m/track?id=${encodeURIComponent(o.id)}&key=${encodeURIComponent(o.key)}` : `/m/track?id=${encodeURIComponent(o.id)}&key=${encodeURIComponent(o.key)}`, title: livePos ? `Live map · ${o.id}` : `Map · ${o.id}` });
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Animated.View style={{ flex: 1, opacity: fade }}>
        {tab === 'home' ? (driver ? <Driver openRecord={() => setRecord(true)} /> : <Counter openOrder={setOrder} openChat={(t) => setChat({ open: true, thread: t })} openWeb={(path, title) => setWeb({ open: true, path, title })} />) : null}
        {tab === 'owner' ? <Owner openWeb={(path, title) => setWeb({ open: true, path, title })} /> : null}
        {tab === 'more' ? <More openUpdate={() => setUpdOpen(true)} update={upd} openWeb={(path, title) => setWeb({ open: true, path, title })} openTotals={() => setTotals(true)} openRecord={() => setRecord(true)} /> : null}
      </Animated.View>
      {upd && tab === 'home' ? (
        <View style={s.update}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#fff', fontWeight: '800' }}>Version {upd.version || `1.${upd.build}`} is ready</Text>
            <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12 }}>Takes a minute. Tap Install when Android asks.</Text>
          </View>
          <Btn small kind="soft" title="Update" onPress={() => setUpdOpen(true)} />
        </View>
      ) : null}
      <TabBar tabs={tabs} tab={tab} setTab={go} />
      {!driver ? <OrderSheet id={order} onClose={() => setOrder('')} openChat={(t) => { setOrder(''); setChat({ open: true, thread: t }); }} openBill={(id) => { setOrder(''); setWeb({ open: true, path: `/bill#order=${encodeURIComponent(id)}`, title: 'Billing' }); }} openMap={(o, l) => { setOrder(''); openMap(o, l); }} /> : null}
      {!driver ? <Chats open={chat.open} thread={chat.thread} onClose={() => setChat({ open: false, thread: '' })} onThread={(t) => setChat({ open: true, thread: t })} /> : null}
      <WebPage open={web.open} path={web.path} title={web.title} onClose={() => { setWeb((v) => ({ ...v, open: false })); refresh(); }} />
      <Updater update={upd} open={updOpen} onClose={() => setUpdOpen(false)} />
      <Totals open={totals} onClose={() => setTotals(false)} />
      <Record open={record} onClose={() => setRecord(false)} />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Provider>
        <ToastHost><Shell /></ToastHost>
      </Provider>
    </SafeAreaProvider>
  );
}
const s = StyleSheet.create({
  bar: { position: 'absolute', left: 12, right: 12, bottom: 0, flexDirection: 'row', backgroundColor: C.dark, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 8, paddingHorizontal: 0, ...shadow, elevation: 16 },
  blob: { position: 'absolute', top: 6, height: 56, borderRadius: 20, backgroundColor: 'rgba(184,145,62,0.38)' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 56 },
  tabText: { color: '#A89886', fontSize: 11, fontWeight: '700', marginTop: 2 },
  badge: { position: 'absolute', top: -5, right: -14, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  update: { position: 'absolute', left: 12, right: 12, bottom: 92, backgroundColor: C.blue, borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, ...shadow, elevation: 14 },
});
