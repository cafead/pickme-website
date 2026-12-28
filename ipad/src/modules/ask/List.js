// Earlier conversations: search in every word, and what waits for her yes.
import React, { useState } from 'react';
import { View } from 'react-native';
import MessagesSquare from 'lucide-react-native/icons/messages-square';
import { S, R, useC } from '../../core/theme';
import { addDays, ago, dayOf, today } from '../../core/format';
import { Bones, Empty, Level, Load, Press, SearchBox, Txt } from '../../ui';
import { useSearch } from './data';

const when = (iso) => { const d = dayOf(iso); return d === today() ? 'Today' : d === addDays(today(), -1) ? 'Yesterday' : d > addDays(today(), -7) ? 'This week' : 'Earlier'; };

export default function List({ live, open, onOpen }) {
  const [q, setQ] = useState('');
  const found = useSearch(q);
  return (
    <View style={{ gap: S.md }}>
      <SearchBox value={q} onChange={setQ} placeholder="Search conversations" />
      <Load of={live} rows={5}>
        {(d) => {
          const rows = q.trim() ? found : d.chats;
          if (!rows) return <Bones rows={3} />;
          if (!rows.length) return q.trim() ? <Empty icon={MessagesSquare} title="No conversation has these words" action="Clear the search" onAction={() => setQ('')} /> : <Empty icon={MessagesSquare} title="No conversations yet" text="Your questions and the answers are kept here." />;
          return <View>{rows.map((c, i) => <React.Fragment key={c.id}>{!q.trim() && (!i || when(rows[i - 1].at) !== when(c.at)) ? <Txt t="tiny" c="faint" accessibilityRole="header" style={{ fontWeight: '600', paddingHorizontal: S.md, paddingTop: i ? S.md : 0, paddingBottom: S.xs }}>{when(c.at)}</Txt> : null}<Item c={c} on={c.id === open} onPress={() => onOpen(c.id)} /></React.Fragment>)}</View>;
        }}
      </Load>
    </View>
  );
}
function Item({ c, on, onPress }) {
  const C = useC();
  return (
    <Press still onPress={onPress} label={`${c.title}, ${ago(c.at)}${c.waiting ? ', waits for your yes' : ''}`} state={{ selected: on }} testID={`chat-${c.id}`} style={{ borderRadius: R.md, paddingHorizontal: S.md, paddingVertical: S.sm, minHeight: 52, justifyContent: 'center', gap: S.xxs, backgroundColor: on ? C.goldSoft : 'transparent' }}>
      <Txt t="small" c={on ? 'goldText' : 'ink'} style={{ fontWeight: '600' }} numberOfLines={1}>{c.title}</Txt>
      {c.busy ? <Txt t="tiny" c="goldText">Answering now</Txt> : c.waiting ? <Txt t="tiny" c="warn" style={{ fontWeight: '600' }}>Waits for your yes</Txt> : c.line ? <Txt t="tiny" c="faint" numberOfLines={1}>{c.line.replace(/[*#|]+/g, '').trim()}</Txt> : null}
    </Press>
  );
}
// What Claude has cost this month, of the owner's own limit.
export function Use({ claude }) {
  if (!claude || !claude.on) return null;
  const part = claude.limit ? claude.usd / claude.limit : 1;
  return <View style={{ gap: S.xs }}><Txt t="tiny" c="faint">Claude this month: ${claude.usd.toFixed(2)} of ${claude.limit}</Txt><Level value={Math.min(1, part)} tone={part > 0.9 ? 'bad' : part > 0.7 ? 'warn' : 'gold'} h={4} /></View>;
}
