// Sounds and notifications. Three kinds: "alarm" (new order, new delivery, table call, start making: loud, with the
// cafe's own ring), "chat" (a customer wrote) and "orders" (quiet updates). The server sends them through Firebase,
// so the phone rings with the app closed too; while the app is open it also rings by itself when it sees something new.
import { Vibration } from 'react-native';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { registerPush, pushWorking, pushUnregister, pushState, chatPost, teamPost, dmPost } from './api';
import * as prefs from './prefs';

export const BUILD = Number((Constants.expoConfig && Constants.expoConfig.extra && Constants.expoConfig.extra.build) || 0);
const { v2From, names = {} } = require('../version.json'); // eslint-disable-line global-require
export const label = (b) => names[String(Number(b))] || (Number(b) >= v2From ? `2.${Number(b) - v2From}` : `1.${b}`);
export const VERSION = BUILD ? label(BUILD) : 'test';
let pushToken = '';
let ready = false;
// Version 1.12: each phone chooses its own ring for orders. Every ringtone has its own Android channel ("ring-<id>"),
// because a channel's sound cannot be changed once it exists; a fresh channel also repairs a phone whose old "alarm"
// channel was left silent. The server is told the choice, so the ring is the same with the app closed.
export const TONES = [
  { id: 'classic', name: 'Classic alarm', file: 'alarm.wav' },
  { id: 'bell', name: 'Bell', file: 'bell.wav' },
  { id: 'chime', name: 'Chime', file: 'chime.wav' },
  { id: 'phone', name: 'Telephone', file: 'phone.wav' },
  { id: 'loud', name: 'Loud beeps', file: 'loud.wav' },
];
let tone = 'classic';
// Two channels per ringtone. "ring-<id>" sounds like any other app's notification (the phone's normal notification
// volume): the default since 1.12, because the cafe phone rang for calls and other apps but stayed silent for orders
// (the older "alarm" channel plays on the ALARM volume, which was down). "ringa-<id>" uses the alarm volume, so it
// also sounds while the phone is on silent or vibrate: a switch for phones that want that.
let loud = false;
const toneOf = (id) => TONES.find((t) => t.id === id) || TONES[0];
const chan = (id) => `${loud ? 'ringa' : 'ring'}-${id || tone}`;
export const getTone = () => tone;
export const getLoud = () => loud;
// 2.3.0: a tap that OPENED the app comes before anybody listens (the phone still reads its login), so it waits here and
// is handed to the first listener. The same tap can arrive twice (as "the last one" and through the listener): its own
// number and time are remembered.
const tapped = new Set();
const early = [];
const handled = new Set();
export const onTap = (fn) => { tapped.add(fn); early.splice(0).forEach((f) => f()); return () => tapped.delete(fn); };
const tell = (data) => { if (tapped.size) tapped.forEach((fn) => fn(data)); else early.push(() => tell(data)); };
export function gotResponse(r) {
  const n = r && r.notification;
  if (!n || !n.request) return;
  const id = `${n.request.identifier}|${n.date}|${r.actionIdentifier}`;
  if (handled.has(id)) return;
  handled.add(id);
  const data = (n.request.content && n.request.content.data) || {};
  const text = r.actionIdentifier === 'reply' && r.userText ? r.userText.trim() : '';
  if (!text) return tell(data);
  if (tapped.size) quickReply(data, text); else early.push(() => quickReply(data, text)); // needs the login
}

export async function setupNotifications() {
  try {
    Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
    const A = Notifications.AndroidImportance;
    const kept = await AsyncStorage.getItem('pms.tone').catch(() => null);
    if (kept && TONES.some((t) => t.id === kept)) tone = kept;
    // Build of 9 Dec 2026 (owner: orders ring "even if it is in silent mode"): on unless this phone switched it off.
    loud = (await AsyncStorage.getItem('pms.loud').catch(() => null)) !== 'off';
    for (const t of TONES) {
      const base = { importance: A.MAX, sound: t.file, vibrationPattern: [0, 600, 300, 600, 300, 900], lightColor: '#C2412D', lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC };
      await Notifications.setNotificationChannelAsync(`ring-${t.id}`, { ...base, name: `Orders and table calls: ${t.name}`, audioAttributes: { usage: Notifications.AndroidAudioUsage.NOTIFICATION, contentType: Notifications.AndroidAudioContentType.SONIFICATION } });
      await Notifications.setNotificationChannelAsync(`ringa-${t.id}`, { ...base, name: `Orders and table calls: ${t.name} (also on silent)`, bypassDnd: true, audioAttributes: { usage: Notifications.AndroidAudioUsage.ALARM, contentType: Notifications.AndroidAudioContentType.SONIFICATION } });
    }
    await Notifications.setNotificationChannelAsync('alarm', { name: 'New orders, deliveries and table calls', importance: A.MAX, sound: 'alarm.wav', vibrationPattern: [0, 600, 300, 600, 300, 900], lightColor: '#C2412D', lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC, audioAttributes: { usage: Notifications.AndroidAudioUsage.ALARM, contentType: Notifications.AndroidAudioContentType.SONIFICATION } });
    await Notifications.setNotificationChannelAsync('chat', { name: 'Messages from customers', importance: A.HIGH, sound: 'chat.wav', vibrationPattern: [0, 200, 120, 200], lightColor: '#B8913E' });
    // Version 2.0: a softer sound for chats (customers and the team), so a message never sounds like a new order.
    await Notifications.setNotificationChannelAsync('chat-soft', { name: 'Messages (soft sound)', importance: A.HIGH, sound: 'soft.wav', vibrationPattern: [0, 120], lightColor: '#B8913E' });
    // Where the scooter is, as one line that keeps being replaced; shown on the lock screen, without a sound.
    await Notifications.setNotificationChannelAsync('ride', { name: 'Delivery on the way (a line with the scooter)', importance: A.LOW, sound: null, vibrationPattern: null, lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC });
    await Notifications.setNotificationChannelAsync('orders', { name: 'Order updates', importance: A.DEFAULT, lightColor: '#B8913E' });
    // Next build (owner, 5 Dec 2026: "quick Reply from the notification"): a chat notification has a Reply box. What is
    // typed there is sent to that chat; the app opens on it.
    try {
      await Notifications.setNotificationCategoryAsync('chat-reply', [
        { identifier: 'reply', buttonTitle: 'Reply', textInput: { submitButtonTitle: 'Send', placeholder: 'Write a reply' }, options: { opensAppToForeground: true } },
      ]);
      canReply = true;
    } catch (e) { canReply = false; }
    Notifications.addNotificationResponseReceivedListener(gotResponse);
    // Once, at the start: the tap that opened a closed app. Then forgotten, so it never opens the same thing again.
    try {
      const last = await Notifications.getLastNotificationResponseAsync();
      if (last) { gotResponse(last); await Notifications.clearLastNotificationResponseAsync(); }
    } catch (e) { /* not on this phone (the web version) */ }
    ready = true;
  } catch (e) { /* the app still works without notifications */ }
}
export async function askPermission() {
  try {
    const now = await Notifications.getPermissionsAsync();
    if (now.granted) return true;
    return Boolean((await Notifications.requestPermissionsAsync()).granted);
  } catch (e) { return false; }
}
// Rings on this phone now (the app saw something new itself).
const soft = () => prefs.get('softChat') !== false;
export async function ring(title, body, kind = 'alarm') {
  if (kind === 'alarm') Vibration.vibrate([0, 600, 300, 600, 300, 900]);
  if (!ready) return;
  try { await Notifications.scheduleNotificationAsync({ content: { title, body, sound: kind === 'alarm' ? toneOf(tone).file : kind === 'chat' ? (soft() ? 'soft.wav' : 'chat.wav') : true, priority: Notifications.AndroidNotificationPriority.MAX }, trigger: { channelId: kind === 'alarm' ? chan() : kind === 'chat' && soft() ? 'chat-soft' : kind } }); } catch (e) { /* ignore */ }
}
// Plays one ringtone once, so staff can hear it before choosing.
export async function playTone(id) {
  const t = toneOf(id);
  Notifications.dismissAllNotificationsAsync().catch(() => {});
  if (!ready) return;
  try { await Notifications.scheduleNotificationAsync({ content: { title: `Ringtone: ${t.name}`, body: 'This is how a new order sounds on this phone.', sound: t.file, priority: Notifications.AndroidNotificationPriority.MAX }, trigger: { channelId: chan(t.id) } }); } catch (e) { /* ignore */ }
}
// Keeps the choice on this phone and tells the server (for the ring with the app closed).
export async function setTone(id) {
  tone = toneOf(id).id;
  await AsyncStorage.setItem('pms.tone', tone).catch(() => {});
  if (pushToken) await registerPush(pushToken, BUILD, !(await isWorking()), Platform.OS === 'ios', tone, loud, extra()).catch(() => {});
}
// "Ring on silent too": the alarm volume instead of the notification volume.
export async function setLoud(on) {
  loud = Boolean(on);
  await AsyncStorage.setItem('pms.loud', loud ? 'on' : 'off').catch(() => {});
  if (pushToken) await registerPush(pushToken, BUILD, !(await isWorking()), Platform.OS === 'ios', tone, loud, extra()).catch(() => {});
}
export const quiet = () => { Vibration.cancel(); Notifications.dismissAllNotificationsAsync().catch(() => {}); };
// Version 2.0: what this phone tells the server besides its ring: the kinds of alerts it does not want, and the
// softer sound for chats.
// `reply`: this app answers chat messages from the notification (next build): the server sends chat pushes with the
// Reply box then.
const extra = () => ({ mute: prefs.get('mute') || [], softChat: prefs.get('softChat') !== false, reply: canReply });
let canReply = false;
export async function sendPrefs() { if (pushToken) await registerPush(pushToken, BUILD, !(await isWorking()), Platform.OS === 'ios', tone, loud, extra()).catch(() => {}); }
// The server may switch "Working at the cafe" (off at closing time, the cafe phone on at opening): the phone follows.
// Build of 9 Dec 2026: the answer also says when a staff / rider phone is held on duty by the clock (`locked`, until
// closing time).
let lockInfo = { locked: false, until: 0 };
export const getLock = () => lockInfo;
export async function syncWorking() {
  if (!pushToken) return null;
  try {
    const r = await pushState(pushToken);
    if (!r || !r.known) return null;
    lockInfo = { locked: Boolean(r.locked), until: Number(r.until) || 0 };
    await AsyncStorage.setItem('pms.working', r.on ? 'on' : 'off').catch(() => {});
    return r.on;
  } catch (e) { return null; }
}
export const getPushToken = () => pushToken;
export const ringChannel = () => chan();
// Version 2.0: opening the app clears its notifications from the phone (and the number on the app icon). The line with
// the scooter stays while a delivery is on the road.
export async function clearShade() {
  try {
    const list = await Notifications.getPresentedNotificationsAsync();
    for (const n of list) {
      const c = (n && n.request && n.request.content) || {};
      const d = c.data || {};
      const ch = n.request && n.request.trigger && (n.request.trigger.channelId || (n.request.trigger.remoteMessage && n.request.trigger.remoteMessage.notification && n.request.trigger.remoteMessage.notification.channelId));
      if (d.kind === 'ride' || ch === 'ride') continue;
      await Notifications.dismissNotificationAsync(n.request.identifier).catch(() => {});
    }
    await Notifications.setBadgeCountAsync(0).catch(() => {});
  } catch (e) { Notifications.dismissAllNotificationsAsync().catch(() => {}); }
}

export const isWorking = async () => (await AsyncStorage.getItem('pms.working').catch(() => null)) !== 'off';
// Gives the state the server agreed to: a staff phone asking to go off during opening hours stays on (`locked`).
export async function setWorking(on) {
  let now = on;
  if (pushToken) {
    try { const r = await pushWorking(pushToken, on); if (r && r.locked) { now = true; lockInfo = { locked: true, until: lockInfo.until }; } } catch (e) { /* kept on the phone */ }
  }
  await AsyncStorage.setItem('pms.working', now ? 'on' : 'off').catch(() => {});
  return now;
}
// Sends this phone's Firebase token to the server (the login says whether it is staff or the driver).
export async function registerForPush() {
  if (!Device.isDevice) return 'This is not a real phone.';
  try {
    if (!(await askPermission())) return 'Notifications are not allowed for this app in the phone settings.';
    // Android: the phone's own Firebase address (the server sends through Firebase). iPhone: an Expo address
    // (the server sends through Expo, which uses Apple's push service).
    const ios = Platform.OS === 'ios';
    const projectId = Constants.expoConfig && Constants.expoConfig.extra && Constants.expoConfig.extra.eas && Constants.expoConfig.extra.eas.projectId;
    const t = ios ? await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined) : await Notifications.getDevicePushTokenAsync();
    if (!t || !t.data) return 'The phone gave no notification address.';
    pushToken = t.data;
    await syncWorking();
    await registerPush(t.data, BUILD, !(await isWorking()), ios, tone, loud, extra());
    return '';
  } catch (e) { return String((e && e.message) || 'Notifications could not be set up.'); }
}
export async function forgetPush() { if (pushToken) await pushUnregister(pushToken).catch(() => {}); }

// An answer typed in a notification's Reply box. Sent with its own id, so it is kept once even when sent twice.
async function quickReply(d, text) {
  const body = { text, cid: `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}` };
  try {
    if (d.kind === 'chat' && d.id) await chatPost(d.id, body);
    else if (d.kind === 'dm') await dmPost(d.id || 'owner', body);
    else await teamPost(body);
  } catch (e) { /* not sent: the chat opens below, so it can be written there */ }
  tell(d); // the app opens on that chat (the answer shows in it)
}
