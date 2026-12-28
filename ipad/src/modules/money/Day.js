// One day on one page, for reading, sharing or paper. The same figures as the 8 PM email.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { get } from '../../core/api';
import { useLive } from '../../core/live';
import { useNav } from '../../nav/context';
import { printHtml, sharePdf, shareText } from '../../core/out';
import { adLabel, bsLabel, dayName, dayOf, plural, time, today, weekday } from '../../core/format';
import { act, Btn, Card, Columns, Empty, Line, Load, MoreBtn, Pill, Row, Screen, Section, Split, Txt } from '../../ui';
import I from './icons';
import { CASH, NUM, apart, changedAfter, closedWhen, dayPath, exact, movesOf, over, spentOf, startName, useDay } from './data';
import { payColours } from '../bills/data';
import DayPick from './DayPick';
import EntrySheet from './Entry';
import Moves from './Moves';

const Fact = ({ name, value, tone, strong }) => <View style={{ flexDirection: 'row', gap: S.md, alignItems: 'baseline' }}><Txt t={strong ? 'strong' : 'body'} c={strong ? 'ink' : 'soft'} style={{ flex: 1 }}>{name}</Txt><Txt t="strong" c={tone || 'ink'} style={NUM}>{value}</Txt></View>;
const minus = (n) => `− ${exact(n)}`;

function Sales({ d }) {
  const { sum } = d; const kinds = [['dinein', 'At a table'], ['pickup', 'Taken away'], ['delivery', 'Delivered']].filter(([k]) => sum.byType[k]);
  return (
    <Section title="Sales">
      <View><Txt t="hero">{exact(sum.total)}</Txt><Txt c="soft">{plural(sum.bills, 'paid bill')}{kinds.length ? `: ${kinds.map(([k, w]) => `${sum.byType[k]} ${w.toLowerCase()}`).join(', ')}` : ''}</Txt></View>
      <Split parts={Object.entries(sum.byPayment).map(([name, value]) => ({ name, value }))} order={payColours(Object.keys(sum.byPayment))} format={exact} />
      {sum.noBill && sum.noBill.count ? <Fact name={`${plural(sum.noBill.count, 'paid order')} without a bill, not in this figure`} value={exact(sum.noBill.total)} /> : null}
      {sum.discount || sum.deliveryFees || sum.cancelled ? <Line /> : null}
      {sum.discount ? <Fact name="Discounts given" value={exact(sum.discount)} /> : null}
      {sum.deliveryFees ? <Fact name="Delivery fees, inside the sales" value={exact(sum.deliveryFees)} /> : null}
      {sum.cancelled ? <Fact name="Cancelled bills" value={String(sum.cancelled)} tone="bad" /> : null}
    </Section>
  );
}
function CashMatch({ d, isToday, go }) {
  const list = d.cash; const cash = useLive(isToday && !list.length ? CASH : null).data; const old = cash && cash.open && dayOf(cash.open.openedAt) < d.day ? cash.open : null;
  return (
    <Section title="Cash match">
      {list.length ? list.map((s, i) => (
        <View key={s.id} style={{ gap: S.sm }}>
          {i ? <Line /> : null}
          <Fact name={`${startName(s)}, ${time(s.openedAt)}`} value={exact(s.float)} />
          <Fact name="Cash from guests" value={exact(s.sales)} />
          {s.drivers ? <Fact name="From the rider" value={exact(s.drivers)} /> : null}
          {spentOf(s) ? <Fact name="Spent for the cafe" value={minus(spentOf(s))} /> : null}
          {s.given ? <Fact name="Given back to customers" value={minus(s.given)} /> : null}
          {s.deposit ? <Fact name="To the community bank" value={minus(s.deposit)} /> : null}
          {s.handed ? <Fact name="To you" value={minus(s.handed)} /> : null}
          <Line />
          <Fact name="Should be in the drawer" value={exact(s.expected)} strong />
          {s.closedAt ? <><Fact name={`Counted by ${s.closedBy}, ${closedWhen(s)}`} value={exact(s.counted)} /><Pill tone={apart(s.diff) ? 'bad' : 'ok'} icon={apart(s.diff) ? I.TriangleAlert : I.Check} text={over(s.diff)} />{changedAfter(s, d) ? <Txt t="small" c="soft">A bill or an entry of this day was changed after the count. These figures are those of the count.</Txt> : null}</> : <Pill tone="warn" text={isToday ? 'Not counted yet' : 'Still open, not counted yet'} />}
        </View>)) : old ? <><Txt c="soft">The drawer of {adLabel(dayOf(old.openedAt))} is still open. Count and close it, then count today's cash.</Txt><Btn icon={I.Lock} title="Count and close" onPress={() => go('money', 'main', { do: 'close', at: Date.now() })} style={{ alignSelf: 'flex-start' }} testID="day-close" /></> : <Txt c="soft">The drawer was not opened, so the cash cannot be matched.</Txt>}
      {d.left !== null && d.left !== undefined ? <><Line /><Fact name="Change left in the cafe now" value={exact(d.left)} strong /></> : null}
    </Section>
  );
}
function Look({ d, go }) {
  const cancelled = d.log.filter((r) => ['cancel', 'remove', 'refund'].includes(r.kind));
  if (!cancelled.length && !d.waiting.length && !d.handLate.length) return null;
  const owed = d.waiting.reduce((n, b) => n + b.total, 0);
  return (
    <Section title="To look at">
      <View>
        {d.waiting.length ? <Row icon={I.Clock} tone="warn" title={`${plural(d.waiting.length, 'bill')} still to be paid`} sub={d.waiting.slice(0, 4).map((b) => `${b.no}${b.name ? ` ${b.name}` : b.table ? ` table ${b.table}` : ''}`).join(', ')} value={exact(owed)} onPress={() => go('bills')} last={!cancelled.length && !d.handLate.length} /> : null}
        {d.handLate.map((h, i, a) => <Row key={h.id} icon={I.HandCoins} title="Handed to you the evening before" sub={`${h.name}, ${time(h.at)}${h.got ? '' : ', not received yet'}`} value={exact(h.amount)} last={i === a.length - 1 && !cancelled.length} />)}
        {cancelled.map((r, i, a) => <Row key={r.at} icon={I.CircleX} tone="bad" title={r.text} sub={`${r.name}, ${time(r.at)}`} value={r.amount ? exact(r.amount) : undefined} last={i === a.length - 1} />)}
      </View>
    </Section>
  );
}
// What was sold, by whom, and what is running low.
function Sold({ d, go }) {
  return (
    <>
      {d.best.length ? <Section title="Sold most">{d.best.map((b) => <Fact key={b.name} name={b.name} value={String(b.qty)} />)}</Section> : null}
      {d.byStaff.length ? <Section title="Who made the bills">{d.byStaff.map((b) => <Fact key={b.name} name={`${b.name}, ${plural(b.bills, 'bill')}`} value={exact(b.total)} />)}</Section> : null}
      {d.stock.length ? <Section title="Running low" action="Open stock" onAction={() => go('stock')}>{d.stock.map((v) => <Fact key={v.name} name={v.name} value={`${v.left} left`} />)}</Section> : null}
    </>
  );
}
export default function Day({ params = {}, push, back }) {
  const [day, setDay] = useDay(params.day); const [move, setMove] = useState(null);
  const { go, width } = useNav(); const narrow = width < 700; const isToday = day === today();
  const live = useLive(dayPath(day), isToday ? 60 : 0);
  const name = `Pick Me Cafe ${day}`;
  const paper = async () => (await get(`/api/desk/summary.html?day=${day}`)).text;
  const print = () => act(async () => printHtml(await paper())); const pdf = () => act(async () => sharePdf(await paper(), name));
  return (
    <Screen title={isToday ? 'Today' : weekday(day)} note={`${adLabel(day)}, ${bsLabel(day)}`} back={back} live={live} testID="day" actions={(
      <>
        <DayPick day={day} onChange={setDay} />
        {narrow ? <MoreBtn items={[{ title: 'Print', icon: I.Printer, onPress: print }, { title: 'Share as a PDF', icon: I.FileText, onPress: pdf }]} testID="day-more" /> : <><Btn icon={I.Printer} title="Print" onPress={print} testID="day-print" /><Btn icon={I.FileText} title="PDF" onPress={pdf} testID="day-pdf" /></>}
        <Btn kind="main" icon={I.Share} title="Share" onPress={() => act(async () => shareText((await get(`/api/desk/summary.txt?day=${day}`)).text))} testID="day-share" />
      </>)}>
      <Load of={live} rows={8}>{(d) => {
        const out = movesOf({ expenses: d.expenses, deposits: d.deposits, handovers: d.handovers, back: d.back });
        const quiet = !d.sum.bills && !d.cash.length && !out.length && !d.orders.count;
        if (quiet) return <Card><Empty icon={I.CalendarDays} title={`Nothing happened on ${dayName(day)}`} text="No bill, no order and no cash count is written down for this day." /></Card>;
        return (
          <Columns share={1.15}
            left={<><Sales d={d} /><Look d={d} go={go} /><Section title="Money out" note={out.length ? undefined : 'Nothing written down'}>{out.length ? <Moves list={out} onOpen={setMove} /> : null}</Section><Sold d={d} go={go} /></>}
            right={(
              <>
                <CashMatch d={d} isToday={isToday} go={go} />
                {d.online.length ? <Section title="Paid online">{d.online.map((r) => <Fact key={r.payment} name={`${r.payment}, ${r.seen ? 'seen in the bank' : r.before ? `${exact(r.total - r.before.total)} of it not checked` : 'not checked'}`} value={exact(r.total)} />)}</Section> : null}
                {d.orders.count ? <Section title="Online orders" action="Open" onAction={() => go('orders')}><Fact name={[`${d.orders.done} done`, d.orders.cancelled ? `${d.orders.cancelled} cancelled` : ''].filter(Boolean).join(', ')} value={plural(d.orders.count, 'order')} /><Fact name="Worth, without cancelled ones" value={exact(d.orders.total)} /></Section> : null}
                {d.sum.discounts.length ? <Section title="Discounts">{d.sum.discounts.map((v, i) => <View key={`${v.no}${i}`} style={{ gap: S.xxs }}><Fact name={v.reason || 'No reason written'} value={exact(v.amount)} /><Txt t="small" c="faint">{v.no}, by {v.by}{v.percent ? `, ${v.percent}%` : ''}</Txt></View>)}</Section> : null}
              </>)} />
        );
      }}</Load>
      <Btn kind="quiet" title="Who did what on this day" onPress={() => push('log', { day })} style={{ alignSelf: 'flex-start' }} />
      <EntrySheet move={move} onClose={() => setMove(null)} />
    </Screen>
  );
}
