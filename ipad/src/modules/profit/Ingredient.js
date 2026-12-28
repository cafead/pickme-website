// One ingredient: what it costs now, how the price moved, where it is used.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { useLive } from '../../core/live';
import { del, patch, post } from '../../core/api';
import { adLabel, addDays, plural, today } from '../../core/format';
import { done } from '../../core/haptic';
import { act, ask, Btn, Card, Empty, Field, Icons as I, IconBtn, Load, Pill, Row, Screen, SearchBox, Section, Sheet, Txt } from '../../ui';
import { amount, API, costOf, DayChoice, Fact, money, percent, plainNumber, priceBody, priceError, PriceForm, priceText, reloadAll, since, small, unitWord } from './bits';

export function IngredientPage({ params, push, back }) {
  const live = useLive(`${API}/ingredients`, 120); const i = live.data && live.data.rows.find((r) => r.id === params.id);
  return <Screen title={i ? i.name : 'Ingredient'} back={back} live={live}><Load of={live}>{(d) => (i ? <Ingredient i={i} d={d} push={push} onGone={back} plain /> : <Empty icon={I.ShoppingBasket} title="This ingredient was deleted" action="Back" onAction={back} />)}</Load></Screen>;
}

export function Ingredient({ i, d, push, onGone, plain }) {
  const [sheet, setSheet] = useState('');
  const each = i.unit === 'piece' ? 1 : 100;
  const drop = async () => { if (await ask(`Delete ${i.name}?`, 'Its prices are deleted with it.', 'Delete it')) { const r = await act(async () => { await del(`${API}/ingredients/${i.id}`); await reloadAll(); }, `${i.name} deleted`); if (r) onGone(); } };
  const dropPrice = async (p) => { if (await ask('Delete this price?', `${priceText(p)}, from ${adLabel(p.from)}. The days after it are worked out with the price before.`, 'Delete the price')) act(async () => { await del(`${API}/ingredients/${i.id}/price/${p.id}`); await reloadAll(); }, 'Price deleted'); };
  return (
    <>
      <Card style={{ gap: S.lg }} testID="ingredient">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><View style={{ flex: 1 }}>{plain ? null : <Txt t="head">{i.name}</Txt>}<Txt t="small" c="soft">{i.supply ? `In your supplies list as ${i.supply.name}, ${plainNumber(i.supply.left)} ${i.supply.unit} left` : 'Not linked to the supplies list'}</Txt></View><IconBtn icon={I.Pencil} label="Change the name or the link" onPress={() => setSheet('name')} testID="edit-ingredient" /></View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.lg }}>
          <Fact label="You pay" value={i.now ? money(i.now.price) : 'Not written'} sub={i.now ? `for ${i.now.amount === 1 && i.now.unit === 'piece' ? 'one' : `${plainNumber(i.now.amount)} ${unitWord(i.now.unit)}`}` : undefined} tone={i.now ? undefined : 'warn'} />
          {i.cost !== null ? <Fact label={each === 1 ? 'One piece' : `100 ${i.unit}`} value={small(i.cost * each)} /> : null}
          {i.use30.qty > 0 ? <Fact label="Used in 30 days" value={each === 1 ? plainNumber(i.use30.qty) : amount(i.use30.qty, i.unit)} sub={`${each === 1 ? 'pieces, ' : ''}${money(i.use30.money)}`} /> : null}
        </View>
        <Btn kind="main" title={i.now ? 'Write a new price' : 'Write the price'} onPress={() => setSheet('price')} style={{ alignSelf: 'flex-start' }} testID="new-price" />
      </Card>
      <Section title="Prices" note="Older days keep the price they had then." gap={0}>
        {i.prices.length ? i.prices.map((p, n) => { const before = i.prices[n + 1]; const up = before ? (costOf(p) / costOf(before) - 1) * 100 : 0; return <Row key={p.id} last={n === i.prices.length - 1} title={priceText(p)} sub={`${p.from > today() ? 'Counts from' : 'From'} ${since(p.from)}${p.source === 'bill' ? ', from a supplier\'s bill' : ''}`} right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}>{before && Math.abs(up) >= 0.5 ? <Pill text={`${percent(Math.abs(up))} ${up > 0 ? 'dearer' : 'cheaper'}`} tone={up > 0 ? 'bad' : 'ok'} icon={up > 0 ? I.ArrowUp : I.ArrowDown} style={{ alignSelf: 'center' }} /> : null}<IconBtn icon={I.Trash2} size={18} label={`Delete the price ${priceText(p)}`} onPress={() => dropPrice(p)} /></View>} />; }) : <Txt t="small" c="soft">No price yet. Dishes with {i.name} have no cost until you write one.</Txt>}
      </Section>
      <Section title={i.used.length ? `In ${plural(i.used.length, 'recipe')}` : 'In no recipe'} gap={0}>
        {i.used.length ? i.used.map((u, n) => <Row key={u.key} last={n === i.used.length - 1} title={u.name} onPress={() => push('dish', { key: u.key })} />) : <View style={{ gap: S.md }}><Txt t="small" c="soft">You can delete it when you do not need it.</Txt><Btn small kind="bad" title={`Delete ${i.name}`} onPress={drop} style={{ alignSelf: 'flex-start' }} testID="delete-ingredient" /></View>}
      </Section>
      <NewPrice open={sheet === 'price'} i={i} onClose={() => setSheet('')} />
      <Names open={sheet === 'name'} i={i} d={d} onClose={() => setSheet('')} />
    </>
  );
}

function NewPrice({ open, i, onClose }) {
  const [v, setV] = useState({ price: '', amount: '1', unit: 'piece' }); const [from, setFrom] = useState(today()); const [err, setErr] = useState('');
  useEffect(() => { if (open) { setV({ price: '', amount: i.now ? plainNumber(i.now.amount) : '1', unit: i.now ? i.now.unit : { g: 'kg', ml: 'litre', piece: 'piece' }[i.unit] }); setFrom(today()); setErr(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = costOf(priceBody(v)); const up = now && i.cost ? (now / i.cost - 1) * 100 : 0;
  const save = async () => { const e = priceError(v); if (e) { setErr(e); return; } const r = await act(async () => { await post(`${API}/ingredients/${i.id}/price`, { ...priceBody(v), from }); await reloadAll(); }, 'Price saved'); if (r) { done(); onClose(); } };
  return (
    <Sheet open={open} onClose={onClose} title={`Price of ${i.name}`} action="Save the price" onAction={save}>
      {i.now ? <Txt c="soft">Now: {priceText(i.now)}, since {since(i.now.from)}.</Txt> : null}
      <PriceForm v={v} onChange={(x) => { setErr(''); setV(x); }} base={i.prices.length || i.used.length ? i.unit : null} error={err} autoFocus />
      {Math.abs(up) >= 0.5 ? <Pill text={`${percent(Math.abs(up))} ${up > 0 ? 'dearer' : 'cheaper'} than now`} tone={up > 0 ? 'bad' : 'ok'} /> : null}
      {Math.abs(up) > 200 || up < -70 ? <Txt t="small" c="warn">That is a big step. Check the price and the amount once more.</Txt> : null}
      <DayChoice label="From which day?" value={from} onChange={setFrom} extra={[[addDays(today(), -1), 'Yesterday']]} />
    </Sheet>
  );
}

function Names({ open, i, d, onClose }) {
  const [name, setName] = useState(i.name); const [link, setLink] = useState(i.supplyId); const [q, setQ] = useState('');
  useEffect(() => { if (open) { setName(i.name); setLink(i.supplyId); setQ(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = [...(i.supply ? [i.supply] : []), ...d.supplies]; const words = q.trim().toLowerCase(); const on = all.find((s) => s.id === link); const found = words ? all.filter((s) => s.name.toLowerCase().includes(words)).slice(0, 10) : [];
  const save = async () => { const r = await act(async () => { await patch(`${API}/ingredients/${i.id}`, { name: name.trim(), supplyId: link }); await reloadAll(); }, 'Saved'); if (r) onClose(); };
  return (
    <Sheet open={open} onClose={onClose} title={i.name} action="Save" onAction={save}>
      <Field label="Name" value={name} onChangeText={setName} error={name.trim() ? '' : 'Write the name of the ingredient.'} testID="rename" />
      <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>The same thing in the supplies list</Txt>{on ? <Row last title={on.name} sub="Linked. A new price on a supplier's bill is written here too." right={<Btn small title="Take the link off" onPress={() => setLink('')} />} /> : <><SearchBox value={q} onChange={setQ} placeholder="Search the supplies list" /><View>{found.map((s, n) => <Row key={s.id} last={n === found.length - 1} title={s.name} onPress={() => { setLink(s.id); setQ(''); }} />)}</View>{words && !found.length ? <Txt t="small" c="faint">Nothing in the supplies list has these words, or it is linked already.</Txt> : null}</>}</View>
    </Sheet>
  );
}
