// What the riders did: deliveries, kilometres and the money taken at the door, day by day.
import React from 'react';
import { useLive } from '../../core/live';
import { plural, rs } from '../../core/format';
import { useNav } from '../../nav/context';
import { Btn, Empty, Icons as I, Row, Screen, Section, Txt } from '../../ui';
import { Record as Days } from '../orders/Record';
import { RIDERS } from './data';

export default function Record({ params, push, back }) {
  const { go } = useNav();
  const riders = useLive(RIDERS, 60);
  const cash = useLive('/api/desk/driver-cash', 30);
  const list = riders.data ? riders.data.drivers : [];
  const held = cash.data ? cash.data.rows.filter((r) => !params.id || r.driverId === params.id) : [];
  return (
    <Screen title="Rider record" back={back} live={[riders, cash]} testID="rider-record">
      {held.length ? <Section title="Cash still with the rider" note={`${plural(held.length, 'order')} paid in cash at the door`} right={<Txt t="figure">{rs(held.reduce((s, r) => s + r.total, 0))}</Txt>}><Btn icon={I.Banknote} title="Take the cash in Money" onPress={() => go('money')} style={{ alignSelf: 'flex-start' }} /></Section> : null}
      <Days key={params.id || ''} riders={list} one={params.id} />
      {riders.data && !list.length ? <Section><Empty icon={I.Bike} title="No rider login yet" text="Add a person and choose Rider. New deliveries then go to that phone by themselves." action="Back to the team" onAction={back} /></Section> : null}
      {!params.id && list.length ? <Section title="Riders">{list.map((d, i) => <Row key={d.id} icon={I.Bike} title={d.name} sub={d.leave ? 'On leave' : 'Working'} onPress={() => push('person', { id: d.id })} last={i === list.length - 1} />)}</Section> : null}
    </Screen>
  );
}
