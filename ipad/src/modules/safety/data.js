// Shared by the pages of this part: the addresses, sizes in words, and who did something.
import { useLive } from '../../core/live';
import { adLabel, dayName, dayOf, time, today } from '../../core/format';

export const HISTORY = '/api/admin/history', BIN = '/api/admin/bin', LOG = '/api/admin/audit', AUTO = '/api/admin/auto-backups', SEED = '/api/admin/seed';
export const size = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
// Stands inside a sentence, so "today" and "yesterday" are small.
export const stamp = (iso) => `${dayName(dayOf(iso)).replace(/^(Today|Yesterday)$/, (w) => w.toLowerCase())}, ${time(iso)}`;
export const short = (iso) => (dayOf(iso) === today() ? time(iso) : `${adLabel(dayOf(iso))}, ${time(iso)}`);

// "staff:niruta" in the server's lists is a login ID; people know each other by name.
export function useWho() {
  const staff = useLive('/api/admin/staff', 600).data || []; const owners = useLive('/api/admin/owners', 600).data || [];
  return (by) => {
    const [kind, id] = String(by || '').split(':');
    const p = [...staff, ...owners].find((x) => x.username === id);
    if (id) return p ? p.name : `${id} (login removed)`;
    return { owner: 'Arpana', admin: 'Arpana', staff: 'Staff', driver: 'Rider', server: 'The website itself', public: 'A visitor', customer: 'A customer' }[kind] || (kind ? kind[0].toUpperCase() + kind.slice(1) : 'Not known');
  };
}
