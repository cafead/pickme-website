// One person: who it is, how to reach them, and what can be done with their login. Used as a page and beside the list.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { del, patch, post } from '../../core/api';
import { refresh, useLive } from '../../core/live';
import { useSession } from '../../core/session';
import { adLabel, ago, dayOf, plural, time } from '../../core/format';
import { call, whatsapp } from '../../core/out';
import { useNav } from '../../nav/context';
import { act, ask, Btn, Empty, Icons as I, Load, Pic, Pill, Row, Screen, Section, Toggle, Txt } from '../../ui';
import { NOW, OWNERS, RIDERS, ROLE, STAFF, VERSIONS, standing, usePeople } from './data';
import { isOpen, LIVE, riding } from '../orders/data';
import { LinkSheet, NameSheet, PasswordSheet, PhoneSheet } from './sheets';

const when = (iso) => (iso ? `${adLabel(dayOf(iso))}, ${time(iso)}` : 'Never');
const all = () => refresh(STAFF, OWNERS, NOW, RIDERS);

export default function Person({ params, push, back }) {
  const people = usePeople();
  const p = people.find(params.id);
  return (
    <Screen narrow title={p ? p.name : 'Person'} note={p ? ROLE[p.role] : ''} back={back} live={people.lives} testID="person">
      <Load of={people.staff} rows={4}>{() => (p ? <PersonCards p={p} push={push} gone={back} /> : <Empty icon={I.User} title="This login is no longer there" text="It was removed. The bills and orders of this person stay." action="Back to the team" onAction={back} />)}</Load>
    </Screen>
  );
}

export function PersonCards({ p, push, gone }) {
  return p.role === 'owner' ? <Owner key={p.id} p={p} push={push} gone={gone} /> : <Member key={p.id} p={p} push={push} gone={gone} />;
}

function Head({ p, children }) {
  const [words, tone] = standing(p);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
      <Pic uri={p.photo} size={68} round icon={p.role === 'driver' ? I.Bike : p.role === 'owner' ? I.ShieldCheck : I.User} />
      <View style={{ flex: 1, gap: S.xs }}>
        <Txt t="figure" accessibilityRole="header">{p.name}</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Pill text={ROLE[p.role]} tone="gold" /><Pill text={words} tone={tone} />{children}</View>
      </View>
    </View>
  );
}

/* ---------- counter staff and riders ---------- */
function Member({ p, push, gone }) {
  const { go } = useNav();
  const [sheet, setSheet] = useState('');
  const url = `${STAFF}/${p.id}`;
  const rider = p.role === 'driver';
  const n = p.now;
  const phones = ((useLive(VERSIONS, 300).data || {}).phones || []).filter((x) => x.id === p.id);
  const change = (body, said) => act(() => patch(url, body).then(all), said);
  // A rider's open deliveries go with him: those still at the cafe are taken back first, so they wait for another rider and
  // nobody thinks he has them. One on the road stays with him and is finished from the order's page.
  const orders = useLive(rider ? LIVE : null, 15);
  const his = (orders.data || []).filter((o) => isOpen(o) && o.driver && o.driver.id === p.id); const road = his.filter(riding); const held = his.filter((o) => !riding(o));
  const open = his.length ? [` ${p.name} still has ${plural(his.length, 'delivery', 'deliveries')} open.`,
    held.length ? (road.length ? ` ${held.length} at the cafe ${held.length === 1 ? 'is' : 'are'} taken back and wait${held.length === 1 ? 's' : ''} for another rider.` : ` ${held.length === 1 ? 'It is' : 'They are'} taken back and wait${held.length === 1 ? 's' : ''} for another rider.`) : '',
    road.length ? ` ${road.length} on the road ${road.length === 1 ? 'stays' : 'stay'} with him: press "It is delivered" on the order when he tells you.` : ''].join('') : '';
  const letGo = async () => { for (const o of held) await post(`${LIVE}/${encodeURIComponent(o.id)}/driver`, { driverId: '' }); if (held.length) refresh(LIVE, '/api/desk/rider-status', '/api/desk/drivers'); };
  const role = async () => {
    const to = rider ? 'staff' : 'driver';
    if (await ask(`Make ${p.name} ${rider ? 'counter staff' : 'a rider'}?`, `${rider ? 'The counter, orders and bills open for this login, deliveries no longer.' : 'This login then sees only its deliveries, not the counter or the bills.'} The phone is signed out and must sign in again.${open}`, rider ? 'Make counter staff' : 'Make a rider', { bad: false, no: 'Leave it' })) await act(async () => { await letGo(); await patch(url, { role: to }); await all(); }, 'Changed');
  };
  const onOff = async (on) => { if (on || await ask(`Switch off ${p.name}'s login?`, `Every phone with this login is signed out at once. You can switch it on again at any time.${open}`, 'Switch it off', { no: 'Leave it on' })) await act(async () => { if (!on) await letGo(); await patch(url, { active: on }); await all(); }, on ? 'Switched on' : 'Switched off'); };
  const remove = async () => { if (await ask(`Remove ${p.name}?`, `The login is gone for good and the phone is signed out. What this person did stays in the bills and the log.${open}`, 'Remove the login')) { const r = await act(async () => { await letGo(); await del(url); await all(); }, 'Removed'); if (r && gone) gone(); } };
  return (
    <>
      <Section testID="member">
        <Head p={p}>{n && n.canRing ? <Pill text={n.working ? 'On duty' : 'Off duty'} tone={n.working ? 'ok' : 'plain'} icon={I.Bell} /> : null}</Head>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          {p.phone ? <><Btn icon={I.Phone} title="Call" onPress={() => act(() => call(p.phone))} /><Btn icon={I.MessageCircle} title="WhatsApp" onPress={() => act(() => whatsapp(p.phone))} /></> : null}
          <Btn icon={I.MessageSquarePlus} title="Private message" onPress={() => go('chats', 'main', { room: `dm:${p.id}` })} />
        </View>
        <View>
          <Row title="Phone number" sub={p.phone || 'None saved yet'} right={<Btn small title={p.phone ? 'Change' : 'Add'} label={p.phone ? 'Change the phone number' : 'Add a phone number'} onPress={() => setSheet('phone')} testID="edit-phone" />} />
          <Row title="Login ID" value={p.username} />
          <Row title="Last signed in" value={when(p.lastLoginAt)} />
          <Row title="App" value={phones.length ? phones.map((x) => `${x.version} on ${x.phone || (x.platform === 'ios' ? 'an iPhone' : 'an Android phone')}`).join(', ') : n && n.app ? n.app : 'Not seen on a phone yet'} last={!n || !n.lastRing} />
          {n && n.lastRing ? <Row title="Last ring" sub={n.lastRing.ok ? '' : n.lastRing.err} value={`${ago(n.lastRing.at)}, ${n.lastRing.ok ? 'sent' : 'not sent'}`} last /> : null}
        </View>
      </Section>
      {rider ? <Riding p={p} push={push} /> : null}
      <Section title="The login" gap={S.xs}>
        <Toggle title="May sign in" note={p.active ? 'Switch it off when someone stops working here' : 'Switched off: this person cannot open the app'} value={p.active} onChange={onOff} />
        <Row title="Password" sub="Forgotten? Give a new one. The phone is signed out." right={<Btn small title="New password" onPress={() => setSheet('password')} testID="new-password" />} />
        <Row title="Work" sub={rider ? 'Sees only deliveries' : 'Sees the counter, orders and bills'} right={<Btn small title={rider ? 'Make counter staff' : 'Make a rider'} onPress={role} testID="change-role" />} last />
        <Btn kind="bad" icon={I.Trash2} title="Remove the login" onPress={remove} style={{ alignSelf: 'flex-start', marginTop: S.sm }} testID="remove" />
      </Section>
      <PhoneSheet open={sheet === 'phone'} p={p} onClose={() => setSheet('')} save={(phone) => change({ phone }, 'Saved')} />
      <PasswordSheet open={sheet === 'password'} p={p} least={6} onClose={() => setSheet('')} save={(password) => patch(url, { password }).then(all)} />
    </>
  );
}
function Riding({ p, push }) {
  const live = useLive(RIDERS, 30);
  const d = live.data && live.data.drivers.find((x) => x.id === p.id);
  const flip = (works) => { const on = !works; return act(async () => { await post('/api/driver/leave', { driverId: p.id, on }); await refresh(RIDERS); }, on ? `${p.name} is on leave` : `${p.name} is back`); };
  return (
    <Section title="Riding" gap={S.xs}>
      <Toggle title="Working" note={live.data && live.data.deliveryOff ? `Delivery is off now: ${live.data.deliveryOff.replace(/\.$/, '')}` : d && d.leave ? 'New deliveries do not go to him' : 'New deliveries ring on his phone'} value={d ? !d.leave : false} disabled={!d} onChange={flip} />
      <Row icon={I.Bike} title="Rider record" sub="Deliveries, kilometres and cash, day by day" onPress={() => push('record', { id: p.id })} last testID="record" />
    </Section>
  );
}

/* ---------- owners ---------- */
function Owner({ p, push, gone }) {
  const me = useSession();
  const [sheet, setSheet] = useState('');
  const [link, setLink] = useState('');
  const url = `${OWNERS}/${p.id}`;
  const change = (body, said) => act(() => patch(url, body).then(all), said);
  if (p.main) {
    return (
      <Section testID="owner-main">
        <Head p={p} />
        <Txt t="body" c="soft">This is the cafe's first owner login. It needs only its password and cannot be switched off or removed.</Txt>
        <View><Row title="Last seen" value={p.now && p.now.lastSeen ? ago(p.now.lastSeen) : 'Not known yet'} last /></View>
        {me.second ? null : <Btn icon={I.Lock} title="Your password and safety" onPress={() => push('security')} style={{ alignSelf: 'flex-start' }} />}
      </Section>
    );
  }
  const makeLink = async () => { const r = await act(() => post(`${url}/setup-link`)); if (r && r.setupLink) { setLink(r.setupLink); all(); } };
  const onOff = async (on) => { if (on || await ask(`Switch off ${p.name}'s owner login?`, 'Every phone, iPad and browser with this login is signed out at once.', 'Switch it off', { no: 'Leave it on' })) await change({ active: on }, on ? 'Switched on' : 'Switched off'); };
  const remove = async () => { if (await ask(`Remove ${p.name}'s owner login?`, 'It is gone for good. What this owner did stays in the log.', 'Remove the login')) { const r = await act(() => del(url).then(all), 'Removed'); if (r && gone) gone(); } };
  return (
    <>
      <Section testID="owner">
        <Head p={p} />
        <View>
          <Row title="Name" sub={p.name} right={<Btn small title="Change" label="Change the name" onPress={() => setSheet('name')} testID="edit-name" />} />
          <Row title="Login ID" value={p.username} />
          <Row title="Last signed in" value={when(p.lastLoginAt)} last />
        </View>
      </Section>
      <Section title="The login" gap={S.xs}>
        <Toggle title="May sign in" note="An owner login sees all the money and can change everything" value={p.active} onChange={onOff} />
        <Row title="Password link" lines={3} sub={p.setupUntil ? `A link is out and works until ${when(p.setupUntil)}. A new one stops it.` : 'Send a link, and only this owner knows the password'} right={<Btn small icon={I.Link} title={p.setupUntil ? 'New link' : 'Make a link'} onPress={makeLink} testID="make-link" />} />
        <Row title="Password" sub="Or type a new one here and tell it yourself" right={<Btn small title="New password" onPress={() => setSheet('password')} testID="new-password" />} last />
        <Btn kind="bad" icon={I.Trash2} title="Remove the login" onPress={remove} style={{ alignSelf: 'flex-start', marginTop: S.sm }} testID="remove" />
      </Section>
      <NameSheet open={sheet === 'name'} p={p} onClose={() => setSheet('')} save={(name) => change({ name }, 'Saved')} />
      <PasswordSheet open={sheet === 'password'} p={p} least={6} onClose={() => setSheet('')} save={(password) => patch(url, { password }).then(all)} />
      <LinkSheet link={link} name={p.name} onClose={() => setLink('')} />
    </>
  );
}
