// The short jobs with a supply: write an amount (used, counted, arrived), add or change a thing, ask for a thing.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { S, T, useC } from '../../core/theme';
import { exact } from '../../core/format';
import { done } from '../../core/haptic';
import { ask, Chips, Field, Line, Press, Row, Sheet, toast, Txt, Icons as I } from '../../ui';
import { amount, arrived, askFor, counted, leftText, n2, saveItem, setCount, toNum, toRs, units, usedOne } from './data';
import { groupIcon, groupsOf } from './groups';
import { Jar } from './Jar';

const KIND = {
  use: { title: 'What was used', label: 'Used', action: 'Take it off' },
  set: { title: 'Count again', label: 'In the cafe now', action: 'Save the count' },
  arrived: { title: 'It arrived', label: 'How much came', action: 'Add it' },
};
// job: { kind: 'use' | 'set' | 'arrived', item } or null
export function AmountSheet({ job, onClose }) {
  const C = useC();
  const [v, setV] = useState(''); const [paid, setPaid] = useState(''); const [bad, setBad] = useState({}); const [busy, setBusy] = useState(false);
  useEffect(() => { if (job) { const i = job.item; setV(job.kind === 'use' ? '1' : job.kind === 'set' ? (counted(i) ? n2(i.left) : '') : i.buy ? n2(i.buy) : ''); setPaid(''); setBad({}); setBusy(false); } }, [job]);
  if (!job) return <Sheet open={false} onClose={onClose} title="" />;
  const { kind, item } = job; const K = KIND[kind]; const n = toNum(v); const now = counted(item) ? item.left : 0;
  const then = n === null ? null : kind === 'use' ? Math.max(0, now - n) : kind === 'set' ? n : now + n;
  const quick = kind === 'use' ? [0.5, 1, 2, 5] : kind === 'arrived' ? [...new Set([1, item.buy, item.buy && item.buy * 2, 5, 10].filter(Boolean))].slice(0, 5) : [];
  const save = async () => {
    const cash = paid.trim() ? toRs(paid) : 0;
    if (n === null || (kind !== 'set' && n <= 0)) { setBad({ v: kind === 'set' ? 'Type how much is left, 0 when it is finished.' : 'Type an amount above 0.' }); return; }
    if (cash === null) { setBad({ paid: 'Type the money as a number, or leave it empty.' }); return; }
    if (kind === 'use' && now <= 0) { setBad({ v: 'There is none left to take off. When that is wrong, count it again.' }); return; }
    if (kind === 'use' && counted(item) && n > now && !await ask(`There ${now > 0 && now <= 1 ? 'was' : 'were'} only ${n2(now)}`, `${item.name}: by the last count there ${now > 0 && now <= 1 ? 'was' : 'were'} ${amount(now, item.unit)}. Save it as 0?`, 'Save as 0', { no: 'Change the amount' })) return;
    setBusy(true);
    const ok = kind === 'use' ? await usedOne(item, Math.min(n, now)) : kind === 'arrived' ? await arrived(item, n, cash) : await setCount(item, n);
    setBusy(false);
    if (!ok) return;
    if (kind === 'set') toast(ok === 'kept' ? 'Kept on this iPad. It is sent when the internet is back.' : `${item.name}: ${n ? `${amount(n, item.unit)} counted` : 'none left'}`);
    done(); onClose();
  };
  return (
    <Sheet open onClose={onClose} title={K.title} action={K.action} onAction={save} busy={busy}>
      <View style={{ flexDirection: 'row', gap: S.lg, alignItems: 'center' }}>
        <Jar item={then === null ? item : { ...item, left: then }} w={44} />
        <View style={{ flex: 1 }}><Txt t="head">{item.name}</Txt><Txt t="small" c="soft">{leftText(item)}</Txt></View>
      </View>
      <Field label={`${K.label} (${units(item.unit)})`} value={v} onChangeText={(t) => { setV(t); setBad({}); }} error={bad.v} keyboardType="decimal-pad" autoFocus selectTextOnFocus onSubmitEditing={save} testID="amount" style={{ maxWidth: 280 }} />
      {quick.length ? <Chips options={quick.map((q) => [n2(q), amount(q, item.unit)])} value={v} onChange={(t) => { setV(t); setBad({}); }} /> : null}
      {then !== null && kind !== 'set' ? <Txt c="soft">Then there {then > 0 && then <= 1 ? 'is' : 'are'} <Txt style={[T.strong, { color: C.ink }]}>{then > 0 ? amount(then, item.unit) : 'none left'}</Txt>{then > 0 ? ' in the cafe.' : '.'}</Txt> : null}
      {kind === 'arrived' ? <><Line /><Field label="Paid with cash from the drawer (Rs, if any)" value={paid} onChangeText={(t) => { setPaid(t); setBad({}); }} error={bad.paid} keyboardType="number-pad" hint={toRs(paid) ? `${exact(toRs(paid))} is written as an expense and taken off the drawer.` : 'Leave it empty when it was paid online or later. An online payment is written in Money.'} testID="paid" style={{ maxWidth: 420 }} /></> : null}
    </Sheet>
  );
}

const USUAL = ['piece', 'kg', 'litre', 'packet', 'bottle', 'box'];
const BLANK = { name: '', unit: 'piece', group: '', left: '', low: '', buy: '', where: '', note: '' };
// job: { item } to change it, { item: null, name? } for a new one, or null
export function EditSheet({ job, data, onClose, onAdded }) {
  const [f, setF] = useState(BLANK); const [bad, setBad] = useState({}); const [busy, setBusy] = useState(false); const [own, setOwn] = useState(false); const [every, setEvery] = useState(false);
  useEffect(() => { if (job) { const i = job.item; const t = (n) => (Number.isFinite(n) ? n2(n) : ''); setF(i ? { name: i.name, unit: i.unit, group: i.group, low: t(i.low), buy: t(i.buy), where: i.where || '', note: i.note || '', left: '' } : { ...BLANK, name: job.name || '', note: job.note || '' }); setBad({}); setOwn(false); setEvery(false); setBusy(false); } }, [job]);
  if (!job || !data) return <Sheet open={false} onClose={onClose} title="" />;
  const put = (k) => (v) => { setF((o) => ({ ...o, [k]: v })); setBad({}); };
  const groups = groupsOf(data.items).map((g) => g.name); const places = [...new Set(data.items.map((i) => i.where).filter(Boolean))].slice(0, 8);
  const save = async () => {
    const e = {};
    if (!f.group.trim()) e.group = own ? 'Write a name for the group.' : 'Choose a group, so it is easy to find.';
    if (!f.name.trim()) e.name = 'Write what it is, for example Oat milk.';
    ['left', 'low', 'buy'].forEach((k) => { if (f[k].trim() && toNum(f[k]) === null) e[k] = 'Type a number.'; });
    if (Object.keys(e).length) { setBad(e); return; }
    setBusy(true);
    const { left, ...rest } = f; const num = (t) => (t.trim() ? toNum(t) : '');
    const r = await saveItem(job.item ? job.item.id : '', { ...rest, name: f.name.trim(), group: f.group.trim(), low: num(f.low), buy: num(f.buy), ...(job.item || !left.trim() ? {} : { left: toNum(left) }) });
    setBusy(false);
    if (!r) return;
    onClose(); if (r.added && onAdded) onAdded(r.added);
  };
  const many = units(f.unit);
  return (
    <Sheet open onClose={onClose} title={job.item ? `Change ${job.item.name}` : 'Add a thing to the list'} action={job.item ? 'Save' : 'Add it'} onAction={save} busy={busy}>
      <Field label="Name" value={f.name} onChangeText={put('name')} error={bad.name} placeholder="Oat milk" maxLength={60} autoFocus={!job.item} testID="sup-name" />
      <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>Counted in</Txt><Chips options={[...(every ? data.units : [...USUAL, ...(USUAL.includes(f.unit) ? [] : [f.unit])]).map((u) => [u, units(u)]), ...(every ? [] : [['', 'More']])]} value={f.unit} onChange={(u) => (u ? put('unit')(u) : setEvery(true))} /></View>
      <View style={{ gap: S.sm }}>
        <Txt t="small" c="soft" style={{ fontWeight: '600' }}>Group</Txt>
        <Chips options={[...groups.map((g) => [g, g]), ['', 'A new group']]} value={own ? '' : f.group || 'none'} onChange={(g) => { setOwn(!g); put('group')(g); }} />
        {bad.group ? <Txt t="small" c="bad">{bad.group}</Txt> : null}
        {own ? <Field label="Name of the new group" value={f.group} onChangeText={put('group')} maxLength={40} autoFocus placeholder="Garden" /> : null}
      </View>
      {job.item ? null : <Field label={`In the cafe now (${many})`} value={f.left} onChangeText={put('left')} error={bad.left} keyboardType="decimal-pad" hint="You can also count it later." testID="sup-left" />}
      <View style={{ flexDirection: 'row', gap: S.lg }}>
        <Field style={{ flex: 1 }} label={`Running low at (${many})`} value={f.low} onChangeText={put('low')} error={bad.low} keyboardType="decimal-pad" hint="Then it goes on the shopping list." testID="sup-low" />
        <Field style={{ flex: 1 }} label={`Usually bought (${many})`} value={f.buy} onChangeText={put('buy')} error={bad.buy} keyboardType="decimal-pad" hint="Written on the shopping list." testID="sup-buy" />
      </View>
      <View style={{ gap: S.sm }}><Field label="Where it is bought (if you like)" value={f.where} onChangeText={put('where')} maxLength={80} placeholder="Shop or person" />{places.length ? <Chips options={places} value={f.where} onChange={put('where')} /> : null}</View>
      <Field label="Note (if you like)" value={f.note} onChangeText={put('note')} maxLength={160} placeholder="Which brand, which size" />
    </Sheet>
  );
}

// job: { item } or { item: null }, or null. A known thing is offered while she types, so that its count goes up when it comes.
export function NeedSheet({ job, data, onClose }) {
  const C = useC();
  const [item, setItem] = useState(null); const [text, setText] = useState(''); const [note, setNote] = useState(''); const [bad, setBad] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (job) { setItem(job.item || null); setText(''); setNote(''); setBad(''); setBusy(false); } }, [job]);
  if (!job) return <Sheet open={false} onClose={onClose} title="" />;
  const q = text.trim().toLowerCase(); const hits = !item && q && data ? data.items.filter((i) => i.name.toLowerCase().includes(q)).slice(0, 5) : [];
  const save = async () => {
    const same = !item && data ? data.items.find((i) => i.name.toLowerCase() === q) : item;
    if (!same && !q) { setBad('Write what is needed.'); return; }
    setBusy(true); const ok = await askFor({ ...(same ? { itemId: same.id } : { text: text.trim() }), note: note.trim() }); setBusy(false);
    if (ok) onClose();
  };
  return (
    <Sheet open onClose={onClose} title="Put on the shopping list" action="Add it" onAction={save} busy={busy}>
      {item ? <Row icon={groupIcon(item.group)} title={item.name} sub={leftText(item)} last right={job.item ? null : <Press onPress={() => setItem(null)} label="Choose another thing" hitSlop={12}><I.X size={20} color={C.faint} /></Press>} />
        : <Field label="What is needed?" value={text} onChangeText={(t) => { setText(t); setBad(''); }} error={bad} placeholder="Milk, candles, a new broom" maxLength={80} autoFocus testID="need-text" />}
      {hits.length ? <View><Txt t="small" c="faint">Already in your supplies:</Txt>{hits.map((i, k) => <Row key={i.id} icon={groupIcon(i.group)} title={i.name} sub={leftText(i)} last={k === hits.length - 1} onPress={() => setItem(i)} />)}</View> : null}
      <Field label="Note (if you like)" value={note} onChangeText={setNote} placeholder="How much, which brand, by when" maxLength={160} testID="need-note" />
    </Sheet>
  );
}
