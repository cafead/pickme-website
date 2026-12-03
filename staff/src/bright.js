// Full brightness for a payment QR, and only while it shows (2.0.2, owner 3 Dec 2026).
// Every QR in the app (the Fonepay QR on the Counter, the rider's QR at the door, a QR on the Billing page) asks
// through here, so the screen goes back to the phone's own brightness when the last one closes:
// - Android: the app stops overriding the brightness at all, so it follows the phone again (auto-brightness and the
//   slider in the quick settings work as before; restoring a saved number would have fixed it at that number).
// - iPhone: the brightness the phone had just before the QR opened is put back.
// When the app is put away (home button, another app) with a QR open, the phone's brightness comes back too, and full
// brightness returns only if the QR is still showing when the app is opened again.
import { AppState, Platform } from 'react-native';
import * as Brightness from 'expo-brightness';

let open = 0;
let before = null; // iPhone only

async function full() {
  try {
    if (Platform.OS === 'ios' && before == null) before = await Brightness.getBrightnessAsync();
    await Brightness.setBrightnessAsync(1);
  } catch (e) { /* the screen stays as it is */ }
}
async function back() {
  try {
    if (Platform.OS === 'android') await Brightness.restoreSystemBrightnessAsync();
    else if (before != null) await Brightness.setBrightnessAsync(before);
  } catch (e) { /* the screen stays as it is */ }
  before = null;
}

// on = true when a QR appears, false when it goes away. Calls must come in pairs.
export function qrBright(on) {
  if (on) { open += 1; if (open === 1) full(); } else if (open > 0) { open -= 1; if (open === 0) back(); }
}

AppState.addEventListener('change', (s) => {
  if (s === 'active') {
    if (open > 0) full();
    else if (Platform.OS === 'android') Brightness.restoreSystemBrightnessAsync().catch(() => {});
  } else if (s === 'background' && open > 0) back();
});
