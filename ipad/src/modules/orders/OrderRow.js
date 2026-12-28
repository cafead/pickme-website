// One order in a list: who, what, where it stands, and what still waits for a person.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { ago, lines, rs, time } from '../../core/format';
import { Pill, Press, Txt } from '../../ui';
import { dueText, FROM, isOpen, KIND, owes, planLine, settled, STEP, statusOf, waits, who } from './data';

export function Steps({ n, tone, h = 5 }) { const C = useC(); return <View style={{ flexDirection: 'row', gap: S.xs }}>{[1, 2, 3, 4].map((i) => <View key={i} style={{ flex: 1, height: h, borderRadius: R.pill, backgroundColor: i <= n ? C[tone] : C.sunk }} />)}</View>; }
export function OrderRow({ o, st, ride, on, onPress, past }) {
  const C = useC();
  const [word, tone] = statusOf(o); const plan = planLine(o, ride); const flags = waits(o, st);
  return (
    <Press onPress={onPress} testID={`order-${o.id}`} state={on === undefined ? undefined : { selected: on }} label={`${who(o)}, ${word}, ${rs(o.total)}${flags.length ? `, ${flags.map((f) => f[0]).join(', ')}` : ''}`}
      style={{ gap: S.sm, padding: S.lg, borderRadius: R.lg, backgroundColor: on ? C.goldSoft : C.card, borderWidth: on ? 1.5 : StyleSheet.hairlineWidth, borderColor: on ? C.gold : C.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <Txt t="strong" numberOfLines={1} style={{ flex: 1 }}>{who(o)}{o.tableNo && o.name ? `, ${o.name}` : ''}</Txt>
        <Pill text={word} tone={tone} />
      </View>
      {isOpen(o) ? <Steps n={STEP[o.status][2]} tone={tone} /> : null}
      <Txt t="small" c="soft" numberOfLines={2}>{lines(o.lines)}</Txt>
      {o.schedule && isOpen(o) ? <Txt t="small" c="goldText" style={{ fontWeight: '600' }}>For {dueText(o.schedule)}</Txt> : null}
      {plan ? <Txt t="small" c={plan[1]} numberOfLines={3} style={{ fontWeight: '600' }}>{plan[0]}</Txt> : null}
      {flags.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{flags.map(([t, c]) => <Pill key={t} text={t} tone={c} />)}</View> : null}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.sm }}>
        <Txt t="tiny" c="soft" style={{ flex: 1 }} numberOfLines={1}>{[KIND[o.type] || o.type, o.hasWhole && 'cake', FROM[o.source] || 'Website', past ? time(o.createdAt) : ago(o.createdAt)].filter(Boolean).join(', ')}</Txt>
        <Txt t="tiny" c={o.paid && !settled(o) ? 'ok' : 'soft'}>{settled(o) ? (o.refund.how === 'credit' ? 'Kept as points' : 'Refunded') : o.paid ? 'Paid' : o.status === 'cancelled' || owes(o) ? '' : 'Not paid'}</Txt>
        <Txt t="strong" style={{ fontVariant: ['tabular-nums'] }}>{rs(o.total)}</Txt>
      </View>
    </Press>
  );
}
