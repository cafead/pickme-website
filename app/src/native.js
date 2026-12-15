// What this phone's installed app can do natively (15 Dec 2026). The over-the-air update also goes to the store app
// 2.1.0 (runtime n3), which was built before voice notes, file sending and saving the QR (runtime n4: expo-audio,
// expo-document-picker, expo-media-library). There those buttons are simply not shown, instead of crashing.
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

const has = (name) => {
  if (Platform.OS === 'web') return false;
  try { return Boolean(requireOptionalNativeModule(name)); } catch (e) { return false; }
};

export const CAN = {
  voice: has('ExpoAudio'),
  file: has('ExpoDocumentPicker'),
  saveQr: has('ExpoMediaLibrary'),
};
