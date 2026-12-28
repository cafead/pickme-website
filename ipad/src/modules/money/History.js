// Every expense, deposit, handover and cash count of the last weeks, by day, with what came in beside it.
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { useLive } from '../../core/live';
import { shareFile } from '../../core/out';
import { addDays, adLabel, dayName, dayOf, plural, today } from '../../core/format';
import { act, Btn, Bars, Card, Chips, Columns, Empty, Load, Screen, SearchBox, Section, Seg, Toggle, Txt } from '../../ui';
import I from './icons';
import { CASH, NUM, exact, movesOf, noteOf, unbilledPath } from './data';
import EntrySheet from './Entry';
import { MoveRow } from './Moves';

const KINDS = [['all', 'All'], ['exp', 'Expenses'], ['dep', 'Deposits'], ['hand', 'To you'], ['back', 'Given back'], ['count', 'Cash counts']];
const real = (list) => list.filter((m) => !m.off && !m.still);
const cell = (v) => `"${String(v === undefined || v === null ? '' : v).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
// For a spreadsheet: one line for each movement, amounts as plain numbers (money out below zero).
const csv = (list) => [['Day', 'Time (Nepal)', 'What', 'Kind', 'Amount', 'Written by', 'Note', 'Removed because'].map(cell).join(','), ...list.map((m) => [cell(dayOf(m.at)), cell(new Date(Date.parse(m.at) + 345 * 6e4).toISOString().slice(11, 16)), cell(m.title), cell((KINDS.find(([k]) => k === m.kind) || [])[1]), m.amount, cell(m.row ? m.row.name : ''), cell(m.row ? [m.row.ref, noteOf(m.row)].filter(Boolean).join(', ') : m.sub), cell(m.off ? m.row.void.reason : '')].join(','))].join('\r\n');

function Totals({ list, sum }) {
  const of = (kind, f = () => true) => real(list).filter((m) => m.kind === kind && f(m)).reduce((n, m) => n - m.amount, 0);
  // What left the drawer is what was written down; what she says she got stands beside it when it differs.
  const got = real(list).filter((m) => m.kind === 'hand').reduce((n, m) => n + (m.row && m.row.got ? m.row.got.amount : -m.amount), 0);
  const lines = [['Expenses in cash', of('exp', (m) => !m.row || m.row.method === 'cash')], ['Expenses paid online', of('exp', (m) => m.row && m.row.method !== 'cash')], ['To the community bank', of('dep')], ['To you', of('hand')], ['Given back to customers', of('back')]];
  return (
    <Section title="Altogether">
      {sum ? <><Line2 name="Came in as cash" value={exact(sum.cash)} /><Line2 name="Came in online" value={exact(sum.online)} /></> : null}
      {lines.filter(([, v]) => v).map(([n, v]) => <Line2 key={n} name={n} value={`− ${exact(v)}`} />)}
      {Math.abs(got - of('hand')) >= 0.01 ? <Txt t="small" c="soft">Of what was written as given to you, you got {exact(got)}.</Txt> : null}
    </Section>
  );
}
const Line2 = ({ name, value }) => <View style={{ flexDirection: 'row', gap: S.md }}><Txt c="soft" style={{ flex: 1 }}>{name}</Txt><Txt t="strong" style={NUM}>{value}</Txt></View>;

export default function History({ params = {}, push, back }) {
  const [days, setDays] = useState(30); const [kind, setKind] = useState(params.kind || 'all'); const [q, setQ] = useState(''); const [gone, setGone] = useState(true); const [move, setMove] = useState(null);
  const to = today(); const from = addDays(to, 1 - days); const range = `?from=${from}&to=${to}`;
  const exp = useLive(`/api/desk/expenses${range}`, 120); const dep = useLive(`/api/desk/deposits${range}`, 120); const hand = useLive(`/api/desk/handovers${range}`, 120); const given = useLive(`/api/desk/money-back${range}`, 120); const cash = useLive(CASH, 120); const sales = useLive(`/api/desk/bills-summary${range}`, 300); const loose = useLive(unbilledPath(from, to), 300).data;
  const all = useMemo(() => movesOf({ expenses: exp.data ? exp.data.rows : [], deposits: dep.data ? dep.data.rows : [], handovers: hand.data ? hand.data.rows : [], back: given.data ? given.data.rows : [], cash: cash.data ? [cash.data.open, ...cash.data.last].filter((s) => s && dayOf(s.openedAt) >= from) : [] }), [exp.data, dep.data, hand.data, given.data, cash.data, from]);
  const words = q.trim().toLowerCase();
  const list = all.filter((m) => (kind === 'all' || m.kind === kind) && (gone || !m.off) && (!words || `${m.title} ${m.sub} ${Math.abs(m.amount)} ${exact(Math.abs(m.amount))} ${m.tag ? m.tag[0] : ''}`.replace(/\u00a0/g, ' ').toLowerCase().includes(words)));
  const at = {}; list.forEach((m) => { const d = m.day || dayOf(m.at); (at[d] = at[d] || []).push(m); });
  const groups = Object.keys(at).sort().reverse().map((d) => ({ day: d, rows: at[d] }));
  const byDay = {}; ((sales.data && sales.data.days) || []).forEach((d) => { byDay[d.day] = { ...d }; });
  // Paid orders that never got a bill came in as well.
  const extra = { cash: 0, online: 0 }; ((loose && loose.rows) || []).forEach((o) => { const k = o.counted === 'bank' ? 'online' : 'cash'; extra[k] += o.total; const d = byDay[o.day] || (byDay[o.day] = { cash: 0, online: 0 }); d[k] += o.total; });
  // So did the money that was given back later: it stands here when it came, and as given back when it went.
  ((given.data && given.data.rows) || []).forEach((r) => { if (r.paidDay < from) return; extra[r.was] += r.amount; const d = byDay[r.paidDay] || (byDay[r.paidDay] = { cash: 0, online: 0 }); d[r.was] += r.amount; });
  const outOf = {}; real(all).forEach((m) => { const d = dayOf(m.at); outOf[d] = (outOf[d] || 0) - m.amount; });
  const bars = Array.from({ length: days }, (_, i) => addDays(from, i)).map((d) => ({ key: d, value: outOf[d] || 0, label: ' ', name: dayName(d), what: 'Went out' }));
  const all4 = { data: exp.data && dep.data && hand.data && given.data && cash.data ? {} : null, error: exp.error || dep.error || hand.error || given.error || cash.error, offline: exp.offline || dep.offline, reload: () => Promise.all([exp.reload(), dep.reload(), hand.reload(), given.reload(), cash.reload()]) };
  const share = () => act(() => shareFile(`\uFEFF${csv(list)}`, `pick-me-money-${from}-to-${to}.csv`, 'text/csv'));
  const full = [exp, dep, hand].some((x) => x.data && x.data.rows.length >= 400);
  return (
    <Screen title="All money movements" note={`${dayName(from)} until today`} back={back} live={[exp, dep, hand, given, cash, sales]} actions={<><Btn icon={I.Share} title="Share as a table" onPress={share} disabled={!list.length} testID="history-csv" /></>} testID="history">
      <Columns share={1.7}
        left={(
          <>
            <View style={{ gap: S.md }}><Seg value={days} onChange={setDays} options={[[7, '7 days'], [30, '30 days'], [90, '90 days']]} /><Chips options={KINDS} value={kind} onChange={setKind} /><SearchBox value={q} onChange={setQ} placeholder="Milk, a name, an amount" /></View>
            <Load of={all4} rows={6}>{() => (groups.length ? groups.map((g) => (
              <Section key={g.day} title={dayName(g.day)} note={byDay[g.day] ? `${exact(byDay[g.day].cash)} came in cash, ${exact(byDay[g.day].online)} online` : undefined} action="Open" onAction={() => push('day', { day: g.day })} gap={S.xs}>
                <View>{g.rows.map((m, i, a) => <MoveRow key={m.key} m={m} onOpen={setMove} last={i === a.length - 1} />)}</View>
              </Section>)) : <Card><Empty icon={I.ArrowRightLeft} title={words || kind !== 'all' ? 'Nothing like this' : 'Nothing written down'} text={words || kind !== 'all' ? 'Try another word, or show all kinds.' : 'Expenses, deposits and cash you take show here.'} action={words || kind !== 'all' ? 'Show all' : undefined} onAction={() => { setQ(''); setKind('all'); }} /></Card>)}</Load>
          </>)}
        right={(
          <>
            <Section title="Went out each day"><Bars rows={bars} height={130} on="" name="Money out, day by day" /><View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: -S.xl }}><Txt t="tiny" c="faint">{adLabel(from)}</Txt><Txt t="tiny" c="faint">Today</Txt></View></Section>
            <Load of={all4} rows={3}>{() => <Totals list={all} sum={sales.data && { cash: sales.data.sum.cash + extra.cash, online: sales.data.sum.online + extra.online }} />}</Load>
            <Card style={{ paddingVertical: 0 }}><Toggle title="Show removed entries" note={plural(all.filter((m) => m.off).length, 'entry', 'entries')} value={gone} onChange={setGone} last /></Card>
            {kind === 'count' || full ? <Txt t="small" c="faint">{full ? 'Only the newest 400 of each kind are listed.' : 'The last 60 closed drawers are kept in this list. An older day is under Money: choose the day.'}</Txt> : null}
          </>)} />
      <EntrySheet move={move} onClose={() => setMove(null)} />
    </Screen>
  );
}
