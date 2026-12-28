// One booking: who, when, what they asked for, the next step, reaching the guest, her own note, and what happened to it.
// Beside the list in landscape (BookingCard), a page of its own otherwise (BookingPage).
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { bsLabel, dayName, dayOf, plural, time as clock, t12, today } from '../../core/format';
import { done } from '../../core/haptic';
import { ask, Bones, Btn, Card, Chips, Empty, Field, Line, Load, Pill, Row, Screen, Section, Txt, Icons as I } from '../../ui';
import { BOOKINGS, byTime, didNotCome, dropBooking, fullDay, isForgotten, isLate, STEPS, setStep, stepOf, useBookingNotes, useBookings, useOne, whenOf, whenText, writeNote } from './data';
import { useNames } from '../team/data';
import { Call, Fact, WriteSheet } from './bits';
import NewBooking from './NewBooking';

const DID = { 'Marked pending': 'Put back to confirm', 'Marked confirmed': 'Confirmed', 'Marked seated': 'The guests arrived', 'Marked done': 'Finished', 'Marked declined': 'Declined', 'Booking requested': 'Asked for the table', 'Booking written in': 'Written in' };
const CAME = { app: 'Came through the Pick Me app.', ipad: 'Written in on the iPad.' };
const texts = (b) => {
  const hi = `Namaste${b.name ? ` ${b.name.split(' ')[0]}` : ''}`; const what = `your table for ${b.people} on ${fullDay(b.date).replace(/^(Today|Tomorrow|Yesterday), /, '')} at ${t12(b.time)}`;
  const all = [['Confirmed', `${hi}, ${what} at Pick Me Cafe is confirmed. See you soon!`], ['Reminder', `${hi}, a small reminder of ${what} at Pick Me Cafe. If anything changes, please tell us here.`], ['Not possible', `${hi}, we are sorry, we cannot keep ${what}. Would another time suit you?`], ['Own words', `${hi}, `]];
  return b.status === 'declined' ? [all[2], all[3]] : b.status === 'pending' ? [all[0], all[2], all[3]] : whenOf(b) < Date.now() ? [all[3]] : all;
};

export function StepPill({ b, absent }) { const [, name, tone] = stepOf(b); return absent ? <Pill text="Did not come" tone="warn" /> : isLate(b) ? <Pill text="Not here yet" tone="warn" /> : isForgotten(b) ? <Pill text="Never answered" tone="warn" /> : <Pill text={name} tone={tone} />; }

function Note({ b }) {
  const { of } = useBookingNotes();
  const saved = of(b);
  const [text, setText] = useState(saved);
  const [on, setOn] = useState(false);
  useEffect(() => { if (!on) setText(saved); }, [saved, b.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const keep = () => { setOn(false); if (text.trim() !== saved) writeNote(b, text.trim()); };
  // Another booking opened with the cursor still in the box: the words are kept too.
  const late = useRef(null); late.current = on ? keep : null;
  useEffect(() => () => { if (late.current) late.current(); }, []);
  return <Field label="Your note" value={text} onChangeText={setText} onFocus={() => setOn(true)} onBlur={keep} multiline placeholder="Only for you" hint="Kept by itself, also in Notes and tasks. Staff and the guest do not see it." testID="bk-note" />;
}
// The guest's other bookings, by phone number.
function Before({ b, onOpen }) {
  const { data } = useBookings();
  const { absent } = useBookingNotes();
  const key = String(b.phone || '').replace(/\D/g, '').slice(-10);
  const list = (data || []).filter((x) => x.id !== b.id && key && String(x.phone || '').replace(/\D/g, '').slice(-10) === key).sort((a, c) => byTime(c, a));
  if (!list.length) return null;
  const missed = list.filter(absent).length;
  return <View><Txt t="small" c="soft" style={{ fontWeight: '600' }}>{`Booked ${plural(list.length, 'other time')}${missed ? `, did not come ${plural(missed, 'time')}` : ''}`}</Txt>{list.slice(0, 4).map((x, i, a) => <Row key={x.id} title={whenText(x)} sub={plural(x.people, 'person', 'people')} right={<StepPill b={x} absent={absent(x)} />} onPress={onOpen ? () => onOpen(x) : undefined} last={i === a.length - 1} />)}</View>;
}

export function BookingCard({ b, onOpen, onGone }) {
  const [write, setWrite] = useState(false);
  const [form, setForm] = useState(null);
  const [hand, setHand] = useState(false);
  const { of, absent } = useBookingNotes(); const names = useNames();
  const gone = absent(b); const past = whenOf(b) < Date.now(); const over = ['done', 'declined'].includes(b.status);
  const step = async (s, said) => { if (await setStep(b, s, said)) done(); };
  const confirm = () => step('confirmed', b.phone ? 'Confirmed. Now tell the guest.' : 'Confirmed');
  const decline = async () => { if (await ask('Decline this booking?', `${b.name || 'The guest'} sees "Not available" in the Pick Me app. Tell them on the phone or on WhatsApp too.`, 'Decline it')) step('declined', 'Declined. Now tell the guest.'); };
  const remove = async () => { if (await ask('Delete this booking?', 'It goes to the deleted ones and can be brought back from there.', 'Delete it')) { if (await dropBooking(b, 'Booking deleted') && onGone) onGone(); } };
  return (
    <Section title={b.name || 'Guest without a name'} note={b.id} right={<StepPill b={b} absent={gone} />} gap={S.lg} testID="booking-card">
      <View style={{ gap: S.xxs }}>
        <Txt t="figure">{dayName(b.date)}, {t12(b.time)}</Txt>
        <Txt c="soft">{[bsLabel(b.date), plural(b.people, 'person', 'people'), b.seating].filter(Boolean).join(', ')}</Txt>
      </View>
      {b.food || b.cakeName || b.decoration || b.remarks ? <View style={{ gap: S.md }}><Fact label="Food ready when they come" text={b.food} /><Fact label="Name on the cake" text={b.cakeName} /><Fact label="Decoration" text={b.decoration} /><Fact label="Other wishes" text={b.remarks} /></View> : null}
      {over ? null : (
        <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}>
          {isForgotten(b) ? <><Btn kind="main" icon={I.Check} title="They came" onPress={() => step('done')} testID="bk-came" /><Btn title="They did not come" onPress={() => didNotCome(b, of(b))} /></> : b.status === 'pending' ? <><Btn kind="main" icon={I.Check} title="Confirm the table" onPress={confirm} testID="bk-confirm" /><Btn kind="bad" title="Decline" onPress={decline} testID="bk-decline" /></> : null}
          {b.status === 'confirmed' ? <>{b.date <= today() ? <Btn kind="main" icon={I.Armchair} title="They are here" onPress={() => step('seated')} testID="bk-seated" /> : null}{past ? <Btn title="They did not come" onPress={() => didNotCome(b, of(b))} testID="bk-absent" /> : <Btn title="Decline" onPress={decline} />}</> : null}
          {b.status === 'seated' ? <Btn kind="main" icon={I.Check} title="They have left" onPress={() => step('done')} testID="bk-done" /> : null}
        </View>)}
      <Line />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, flexWrap: 'wrap' }}>
        <Txt t="strong" selectable style={{ flexGrow: 1, fontVariant: ['tabular-nums'] }}>{b.phone || 'No phone number'}</Txt>
        {b.phone ? <><Call phone={b.phone} /><Btn icon={I.MessageCircle} title="WhatsApp" onPress={() => setWrite(true)} testID="bk-write" /></> : null}
      </View>
      <Before b={b} onOpen={onOpen} />
      <Note key={b.id} b={b} />
      <Line />
      <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}>
        {over || past ? <Btn small icon={I.CalendarPlus} title="Book again" onPress={() => setForm({ from: b })} testID="bk-again" /> : <Btn small icon={I.Pencil} title="Change day, time or people" onPress={() => setForm({ from: b, change: true })} testID="bk-change" />}
        <Btn small title={hand ? 'Close the steps' : 'Set the step by hand'} onPress={() => setHand(!hand)} testID="bk-hand" />
        <Btn small kind="bad" icon={I.Trash2} title="Delete" onPress={remove} testID="bk-delete" />
      </View>
      {hand ? <Chips options={STEPS.map((s) => [s[0], s[1]])} value={b.status} onChange={(s) => (s === b.status ? null : s === 'declined' ? decline() : step(s))} /> : null}
      <View style={{ gap: S.xs }}>
        <Txt t="small" c="soft" style={{ fontWeight: '600' }}>What happened</Txt>
        {(b.log || []).slice().reverse().map((l, i) => <Txt key={i} t="small" c="faint">{DID[l.what] || l.what}, by {l.by === 'customer' ? 'the guest' : names(l.by)}, {dayName(dayOf(l.at))}, {clock(l.at)}</Txt>)}
        <Txt t="small" c="faint">{CAME[b.source] || 'Came through the website.'}</Txt>
      </View>
      <WriteSheet open={write} onClose={() => setWrite(false)} to={b.name || 'the guest'} phone={b.phone} texts={texts(b)} />
      <NewBooking what={form} onClose={() => setForm(null)} onSaved={(id, day) => (onOpen ? onOpen({ id, date: day }) : null)} />
    </Section>
  );
}

export function BookingPage({ params, back, push }) {
  const live = useBookings();
  const { one: b, looking, unsure } = useOne(BOOKINGS, live, params.id);
  return (
    <Screen narrow title="Table booking" note={b && b.date === today() ? 'For today' : undefined} back={back} live={live}>
      <Load of={live}>{() => (b ? <BookingCard b={b} onOpen={(x) => (x.id === b.id ? null : push('booking', { id: x.id }))} onGone={back} /> : looking ? <Card><Bones rows={5} /></Card> : unsure ? <Card><Empty icon={I.WifiOff} title="The booking could not be loaded" text="There is no internet." action="Try again" onAction={live.reload} /></Card> : <Card><Empty icon={I.CalendarDays} title="This booking is not in the list any more" text="It was changed or deleted. Deleted bookings can be brought back." action="See all bookings" onAction={back} /></Card>)}</Load>
    </Screen>
  );
}
