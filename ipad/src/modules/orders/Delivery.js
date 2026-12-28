// The delivery part of an order: who rides, where he is, what the owner can do for him, and the address on a map.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { useContent } from '../../core/content';
import { maps, openUrl } from '../../core/out';
import { time } from '../../core/format';
import { act, ask, Btn, Line, Pill, Section, Txt, Icons as I } from '../../ui';
import { agoSec, arrivesAt, doIt, first, isOpen, riding, seen } from './data';
import { Fact, RideLine } from './bits';
import { Call } from './Attention';
import { GiveSheet } from './RiderSheets';
import { TileMap } from './TileMap';

const HIS = { assigned: 'Has the order', picked: 'Picked it up', onway: 'On the way', delivered: 'Delivered it', returned: 'Brought it back' };
export function whereText(r) {
  const name = first(r.driver);
  if (r.seenSec === null || r.seenSec === undefined) return [`${name}'s phone has not shared his place yet`, 'soft'];
  if (r.seenSec > 300) return [`${name} was last seen ${Math.round(r.seenSec / 60)} min ago`, 'bad'];
  if (['picked', 'onway'].includes(r.step)) return [`On the road${r.km !== null && r.km !== undefined ? `, ${r.km} km from the cafe` : ''}, seen ${agoSec(r.seenSec)}`, 'ink'];
  return r.atCafe ? [`At the cafe, seen ${agoSec(r.seenSec)}`, 'ok'] : [`${r.km} km away, seen ${agoSec(r.seenSec)}`, 'ink'];
}
export function Rider({ o, st, ride }) {
  const [give, setGive] = useState(false);
  const d = o.delivery || {}; const open = isOpen(o); const name = o.driver ? first(o.driver.name) : '';
  const his = (what, body, text) => doIt(() => post(`/api/driver/orders/${encodeURIComponent(o.id)}/${what}${seen(o)}`, body), text);
  const back = async () => { if (await ask('Take the order back?', 'It is marked as not delivered, and the customer is told. This cannot be taken back.', 'Not delivered', { no: 'Go on trying' })) await his('return', {}, 'Marked as not delivered'); };
  const place = open && st ? whereText(st) : null;
  return (
    <Section title={o.driver ? o.driver.name : 'No rider yet'} right={o.driver && d.status && (o.status !== 'cancelled' || d.status === 'returned') ? <Pill text={HIS[d.status] || d.status} tone={d.status === 'returned' ? 'bad' : d.status === 'assigned' ? 'plain' : 'ok'} /> : null} testID="rider">
      {ride ? <RideLine progress={ride.progress} back={ride.back} /> : null}
      {place ? <Fact label="Where" c={place[1]}>{place[0]}</Fact> : null}
      {open && d.eta && !riding(o) ? <Fact label="At the cafe">About {time(arrivesAt(d.eta))}. He said {d.eta.min} min{d.eta.byPhone ? ` on the phone (${d.eta.byPhone.name} wrote it down)` : ''}</Fact> : null}
      {ride && !ride.back && ride.etaMin !== null && ride.etaMin !== undefined ? <Fact label="There at">{time(ride.arriveAt)}, in about {ride.etaMin} min{ride.startedAt ? `. Left at ${time(ride.startedAt)}` : ''}</Fact> : null}
      {d.km ? <Fact label="Ridden">{d.km} km there and back</Fact> : null}
      {!o.driver && open ? <Txt t="small" c="soft">Give it to a rider, so his phone rings and the customer can follow him.</Txt> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
        {open && !riding(o) ? <Btn small icon={I.Bike} title={o.driver ? 'Change the rider' : 'Give it to a rider'} onPress={() => setGive(true)} testID="give" /> : null}
        <Call phone={o.driver && o.driver.phone} name={name} />
        {st && st.where ? <Btn small icon={I.MapPin} title="Where he is" onPress={() => act(() => maps(st.where.lat, st.where.lng))} /> : null}
      </View>
      {open && riding(o) ? (
        <>
          <Line />
          <Txt t="small" c="soft">If {name} calls you, press it for him:</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
            {!d.arrivedAt ? <Btn small title="He is at the address" onPress={() => his('arrived', {}, 'The customer is told he has arrived')} testID="arrived" /> : null}
            {d.unreach ? <><Btn small title="The customer came" onPress={() => his('unreachable', { reached: true }, 'Good. The ride goes on')} testID="reached" /><Btn small kind="bad" title="Take it back to the cafe" onPress={back} testID="returned" /></> : <Btn small title="He cannot reach the customer" onPress={() => his('unreachable', {}, 'The cafe phones and the customer are told')} testID="unreachable" />}
          </View>
        </>) : null}
      <GiveSheet o={o} open={give} onClose={() => setGive(false)} />
    </Section>
  );
}
export function Place({ o, st }) {
  const web = useContent(); const a = (web.data && web.data.delivery) || {};
  const cafe = Number(a.lat) && Number(a.lng) ? { kind: 'cafe', label: 'The cafe', lat: Number(a.lat), lng: Number(a.lng) } : null;
  const pin = o.location ? { kind: 'home', label: 'The customer', lat: Number(o.location.lat), lng: Number(o.location.lng) } : null;
  const rider = isOpen(o) && st && st.where ? { kind: 'rider', label: 'The rider', lat: st.where.lat, lng: st.where.lng } : null;
  return (
    <Section title="Where to" testID="place">
      <Txt t="body" selectable>{o.address || 'No address was written. The pin shows the place.'}</Txt>
      {o.route && o.route.km ? <Txt t="small" c="soft">{o.route.km} km by road{o.route.min ? `, about ${o.route.min} min` : ''}</Txt> : null}
      {pin ? <TileMap still marks={[cafe, rider, pin].filter(Boolean)} /> : <Txt t="small" c="soft">The customer put no pin on the map.</Txt>}
      <Btn small icon={I.ExternalLink} title={pin ? 'Open in Google Maps' : 'Look for the address in Google Maps'} style={{ alignSelf: 'flex-start' }} onPress={() => act(() => (pin ? maps(pin.lat, pin.lng) : openUrl(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${o.address} Hetauda`)}`)))} />
    </Section>
  );
}
