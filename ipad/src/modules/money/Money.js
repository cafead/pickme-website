// All of the cafe's money for one day: what needs her, what should be in the drawer and why, and every movement.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { S, T, useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { dayOf, plural, rs, time, today } from '../../core/format';
import { Btn, Card, Columns, Count, Empty, Load, Pill, Rise, Row, Screen, Section, Seg, Txt } from '../../ui';
import I from './icons';
import { CASH, DUTIES, PAYS, apart, bankPath, dayPath, movesOf, openedLine, over, payAsk, startName } from './data';
import DayPick from './DayPick';
import Flow from './Flow';
import Moves from './Moves';
import Waiting from './Waiting';
import CountSheet from './Count';
import EntrySheet from './Entry';
import { DepositSheet, ExpenseSheet, HandSheet } from './Forms';
import { BankRow } from './Bank';

// 2,000 morning cash + 5,535 from guests − 160 expenses … in words, so the big figure is never a riddle.
function Sum({ s }) {
  const one = (sign, n, words) => `${sign}${rs(n)}`.replace(/ /g, '\u00a0') + ` ${words}`; // a sum never breaks inside an amount
  const parts = [one('', s.float, startName(s) === 'Morning cash' ? 'in the morning' : 'at the start'), one('+ ', s.sales, 'from guests'), s.drivers ? one('+ ', s.drivers, 'from the rider') : '', s.out ? one('− ', s.out, 'spent') : '', s.deposit ? one('− ', s.deposit, 'to the community bank') : '', s.handed ? one('− ', s.handed, 'to you') : '', one('= ', s.expected, '')].filter(Boolean);
  return <Txt t="small" c="soft">{parts.join('  ')}</Txt>;
}
function Note({ tone = 'warn', children }) {
  const C = useC();
  return <View style={{ flexDirection: 'row', gap: S.sm }}><I.TriangleAlert size={17} color={C[tone]} style={{ marginTop: 1 }} /><Txt t="small" style={{ flex: 1 }}>{children}</Txt></View>;
}
function Figure({ s, isToday }) {
  const C = useC();
  if (s.closedAt) {
    return (
      <View style={{ gap: S.xs }}>
        <Txt t="small" c="soft">Counted at {time(s.closedAt)} by {s.closedBy}</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, flexWrap: 'wrap' }}><Txt t="hero">{rs(s.counted)}</Txt><Pill tone={apart(s.diff) ? 'bad' : 'ok'} icon={apart(s.diff) ? I.TriangleAlert : I.Check} text={over(s.diff)} style={{ alignSelf: 'center' }} /></View>
        {apart(s.diff) ? <Txt t="small" c="soft">It should have been {rs(s.expected)}.</Txt> : null}
      </View>
    );
  }
  return (
    <View style={{ gap: S.xs }}>
      <Txt t="small" c="soft">{isToday ? 'Should be in the drawer now' : 'Should be in the drawer. It was never counted'}</Txt>
      <Count value={s.expected} style={[T.hero, { color: s.expected < 0 ? C.bad : C.ink }]} maxFontSizeMultiplier={1.2} testID="expected" />
      <Txt t="small" c="faint">{openedLine(s)}</Txt>
    </View>
  );
}
function Drawer({ s, online, isToday, dayCash, due, onDo }) {
  return (
    <Card style={{ gap: S.lg }} testID="drawer">
      <View style={{ flexDirection: 'row', gap: S.md, flexWrap: 'wrap' }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260 }}><Figure s={s} isToday={isToday} /></View>
        {isToday ? (
          <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap', alignSelf: 'flex-start' }}>
            {s.closedAt ? <Btn icon={I.Banknote} title="Open the drawer again" onPress={() => onDo('open')} testID="do-open" /> : <Btn kind={due ? 'main' : 'plain'} icon={I.Lock} title="Count and close" onPress={() => onDo('close')} testID="do-close" />}
          </View>) : null}
      </View>
      <Flow drawer={s} online={online} isToday={isToday} />
      <View style={{ gap: S.sm }}>
        <Sum s={s} />
        {s.expected < 0 && !s.closedAt ? <Note tone="bad">More cash went out than came in. The morning count may be too low, or a cash bill is missing.</Note> : null}
        {s.carry && apart(s.carry.diff) ? <Note>The first count was {rs(Math.abs(s.carry.diff))} {s.carry.diff < 0 ? 'less' : 'more'} than the last evening count left ({rs(s.carry.expected)}).</Note> : null}
        {isToday && !s.closedAt && dayCash - s.sales >= 1 ? <Note>{rs(dayCash - s.sales)} of today's cash bills came before the drawer was opened, so they are not in this figure.</Note> : null}
      </View>
    </Card>
  );
}
function NoDrawer({ isToday, online, cash, carry, onDo }) {
  return (
    <Card style={{ gap: S.lg }} testID="drawer">
      <Empty icon={I.Banknote} title={isToday ? 'The drawer is not open yet' : 'The drawer was not opened on this day'} text={isToday ? `Count the cash that is in it${carry ? `. The last count left ${rs(carry.expected)}` : ''}. From then on the app knows what should be there.` : cash ? `${rs(cash)} came in with cash bills, but nobody counted, so the app cannot say if it was right.` : 'Nobody counted the cash, so there is nothing to compare.'} style={{ paddingVertical: S.md }} />
      {isToday ? <Btn kind="main" icon={I.Banknote} title="Count the morning cash" onPress={() => onDo('open')} style={{ alignSelf: 'center' }} testID="do-open" /> : null}
      {online && online.length ? <Flow drawer={null} online={online} isToday={isToday} /> : null}
    </Card>
  );
}
export default function Money({ params = {}, push }) {
  const now = today();
  const [day, setDay] = useState(params.day || now); const [doing, setDoing] = useState(params.do || ''); const [move, setMove] = useState(null); const [which, setWhich] = useState(0);
  useEffect(() => { if (params.day) setDay(params.day); if (params.do) setDoing(params.do); }, [params.day, params.do, params.at]);
  useEffect(() => setWhich(0), [day]);
  const isToday = day === now;
  const sum = useLive(dayPath(day), isToday ? 30 : 0); const cash = useLive(CASH, 30); const bank = useLive(bankPath(day), isToday ? 60 : 0);
  const du = useLive(DUTIES, 30); const pays = useLive(PAYS, 120).data;
  const open = cash.data && cash.data.open; const sessions = (sum.data && sum.data.cash) || [];
  // Today shows the drawer that is open, also one left open since an earlier day.
  const shown = isToday && open ? open : sessions[sessions.length - 1 - which] || null;
  const moves = sum.data ? movesOf(sum.data) : [];
  const due = Boolean(du.data && (du.data.closeCash || du.data.staleCash));
  const look = pays ? pays.rows.filter(payAsk).length : 0;
  const drawerCard = () => (shown ? <Drawer s={shown} online={bank.data && bank.data.rows} isToday={isToday} dayCash={dayOf(shown.openedAt) === now && sessions.length === 1 ? sum.data.sum.cash : 0} due={due} onDo={setDoing} /> : <NoDrawer isToday={isToday} online={bank.data && bank.data.rows} cash={sum.data.sum.cash} carry={cash.data && cash.data.carry} onDo={setDoing} />);
  return (
    <Screen title="Money" note={isToday ? 'Every rupee in and out of the cafe, and where it should be' : 'An earlier day'} live={[sum, cash, bank, du]} actions={<DayPick day={day} onChange={setDay} />} testID="money">
      {isToday ? (
        <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}>
          <Btn kind={shown && !due ? 'main' : 'plain'} icon={I.ShoppingBasket} title="Add an expense" onPress={() => setDoing('exp')} testID="do-exp" />
          <Btn icon={I.Landmark} title="Add a deposit" onPress={() => setDoing('dep')} testID="do-dep" />
          <Btn icon={I.HandCoins} title="Take cash home" onPress={() => setDoing('hand')} testID="do-hand" />
        </View>) : null}
      {isToday ? <Waiting onCount={setDoing} onOther={(row) => setMove(movesOf({ handovers: [row] })[0])} onPay={(ref) => push('fonepay', { ref })} /> : null}
      {!isToday && sessions.length > 1 ? <Seg value={which} onChange={setWhich} options={sessions.map((x, i) => [sessions.length - 1 - i, `${time(x.openedAt)} to ${x.closedAt ? time(x.closedAt) : 'now'}`])} /> : null}
      <Rise><Load of={sum} rows={5}>{() => (isToday && !cash.data ? <Load of={cash} rows={5}>{drawerCard}</Load> : drawerCard())}</Load></Rise>
      <Columns
        left={(
          <Section title={isToday ? 'Today' : 'That day'} note={sum.data ? `${plural(sum.data.sum.bills, 'paid bill')}, ${rs(sum.data.sum.total)}: ${rs(sum.data.sum.cash)} in cash, ${rs(sum.data.sum.online)} online` : undefined} action="Whole day" onAction={() => push('day', { day })}>
            <Load of={sum} rows={4}>{() => (moves.length ? <Moves list={moves} onOpen={setMove} /> : <Empty icon={I.Coins} title="Nothing written down" text={isToday ? 'Expenses, deposits and cash you take show here, with the name of who wrote them.' : 'No expense, deposit or cash count on this day.'} />)}</Load>
          </Section>)}
        right={(
          <>
            <Section title="Paid online" note="Goes straight to your bank account" action="Last 14 days" onAction={() => push('bank')}>
              <Load of={bank} rows={1}>{(d) => (d.rows.length ? <View>{d.rows.map((r) => <BankRow key={r.payment} day={day} row={r} />)}</View> : <Txt t="small" c="faint">Nothing was paid online {isToday ? 'yet' : 'on this day'}.</Txt>)}</Load>
            </Section>
            <Card pad={0} style={{ paddingHorizontal: S.lg }}>
              <Row icon={I.QrCode} title="Fonepay" sub={look ? `${plural(look, 'payment')} to look at` : 'Payments, switches and your QR'} onPress={() => push('fonepay')} testID="to-fonepay" />
              <Row icon={I.FileText} title="Day summary" sub="On one page, to share or print" onPress={() => push('day', { day })} testID="to-day" />
              <Row icon={I.ArrowRightLeft} title="All money movements" sub="The last 30 days, by kind" onPress={() => push('history')} testID="to-history" />
              <Row icon={I.ListChecks} title="Who did what" sub="Cancelled bills, discounts, counts" onPress={() => push('log', { day })} last testID="to-log" />
            </Card>
          </>)} />
      <CountSheet kind={doing === 'open' || doing === 'close' ? doing : ''} onClose={() => setDoing('')} onNext={setDoing} />
      <ExpenseSheet open={doing === 'exp'} onClose={() => setDoing('')} />
      <DepositSheet open={doing === 'dep'} onClose={() => setDoing('')} />
      <HandSheet open={doing === 'hand'} onClose={() => setDoing('')} />
      <EntrySheet move={move} onClose={() => setMove(null)} />
    </Screen>
  );
}
