// "Report a problem" with a picture (13 Dec 2026, owner's earlier wish; native module react-native-view-shot, new
// staff build). The screen the person was on is kept for 15 minutes when they open More (Report a problem lives
// under More > Settings), small: 720 px wide JPEG at quality 0.5 (about 100 KB). Never uploaded unless they send a report.
import { Platform } from 'react-native';

let last = null;

export async function grabScreen() {
  if (Platform.OS === 'web') return;
  try {
    const { captureScreen } = require('react-native-view-shot'); // eslint-disable-line global-require
    const b64 = await captureScreen({ format: 'jpg', quality: 0.5, result: 'base64', width: 720 });
    if (b64) last = { at: Date.now(), data: `data:image/jpeg;base64,${b64}` };
    console.log(`[shot] kept a picture of the screen (${Math.round(((b64 || '').length * 3) / 4096)} KB)`);
  } catch (e) { console.log('[shot] could not take a picture of the screen:', String((e && e.message) || e)); } // an older build without the module, or the screen could not be read
}

// Waits for the picture at most `ms`, so opening More never feels slow.
export const grabSoon = (ms = 450) => Promise.race([grabScreen(), new Promise((r) => setTimeout(r, ms))]);

export const lastShot = () => (last && Date.now() - last.at < 15 * 60e3 ? last.data : null);
export const forgetShot = () => { last = null; };
