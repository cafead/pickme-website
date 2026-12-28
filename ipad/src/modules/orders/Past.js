// Every order there ever was: a day at a time, or by a name, phone, number or item among the newest ones.
import React, { useState } from 'react';
import { View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { S, useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { shareFromServer } from '../../core/out';
import { addDays, adLabel, bsLabel, dayName, dayOf, plural, rs, today } from '../../core/format';
import { act, Btn, Card, Chips, Empty, FilterGroup, Filters, IconBtn, Load, Press, Seg, Sheet, Txt, Icons as I } from '../../ui';
import { CALM, hits, LIVE, STEP } from './data';
import { OrderRow } from './OrderRow';

const PAGE = 20;
const TESTS = { unpaid: (o) => !o.paid && o.status !== 'cancelled', delivery: (o) => o.type === 'delivery', cakes: (o) => o.hasWhole };
export function Past({ latest, on, pick }) {
  const [day, setDay] = useState(today()); const [by, setBy] = useState('placed'); const [q, setQ] = useState('');
  const [only, setOnly] = useState('all'); const [many, setMany] = useState(PAGE); const [cal, setCal] = useState(false);
  const searching = q.trim().length > 1;
  const one = useLive(searching ? null : `${LIVE}?date=${day}${by === 'due' ? '&by=due' : ''}`, CALM);
  const live = searching ? latest : one;
  const move = (d) => { setDay(d); setMany(PAGE); };
  const found = (live.data || []).filter((o) => !searching || hits(o, q));
  const kinds = [...Object.keys(STEP).map((k) => [k, STEP[k][0], found.filter((o) => o.status === k).length]), ['unpaid', 'Not paid', found.filter(TESTS.unpaid).length], ['delivery', 'Deliveries', found.filter(TESTS.delivery).length], ['cakes', 'Cakes', found.filter(TESTS.cakes).length]].filter((k) => k[2]);
  const f = kinds.some((k) => k[0] === only) ? only : 'all';
  const oldest = latest.data && latest.data.length ? dayOf(latest.data[latest.data.length - 1].createdAt) : '';
  return (
    <>
      <Filters value={q} onChange={(t) => { setQ(t); setMany(PAGE); }} placeholder="Name, phone, number or item" set={f !== 'all' || by === 'due'} onClear={() => { setOnly('all'); setBy('placed'); setMany(PAGE); }}>
        {searching ? null : <FilterGroup label="The day"><Seg small options={[['placed', 'Came in this day'], ['due', 'Wanted for this day']]} value={by} onChange={(v) => { setBy(v); setMany(PAGE); }} /></FilterGroup>}
        <FilterGroup label="Which orders"><Chips options={[['all', `All ${found.length}`], ...kinds.map(([k, t, n]) => [k, `${t} ${n}`])]} value={f} onChange={(v) => { setOnly(v); setMany(PAGE); }} /></FilterGroup>
      </Filters>
      {searching ? <Txt t="small" c="soft">{latest.data && latest.data.length >= 400 ? `Looking in the newest 400 orders, back to ${adLabel(oldest)}. For an older one, clear the search and go to its day.` : 'Looking in all orders.'}</Txt> : (
        <Card style={{ gap: S.md }} pad={S.md}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <IconBtn icon={I.ChevronLeft} label="The day before" onPress={() => move(addDays(day, -1))} testID="day-before" />
            <Press onPress={() => setCal(true)} label={`${dayName(day)}. Choose another day`} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }} testID="day-pick"><Txt t="strong" center>{dayName(day)}</Txt><Txt t="tiny" c="soft" center>{bsLabel(day)}</Txt></Press>
            <IconBtn icon={I.ChevronRight} label="The day after" onPress={() => move(addDays(day, 1))} testID="day-after" />
          </View>
          <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}>
            {day !== today() ? <Btn small title="Today" onPress={() => move(today())} /> : null}
            <Btn small icon={I.Download} title="Save as a table (CSV)" onPress={() => act(() => shareFromServer(`/api/desk/day.csv?date=${day}${by === 'due' ? '&by=due' : ''}`, `Orders ${day}.csv`))} testID="csv" />
          </View>
        </Card>)}
      <Load of={live} rows={4}>{() => {
        const list = found.filter((o) => f === 'all' || (TESTS[f] ? TESTS[f](o) : o.status === f));
        if (!found.length) return <Card><Empty icon={I.Receipt} title={searching ? 'No order found' : 'No orders on this day'} text={searching ? 'Try a shorter word or only the last digits of the phone.' : 'Counter bills are under Bills.'} action={searching ? 'Clear the search' : undefined} onAction={() => setQ('')} /></Card>;
        return (
          <View style={{ gap: S.md }}>
            {searching ? null : <Sum list={found} />}
            {f !== 'all' || (by === 'due' && !searching) ? <Txt t="small" c="soft">{[f !== 'all' && `Only: ${kinds.find((k) => k[0] === f)[1]}, ${list.length} of ${found.length}`, by === 'due' && !searching && 'Wanted for this day, not only taken on it'].filter(Boolean).join('. ')}</Txt> : null}
            {list.slice(0, many).map((o) => <View key={o.id} style={{ gap: S.xs }}>{searching ? <Txt t="tiny" c="soft">{dayName(dayOf(o.createdAt))}</Txt> : null}<OrderRow o={o} past on={on ? on === o.id : undefined} onPress={() => pick(o.id)} /></View>)}
            {list.length > many ? <Btn title={`Show ${Math.min(PAGE, list.length - many)} more of ${list.length}`} onPress={() => setMany(many + PAGE)} testID="more" /> : null}
          </View>);
      }}</Load>
      <Day open={cal} day={day} onClose={() => setCal(false)} onPick={move} />
    </>
  );
}
function Sum({ list }) {
  const ok = list.filter((o) => o.status !== 'cancelled'); const sum = (l) => l.reduce((n, o) => n + Number(o.total || 0), 0); const paid = ok.filter((o) => o.paid); const n = (t) => ok.filter((o) => o.type === t).length;
  return (
    <View style={{ gap: S.xxs }} testID="day-sum">
      <Txt t="figure">{rs(sum(ok))}</Txt>
      <Txt t="small" c="soft">{plural(ok.length, 'order')}{list.length > ok.length ? ` and ${list.length - ok.length} cancelled` : ''}. Paid {rs(sum(paid))}, not paid {rs(sum(ok) - sum(paid))}.</Txt>
      <Txt t="small" c="soft">At the cafe {n('dinein')}, pickup {n('pickup')}, delivery {n('delivery')}.</Txt>
    </View>
  );
}
function Day({ open, day, onClose, onPick }) {
  const C = useC();
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return <Sheet open={open} onClose={onClose} title="Choose a day"><DateTimePicker value={new Date(`${day}T12:00:00`)} mode="date" display="inline" accentColor={C.gold} themeVariant={C.dark ? 'dark' : 'light'} onChange={(e, d) => { if (d) { onPick(iso(d)); onClose(); } }} /></Sheet>;
}
