// A cancelled order was paid: the money is back with the customer. Cash comes off the drawer, online off "Paid online", and
// the order's bill is cancelled with it, so that every page shows the same figure. Used on the order and in Money.
import React from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { refresh } from '../../core/live';
import { exact } from '../../core/format';
import { act, Btn, Sheet, Txt, Icons as I } from '../../ui';
import { again } from '../bills/data';

export function RefundSheet({ o, onClose }) {
  const give = async (way) => {
    if (await act(() => post(`/api/desk/orders/${encodeURIComponent(o.id)}/refund`, { how: 'refunded', way }), 'Written down as given back')) { again(o.billNo); refresh('/api/desk/duties'); onClose(); }
  };
  return (
    <Sheet open={Boolean(o)} onClose={onClose} title={o && o.refund ? `Give ${exact(o.refund.amount)} back` : ''}>
      {o && o.refund ? (
        <>
          <Txt c="soft">How did {o.name || 'the customer'} get the money? The app sends no money itself.{o.billNo ? ` Bill ${o.billNo} is cancelled with it.` : ''} This cannot be taken back.</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
            <Btn icon={I.Banknote} title="In cash, from the drawer" onPress={() => give('cash')} testID="refund-cash" />
            <Btn icon={I.QrCode} title="Online" label="Given back online, by Fonepay or the bank" onPress={() => give('online')} testID="refund-online" />
          </View>
          <Btn kind="quiet" title="Not yet" onPress={onClose} />
        </>) : null}
    </Sheet>
  );
}
