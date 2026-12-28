// Orders: what is open now, what is booked for later, and every day before. In landscape the chosen order stands at the right.
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { S } from '../../core/theme';
import { plural } from '../../core/format';
import { Btn, Card, Empty, Screen, Seg, Icons as I } from '../../ui';
import { useNav } from '../../nav/context';
import { isOpen, openOrders, useOrder, useOrders, useRides, useRiderStatus, who } from './data';
import { Live } from './Live';
import { Later, useLater } from './Later';
import { Past } from './Past';
import { OrderView } from './OrderView';

export default function Orders({ params, push }) {
  const { width } = useNav(); const split = width >= 880;
  const live = useOrders(); const rides = useRides(); const riders = useRiderStatus(); const later = useLater();
  const [tab, setTab] = useState(params.tab || 'live');
  const [picked, setPicked] = useState('');
  const side = useRef(null);
  useEffect(() => { if (params.tab) setTab(params.tab); }, [params.tab, params.at]);
  const open = openOrders(live.data); const fresh = open.filter((o) => o.status === 'pending').length;
  // The order shown stays when a new one comes in above it, also for some minutes after it is finished.
  const shown = useRef(''); const old = (live.data || []).find((o) => o.id === shown.current);
  const stays = old && (isOpen(old) || Date.now() - Date.parse(old.updatedAt || old.createdAt) < 10 * 60e3) ? old : open[0];
  const nowId = picked || (tab === 'live' && stays ? stays.id : '');
  shown.current = tab === 'live' ? nowId : '';
  const pick = (id) => { if (split) { setPicked(id); if (side.current) side.current.scrollTo({ y: 0, animated: false }); } else push('order', { id }); };
  const list = { live: <Live live={live} rides={rides.data} status={riders.data} on={split ? nowId : ''} pick={pick} />, later: <Later live={later} on={split ? nowId : ''} pick={pick} />, past: <Past latest={live} on={split ? nowId : ''} pick={pick} /> }[tab];
  // A new order for later belongs on that page at once, not half a minute after "Now" shows it.
  const newest = (live.data || []).filter((o) => o.schedule).map((o) => `${o.id}${o.status}`).join();
  useEffect(() => { if (later.data) later.reload(); }, [newest, tab === 'later']); // eslint-disable-line react-hooks/exhaustive-deps
  const top = <Seg options={[['live', 'Now', open.length], ['later', 'Later', later.data ? later.data.rows.length : 0], ['past', 'Past orders']]} value={tab} onChange={(t) => { setTab(t); setPicked(''); }} />;
  const page = { title: 'Orders', note: !live.data ? 'Getting the latest orders' : fresh ? `${plural(fresh, 'order')} not received yet, ${open.length} open` : open.length ? `${plural(open.length, 'order')} open, all received` : 'Nothing is waiting', live: [live, rides, riders], testID: 'orders',
    actions: <><Btn icon={I.Bike} title="Riders" onPress={() => push('riders')} testID="to-riders" /><Btn icon={I.Plus} title="New delivery" onPress={() => push('delivery')} testID="new-delivery" /></> };
  if (!split) return <Screen {...page}>{top}{list}</Screen>;
  return (
    <Screen {...page} scroll={false} head={<View style={{ paddingBottom: S.md }}>{top}</View>}>
      <View style={{ flex: 1, flexDirection: 'row', gap: S.lg }}>
        <ScrollView style={{ width: 340, flexGrow: 0 }} contentContainerStyle={{ gap: S.md, paddingBottom: S.xxxl }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" testID="orders-list">{list}</ScrollView>
        <ScrollView ref={side} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: S.xxxl }} keyboardShouldPersistTaps="handled" testID="orders-side"><Chosen id={nowId} toTop={() => side.current && side.current.scrollTo({ y: 0, animated: true })} onGone={() => { shown.current = ''; setPicked(''); }} /></ScrollView>
      </View>
    </Screen>
  );
}
function Chosen({ id, onGone, toTop }) {
  const { order } = useOrder(id);
  if (!order) return <Card><Empty icon={I.Receipt} title={id ? 'This order is not in the list any more' : 'Choose an order'} text={id ? undefined : 'Its steps, money, rider and address show here.'} /></Card>;
  return <View accessibilityLabel={who(order)}><OrderView key={order.id} named toTop={toTop} o={order} onGone={onGone} /></View>;
}
