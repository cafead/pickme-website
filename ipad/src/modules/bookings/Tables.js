// The booked tables: a day by its hours, a week in seven columns, or every booking with a search. In landscape the chosen
// booking stands beside the list.
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { BS } from '../../core/bs';
import { addDays, adLabel, bsLabel, dayName, plural, t12, time as clock, today } from '../../core/format';
import { useNav } from '../../nav/context';
import { Btn, Card, Chips, Columns, Empty, FilterGroup, Filters, IconBtn, Load, Press, Row, Section, Seg, Sheet, Txt, Icons as I } from '../../ui';
import { byTime, fullDay, isForgotten, isLate, isOpen, people, setStep, stepOf, sumUp, useBookingNotes, waitingBookings, weekOf, whenOf, whenText } from './data';
import { BookingCard, StepPill } from './Booking';
import { Month } from './Dates';
import { useStay } from './bits';

export default function Tables({ live, view, setView, day, setDay, sel, setSel, push, onAdd }) {
  const { width } = useNav();
  const wide = width >= 880;
  const list = live.data || [];
  const open = (b) => { if (wide && view !== 'week') { setDay(b.date); setSel(b.id); } else push('booking', { id: b.id }); };
  const fromWeek = (b) => { if (wide) { setDay(b.date); setSel(b.id); setView('day'); } else push('booking', { id: b.id }); };
  const ofDay = list.filter((b) => b.date === day).sort(byTime);
  // Beside the list there is always a booking: the chosen one, or the first that matters.
  const chosen = useStay(list, sel, `${view} ${day}`, () => (view === 'day' ? ofDay.find((b) => b.status === 'pending') || ofDay.find(isOpen) || ofDay[0] : null) || waitingBookings(list)[0]);
  const old = list.filter(isForgotten).sort(byTime);
  const left = view === 'all' ? <All list={list} on={wide && chosen ? chosen.id : ''} onOpen={open} onAdd={onAdd} />
    : <><Waiting list={waitingBookings(list)} on={wide && chosen ? chosen.id : ''} onOpen={open} /><Day day={day} list={ofDay} on={wide && chosen ? chosen.id : ''} onOpen={open} onAdd={() => onAdd(day)} />{old.length ? <Btn kind="quiet" title={`${plural(old.length, 'older booking')} never answered`} onPress={() => open(old[0])} style={{ alignSelf: 'flex-start' }} testID="bk-old" /> : null}</>;
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, flexWrap: 'wrap' }}>
        <Seg small options={[['day', 'Day'], ['week', 'Week'], ['all', 'All bookings']]} value={view} onChange={setView} />
        <View style={{ flexGrow: 1 }} />
        {view === 'all' ? null : <Around day={day} setDay={(d) => { setDay(d); setSel(''); }} list={list} />}
      </View>
      {view === 'day' ? <Strip day={day} list={list} onPick={(d) => { setDay(d); setSel(''); }} /> : null}
      <Load of={live}>{() => (view === 'week' ? <Week day={day} list={list} onOpen={fromWeek} onDay={(d) => { setDay(d); setSel(''); setView('day'); }} />
        : wide ? <Columns share={1.05} left={left} right={chosen ? <BookingCard key={chosen.id} b={chosen} onOpen={open} onGone={() => setSel('')} /> : <Card><Empty icon={I.Armchair} title="No booking chosen" text="Touch a booking to see what the guests asked for and to reach them." /></Card>} />
          : left)}</Load>
    </>
  );
}

/* ---------- the way through the weeks ---------- */
function Around({ day, setDay, list }) {
  const [month, setMonth] = useState(false);
  const w = weekOf(day); const here = w.includes(today());
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <IconBtn icon={I.ChevronLeft} label="The week before" onPress={() => setDay(addDays(day, -7))} />
      <Press onPress={() => setMonth(true)} label={`${adLabel(w[0])} to ${adLabel(w[6])}. Choose another day`} testID="bk-month" style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: S.xs }}><Txt t="strong" center style={{ minWidth: 132 }}>{adLabel(w[0])} to {adLabel(w[6])}</Txt></Press>
      <IconBtn icon={I.ChevronRight} label="The next week" onPress={() => setDay(addDays(day, 7))} />
      {here && day === today() ? null : <Btn small title="Today" onPress={() => setDay(today())} />}
      <Sheet open={month} onClose={() => setMonth(false)} title="Go to a day"><Month value={day} onChange={(d) => { setDay(d); setMonth(false); }} count={(d) => list.filter((b) => b.date === d && isOpen(b)).length} /><Txt t="small" c="faint">A dot means that a table is booked that day.</Txt></Sheet>
    </View>
  );
}
function Strip({ day, list, onPick }) {
  const C = useC();
  return (
    <View style={{ flexDirection: 'row', gap: S.xs }}>
      {weekOf(day).map((d) => {
        const mine = list.filter((b) => b.date === d && b.status !== 'declined'); const on = d === day; const ask = mine.some((b) => b.status === 'pending') && d >= today(); const b = BS.toBS(d);
        return (
          <Press key={d} still onPress={() => onPick(d)} label={`${fullDay(d)}, ${sumUp(mine)}${ask ? ', one to confirm' : ''}`} state={{ selected: on }} testID={`strip-${d}`}
            style={{ flex: 1, alignItems: 'center', paddingVertical: S.sm, borderRadius: R.md, borderWidth: 1, borderColor: on ? C.gold : d === today() ? C.line : 'transparent', backgroundColor: on ? C.goldSoft : C.card }}>
            <Txt t="tiny" c={on ? 'goldText' : 'faint'} maxFontSizeMultiplier={1.2}>{d === today() ? 'Today' : BS.WEEK[new Date(`${d}T00:00:00Z`).getUTCDay()]}</Txt>
            <Txt t="head" c={on ? 'goldText' : 'ink'} maxFontSizeMultiplier={1.2} style={{ fontVariant: ['tabular-nums'] }}>{Number(d.slice(8))}</Txt>
            <Txt t="tiny" c="faint" maxFontSizeMultiplier={1.1} numberOfLines={1}>{b ? `${b.d} ${BS.MONTHS[b.m - 1].slice(0, 3)}` : ''}</Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs, minHeight: 18, marginTop: S.xxs }}>{mine.length ? <><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: ask ? C.bad : C.gold }} /><Txt t="tiny" c={ask ? 'bad' : 'soft'} maxFontSizeMultiplier={1.1} style={{ fontWeight: '700' }}>{mine.length}</Txt></> : null}</View>
          </Press>);
      })}
    </View>
  );
}

/* ---------- to confirm ---------- */
function Waiting({ list, on, onOpen }) {
  if (!list.length) return null;
  return (
    <Section title={`${plural(list.length, 'table')} to confirm`} note="The guests wait for your call or message" gap={0} testID="bk-waiting">
      {list.map((b, i) => <BookingRow key={b.id} b={b} on={on === b.id} last={i === list.length - 1} onOpen={onOpen} right={<Btn small title="Confirm" label={`Confirm the table for ${b.name || 'the guest'}`} onPress={() => setStep(b, 'confirmed', 'Confirmed. Now tell the guest.')} />} />)}
    </Section>
  );
}
function BookingRow({ b, sub, on, last, onOpen, right }) {
  const C = useC();
  return <View style={{ borderRadius: R.sm, backgroundColor: on ? C.goldSoft : 'transparent', marginHorizontal: -S.sm, paddingHorizontal: S.sm }}><Row last={last} title={`${b.name || 'Guest'}, ${plural(b.people, 'person', 'people')}`} sub={sub || whenText(b)} right={right} onPress={() => onOpen(b)} testID={`bk-${b.id}`} /></View>;
}

/* ---------- one day by its hours ---------- */
function Day({ day, list, on, onOpen, onAdd }) {
  const C = useC();
  const { absent } = useBookingNotes();
  const live = list.filter((b) => b.status !== 'declined');
  const isToday = day === today(); const now = Date.now();
  const at = isToday ? list.findIndex((b) => whenOf(b) > now) : -2; // the place of the "now" line
  const Now = <View key="now" style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }} accessible accessibilityLabel={`Now, ${clock(new Date().toISOString())}`}><Txt t="tiny" c="bad" style={{ width: 72, fontWeight: '700' }}>{clock(new Date().toISOString())}</Txt><View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: C.bad, marginLeft: 1 }} /><View style={{ flex: 1, height: 1.5, backgroundColor: C.bad }} /></View>;
  return (
    <Section title={fullDay(day)} note={`${bsLabel(day)}. ${sumUp(live)}.`} right={day >= today() ? <Btn small icon={I.Plus} title="Add" label={`Add a booking on ${dayName(day)}`} onPress={onAdd} testID="bk-add-day" /> : null} gap={S.md} testID="bk-day">
      {!list.length ? <Empty icon={I.Armchair} title={day < today() ? 'No tables were booked' : 'No tables booked'} text={day < today() ? undefined : 'Bookings from the website and the app appear here. When somebody calls, write the booking in yourself.'} style={{ paddingVertical: S.lg }} /> : (
        <View style={{ gap: S.sm }}>
          {list.map((b, i) => (
            <React.Fragment key={b.id}>
              {i === at ? Now : null}
              <Block b={b} first={!i && at !== 0} on={on === b.id} absent={absent(b)} onPress={() => onOpen(b)} />
            </React.Fragment>))}
          {at === -1 ? Now : null}
        </View>)}
    </Section>
  );
}
const useTone = () => { const C = useC(); return (b) => (isLate(b) ? [C.warnSoft, C.warn] : { bad: [C.badSoft, C.bad], ok: [C.okSoft, C.ok], gold: [C.goldSoft, C.gold], plain: [C.sunk, C.before] }[stepOf(b)[2]]); };
function Block({ b, first, on, absent, onPress }) {
  const C = useC();
  const tone = useTone()(b);
  const wants = [b.seating, b.cakeName && `Cake: ${b.cakeName}`, b.decoration && 'Decoration', b.food && 'Food ready', b.remarks && 'A wish'].filter(Boolean).join(', ');
  return (
    <Press still onPress={onPress} label={`${t12(b.time)}, ${b.name || 'Guest'}, ${plural(b.people, 'person', 'people')}, ${stepOf(b)[1]}`} testID={`bk-${b.id}`} state={{ selected: on }} style={{ flexDirection: 'row', alignItems: 'stretch', gap: S.sm }}>
      <Txt t="small" c="soft" style={{ width: 72, paddingTop: S.md, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{t12(b.time)}</Txt>
      <View style={{ width: 11, alignItems: 'center' }}><View style={{ position: 'absolute', top: first ? S.lg : -S.sm, bottom: 0, width: StyleSheet.hairlineWidth * 2, backgroundColor: C.line }} /><View style={{ width: 11, height: 11, borderRadius: R.sm, marginTop: S.lg, backgroundColor: tone[1], borderWidth: 2, borderColor: C.card }} /></View>
      <View style={{ flex: 1, gap: S.xxs, padding: S.md, borderRadius: R.md, backgroundColor: C.bg, borderWidth: 1.5, borderColor: on ? C.gold : 'transparent' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, flexWrap: 'wrap' }}><Txt t="strong" numberOfLines={2} style={{ flexGrow: 1, flexShrink: 1 }}>{b.name || 'Guest'}</Txt><StepPill b={b} absent={absent} /></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><I.Users size={14} color={C.faint} /><Txt t="small" c="soft" numberOfLines={2} style={{ flex: 1 }}>{plural(b.people, 'person', 'people')}{wants ? `, ${wants}` : ''}</Txt></View>
      </View>
    </Press>
  );
}

/* ---------- a week ---------- */
function Week({ day, list, onOpen, onDay }) {
  const C = useC();
  const { width } = useNav();
  const { absent } = useBookingNotes();
  const tone = useTone();
  const days = weekOf(day); const all = list.filter((b) => days.includes(b.date)).sort(byTime); const live = all.filter((b) => b.status !== 'declined');
  const head = (d) => { const mine = live.filter((b) => b.date === d); return mine.length ? plural(people(mine), 'guest') : ''; };
  if (width < 700) return (
    <Section title="The week" note={`${sumUp(live)}.`} gap={S.md}>
      {days.map((d) => { const mine = all.filter((b) => b.date === d); return (
        <View key={d} style={{ gap: S.xs }}>
          <Press still onPress={() => onDay(d)} label={`Open ${fullDay(d)}`} style={{ flexDirection: 'row', minHeight: 36, alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }}><Txt t="small" c={d === today() ? 'goldText' : 'soft'} style={{ flex: 1, fontWeight: '600' }}>{fullDay(d)}</Txt><Txt t="small" c="faint">{head(d) || 'Free'}</Txt></Press>
          {mine.map((b, i) => <Block key={b.id} b={b} first={!i} absent={absent(b)} onPress={() => onOpen(b)} />)}
        </View>); })}
    </Section>);
  return (
    <Card pad={0} style={{ overflow: 'hidden' }} testID="bk-week">
      <View style={{ flexDirection: 'row', minHeight: 420 }}>
        {days.map((d, i) => { const mine = all.filter((b) => b.date === d); const t = d === today(); return (
          <View key={d} style={{ flex: 1, borderLeftWidth: i ? StyleSheet.hairlineWidth : 0, borderLeftColor: C.line, backgroundColor: t ? C.bg : 'transparent' }}>
            <Press still onPress={() => onDay(d)} label={`Open ${fullDay(d)}, ${head(d) || 'nothing booked'}`} style={{ alignItems: 'center', paddingVertical: S.md, minHeight: 84, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }}>
              <Txt t="tiny" c={t ? 'goldText' : 'faint'} style={t ? { fontWeight: '700' } : null}>{t ? 'Today' : BS.WEEK[i]}</Txt>
              <Txt t="figure" c={t ? 'goldText' : d < today() ? 'faint' : 'ink'} maxFontSizeMultiplier={1.2}>{Number(d.slice(8))}</Txt>
              <Txt t="tiny" c="soft">{head(d) || ' '}</Txt>
            </Press>
            <View style={{ padding: S.xs, gap: S.xs }}>
              {mine.map((b) => { const [bg, line] = tone(b); return (
                <Press key={b.id} onPress={() => onOpen(b)} label={`${t12(b.time)}, ${b.name || 'Guest'}, ${plural(b.people, 'person', 'people')}, ${stepOf(b)[1]}`} testID={`wk-${b.id}`} style={{ minHeight: 44, borderRadius: R.sm, backgroundColor: bg, borderLeftWidth: 3, borderLeftColor: line, paddingVertical: S.sm, paddingHorizontal: S.sm, gap: 1 }}>
                  <Txt t="tiny" c="soft" style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{t12(b.time)}</Txt>
                  <Txt t="small" style={[{ fontWeight: '600' }, b.status === 'declined' && { textDecorationLine: 'line-through' }]} numberOfLines={2}>{b.name || 'Guest'}</Txt>
                  <Txt t="tiny" c="soft" numberOfLines={2}>{b.people} people</Txt>
                  <Txt t="tiny" style={{ color: line === C.before ? C.faint : line, fontWeight: '600' }} numberOfLines={2}>{absent(b) ? 'Did not come' : isLate(b) ? 'Not here yet' : stepOf(b)[1]}</Txt>
                </Press>); })}
            </View>
          </View>); })}
      </View>
      {!all.length ? <View style={{ position: 'absolute', left: 0, right: 0, top: 160 }} pointerEvents="none"><Empty icon={I.CalendarDays} title="Nothing booked this week" text="Touch a day to add a booking there." /></View> : null}
    </Card>
  );
}

/* ---------- every booking ---------- */
const SHOW = { next: ['Next', (b) => isOpen(b) && b.date >= today()], past: ['Past', (b) => b.date < today() || b.status === 'done'], declined: ['Declined', (b) => b.status === 'declined'], all: ['All', () => true] };
function All({ list, on, onOpen, onAdd }) {
  const [q, setQ] = useState('');
  const [show, setShow] = useState('next');
  const [many, setMany] = useState(40);
  const { absent, of } = useBookingNotes();
  const words = q.trim().toLowerCase();
  const rows = useMemo(() => list.filter((b) => (words ? `${b.name} ${b.phone} ${b.id} ${b.cakeName} ${b.remarks} ${of(b)}`.toLowerCase().includes(words) : SHOW[show][1](b))).sort((a, b) => (show === 'next' && !words ? byTime(a, b) : byTime(b, a))), [list, words, show]); // eslint-disable-line react-hooks/exhaustive-deps
  const days = [...new Set(rows.slice(0, many).map((b) => b.date))];
  return (
    <Card style={{ gap: S.md }}>
      <Filters value={q} onChange={setQ} placeholder="Name, phone or booking number" set={show !== 'next'} onClear={() => setShow('next')}><FilterGroup label="Which bookings"><Chips options={Object.entries(SHOW).map(([k, v]) => [k, v[0]])} value={show} onChange={(v) => { setShow(v); setMany(40); }} /></FilterGroup></Filters>
      {words ? <Txt t="small" c="faint">{plural(rows.length, 'booking')} found, the newest first</Txt> : <Txt t="small" c="faint">{{ next: 'Booked ahead', past: 'Past bookings', declined: 'Declined bookings', all: 'All bookings' }[show]}, {rows.length}</Txt>}
      {!rows.length ? <Empty icon={words ? I.Search : I.Armchair} title={words ? 'No booking has these words' : show === 'next' ? 'Nothing booked ahead' : 'Nothing here'} text={words ? 'Try a part of the name or the number.' : show === 'next' ? 'New bookings appear here by themselves.' : undefined} action={words ? 'Clear the search' : show === 'next' ? 'Add a booking' : undefined} quiet={!words} onAction={() => (words ? setQ('') : onAdd())} /> : null}
      {days.map((d) => (
        <View key={d}>
          <Txt t="small" c="soft" style={{ fontWeight: '600', paddingTop: S.xs }}>{fullDay(d)}</Txt>
          {rows.slice(0, many).filter((b) => b.date === d).map((b, i, a) => <BookingRow key={b.id} b={b} sub={t12(b.time)} on={on === b.id} last={i === a.length - 1} onOpen={onOpen} right={<StepPill b={b} absent={absent(b)} />} />)}
        </View>))}
      {rows.length > many ? <Btn title={`Show ${Math.min(40, rows.length - many)} more`} onPress={() => setMany(many + 40)} /> : null}
      {list.length >= 400 ? <Txt t="small" c="faint">The newest 400 bookings are shown.</Txt> : null}
    </Card>
  );
}
