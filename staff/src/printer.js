// Bill printing on the cafe's 80 mm receipt printer (ATPOS AT 402, ESC/POS) over classic Bluetooth, the way Loyverse
// and RawBT do it (the printer loses parts of the logo over Bluetooth Low Energy). The small native part is in
// staff/modules/classic-printer. The printer is chosen from the phone's PAIRED devices and remembered on this phone.
import { Platform, PermissionsAndroid } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'pms.printer';
let Classic = null;
try { Classic = require('expo').requireNativeModule('PmClassicPrinter'); } catch (e) { Classic = null; } // eslint-disable-line global-require
export const canPrint = () => Boolean(Classic);

async function allow() {
  if (Platform.Version < 31) return;
  const p = PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT;
  if ((await PermissionsAndroid.request(p)) !== PermissionsAndroid.RESULTS.GRANTED) throw new Error('Allow "Nearby devices" (Bluetooth) for Pick Me Cafe Staff in the phone settings, then print again.');
}
export const savedPrinter = async () => { try { return JSON.parse(await AsyncStorage.getItem(KEY)); } catch (e) { return null; } };
export const forgetPrinter = () => AsyncStorage.removeItem(KEY).catch(() => {});
export const choosePrinter = (p) => AsyncStorage.setItem(KEY, JSON.stringify({ id: p.id, name: p.name })).catch(() => {});

// The devices paired in the phone's Bluetooth settings.
export async function paired() {
  if (Platform.OS === 'ios') throw new Error('The receipt printer works with Android phones only (Apple does not let apps use classic Bluetooth).');
  if (!Classic) throw new Error('Printing is not in this build of the app.');
  await allow();
  try { return await Classic.paired(); } catch (e) { throw new Error(e.message || 'Could not read the paired Bluetooth devices.'); }
}

let printing = false;
// Sends a bill (base64 printer commands) to the remembered printer. One print at a time.
export async function print(b64) {
  if (Platform.OS === 'ios') throw new Error('The receipt printer works with Android phones only (Apple does not let apps use classic Bluetooth). Print from an Android phone, or send the bill by WhatsApp.');
  if (!Classic) throw new Error('Printing is not in this build of the app.');
  const p = await savedPrinter();
  if (!p) { const e = new Error('Choose the printer first.'); e.choose = true; throw e; }
  if (printing) throw new Error('Still printing. Wait for the paper to finish, then print again.');
  printing = true;
  try {
    await allow();
    try { await Classic.print(p.id, b64); } catch (e) {
      if (/Nearby devices|Bluetooth on/.test(e.message || '')) throw new Error(e.message);
      throw new Error(`Could not reach ${p.name}. Check that the printer is on, close to this phone, and not printing for another phone. (${String(e.message || '').slice(0, 100)})`);
    }
  } finally { printing = false; }
}
