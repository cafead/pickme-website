// Money that went straight to the bank, day by day, to tick off beside the bank's own list.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { change, useLive } from '../../core/live';
import { tick } from '../../core/haptic';
import { addDays, adLabel, dayName, dayOf, plural, time, today } from '../../core/format';
import { act, Btn, Line, Load, Pill, Screen, Section, Txt, Icons as I } from '../../ui';
import { NUM, exact, bankPath, reload } from './data';

async function mark(day, row, on) {
  tick();
  const r = await act(() => post('/api/admin/bank-seen', { day, payment: row.payment, on, total: row.total, count: row.count }), on ? 'Seen in the bank' : 'Not seen any more');
  if (r) { if (r.rows) change(bankPath(day), (d) => ({ ...d, rows: r.rows })); reload(); }
}
export function BankRow({ day, row }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, flexWrap: 'wrap', minHeight: 56, paddingVertical: S.xs }}>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 130 }}><Txt t="strong" numberOfLines={1}>{row.payment}</Txt><Txt t="small" c="soft">{plural(row.count, 'payment')}{row.seen ? `, seen ${dayOf(row.seen.at) === day ? '' : `${adLabel(dayOf(row.seen.at))}, `}${time(row.seen.at)}` : ''}</Txt>{row.before ? <Txt t="small" c="warn">{exact(row.before.total)} seen, {exact(row.total - row.before.total)} new</Txt> : null}</View>
      <Txt t="strong" style={[NUM, { minWidth: 96, textAlign: 'right' }]}>{exact(row.total)}</Txt>
      <View style={{ width: 176, alignItems: 'flex-end' }}>{row.seen ? <View style={{ flexDirection: 'row', alignItems: 'center' }}><Pill tone="ok" icon={I.Check} text="Seen" style={{ alignSelf: 'center' }} /><Btn small kind="quiet" title="Undo" onPress={() => mark(day, row, false)} testID="bank-undo" /></View> : <Btn small title="I saw it in the bank" onPress={() => mark(day, row, true)} testID="bank-seen" />}</View>
    </View>
  );
}
function DayRows({ day, first }) {
  const live = useLive(bankPath(day), day === today() ? 60 : 600);
  return (
    <View style={{ gap: S.xs }}>
      {first ? null : <Line />}
      <Txt t="small" c="soft" style={{ fontWeight: '600', paddingTop: S.sm }}>{dayName(day)}</Txt>
      <Load of={live} rows={1}>{(d) => (d.rows.length ? d.rows.map((r) => <BankRow key={r.payment} day={day} row={r} />) : <Txt t="small" c="faint" style={{ paddingVertical: S.sm }}>Nothing was paid online.</Txt>)}</Load>
    </View>
  );
}
export default function Bank({ back }) {
  const [many, setMany] = useState(5); // each day is one question to the server, so the older ones wait until they are wanted
  const days = Array.from({ length: many }, (_, i) => addDays(today(), -i));
  return (
    <Screen title="Paid online" note="Open your bank app, and tick each amount when you see it there." back={back} narrow>
      <Section gap={S.sm}>{days.map((d, i) => <DayRows key={d} day={d} first={!i} />)}</Section>
      {many < 14 ? <Btn title="Show the last 14 days" onPress={() => setMany(14)} style={{ alignSelf: 'center' }} testID="bank-more" /> : null}
    </Screen>
  );
}
