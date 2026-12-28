// Wages, rent, electricity and the like: written once, carried by every day.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { useLive } from '../../core/live';
import { del, patch, post, put } from '../../core/api';
import { adLabel, addDays, bsLabel, today } from '../../core/format';
import { done } from '../../core/haptic';
import { act, ask, Btn, Card, Chips, Columns, Field, Icons as I, IconBtn, Load, Pill, Row, Section, Seg, Sheet, Txt } from '../../ui';
import { API, DayChoice, Fact, Label, money, number, reloadAll, since, useKept } from './bits';

const KIND = { wages: ['Wages', I.Users], rent: ['Rent', I.Store], electricity: ['Electricity', I.Lightbulb], internet: ['Internet', I.Globe], gas: ['Gas', I.ChefHat], water: ['Water', I.Coffee], other: ['Something else', I.Wallet] };
const ORDER = ['wages', 'rent', 'electricity', 'internet', 'gas', 'water', 'other'];

export default function Costs() {
  const live = useLive(`${API}/costs`, 120); const { data } = useKept(live);
  const [add, setAdd] = useState(''); const [open, setOpen] = useState('');
  return (
    <Load of={{ ...live, data }} rows={5}>{(d) => {
      const has = new Set(d.rows.filter((r) => !r.ended).map((r) => r.kind)); const rows = [...d.rows].sort((a, b) => a.ended - b.ended || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || b.amount - a.amount);
      const missing = ORDER.filter((k) => k !== 'other' && !has.has(k)); const on = d.rows.find((r) => r.id === open);
      const months = (v) => act(async () => { await put(`${API}/settings`, { months: v }); await reloadAll(); }, 'Saved');
      return (
        <>
          <Columns
            left={<>
              {rows.length ? <Section title="Your costs" gap={0} right={<Btn small icon={I.Plus} title="Add" label="Add a cost" onPress={() => setAdd('other')} testID="add-cost" />}>{rows.map((c, i) => <Row key={c.id} last={i === rows.length - 1} icon={KIND[c.kind][1]} title={c.name} sub={`${c.kind === 'wages' ? 'Wages, ' : ''}${c.from > d.today ? `from ${since(c.from)}` : c.per === 'day' ? 'every day' : `${money(c.today)} a day`}`} value={c.ended ? undefined : `${money(c.amount || c.amounts[0].amount)} ${c.per === 'day' ? 'a day' : 'a month'}`} right={c.ended ? <Pill text={`Ended ${adLabel(c.to)}`} style={{ alignSelf: 'center' }} /> : null} onPress={() => setOpen(c.id)} testID={`cost-${i}`} />)}</Section> : null}
              {missing.length ? <Section title={rows.length ? 'Still missing?' : 'Start here'} note={rows.length ? 'Leave out what you do not pay.' : 'Write what you pay in a month. Bills that change: write what is usual.'} gap={0}>{missing.map((k, i) => <Row key={k} last={i === missing.length - 1 && rows.length > 0} icon={KIND[k][1]} title={KIND[k][0]} sub={k === 'wages' ? 'One line for each person, or one for all' : k === 'electricity' ? 'About what the bill is in a normal month' : undefined} right={<Btn small kind={!rows.length && i === 0 ? 'main' : 'plain'} title="Write it" label={`Write ${KIND[k][0]}`} onPress={() => setAdd(k)} testID={`write-${k}`} />} />)}{rows.length ? null : <Btn small kind="quiet" title="Something else" onPress={() => setAdd('other')} style={{ alignSelf: 'flex-start', marginLeft: -S.md }} />}</Section> : null}
            </>}
            right={<>
              <Card style={{ gap: S.md }} testID="cost-sum"><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.lg }}><Fact label="Each day carries" value={money(d.day)} /><Fact label={d.month.name} value={money(d.month.amount)} sub={`${d.month.days} days`} /></View><Txt t="small" c="soft">A cost for a month is shared out equally over all days of that month, also the quiet ones.</Txt></Card>
              <Section title="Which months do you pay by?" gap={S.md}><Seg options={[['np', 'Nepali months'], ['en', 'English months']]} value={d.months} onChange={months} /><Txt t="small" c="faint">The Month view of the profit follows this too. Now: {adLabel(d.month.from)} to {adLabel(d.month.to)}.</Txt></Section>
            </>} />
          <NewCost kind={add} d={d} onClose={() => setAdd('')} />
          <Cost c={on} d={d} onClose={() => setOpen('')} />
        </>);
    }}</Load>
  );
}
const likely = (d) => [[d.month.from, `Since ${adLabel(d.month.from)}, this month`], ...(d.first && d.first < d.month.from ? [[d.first, 'Since the first sale']] : [])];

function NewCost({ kind, d, onClose }) {
  const staff = useLive(kind === 'wages' ? '/api/admin/staff' : null, 0);
  const [v, setV] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { if (kind) { setV({ kind, name: '', amount: '', per: 'month', from: d.first && d.first < d.month.from ? d.first : d.month.from }); setErr(''); } }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!kind || !v) return <Sheet open={false} onClose={onClose} title="" />;
  const put1 = (x) => { setErr(''); setV((o) => ({ ...o, ...x })); }; const free = kind === 'wages' || kind === 'other';
  const names = (Array.isArray(staff.data) ? staff.data : []).map((s) => s.name).filter((n) => n && !d.rows.some((c) => c.kind === 'wages' && c.name === n && !c.ended));
  const send = async (more) => {
    const e = free && !v.name.trim() ? (kind === 'wages' ? 'Write whose wages these are.' : 'Write what it is.') : !(number(v.amount) > 0) ? 'Write the amount in rupees.' : ''; if (e) { setErr(e); return; }
    const r = await act(async () => { await post(`${API}/costs`, { ...v, name: v.name.trim(), amount: number(v.amount) }); await reloadAll(); }, 'Saved'); if (r) { done(); if (more) setV({ ...v, name: '', amount: '' }); else onClose(); }
  };
  return (
    <Sheet open onClose={onClose} title={kind === 'other' ? 'Another cost' : KIND[kind][0]} action="Save" onAction={() => send(false)}>
      {free ? <View style={{ gap: S.sm }}><Field label={kind === 'wages' ? 'Whose wages?' : 'What is it?'} value={v.name} onChangeText={(name) => put1({ name })} autoFocus placeholder={kind === 'wages' ? 'A name, or "All staff"' : 'Phone, loan, waste collection'} error={err && !v.name.trim() ? err : ''} testID="cost-name" />{names.length ? <Chips value={v.name} onChange={(name) => put1({ name })} options={names} /> : null}</View> : null}
      <Field label="How much, in rupees" value={v.amount} onChangeText={(amount) => put1({ amount })} keyboardType="decimal-pad" autoFocus={!free} error={err && (!free || v.name.trim()) ? err : ''} testID="cost-amount" />
      <Seg options={[['month', 'A month'], ['day', 'A day']]} value={v.per} onChange={(per) => put1({ per })} />
      <DayChoice label="Since when do you pay this?" value={v.from} onChange={(from) => put1({ from })} extra={likely(d)} />
      {kind === 'wages' ? <Btn title="Save and write the next person" onPress={() => send(true)} style={{ alignSelf: 'flex-start' }} testID="cost-next" /> : null}
    </Sheet>
  );
}

// One cost: a new amount from a day on, its last day, its name.
function Cost({ c, d, onClose }) {
  const [amount, setAmount] = useState(''); const [from, setFrom] = useState(today()); const [name, setName] = useState(''); const [end, setEnd] = useState('');
  const id = c ? c.id : '';
  useEffect(() => { if (c) { setAmount(''); setFrom(today()); setName(c.name); setEnd(''); } }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!c) return <Sheet open={false} onClose={onClose} title="" />;
  const at = `${API}/costs/${c.id}`; const run = (fn, said) => act(async () => { await fn(); await reloadAll(); }, said); const per = c.per === 'day' ? 'a day' : 'a month';
  const close = async () => {
    if (number(amount) > 0 && !await ask('Leave without saving the new amount?', `${money(number(amount))} ${per} from ${adLabel(from)} is not saved yet.`, 'Leave it', { no: 'Go back' })) return;
    if (name.trim() && name.trim() !== c.name && !(await run(() => patch(at, { name: name.trim() }), 'Name saved'))) return; onClose(); };
  const drop = async () => { if (await ask(`Delete ${c.name}?`, 'It is taken out of all days, also the past ones. If you only stopped paying it, write the last day instead.', 'Delete it') && await run(() => del(at), 'Deleted')) onClose(); };
  const dropAmount = async (a) => { if (await ask('Delete this amount?', `${money(a.amount)} from ${adLabel(a.from)}.`, 'Delete the amount')) run(() => del(`${at}/amount?from=${a.from}`), 'Amount deleted'); };
  return (
    <Sheet open onClose={close} title={c.name} keeps>
      <Field label="Name" value={name} onChangeText={setName} testID="cost-rename" />
      {c.ended ? null : <View style={{ gap: S.md }}><Field label={`New amount ${per}, in rupees`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder={String(c.amount || '')} hint="For a rise or a new rent. The days before keep the old amount." testID="new-amount" />{number(amount) > 0 ? <><DayChoice label="From which day?" value={from} onChange={setFrom} extra={[[d.month.from, adLabel(d.month.from)], [addDays(d.month.to, 1), `Next month, ${adLabel(addDays(d.month.to, 1))}`]]} /><Btn kind="main" title={`Save ${money(number(amount))} ${per}`} onPress={async () => { if (await run(() => post(`${at}/amount`, { amount: number(amount), from }), 'New amount saved')) { done(); setAmount(''); } }} style={{ alignSelf: 'flex-start' }} testID="save-amount" /></> : null}</View>}
      <View><Label>Amounts</Label>{c.amounts.map((a, i) => <Row key={a.from} last={i === c.amounts.length - 1} title={`${money(a.amount)} ${per}`} sub={`From ${adLabel(a.from)}, ${bsLabel(a.from)}`} right={c.amounts.length > 1 ? <IconBtn icon={I.Trash2} size={18} label={`Delete ${money(a.amount)}`} onPress={() => dropAmount(a)} /> : null} />)}</View>
      {c.to ? <Row last title={`Last day: ${adLabel(c.to)}`} sub="It is not taken off after this day." right={<Btn small title="It goes on" onPress={() => run(() => patch(at, { to: '' }), 'It goes on')} testID="go-on" />} /> : end ? <View style={{ gap: S.md }}><DayChoice label="The last day" value={end} onChange={setEnd} /><Btn title="Save the last day" onPress={async () => { if (await run(() => patch(at, { to: end }), 'Last day saved')) setEnd(''); }} style={{ alignSelf: 'flex-start' }} testID="save-end" /></View> : <Btn title="I no longer pay this" onPress={() => setEnd(today())} style={{ alignSelf: 'flex-start' }} testID="end-cost" />}
      <Btn small kind="bad" title="Written by mistake? Delete it" onPress={drop} style={{ alignSelf: 'flex-start' }} testID="delete-cost" />
    </Sheet>
  );
}
