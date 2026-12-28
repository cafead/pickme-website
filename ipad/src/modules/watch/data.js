import { change, refresh } from '../../core/live';
import { post } from '../../core/api';
import { act } from '../../ui';

export const COUNT = '/api/admin/watch/count';
export const pathOf = (q) => `/api/admin/watch?from=${q.from}&to=${q.to}`;
// Marks entries as seen (or not), shows it at once, then asks the server for the true state.
export async function markSeen(path, ids, { on = true, note, done } = {}) {
  const out = await act(() => post('/api/admin/watch/seen', { ids, on, ...(note === undefined ? {} : { note }) }), done || (on ? 'Marked as seen' : 'Marked as not seen'));
  if (!out) return false;
  const mine = new Set(out.ids);
  change(path, (d) => ({ ...d, rows: d.rows.map((r) => (mine.has(r.id) ? { ...r, isNew: false, seen: on ? { ...(r.seen || { at: new Date().toISOString(), by: 'you', note: '' }), ...(note === undefined ? {} : { note }) } : null } : r)) }));
  await refresh('/api/admin/watch', COUNT);
  return true;
}
