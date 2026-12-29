// Small fixes arrive by themselves (owner, 29 Dec 2026: "Yes, add it to the next version"; each one is sent only after his yes).
// expo-updates looks for one at every fresh opening and shows it at the opening after. Arpana seldom closes the app fully, so
// it also looks when she comes back to it, and changes over when she comes back after ten minutes with nothing left unsaved:
// at that moment the app asks for her finger anyway.
import { AppState, Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { unsaved } from './drafts';

const AWAY = 10 * 60 * 1000; const AGAIN = 30 * 60 * 1000;
let have = false; let free = false; let left = 0; let looked = 0; let busy = false;
export const renewing = () => busy;
async function look() {
  if (have || Date.now() - looked < AGAIN) return;
  looked = Date.now();
  try { if ((await Updates.checkForUpdateAsync()).isAvailable) have = Boolean((await Updates.fetchUpdateAsync()).isNew); } catch (e) { /* no internet: next time */ }
}
if (Platform.OS !== 'web' && Updates.isEnabled) {
  looked = Date.now(); // the fresh opening has just looked by itself
  AppState.addEventListener('change', async (s) => {
    if (s === 'background') {
      left = Date.now(); free = false;
      try { free = !(await unsaved()).length; } catch (e) { /* not now */ }
    } else if (s === 'active' && left) {
      const away = Date.now() - left; left = 0;
      if (have && free && away > AWAY) { busy = true; Updates.reloadAsync().catch(() => { busy = false; have = false; }); } else look();
    }
  });
}
// When the fix that is running now was made; '' for the app as it came from Apple.
export const fixedAt = () => (Platform.OS !== 'web' && !Updates.isEmbeddedLaunch && Updates.createdAt ? Updates.createdAt.toISOString() : '');
