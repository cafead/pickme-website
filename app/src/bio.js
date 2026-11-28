// Sign in with Face ID or a fingerprint (version 1.0.5). When it is switched on, the account's sign-in token is kept in
// the phone's secure storage (Keychain / Android Keystore) and given back only after the phone checks the face or finger.
// Signing out keeps that token, so the next sign-in is one touch; switching it off or deleting the account forgets it.
import { Platform } from 'react-native';
import * as LA from 'expo-local-authentication';
import * as SS from 'expo-secure-store';

const KEY = 'pm.bio';

// 'Face ID', 'Fingerprint', 'Face unlock' or '' when the phone has none set up.
export async function bioKind() {
  if (Platform.OS === 'web') return '';
  try {
    if (!(await LA.hasHardwareAsync()) || !(await LA.isEnrolledAsync())) return '';
    const t = await LA.supportedAuthenticationTypesAsync();
    if (t.includes(LA.AuthenticationType.FACIAL_RECOGNITION)) return Platform.OS === 'ios' ? 'Face ID' : 'Face unlock';
    if (t.includes(LA.AuthenticationType.FINGERPRINT)) return Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint';
    return 'Phone lock';
  } catch (e) { return ''; }
}
export async function bioSaved() {
  if (Platform.OS === 'web') return false;
  try { return Boolean(await SS.getItemAsync(KEY)); } catch (e) { return false; }
}
async function check(why) {
  const r = await LA.authenticateAsync({ promptMessage: why, cancelLabel: 'Cancel', disableDeviceFallback: false });
  return Boolean(r && r.success);
}
// Turns it on for this token (asks for the face or finger first).
export async function bioOn(token) {
  if (!token) throw new Error('Please sign in first.');
  if (!(await check('Turn on quick sign-in for Pick Me Cafe'))) return false;
  await SS.setItemAsync(KEY, token, { keychainAccessible: SS.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  return true;
}
export async function bioOff() { if (Platform.OS !== 'web') await SS.deleteItemAsync(KEY).catch(() => {}); }
// A new token (after a password change) replaces the kept one, if it is on.
export async function bioUpdate(token) { if (token && (await bioSaved())) await SS.setItemAsync(KEY, token, { keychainAccessible: SS.WHEN_UNLOCKED_THIS_DEVICE_ONLY }).catch(() => {}); }
// The kept token, after the face or finger is checked; '' when cancelled.
export async function bioUse() {
  if (!(await check('Sign in to Pick Me Cafe'))) return '';
  return (await SS.getItemAsync(KEY)) || '';
}
