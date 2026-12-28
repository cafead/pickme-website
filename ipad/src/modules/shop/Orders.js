// The customer's orders and bookings, with where each one stands.
import React from 'react';
import { View } from 'react-native';
import { Btn, Card, Empty, Icons as I, Pill, Row, Txt, act, ask } from '../../ui';
import { S } from '../../core/theme';
import { adLabel, dayOf, lines as itemsText, rs, t12, time } from '../../core/format';
import { finished } from './logic';
import { removeOrders, useShop } from './store';
import { nameOf, saying } from './follow';
import { Block } from './parts';

export async function forget(ids) {
  const many = ids.length > 1;
  const yes = await ask(many ? `Delete ${ids.length} past orders?` : 'Delete this order?', `${many ? 'They leave' : 'It leaves'} this list, and the account's list on every phone. The cafe keeps its own record, and points stay.`, 'Delete');
  if (yes) await act(() => removeOrders(ids), 'Deleted from the list');
  return yes;
}
export default function Orders({ push, setTab }) {
  const { orders, pay } = useShop();
  const open = orders.filter((o) => !finished(o)); const past = orders.filter(finished);
  return (
    <>
      <Txt t="figure" accessibilityRole="header">Orders and bookings</Txt>
      {pay ? <Card pad={S.md}><Row last icon={I.QrCode} title={`Payment waiting, ${rs(pay.total)}`} sub="The cafe gets this order once it is paid." onPress={() => push('pay')} testID="pay-open" /></Card> : null}
      {!orders.length ? <Empty icon={I.Receipt} title="No orders yet" text="Orders and table bookings made here show in this list, with where they stand." action="See the menu" onAction={() => setTab('menu')} /> : null}
      {open.length ? <Card>{open.map((o, n) => <One key={o.id} o={o} last={n === open.length - 1} push={push} />)}</Card> : null}
      {past.length ? (
        <Block label="Past">
          <Card>{past.map((o, n) => <One key={o.id} o={o} last={n === past.length - 1} push={push} />)}</Card>
          <View style={{ flexDirection: 'row' }}><Btn kind="quiet" icon={I.Trash2} title={past.length === 1 ? 'Delete the past order' : `Delete all ${past.length} past orders`} onPress={() => forget(past.map((o) => o.id))} /></View>
        </Block>
      ) : null}
    </>
  );
}
function One({ o, last, push }) {
  const now = saying(o);
  const what = o.kind === 'booking' ? `${o.bs || adLabel(o.date)}, ${t12(o.time)}` : `${rs(o.total)}, ${itemsText(o.lines)}`;
  return (
    <Row last={last} icon={o.kind === 'booking' ? I.CalendarDays : o.hasWhole ? I.Cake : o.type === 'delivery' ? I.Bike : I.Receipt} title={`${nameOf(o)}, ${o.id}`} sub={`${what}\n${o.createdAt ? `${adLabel(dayOf(o.createdAt))}, ${time(o.createdAt)}` : ''}${o.chat && o.chat.unread ? `. ${o.chat.unread} new ${o.chat.unread === 1 ? 'message' : 'messages'}` : ''}`} lines={3}
      right={<View style={{ gap: S.xs, alignItems: 'flex-end' }}><Pill tone={now.tone} text={now.label} />{o.spin && o.spin.state === 'ready' ? <Pill tone="gold" icon={I.Gift} text="A spin waits" /> : null}</View>} onPress={() => push('order', { id: o.id })} testID={`order-${o.id}`} />
  );
}
