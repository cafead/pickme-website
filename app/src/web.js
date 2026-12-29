// A page of the cafe's website, opened inside the app (Safari / Chrome sheet with its own Done), so the guest stays here.
import { Linking, Platform } from 'react-native';
import { C } from './theme';
import { BASE } from './api';

export async function openPage(path) {
  const url = /^https?:/.test(path) ? path : `${BASE}${path}`;
  if (Platform.OS !== 'web') {
    try {
      const WB = require('expo-web-browser'); // eslint-disable-line global-require
      await WB.openBrowserAsync(url, { toolbarColor: C.card, controlsColor: C.goldDark });
      return;
    } catch (e) { /* no in-app browser on this phone: the usual one */ }
  }
  Linking.openURL(url).catch(() => {});
}
