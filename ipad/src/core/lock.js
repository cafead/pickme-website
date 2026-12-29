// Touch ID each time the app opens (owner: "Yes, every time it opens"). The figures are covered as soon as the app is left.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Local from 'expo-local-authentication';
import { renewing } from './renew';

// The cover must also lie over an open panel, which iPadOS draws above the whole app: kit's Sheet puts <LockCover /> in itself.
const Cover = createContext(null);
export const CoverProvider = Cover.Provider;
export const LockCover = () => useContext(Cover);

const AWAY = 20 * 1000; // back within 20 seconds (a photo, a call) needs no finger again
export function useLock(on) {
  const [locked, setLocked] = useState(Platform.OS !== 'web');
  const [covered, setCovered] = useState(false);
  const [note, setNote] = useState('');
  const left = useRef(0);
  const asking = useRef(false);
  const open = useCallback(async () => {
    if (asking.current || renewing()) return; // changing over to a new fix: the app opens again at once and asks then
    asking.current = true; setNote('');
    try {
      const level = await Local.getEnrolledLevelAsync();
      if (level === Local.SecurityLevel.NONE) { setLocked(false); return; } // an iPad with no passcode has nothing to ask
      const r = await Local.authenticateAsync({ promptMessage: 'Open Pick Me', cancelLabel: 'Not now' });
      if (r.success) setLocked(false); else setNote('Touch the button to try again.');
    } catch (e) { setNote('That did not work. Touch the button to try again.'); } finally { asking.current = false; }
  }, []);
  useEffect(() => { if (on && locked) open(); }, [on, locked, open]);
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const sub = AppState.addEventListener('change', (s) => {
      if (asking.current) return; // the Touch ID question itself makes the app inactive
      if (s === 'background') left.current = Date.now();
      if (s === 'active') { if (left.current && Date.now() - left.current > AWAY) setLocked(true); left.current = 0; }
      setCovered(s !== 'active');
    });
    return () => sub.remove();
  }, []);
  return { locked: on && locked, covered: on && covered, open, note };
}
