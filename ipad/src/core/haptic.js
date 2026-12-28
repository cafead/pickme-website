import { Platform } from 'react-native';
import * as H from 'expo-haptics';

// iPads have no vibration motor (Apple); these are for a keyboard or Pencil that has one, and never the only sign.
const on = Platform.OS === 'ios';
export const tick = () => { if (on) H.selectionAsync().catch(() => {}); };
export const done = () => { if (on) H.notificationAsync(H.NotificationFeedbackType.Success).catch(() => {}); };
export const wrong = () => { if (on) H.notificationAsync(H.NotificationFeedbackType.Error).catch(() => {}); };
