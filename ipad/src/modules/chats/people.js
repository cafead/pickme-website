// Who a chat is with, for its top and its row: the name, a line under it, the phone and the picture.
import { ago, today, dayOf, time } from '../../core/format';
import { useLive } from '../../core/live';
import { DESK, TEAM, idOf, kindOf } from './rooms';
import { first } from './words';

const seenAt = (iso) => (iso ? `Last seen ${dayOf(iso) === today() ? `at ${time(iso)}` : ago(iso)}` : 'Not here today');
export function useTitle(room, d) {
  const kind = kindOf(room); const id = idOf(room);
  const desk = useLive(kind === 'cust' ? DESK : null, 15).data; const team = useLive(kind === 'dm' ? TEAM : null, 12).data;
  const orders = useLive(kind === 'cust' ? '/api/desk/orders' : null, 15).data;
  if (kind === 'team') {
    const typing = (d && d.typing) || []; const online = (d && d.online) || [];
    return { name: 'The team', typing: typing.length > 0, sub: typing.length ? `${typing.map(first).join(' and ')} ${typing.length > 1 ? 'are' : 'is'} typing…` : online.length ? `Online: ${online.map(first).join(', ')}` : 'Staff, riders and owners' };
  }
  if (kind === 'dm') {
    const row = ((team && team.dms.rows) || []).find((r) => r.id === id) || {}; const o = (d && d.other) || {}; const typing = Boolean(d && d.typing && (d.typing.length || d.typing === true));
    return { name: (d && d.name) || row.name || 'Private chat', photo: row.photo, online: Boolean(o.online), typing, sub: typing ? 'Typing…' : o.online ? 'Online' : `${row.role === 'rider' ? 'Rider' : 'Staff'} · ${seenAt(o.at)}` };
  }
  const row = ((desk && desk.rows) || []).find((r) => r.id === id) || {}; const o = (orders || []).find((v) => v.id === id) || {};
  return { name: (d && d.name) || row.name || o.name || 'Customer', phone: (d && d.phone) || row.phone || o.phone || '', sub: /^g-/.test(id) ? 'Wrote before ordering' : id };
}
