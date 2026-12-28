// One order or booking: where it stands, the rider on his way, the wheel, the table buttons, help and ordering it again.
import React, { useContext, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Columns, Empty, Icons as I, Pill, Row, Txt, act, ask as sure, toast } from '../../ui';
import { R, S, useC } from '../../core/theme';
import { Active } from '../../core/live';
import { call } from '../../core/out';
import { adLabel, rs, t12, time } from '../../core/format';
import { post } from './client';
import { finished, reorder } from './logic';
import { addToCart, checkOrders, useShop } from './store';
import { nameOf, riderKnown, riding, saying, stepsOf } from './follow';
import { Notice, Page } from './Stage';
import { OrderSpin } from './Spin';
import { SumLines } from './parts';
import { forget } from './Orders';

export default function Order({ params, push, back }) {
  const { orders } = useShop();
  const o = orders.find((x) => x.id === params.id);
  useEffect(() => { checkOrders(params.id); }, [params.id]);
  return <Page title={o ? nameOf(o) : 'Order'} back={back} push={push}>{(c) => (o ? <Inside c={c} o={o} push={push} back={back} /> : <Empty icon={I.Receipt} title="This order is not in the list any more" action="Back" onAction={back} />)}</Page>;
}
// What the total is made of: the server's own numbers once it answered, before that what the checkout said.
function partsOf(o, c) {
  if (o.kind === 'booking') return null;
  const was = o.sum || {};
  let x = o.sum;
  if (o.subtotal !== undefined) {
    const points = ((o.points || {}).used || 0) * (Number((c.loyalty || {}).rupeesPerPoint) || 1);
    const wheel = Math.max(0, o.subtotal + (o.deliveryFee || 0) - (o.welcome || 0) - points - o.total);
    x = { food: o.subtotal, fee: o.deliveryFee || 0, welcome: o.welcome || 0, points, wheel, percent: was.percent || 0 };
  }
  return x && (x.fee || x.welcome || x.points || x.wheel) ? x : null; // only the food: the total says it all
}
function Inside({ c, o, push, back }) {
  const parts = partsOf(o, c);
  const now = saying(o); const steps = stepsOf(o); const d = o.delivery;
  const again = () => {
    const got = reorder(c, o.lines || []);
    if (!got.lines.length) { toast('Nothing of this order is on the menu now', 'bad'); return; }
    got.lines.forEach(addToCart);
    if (got.missed.length) toast(`Not on the menu now: ${got.missed.join(', ')}`, 'bad');
    push('basket');
  };
  const features = c.features || {};
  return (
    <Columns share={1.3} at={720}
      left={<>
        <Card style={{ gap: S.lg }}>
          <View style={{ gap: S.xs }}><View style={{ flexDirection: 'row' }}><Pill tone={now.tone} text={now.label} /></View><Txt t="figure" selectable>{o.id}</Txt>{now.text ? <Txt c="soft">{now.text}</Txt> : null}</View>
          {steps ? <Steps {...steps} /> : null}
          {o.prep && o.prep.readyAt && ['acknowledged', 'preparing'].includes(o.status) ? <Txt t="strong">{o.type === 'delivery' ? 'Leaves the cafe' : 'Ready'} about {time(o.prep.readyAt)}</Txt> : null}
          {o.status === 'cancelled' ? <Txt t="small" c="soft">{o.cancelledBy === 'customer' ? 'Cancelled by the customer.' : o.cancelReason ? `Reason: ${o.cancelReason}.` : ''}</Txt> : null}
        </Card>
        {d && !finished(o) && (riderKnown(d) || d.unreach) ? <Rider o={o} d={d} /> : null}
        {o.kind === 'booking' ? null : <OrderSpin o={o} />}
        {features.tableButtons !== false && o.type === 'dinein' && o.tableNo && !finished(o) ? <Table c={c} table={o.tableNo} /> : null}
      </>}
      right={<>
        <Card style={{ gap: S.sm }}>
          {o.kind === 'booking' ? <><Txt t="strong">{o.people} people</Txt><Txt c="soft">{o.bs || adLabel(o.date)}, {t12(o.time)}</Txt>{o.seating ? <Txt c="soft">{o.seating}</Txt> : null}</> : (
            <>
              {(o.lines || []).map((l, n) => <Txt key={n}>{l.qty} × {l.name}{l.label ? ` (${l.label})` : ''}{(l.extras || []).length ? `, with ${l.extras.join(', ')}` : ''}</Txt>)}
              {o.schedule ? <Txt t="small" c="soft">For {o.schedule.bs || adLabel(o.schedule.date)}, {t12(o.schedule.time)}</Txt> : null}
              {o.tableNo ? <Txt t="small" c="soft">Table {o.tableNo}</Txt> : null}
              {parts ? <View style={{ gap: S.xs, paddingTop: S.xs }} testID="order-sums"><SumLines of={parts} /></View> : null}
              <View style={{ flexDirection: 'row', alignItems: 'baseline' }}><Txt t="strong" style={{ flex: 1 }}>Total</Txt><Txt t="head">{rs(o.total)}</Txt></View>
              <Txt t="small" c={o.paid ? 'ok' : 'soft'}>{o.paid ? 'Paid' : 'Not paid yet'}</Txt>
              {o.pointsEarned ? <Txt t="small" c="soft">This order gave {o.pointsEarned} points.</Txt> : o.pointsAsked ? <Txt t="small" c="soft">Staff take {o.pointsAsked} points off at the counter.</Txt> : null}
            </>
          )}
        </Card>
        <Card pad={S.md}>
          {o.kind === 'booking' ? null : <Row icon={I.MessageCircle} title="Help with this order" sub={o.chat && o.chat.unread ? `${o.chat.unread} new from the cafe` : 'Chat with the cafe about it'} onPress={() => push('help', { id: o.id })} testID="order-help" />}
          {o.kind !== 'booking' && features.orderAgain !== false ? <Row icon={I.RefreshCw} title="Order it again" sub="The same things at today's prices" onPress={again} testID="order-again" /> : null}
          <Row icon={I.Phone} title="Call the cafe" onPress={() => act(() => call((c.brand || {}).phone))} last={!finished(o)} />
          {finished(o) ? <Row icon={I.Trash2} title="Delete it from the list" onPress={async () => { if (await forget([o.id])) back(); }} last /> : null}
        </Card>
        {o.kind === 'booking' ? null : <Cancel o={o} />}
      </>} />
  );
}
function Steps({ names, at }) {
  const C = useC();
  return (
    <View style={{ flexDirection: 'row' }} accessibilityLabel={`${names[at]}, step ${at + 1} of ${names.length}`}>
      {names.map((t, n) => (
        <View key={t} style={{ flex: 1, alignItems: 'center', gap: S.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' }}>
            <View style={{ flex: 1, height: 2, backgroundColor: !n ? 'transparent' : n <= at ? C.gold : C.line }} />
            <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: n <= at ? C.gold : C.line, backgroundColor: n <= at ? C.goldSoft : C.card }}>{n <= at ? <I.Check size={14} color={C.goldText} strokeWidth={3} /> : null}</View>
            <View style={{ flex: 1, height: 2, backgroundColor: n === names.length - 1 ? 'transparent' : n < at ? C.gold : C.line }} />
          </View>
          <Txt t="tiny" center c={n <= at ? 'ink' : 'faint'}>{t}</Txt>
        </View>
      ))}
    </View>
  );
}
// The rider as a line from the cafe to the door, the same as customers see.
function Rider({ o, d }) {
  const C = useC();
  const far = Math.max(0, Math.min(1, Number(d.progress) || 0));
  return (
    <Card style={{ gap: S.md }}>
      <Txt t="strong">{d.driver ? `Rider: ${d.driver.name}` : 'The rider'}</Txt>
      {riding(o) ? (
        <View accessibilityLabel={`${Math.round(far * 100)} percent of the way`} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
          <I.Coffee size={20} color={C.goldText} />
          <View style={{ flex: 1, height: 30, justifyContent: 'center' }}>
            <View style={{ height: 4, borderRadius: R.pill, backgroundColor: C.line }}><View style={{ height: 4, borderRadius: R.pill, width: `${far * 100}%`, backgroundColor: C.ok }} /></View>
            <View style={{ position: 'absolute', left: `${far * 92}%`, width: 30, height: 30, borderRadius: 15, backgroundColor: C.okSoft, alignItems: 'center', justifyContent: 'center' }}><I.Bike size={18} color={C.ok} /></View>
          </View>
          <I.House size={20} color={C.goldText} />
        </View>
      ) : d.toCafe ? <Txt t="small" c="soft">Reaches the cafe in about {d.toCafe.min} minutes to pick it up.</Txt> : null}
      {riding(o) && d.arriveAt ? <Txt t="small" c="soft">At the door around {time(d.arriveAt)}.</Txt> : null}
      {d.unreach ? <Notice tone="bad" title="The rider is at the address and cannot reach you" text={`Answer the phone or come to the door. The rider waits until ${time(d.unreach.until)}.`} /> : null}
      {d.driver && d.driver.phone ? <Btn icon={I.Phone} title={`Call ${d.driver.name}`} onPress={() => act(() => call(d.driver.phone))} /> : null}
    </Card>
  );
}
// One minute to cancel without calling.
function Cancel({ o }) {
  const on = useContext(Active);
  const [, tick] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!on || o.status !== 'pending') return undefined; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, [on, o.status]);
  if (finished(o)) return null;
  const left = Math.ceil(o.checkedAt && o.cancelLeft !== undefined ? o.cancelLeft - (Date.now() - o.checkedAt) / 1000 : 60 - (Date.now() - Date.parse(o.createdAt)) / 1000);
  if (o.status !== 'pending' || !(left > 0)) return <Txt t="small" c="soft">To cancel now, call the cafe.</Txt>;
  const go = async () => {
    if (!await sure('Cancel this order?', 'The cafe will not make it.', 'Cancel the order')) return;
    setBusy(true); await act(() => post(`/api/orders/${o.id}/cancel`, { key: o.key }), 'Order cancelled'); await checkOrders(o.id); setBusy(false);
  };
  return <View style={{ gap: S.xs }}><Btn kind="bad" title={`Cancel this order, ${left} s left`} busy={busy} onPress={go} testID="order-cancel" /><Txt t="small" c="soft">After one minute, the customer has to call the cafe.</Txt></View>;
}
function Table({ c, table }) {
  const [said, setSaid] = useState('');
  const help = c.tableHelp || {};
  const send = (kind, words) => act(async () => { await post('/api/table-call', { table, kind }); setSaid(`${words}: sent. Someone is coming to table ${table}.`); });
  return (
    <Card style={{ gap: S.md }}>
      <Txt t="strong">Table {table}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Btn title="Call staff" onPress={() => send('staff', 'Call staff')} testID="call-staff" /><Btn title="Bring the bill" onPress={() => send('bill', 'Bring the bill')} /><Btn title="Water please" onPress={() => send('water', 'Water please')} /></View>
      {said ? <Notice tone="ok" text={said} /> : null}
      {help.wifiName || help.wifi ? <Txt t="small" c="soft">Wi-Fi: {help.wifiName || help.wifi}{help.wifiPassword ? `, password ${help.wifiPassword}` : ''}</Txt> : null}
    </Card>
  );
}
