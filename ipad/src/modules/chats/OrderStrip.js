// On top of a chat about an order: what was ordered, where it is, and the way to it.
import React from 'react';
import { View } from 'react-native';
import { Btn, Pill, Txt, Icons as I } from '../../ui';
import { S, useC } from '../../core/theme';
import { lines, rs } from '../../core/format';
import { useLive } from '../../core/live';
import { useNav } from '../../nav/context';

export const STATUS = { pending: ['Placed', 'bad'], acknowledged: ['Received', 'gold'], preparing: ['Preparing', 'gold'], ready: ['Ready', 'blue'], done: ['Done', 'ok'], cancelled: ['Cancelled', 'plain'] };
export const TYPE = { delivery: 'Delivery', pickup: 'Pickup', dinein: 'At the cafe' };
export default function OrderStrip({ id }) {
  const C = useC(); const { go } = useNav();
  const o = (useLive('/api/desk/orders', 15).data || []).find((v) => v.id === id);
  const [word, tone] = (o && STATUS[o.status]) || ['', 'plain'];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingLeft: S.lg, paddingRight: S.sm, paddingVertical: S.xs, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.line }}>
      <I.ShoppingBasket size={20} color={C.goldText} strokeWidth={1.9} />
      <View style={{ flex: 1, gap: S.xxs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>{word ? <Pill text={word} tone={tone} /> : null}<Txt t="small" numberOfLines={1} style={{ fontWeight: '600', flexShrink: 1 }}>{o ? `${TYPE[o.type] || 'Order'} · ${rs(o.total)} · ${o.paid ? 'paid' : 'not paid'}` : `Order ${id}`}</Txt></View>
        {o ? <Txt t="small" c="soft" numberOfLines={1}>{lines(o.lines)}</Txt> : null}
      </View>
      <Btn small kind="quiet" title="Open the order" onPress={() => go('orders', 'order', { id })} testID="open-order" />
    </View>
  );
}
