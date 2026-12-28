// The sign-in is kept in the iPad's Keychain (this iPad only, never in a backup).
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const web = Platform.OS === 'web';
const opt = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
export const read = async (k) => (web ? window.localStorage.getItem(k) : SecureStore.getItemAsync(k, opt));
export const write = async (k, v) => (web ? window.localStorage.setItem(k, v) : SecureStore.setItemAsync(k, v, opt));
export const drop = async (k) => (web ? window.localStorage.removeItem(k) : SecureStore.deleteItemAsync(k, opt));
