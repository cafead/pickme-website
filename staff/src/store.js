// What the whole app shares: who is logged in, and the cafe's live data, fetched again every few seconds.
// It also decides when the phone rings: a new order, a table call, a new delivery, a customer's message.
import React, { createContext, useContext, useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as api from './api';
import { lineOf } from './chatkit';
import { ring, isWorking, setWorking as saveWorking, registerForPush, forgetPush, syncWorking, getLock, getPushToken, ringChannel } from './notify';
import * as keep from './keepalive';
import { SESSION_KEY, stopSharing } from './driverTask';
import { TYPE, rs } from './theme';
import * as prefs from './prefs';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);
const EMPTY = { team: { msgs: [], unread: 0, dms: { rows: [], unread: 0 } }, duties: { deposit: { today: 0, count: 0 }, unread: 0 }, billSum: {}, approvals: [], tabs: [], tables: 5, orders: [], bookings: [], calls: [], drivers: [], rides: {}, riderSt: {}, chats: { unread: 0, rows: [] }, cash: { total: 0, rows: [] }, mine: { active: [], done: [], me: {} }, state: {} };

export function Provider({ children }) {
  const [ready, setReady] = useState(false);
  const [session, setSessionState] = useState(null); // { token, role: admin | staff | driver, name }
  const [data, setData] = useState(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [offline, setOffline] = useState(false);
  const [working, setWorkingState] = useState(true);
  const [pushProblem, setPushProblem] = useState('');
  const [photo, setPhoto] = useState('');
  const seen = useRef(null);
  const lastRing = useRef(0); // version 2.0: when a waiting order last rang again on this phone
  const workRef = useRef(true);
  const sessionRef = useRef(null);

  const setSession = useCallback(async (s) => {
    sessionRef.current = s;
    api.setToken(s ? s.token : '');
    setSessionState(s);
    seen.current = null;
    setLoaded(false);
    setData(EMPTY);
    if (s) { await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(s)).catch(() => {}); registerForPush().then(setPushProblem); api.me().then((m) => { setPhoto(m.photo || ''); if (sessionRef.current) sessionRef.current.ringsFirst = Boolean(m.ringsFirst); }).catch(() => {}); } else { setPhoto(''); await AsyncStorage.removeItem(SESSION_KEY).catch(() => {}); }
  }, []);
  const logout = useCallback(async () => { keep.stop(); await forgetPush(); await stopSharing().catch(() => {}); api.driverStop().catch(() => {}); await setSession(null); }, [setSession]);

  useEffect(() => {
    (async () => {
      const w = await isWorking(); workRef.current = w; setWorkingState(w);
      try { const s = JSON.parse((await AsyncStorage.getItem(SESSION_KEY)) || 'null'); if (s && s.token) await setSession(s); } catch (e) { /* no login kept */ }
      setReady(true);
    })();
  }, [setSession]);
  // Build of 9 Dec 2026: during opening hours the server keeps staff and rider phones on duty; the switch follows it.
  const [lock, setLock] = useState({ locked: false, until: 0 });
  const setWorking = useCallback(async (on) => { workRef.current = on; setWorkingState(on); const now = await saveWorking(on); if (now !== on) { workRef.current = now; setWorkingState(now); } setLock({ ...getLock() }); return now; }, []);

  // Version 2.0.1: a new private message (the owner to this staff member, or a staff member to the owner) pings
  // also when this phone is off duty, like the team chat.
  const dmRing = (team, ids) => {
    const rows = ((team && team.dms) || {}).rows || [];
    let first = null;
    for (const r of rows) {
      if (!r.unread || !r.last || r.last.mine || r.muted) continue; // next build: a muted chat does not ring
      const k = `dm-${r.id}-${r.last.at}`;
      ids.add(k);
      if (seen.current && !seen.current.has(k) && !first) first = r;
    }
    if (first && !(prefs.get('mute') || []).includes('team')) ring(`${first.name} (private)`, first.last.text, 'chat');
  };
  const refresh = useCallback(async () => {
    const s = sessionRef.current;
    if (!s) return;
    try {
      let next;
      if (s.role === 'driver') {
        const [mine, state, cash, team] = await Promise.all([api.driverOrders(), api.driverState().catch(() => ({})), api.driverCash().catch(() => ({ total: 0, rows: [] })), api.teamChat().catch(() => EMPTY.team)]);
        next = { ...EMPTY, mine, state, cash, team };
        const ids = new Set(mine.active.map((o) => o.id));
        const lastT = team.msgs[team.msgs.length - 1];
        if (team.unread && lastT && !lastT.mine && !(team.muted && !(lastT.mentions || []).length)) ids.add(`team-${lastT.id}`); // a muted room rings only for an @mention
        dmRing(team, ids);
        if (seen.current) {
          const fresh = mine.active.filter((o) => !seen.current.has(o.id));
          if (fresh.length && workRef.current) ring(`New delivery ${fresh[0].id}`, `${fresh[0].address || 'See the map'} · ${rs(fresh[0].due != null ? fresh[0].due : fresh[0].total)}. Say when you can be at the cafe.`);
          else if (lastT && ids.has(`team-${lastT.id}`) && !seen.current.has(`team-${lastT.id}`)) ring(`Team · ${String(lastT.name).split(' ')[0]}`, lineOf(lastT), 'chat');
        }
        seen.current = ids;
      } else {
        const asks = s.role === 'admin' ? await api.approvals().catch(() => []) : [];
        const [tabs, setup, orders, bookings, calls, drivers, rides, chats, cash, state, riderSt, duties, billDay] = await Promise.all([api.tabs().catch(() => []), api.billSetup().catch(() => ({})), api.orders(), api.bookings(), api.calls().catch(() => []), api.drivers().catch(() => []), api.rides().catch(() => ({})), api.chats().catch(() => ({ unread: 0, rows: [] })), api.driverCash().catch(() => ({ total: 0, rows: [] })), api.driverState().catch(() => ({})), api.riderStatus().catch(() => ({})), api.duties().catch(() => EMPTY.duties), api.bills().catch(() => ({ bills: [] }))]);
        const team = await api.teamChat().catch(() => EMPTY.team);
        const lastT = team.msgs[team.msgs.length - 1];
        next = { ...EMPTY, team, duties, billSum: billDay.summary || {}, approvals: asks.filter((a) => a.status === 'waiting'), tabs, tables: Number(setup.tables) || 5, orders, bookings, calls, drivers, rides, riderSt, chats, cash, state };
        // Version 18: an order the cafe phone has first ("hush") does not ring here yet; it counts as new when the wait is over.
        const ids = new Set([...orders.filter((o) => o.status === 'pending' && !o.hush).map((o) => o.id), ...calls.map((c) => `call-${c.id}`), ...bookings.filter((b) => b.status === 'pending').map((b) => b.id), ...chats.rows.filter((t) => t.unread && !t.muted).map((t) => `chat-${t.id}-${t.lastAt}`), ...orders.filter((o) => o.cancelledBy === 'customer').map((o) => `gone-${o.id}`), ...asks.filter((a) => a.status === 'waiting').map((a) => `ask-${a.id}`)]);
        if (team.unread && lastT && !lastT.mine && !(team.muted && !(lastT.mentions || []).length)) ids.add(`team-${lastT.id}`); // a muted room rings only for an @mention
        dmRing(team, ids);
        // A message in the team chat pings also when this phone is off duty (it is a chat, not an order).
        if (seen.current && !workRef.current && lastT && ids.has(`team-${lastT.id}`) && !seen.current.has(`team-${lastT.id}`) && !(prefs.get('mute') || []).includes('team')) ring(`Team · ${String(lastT.name).split(' ')[0]}`, lineOf(lastT), 'chat');
        if (seen.current && workRef.current) {
          const fresh = [...ids].filter((k) => !seen.current.has(k));
          const ord = orders.find((o) => fresh.includes(o.id));
          const call = calls.find((c) => fresh.includes(`call-${c.id}`));
          const gone = orders.find((o) => fresh.includes(`gone-${o.id}`));
          const msg = chats.rows.find((t) => fresh.includes(`chat-${t.id}-${t.lastAt}`));
          const ask = asks.find((a) => fresh.includes(`ask-${a.id}`));
          const off = (k) => (prefs.get('mute') || []).includes(k); // version 2.0: alerts this phone switched off in Settings
          if (ask) ring(`${ask.by} asks for ${ask.percent}% off`, `Rs. ${ask.amount} off a bill of Rs. ${ask.total}. Approve or refuse in the Owner tab.`);
          else if (gone && !off('cancel')) ring(`Order ${gone.id} CANCELLED`, 'The guest cancelled it. Do not make it.');
          else if (ord && !off('order')) ring(`New order ${ord.id}`, `${ord.ring && ord.ring.all ? 'The cafe phone has not answered. ' : ''}${TYPE[ord.type] || ''}${ord.tableNo ? `, table ${ord.tableNo}` : ''} · ${rs(ord.total)}`);
          else if (call && !off('call')) ring(`Table ${call.table}: ${call.label}`, 'Tap Done when it is sorted.');
          else if (fresh.some((k) => bookings.some((b) => b.id === k))) ring('New table booking', 'Open the app to confirm it.');
          else if (msg && !off('chat')) ring(`Message${msg.name ? ` from ${msg.name}` : ''}`, msg.last ? msg.last.text : '', 'chat');
          else if (lastT && fresh.includes(`team-${lastT.id}`) && !off('team')) ring(`Team · ${String(lastT.name).split(' ')[0]}`, lineOf(lastT), 'chat');
        }
        seen.current = ids;
        // Version 2.0 "Ring until answered" (Settings): a new order nobody has opened rings again every 25 seconds.
        const waitingOrder = orders.find((o) => o.status === 'pending' && !o.hush);
        if (waitingOrder && workRef.current && prefs.get('ringUntil') !== false && !(prefs.get('mute') || []).includes('order') && Date.now() - lastRing.current > 25000) {
          if (lastRing.current) ring(`New order ${waitingOrder.id} is waiting`, `${TYPE[waitingOrder.type] || ''} · ${rs(waitingOrder.total)}. Tap it to acknowledge.`);
          lastRing.current = Date.now();
        } else if (!waitingOrder) lastRing.current = 0;
      }
      setData(next); setLoaded(true); setOffline(false);
    } catch (e) {
      if (e.status === 401) { await setSession(null); return; } // a 403 only means "this login may not see that": it never logs the phone out
      setOffline(true);
    }
  }, [setSession]);

  useEffect(() => {
    if (!session) return undefined;
    refresh();
    // Version 2.0: the server switches "Working at the cafe" off at closing time (and the cafe phone on at opening):
    // the switch on this phone follows it.
    const follow = () => syncWorking().then((on) => {
      if (on !== null && on !== workRef.current) { workRef.current = on; setWorkingState(on); }
      setLock({ ...getLock() });
      // Build of 9 Dec 2026: the "always running" line (Android): started with this login's token and push address.
      if (keep.available() && keep.wanted(sessionRef.current) && getPushToken()) keep.start(getPushToken(), ringChannel());
    });
    follow();
    const t = setInterval(() => { if (AppState.currentState === 'active') refresh(); }, 5000);
    const t2 = setInterval(() => { if (AppState.currentState === 'active') follow(); }, 60000);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') { refresh(); follow(); } });
    return () => { clearInterval(t); clearInterval(t2); sub.remove(); };
  }, [session, refresh]);

  const value = useMemo(() => ({ photo, setPhoto, ready, session, setSession, logout, data, loaded, offline, refresh, working, setWorking, pushProblem, lock }), [photo, ready, session, setSession, logout, data, loaded, offline, refresh, working, setWorking, pushProblem, lock]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
