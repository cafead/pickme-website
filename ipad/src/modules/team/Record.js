// What the riders did: deliveries, kilometres and the money taken at the door, day by day.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S, T } from '../../core/theme';
import { useLive } from '../../core/live';
import { addDays, adLabel, bsLabel, dayName, plural, rs, today } from '../../core/format';
import { useNav } from '../../nav/context';
import { Btn, Card, Chips, Empty, Icons as I, Load, Row, Screen, Section, Seg, Txt } from '../../ui';
import { RIDERS } from './data';

const first = (day) => `${day.slice(0, 8)}01`;
const SPAN = { week: () => [addDays(today(), -6), today()], month: () => [first(today()), today()], last: () => { const end = addDays(first(today()), -1); return [first(end), end]; } };
const km = (n) => `${Number(n) || 0} km`;

export default function Record({ params, push, back }) {
  const { go } = useNav();
  const riders = useLive(RIDERS, 60);
  const [who, setWho] = useState(params.id || '');
  const [span, setSpan] = useState('month');
  const [from, to] = SPAN[span]();
  const live = useLive(`/api/desk/driver-record?from=${from}&to=${to}${who ? `&driver=${who}` : ''}`, 60);
  const cash = useLive('/api/desk/driver-cash', 30);
  const list = riders.data ? riders.data.drivers : [];
  const held = cash.data ? cash.data.rows.filter((r) => !who || r.driverId === who) : [];
  return (
    <Screen title="Rider record" note={`${adLabel(from)} to ${adLabel(to)}`} back={back} live={[live, cash]} testID="rider-record">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md, alignItems: 'center' }}>
        <Seg value={span} onChange={setSpan} options={[['week', '7 days'], ['month', 'This month'], ['last', 'Last month']]} />
        {list.length > 1 ? <Chips value={who} onChange={setWho} options={[['', 'All riders'], ...list.map((d) => [d.id, d.name])]} /> : null}
      </View>
      {held.length ? <Section title="Cash still with the rider" note={`${plural(held.length, 'order')} paid in cash at the door`} right={<Txt style={T.figure}>{rs(held.reduce((s, r) => s + r.total, 0))}</Txt>}><Btn icon={I.Banknote} title="Take the cash in Money" onPress={() => go('money')} style={{ alignSelf: 'flex-start' }} /></Section> : null}
      <Load of={live} rows={4}>{(d) => (
        <>
          <Card pad={S.xl}><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.xl }}>
            <Figure label="Delivered" value={d.sum.count} sub={d.sum.notDelivered ? `${d.sum.notDelivered} brought back` : 'None brought back'} />
            <Figure label="Distance" value={km(d.sum.km)} sub="There and back" />
            <Figure label="Cash at the door" value={rs(d.sum.cash)} />
            <Figure label="QR at the door" value={rs(d.sum.online)} />
          </View></Card>
          <Section title="Day by day" gap={S.xs}>
            {d.days.length ? <View>{d.days.map((r, i) => <Row key={r.day} title={dayName(r.day)} sub={[bsLabel(r.day), plural(r.count, 'delivery', 'deliveries'), km(r.km), r.notDelivered ? `${r.notDelivered} brought back` : ''].filter(Boolean).join(', ')} value={rs(r.cash + r.online)} last={i === d.days.length - 1} />)}</View>
              : <Empty icon={I.Bike} title="No finished deliveries in these days" text="A delivery is counted when the rider marks it delivered." />}
          </Section>
        </>)}</Load>
      {riders.data && !list.length ? <Section><Empty icon={I.Bike} title="No rider login yet" text="Add a person and choose Rider. New deliveries then go to that phone by themselves." action="Back to the team" onAction={back} /></Section> : null}
      {who ? null : <LeaveList riders={list} push={push} />}
    </Screen>
  );
}
function Figure({ label, value, sub }) { return <View style={{ minWidth: 130, flexGrow: 1, gap: S.xxs }}><Txt t="small" c="soft">{label}</Txt><Txt t="figure">{value}</Txt>{sub ? <Txt t="tiny" c="faint">{sub}</Txt> : null}</View>; }
function LeaveList({ riders, push }) {
  if (!riders.length) return null;
  return <Section title="Riders" gap={S.xs}>{riders.map((d, i) => <Row key={d.id} icon={I.Bike} title={d.name} sub={d.leave ? 'On leave' : 'Takes deliveries'} onPress={() => push('person', { id: d.id })} last={i === riders.length - 1} />)}</Section>;
}
