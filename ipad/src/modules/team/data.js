// What this part knows about the people of the cafe: their logins, joined with who is there now (the same id in both lists).
import { useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLive } from '../../core/live';
import { useSession } from '../../core/session';
import { ago } from '../../core/format';

export const STAFF = '/api/admin/staff', OWNERS = '/api/admin/owners', NOW = '/api/admin/team-now', ASKS = '/api/desk/approvals';
export const PROBLEMS = '/api/admin/problems', RIDERS = '/api/driver/state', VERSIONS = '/api/admin/team/versions', RING = '/api/admin/first-ring', IPADS = '/api/admin/ipad/devices';
export const ROLE = { staff: 'Counter staff', driver: 'Rider', owner: 'Owner' };

export function usePeople() {
  const staff = useLive(STAFF, 60); const owners = useLive(OWNERS, 60); const now = useLive(NOW, 20);
  const seen = new Map(((now.data && now.data.rows) || []).map((r) => [r.id, r]));
  const team = (staff.data || []).map((p) => ({ ...p, now: seen.get(p.id) }));
  const heads = [
    { id: 'owner', main: true, role: 'owner', name: 'Arpana', username: '', active: true, hasPassword: true, now: seen.get('owner') },
    ...(owners.data || []).map((p) => ({ ...p, role: 'owner', now: seen.get(`owner:${p.id}`) })),
  ];
  return { staff, owners, now, team, heads, lives: [staff, owners, now], find: (id) => [...team, ...heads].find((p) => p.id === id) };
}
// "staff:niruta" is written in every log; she reads "Niruta Thapa", and "you" for her own.
export function useNames() {
  const staff = useLive(STAFF, 60).data; const owners = useLive(OWNERS, 60).data; const { second } = useSession();
  return (by) => {
    const t = String(by || '');
    if (t === 'owner') return second ? 'Arpana' : 'you';
    const id = t.replace(/^(owner|staff|driver):/, '');
    const p = [...(t.startsWith('owner:') ? owners || [] : staff || []), ...(owners || [])].find((x) => x.username === id);
    return p ? p.name : id.charAt(0).toUpperCase() + id.slice(1);
  };
}
// One line that says how a person stands right now: [words, tone].
export function standing(p) {
  if (!p.active) return ['Switched off', 'plain'];
  if (p.role === 'owner' && !p.hasPassword) return [p.setupUntil ? 'Waiting for a password' : 'Link has run out', 'warn'];
  if (p.now && p.now.online) return ['Online now', 'ok'];
  return p.now && p.now.lastSeen ? [`Seen ${ago(p.now.lastSeen)}`, 'plain'] : ['Not opened yet', 'plain'];
}

/* ---------- which problem reports she has not looked at ---------- */
// The server keeps no "read" mark for them, so this iPad remembers when the list was last opened.
const KEY = 'team:problems';
let at = null; // null = not read from the iPad yet
const subs = new Set();
const put = (v) => { at = v; subs.forEach((f) => f()); };
AsyncStorage.getItem(KEY).then((v) => put(v || new Date(Date.now() - 3 * 864e5).toISOString())).catch(() => put(''));
const useMark = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => at, () => at);
export function useProblems() {
  const live = useLive(PROBLEMS, 120);
  const mark = useMark();
  return { live, mark, fresh: mark === null ? [] : (live.data || []).filter((r) => r.at > mark) };
}
// Called by the problems page when she leaves it, so "New" stays beside a report while she reads.
export function useProblemsRead(rows) {
  const newest = rows && rows.length ? rows.map((r) => r.at).sort().pop() : '';
  useEffect(() => () => { if (newest && newest > (at || '')) { put(newest); AsyncStorage.setItem(KEY, newest).catch(() => {}); } }, [newest]);
}

export const useAsks = () => { const live = useLive(ASKS, 8); return { live, list: (live.data || []).filter((a) => a.status === 'waiting') }; };
export function useWaiting() { return useAsks().list.length + useProblems().fresh.length; }
