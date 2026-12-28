import React, { useRef } from 'react';
import { exact as rs } from '../../core/format';
import { Bones, Card, Empty, Screen, Icons as I } from '../../ui';
import { useNav } from '../../nav/context';
import { useOrder, who } from './data';
import { OrderView } from './OrderView';

// go('orders', 'order', { id }) from anywhere in the app. An order of any age is found by the day in its number.
export default function OrderPage({ params, back }) {
  const { order: o, live, looking } = useOrder(params.id);
  const { go } = useNav(); const page = useRef(null);
  return (
    <Screen title={o ? who(o) : 'Order'} note={o ? `${rs(o.total)}, ${o.id}` : params.id} back={back} live={live} scrollRef={page} testID="order-page">
      {o ? <OrderView toTop={() => page.current && page.current.scrollTo({ y: 0, animated: true })} o={o} onGone={back} /> : looking ? <Card><Bones rows={5} /></Card> : live.error && !live.data ? <Card><Empty icon={I.WifiOff} title="The order could not be loaded" text={live.error} action="Try again" onAction={live.reload} /></Card> : <Card><Empty icon={I.Receipt} title="This order is not in the list" text="It may have been deleted. Deleted orders are kept in the bin, in Backups and history." action="Look in the bin" onAction={() => go('safety', 'bin')} /></Card>}
    </Screen>
  );
}
