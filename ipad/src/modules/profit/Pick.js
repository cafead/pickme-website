// Choosing an ingredient: from her list, from the supplies list, or a new one with its price.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { useLive } from '../../core/live';
import { adLabel } from '../../core/format';
import { act, Btn, Chips, Field, Icons as I, Row, SearchBox, Sheet, Txt } from '../../ui';
import { API, guessUnit, Label, number, priceBody, priceError, PriceForm, priceText, reloadAll, small } from './bits';

const has = (name, words) => words.split(/\s+/).every((w) => name.toLowerCase().includes(w));
export function PickIngredient({ open, things, have, onClose, onPick, onNew }) {
  const [q, setQ] = useState(''); useEffect(() => { if (open) setQ(''); }, [open]);
  const words = q.trim().toLowerCase();
  const mine = things.rows.filter((r) => !r.ready && (!words || has(r.name, words))).sort((a, b) => b.used.length - a.used.length || (a.name < b.name ? -1 : 1)); const sup = things.supplies.filter((s) => (words ? has(s.name, words) : s.food));
  const exact = [...things.rows, ...things.supplies].some((r) => r.name.toLowerCase() === words);
  return (
    <Sheet open={open} onClose={onClose} title="Add an ingredient">
      <SearchBox value={q} onChange={setQ} placeholder="Search, or write a new one" />
      {words && !exact ? <Btn icon={I.Plus} title={`Add "${q.trim()}" as a new ingredient`} onPress={() => onNew({ name: q.trim(), unit: 'piece' })} style={{ alignSelf: 'flex-start' }} testID="new-ingredient" /> : null}
      {mine.length ? <View><Label>Your ingredients</Label>{mine.map((r, i) => <Row key={r.id} last={i === mine.length - 1} title={r.name} sub={have.includes(r.id) ? `${priceText(r.now)}, in this recipe already` : priceText(r.now)} onPress={() => onPick(r)} testID={`pick-${i}`} />)}</View> : null}
      {sup.length ? <View><Label>From your supplies list</Label><Txt t="small" c="faint">These need a buying price first.</Txt>{sup.map((s, i) => <Row key={s.id} last={i === sup.length - 1} title={s.name} sub={s.group} onPress={() => onNew({ name: s.name, unit: s.unit, supplyId: s.id })} testID={`supply-${i}`} />)}</View> : null}
      {!words && !mine.length && !sup.length ? <Txt c="soft">Write a name above, for example Milk.</Txt> : null}
    </Sheet>
  );
}

// from = { name, unit, supplyId } or null when closed.
export function AddIngredient({ from, onClose, onAdded }) {
  const [v, setV] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { if (from) { const [amount, unit] = guessUnit(from.unit); setV({ name: from.name || '', price: '', amount, unit, later: false }); setErr(''); } }, [from]);
  // What the last supplier's bill said, so she does not look it up again.
  const paid = useLive(from ? '/api/admin/supplier-bills/things' : null, 0); const name = v ? v.name.trim().toLowerCase() : '';
  const last = name && ((paid.data || {}).rows || []).find((r) => r.name.trim().toLowerCase() === name && r.price > 0); const known = last && ['kg', 'g', 'litre', 'ml', 'piece', 'dozen'].includes(last.unit);
  if (!from || !v) return <Sheet open={false} onClose={onClose} title="" />;
  const save = async () => {
    const e = !v.name.trim() ? 'Write the name of the ingredient.' : v.later ? '' : priceError(v); if (e) { setErr(e); return; }
    let made = null; const r = await act(async () => { made = (await post(`${API}/ingredients`, { name: v.name.trim(), supplyId: from.supplyId, unit: v.unit, ...(v.later ? {} : priceBody(v)) })).ingredient; await reloadAll(); }, `${v.name.trim()} added`);
    if (r && made) onAdded(made);
  };
  return (
    <Sheet open onClose={onClose} title="New ingredient" action="Add it" onAction={save}>
      <Field label="Name" value={v.name} onChangeText={(name) => { setErr(''); setV({ ...v, name }); }} autoFocus={!from.name} placeholder="Milk" error={err && !v.name.trim() ? err : ''} testID="ing-name" />
      <View style={{ gap: S.sm }}><Label>What do you pay for it?</Label><Chips value={v.later} onChange={(later) => { setErr(''); setV({ ...v, later }); }} options={[[false, 'I know the price'], [true, 'I write the price later']]} /></View>
      {v.later ? <View style={{ gap: S.sm }}><Label>How is it measured?</Label><Chips value={v.unit} onChange={(unit) => setV({ ...v, unit })} options={[['g', 'Grams'], ['ml', 'Millilitres'], ['piece', 'Pieces']]} /><Txt t="small" c="faint">Dishes with it have no cost until the price is written.</Txt></View> : <PriceForm v={v} onChange={(x) => { setErr(''); setV(x); }} error={v.name.trim() ? err : ''} autoFocus={Boolean(from.name)} />}
      {last && !v.later && number(v.price) !== last.price ? <Row icon={I.Receipt} title={`${small(last.price)} for one ${last.unit || 'piece'}`} sub={`On the bill from ${last.supplier}, ${adLabel(last.date)}`} right={<Btn small title="Use it" onPress={() => { setErr(''); setV({ ...v, price: String(last.price), ...(known ? { amount: '1', unit: last.unit } : {}) }); }} testID="use-bill-price" />} last /> : null}
    </Sheet>
  );
}
