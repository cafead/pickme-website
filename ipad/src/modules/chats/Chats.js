// The part's first page: the list, and beside it the conversation when there is room (WhatsApp on an iPad). On a narrow
// window a chat opens as a page of its own; turning the iPad moves the open chat to where it belongs.
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { Empty, Icons as I } from '../../ui';
import { useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { useNav } from '../../nav/context';
import List from './List';
import Room from './Room';
import { DESK, TEAM, kindOf, unreadOf, waiting } from './rooms';

const LIST = 340; const BOTH = 860;
// The open chat, shared by the two pages. n makes opening the same chat again start afresh.
let now = { key: '', unread: 0, n: 0 }; const subs = new Set();
const choose = (key, unread = 0) => { if (key === now.key && key) return; now = { key, unread, n: now.n + 1 }; subs.forEach((f) => f()); };
const useNow = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => now, () => now);

export const useWaiting = () => waiting(useLive(DESK, 15).data, useLive(TEAM, 12).data);
export function Chats({ params, push, navigation }) {
  const C = useC(); const both = useNav().width >= BOTH; const open = useNow();
  const [side, setSide] = useState(open.key && kindOf(open.key) !== 'cust' ? 'team' : 'cust');
  const desk = useLive(DESK, 15).data; const team = useLive(TEAM, 12).data;
  const go = (key, unread) => { choose(key, unread); if (!both) push('chat'); };
  // go('chats', 'main', { id }) opens a customer's chat, { room: 'team' | 'dm:<login id>' } one of the team's; used once.
  const asked = params.id ? `cust:${params.id}` : params.room || '';
  useEffect(() => {
    if (!asked) return;
    navigation.setParams({ id: undefined, room: undefined });
    setSide(kindOf(asked) === 'cust' ? 'cust' : 'team');
    go(asked, unreadOf(asked, desk, team));
  }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps
  // Beside the list there is a chat from the start: the newest one she has read. A new message is never opened by itself:
  // that would take its number away from the staff's phones too.
  const last = desk && desk.rows.find((r) => !r.unread);
  useEffect(() => { if (both && last && !asked && !open.key && side === 'cust' && navigation.isFocused()) choose(`cust:${last.id}`); }, [both, last && last.id, asked, open.key]); // eslint-disable-line react-hooks/exhaustive-deps
  // Turned to portrait with a chat open: that chat as a page.
  const [was, setWas] = useState(both);
  useEffect(() => { if (was !== both) { setWas(both); if (!both && open.key && navigation.isFocused()) push('chat'); } }, [both, was, open.key, push, navigation]);
  const list = <List side={side} setSide={setSide} chosen={both ? open.key : ''} onOpen={go} />;
  if (!both) return <View style={{ flex: 1 }}>{list}</View>;
  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={{ width: LIST, borderRightWidth: 1, borderRightColor: C.line }}>{list}</View>
      <View style={{ flex: 1, backgroundColor: C.bg }}>{open.key ? <Room key={`${open.key}/${open.n}`} room={open.key} unread={open.unread} /> : <Empty icon={I.MessageCircle} title="Choose a chat" text="Customers and the team are at the left." style={{ flex: 1, justifyContent: 'center' }} />}</View>
    </View>
  );
}
export function Chat({ back }) {
  const open = useNow(); const both = useNav().width >= BOTH;
  const [asPage] = useState(!both);
  useEffect(() => { if (both && asPage) back(); }, [both, asPage, back]); // turned to landscape: beside the list again
  const leave = () => { back(); choose(''); };
  return open.key ? <Room key={`${open.key}/${open.n}`} room={open.key} unread={open.unread} back={leave} /> : <View style={{ flex: 1 }} />;
}
