// Where a delivery goes: saved addresses, the address in words, the pin on the map, the fee and how busy the rider is.
import React from 'react';
import { View } from 'react-native';
import { Btn, Field, Icons as I, Toggle, Txt } from '../../ui';
import { S } from '../../core/theme';
import { rs } from '../../core/format';
import { addressesOf, useShop } from './store';
import { feeFor, feeRule } from './sums';
import { Notice } from './Stage';
import { Block, Options } from './parts';

export const WAYS = [['dinein', 'At the cafe'], ['pickup', 'Pickup'], ['delivery', 'Delivery']];

export function Address({ c, f, change, pin, setPin, est, push }) {
  const places = addressesOf(useShop());
  const pinOn = (c.features || {}).mapPin !== false;
  const known = places.some((a) => a.text === f.address.trim());
  return (
    <>
      {est && est.busy ? <Notice tone="warn" text={est.text} /> : est && est.rideMin ? <Txt t="small" c="soft">About {est.rideMin} minutes on the way once the order is ready.</Txt> : null}
      <Txt t="small" c="soft">{pin ? `Delivery ${rs(feeFor(c, pin))}` : `Delivery ${feeRule(c)}`}. {(c.payment || {}).deliveryNote || 'Inside Hetauda only.'}</Txt>
      {places.length ? <Block label="Saved addresses"><Options list={places.map((a, n) => ({ id: a.id, title: a.label || `Address ${n + 1}`, sub: a.text.length > 34 ? `${a.text.slice(0, 34)}\u2026` : a.text }))} value={(places.find((a) => a.text === f.address.trim()) || {}).id} onChange={(id) => { const a = places.find((x) => x.id === id); change({ address: a.text }); setPin(a.lat ? { lat: a.lat, lng: a.lng } : null); }} /></Block> : null}
      <Field label={pinOn ? 'Address, or pin it on the map' : 'Address'} value={f.address} onChangeText={(address) => change({ address })} multiline maxLength={300} placeholder="Tole, landmark, ward" testID="address" />
      {pinOn ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.sm }}>
          <Btn icon={I.MapPin} title={pin ? 'Move the pin' : 'Pin it on the map'} onPress={() => push('map', { for: 'checkout', ...(pin ? { lat: pin.lat, lng: pin.lng } : {}) })} testID="pin" />
          {pin ? <><Txt t="small" c="ok">Pinned{pin.km ? `, ${pin.km} km${pin.road ? ' by road' : ''} from the cafe` : ''}</Txt><Btn small kind="quiet" title="Take it off" onPress={() => setPin(null)} /></> : null}
        </View>
      ) : null}
      {f.address.trim().length >= 5 && !known && places.length < 10 ? <Toggle title="Save this address for next time" value={f.keep} onChange={(keep) => change({ keep })} last /> : null}
    </>
  );
}
