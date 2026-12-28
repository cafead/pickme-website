// What came in over more days: chosen dates, cash apart from online money, day by day, and the file for the accountant.
import React, { useState } from 'react';
import { View } from 'react-native';
import { R, S, T, useC } from '../../core/theme';
import { get } from '../../core/api';
import { useLive } from '../../core/live';
import { shareFile } from '../../core/out';
import { addDays, adLabel, bsLabel, num, plural, today, weekday } from '../../core/format';
import { BS } from '../../core/bs';
import { useNav } from '../../nav/context';
import { act, Btn, Columns, Empty, Grid, Load, Press, Row, Screen, Section, Seg, Txt, Icons as I } from '../../ui';
import { Bars, Count, DayBars, Split } from '../../charts';
import Calendar from './Calendar';
import { payColours, rs } from './data';

const monthStart = (day) => { const b = BS.toBS(day); return b ? BS.toAD(b.y, b.m, 1) : `${day.slice(0, 8)}01`; };
const SPANS = { week: (t) => [addDays(t, -6), t], month: (t) => [monthStart(t), t], before: (t) => { const last = addDays(monthStart(t), -1); return [monthStart(last), last]; } };
const name = (d) => `${adLabel(d)} ${d.slice(0, 4)}`;

export default function Totals({ back }) {
  const { go } = useNav();
  const now = today();
  const [kind, setKind] = useState('week');
  const [own, setOwn] = useState([addDays(now, -29), now]);
  const [pick, setPick] = useState(''); // which end is being chosen
  const [from, to] = kind === 'own' ? own : SPANS[kind](now);
  const live = useLive(`/api/desk/bills-summary?from=${from}&to=${to}`, 60);
  const choose = (d) => { setOwn(pick === 'from' ? [d, d > own[1] ? d : own[1]] : [d < own[0] ? d : own[0], d]); setPick(''); };
  // The file comes as text with the iPad's sign-in; the mark in front makes Excel read Nepali letters and accents right.
  const csv = () => act(async () => { const r = await get(`/api/admin/bills.csv?from=${from}&to=${to}`); await shareFile(`\uFEFF${String(r.text || '').replace(/^\uFEFF/, '')}`, `pick-me-bills-${from}-to-${to}.csv`, 'text/csv'); return true; });
  return (
    <Screen title="Totals" note={from === to ? `${name(from)}, ${bsLabel(from)}` : `${bsLabel(from)} to ${bsLabel(to)}`} back={back} live={live}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.md }}>
        <Seg value={kind} onChange={setKind} options={[['week', '7 days'], ['month', 'This month'], ['before', 'Last month'], ['own', 'Dates']]} />
        {kind === 'own' ? <><Day label="From" day={from} onPress={() => setPick('from')} /><Day label="To" day={to} onPress={() => setPick('to')} /></> : <Txt t="small" c="faint">{kind === 'week' ? '' : 'By the Nepali calendar'}</Txt>}
      </View>
      <Load of={live} rows={5}>{(d) => <Shown d={d} from={from} to={to} onDay={(day) => go('bills', 'main', { day })} />}</Load>
      <Section title="For the accountant" note="Every bill of these days as a table that opens in Excel or Numbers">
        <Btn icon={I.Download} title="Share the bills as a file" onPress={csv} style={{ alignSelf: 'flex-start' }} testID="csv" />
      </Section>
      <Calendar open={Boolean(pick)} day={pick === 'to' ? own[1] : own[0]} title={pick === 'to' ? 'Last day' : 'First day'} onPick={choose} onClose={() => setPick('')} />
    </Screen>
  );
}
function Day({ label, day, onPress }) {
  const C = useC();
  return <Press onPress={onPress} label={`${label} ${name(day)}, ${bsLabel(day)}. Choose another day`} testID={`span-${label.toLowerCase()}`} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: S.md, borderRadius: R.md, backgroundColor: C.card, borderWidth: 1, borderColor: C.line }}><Txt t="tiny" c="faint">{label}</Txt><Txt t="small" style={{ fontWeight: '600' }}>{bsLabel(day)}, {adLabel(day)}</Txt></Press>;
}
function Shown({ d, from, to, onDay }) {
  const C = useC();
  const s = d.sum;
  if (!s.count) return <Section><Empty icon={I.ChartColumn} title="No bills in these days" text="Choose other dates above." /></Section>;
  const days = {}; for (let x = from; x <= to; x = addDays(x, 1)) days[x] = { total: 0 };
  d.days.forEach((v) => { days[v.day] = { total: v.total }; });
  const count = Object.keys(days).length; const long = count > 45;
  const best = d.days.reduce((a, b) => (b.total > a.total ? b : a), d.days[0]);
  const figures = [['In cash', rs(s.cash)], ['Online and card', rs(s.online)], ['Average a bill', rs(Math.round(s.total / s.count))], ['Average a day', rs(Math.round(s.total / d.days.length))], ['Discounts given', rs(s.discount)], ['Cancelled bills', num(s.cancelled)]];
  return (
    <Columns
      left={<>
        <Section title="Taken" note={`${plural(s.count, 'paid bill')} on ${plural(d.days.length, 'day')}`}>
          <Count value={s.total} format={(v) => rs(Math.round(s.total) === v ? s.total : v)} style={[T.hero, { color: C.ink }]} maxFontSizeMultiplier={1.3} />
          {long ? <Months days={d.days} /> : count > 14 ? <Bars height={170} on={best.day} name="Sales day by day" rows={Object.keys(days).map((x) => ({ key: x, value: days[x].total, label: String(Number(x.slice(8))), name: `${weekday(x)}, ${adLabel(x)}` }))} /> : <DayBars days={days} height={170} on={best.day} />}
          <Txt t="small" c="soft">Best day: {weekday(best.day)}, {adLabel(best.day)}, with {rs(best.total)}.</Txt>
        </Section>
        <Section title="Day by day"><Days list={d.days} onDay={onDay} /></Section>
      </>}
      right={<>
        <Section title="How it was paid"><Split parts={Object.entries(s.byPayment).map(([n, value]) => ({ name: n, value }))} order={payColours(Object.keys(s.byPayment))} /></Section>
        <Section><Grid min={130} gap={S.lg}>{figures.map(([n, v]) => <View key={n} accessible><Txt t="small" c="soft">{n}</Txt><Txt t="head" style={{ fontVariant: ['tabular-nums'] }}>{v}</Txt></View>)}</Grid></Section>
      </>}
    />
  );
}
// More than six weeks: a bar for each month, days would be too thin to press.
function Months({ days }) {
  const sums = {}; days.forEach((v) => { const b = BS.toBS(v.day); const k = b ? `${b.y}-${String(b.m).padStart(2, '0')}` : v.day.slice(0, 7); sums[k] = (sums[k] || 0) + v.total; });
  return <Bars height={170} name="Sales by month" rows={Object.keys(sums).sort().map((k, i, all) => { const m = BS.MONTHS[Number(k.slice(5)) - 1]; return { key: k, value: sums[k], label: all.length > 7 ? m.slice(0, 3) : m, name: `${m} ${k.slice(0, 4)}` }; })} />;
}
function Days({ list, onDay }) {
  const [all, setAll] = useState(false);
  const shown = all ? list : list.slice(0, 10);
  return (
    <View>
      {shown.map((v, i) => <Row key={v.day} title={`${weekday(v.day)}, ${adLabel(v.day)}`} sub={`${bsLabel(v.day)}. ${plural(v.count, 'bill')}, cash ${rs(v.cash)}, online ${rs(v.online)}`} value={rs(v.total)} onPress={() => onDay(v.day)} last={i === shown.length - 1} testID={`total-${v.day}`} />)}
      {list.length > shown.length ? <Btn kind="quiet" title={`Show all ${list.length} days`} onPress={() => setAll(true)} /> : null}
    </View>
  );
}
