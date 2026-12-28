// A delivery taken by phone or WhatsApp: where it goes, what the ride costs, and who takes the money.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { Btn, Chips, Field, Icons as I, Seg, Txt } from '../../ui';
import { cash, fees } from './rules';
import { change } from './store';

export default function DeliveryBox({ b, shop, act }) {
  const F = fees(shop.content);
  const fee = Number(b.fee) || 0;
  const [other, setOther] = useState(fee > 0 && fee !== F.near && fee !== F.far);
  const at = other ? 'other' : fee === F.near ? 'near' : fee === F.far ? 'far' : 'none';
  const pick = (v) => { setOther(v === 'other'); if (v !== 'other') change({ fee: v === 'near' ? F.near : v === 'far' ? F.far : 0, feeTyped: v === 'none' }); };
  return (
    <View style={{ gap: S.md }}>
      <Field label="Address" value={b.address} onChangeText={(v) => change({ address: v })} placeholder="Tole, landmark, ward" maxLength={200} testID="address" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.sm }}>
        <Btn small icon={I.MapPin} title={b.loc ? `Pinned, ${b.km} km` : 'Find it on the map'} onPress={act.pin} testID="pin" />
        {b.loc ? <Btn small kind="quiet" title="Remove the pin" onPress={() => change({ loc: null, km: null })} /> : null}
      </View>
      <View style={{ gap: S.sm }}>
        <Txt t="small" c="soft" style={{ fontWeight: '600' }}>Delivery fee</Txt>
        <Chips value={at} onChange={pick} options={[['near', `${cash(F.near)}, up to ${F.km} km`], ['far', `${cash(F.far)}, further`], ['other', 'Another amount'], ['none', 'Free']]} />
        {other ? <Field value={b.feeTyped && fee ? String(b.fee) : ''} label="Fee in rupees" onChangeText={(v) => change({ fee: Math.min(5000, Number(v.replace(/[^\d.]/g, '')) || 0), feeTyped: true })} keyboardType="number-pad" placeholder="0 to 5,000" testID="fee" /> : null}
      </View>
      <View style={{ gap: S.sm }}>
        <Txt t="small" c="soft" style={{ fontWeight: '600' }}>Payment</Txt>
        <Seg small value={b.payBefore ? 'paid' : 'door'} onChange={(v) => change({ payBefore: v === 'paid' })} options={[['door', 'Pays the rider'], ['paid', 'Paid already']]} />
      </View>
    </View>
  );
}
