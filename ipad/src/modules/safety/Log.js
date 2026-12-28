// Who did what: the last 200 lines the cafe's server wrote down, in plain words, by day.
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { useLive } from '../../core/live';
import { dayName, dayOf, time } from '../../core/format';
import { Chips, Empty, Icons as I, Load, Row, Screen, SearchBox, Section } from '../../ui';
import { LOG, useWho } from './data';
import { FILTERS, words } from './words';

const ICON = { sign: I.Key, money: I.Banknote, orders: I.Receipt, web: I.Globe, team: I.Users, other: I.Circle };
export default function Log({ back }) {
  const live = useLive(LOG, 30);
  const who = useWho();
  const [find, setFind] = useState(''); const [kind, setKind] = useState('');
  const rows = useMemo(() => (live.data || []).map((l) => ({ ...l, ...words(l), day: dayOf(l.at) })), [live.data]);
  const q = find.trim().toLowerCase();
  const shown = rows.filter((l) => (!kind || l.kind === kind) && (!q || `${l.text} ${who(l.by)} ${l.ref || ''} ${dayName(l.day)}`.toLowerCase().includes(q)));
  const days = [...new Set(shown.map((l) => l.day))];
  return (
    <Screen title="Who did what" note="The last 200 lines" back={back} live={live} testID="log">
      <SearchBox value={find} onChange={setFind} placeholder="Search a name, a bill or a word" />
      <Chips value={kind} onChange={setKind} options={FILTERS} />
      <Load of={live} rows={8}>{() => (days.length ? days.map((d) => (
        <Section key={d} title={dayName(d)} gap={S.xs}><View>{shown.filter((l) => l.day === d).map((l, i, all) => <Row key={`${l.at}${i}`} icon={ICON[l.kind]} tone={l.bad ? 'bad' : undefined} title={l.text} sub={who(l.by)} last={i === all.length - 1} value={time(l.at)} testID="log-line" />)}</View></Section>))
        : <Section><Empty icon={I.Search} title="Nothing found" text="Only the last 200 lines are kept here. Try another word." action="Show everything" onAction={() => { setFind(''); setKind(''); }} /></Section>)}</Load>
    </Screen>
  );
}
