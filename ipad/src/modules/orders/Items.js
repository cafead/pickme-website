// What was ordered and the money, line by line; under it what a cake order needs (words, occasion, design picture).
import React from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { exact as rs } from '../../core/format';
import { Line, Section, Txt } from '../../ui';
import { PAY, settled } from './data';
import { Fact } from './bits';
import { Proof } from './Proof';

const Money = ({ name, value, c, strong }) => <View style={{ flexDirection: 'row', gap: S.md }}><Txt t={strong ? 'strong' : 'small'} c={strong ? 'ink' : 'soft'} style={{ flex: 1 }}>{name}</Txt><Txt t={strong ? 'figure' : 'small'} c={c} style={{ fontVariant: ['tabular-nums'] }}>{value}</Txt></View>;
export function Items({ o }) {
  const p = o.payment || {}; const pts = o.points && o.points.used ? o.points.value || o.points.used : 0; const col = p.collected;
  const off = [['Points used', pts], ['Friend\'s welcome discount', o.referral && o.referral.welcome], [`Santa's wheel${o.wheel ? ` ${o.wheel.percent}%` : ''}`, o.wheel && o.wheel.amount], ['Discount on the bill', o.billed && Math.max(0, o.billed.was - o.total)]].filter((x) => x[1]);
  return (
    <Section title="Order" gap={S.md} testID="items">
      {(o.lines || []).map((l, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: S.md }}>
          <Txt t="strong" c="goldText" style={{ minWidth: 28, fontVariant: ['tabular-nums'] }}>{l.qty}×</Txt>
          <View style={{ flex: 1 }}><Txt t="strong">{l.name}{l.label ? ` (${l.label})` : ''}</Txt>{(l.extras || []).length ? <Txt t="small" c="soft">{l.extras.join(', ')}</Txt> : null}</View>
          <Txt t="body" style={{ fontVariant: ['tabular-nums'] }}>{rs(l.qty * l.price)}</Txt>
        </View>))}
      <Line />
      {o.deliveryFee || off.length ? <Money name="Items" value={rs(o.subtotal)} /> : null}
      {o.deliveryFee ? <Money name="Delivery" value={rs(o.deliveryFee)} /> : null}
      {off.map(([n, v]) => <Money key={n} name={n} value={`- ${rs(v)}`} c="ok" />)}
      <Money strong name="Total" value={rs(o.total)} />
      <Fact label="Payment" c={o.paid && !settled(o) ? 'ok' : 'ink'}>{[settled(o) ? (o.refund.how === 'credit' ? 'Paid, then kept as points' : 'Paid, then given back') : o.paid ? 'Paid' : o.status === 'cancelled' ? 'Not paid' : 'Not paid yet', col ? `${PAY[col.method] || col.method[0].toUpperCase() + col.method.slice(1)} ${col.atCounter ? 'at the cafe' : 'at the door'}` : !(o.paid && p.method === 'later') && (PAY[p.method] || p.method), p.api && 'confirmed by Fonepay', p.txn && `code ${p.txn}`].filter(Boolean).join(', ')}</Fact>
      {p.change && !o.paid ? <Fact label="Change" c="warn">The rider brings change for a {rs(p.change)} note</Fact> : null}
      {p.proof && o.paid ? <Proof file={p.proof} title="Payment picture" /> : null}
      {o.pointsEarned ? <Fact label="Points earned">{o.pointsEarned}</Fact> : o.pointsWait ? <Fact label="Points">Given when the cash is received</Fact> : null}
      {o.cakeMessage || o.occasion || o.refPhoto ? <Line /> : null}
      {o.cakeMessage ? <Fact label="On the cake">{o.cakeMessage}</Fact> : null}
      {o.occasion ? <Fact label="Occasion">{o.occasion}</Fact> : null}
      {o.refPhoto ? <View style={{ gap: S.sm }}><Txt t="small" c="soft">Picture of the cake they want</Txt><Proof file={o.refPhoto} title="Cake design" /></View> : null}
      {o.notes ? <><Line /><Fact label="Note">{o.notes}</Fact></> : null}
    </Section>
  );
}
