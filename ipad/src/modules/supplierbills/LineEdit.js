// One line of a bill: closed it shows the thing, the amount, the money and what is odd about it; open it can be corrected.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { Btn, Chips, Field, Press, Txt, Icons as I } from '../../ui';
import { amount, day, howMuch, known, lineName, lineTotal, pc, r2, rp, toNum, units as manyOf } from './data';
import Pick from './Pick';

// What is worth saying about a line. c = the server's checks for it.
export function flags(l, c = {}) {
  const out = [];
  if (l.sure !== 'sure') out.push(['warn', `${l.sure === 'guess' ? 'Guessed' : 'Check this'}${l.why ? `: ${l.why}` : ''}`]);
  if (c.made !== undefined) out.push(['warn', `${amount(l.qty)} × ${amount(l.price)} is ${rp(c.made)}, the bill says ${rp(l.total)}`]);
  if (c.before && c.before.moved) out.push([c.before.pct > 0 ? 'bad' : 'ok', `${c.before.pct > 0 ? 'Up' : 'Down'} ${pc(c.before.pct)}: ${rp(c.before.was)} on ${day(c.before.date)}${c.before.same ? '' : ` from ${c.before.supplier}`}, now ${rp(c.price)}${c.unit ? ` for one ${c.unit}` : ''}`]);
  if (c.per) out.push(['warn', `How many ${manyOf(l.supplyUnit)} are in one ${l.unit || 'of these'}? Then it can go to the stock.`]);
  return out;
}
export function Flags({ list }) {
  const C = useC();
  return list.map(([tone, text]) => { const Icon = tone === 'bad' ? I.TrendingUp : tone === 'ok' ? I.TrendingDown : I.TriangleAlert; return <View key={text} style={{ flexDirection: 'row', gap: S.sm, alignItems: 'flex-start' }}><Icon size={15} color={C[tone]} style={{ marginTop: 2 }} /><Txt t="small" c={tone} style={{ flex: 1 }}>{text}</Txt></View>; });
}

// A box for a figure. Keeps what she types as text, gives a number (null when empty).
export function Num({ label, value, onChange, style, hint, testID }) {
  const [text, setText] = useState(null); // null: not being typed, so the value itself is shown
  const bad = text !== null && toNum(text) === undefined;
  return <Field label={label} style={style} testID={testID} hint={hint} keyboardType="decimal-pad" selectTextOnFocus value={text === null ? (known(value) ? String(value) : '') : text} error={bad ? 'Only a number' : undefined} onChangeText={(t) => { setText(t); const n = toNum(t); if (n !== undefined) onChange(n); }} onBlur={() => { if (!bad) setText(null); }} />;
}

export default function LineEdit({ l, c = {}, open, onOpen, onChange, onRemove, setup, last }) {
  const C = useC(); const list = flags(l, c); const unsure = l.sure !== 'sure';
  return (
    <View style={{ borderBottomWidth: last ? 0 : 0.5, borderBottomColor: C.line, marginHorizontal: -S.sm, paddingHorizontal: S.sm, borderRadius: open || unsure ? R.sm : 0, backgroundColor: open ? 'transparent' : unsure ? C.warnSoft : 'transparent' }}>
      <Press still onPress={onOpen} state={{ expanded: open }} testID={`line-${lineName(l)}`} label={`${lineName(l)}, ${howMuch(l.qty, l.unit)}, ${rp(lineTotal(l))}. ${list.map((f) => f[1]).join('. ')}`} style={{ paddingVertical: S.md, gap: S.xs, minHeight: 56 }}>
        <View style={{ flexDirection: 'row', gap: S.md, alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}><Txt t="strong">{lineName(l)}</Txt><Txt t="small" c="soft">{[l.name && l.name !== lineName(l) ? l.name : '', known(l.qty) ? `${howMuch(l.qty, l.unit)}${known(l.price) ? ` × ${rp(l.price)}` : ''}` : 'amount?', l.skip ? 'not counted in the stock' : ''].filter(Boolean).join(' · ')}</Txt></View>
          <Txt t="strong" style={{ fontVariant: ['tabular-nums'] }}>{lineTotal(l) ? rp(lineTotal(l)) : '?'}</Txt>
          {open ? <I.ChevronUp size={18} color={C.faint} style={{ marginTop: 2 }} /> : <I.ChevronDown size={18} color={C.faint} style={{ marginTop: 2 }} />}
        </View>
        <Flags list={list} />
      </Press>
      {open ? <Form l={l} c={c} onChange={onChange} onRemove={onRemove} setup={setup} onClose={onOpen} /> : unsure ? <Btn small icon={I.Check} title="This is right" onPress={() => onChange({ sure: 'sure', why: '' })} style={{ alignSelf: 'flex-start', marginBottom: S.md, backgroundColor: C.card }} testID={`right-${lineName(l)}`} /> : null}
    </View>
  );
}

function Form({ l, c, onChange, onRemove, onClose, setup }) {
  const [pick, setPick] = useState('');
  // The total follows the amount and the price, unless the bill's own total says something else.
  const money = (p) => { const n = { ...l, ...p }; const follows = !known(l.total) || (known(l.qty) && known(l.price) && r2(l.qty * l.price) === l.total); onChange({ ...p, sure: 'sure', why: '', ...(follows && known(n.qty) && known(n.price) ? { total: r2(n.qty * n.price) } : {}) }); };
  const units = [...new Set([l.unit, l.supplyUnit, 'kg', 'litre', 'piece', 'packet', 'carton', 'bottle', 'g', 'ml', 'dozen', 'box', 'sack'].filter(Boolean))].slice(0, 12);
  return (
    <View style={{ gap: S.md, paddingBottom: S.lg }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
        <Field label="What it is" style={{ flexGrow: 1, flexBasis: 180 }} value={l.meaning} onChangeText={(v) => onChange({ meaning: v })} testID="line-meaning" />
        <Field label="As written on the bill" style={{ flexGrow: 1, flexBasis: 180 }} value={l.name} onChangeText={(v) => onChange({ name: v })} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
        <Num label="How many" style={{ flexGrow: 1, flexBasis: 90 }} value={l.qty} onChange={(v) => money({ qty: v })} testID="line-qty" />
        <Num label={`Price for one ${l.unit || ''}`.trim()} style={{ flexGrow: 1, flexBasis: 120 }} value={l.price} onChange={(v) => money({ price: v })} testID="line-price" />
        <Num label="Total" style={{ flexGrow: 1, flexBasis: 120 }} value={l.total} onChange={(v) => onChange({ total: v, sure: 'sure', why: '' })} testID="line-total" />
      </View>
      <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>Unit</Txt><Chips options={units} value={l.unit} onChange={(v) => onChange({ unit: v, per: null })} /></View>
      <Link name="In the cafe's stock" value={l.supplyId ? `${l.supplyName}${c.adds ? `, ${howMuch(c.adds, l.supplyUnit)}` : ''}` : l.skip ? 'Not counted' : c.maybe ? `Is it ${c.maybe.supplyName}?` : 'Not chosen yet'} onPress={() => setPick('supply')} extra={!l.supplyId && c.maybe ? <Btn small icon={I.Check} title={`Yes, ${c.maybe.supplyName}`} onPress={() => onChange({ ...c.maybe, unit: l.unit || c.maybe.supplyUnit, skip: false })} /> : null} testID="line-supply" />
      {l.supplyId && (c.per || (known(l.per) && l.per !== 1)) ? <Num label={`How many ${manyOf(l.supplyUnit)} are in one ${l.unit || 'of these'}?`} value={l.per} onChange={(v) => onChange({ per: v })} hint="Remembered for the next bill from this supplier." testID="line-per" /> : null}
      {setup.costs && setup.ingredients.length ? <Link name="In the dish costs" value={c.dish || 'None of the ingredients'} onPress={() => setPick('dish')} testID="line-dish" /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Btn small icon={I.Check} title="Done" onPress={() => { onChange({ sure: 'sure', why: '' }); onClose(); }} testID="line-done" /><Btn small kind="bad" icon={I.Trash2} title="Delete this line" onPress={onRemove} testID="line-delete" /></View>
      <Pick open={pick === 'supply'} title={`What is ${lineName(l)}?`} list={setup.supplies} value={l.supplyId} start={lineName(l)} none="The cafe does not count this" onClose={() => setPick('')} onPick={(x) => onChange(x ? { supplyId: x.id, supplyName: x.name, supplyUnit: x.unit, unit: l.unit || x.unit, per: null, skip: false } : { supplyId: '', supplyName: '', supplyUnit: '', per: null, skip: true })} />
      <Pick open={pick === 'dish'} title="Which ingredient is it?" list={setup.ingredients} value={l.ingredientId} start={lineName(l)} none="None of the ingredients" onClose={() => setPick('')} onPick={(x) => onChange({ ingredientId: x ? x.id : '' })} />
    </View>
  );
}
function Link({ name, value, onPress, extra, testID }) {
  const C = useC();
  return (
    <View style={{ gap: S.sm }}>
      <Txt t="small" c="soft" style={{ fontWeight: '600' }}>{name}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.sm }}>
        <Press still onPress={onPress} label={`${name}: ${value}. Change`} testID={testID} style={{ flexGrow: 1, flexBasis: 200, flexDirection: 'row', alignItems: 'center', minHeight: 44, borderRadius: R.md, backgroundColor: C.sunk, paddingHorizontal: S.md }}><Txt style={{ flex: 1 }}>{value}</Txt><I.ChevronRight size={18} color={C.faint} /></Press>
        {extra}
      </View>
    </View>
  );
}
