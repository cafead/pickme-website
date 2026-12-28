// Signing out clears what is kept on the iPad (core/live.js forgetAll), but an open draft also lives in memory. A page of the part
// asks here when it opens: the draft was written to the iPad, it is not there any more, so it belonged to the sign-in before.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getToken } from '../../core/api';

export function keeper(key, drop) {
  let written = false;
  return {
    write: (value) => {
      if (!getToken()) return; // signed out: nothing is written again
      if (value) AsyncStorage.setItem(key, JSON.stringify(value)).then(() => { written = true; }).catch(() => {});
      else { written = false; AsyncStorage.removeItem(key).catch(() => {}); }
    },
    found: () => { written = true; },
    check: async () => { if (!written) return; try { if (!(await AsyncStorage.getItem(key)) && written) { written = false; drop(); } } catch (e) { /* stays */ } },
  };
}
