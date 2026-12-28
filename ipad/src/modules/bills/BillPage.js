// A bill as a page of its own: params { id } is the bill's id or its number, so any part of the app can open one.
import React from 'react';
import { useLive } from '../../core/live';
import { dayName, dayOf, time } from '../../core/format';
import { Load, Screen } from '../../ui';
import BillView, { StatePill } from './BillView';
import { billPath, placeOf } from './data';

export default function BillPage({ params, push, back }) {
  const live = useLive(billPath(params.id), 30);
  const b = live.data;
  return (
    <Screen title={b ? `Bill ${b.no}` : 'Bill'} note={b ? `${dayName(dayOf(b.at))}, ${time(b.at)}, ${placeOf(b)}` : ''} back={back} live={live} actions={b ? <StatePill b={b} /> : null}>
      <Load of={live} rows={6}>{(d) => <BillView bill={d} onOpen={(id) => push('bill', { id })} />}</Load>
    </Screen>
  );
}
