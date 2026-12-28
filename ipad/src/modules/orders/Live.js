// What is open now: guests calling from a table, open orders, and finished ones where money is still to be settled.
import React, { useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { settle, vanish } from '../../core/motion';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { refresh, useLive } from '../../core/live';
import { ago } from '../../core/format';
import { act, Btn, Card, Chips, Empty, Load, Section, Row, SearchBox, Txt, Icons as I } from '../../ui';
import { asksPoints, FAST, hits, leftOver, openOrders, toCheck } from './data';
import { OrderRow } from './OrderRow';

const ONLY = [
  ['fresh', 'Not received', (o) => o.status === 'pending'], ['check', 'Payment to check', toCheck], ['points', 'Points', asksPoints],
  ['delivery', 'Deliveries', (o) => o.type === 'delivery'], ['cakes', 'Cakes', (o) => o.hasWhole], ['unpaid', 'Not paid', (o) => !o.paid],
];
export function Live({ live, rides, status, on, pick }) {
  const [only, setOnly] = useState('all'); const [q, setQ] = useState('');
  const open = openOrders(live.data); const settleUp = (live.data || []).filter(leftOver);
  const kinds = ONLY.map(([k, t, f]) => [k, t, open.filter(f).length]).filter((x) => x[2] || x[0] === only);
  const test = (ONLY.find((x) => x[0] === only) || [])[2] || (() => true);
  const list = open.filter((o) => test(o) && hits(o, q));
  const row = (o) => <Animated.View key={o.id} layout={settle} exiting={vanish}><OrderRow o={o} st={(status || {})[o.id]} ride={(rides || {})[o.id]} on={on ? on === o.id : undefined} onPress={() => pick(o.id)} /></Animated.View>;
  return (
    <>
      <Calls />
      {open.length > 2 ? <Chips options={[['all', `All ${open.length}`], ...kinds.map(([k, t, n]) => [k, `${t} ${n}`])]} value={only} onChange={setOnly} /> : null}
      {open.length > 6 ? <SearchBox value={q} onChange={setQ} placeholder="Name, phone, number or item" /> : null}
      <Load of={live} rows={4}>{() => (
        <View style={{ gap: S.md }}>
          {list.map(row)}
          {!list.length ? <Card><Empty icon={I.Coffee} title={open.length ? 'No open order like this' : 'No open orders'} text={open.length ? 'Choose another filter, or clear the search.' : 'Website, app and phone orders appear here the moment they come.'} action={open.length ? 'Show all open orders' : undefined} onAction={() => { setOnly('all'); setQ(''); }} /></Card> : null}
          {settleUp.length ? <><Txt t="head" accessibilityRole="header" style={{ marginTop: S.sm }}>Finished, but money is left to settle</Txt>{settleUp.map(row)}</> : null}
        </View>)}</Load>
    </>
  );
}
function Calls() {
  const calls = useLive('/api/desk/calls', FAST);
  const seen = (c) => act(async () => { await post(`/api/desk/calls/${encodeURIComponent(c.id)}/done`); await refresh('/api/desk/calls'); }, 'Done');
  const list = calls.data || [];
  if (!list.length) return null;
  return <Section title="Guests are calling" gap={0} testID="calls">{list.map((c, i) => <Row key={c.id} icon={I.Bell} tone="bad" title={`Table ${c.table}`} sub={`${c.label}, ${ago(c.at)}`} last={i === list.length - 1} right={<Btn small title="Done" label={`Table ${c.table} is done`} onPress={() => seen(c)} testID={`call-${c.table}`} />} />)}</Section>;
}
