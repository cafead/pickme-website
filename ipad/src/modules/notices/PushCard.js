// "Ring on this iPad": asks for notifications with a plain reason, and lets her choose which kinds come.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { useLive } from '../../core/live';
import { useContent } from '../../core/content';
import { t12 } from '../../core/format';
import { act, Btn, Icons as I, Row, Seg, Section, Sheet, Toggle, Txt } from '../../ui';
import { iPadSettings, look, setMute, showOne, turnOff, turnOn, usePushState } from './push';

// The same groups as in the staff app. Discount requests, cash handed to her and her own notices always come: the server
// never holds those back.
const GROUPS = [
  ['New orders', 'Also cancelled orders and "start making it now"', ['order', 'cancel', 'tab', 'start']],
  ['Riders', 'Times, late riders, customers who cannot be reached', ['delivery', 'eta', 'unreach']],
  ['Table calls', 'Bring the bill, water, call staff', ['call']],
  ['Customers\' chats', '', ['chat']],
  ['Bookings, messages and reviews', 'From the website and the customers\' app', ['booking', 'message', 'review']],
  ['Team chat', 'Private messages and messages with your name still come', ['team']],
  ['Low stock and shopping', '', ['stock', 'supply']],
  ['Cash reminders', 'Counting the drawer and the deposit', ['remind', 'cash']],
];
const EVERY = GROUPS.flatMap((g) => g[2]);

export default function PushCard({ folded }) {
  const st = usePushState();
  const [open, setOpen] = useState(false);
  useEffect(() => { look().catch(() => {}); }, []);
  if (!st.loaded) return null;
  if (st.on && st.allowed === 'yes') {
    if (folded) return <><Section gap={S.xs}><Row icon={I.Bell} tone={st.problem ? 'warn' : 'ok'} title={st.problem ? 'This iPad does not ring yet' : 'This iPad rings'} sub={st.problem || said(st.mute)} last onPress={() => setOpen(true)} /></Section><Sheet open={open} onClose={() => setOpen(false)} title="This iPad rings"><Choices st={st} /></Sheet></>;
    return <Section title={st.problem ? 'This iPad does not ring yet' : 'This iPad rings'} note={st.problem ? '' : 'Also when the app is closed'} testID="push-on"><Choices st={st} /></Section>;
  }
  return (
    <Section title="Ring on this iPad" testID="push-off">
      {st.allowed === 'never' ? <Txt t="small" c="soft">Notifications work on the iPad itself, not here.</Txt> : <>
        <Txt t="body" c="soft">With the app closed you still hear about new orders and bookings, a discount someone asks for, or cash handed to you. You choose which ones come.</Txt>
        {st.allowed === 'no' ? <>
          <Txt t="small" c="warn">The iPad does not allow it yet. Open its Settings and switch on Allow Notifications for Pick Me Owner.</Txt>
          <Btn icon={I.Settings} title="Open the iPad's Settings" onPress={() => act(iPadSettings)} style={{ alignSelf: 'flex-start' }} />
        </> : <Btn kind="main" icon={I.Bell} title="Turn on notifications" onPress={() => act(turnOn)} style={{ alignSelf: 'flex-start' }} testID="push-turn-on" />}
      </>}
    </Section>
  );
}
const levelOf = (mute) => (!mute.length ? 'all' : EVERY.every((k) => mute.includes(k)) ? 'mine' : 'some');
const said = (mute) => ({ all: 'For everything', mine: 'Only for what needs you', some: 'For the kinds you chose' }[levelOf(mute)]);

function Choices({ st }) {
  const setup = useLive('/api/desk/bill-setup', 600); const web = useContent(600);
  const level = levelOf(st.mute);
  const clock = setup.data && setup.data.autoHours !== false && web.data ? web.data.brand : null;
  return (
    <>
      {st.problem ? <View style={{ gap: S.sm }}><Txt t="small" c="warn">{st.problem}</Txt><Btn small title="Try again" onPress={() => act(turnOn)} style={{ alignSelf: 'flex-start' }} /></View> : null}
      <Seg small value={level === 'some' ? '' : level} onChange={(v) => act(() => setMute(v === 'all' ? [] : EVERY))} options={[['all', 'Everything'], ['mine', 'Only what needs me']]} />
      <View>{GROUPS.map(([title, note, kinds], i) => <Toggle key={title} title={title} note={note} value={!kinds.every((k) => st.mute.includes(k))} last={i === GROUPS.length - 1} onChange={(on) => act(() => setMute(on ? st.mute.filter((k) => !kinds.includes(k)) : [...new Set([...st.mute, ...kinds])]))} />)}</View>
      <Txt t="small" c="soft">Discount requests, cash handed to you and notices for owners always come.{clock ? ` The other kinds pause from closing at ${t12(clock.close)} until ${t12(clock.open)}.` : ''} For quiet at other times use Focus on the iPad.</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <Btn small icon={I.Bell} title="Show me one" onPress={() => act(showOne)} />
        <Btn small kind="quiet" title="Turn off on this iPad" onPress={() => act(turnOff, 'This iPad does not ring any more')} />
      </View>
    </>
  );
}
