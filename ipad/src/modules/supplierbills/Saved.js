// A bill that is saved: its lines and prices, what it did in the cafe, and its payments.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { addDays, dayName, newId, today } from '../../core/format';
import { done } from '../../core/haptic';
import { act, ask, Btn, Notice, Pill, Row, Section, Seg, Sheet, toast, Toggle, Txt, Icons as I } from '../../ui';
import { billPath, days, howMuch, lineName, lineTotal, pc, refreshAll, rp, units as manyOf } from './data';
import { dueText, moveText, Owed } from './bits';
import { DaySheet } from './Day';
import { Num } from './LineEdit';
import Beside from './Beside';

// Why a line is not in the stock, as long as its question is open.
const notIn = (l, c) => (l.skip ? '' : c && c.per ? `Not added to the stock: how many ${manyOf(l.supplyUnit)} are in one ${l.unit || 'of these'} is not written.` : !l.supplyId && c && c.maybe ? `Not added to the stock: is it ${c.maybe.supplyName}?` : '');
const HOW = { cash: 'Cash of the cafe', online: 'Online' };
export default function Saved({ b, push, reload, onAddPhoto }) {
  const [pay, setPay] = useState(false); const [due, setDue] = useState(false); const c = (b.checks || {}).lines || {};
  const again = async () => { await reload(); refreshAll(b.id); };
  const run = async (path, body, ok) => { const r = await act(() => post(`${billPath(b.id)}${path}`, body), ok); if (r) await again(); return r; };
  const open = b.lines.filter((l) => notIn(l, c[l.id]));
  const ups = b.lines.filter((l) => c[l.id] && c[l.id].before && c[l.id].before.moved);
  const unpay = async (p) => { if (await ask('Take this payment back?', `${rp(p.amount)} is then still to pay.${p.inExpenses ? ' Its expense is taken off too.' : ''}`, 'Take it back')) run('/unpay', { id: p.id }, 'The payment is taken back'); };
  return (
    <Beside files={b.files} footer={b.left > 0 ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}><View style={{ flex: 1 }}><Txt t="figure">{rp(b.left)}</Txt><Txt t="small" c={b.late ? 'bad' : 'soft'}>{dueText(b)}</Txt></View><Btn kind="main" title="Mark as paid" onPress={() => setPay(true)} testID="bill-pay" /></View> : null}>
      <Section title={b.supplier} note={[days(b.date), b.billNo ? `bill ${b.billNo}` : ''].filter(Boolean).join(' · ')} right={b.left > 0 ? <Owed b={b} /> : <Pill tone="ok" icon={I.Check} text="Paid" />} action="The supplier" onAction={() => push('supplier', { id: b.supplierId })}>
        <Txt t="figure">{rp(b.total)}</Txt>
        {b.left < 0 ? <Txt t="small" c="warn">{rp(-b.left)} more was paid than the bill says.</Txt> : null}
        {b.note ? <Txt c="soft">{b.note}</Txt> : null}
      </Section>
      {ups.length ? <Section title={ups.some((l) => c[l.id].before.pct > 0) ? 'Prices that changed' : 'Prices that fell'}>{<View>{ups.map((l, i) => { const m = c[l.id]; return <Row key={l.id} icon={m.before.pct > 0 ? I.TrendingUp : I.TrendingDown} tone={m.before.pct > 0 ? 'bad' : 'ok'} title={`${lineName(l)}, ${m.before.pct > 0 ? 'up' : 'down'} ${pc(m.before.pct)}`} sub={moveText(m.before)} value={rp(m.price)} onPress={() => push('thing', { key: m.key, name: l.supplyName || lineName(l) })} last={i === ups.length - 1} />; })}</View>}</Section> : null}
      <Section title="What was bought">
        {b.lines.length ? <View>{b.lines.map((l) => <Row key={l.id} title={lineName(l)} sub={[l.name && l.name !== lineName(l) ? l.name : '', l.qty ? `${howMuch(l.qty, l.unit)}${l.price ? ` × ${rp(l.price)}` : ''}` : ''].filter(Boolean).join(' · ')} value={rp(lineTotal(l))} onPress={c[l.id] && c[l.id].key ? () => push('thing', { key: c[l.id].key, name: l.supplyName || lineName(l) }) : undefined} />)}</View> : <Txt c="soft">Only the total was written.</Txt>}
        {open.length ? <Notice title={open.length === 1 ? 'One line is not in the stock' : `${open.length} lines are not in the stock`} text={`${open.map((l) => `${lineName(l)}. ${notIn(l, c[l.id])}`).join('\n')}\nPress "Correct the bill" to answer.`} /> : null}
        <View style={{ gap: S.xs }}>{[['Discount', b.discount], ['VAT', b.vat]].filter(([, v]) => v).map(([t, v]) => <Sum key={t} name={t} value={rp(v)} />)}<Sum name="Total" value={rp(b.total)} strong /></View>
        {b.lines.length && b.checks && b.checks.diff ? <Txt t="small" c="warn">The lines come to {rp(b.checks.adds)}, {rp(Math.abs(b.checks.diff))} {b.checks.diff > 0 ? 'less' : 'more'} than the total. Press "Correct the bill" when a line is wrong.</Txt> : null}
      </Section>
      <Section title="Payments" action={b.left > 0 ? 'Change the day' : undefined} onAction={() => setDue(true)}>
        {b.pays.length ? <View>{b.pays.map((p, i) => <Row key={p.id} icon={p.method === 'cash' ? I.Banknote : I.CreditCard} tone={p.method === 'cash' ? undefined : 'blue'} title={`${rp(p.amount)}, ${HOW[p.method].toLowerCase()}`} sub={`${dayName(p.day)}${p.name ? ` by ${p.name}` : ''} · ${p.inExpenses ? 'in the expenses' : 'not in the expenses'}`} right={<Btn small kind="quiet" title="Take back" onPress={() => unpay(p)} />} last={i === b.pays.length - 1} />)}</View> : <Txt c="soft">Nothing is paid yet. {dueText(b)}.</Txt>}
      </Section>
      <Did b={b} run={run} />
      {onAddPhoto && !b.files.length ? <Btn icon={I.Camera} title="Add a photo of the bill" onPress={onAddPhoto} style={{ alignSelf: 'flex-start' }} /> : null}
      <Pay b={b} open={pay} onClose={() => setPay(false)} onPaid={again} />
      <DaySheet open={due} title="To be paid by" value={b.due} min={today()} clear="No day" quick={[['In a week', addDays(today(), 7)], ['In 15 days', addDays(today(), 15)], ['In a month', addDays(today(), 30)]]} onPick={(d) => run('/due', { due: d }, d ? 'The day is set' : 'No day is set')} onClose={() => setDue(false)} />
    </Beside>
  );
}
const Sum = ({ name, value, strong }) => <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Txt t={strong ? 'strong' : 'body'} c={strong ? 'ink' : 'soft'}>{name}</Txt><Txt t={strong ? 'strong' : 'body'} style={{ fontVariant: ['tabular-nums'] }}>{value}</Txt></View>;

const SAY = {
  stock: (o) => (o.qty > 0 ? `${o.name}: ${howMuch(o.qty, o.unit)} added to the stock` : `${o.name}: ${howMuch(-o.qty, o.unit)} taken off the stock again`),
  expense: (o) => `${rp(o.amount)} written in the expenses (${o.method === 'cash' ? 'cash' : 'online'})`, 'expense-off': (o) => `Expense of ${rp(o.amount)} taken off`, 'expense-fix': (o) => `Expense changed to ${rp(o.amount)}`,
  'money-fix': (o) => `Put right in Money: ${rp(o.amount)}, ${o.method === 'cash' ? 'cash' : 'online'} (${o.name})`, 'money-off': (o) => `Expense of ${rp(o.amount)} taken off in Money (${o.name})`,
  price: (o) => `${o.name}: ${rp(o.price)} for one ${o.unit} in the dish costs`, 'price-off': (o) => `${o.name}: the price of this bill taken out of the dish costs`,
};
const say = (o) => (SAY[o.kind] ? SAY[o.kind](o) : o.name || 'One more step');
// An expense that a later step took off again is said as history, not as a fact of today.
const undone = (o, list) => o.state === 'done' && o.kind === 'expense' && list.slice(list.indexOf(o) + 1).some((x) => x.state === 'done' && x.kind === 'expense-off' && Math.abs(x.amount - o.amount) < 0.005);
// Everything the bill did elsewhere in the cafe, and what did not work, with a way to do it again.
function Did({ b, run }) {
  const list = b.ops.filter((o) => o.state !== 'left'); const stuck = list.filter((o) => o.state !== 'done');
  if (!list.length) return null;
  return (
    <Section title="What this bill did">
      <View>{list.map((o, i) => <Row key={o.id} icon={o.state === 'done' ? I.Check : I.TriangleAlert} tone={o.state === 'done' ? 'ok' : 'bad'} title={undone(o, list) ? `${rp(o.amount)} was written in the expenses (${o.method === 'cash' ? 'cash' : 'online'}), then taken off` : o.state === 'done' ? say(o) : `Not done: ${say(o)}`} sub={o.state === 'done' ? '' : o.error || 'It was cut off.'} last={i === list.length - 1} right={o.state === 'failed' ? <Btn small kind="quiet" title="Leave it" onPress={() => run('/again', { leave: o.id }, 'Left as it is')} /> : null} />)}</View>
      {stuck.length ? <Btn icon={I.RefreshCw} title="Do these steps again" onPress={() => run('/again', {})} style={{ alignSelf: 'flex-start' }} /> : null}
    </Section>
  );
}

function Pay({ b, open, onClose, onPaid }) { return <Sheet open={open} title={`Pay ${b.supplier}`} onClose={onClose}><PayForm b={b} onClose={onClose} onPaid={onPaid} /></Sheet>; }
function PayForm({ b, onClose, onPaid }) {
  const spent = ((b.checks || {}).spent || [])[0];
  const [sum, setSum] = useState(b.left); const [how, setHow] = useState(''); const [expense, setExpense] = useState(!spent); const [err, setErr] = useState(''); const [id] = useState(() => newId('p')); // sent twice, it is one payment
  const go = async () => {
    if (!(sum > 0)) return setErr('Write how much was paid.'); if (sum > b.left) return setErr(`Only ${rp(b.left)} is still to pay.`); if (!how) return setErr('Choose how it was paid.');
    try { await post(`${billPath(b.id)}/pay`, { id, amount: sum, method: how, expense }); done(); toast(sum < b.left ? `${rp(sum)} is written down` : `${b.no} is paid`); onClose(); return onPaid(); } catch (e) { return setErr(e.message); }
  };
  return (
    <>
      <Num label="How much" value={sum} onChange={(v) => { setSum(v); setErr(''); }} hint={sum && sum < b.left ? `${rp(b.left - sum)} stays open.` : `All that is open: ${rp(b.left)}`} testID="pay-sum" />
      <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>How was it paid?</Txt><Seg options={[['cash', HOW.cash], ['online', HOW.online]]} value={how} onChange={(v) => { setHow(v); setErr(''); }} /></View>
      <Toggle title="Write it in the expenses" note={spent ? `${rp(spent.amount)} "${spent.what}" by ${spent.name} is there already, so this is off.` : how === 'cash' ? 'Under today, and it comes off the cash drawer.' : 'Under today.'} value={expense} onChange={setExpense} last />
      {err ? <Txt c="bad">{err}</Txt> : null}
      <Btn kind="main" title={sum && sum < b.left ? 'Write down this part' : 'Mark as paid'} onPress={go} testID="pay-go" />
    </>
  );
}

// Deleting asks what should happen with the stock and the expense it made.
export function DeleteSheet({ b, open, onClose, onGone }) { return <Sheet open={open} title={`Delete ${b.no}?`} onClose={onClose}><DeleteForm b={b} onClose={onClose} onGone={onGone} /></Sheet>; }
function DeleteForm({ b, onClose, onGone }) {
  const stock = b.ops.some((o) => o.kind === 'stock' && o.state === 'done'); const expense = b.pays.some((p) => p.inExpenses); const [f, setF] = useState({ stock: true, expense: true });
  const go = async () => { const r = await act(() => post(`${billPath(b.id)}/delete`, { keepStock: !f.stock, keepExpense: !f.expense }), `${b.no} is deleted`); if (r) { if (r.stuck && r.stuck.length) toast(r.stuck[0], 'bad'); onClose(); refreshAll(b.id); onGone(); } };
  return (
    <>
      <Txt c="soft">The bill from {b.supplier} over {rp(b.total)} goes away. Its prices no longer count, also in the dish costs. It can be brought back for 30 days, under Bills at the bottom.</Txt>
      {stock ? <Toggle title="Take its things off the stock again" value={f.stock} onChange={(v) => setF({ ...f, stock: v })} last={!expense} /> : null}
      {expense ? <Toggle title="Take its expense off again" note="Leave this off when the money was really paid." value={f.expense} onChange={(v) => setF({ ...f, expense: v })} last /> : null}
      <Btn kind="bad" icon={I.Trash2} title="Delete the bill" onPress={go} testID="delete-go" />
    </>
  );
}
