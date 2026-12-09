// Build of 9 Dec 2026 (owner: "in cafe phone, there should be option to keep a permanent notification in notification
// pane so that app never misses any updates or orders"). Android only: a fixed line in the notification pane keeps the
// app running and checks the cafe's server every 10 seconds (staff/modules/keep-alive). The switch is in Settings,
// on by default for the cafe phone's login. iPhones cannot do this (Apple allows no app to keep running).
import { Platform } from 'react-native';
import * as prefs from './prefs';
import { BASE, getToken } from './api';

let Native = null;
try { Native = Platform.OS === 'android' ? require('expo').requireOptionalNativeModule('PmKeepAlive') : null; } catch (e) { Native = null; } // eslint-disable-line global-require

export const available = () => Boolean(Native);
// Default: on for the login that rings first (the cafe phone; /api/auth/me `ringsFirst`), off elsewhere; the person's
// own choice in Settings wins.
export function wanted(session) {
  const p = prefs.get('keepRunning');
  if (p === true || p === false) return p;
  return Boolean(session && session.ringsFirst);
}
export function start(pushToken, channel) {
  if (!Native || !getToken()) return false;
  try { return Native.start(BASE, getToken(), pushToken || '', channel || ''); } catch (e) { return false; }
}
export function stop() { if (!Native) return false; try { return Native.stop(); } catch (e) { return false; } }
export const isOn = () => { try { return Boolean(Native && Native.isOn()); } catch (e) { return false; } };
export const batteryOk = () => { try { return !Native || Native.batteryOk(); } catch (e) { return true; } };
export const dndOk = () => { try { return !Native || Native.dndOk(); } catch (e) { return true; } };
export const openBattery = () => { try { if (Native) Native.openBattery(); } catch (e) { /* settings page missing */ } };
export const openDnd = () => { try { if (Native) Native.openDnd(); } catch (e) { /* settings page missing */ } };
