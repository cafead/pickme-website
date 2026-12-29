// The chats at the left. Customers and the team are two lists, never mixed (owner's rule).
import React, { useDeferredValue, useRef, useState } from 'react';
import { FlatList, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { act, Badge, Bones, Btn, Empty, IconBtn, Press, SearchBox, Seg, Txt, Icons as I } from '../../ui';
import { R, S, useC } from '../../core/theme';
import { useLive, useOffline } from '../../core/live';
import { call } from '../../core/out';
import { DESK, TEAM, closeChat, mute } from './rooms';
import { useNav } from '../../nav/context';
import { useDrafts } from './outbox';
import { short, when } from './words';
import { ArchiveRestore, BellOff } from './icons';
import { Face, Ticks } from './Bubble';
import Popover from './Popover';
import { NewSheet } from './Sheets';

export const custRow = (r) => ({ key: `cust:${r.id}`, name: r.name || 'Customer', phone: r.phone, note: r.kind === 'order' ? r.id : 'Before ordering', at: r.lastAt, text: r.last ? r.last.text : '', out: r.last && r.last.from === 'staff', tick: r.last && r.last.tick, unread: r.unread, muted: r.muted, closed: r.closed });
export const dmRow = (r) => ({ key: `dm:${r.id}`, name: r.name, note: r.role === 'rider' ? 'Rider' : 'Staff', photo: r.photo, online: r.online, at: r.last && r.last.at, text: r.last ? r.last.text : 'No messages yet', you: r.last && r.last.mine, by: r.last && !r.last.mine && r.last.name && r.last.name !== r.name && String(r.last.name).split(' ')[0] !== String(r.name).split(' ')[0] ? String(r.last.name).split(' ')[0] : '', unread: r.unread, muted: r.muted });
export function teamRow(t) {
  const m = t.msgs[t.msgs.length - 1];
  const what = m && (m.deleted ? '🚫 This message was deleted' : m.voice ? '🎤 Voice message' : m.photos ? `📷 ${m.text || 'Photo'}` : m.file ? `📄 ${m.file.name}` : m.loc ? `📍 ${m.loc.label || 'Place'}` : m.text);
  return { key: 'team', name: 'The team', group: true, note: 'Everyone', at: m && m.at, text: m ? what : 'No messages yet', you: m && m.mine, by: m && !m.mine ? String(m.name).split(' ')[0] : '', unread: t.unread, muted: t.muted };
}

export default function List({ side, setSide, chosen, onOpen, page }) {
  const C = useC(); const slim = useNav().width < 360; const offline = useOffline();
  const [past, setPast] = useState(false); const [find, setFind] = useState(''); const q = useDeferredValue(find.trim().toLowerCase());
  const [menu, setMenu] = useState(null); const [fresh, setFresh] = useState(false); const box = useRef(null);
  const desk = useLive(DESK, 15); const team = useLive(TEAM, 12); const old = useLive(side === 'cust' && (past || q) ? `${DESK}?past=1` : null, 30);
  const live = side === 'team' ? team : past ? old : desk;
  const drafts = useDrafts();
  const has = (r) => !q || [r.name, r.phone, r.note, r.text].join(' ').toLowerCase().includes(q);
  let rows = [];
  if (side === 'team') rows = team.data ? [teamRow(team.data), ...team.data.dms.rows.map(dmRow)] : [];
  else rows = [...(!past && desk.data ? desk.data.rows : []), ...((past || q) && old.data ? old.data.rows : [])].map(custRow);
  rows = rows.filter(has);
  const hold = (r, node) => box.current.measureInWindow((bx, by) => node.measureInWindow((x, y, width, height) => setMenu({ r, at: { x: x - bx + 60, y: y - by, width, height } })));
  const count = (n) => n || undefined;
  return (
    <View ref={box} collapsable={false} style={{ flex: 1, backgroundColor: page ? C.bg : C.card }}>
      <View style={{ paddingHorizontal: S.lg, paddingTop: S.lg, gap: S.md, paddingBottom: S.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: S.sm }}>
          {past ? <IconBtn icon={I.ChevronLeft} size={26} label="Back to the open chats" onPress={() => setPast(false)} style={{ marginLeft: -12 }} testID="past-back" /> : null}
          <Txt t="title" accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>{past ? 'Closed' : 'Chats'}</Txt>
          {side === 'cust' && !past ? (slim ? <IconBtn icon={I.Archive} label="Closed chats of the last two weeks" onPress={() => setPast(true)} testID="past" /> : <Btn title="Closed" label="Closed chats of the last two weeks" icon={I.Archive} onPress={() => setPast(true)} testID="past" />) : null}
          {past ? null : <Btn kind="main" icon={I.Plus} title="New" label="New message" onPress={() => setFresh(true)} testID="new" />}
        </View>
        {offline && live.at ? <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center' }}><I.WifiOff size={14} color={C.warn} /><Txt t="small" c="warn">No internet. Shown as it was at {when(new Date(live.at).toISOString())}.</Txt></View> : null}
        {past ? null : <Seg value={side} onChange={setSide} options={[['cust', 'Customers', count(desk.data && desk.data.unread)], ['team', 'Team', count(team.data && (team.data.muted ? 0 : team.data.unread) + team.data.dms.unread)]]} />}
        <SearchBox value={find} onChange={setFind} placeholder={side === 'cust' ? 'Name, phone, order or words' : 'Name or words'} />
      </View>
      {!live.data ? <View style={{ padding: S.lg }}>{live.error ? <Empty icon={live.offline ? I.WifiOff : I.TriangleAlert} title={live.offline ? 'No internet connection' : 'The chats could not be loaded'} text={live.error} action="Try again" onAction={live.reload} /> : <Bones rows={6} />}</View> : (
        <FlatList data={rows} keyExtractor={(r) => r.key} contentContainerStyle={{ paddingBottom: S.xxl, paddingHorizontal: S.sm }} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" testID="chat-list"
          renderItem={({ item }) => <Chat r={item} on={item.key === chosen} draft={drafts[item.key]} onPress={() => onOpen(item.key, item.unread)} onHold={hold} />}
          ListEmptyComponent={q ? <Empty icon={I.Search} title="Nothing found" text={`No chat has "${find.trim()}" in it.`} action="Clear the search" onAction={() => setFind('')} /> : past ? <Empty icon={I.Archive} title="No closed chats" text="Chats you close stay here for two weeks." /> : <Empty icon={I.MessageCircle} title="No customer has written" text="Messages from the website and the customers' app come here. Chats of the last three days are shown." />} />
      )}
      {menu ? <Popover at={menu.at} onClose={() => setMenu(null)} items={[
        { icon: menu.r.muted ? I.Bell : BellOff, text: menu.r.muted ? 'Ring again' : 'Mute', run: () => act(() => mute(menu.r.key, !menu.r.muted)) },
        menu.r.phone && { icon: I.Phone, text: 'Call', run: () => act(() => call(menu.r.phone)) },
        menu.r.phone && { icon: I.Copy, text: 'Copy the phone number', run: () => act(() => Clipboard.setStringAsync(menu.r.phone), 'Copied') },
        side === 'cust' && { icon: menu.r.closed ? ArchiveRestore : I.Archive, text: menu.r.closed ? 'Open the chat again' : 'Close the chat', run: () => act(() => closeChat(menu.r.key, Boolean(menu.r.closed)), menu.r.closed ? 'Open again' : 'Closed. It comes back when the customer writes again.') },
      ]} /> : null}
      {fresh ? <NewSheet team={team.data} onClose={() => setFresh(false)} onPick={(key) => { setFresh(false); setSide(key.startsWith('dm:') ? 'team' : 'cust'); onOpen(key, 0); }} /> : null}
    </View>
  );
}
function Chat({ r, on, draft, onPress, onHold }) {
  const C = useC(); const me = useRef(null); const { Icon, text } = short(draft || r.text);
  return (
    <View ref={me} collapsable={false}>
      <Press still onPress={onPress} onLongPress={() => onHold(r, me.current)} delayLongPress={320} state={{ selected: on }} testID={`chat-${r.key}`}
        label={`${r.name}, ${r.note}${r.unread ? `, ${r.unread} new` : ''}${r.muted ? ', muted' : ''}. ${draft ? 'Not sent yet: ' : ''}${text}`} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 76, paddingVertical: S.sm, paddingHorizontal: S.sm, borderRadius: R.md, backgroundColor: on ? C.goldSoft : 'transparent' }}>
        {r.group ? <View style={{ width: 46, height: 46, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.card : C.goldSoft }}><I.Users size={21} color={C.goldText} strokeWidth={1.9} /></View> : <Face name={r.name} uri={r.photo} size={46} online={r.online} />}
        <View style={{ flex: 1, gap: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
            <Txt t="strong" numberOfLines={1} style={{ flex: 1 }}>{r.name}</Txt>
            {r.muted ? <BellOff size={14} color={C.faint} /> : null}
            <Txt t="tiny" c={r.unread && !r.muted ? 'goldText' : 'faint'} style={r.unread ? { fontWeight: '700' } : null}>{when(r.at)}</Txt>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}>
            {draft ? <Txt t="small" c="bad">Draft:</Txt> : r.out ? <Ticks m={{ out: true, tick: r.tick }} /> : null}
            {Icon ? <Icon size={14} color={C.faint} /> : null}
            <Txt t="small" c={r.unread ? 'ink' : 'soft'} numberOfLines={1} style={{ flex: 1, fontWeight: r.unread ? '600' : '400' }}>{draft ? '' : r.you ? 'You: ' : r.by ? `${r.by}: ` : ''}{text}</Txt>
            <Badge n={r.unread} />
          </View>
          <Txt t="tiny" c="faint" numberOfLines={1}>{r.note}</Txt>
        </View>
      </Press>
    </View>
  );
}
