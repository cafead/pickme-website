// How the customer pays: at the cafe or the door, with Fonepay's own QR, or with the cafe's printed QR.
import React from 'react';
import { View } from 'react-native';
import { Field, Txt } from '../../ui';
import { S } from '../../core/theme';
import { rs } from '../../core/format';
import { site } from './Stage';
import { Block, Options, Photo } from './parts';

const NAMES = { esewa: 'eSewa', fonepay: 'Fonepay' };
export function PayWays({ c, type, door, fonepay, method, f, change, total }) {
  const pay = c.payment || {};
  // The printed QR of Fonepay is not offered next to Fonepay's own QR with the amount.
  const printed = ['esewa', 'fonepay'].filter((k) => pay[k] && pay[k].enabled !== false && pay[k].qr && !(k === 'fonepay' && fonepay));
  const list = [
    door ? { id: 'cod', title: 'Pay on delivery', sub: 'Cash or QR to the rider' } : { id: 'later', title: type === 'pickup' ? 'Pay at pickup' : 'Pay later', sub: type === 'delivery' ? 'On delivery' : type === 'pickup' ? 'Cash or QR' : 'At the counter' },
    ...(fonepay ? [{ id: 'fonepayapi', title: 'Fonepay', sub: 'QR with the amount', testID: 'pay-fonepay' }] : []),
    ...printed.map((k) => ({ id: k, title: pay[k].name || NAMES[k], sub: 'Scan the QR' })),
  ];
  const one = pay[method] || {};
  return (
    <>
      <Block label="Payment" right={site('payment', 'the ways to pay')}><Options list={list} value={method} onChange={(v) => change({ method: v })} /></Block>
      {method === 'cod' ? <Block label="Should the rider bring change?"><Options list={[[0, 'No'], [500, 'For Rs 500'], [1000, 'For Rs 1,000']].map(([id, title]) => ({ id, title }))} value={f.change} onChange={(v) => change({ change: v })} /></Block> : null}
      {method === 'fonepayapi' ? <Txt t="small" c="soft">Next comes a Fonepay QR with the amount in it. The cafe gets the order as soon as Fonepay confirms the payment.</Txt> : null}
      {['esewa', 'fonepay'].includes(method) ? (
        <View style={{ gap: S.sm, alignItems: 'center' }}>
          <Photo uri={one.qr} px={480} style={{ width: 240, height: 300 }} />
          {one.account ? <Txt t="small" c="soft">{one.account}</Txt> : null}
          <Txt t="small" style={{ alignSelf: 'stretch' }}>Scan this QR with the phone that pays, pay {rs(total)}, then place the order. The cafe calls to confirm the payment.</Txt>
          <View style={{ alignSelf: 'stretch' }}><Field label="Transaction code (optional)" value={f.txn} onChangeText={(txn) => change({ txn })} maxLength={60} autoCapitalize="characters" /></View>
        </View>
      ) : null}
    </>
  );
}
