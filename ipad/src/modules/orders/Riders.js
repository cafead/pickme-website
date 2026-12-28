// Riders: is delivery open, who rides, who is on the road, whose cash is still outside, and what each one has done.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { useLive } from '../../core/live';
import { saveContent, useContent } from '../../core/content';
import { ago, plural, rs } from '../../core/format';
import { act, ask, Btn, Bones, Chips, Columns, Line, Load, Pill, Row, Screen, Section, Toggle, Txt, Icons as I } from '../../ui';
import { useNav } from '../../nav/context';
import { CALM, doIt, first, useOrders, useRiders, useRides, useRiderStatus, who } from './data';
import { RideLine } from './bits';
import { whereText } from './Delivery';
import { Call } from './Attention';
import { Record } from './Record';
import { NoRider } from './NoRider';

const STATE = '/api/driver/state';
export default function Riders({ back, push }) {
  const { go } = useNav();
  const riders = useRiders(); const state = useLive(STATE, CALM); const web = useContent();
  const orders = useOrders(); const rides = useRides(); const status = useRiderStatus();
  const s = state.data || { drivers: [] }; const area = (web.data && web.data.delivery) || {};
  const onLeave = (id) => ((s.drivers || []).find((d) => d.id === id) || {}).leave;
  const setLeave = (r, on) => doIt(() => post('/api/driver/leave', { driverId: r.id, on }), on ? `${first(r.name)} is on leave` : `${first(r.name)} is back`, STATE, '/api/content');
  const setOpen = async (on) => {
    if (!on && !(await ask('Switch delivery off?', 'Guests cannot order a delivery until you switch it on again. Orders already taken go on.', 'Switch it off'))) return;
    await doIt(() => saveContent((c) => { c.delivery = { ...c.delivery, on }; }, on ? 'Delivery on' : 'Delivery off'), on ? 'Delivery is on' : 'Delivery is off', STATE);
  };
  const wait = String([1, 2, 3].includes(Number(area.noAnswerMin)) ? area.noAnswerMin : 1);
  return (
    <Screen title="Riders" note={s.deliveryOff ? 'Guests cannot order a delivery now' : 'Delivery is open'} back={back} live={[riders, state]} testID="riders"
      actions={<Btn icon={I.Users} title="Rider logins" onPress={() => go('team')} />}>
      <Columns left={<View style={{ gap: S.lg }}>
        <Section title="Delivery">
          <Toggle title="Guests can order a delivery" note={!web.data ? 'Getting the setting' : area.on === false ? 'Off. The website and the app offer pickup only.' : s.deliveryOff === 'leave' ? 'On, but every rider is on leave, so guests cannot order one now.' : 'On, on the website and in the app.'} value={Boolean(web.data) && area.on !== false} disabled={!web.data} onChange={setOpen} last testID="delivery-on" />
          <Line />
          <Txt t="small" c="soft">The cafe phones ring when a rider does not answer within</Txt>
          <Chips options={[['1', '1 minute'], ['2', '2 minutes'], ['3', '3 minutes']]} value={wait} onChange={(v) => act(() => saveContent((c) => { c.delivery = { ...c.delivery, noAnswerMin: v }; }, 'Waiting time for the rider'), 'Saved')} />
        </Section>
        <Section title="The riders" testID="rider-list">
          <Load of={riders} rows={2} empty={(d) => (d.length ? null : <NoRider go={go} />)}>{(list) => <View style={{ gap: S.md }}>{list.map((r, i) => (
            <View key={r.id} style={{ gap: S.sm }}>
              {i ? <Line /> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                <View style={{ flex: 1 }}><Txt t="strong">{r.name}</Txt><Txt t="small" c="soft">{r.online ? 'His phone is on' : r.lastSeen ? `Last seen ${ago(r.lastSeen)}` : 'His phone has not shared a place yet'}</Txt></View>
                {onLeave(r.id) ? <Pill text="On leave" tone="warn" /> : <Pill text={r.busy ? `${plural(r.busy, 'order')} on hand` : 'Free'} tone={r.busy ? 'blue' : 'ok'} />}
              </View>
              <Toggle title="Working" note={onLeave(r.id) ? 'New deliveries do not go to him' : 'New deliveries ring on his phone'} value={!onLeave(r.id)} onChange={(v) => setLeave(r, !v)} last testID={`working-${r.id}`} />
              <View style={{ flexDirection: 'row' }}><Call phone={r.phone} name={first(r.name)} /></View>
            </View>))}</View>}</Load>
        </Section>
      </View>} right={<View style={{ gap: S.lg }}>
        <Road orders={orders} rides={rides.data} status={status.data} open={(id) => push('order', { id })} />
        <Cash />
      </View>} />
      <Record riders={riders.data || []} />
    </Screen>
  );
}
function Road({ orders, rides, status, open }) {
  if (!orders.data) return <Section title="Deliveries now"><Bones rows={2} /></Section>;
  const st = status || {}; const all = rides || {};
  const mine = orders.data.filter((o) => st[o.id]); const home = Object.entries(all).filter(([, r]) => r.back);
  return (
    <Section title="Deliveries now" testID="road">
      {mine.map((o, i) => { const [text, tone] = whereText(st[o.id]); const ride = all[o.id]; return (
        <View key={o.id} style={{ gap: S.xs }}>
          {i ? <Line /> : null}
          <Row icon={I.Bike} title={`${first(st[o.id].driver)} for ${who(o)}`} sub={[o.address, text].filter(Boolean).join('. ')} tone={tone === 'bad' ? 'bad' : undefined} lines={3} last onPress={() => open(o.id)} right={ride && ride.etaMin !== null && ride.etaMin !== undefined ? <Txt t="small" c="ok" style={{ fontWeight: '600' }}>{ride.etaMin} min</Txt> : null} />
          {ride ? <RideLine progress={ride.progress} /> : null}
        </View>); })}
      {home.map(([id, r]) => <View key={id} style={{ gap: S.xs }}><Txt t="small" c="soft">{first(r.driver)} is coming back to the cafe</Txt><RideLine progress={r.progress} back /></View>)}
      {!mine.length && !home.length ? <Txt t="small" c="soft">No rider has a delivery now.</Txt> : null}
    </Section>
  );
}
// Money taken at the door belongs in the drawer: one order at a time, or everything one rider hands over together.
function Cash() {
  const cash = useLive('/api/desk/driver-cash', CALM);
  // Only the orders she sees here: cash that came in a moment ago stays in the list. The sum she reads is what the cafe really took.
  const take = (rows, text) => doIt(() => post('/api/desk/driver-cash/received', { ids: rows.map((r) => r.id) }), (r) => text(rs(r.total)), '/api/desk/cash');
  return (
    <Section title="Cash with the riders" testID="rider-cash">
      <Load of={cash} rows={2}>{(d) => {
        if (!d.rows.length) return <Txt t="small" c="soft">No cash is outside. Everything is handed over.</Txt>;
        const people = [...new Set(d.rows.map((r) => r.driverId))];
        return <View style={{ gap: S.lg }}>{people.map((id) => { const rows = d.rows.filter((r) => r.driverId === id); const sum = rows.reduce((n, r) => n + Number(r.total || 0), 0); const name = first(rows[0].driver); return (
          <View key={id} style={{ gap: S.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: S.md }}><View style={{ flex: 1 }}><Txt t="small" c="soft">{rows[0].driver}</Txt><Txt t="figure">{rs(sum)}</Txt></View>
              {rows.length > 1 ? <Btn small icon={I.Banknote} title={`All ${rows.length} from ${name}`} onPress={() => take(rows, (all) => `${all} from ${name} is in the drawer`)} testID={`cash-all-${id}`} /> : null}</View>
            {rows.map((r, i) => <Row key={r.id} title={r.name || r.id} sub={`${r.id}, ${ago(r.at)}`} value={rs(r.total)} last={i === rows.length - 1} right={<Btn small title="Received" label={`${rs(r.total)} for ${r.name || r.id} received`} onPress={() => take([r], (all) => `${all} is in the drawer`)} testID={`cash-${r.id}`} />} />)}
          </View>); })}</View>;
      }}</Load>
    </Section>
  );
}
