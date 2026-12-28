// All of the cafe's money for one day: what needs her, what should be in the drawer and why, and every movement.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { S, T, useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { dayOf, plural, time, today } from '../../core/format';
import { Btn, Card, Columns, Count, Empty, IconBtn, Load, Pill, Rise, Row, Screen, Section, Seg, Sheet, Txt } from '../../ui';
import { useNav } from '../../nav/context';
import I from './icons';
import { CASH, DUTIES, NUM, PAYS, apart, bankPath, changedAfter, closedWhen, dayPath, exact, movesOf, openedLine, over, payAsk, startName, unbilledPath, useDay } from './data';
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
  const one = (sign, n, words) => `${sign}${exact(n)}`.replace(/ /g, '\u00a0') + ` ${words}`; // a sum never breaks inside an amount
  const parts = [one('', s.float, startName(s) === 'Morning cash' ? 'in the morning' : 'at the start'), one('+ ', s.sales, 'from guests'), s.drivers ? one('+ ', s.drivers, 'from the rider') : '', s.out ? one('− ', s.out, 'spent') : '', s.deposit ? one('− ', s.deposit, 'to the community bank') : '', s.handed ? one('− ', s.handed, 'to you') : '', one('= ', s.expected, '')].filter(Boolean);
  return <Txt t="small" c="soft">{parts.join('  ')}</Txt>;
}
function Note({ tone = 'warn', children }) {
  const C = useC();
  return <View style={{ flexDirection: 'row', gap: S.sm }}><I.TriangleAlert size={17} color={C[tone]} style={{ marginTop: 1 }} /><Txt t="small" style={{ flex: 1 }}>{children}</Txt></View>;
}
function Figure({ s, isToday, left, changed }) {
  const C = useC();
  if (s.closedAt) {
    return (
      <View style={{ gap: S.xs }}>
        <Txt t="small" c="soft">Counted at {closedWhen(s)} by {s.closedBy}</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, flexWrap: 'wrap' }}><Txt t="hero">{exact(s.counted)}</Txt><Pill tone={apart(s.diff) ? 'bad' : 'ok'} icon={apart(s.diff) ? I.TriangleAlert : I.Check} text={over(s.diff)} style={{ alignSelf: 'center' }} /></View>
        {apart(s.diff) ? <Txt t="small" c="soft">It should have been {exact(s.expected)}.</Txt> : null}
        {changed ? <Txt t="small" c="soft">An entry was changed after this count, so these are the figures of the count.</Txt> : null}
        {isToday && left !== null && left !== undefined && apart(left - s.counted) ? <Txt t="strong" testID="left-now">In the cafe now: {exact(left)}</Txt> : null}
      </View>
    );
  }
  return (
    <View style={{ gap: S.xs }}>
      <Txt t="small" c="soft">{isToday ? 'Should be in the drawer now' : 'Should have been in the drawer at the end of that day. The drawer is still open, not counted yet'}</Txt>
      <Count value={s.expected} format={exact} style={[T.hero, { color: s.expected < 0 ? C.bad : C.ink }]} maxFontSizeMultiplier={1.2} testID="expected" />
      <Txt t="small" c="faint">{openedLine(s)}</Txt>
    </View>
  );
}
function Drawer({ s, earlier, online, isToday, early, due, left, changed, onDo }) {
  return (
    <Card style={{ gap: S.lg }} testID="drawer">
      <View style={{ flexDirection: 'row', gap: S.md, flexWrap: 'wrap' }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260 }}><Figure s={s} isToday={isToday} left={left} changed={changed} /></View>
        {isToday ? (
          <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap', alignSelf: 'flex-start' }}>
            {s.closedAt && earlier ? null : s.closedAt ? <Btn icon={I.Banknote} title="Open the drawer again" onPress={() => onDo('open')} testID="do-open" /> : <Btn kind={due ? 'main' : 'plain'} icon={I.Lock} title="Count and close" onPress={() => onDo('close')} testID="do-close" />}
          </View>) : null}
      </View>
      <Flow drawer={s} online={online} isToday={isToday} />
      <View style={{ gap: S.sm }}>
        <Sum s={s} />
        {s.expected < 0 && !s.closedAt ? <Note tone="bad">More cash went out than came in. The morning count may be too low, a cash bill is missing, or an amount was typed wrong.</Note> : null}
        {s.carry && apart(s.carry.diff) ? <Note>The first count was {exact(Math.abs(s.carry.diff))} {s.carry.diff < 0 ? 'less' : 'more'} than the last evening count left ({exact(s.carry.expected)}).</Note> : null}
        {isToday && early >= 1 ? <Note>{exact(early)} of today's cash bills came before the drawer was opened, so they are not in this figure.</Note> : null}
      </View>
    </Card>
  );
}
function NoDrawer({ isToday, online, cash, carry, onDo }) {
  return (
    <Card style={{ gap: S.lg }} testID="drawer">
      <Empty icon={I.Banknote} title={isToday ? 'The drawer is not open yet' : 'The drawer was not opened on this day'} text={isToday ? `Count the cash that is in it${carry ? `. The last count left ${exact(carry.expected)}` : ''}. From then on the app knows what should be there.` : cash ? `${exact(cash)} came in with cash bills, but nobody counted, so the app cannot say if it was right.` : 'Nobody counted the cash, so there is nothing to compare.'} style={{ paddingVertical: S.md }} />
      {isToday ? <Btn kind="main" icon={I.Banknote} title="Count the morning cash" onPress={() => onDo('open')} style={{ alignSelf: 'center' }} testID="do-open" /> : null}
      {online && online.length ? <Flow drawer={null} online={online} isToday={isToday} /> : null}
    </Card>
  );
}
export default function Money({ params = {}, push }) {
  const now = today();
  const [day, setDay] = useDay(params.day); const [more, setMore] = useState(false); const { go, width } = useNav(); const slim = width < 560;
  const [doing, setDoing] = useState(params.do || ''); const [move, setMove] = useState(null); const [which, setWhich] = useState(0);
  useEffect(() => { if (params.day) setDay(params.day); if (params.do) setDoing(params.do); }, [params.day, params.do, params.at]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setWhich(0), [day]);
  const isToday = day === now;
  const sum = useLive(dayPath(day), isToday ? 30 : 0); const cash = useLive(CASH, 30); const bank = useLive(bankPath(day), isToday ? 60 : 0);
  const du = useLive(DUTIES, 30); const pays = useLive(PAYS, 120).data; const loose = useLive(unbilledPath(day), isToday ? 60 : 0).data;
  const open = cash.data && cash.data.open; const own = (sum.data && sum.data.cash) || [];
  const sessions = isToday && open && !own.some((x) => x.id === open.id) ? [...own, open] : own;
  // Today shows the drawer that is open, also one left open since an earlier day.
  const at = sessions[sessions.length - 1 - which] || null; const shown = isToday && open && at && at.id === open.id ? open : at;
  // Cash bills of today that no drawer of today has in its sum.
  const early = isToday && sum.data && own.length && own.every((x) => dayOf(x.openedAt) === now) ? sum.data.sum.cash - own.reduce((n, x) => n + (open && x.id === open.id ? open : x).sales, 0) : 0;
  const moves = sum.data ? movesOf(sum.data) : [];
  const due = Boolean(du.data && (du.data.closeCash || du.data.staleCash));
  const look = pays ? pays.rows.filter(payAsk).length : 0;
  const drawerCard = () => (shown ? <Drawer s={shown} earlier={which > 0} online={bank.data && bank.data.rows} isToday={isToday} early={early} due={due} left={which ? null : sum.data.left} changed={changedAfter(shown, sum.data)} onDo={setDoing} /> : <NoDrawer isToday={isToday} online={bank.data && bank.data.rows} cash={sum.data.sum.cash} carry={cash.data && cash.data.carry} onDo={setDoing} />);
  return (
    <Screen title="Money" note={isToday ? 'Every rupee in and out of the cafe, and where it should be' : 'An earlier day'} live={[sum, cash, bank, du]} actions={<><DayPick day={day} onChange={setDay} />{isToday ? <>{slim ? <IconBtn icon={I.Ellipsis} label="More" onPress={() => setMore(true)} testID="do-more" /> : <Btn title="More" icon={I.Ellipsis} onPress={() => setMore(true)} testID="do-more" />}<Btn kind={shown && !due ? 'main' : 'plain'} icon={I.ShoppingBasket} title={slim ? 'Expense' : 'Add an expense'} label="Add an expense" onPress={() => setDoing('exp')} testID="do-exp" /></> : null}</>} testID="money">
      {isToday ? <Waiting onCount={setDoing} onOther={(row) => setMove({ ...movesOf({ handovers: [row] })[0], mode: 'other' })} onPay={(ref) => push('fonepay', { ref })} /> : null}
      {sessions.length > 1 ? <Seg value={which} onChange={setWhich} options={sessions.map((x, i) => [sessions.length - 1 - i, `${time(x.openedAt)} to ${x.closedAt ? time(x.closedAt) : 'now'}`])} /> : null}
      <Rise><Load of={sum} rows={5}>{() => (isToday && !cash.data ? <Load of={cash} rows={5}>{drawerCard}</Load> : drawerCard())}</Load></Rise>
      <Columns
        left={(
          <Section title={isToday ? 'Today' : 'That day'} note={sum.data ? `${plural(sum.data.sum.bills, 'paid bill')}, ${exact(sum.data.sum.total)}: ${exact(sum.data.sum.cash)} in cash, ${exact(sum.data.sum.online)} online` : undefined} action="Whole day" onAction={() => push('day', { day })}>
            <Load of={sum} rows={4}>{() => (moves.length ? <Moves list={moves} onOpen={setMove} /> : <Empty icon={I.Coins} title="Nothing written down" text={isToday ? 'Expenses, deposits and cash you take show here, with the name of who wrote them.' : 'No expense, deposit or cash count on this day.'} />)}</Load>
          </Section>)}
        right={(
          <>
            <Section title="Paid online" note="Goes straight to your bank account" action="Last 14 days" onAction={() => push('bank')}>
              <Load of={bank} rows={1}>{(d) => (d.rows.length ? <View>{d.rows.map((r) => <BankRow key={r.payment} day={day} row={r} />)}</View> : <Txt t="small" c="faint">Nothing was paid online {isToday ? 'yet' : 'on this day'}.</Txt>)}</Load>
            </Section>
            {loose && loose.rows.length ? (
              <Section title="Paid orders without a bill" note={loose.missing ? `${exact(loose.missing)} of it is not in the drawer or the online money above` : 'Already counted above'} gap={0} testID="unbilled">
                {loose.rows.slice(0, 6).map((o, i, a) => <Row key={o.id} title={o.name || o.id} sub={`${o.how}, ${time(o.at)}`} right={<Txt t="strong" style={NUM}>{exact(o.total)}</Txt>} onPress={() => go('orders', 'order', { id: o.id })} last={i === a.length - 1} />)}
              </Section>) : null}
            <Card pad={0} style={{ paddingHorizontal: S.lg }}>
              <Row icon={I.QrCode} title="Fonepay" sub={look ? `${plural(look, 'payment')} to look at` : 'Payments, switches and your QR'} onPress={() => push('fonepay')} testID="to-fonepay" />
              <Row icon={I.FileText} title="Day summary" sub="On one page, to share or print" onPress={() => push('day', { day })} testID="to-day" />
              <Row icon={I.ArrowRightLeft} title="All money movements" sub="The last 30 days, by kind" onPress={() => push('history')} testID="to-history" />
              <Row icon={I.ListChecks} title="Who did what" sub="Cancelled bills, discounts, counts" onPress={() => push('log', { day })} last testID="to-log" />
            </Card>
          </>)} />
      <Sheet open={more} onClose={() => setMore(false)} title="Cash that leaves the drawer">
        <View>
          <Row icon={I.Landmark} title="Add a deposit" sub="Cash given to the community bank's collector" onPress={() => { setMore(false); setDoing('dep'); }} testID="do-dep" />
          <Row icon={I.HandCoins} title="Take cash home" sub="It comes off the drawer" onPress={() => { setMore(false); setDoing('hand'); }} last testID="do-hand" />
        </View>
      </Sheet>
      <CountSheet kind={doing === 'open' || doing === 'close' ? doing : ''} onClose={() => setDoing('')} onNext={setDoing} />
      <ExpenseSheet open={doing === 'exp'} onClose={() => setDoing('')} />
      <DepositSheet open={doing === 'dep'} onClose={() => setDoing('')} />
      <HandSheet open={doing === 'hand'} onClose={() => setDoing('')} />
      <EntrySheet move={move} onClose={() => setMove(null)} />
    </Screen>
  );
}
