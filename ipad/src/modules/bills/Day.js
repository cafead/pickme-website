// The day at a glance: what was taken and how, what was given away, what still waits for money, and orders without a bill.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S, T, useC } from '../../core/theme';
import { dayName, dayOf, lines, num, plural, time } from '../../core/format';
import { act, Btn, Grid, Row, Section, Txt, Icons as I } from '../../ui';
import { Count, Split } from '../../charts';
import { useNav } from '../../nav/context';
import { again, byPart, countsOn, numbersOf, payAt, payColours, taken, TYPE, typeOf, usePaper, WAITS, rs } from './data';
import { reportRows } from './rows';
import { pdfRows, printRows } from './print';
import { usePaidIn } from './paidIn';
import { isPaid, MakeBill, Settle } from './Settle';

export function DayCard({ d }) {
  const C = useC();
  const paper = usePaper();
  const s = d.summary;
  const good = [...d.bills.filter((b) => countsOn(b, d.date)), ...(d.older || [])]; // the bills this day's money is made of
  const kinds = ['dinein', 'pickup', 'delivery'].map((t) => [t, good.filter((b) => typeOf(b) === t).length]).filter(([, n]) => n);
  const parts = byPart(good.map((b) => ({ ...b, at: b.paidAt || b.at })));
  const small = [['Discounts', rs(s.discount), 'given'], ['Delivery fees', rs(s.deliveryFees), 'in the total'], ['Points used', num(s.pointsUsed), 'instead of money'], ['Cancelled', num(s.cancelled), s.cancelled ? rs(s.cancelledTotal) : 'none']];
  const rows = () => reportRows(d, paper.setup.data, paper.web.data);
  return (
    <Section title={`Taken ${dayName(d.date) === 'Today' ? 'today' : dayName(d.date) === 'Yesterday' ? 'yesterday' : 'that day'}`} note={s.count ? `${plural(s.count, 'bill')} paid${numbersOf(d).length ? `, ${numbersOf(d).join(' to ')}` : ''}${(d.older || []).length ? `, ${d.older.length} of them made earlier` : ''}` : d.bills.length ? 'No bill was paid' : dayName(d.date) === 'Today' ? 'No bills yet today' : 'No bills that day'} testID="day-card">
      <Count value={s.total} format={(v) => rs(Math.round(s.total) === v ? s.total : v)} style={[T.hero, { color: C.ink }]} maxFontSizeMultiplier={1.3} />
      <Split parts={Object.entries(s.byPayment).map(([name, value]) => ({ name, value }))} order={payColours(Object.keys(s.byPayment))} />
      {kinds.length ? <Txt t="small" c="soft">{kinds.map(([t, n]) => `${TYPE[t]} ${n}`).join(', ')}{parts.length > 1 ? `. ${parts.slice().reverse().map((p) => `${p.name} ${rs(taken(p.rows, d.date))}`).join(', ')}.` : '.'}</Txt> : null}
      <Grid min={184} gap={S.md}>{[small.slice(0, 2), small.slice(2)].map((pair) => <View key={pair[0][0]} style={{ flexDirection: 'row', gap: S.md }}>{pair.map(([name, value, note]) => <View key={name} accessible style={{ flex: 1, gap: S.xxs }}><Txt t="small" c="soft" numberOfLines={1}>{name}</Txt><Txt t="head" c={name === 'Cancelled' && s.cancelled ? 'bad' : 'ink'} style={{ fontVariant: ['tabular-nums'] }}>{value}</Txt><Txt t="tiny" c="faint">{note}</Txt></View>)}</View>)}</Grid>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <Btn icon={I.Printer} title="Print the day's report" disabled={!paper.ready} onPress={() => act(async () => { await printRows(rows(), paper.setup.data, { title: `Report ${d.date}` }); return true; })} testID="day-print" />
        <Btn kind="quiet" icon={I.Share} title="Share as a PDF" disabled={!paper.ready} onPress={() => act(async () => { await pdfRows(rows(), paper.setup.data, `Pick Me Cafe ${d.date}`); return true; })} testID="day-pdf" />
      </View>
    </Section>
  );
}
// Bills of any day that nobody has paid yet.
export function Waiting({ d, onOpen }) {
  const [pay, setPay] = useState(null);
  const paidIn = usePaidIn().rows;
  const list = d.summary.waiting;
  if (!list.length) return null;
  return (
    <Section title="Waiting for the payment" note={`${plural(list.length, 'bill')}, ${rs(list.reduce((t, b) => t + b.total, 0))}`} testID="waiting">
      <View>{list.map((b, i) => (
        <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
          <Row icon={b.payWhen === 'delivery' ? I.Bike : I.Clock} tone="warn" title={b.name || (b.table ? `Table ${b.table}` : b.no)} value={rs(b.total)} sub={`${b.no}, ${WAITS[b.payWhen] ? WAITS[b.payWhen].toLowerCase() : payAt(b)}, ${dayName(dayOf(b.at)).toLowerCase() === 'today' ? time(b.at) : dayName(dayOf(b.at))}`} onPress={() => onOpen(b.id)} last={i === list.length - 1} style={{ flex: 1 }} testID={`wait-${b.no}`} />
          <Btn small kind="plain" title={paidIn[`bill:${b.id}`] ? 'Save the payment' : 'Take payment'} label={`Take the payment of ${b.no}`} onPress={() => setPay(b)} testID={`take-${b.no}`} />
        </View>))}</View>
      <Settle bill={pay} onClose={() => setPay(null)} />
    </Section>
  );
}
// Orders from the website or the app that day which have no bill yet.
export function NoBill({ d, onOpen, onOrder }) {
  const { width } = useNav(); const slim = width < 560; // the button under the words, so the dishes can be read
  const [make, setMake] = useState(null); // asked for again on opening: it can be paid online meanwhile
  const list = d.orders.filter((o) => o.status !== 'cancelled'); const off = d.orders.length - list.length;
  if (!d.orders.length) return null;
  return (
    <Section title="Online orders without a bill" note={off ? `${plural(off, 'cancelled order')} left out` : undefined} testID="no-bill">
      {list.length ? <View>{list.map((o, i) => (
        <View key={o.id} style={slim ? { paddingBottom: S.md } : { flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
          <Row plain={slim} lines={slim ? 6 : 2} icon={o.type === 'delivery' ? I.Bike : o.type === 'pickup' ? I.ShoppingBasket : I.Utensils} title={o.name || (o.tableNo ? `Table ${o.tableNo}` : TYPE[o.type])} sub={`${time(o.createdAt)}, ${rs(o.total)}, ${isPaid(o) ? 'paid' : 'not paid'}. ${lines(o.lines)}`} onPress={() => onOrder(o.id)} last={slim || i === list.length - 1} style={slim ? null : { flex: 1 }} testID={`order-${o.id}`} />
          <Btn small title="Make the bill" label={`Make the bill of ${o.name || o.id}`} onPress={() => { setMake(o); again(); }} style={slim ? { alignSelf: 'flex-start', marginLeft: S.xl + S.md } : null} testID={`make-${o.id}`} />
        </View>))}</View> : <Txt t="small" c="soft">Only cancelled orders.</Txt>}
      <MakeBill order={make && (d.orders.find((o) => o.id === make.id) || make)} onClose={() => setMake(null)} onMade={(id) => { again(); onOpen(id); }} />
    </Section>
  );
}
