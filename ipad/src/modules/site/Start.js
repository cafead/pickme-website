// The first page: the switches she uses at once, what is showing now, and the days that are coming.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { addDays, today } from '../../core/format';
import { S } from '../../core/theme';
import { act, ask, Btn, Chips, Columns, Field, Pill, Rise, Row, Section, Sheet, Toggle, Txt, Icons as I } from '../../ui';
import { makeEvent } from './Calendar';
import { closedNow, closedText } from './closed';
import { looksNow, turn } from './christmas';
import { DateBox, longDay } from './Dates';
import { saveNow } from './draft';
import { eventState, inDays, reminders, spanText, stateOf } from './events';
import { setAt } from './path';

// Saved the moment it is pressed. Shows her choice while it is being sent, and goes back when it did not arrive.
function Quick({ title, note, value, change, said, last }) {
  const [now, setNow] = useState(null);
  const flip = async (on) => { setNow(on); const [name, words] = said(on); await act(() => saveNow((c) => change(c, on), `iPad: ${name}`), words); setNow(null); };
  return <Toggle title={title} note={note} value={now === null ? value : now} disabled={now !== null} onChange={flip} last={last} />;
}
const way = (k, name) => ({ value: (c) => c.ordering[k] !== false, change: (c, on) => setAt(c, `ordering.${k}`, on), said: (on) => [`${name} ${on ? 'on' : 'off'}`, `${name} is ${on ? 'on' : 'off'}`] });
const WAYS = [['delivery', 'Delivery'], ['pickup', 'Pickup'], ['dinein', 'Orders at the cafe']];

function CloseSheet({ c, open, onClose }) {
  const [until, setUntil] = useState(today());
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [later, setLater] = useState(true);
  const [busy, setBusy] = useState(false);
  const say = (d) => `Sorry, the cafe is closed ${d === today() ? 'today' : `until ${longDay(d)}`}. ${d === today() ? 'We will be back tomorrow.' : 'See you after that.'}`;
  const pickDay = (d) => { if (text === say(until)) setText(say(d)); if (title === (until === today() ? 'We are closed today' : 'We are closed')) setTitle(d === today() ? 'We are closed today' : 'We are closed'); setUntil(d); };
  useEffect(() => { if (open) { setUntil(today()); setTitle('We are closed today'); setText(say(today())); setLater(c.closure.allowLater !== false); } }, [open]);
  const go = async () => {
    setBusy(true);
    const ok = await act(() => saveNow((x) => ({ ...x, closure: { ...x.closure, on: true, until, title: title.trim() || 'We are closed today', text: text.trim(), allowLater: later } }), 'iPad: closed notice on'), 'The website says closed now');
    setBusy(false);
    if (ok) onClose();
  };
  const quick = [[today(), 'Only today'], [addDays(today(), 1), 'Until tomorrow'], [addDays(today(), 2), 'Three days']];
  return (
    <Sheet open={open} onClose={onClose} title="Close the cafe" action="Say closed" onAction={go} busy={busy}>
      <Txt c="soft">A bar shows on every page at once. Orders and bookings for these days are refused. It ends by itself.</Txt>
      <Chips options={quick} value={until} onChange={pickDay} />
      <DateBox label="Last closed day" value={until} min={today()} onChange={pickDay} testID="close-until" />
      <Field label="Heading" value={title} onChangeText={setTitle} />
      <Field label="Message" value={text} onChangeText={setText} multiline />
      <Toggle title="Still take orders and bookings for later days" value={later} onChange={setLater} last />
    </Sheet>
  );
}
function Coming({ c, open }) {
  const [away, setAway] = useState(null);
  useEffect(() => { AsyncStorage.getItem('site-away').then((t) => setAway(t ? JSON.parse(t) : [])).catch(() => setAway([])); }, []);
  const hide = (key) => { const l = [...away, key].slice(-100); setAway(l); AsyncStorage.setItem('site-away', JSON.stringify(l)).catch(() => {}); };
  const list = away ? reminders(c, away).slice(0, 4) : [];
  if (!list.length) return null;
  return (
    <Section title="Days that sell cakes" note="Make an event in time, about a week before.">
      {list.map(({ t, d, left, key }, i) => (
        <View key={key} style={{ gap: S.sm, paddingBottom: i < list.length - 1 ? S.md : 0 }}>
          <Row icon={I.CalendarPlus} title={t.name} sub={`${longDay(d)}, ${inDays(left)}`} last style={{ paddingVertical: 0 }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Btn small title="Make the event" label={`Make the ${t.name} event`} onPress={() => open('events', makeEvent(t, d))} /><Btn small kind="quiet" title="Not this time" label={`Not this time: ${t.name}`} onPress={() => hide(key)} /></View>
        </View>
      ))}
    </Section>
  );
}
export default function Start({ base: c, draft, open }) {
  const [closing, setClosing] = useState(false);
  const shut = closedNow(c.closure);
  const reopen = async () => { if (await ask('Take the closed notice away?', 'Customers can order again at once.', 'Open again', { bad: false, no: 'Stay closed' })) await act(() => saveNow((x) => setAt(x, 'closure.on', false), 'iPad: closed notice off'), 'The website is open as usual'); };
  const live = [
    ...c.events.items.filter((e) => eventState(e).key === 'showing').map((e) => ({ key: e.id, icon: I.CalendarDays, title: e.title, sub: spanText(e.start, e.days), text: eventState(e).text, go: () => open('events', [{ k: 'events.items', s: `@${e.id}` }]) })),
    ...c.moments.albums.filter((a) => stateOf(a.date, a.days).key === 'showing').map((a) => ({ key: a.id, icon: I.Users, title: a.title, sub: `${a.photos.length} photos`, text: stateOf(a.date, a.days).text, go: () => open('moments', [{ k: 'moments.albums', s: `@${a.id}` }]) })),
  ];
  return (
    <>
      <Columns at={620} share={1} left={(
        <>
          <Rise><Section title="Today">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, flexWrap: 'wrap' }}>
              <Pill text={closedText(c.closure)} tone={shut ? 'bad' : 'ok'} />
              <View style={{ flex: 1 }} />
              {shut ? <Btn small title="Open again" onPress={reopen} testID="open-again" /> : <Btn small icon={I.Lock} title="Close the cafe" onPress={() => setClosing(true)} testID="close-today" />}
            </View>
            {shut ? <Txt t="small" c="soft">{c.closure.text}</Txt> : null}
          </Section></Rise>
          <Rise n={1}><Section title="Ways to order" note="Saved at once">
            <View>
              <Quick title="Delivery" note={draft.flags.deliveryOff && c.delivery.on !== false && c.ordering.delivery !== false ? 'Off for now: the rider is on leave' : 'Customers can ask for delivery'} value={c.delivery.on !== false && c.ordering.delivery !== false} said={way('delivery', 'Delivery').said}
                change={(x, on) => (on ? setAt(setAt(x, 'delivery.on', true), 'ordering.delivery', true) : setAt(x, 'delivery.on', false))} />
              {WAYS.slice(1).map(([k, name], i) => { const w = way(k, name); return <Quick key={k} title={name} value={w.value(c)} change={w.change} said={w.said} last={i === 1} />; })}
            </View>
          </Section></Rise>
        </>
      )} right={(
        <>
          <Rise n={1}><Section title="Christmas look" note="Website and customers' app" action="Its settings" onAction={() => open('christmas', [])}>
            <Quick title="Show it" note={looksNow(c.christmas)} value={c.christmas.on} change={(x, on) => ({ ...x, christmas: turn(x.christmas, on) })} said={(on) => [`Christmas look ${on ? 'on' : 'off'}`, on ? 'The Christmas look is on for everyone' : 'The Christmas look is off']} last />
          </Section></Rise>
          <Rise n={2}><Coming c={draft.c} open={open} /></Rise>
        </>
      )} />
      <Rise n={3}><Section title="Showing now" action="All events" onAction={() => open('events', [])}>
        {live.length ? <View>{live.map((x, i) => <Row key={x.key} icon={x.icon} title={x.title} sub={x.sub} right={<Pill text={x.text.replace('Showing, ', '')} tone="ok" style={{ alignSelf: 'center' }} />} onPress={x.go} last={i === live.length - 1} />)}</View> : <Txt t="small" c="soft">No event or album shows on the website now.</Txt>}
      </Section></Rise>
      <CloseSheet c={c} open={closing} onClose={() => setClosing(false)} />
    </>
  );
}
