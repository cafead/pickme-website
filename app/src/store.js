// App state: the website content, the cart, the guest's details and their orders, kept on the phone.
// Version 1.0.2 added the optional customer account and points. Since 1.0.4 staff and the driver use their own app.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as api from './api';
import { notify, registerForPush } from './notify';
import { STATUS, BOOKING_STATUS, finished } from './logic';
import { bioSaved, bioOff } from './bio';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const KEYS = { content: 'pm.content', cart: 'pm.cart', profile: 'pm.profile', orders: 'pm.orders', device: 'pm.device', cust: 'pm.cust', staff: 'pm.staff', hidden: 'pm.hidden', favs: 'pm.favs', offers: 'pm.offers', updates: 'pm.updates' };
const load = async (k, fallback) => {
  try { const v = await AsyncStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
};
const save = (k, v) => AsyncStorage.setItem(k, JSON.stringify(v)).catch(() => {});
const newDevice = () => Array.from({ length: 32 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');

export function AppProvider({ children }) {
  const [content, setContent] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [cart, setCart] = useState([]);
  const [profile, setProfile] = useState({ name: '', phone: '', address: '' });
  const [orders, setOrders] = useState([]);
  const [ready, setReady] = useState(false);
  const [device, setDevice] = useState('');
  const [cfg, setCfg] = useState(null);
  const [account, setAccount] = useState(null); // { me, points, canSpend }
  const [custToken, setCustToken] = useState('');
  const [hidden, setHidden] = useState([]); // ids of past orders the guest removed from the list
  const [localFavs, setLocalFavs] = useState([]); // favourites of a guest (on this phone)
  const [offers, setOffersState] = useState(false); // "Offers and news" notifications: off until the customer says yes
  const offersRef = useRef(false);
  const [updates, setUpdatesState] = useState(true); // next build: "Order updates" notifications (on unless switched off)
  const updatesRef = useRef(true);
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;
  const ordersRef = useRef(orders);
  ordersRef.current = orders;

  const refresh = useCallback(async () => {
    try {
      const c = await api.getContent();
      setContent(c);
      setLoadError('');
      save(KEYS.content, c);
      return true;
    } catch (e) {
      setLoadError(e.message);
      return false;
    }
  }, []);

  // Orders of the account (placed on another phone or on the website) join the list on this phone.
  const mergeOrders = useCallback((list) => {
    if (!Array.isArray(list) || !list.length) return;
    setOrders((mine) => {
      const have = new Set(mine.map((o) => o.id));
      const gone = new Set(hiddenRef.current);
      const add = list.filter((o) => o.key && !have.has(o.id) && !gone.has(o.id)).map((o) => ({ ...o, kind: 'order' }));
      return add.length ? [...mine, ...add].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 60) : mine;
    });
  }, []);

  // 13 Dec 2026 (owner: never sign a customer out on its own): the server renews the sign-in when it is asked who is
  // signed in; the new token replaces the kept one.
  const keepToken = (me) => {
    if (!me || !me.token) return;
    api.setTokens({ cust: me.token });
    setCustToken(me.token);
    save(KEYS.cust, me.token);
  };
  const refreshAccount = useCallback(async (dev) => {
    try {
      const [c, me] = await Promise.all([api.accountConfig(), api.getMe(dev || device)]);
      setCfg(c);
      if (me && me.me) { keepToken(me); setAccount(me); mergeOrders(me.orders); } else setAccount(null);
    } catch (e) { /* offline: keep what we have */ }
  }, [device, mergeOrders]);

  useEffect(() => {
    (async () => {
      const [c, ct, p, o, d, cu, hd, fv, of, up] = await Promise.all([load(KEYS.content, null), load(KEYS.cart, []), load(KEYS.profile, null), load(KEYS.orders, []), load(KEYS.device, ''), load(KEYS.cust, ''), load(KEYS.hidden, []), load(KEYS.favs, []), load(KEYS.offers, false), load(KEYS.updates, true)]);
      setUpdatesState(up !== false); updatesRef.current = up !== false;
      if (Array.isArray(fv)) setLocalFavs(fv);
      setOffersState(Boolean(of)); offersRef.current = Boolean(of);
      const dev = /^[a-f0-9]{32}$/.test(d || '') ? d : newDevice();
      if (dev !== d) save(KEYS.device, dev);
      setDevice(dev);
      if (c) setContent(c);
      setCart(ct);
      if (p) setProfile(p);
      setOrders(o);
      if (Array.isArray(hd)) { setHidden(hd); hiddenRef.current = hd; }
      api.setTokens({ cust: cu });
      AsyncStorage.multiRemove([KEYS.staff, 'pm.working', 'pm.printer']).catch(() => {}); // left by versions with the staff screens
      setCustToken(cu || '');
      setReady(true);
      refresh();
      try {
        const [conf, me] = await Promise.all([api.accountConfig(), api.getMe(dev)]);
        setCfg(conf);
        if (me && me.me) { keepToken(me); setAccount(me); mergeOrders(me.orders); }
      } catch (e) { /* offline */ }
      registerForPush(dev, { offers: offersRef.current, updates: updatesRef.current });
    })();
  }, [refresh, mergeOrders]);

  useEffect(() => { if (ready) save(KEYS.cart, cart); }, [cart, ready]);
  useEffect(() => { if (ready) save(KEYS.profile, profile); }, [profile, ready]);
  useEffect(() => { if (ready) save(KEYS.orders, orders); }, [orders, ready]);
  useEffect(() => { if (ready) save(KEYS.hidden, hidden.slice(-300)); }, [hidden, ready]);

  // Signing in or out of a customer account.
  const signedIn = useCallback(async (res) => {
    const t = res && res.token ? res.token : '';
    api.setTokens({ cust: t });
    setCustToken(t);
    save(KEYS.cust, t);
    if (t) {
      const me = await api.getMe(device).catch(() => null);
      if (me && me.me) {
        keepToken(me);
        setAccount(me);
        mergeOrders(me.orders);
        if (me.me.phone) setProfile((p) => ({ ...p, phone: p.phone || me.me.phone, name: p.name || me.me.name, address: p.address || me.me.address }));
        // Addresses kept on this phone before signing in go to the account, if it has none yet.
        setProfile((p) => { if (!(me.me.addresses || []).length && (p.addresses || []).length) api.updateMe({ addresses: p.addresses, device }).catch(() => {}); return p; });
      }
      registerForPush(device, { offers: offersRef.current, updates: updatesRef.current });
    } else setAccount(null);
  }, [device, mergeOrders]);
  // With Face ID / fingerprint sign-in on, signing out keeps the token for the next quick sign-in (only on this phone).
  const signOut = useCallback(async (forget) => {
    if (forget) await bioOff();
    if (forget || !(await bioSaved())) await api.signOutCustomer().catch(() => {});
    signedIn(null);
  }, [signedIn]);
  // Delivery addresses: the account's when signed in, else the ones kept on this phone.
  const addresses = (account && account.me && account.me.addresses) || profile.addresses || [];
  const saveAddresses = useCallback(async (list) => {
    setProfile((p) => ({ ...p, addresses: list, address: list[0] ? list[0].text : p.address }));
    if (custToken) { const r = await api.updateMe({ addresses: list, device }); if (r && r.me) setAccount((a) => (a ? { ...a, me: r.me } : a)); }
  }, [custToken, device]);

  // Follow open orders and bookings. When one changes, update it and show a notification.
  const check = useCallback(async () => {
    const open = ordersRef.current.filter((o) => !finished(o));
    if (!open.length) return;
    const updates = {};
    await Promise.all(open.map(async (o) => {
      try {
        const s = o.kind === 'booking' ? await api.bookingStatus(o.id, o.key) : await api.orderStatus(o.id, o.key);
        // A new message from the cafe's staff in this order's chat.
        const unread = s.chat ? s.chat.unread : 0;
        if (unread > (o.chat ? o.chat.unread : 0)) notify('Pick Me Cafe sent you a message', `About order ${o.id}. Open the order to read it.`);
        if (s.status && s.status !== o.status) updates[o.id] = s;
        else if (s.status) updates[o.id] = { ...s, quiet: true };
      } catch (e) { /* offline or not found: try again later */ }
    }));
    if (!Object.keys(updates).length) return;
    setOrders((list) => list.map((o) => {
      const s = updates[o.id];
      if (!s) return o;
      if (!s.quiet && s.status !== o.status) {
        const info = (o.kind === 'booking' ? BOOKING_STATUS : STATUS)[s.status];
        if (info) notify(`${o.kind === 'booking' ? 'Table booking' : 'Order'} ${o.id}: ${info.label}`, info.text);
      }
      const { quiet, ...rest } = s;
      // 14 Dec 2026: the cashback wheel opens once the order is paid.
      if (s.spin && s.spin.state === 'ready' && !(o.spin && o.spin.state === 'ready')) notify("Santa's magical wheel 🎅", `Order ${o.id} is paid. Open it to spin for up to 50% cashback.`);
      return { ...o, ...rest, kind: o.kind, key: o.key, checkedAt: Date.now() };
    }));
  }, []);

  useEffect(() => {
    // Keeps checking while the app is open, and for as long as the phone lets it run in the background.
    check();
    const timer = setInterval(check, 10000);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') { check(); if (custToken) refreshAccount(); } });
    return () => { clearInterval(timer); sub.remove(); };
  }, [check, custToken, refreshAccount]);

  const addToCart = useCallback((line) => {
    setCart((list) => {
      const same = list.find((l) => l.itemId === line.itemId && l.label === line.label && JSON.stringify(l.extras || []) === JSON.stringify(line.extras || []) && !l.whole);
      if (same) return list.map((l) => (l === same ? { ...l, qty: Math.min(50, l.qty + (line.qty || 1)) } : l));
      return [...list, { ...line, qty: line.qty || 1, uid: Math.random().toString(36).slice(2) }];
    });
  }, []);
  const setQty = useCallback((uid, qty) => setCart((list) => (qty <= 0 ? list.filter((l) => l.uid !== uid) : list.map((l) => (l.uid === uid ? { ...l, qty: Math.min(50, qty) } : l)))), []);
  const clearCart = useCallback(() => setCart([]), []);
  const addOrder = useCallback((o) => setOrders((list) => [o, ...list].slice(0, 60)), []);
  // A few fields of one kept order (the wheel's result, 14 Dec 2026).
  const patchOrder = useCallback((id, fields) => setOrders((list) => list.map((o) => (o.id === id ? { ...o, ...fields } : o))), []);
  // Removing past orders from the list (the cafe keeps them). Removed ones do not come back from the account.
  const removeOrder = useCallback((ids) => {
    const list = Array.isArray(ids) ? ids : [ids];
    setOrders((x) => x.filter((o) => !list.includes(o.id)));
    setHidden((h) => [...new Set([...h, ...list])]);
    if (custToken) api.updateMe({ hide: list, device }).catch(() => {});
  }, [custToken, device]);

  // Version 16: favourites. The account's when signed in (they follow to the website), else this phone's.
  const favourites = (account && account.me && account.me.favourites) || localFavs;
  const toggleFav = useCallback((id) => {
    const now = (account && account.me && account.me.favourites) || localFavs;
    const next = now.includes(id) ? now.filter((x) => x !== id) : [id, ...now].slice(0, 100);
    if (account && account.me) {
      setAccount((a) => (a && a.me ? { ...a, me: { ...a.me, favourites: next } } : a));
      api.updateMe({ favourites: next, device }).catch(() => {});
    } else { setLocalFavs(next); save(KEYS.favs, next); }
    return next.includes(id);
  }, [account, localFavs, device]);
  const setOffers = useCallback(async (v) => {
    setOffersState(v); offersRef.current = v; save(KEYS.offers, v);
    await registerForPush(device, { offers: v, updates: updatesRef.current });
    await api.pushPrefs(device, v).catch(() => {});
  }, [device]);
  const setUpdates = useCallback(async (v) => {
    setUpdatesState(v); updatesRef.current = v; save(KEYS.updates, v);
    await registerForPush(device, { offers: offersRef.current, updates: v });
    await api.pushPrefs(device, undefined, v).catch(() => {});
  }, [device]);

  const value = useMemo(() => ({
    favourites, toggleFav, offers, setOffers, updates, setUpdates, setAccount,
    content, loadError, refresh, ready, platform: Platform.OS,
    cart, addToCart, setQty, clearCart,
    profile, setProfile,
    orders, addOrder, patchOrder, removeOrder, checkOrders: check,
    device, cfg, account, custToken, signedIn, signOut, refreshAccount, addresses, saveAddresses,
  }), [favourites, toggleFav, offers, setOffers, updates, setUpdates, content, loadError, refresh, ready, cart, addToCart, setQty, clearCart, profile, orders, addOrder, patchOrder, removeOrder, check, device, cfg, account, custToken, signedIn, signOut, refreshAccount, addresses, saveAddresses]);

  return React.createElement(Ctx.Provider, { value }, children);
}
