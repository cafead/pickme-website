// Notifications on the phone: local ones when the app sees a change itself ("Your order is ready"), and
// push notifications from the cafe's server (order updates, messages from the cafe, the rider on the way).
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { registerPush } from './api';

let ready = false;

export async function setupNotifications() {
  if (Platform.OS === 'web') return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
    await Notifications.setNotificationChannelAsync('orders', {
      name: 'Order and booking updates',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#A8843A',
    });
    // The rider on a line (☕━━🛵┄┄🏠): quiet, replaces itself, shown on the lock screen.
    await Notifications.setNotificationChannelAsync('ride', {
      name: 'Your delivery on the way',
      importance: Notifications.AndroidImportance.LOW,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      showBadge: false,
    });
    // Version 16: offers and news (only for customers who switched it on).
    await Notifications.setNotificationChannelAsync('offers', {
      name: 'Offers and news',
      importance: Notifications.AndroidImportance.DEFAULT,
      lightColor: '#A8843A',
    });
    ready = true;
  } catch (e) { /* notifications are a bonus; the app works without them */ }
}

export async function askPermission() {
  if (Platform.OS === 'web') return false;
  try {
    const now = await Notifications.getPermissionsAsync();
    if (now.granted) return true;
    const asked = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: false, allowSound: true } });
    return Boolean(asked.granted);
  } catch (e) { return false; }
}

export async function notify(title, body, data) {
  if (Platform.OS === 'web' || !ready) return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: true, ...(data ? { data } : {}) }, // Android uses the 'orders' channel, set as default in app.json
      trigger: null,
    });
  } catch (e) { /* ignore */ }
}

// Sends this phone's push address to the cafe's server (order updates, messages from the cafe).
// Quietly does nothing when push is not set up yet or not allowed.
export async function registerForPush(device, opts) {
  if (Platform.OS === 'web' || !Device.isDevice) return;
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    const projectId = (Constants.expoConfig && Constants.expoConfig.extra && Constants.expoConfig.extra.eas && Constants.expoConfig.extra.eas.projectId) || (Constants.easConfig && Constants.easConfig.projectId);
    const t = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    // Next build (7 Dec 2026): App settings > Order updates (`updates`), sent with offers when known.
    const extra = {};
    if (opts && opts.offers !== undefined) extra.offers = Boolean(opts.offers);
    if (opts && opts.updates !== undefined) extra.updates = opts.updates !== false;
    if (t && t.data) await registerPush(t.data, device, Platform.OS, Object.keys(extra).length ? extra : undefined);
  } catch (e) { /* push not set up yet (Apple key / Firebase), or offline */ }
  // Android: the phone's own Firebase address, used only for the rider line (a notice that replaces itself).
  if (Platform.OS === 'android') {
    try {
      const f = await Notifications.getDevicePushTokenAsync();
      if (f && f.data) await registerPush(f.data, device, 'android', { type: 'fcm', only: 'ride' });
    } catch (e) { /* no Firebase on this build */ }
  }
}
