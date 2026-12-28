import { useContext, useEffect } from 'react';
import { post } from '../../core/api';
import { put } from '../../core/outbox';
import { Active, change, refresh, useLive } from '../../core/live';
import { addDays, rs, today } from '../../core/format';
import { saveNote } from '../../core/notes';
import { useContent } from '../../core/content';

export const PATH = '/api/admin/ideas';
export function useIdeas() {
  const live = useLive(PATH, 300);
  useLive(live.data && live.data.making ? PATH : null, 5);
  return live;
}
// Each time the page comes to the front: its ideas are no longer new, and the weekly set starts when it is due.
export function useOpened() {
  const front = useContext(Active);
  useEffect(() => { if (front) post(`${PATH}/open`).then(() => refresh(PATH)).catch(() => {}); }, [front]);
}
export function useNewIdeas() {
  const { data } = useLive(PATH, 900);
  return data ? data.rows.filter((r) => !r.hidden && r.at > (data.seenAt || '')).length : 0;
}
// Heart, tried, not for me: shown at once, sent when there is internet.
export function mark(r, key, on) {
  const at = on ? new Date().toISOString() : '';
  const part = r.kind === 'own' ? 'own' : 'rows';
  change(PATH, (d) => ({ ...d, [part]: d[part].map((q) => (q.id === r.id ? { ...q, [key]: at } : q)) }));
  return put(`${PATH}/mark`, { idea: r.id, key, on, tap: Date.now() }).then((a) => { if (a.sent) refresh(PATH); });
}
export function keepOwn(row) {
  const now = { at: new Date().toISOString(), kind: 'own', ...row };
  change(PATH, (d) => ({ ...d, own: d.own.some((r) => r.id === row.id) ? d.own.map((r) => (r.id === row.id ? { ...r, ...row } : r)) : [now, ...d.own] }));
  return put(`${PATH}/own`, row).then((a) => { if (a.sent) refresh(PATH); return a; });
}
// Her own photo of the dish an idea builds on, from the menu.
export function usePhotoOf() {
  const web = useContent(600);
  const items = ((web.data && web.data.menu && web.data.menu.categories) || []).flatMap((c) => c.items || []);
  return (r) => r.photo || (r.near && (items.find((i) => i.name === r.near) || {}).image) || '';
}
export const costOf = (r) => { const [a, b] = r.cost || [0, 0]; if (!b) return 'costs nothing'; return a && a !== b ? `${rs(a)} to ${rs(b).slice(3)}` : rs(b); };
export const taskId = (r) => `idea-${r.id}`.slice(0, 40); // one idea, one task
export function toTask(r) {
  const until = r.date ? addDays(r.date, -3) : ''; // three days to get ready for a festival
  return saveNote({ id: taskId(r), deleted: false, kind: 'task', title: `Try: ${r.title || 'my idea'}`, text: [r.line || r.text, r.buy && r.buy.length ? `To buy: ${r.buy.join(', ')}` : '', r.link || ''].filter(Boolean).join('\n'), items: (r.steps || []).map((text, i) => ({ id: String(i + 1), text, done: false })), due: until > today() ? until : '' });
}
export function asText(r) {
  const link = r.link || (r.sources && r.sources[0] && r.sources[0].url) || '';
  return [r.title, r.line || r.text, r.steps && r.steps.length ? r.steps.map((t, i) => `${i + 1}. ${t}`).join('\n') : '', r.buy && r.buy.length ? `To buy: ${r.buy.join(', ')}` : '', link].filter(Boolean).join('\n\n');
}
