// The part's first page: the list, and beside it the conversation when there is room (WhatsApp on an iPad). On a narrow
// window a chat opens as a page of its own; turning the iPad moves the open chat to where it belongs.
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { Btn, Card, Empty, Screen, Txt, Icons as I } from '../../ui';
import { S, useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { useNav } from '../../nav/context';
import List, { custRow, dmRow, teamRow } from './List';
import { short, when } from './words';
import Room from './Room';
import { DESK, TEAM, kindOf, unreadOf, waiting } from './rooms';

const LIST = 340; const BOTH = 860;
// The open chat, shared by the two pages. n makes opening the same chat again start afresh.
let now = { key: '', unread: 0, n: 0 }; const subs = new Set();
const kept = { cust: '', team: '' }; // the chat last open on each side
const sideOf = (key) => (kindOf(key) === 'cust' ? 'cust' : 'team');
const choose = (key, unread = 0) => { if (key) kept[sideOf(key)] = key; if (key === now.key && key) return; now = { key, unread, n: now.n + 1 }; subs.forEach((f) => f()); };
const useNow = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => now, () => now);

export const useWaiting = () => waiting(useLive(DESK, 15).data, useLive(TEAM, 12).data);
export function Chats({ params, push, navigation }) {
  const C = useC(); const both = useNav().width >= BOTH; const open = useNow();
  const [side, setSide] = useState(open.key ? sideOf(open.key) : 'cust');
  const desk = useLive(DESK, 15).data; const team = useLive(TEAM, 12).data;
  const go = (key, unread) => { choose(key, unread); if (!both) push('chat'); };
  // go('chats', 'main', { id }) opens a customer's chat, { room: 'team' | 'dm:<login id>' } one of the team's; used once.
  const asked = params.id ? `cust:${params.id}` : params.room || '';
  useEffect(() => {
    if (!asked) return;
    navigation.setParams({ id: undefined, room: undefined });
    setSide(sideOf(asked));
    go(asked, unreadOf(asked, desk, team));
  }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps
  // Beside the list there is a chat from the start: the newest one she has read. A new message is never opened by itself:
  // that would take its number away from the staff's phones too.
  const rowsOf = (s) => (s === 'cust' ? (desk ? desk.rows.map(custRow) : []) : team ? [teamRow(team), ...team.dms.rows.map(dmRow)] : []);
  const readOf = (s) => { const all = rowsOf(s); const some = all.filter((r) => r.at); const read = some.length ? some.filter((r) => !r.unread) : all; return (read.find((r) => r.key === kept[s]) || read[0] || {}).key || ''; };
  const last = readOf(side);
  useEffect(() => { if (both && last && !asked && !open.key && navigation.isFocused()) choose(last); }, [both, last, asked, open.key]); // eslint-disable-line react-hooks/exhaustive-deps
  // The other list: beside it stands a chat of that list, never one of the list before.
  const turn = (s) => { setSide(s); if (both && s !== side) choose(readOf(s)); };
  const next = rowsOf(side).find((r) => r.unread);
  // Turned to portrait with a chat open: that chat as a page.
  const [was, setWas] = useState(both);
  useEffect(() => { if (was !== both) { setWas(both); if (!both && open.key && navigation.isFocused()) push('chat'); } }, [both, was, open.key, push, navigation]);
  const list = <List side={side} setSide={turn} chosen={both ? open.key : ''} onOpen={go} page={!both} />;
  if (!both) return <View style={{ flex: 1 }}>{list}</View>;
  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={{ width: LIST, borderRightWidth: 1, borderRightColor: C.line }}>{list}</View>
      <View style={{ flex: 1, backgroundColor: C.bg }}>{open.key ? <Room key={`${open.key}/${open.n}`} room={open.key} unread={open.unread} /> : next ? <Next r={next} onOpen={() => go(next.key, next.unread)} /> : (side === 'cust' ? desk : team) ? <Empty icon={I.MessageCircle} title="No chats now" text="When someone writes, the message shows here." style={{ flex: 1, justifyContent: 'center' }} /> : null}</View>
    </View>
  );
}
// Nothing here is read yet: the newest message, with who wrote it. It counts as read only once she opens it.
function Next({ r, onOpen }) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: S.xl }}>
      <Card style={{ gap: S.md, width: '100%', maxWidth: 460, alignSelf: 'center' }} testID="chat-next">
        <View style={{ gap: S.xxs }}><Txt t="small" c="soft">Not read yet, {when(r.at)}</Txt><Txt t="figure" accessibilityRole="header">{r.name}</Txt><Txt t="small" c="soft">{r.note}</Txt></View>
        <Txt>{r.by ? `${r.by}: ` : ''}{short(r.text).text}</Txt>
        <Btn kind="main" icon={I.MessageCircle} title="Read and answer" onPress={onOpen} style={{ alignSelf: 'flex-start' }} testID="chat-read" />
      </Card>
    </View>
  );
}
export function Chat({ back }) {
  const open = useNow(); const both = useNav().width >= BOTH;
  const [asPage] = useState(!both);
  useEffect(() => { if (both && asPage) back(); }, [both, asPage, back]); // turned to landscape: beside the list again
  const [had] = useState(Boolean(open.key));
  const leave = () => { back(); choose(''); };
  return open.key ? <Room key={`${open.key}/${open.n}`} room={open.key} unread={open.unread} back={leave} /> : had ? <View style={{ flex: 1 }} />
    : <Screen title="Chat" back={back}><Empty icon={I.MessageCircle} title="This chat is not here any more" text="It was closed, or its order is gone. Closed chats of the last two weeks are kept under Closed." action="See all chats" onAction={back} /></Screen>;
}
