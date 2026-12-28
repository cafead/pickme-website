// One walk through the cafe with the iPad: which things were counted on it. Kept, so a phone call in between does not start it
// over; after 12 hours a new one begins.
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'live:stock-round';
const LONG = 12 * 36e5;
export function useRound() {
  const [r, setR] = useState(null);
  useEffect(() => { AsyncStorage.getItem(KEY).then((t) => { const o = t && JSON.parse(t); setR(o && Date.now() - o.at < LONG ? o : { at: Date.now(), done: {} }); }).catch(() => setR({ at: Date.now(), done: {} })); }, []);
  const keep = (fn) => setR((o) => { const n = fn(o); (Object.keys(n.done).length ? AsyncStorage.setItem(KEY, JSON.stringify(n)) : AsyncStorage.removeItem(KEY)).catch(() => {}); return n; });
  return {
    ready: Boolean(r), done: r ? r.done : {},
    mark: (key, left) => keep((o) => ({ ...o, done: { ...o.done, [key]: left } })),
    unmark: (key) => keep((o) => { const done = { ...o.done }; delete done[key]; return { ...o, done }; }),
    again: () => keep(() => ({ at: Date.now(), done: {} })),
  };
}
