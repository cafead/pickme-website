// Notifications on this iPad while the app is closed: her yes, the iPad's address at Apple (through Expo), and what a tap opens.
// usePush(go) is mounted once, in the part of the app that is shown after signing in.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import * as api from '../../core/api';
import { useSession } from '../../core/session';
import { refresh, useLive } from '../../core/live';
import { about, open } from './kinds';

const KEY = 'push';
const web = Platform.OS === 'web';
// allowed: '' not asked yet | yes | no (she said no: only the iPad's Settings can change it) | never (a browser, a simulator)
let st = { loaded: false, on: false, mute: [], allowed: '', token: '', problem: '' };
const subs = new Set();
const set = (next) => { st = { ...st, ...next }; subs.forEach((f) => f()); };
const save = (next) => { set(next); AsyncStorage.setItem(KEY, JSON.stringify({ on: st.on, mute: st.mute })).catch(() => {}); };
const ready = AsyncStorage.getItem(KEY).then((t) => set({ ...(t ? JSON.parse(t) : {}), loaded: true })).catch(() => set({ loaded: true }));
export const usePushState = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => st, () => st);

const project = () => { const e = Constants.expoConfig && Constants.expoConfig.extra && Constants.expoConfig.extra.eas; return e && e.projectId; };
export async function look() {
  if (web || !Device.isDevice) { set({ allowed: 'never' }); return 'never'; }
  const p = await Notifications.getPermissionsAsync();
  const allowed = p.granted ? 'yes' : p.canAskAgain ? '' : 'no';
  set({ allowed });
  return allowed;
}
async function register() {
  if (!project()) { set({ problem: 'Notifications while the app is closed are not set up in this version of the app. The list on this page works.' }); return; }
  try {
    const token = st.token || (await Notifications.getExpoPushTokenAsync({ projectId: project() })).data;
    await api.post('/api/push/register', { token, platform: 'ios', app: 'owner', mute: st.mute });
    set({ token, problem: '' });
  } catch (e) { set({ problem: e.offline || e.status ? e.message : 'Apple did not give this iPad an address for notifications. Try again later.' }); }
}
// The button on the Notifications page: asks iPadOS (only once possible), then tells the cafe's server.
export async function turnOn() {
  await ready;
  if ((await look()) === '') { await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } }); await look(); }
  if (st.allowed !== 'yes') return;
  save({ on: true });
  await register();
}
export async function turnOff() {
  const { token } = st;
  save({ on: false }); set({ token: '', problem: '' });
  if (token) await api.post('/api/push/unregister', { token });
}
export async function setMute(mute) { save({ mute }); if (st.on) await register(); }
export const showOne = () => Notifications.scheduleNotificationAsync({ content: { title: 'Pick Me', body: 'This is how a notification looks and sounds.', sound: true, data: { kind: 'test' } }, trigger: null });
export const iPadSettings = () => Linking.openSettings();

export function usePush(go) {
  const { turn } = useSession();
  useEffect(() => { if (turn && !web) ready.then(() => { if (st.on && st.allowed === 'yes') register(); }); }, [turn]); // signed in anew with the app open: the cafe needs this iPad's address again
  const goto = useRef(go);
  goto.current = go;
  const live = useLive('/api/desk/notices', 60);
  const unread = live.data ? live.data.unread : 0;
  useEffect(() => { if (!web && st.allowed === 'yes') Notifications.setBadgeCountAsync(unread).catch(() => {}); }, [unread]);
  useEffect(() => {
    if (web) { look(); return undefined; }
    Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
    ready.then(look).then((a) => { if (a === 'yes' && st.on) register(); }).catch(() => {});
    const tapped = (r) => { const c = r && r.notification.request.content; if (c) open(goto.current, about({ title: c.title, ...(c.data || {}) }).to); };
    // The tap that started the app is answered too, once.
    const first = Notifications.getLastNotificationResponse();
    if (first) { tapped(first); Notifications.clearLastNotificationResponse(); }
    const a = Notifications.addNotificationResponseReceivedListener((r) => { tapped(r); Notifications.clearLastNotificationResponse(); });
    const b = Notifications.addNotificationReceivedListener(() => refresh('/api/desk/notices', '/api/desk/orders', '/api/desk/approvals', '/api/desk/bookings', '/api/admin/messages', '/api/admin/reviews'));
    return () => {
      a.remove(); b.remove();
      // Signed out: this iPad must not ring for the cafe any more. Her choice is kept for the next sign-in.
      const { token } = st;
      if (!api.getToken() && token) { set({ token: '' }); api.post('/api/push/unregister', { token }).catch(() => {}); Notifications.setBadgeCountAsync(0).catch(() => {}); }
    };
  }, []);
}
