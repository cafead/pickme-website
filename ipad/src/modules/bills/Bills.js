// Bills, day by day. A wide screen: the list at the left, the chosen bill (or the day at a glance) at the right. Less room:
// the day first, then the list, and a bill opens as its own page.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { addDays, adLabel, bsLabel, dayName, dayOf, lines, time, today, weekday } from '../../core/format';
import { useNav } from '../../nav/context';
import { Btn, Empty, IconBtn, Load, Press, Screen, SearchBox, Txt, Icons as I } from '../../ui';
import BillView, { StatePill } from './BillView';
import Calendar from './Calendar';
import { DayCard, NoBill, Waiting } from './Day';
import { billPath, byPart, countOf, hits, placeOf, taken, typeOf, useDayBills, rs } from './data';

export default function Bills({ params, push }) {
  const { width, go } = useNav();
  const wide = width >= 880;
  const [day, setDay] = useState((params && params.day) || today());
  const [q, setQ] = useState('');
  const [f, setF] = useState('all');
  const [open, setOpen] = useState(''); // the bill beside the list
  const [cal, setCal] = useState(false);
  const live = useDayBills(day);
  const right = useRef(null);
  const start = useRef(today());
  // Another part of the app may ask for a day or a bill; and an iPad left open overnight goes on to the new day.
  useEffect(() => { if (params && params.day) { setDay(params.day); setOpen(''); } }, [params]);
  const now = today();
  useEffect(() => { if (start.current !== now) { if (day === start.current) setDay(now); start.current = now; } }, [now, day]);
  const turn = (d) => { setDay(d); setOpen(''); setCal(false); };
  const show = (id) => { if (!wide) { push('bill', { id }); return; } setOpen(id); if (right.current) right.current.scrollTo({ y: 0, animated: false }); };
  const d = live.data && live.data.date === day ? live.data : null;
  const of = { ...live, data: d };
  const switcher = <DaySwitch day={day} onTurn={turn} onCalendar={() => setCal(true)} />;
  const list = <Load of={of} rows={7}>{() => <List d={d} alone={!wide} q={q} setQ={setQ} f={f} setF={setF} on={wide ? open : ''} onPick={show} onClear={() => { setQ(''); setF('all'); }} />}</Load>;
  const about = <Load of={of} rows={4}>{() => <><DayCard d={d} /><Waiting d={d} onOpen={show} /><NoBill d={d} onOpen={show} onOrder={(id) => go('orders', 'order', { id })} /></>}</Load>;
  const actions = <><Btn icon={I.ChartColumn} title="Totals" onPress={() => push('totals')} testID="open-totals" /><Btn icon={I.Settings} title="Set-up" label="Billing set-up" onPress={() => push('setup')} testID="open-setup" /></>;
  const pick = <Calendar open={cal} day={day} onPick={turn} onClose={() => setCal(false)} />;
  if (!wide) return <Screen title="Bills" live={live} actions={actions}>{switcher}{about}{list}{pick}</Screen>;
  return (
    <Screen title="Bills" live={live} actions={actions} scroll={false}>
      <View style={{ flex: 1, flexDirection: 'row', gap: S.xl }}>
        <View style={{ width: Math.round(Math.min(440, width * 0.42)), gap: S.md }}>
          {switcher}
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: S.md, paddingBottom: S.xxxl }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">{list}</ScrollView></KeyboardAvoidingView>
        </View>
        <ScrollView ref={right} style={{ flex: 1 }} contentContainerStyle={{ gap: S.lg, paddingBottom: S.xxxl }} keyboardShouldPersistTaps="handled">
          {open ? <Beside id={open} onClose={() => setOpen('')} onOpen={show} /> : about}
        </ScrollView>
      </View>
      {pick}
    </Screen>
  );
}

function DaySwitch({ day, onTurn, onCalendar }) {
  const C = useC();
  const now = today();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: R.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, padding: S.xs }}>
      <IconBtn icon={I.ChevronLeft} label="The day before" onPress={() => onTurn(addDays(day, -1))} testID="day-back" />
      <Press onPress={onCalendar} label={`${dayName(day)}, ${bsLabel(day)}. Choose another day`} testID="day-choose" style={{ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: S.sm }}>
        <I.CalendarDays size={18} color={C.goldText} />
        <View style={{ flexShrink: 1 }}><Txt t="strong" center numberOfLines={1}>{dayName(day)}</Txt><Txt t="tiny" c="soft" center numberOfLines={1}>{bsLabel(day)}{day >= addDays(now, -1) ? `, ${weekday(day)} ${adLabel(day)}` : ''}</Txt></View>
      </Press>
      {day === now ? null : <Btn small kind="quiet" title="Today" onPress={() => onTurn(now)} testID="day-today" />}
      <IconBtn icon={I.ChevronRight} label="The day after" disabled={day >= now} onPress={() => onTurn(addDays(day, 1))} testID="day-next" />
    </View>
  );
}

function List({ d, alone, q, setQ, f, setF, on, onPick, onClear }) {
  const C = useC();
  const filters = useMemo(() => {
    const out = [['all', 'All']]; const all = [...d.bills, ...(d.older || [])]; const has = (t) => all.some((b) => typeOf(b) === t);
    [['dinein', 'At the cafe'], ['pickup', 'Pickup'], ['delivery', 'Delivery']].forEach((x) => { if (has(x[0])) out.push(x); });
    [...new Set(all.filter((b) => !b.unpaid && !b.cancelled).map((b) => b.payment))].forEach((p) => out.push([`p:${p}`, p]));
    if (d.bills.some((b) => b.unpaid && !b.cancelled)) out.push(['waiting', 'Not paid']);
    if (d.bills.some((b) => b.cancelled)) out.push(['cancelled', 'Cancelled']);
    return out;
  }, [d]);
  const at = filters.some(([v]) => v === f) ? f : 'all';
  const found = d.bills.filter((b) => hits(b, q, at));
  const older = (d.older || []).filter((b) => hits(b, q, at));
  if (!d.bills.length && !(d.older || []).length) return alone ? null : <Txt t="small" c="soft" style={{ paddingHorizontal: S.xs }}>A bill made in Billing shows here at once.</Txt>; // the day's card says that there are none
  const groups = [...(older.length ? [{ name: `Made earlier, paid ${d.date === today() ? 'today' : 'this day'}`, rows: older }] : []), ...byPart(found)];
  return (
    <>
      <SearchBox value={q} onChange={setQ} placeholder="Name, number, phone or item" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: S.sm }} keyboardShouldPersistTaps="handled">
        {filters.map(([v, t]) => { const yes = v === at; return <Press key={v} onPress={() => setF(v)} label={t} state={{ selected: yes }} hitSlop={4} testID={`filter-${v}`} style={{ minHeight: 38, justifyContent: 'center', paddingHorizontal: S.lg, borderRadius: R.pill, borderWidth: 1, borderColor: yes ? C.gold : C.line, backgroundColor: yes ? C.goldSoft : C.card }}><Txt t="small" c={yes ? 'goldText' : 'soft'} style={{ fontWeight: '600' }}>{t}</Txt></Press>; })}
      </ScrollView>
      {groups.length ? groups.map((g) => (
        <View key={g.name} style={{ gap: S.xs }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: S.xs }}><Txt t="small" c="soft" style={{ fontWeight: '600' }} accessibilityRole="header">{g.name}</Txt><Txt t="small" c="faint" style={{ fontVariant: ['tabular-nums'] }}>{countOf(g.rows, d.date)}, {rs(taken(g.rows, d.date))}</Txt></View>
          <View style={{ backgroundColor: C.card, borderRadius: R.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, overflow: 'hidden' }}>{g.rows.map((b, i) => <BillRow key={b.id} b={b} day={d.date} on={b.id === on} last={i === g.rows.length - 1} onPress={() => onPick(b.id)} />)}</View>
        </View>
      )) : <Empty icon={I.Search} title="Nothing found that day" text="Try fewer letters, or another day." action="Show all bills" onAction={onClear} />}
    </>
  );
}
function BillRow({ b, day, on, last, onPress }) {
  const C = useC();
  const who = b.customer.name; const what = lines(b.lines);
  return (
    <Press still onPress={onPress} label={`${b.no}, ${placeOf(b)}${who ? `, ${who}` : ''}, ${rs(b.total)}, ${b.cancelled ? 'cancelled' : b.unpaid ? 'not paid' : b.payment}`} state={{ selected: on }} testID={`bill-${b.no}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 64, paddingVertical: S.sm, paddingHorizontal: S.md, backgroundColor: on ? C.goldSoft : 'transparent', borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: C.line }}>
      <View style={{ flex: 1, gap: S.xxs }}>
        <Txt t="strong" numberOfLines={1}>{placeOf(b)}{who ? `, ${who}` : ''}</Txt>
        <Txt t="small" c="soft" numberOfLines={1}>{what}</Txt>
        <Txt t="tiny" c="faint" style={{ fontVariant: ['tabular-nums'] }}>{b.no}, {dayOf(b.at) === day ? '' : `made ${dayName(dayOf(b.at))} `}{time(b.at)}{b.paidAt && !b.cancelled && dayOf(b.paidAt) !== day ? `, paid ${dayName(dayOf(b.paidAt))}` : ''}</Txt>
      </View>
      <View style={{ alignItems: 'flex-end', gap: S.xs }}>
        <Txt t="strong" c={b.cancelled ? 'faint' : 'ink'} style={{ fontVariant: ['tabular-nums'], textDecorationLine: b.cancelled ? 'line-through' : 'none' }}>{rs(b.total)}</Txt>
        <StatePill b={b} style={{ alignSelf: 'flex-end' }} />
      </View>
    </Press>
  );
}
function Beside({ id, onClose, onOpen }) {
  const live = useLive(billPath(id), 30);
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <View style={{ flex: 1 }}>{live.data ? <Txt t="head" accessibilityRole="header">Bill {live.data.no}</Txt> : null}</View>
        {live.data ? <StatePill b={live.data} /> : null}
        <Btn small kind="quiet" title="Back to the day" onPress={onClose} testID="bill-close" />
      </View>
      <Load of={live} rows={6}>{(b) => <BillView bill={b} onOpen={onOpen} side />}</Load>
    </>
  );
}
