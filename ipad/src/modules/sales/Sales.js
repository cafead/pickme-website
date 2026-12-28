import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { useLive } from '../../core/live';
import { shareFile, shareFromServer } from '../../core/out';
import { addDays, adLabel, dayName, h12, hourNow, num, plural, rs, weekday } from '../../core/format';
import { useNav } from '../../nav/context';
import { act, Btn, Card, Columns, Count, Empty, Grid, Load, MoreBtn, Rise, Row, SalesCurve, Screen, Section, Seg, Sheet, Txt, Icons as I } from '../../ui';
import { Ads } from './Ads';
import { daysCsv, itemsCsv, partsCsv } from './csv';
import { byFor, group } from './group';
import { query, SOURCES } from './ItemDetail';
import { ItemLine } from './Items';
import { DatesBtn, PeriodBar, nepaliText, spanText, useHeld, usePeriod } from './period';
import { Change, Figure, Shares, WideBars } from './pieces';
import { ReadOut, Trend } from './Trend';
import { WeekMap } from './Week';

const TYPES = { dinein: 'At the cafe', pickup: 'Takeaway and pickup', delivery: 'Delivery' };
// What the days can be set beside. A year before is 364 days, so weekdays stay beside weekdays.
const against = (n) => (n === 1 ? [['before', 'Day before'], ['week', 'Week before'], ['year', 'Year before']] : n >= 360 ? [['before', `${n} days before`]] : [['before', `${n} days before`], ...(n % 7 ? [['week', 'Same weekdays before']] : []), ['year', 'Year before']]);

export default function Sales({ params, push }) {
  const period = usePeriod('today', params);
  const [pick, setPick] = useState('before'); const [share, setShare] = useState(false);
  const choices = against(period.days); const vs = choices.some(([v]) => v === pick) ? pick : 'before'; const q = { from: period.from, to: period.to, vs };
  const live = useHeld(useLive(`/api/admin/sales?${query(q)}`, period.to === period.today ? 60 : 600));
  return (
    <Screen title="Sales" note={[spanText(period.from, period.to), nepaliText(period.from, period.to)].filter(Boolean).join(', ')} live={live} actions={<><DatesBtn period={period} nepali /><Btn title="Share" icon={I.Share} disabled={!live.data || live.old} onPress={() => setShare(true)} testID="share" /></>}>
      <PeriodBar period={period} ids={['today', 'yesterday', 'week', 'month', 'year']} dates={false} />
      <Load of={live} rows={8}>{(d) => <View style={{ gap: S.lg, opacity: live.old ? 0.45 : 1 }} pointerEvents={live.old ? 'none' : 'auto'}><Body d={d} q={q} period={period} push={push} choices={choices} setVs={setPick} /></View>}</Load>
      <ShareSheet open={share} onClose={() => setShare(false)} d={live.data} />
    </Screen>
  );
}

const partsOf = (d, field, names) => d.now[field].map((p) => ({ ...p, name: names ? names[p.key] || p.key : p.key, was: d.was.orders ? (d.was[field].find((o) => o.key === p.key) || {}).total || 0 : undefined }));
const typesOf = (d) => partsOf(d, 'byType', TYPES); const sourcesOf = (d) => partsOf(d, 'bySource', SOURCES).filter((p) => p.key !== 'phone' || p.orders || p.was); const paymentsOf = (d) => partsOf(d, 'byPayment');

function Body({ d, q, period, push, choices, setVs }) {
  const { go } = useNav(); const { now } = d; const was = d.was.orders ? d.was : {}; const goods = d.items.filter((i) => i.qty); const unsold = d.items.filter((i) => i.live && !i.qty).length;
  const items = (key) => push(key ? 'item' : 'items', { ...q, key });
  if (!now.orders && !d.was.orders) return <Card><Empty icon={I.ChartLine} title={d.from === d.to ? 'No sales on this day' : 'No sales in these days'} text="Paid bills and online orders are counted here by themselves. Choose other days to see earlier sales." action="Show the last 30 days" onAction={() => period.choose('month')} /></Card>;
  return (
    <>
      <Rise><Sold d={d} period={period} beside={<View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt t="small" c="soft">Compared with: {(choices.find(([v]) => v === q.vs) || choices[0])[1].toLowerCase()}</Txt>{choices.length > 1 ? <MoreBtn icon={I.ChevronDown} label="Compare with other days" items={choices.filter(([v]) => v !== q.vs).map(([v, title]) => ({ title, onPress: () => setVs(v), testID: `vs-${v}` }))} testID="compare" /> : null}</View>} /></Rise>
      <Rise n={1}>
        <Card>
          <Grid min={150} gap={S.lg}>
            <Figure label="Bills and orders" value={num(now.orders)} now={now.orders} was={was.orders} />
            <Figure label="Average sale" value={rs(now.average)} now={now.average} was={was.average} />
            <Figure label="Items sold" value={num(now.things)} now={now.things} was={was.things} />
            <Figure label="Paid" value={rs(now.paid)} note={now.total - now.paid >= 1 ? `${rs(now.total - now.paid)} not paid yet` : 'All of it is paid'} />
            <Figure label="Discounts given" value={rs(now.discounts)} now={now.discounts} was={was.discounts} calm />
            <Figure label="Delivery fees" value={rs(now.fees)} note="Part of the sales" />
            <Figure label="Table bookings" value={num(now.bookings)} now={now.bookings} was={was.bookings} />
            <Figure label="Cancelled" value={num(now.cancelled)} note={now.cancelled ? 'Open Watch' : 'None'} onPress={now.cancelled ? () => go('watch', 'main', { from: d.from, to: d.to, only: 'all' }) : undefined} />
          </Grid>
        </Card>
      </Rise>
      <Columns
        left={(
          <>
            <Section title="Best sellers" note={unsold ? `${plural(unsold, 'item')} on the menu sold nothing` : 'Everything on the menu sold'} action="All items" onAction={() => items()} bleed gap={S.sm}>
              {goods.length ? <View>{goods.slice(0, 8).map((i, k) => <ItemLine key={i.key} i={i} by="qty" best={k === 0} compare={d.was.orders > 0} top={goods[0].qty} onPress={() => items(i.key)} last={k === Math.min(8, goods.length) - 1} />)}</View> : <Empty icon={I.Utensils} title="Nothing sold yet" text="The first bill of these days starts this list." />}
            </Section>
            <Section title="Menu sections" note="Before discounts"><Shares unit="item" parts={d.sections.map((s) => ({ key: s.name, name: s.name, orders: s.qty, total: s.total, was: d.was.orders ? s.wasTotal : undefined }))} /></Section>
          </>
        )}
        right={(
          <>
            <Section title="Type of sale"><Shares parts={typesOf(d)} /></Section>
            <Section title="Where it was ordered"><Shares parts={sourcesOf(d)} /></Section>
            <Section title="How it was paid">{now.byPayment.length ? <Shares parts={paymentsOf(d)} /> : <Txt t="small" c="faint">Nothing sold in these days.</Txt>}</Section>
          </>
        )}
      />
      <Busy d={d} />
      <Customers d={d} />
      <Ads from={d.from} to={d.to} />
    </>
  );
}

const END = { alignSelf: 'flex-end' };
// The money of these days, and its graph: through the day for one day, over the days for more.
function Sold({ d, period, beside }) {
  const { now, was } = d; const one = d.days === 1; const [view, setView] = useState('line'); const [by, setBy] = useState(''); const [day, setDay] = useState('');
  const use = by || byFor(d.days); const rows = useMemo(() => group({ from: d.from, to: d.to, days: now.days, wasFrom: was.from, wasDays: was.days, by: use }), [d, use, now, was]);
  const live = d.to === d.today; const wasName = one ? dayName(was.from) : spanText(was.from, was.to); const nowName = one ? dayName(d.from) : 'These days';
  const hours = now.hourTotals.map((v, h) => ({ key: h, value: v, label: h12(h).replace(' ', '').toLowerCase(), name: `${h12(h)} to ${h12((h + 1) % 24)}`, more: [['transparent', 'Sales', num(now.hours[h])]] })).filter((r) => (r.key >= 7 && r.key < 21) || r.value);
  const chosen = rows.find((r) => r.key === day); const open = (r) => period.pick(r.from, r.to);
  const units = d.days > 13 ? [['day', 'Days'], ['week', 'Weeks'], ...(d.days > 45 ? [['month', 'Months']] : [])] : [];
  return (
    <Card style={{ gap: S.lg }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md, alignItems: 'flex-start' }}>
        <View style={{ flexGrow: 1, flexBasis: 260 }}>
          <Txt t="small" c="soft">{one ? 'Sold' : `Sold in ${d.days} days, about ${rs(now.total / Math.max(1, Object.keys(now.days).length))} on a day with sales`}</Txt>
          <Txt t="hero" accessibilityLabel={rs(now.total)}><Count value={now.total} /></Txt>
          {was.orders ? <Change now={now.total} was={was.total} than={`${rs(was.total)} ${one ? `on ${weekday(was.from)}, ${adLabel(was.from)}` : `from ${spanText(was.from, was.to)}`}${d.cut ? ', counted up to this hour' : ''}`} /> : d.cut ? <Txt t="small" c="faint">{one ? `By this time on ${weekday(was.from)}, ${adLabel(was.from)}, nothing was sold yet` : 'By this time nothing was sold yet in the days before'}</Txt> : <Txt t="small" c="faint">No sales {one ? `on ${weekday(was.from)}, ${adLabel(was.from)}` : 'in the days before'} to compare with</Txt>}
        </View>
        <Seg small style={END} value={view} onChange={(v) => { setView(v); setDay(''); }} options={[['line', one ? 'Adding up' : 'Line'], ['bars', one ? 'By hour' : 'Bars'], ['list', 'List']]} />
      </View>
      {beside}
      {view === 'line' && one ? <><ReadOut nowName={nowName} wasName={wasName} /><SalesCurve today={now.hourTotals} before={was.wholeHours || was.hourTotals} now={live ? hourNow() : null} todayName={nowName} beforeName={wasName} /></> : null}
      {view === 'line' && !one ? <Trend points={rows} nowName={nowName} wasName={was.orders ? wasName : ''} onPick={setDay} /> : null}
      {view === 'bars' ? <WideBars height={210} on={one ? now.hourTotals.indexOf(Math.max(...now.hourTotals)) : day} rows={one ? hours : rows.map((r) => ({ ...r, more: [['transparent', 'Sales', num(r.orders)], ...(was.orders ? [['transparent', 'Before', rs(r.was)]] : [])] }))} onPick={one ? undefined : setDay} name={one ? 'Sales by hour' : 'Sales over these days'} /> : null}
      {view === 'list' ? <Listed one={one} hours={now} rows={rows} compare={Boolean(was.orders)} onOpen={open} /> : null}
      {units.length ? <Seg small style={END} value={use} onChange={(v) => { setBy(v); setDay(''); }} options={units} /> : null}
      {view !== 'list' && !one && chosen ? <Row icon={I.CalendarDays} title={chosen.name} sub={`${rs(chosen.value)}, ${plural(chosen.orders, 'sale')}`} right={<Btn small title={use === 'day' ? 'Open this day' : use === 'week' ? 'Open this week' : 'Open this month'} onPress={() => open(chosen)} testID="open-day" />} last /> : null}
    </Card>
  );
}
function Listed({ one, hours, rows, compare, onOpen }) {
  const [many, setMany] = useState(14);
  if (one) { const on = hours.hours.map((n, h) => ({ n, h })).filter((r) => r.n); return <View>{on.map((r, i) => <Row key={r.h} title={`${h12(r.h)} to ${h12((r.h + 1) % 24)}`} sub={plural(r.n, 'sale')} value={rs(hours.hourTotals[r.h])} last={i === on.length - 1} />)}</View>; }
  const list = [...rows].reverse();
  return <View>{list.slice(0, many).map((r, i) => <Row key={r.key} title={r.name} sub={`${plural(r.orders, 'sale')}${compare ? `, ${rs(r.was)} before` : ''}`} value={rs(r.value)} onPress={() => onOpen(r)} last={i === Math.min(many, list.length) - 1} />)}{list.length > many ? <Btn kind="quiet" title={`Show ${Math.min(30, list.length - many)} more`} onPress={() => setMany(many + 30)} /> : null}</View>;
}
// Busiest hours, and for a week or more the weekdays too.
function Busy({ d }) {
  const { hours, orders } = d.now; if (!orders) return null; const best = hours.indexOf(Math.max(...hours)); const on = hours.map((n, h) => (n ? h : -1)).filter((h) => h >= 0); const a = Math.min(7, ...on); const b = Math.max(21, ...on.map((h) => h + 1));
  const bars = <Section title="Busiest hours" note={`Most sales between ${h12(best)} and ${h12((best + 1) % 24)}`}><WideBars height={180} format={num} on={best} name="Sales by hour" rows={hours.slice(a, b).map((v, i) => ({ key: i + a, value: v, label: h12(i + a).replace(' ', '').toLowerCase(), name: `${h12(i + a)} to ${h12((i + a + 1) % 24)}`, what: 'Sales' }))} /></Section>;
  if (d.days < 7) return bars;
  const full = d.week.days.map((n, w) => ({ w, n, total: d.week.totals[w].reduce((x, y) => x + y, 0) })).filter((x) => x.n).sort((x, y) => y.total - x.total); const name = (w) => weekday(addDays('2026-01-04', w));
  return (
    <>
      {bars}
      <Section title="The week" note={full.length > 1 ? `Best day: ${name(full[0].w)}, about ${rs(full[0].total)}. Quietest: ${name(full[full.length - 1].w)}, about ${rs(full[full.length - 1].total)}.` : ''}><WeekMap week={d.week} /></Section>
    </>
  );
}
function Customers({ d }) {
  const { now } = d; const was = d.was.orders ? d.was : { points: {} }; const g = now.guests;
  return (
    <Section title="Customers and points">
      <Grid min={150} gap={S.lg}>
        <Figure label="New accounts" value={num(now.accounts)} now={now.accounts} was={was.accounts} note={`${num(d.accounts)} in all`} />
        <Figure label="Known guests" value={num(g.known)} note={g.known ? `left a phone number, ${g.again} had bought before` : 'nobody left a phone number'} />
        <Figure label="Points given" value={num(now.points.earned)} now={now.points.earned} was={was.points.earned} note={now.points.extra ? `and ${num(now.points.extra)} extra (gifts, referrals, changes)` : ''} />
        <Figure label="Points used" value={num(now.points.spent)} now={now.points.spent} was={was.points.spent} calm />
        <Figure label="Points held now" value={num(d.owed.owed)} note={`worth ${rs(d.owed.value)}`} />
      </Grid>
    </Section>
  );
}
function ShareSheet({ open, onClose, d }) {
  if (!d) return null;
  const name = (what) => `Pick Me ${what} ${d.from}${d.to === d.from ? '' : ` to ${d.to}`}.csv`; const send = (text, what) => act(() => shareFile(text, name(what), 'text/csv'));
  return (
    <Sheet open={open} onClose={onClose} title="Share as a file">
      <Txt t="small" c="soft">CSV files for {spanText(d.from, d.to)}. Numbers and Excel open them.</Txt>
      <Card pad={S.lg} style={{ paddingVertical: S.xs }}>
        <Row icon={I.CalendarDays} title="Day by day" sub="Bills and orders and money of each day, beside the days before" onPress={() => send(daysCsv(d), 'sales by day')} testID="csv-days" />
        <Row icon={I.Utensils} title="Items" sub="Everything on the menu with how much it sold" onPress={() => send(itemsCsv(d), 'items sold')} testID="csv-items" />
        <Row icon={I.ChartPie} title="Groups" sub="By type, place, payment and menu section" onPress={() => send(partsCsv(d, [['Type of sale', typesOf(d)], ['Where it was ordered', sourcesOf(d)], ['How it was paid', paymentsOf(d)]]), 'sales by group')} testID="csv-parts" />
        <Row icon={I.FileText} title="Every bill" sub="For the accountant. Bills only, by the day they were made. Online orders without a bill are not in it." onPress={() => act(() => shareFromServer(`/api/admin/bills.csv?from=${d.from}&to=${d.to}`, name('bills')))} last testID="csv-bills" />
      </Card>
    </Sheet>
  );
}
