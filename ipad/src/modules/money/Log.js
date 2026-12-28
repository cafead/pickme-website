// What the cafe wrote down by itself: who cancelled, gave a discount, counted, spent. Nothing here can be changed.
import React, { useState } from 'react';
import { View } from 'react-native';
import { useLive } from '../../core/live';
import { dayName, time, today } from '../../core/format';
import { Card, Chips, Empty, Load, Row, Screen } from '../../ui';
import I from './icons';
import { exact, dayPath, useDay } from './data';
import DayPick from './DayPick';

const KIND = {
  cancel: ['Cancelled', I.CircleX, 'bad'], refund: ['Money back', I.CircleX, 'bad'], remove: ['Taken off', I.Minus, 'warn'], discount: ['Discounts', I.Percent, 'gold'], cash: ['Cash counts', I.Banknote, 'gold'],
  expense: ['Expenses', I.ShoppingBasket, 'gold'], payout: ['Expenses', I.ShoppingBasket, 'gold'], deposit: ['Deposits', I.Landmark, 'blue'], handover: ['Cash to you', I.HandCoins, 'ok'], stock: ['Stock', I.Package, 'gold'],
};
const plain = (t) => String(t || '').replace(/:? SB-\d+-\d+( Supplier bill)?/gi, '').replace(/,? supplier bill SB-\d+-\d+/g, ', supplier bill'); // the server's own numbers mean nothing to her
const look = (k) => KIND[k] || ['Other', I.Info, 'gold'];
export default function Log({ params = {}, back }) {
  const [day, setDay] = useDay(params.day); const [kind, setKind] = useState('money');
  const live = useLive(dayPath(day), day === today() ? 30 : 0);
  return (
    <Screen title="Who did what" note="Written by the cafe's system itself. Nobody can change it." back={back} live={live} actions={<DayPick day={day} onChange={(d) => { setDay(d); setKind('money'); }} />} testID="log">
      <Load of={live} rows={8}>{(d) => {
        const names = [...new Set(d.log.map((r) => look(r.kind)[0]))].filter((n) => n !== 'Stock');
        const money = d.log.filter((r) => r.kind !== 'stock');
        const rows = kind === 'money' ? money : d.log.filter((r) => look(r.kind)[0] === kind);
        if (!d.log.length) return <Card><Empty icon={I.ListChecks} title="Nothing written down" text={`No cancelled bill, discount, count or expense on ${dayName(day)}.`} /></Card>;
        return (
          <>
            <Chips value={kind} onChange={setKind} options={[['money', `All about money (${money.length})`], ...names, ...(d.log.length > money.length ? [['Stock', `Stock (${d.log.length - money.length})`]] : [])]} />
            <Card>{rows.length ? null : <Empty icon={I.ListChecks} title="Nothing about money" text="Only stock was changed on this day." />}<View>{rows.map((r, i) => { const [, icon, tone] = look(r.kind); return <Row key={`${r.at}${i}`} icon={icon} tone={tone} title={plain(r.text)} sub={`${r.name || 'The counter'}, ${time(r.at)}`} value={r.amount ? exact(r.amount) : undefined} last={i === rows.length - 1} />; })}</View></Card>
          </>);
      }}</Load>
    </Screen>
  );
}
