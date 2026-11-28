// Sounds and notifications. Three kinds: "alarm" (new order, new delivery, table call, start making: loud, with the
// cafe's own ring), "chat" (a customer wrote) and "orders" (quiet updates). The server sends them through Firebase,
// so the phone rings with the app closed too; while the app is open it also rings by itself when it sees something new.
import { Vibration } from 'react-native';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { registerPush, pushWorking, pushUnregister } from './api';

export const BUILD = Number((Constants.expoConfig && Constants.expoConfig.extra && Constants.expoConfig.extra.build) || 0);
export const VERSION = BUILD ? `1.${BUILD}` : 'test';
let pushToken = '';
let ready = false;
const tapped = new Set();
export const onTap = (fn) => { tapped.add(fn); return () => tapped.delete(fn); };

export async function setupNotifications() {
  try {
    Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
    const A = Notifications.AndroidImportance;
    await Notifications.setNotificationChannelAsync('alarm', { name: 'New orders, deliveries and table calls', importance: A.MAX, sound: 'alarm.wav', vibrationPattern: [0, 600, 300, 600, 300, 900], lightColor: '#C2412D', lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC, audioAttributes: { usage: Notifications.AndroidAudioUsage.ALARM, contentType: Notifications.AndroidAudioContentType.SONIFICATION } });
    await Notifications.setNotificationChannelAsync('chat', { name: 'Messages from customers', importance: A.HIGH, sound: 'chat.wav', vibrationPattern: [0, 200, 120, 200], lightColor: '#B8913E' });
    // Where the scooter is, as one line that keeps being replaced; shown on the lock screen, without a sound.
    await Notifications.setNotificationChannelAsync('ride', { name: 'Delivery on the way (a line with the scooter)', importance: A.LOW, sound: null, vibrationPattern: null, lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC });
    await Notifications.setNotificationChannelAsync('orders', { name: 'Order updates', importance: A.DEFAULT, lightColor: '#B8913E' });
    Notifications.addNotificationResponseReceivedListener((r) => {
      const data = (r && r.notification && r.notification.request && r.notification.request.content && r.notification.request.content.data) || {};
      tapped.forEach((fn) => fn(data));
    });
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
export async function ring(title, body, kind = 'alarm') {
  if (kind === 'alarm') Vibration.vibrate([0, 600, 300, 600, 300, 900]);
  if (!ready) return;
  try { await Notifications.scheduleNotificationAsync({ content: { title, body, sound: kind === 'alarm' ? 'alarm.wav' : kind === 'chat' ? 'chat.wav' : true, priority: Notifications.AndroidNotificationPriority.MAX }, trigger: { channelId: kind } }); } catch (e) { /* ignore */ }
}
export const quiet = () => { Vibration.cancel(); Notifications.dismissAllNotificationsAsync().catch(() => {}); };

export const isWorking = async () => (await AsyncStorage.getItem('pms.working').catch(() => null)) !== 'off';
export async function setWorking(on) {
  await AsyncStorage.setItem('pms.working', on ? 'on' : 'off').catch(() => {});
  if (pushToken) await pushWorking(pushToken, on).catch(() => {});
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
    await registerPush(t.data, BUILD, !(await isWorking()), ios);
    return '';
  } catch (e) { return String((e && e.message) || 'Notifications could not be set up.'); }
}
export async function forgetPush() { if (pushToken) await pushUnregister(pushToken).catch(() => {}); }
