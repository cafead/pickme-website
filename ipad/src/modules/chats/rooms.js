// The three kinds of conversation behind one key, the server's own words: 'team' (everyone), 'dm:<login id>' (private) and
// 'cust:<order or guest id>' (a customer). Everything else in the chats works on the key and never asks which kind it is.
import { post } from '../../core/api';
import { change, refresh } from '../../core/live';

export const kindOf = (key) => (key === 'team' ? 'team' : key.startsWith('dm:') ? 'dm' : 'cust');
export const idOf = (key) => key.replace(/^(dm|cust):/, '');
export const DESK = '/api/desk/chats';
export const TEAM = '/api/team/chat';
export const pathOf = (key) => ({ team: TEAM, dm: `/api/team/dm/${idOf(key)}`, cust: `${DESK}/${encodeURIComponent(idOf(key))}` })[kindOf(key)];
export const mediaPath = (key) => (kindOf(key) === 'cust' ? '/api/desk/chat-media' : '/api/team/media');
const refreshLists = () => refresh(DESK, TEAM);

// Every change answers with the whole conversation as it is now, so it is shown without asking again.
async function change1(key, path, body) {
  const r = await post(`${pathOf(key)}${path}`, body);
  if (r && r.msgs) change(pathOf(key), () => r);
  refreshLists();
  return r;
}
export const sendBody = (key, body) => change1(key, '', body);
export const react = (key, id, emoji) => change1(key, `/${id}/react`, { emoji });
export const edit = (key, id, text) => change1(key, `/${id}/edit`, { text });
export const remove = (key, id, everyone) => change1(key, `/${id}/delete`, { everyone });
export const pin = (key, id, on) => change1(key, `/${id}/pin`, { on });
export const info = (key, id) => post(`${pathOf(key)}/${id}/info`);
export const closeChat = async (key, open) => { await post(`${pathOf(key)}/close`, { open }); await Promise.all([refresh(pathOf(key)), refreshLists()]); };
export const forward = async (key, msg, to) => { const r = await post('/api/team/forward', { from: key, msg, to }); await Promise.all([refreshLists(), ...to.map((k) => refresh(pathOf(k)))]); return r; };
export async function mute(key, on) {
  if (kindOf(key) === 'cust') await post(`${pathOf(key)}/mute`, { on }); else await post('/api/team/mute', { room: key, on });
  await Promise.all([refresh(pathOf(key)), refreshLists()]);
}
let typedAt = 0;
// The team sees "is typing"; customers never do (owner's rule), so nothing is sent for their chats.
export function typing(key, on) {
  if (kindOf(key) === 'cust' || (on && Date.now() - typedAt < 3500) || (!on && !typedAt)) return;
  typedAt = on ? Date.now() : 0;
  post('/api/team/typing', { room: key, on }).catch(() => {});
}
// Read: the number goes at once. A customer's chat is marked by the server when it is fetched, the team's by asking.
// Only when there is one: every change made here throws away an answer that is on its way.
const noneLeft = (d, id) => { const rows = d.rows.map((r) => (r.id === id ? { ...r, unread: 0 } : r)); return { ...d, rows, unread: rows.reduce((n, r) => n + (r.muted ? 0 : r.unread), 0) }; };
export function markRead(key, unread) {
  const id = idOf(key);
  if (kindOf(key) === 'cust') { if (unread) change(DESK, (d) => noneLeft(d, id)); return; }
  if (unread) change(TEAM, (d) => (key === 'team' ? { ...d, unread: 0 } : { ...d, dms: noneLeft(d.dms, id) }));
  post(`${pathOf(key)}/seen`).catch(() => {}); // asked again with the next message
}
export const unreadOf = (key, desk, team) => {
  if (key === 'team') return (team && team.unread) || 0;
  const rows = kindOf(key) === 'cust' ? desk && desk.rows : team && team.dms.rows;
  return ((rows || []).find((r) => r.id === idOf(key)) || {}).unread || 0;
};
// The number at the left of the app: everything not muted.
export const waiting = (desk, team) => ((desk && desk.unread) || 0) + (team ? (team.muted ? 0 : team.unread) + team.dms.unread : 0);

// One shape for a message, whichever chat it is from. out = the cafe's side (right), own = written by this login.
export function shape(key, m) {
  const cust = kindOf(key) === 'cust';
  const pics = m.photos || (cust && m.photo ? [{ url: m.photo }] : cust && m.photoGone ? [{ gone: true }] : null);
  return { ...m, out: cust ? m.from === 'staff' : Boolean(m.mine), own: Boolean(m.mine), pics, photos: undefined, photo: undefined, avatar: cust ? '' : m.photo || '', who: `${m.from || ''}${m.role || ''}${m.name || ''}${m.mine ? 1 : 0}` };
}
