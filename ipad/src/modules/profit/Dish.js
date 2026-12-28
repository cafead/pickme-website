// One dish: what it costs, what it earns, what would happen at another price, and its recipe.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { del, post, put } from '../../core/api';
import { saveContent } from '../../core/content';
import { done } from '../../core/haptic';
import { act, ask, Btn, Card, Chips, Empty, Field, Icons as I, IconBtn, Load, Pic, Pill, Row, Screen, SearchBox, Section, Sheet, Stepper, Txt } from '../../ui';
import { amount, API, Fact, full, Label, money, number, percent, reloadAll, small, Tick, verdict } from './bits';

const HALF = { flexBasis: '40%' }; // two and two

export function DishPage({ params, push, back }) {
  const live = useLive(`${API}/dishes`, 120);
  const dish = live.data && live.data.rows.find((r) => r.key === params.key);
  return <Screen title={dish ? full(dish) : 'Dish'} back={back} live={live}><Load of={live}>{(d) => (dish ? <Dish d={d} dish={dish} push={push} open={(key) => push('dish', { key })} plain /> : <Empty icon={I.ChefHat} title="This dish is no longer on the menu" text="Its recipe was not kept." action="Back to the dishes" onAction={back} />)}</Load></Screen>;
}

export function Dish({ d, dish, push, open, plain }) {
  const things = useLive(`${API}/ingredients`, 300);
  const [sheet, setSheet] = useState('');
  const [word, tone] = verdict(dish.margin, d.target); const ing = (id) => ((things.data || {}).rows || []).find((r) => r.id === id) || { name: '...', unit: 'g' };
  const next = d.rows.find((r) => r.key === d.best.find((k) => !(d.rows.find((q) => q.key === k) || { recipe: 1 }).recipe));
  const write = () => push('recipe', { key: dish.key });
  const drop = async () => { if (await ask('Delete this recipe?', `${full(dish)} has no cost then, and its sales are estimated.`, 'Delete the recipe')) act(async () => { await del(`${API}/recipes?key=${encodeURIComponent(dish.key)}`); await reloadAll(); }, 'Recipe deleted'); };
  return (
    <>
      <Card style={{ gap: S.lg }} testID="dish">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <Pic uri={dish.image} size={64} />
          <View style={{ flex: 1, gap: S.xxs }}>{plain ? null : <Txt t="head">{full(dish)}</Txt>}<Txt t="small" c="soft">{dish.group}</Txt><Txt t="small" c="soft">{dish.sold} sold in 30 days{dish.sold ? `, ${money(dish.money)}` : ''}</Txt></View>
          {dish.margin !== null ? <Pill text={word} tone={tone} /> : null}
        </View>
        {dish.cost !== null ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.lg }}>
              <Fact style={HALF} label="It costs you" value={small(dish.cost)} />
              {dish.price > 0 ? <Fact style={HALF} label={dish.each < 0 ? 'You lose on one' : 'You earn on one'} value={small(Math.abs(dish.each))} tone={dish.each < 0 ? 'bad' : undefined} /> : null}
              {dish.margin !== null ? <Fact style={HALF} label="Margin" value={percent(dish.margin)} sub={`of ${money(dish.price)}`} /> : null}
              {dish.sold ? <Fact style={HALF} label={dish.made < 0 ? 'Lost in 30 days' : 'Earned in 30 days'} value={money(Math.abs(dish.made))} tone={dish.made < 0 ? 'bad' : undefined} sub="After discounts" /> : null}
          </View>
        ) : dish.recipe ? <View style={{ gap: S.sm }}><Txt t="small" c="warn">The cost is not known yet: {dish.missing.join(', ')} {dish.missing.length === 1 ? 'has' : 'have'} no price.</Txt><Btn title="Write the missing price" onPress={() => push('ingredient', { id: dish.recipe.lines.find((l) => ing(l.ing).cost === null)?.ing })} style={{ alignSelf: 'flex-start' }} /></View> : (
          <Empty icon={I.ChefHat} title="No recipe yet" text="Write what goes into one portion, or only what one costs you when you buy it ready." style={{ paddingVertical: S.md }} />
        )}
        {!dish.recipe ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, justifyContent: 'center' }}><Btn kind="main" icon={I.Pencil} title="Write the recipe" onPress={write} testID="write" /><Btn title="Type what one costs" onPress={() => setSheet('ready')} testID="ready" /></View> : null}
        {dish.recipe && next ? <Btn icon={I.ArrowRight} title={`Next recipe: ${full(next)}`} onPress={() => open(next.key)} style={{ alignSelf: 'flex-start' }} testID="next-dish" /> : null}
      </Card>
      {dish.cost !== null && dish.kind !== 'gone' && dish.price > 0 ? <WhatIf key={dish.price} dish={dish} target={d.target} onTarget={() => setSheet('target')} /> : null}
      {dish.recipe ? (
        <Section title="Recipe" note={dish.recipe.makes !== 1 ? `For ${dish.recipe.makes} portions` : 'For one portion'} action="Change" onAction={write} gap={S.sm} testID="recipe-card">
          <View>{dish.recipe.lines.map((l, i, a) => { const g = ing(l.ing); const c = (dish.parts[i] || {}).cost; return <Row key={`${l.ing}${i}`} last={i === a.length - 1} title={g.name} sub={`${amount(l.qty, g.unit)}${l.loss ? `, ${l.loss}% is lost` : ''}`} value={c === null || c === undefined ? 'No price' : small(c)} onPress={() => push('ingredient', { id: l.ing })} />; })}</View>
          {dish.recipe.note ? <Txt t="small" c="soft">{dish.recipe.note}</Txt> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Btn small icon={I.Copy} title="Use for another size or dish" onPress={() => setSheet('copy')} testID="copy" /><Btn small kind="bad" title="Delete the recipe" onPress={drop} /></View>
        </Section>) : null}
      <Ready open={sheet === 'ready'} dish={dish} onClose={() => setSheet('')} />
      <CopySheet open={sheet === 'copy'} d={d} dish={dish} onClose={() => setSheet('')} onDone={(key) => { setSheet(''); if (key) open(key); }} />
      <Target open={sheet === 'target'} value={d.target} onClose={() => setSheet('')} />
    </>
  );
}

// "What if I change the price": the same number sold, and how many fewer would still earn the same.
function WhatIf({ dish, target, onTarget }) {
  const C = useC();
  const [text, setText] = useState(String(dish.price)); const p = number(text); const good = p > 0; const each = good ? p - dish.cost : 0; const margin = good ? (each / p) * 100 : 0;
  const ideal = Math.ceil(Math.round((dish.cost / (1 - target / 100)) * 1e6) / 5e6) * 5; const change = good ? (each - dish.each) * dish.sold : 0; const [word, tone] = verdict(good ? margin : null, target);
  const step = (n) => setText(String(Math.max(5, Math.round(((good ? p : dish.price) + n) / 5) * 5)));
  const fewer = each > dish.each && dish.each > 0 ? Math.floor(dish.sold - (dish.sold * dish.each) / each) : 0;
  const save = async () => {
    if (!(await ask(`Change the price to ${money(p)}?`, `${full(dish)} costs ${money(dish.price)} now. Customers see the new price at once, on the website, in the app and in Billing.`, 'Change the price', { bad: false, no: 'Not now' }))) return;
    const r = await act(() => saveContent((c) => { const it = c.menu.categories.flatMap((g) => g.items || []).find((i) => i.id === dish.id); const size = it && (it.prices || []).find((x) => (x.label || '') === dish.label); if (!size) throw new Error('This dish was taken off the menu. Open the page again.'); size.price = p; }, `${full(dish)}: ${money(dish.price)} to ${money(p)}`), `${full(dish)} costs ${money(p)} now`);
    if (r) { done(); reloadAll(); }
  };
  return (
    <Section title="What if the price changes?" gap={S.md} testID="what-if">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}>
        <IconBtn icon={I.Minus} label="Rs 5 less" onPress={() => step(-5)} disabled={good && p <= 5} testID="less" />
        <Field value={text} onChangeText={setText} accessibilityLabel="Price to try, in rupees" keyboardType="number-pad" textAlign="center" style={{ width: 110 }} testID="try-price" />
        <IconBtn icon={I.Plus} label="Rs 5 more" onPress={() => step(5)} testID="more" />
        <View style={{ flex: 1 }} />
        {good ? <Pill text={`${percent(margin)} ${word}`} tone={tone} style={{ alignSelf: 'center' }} /> : null}
      </View>
      <View style={{ backgroundColor: C.sunk, borderRadius: R.md, padding: S.md, gap: S.xxs }}>
        <Txt t="strong">{!good ? 'Write a price to try' : `You ${each < 0 ? 'lose' : 'earn'} ${small(Math.abs(each))} on one`}</Txt>
        {good ? <Txt t="small" c="soft">{p === dish.price ? 'This is the price now. Try another one.' : dish.sold ? `${money(Math.abs(change))} ${change >= 0 ? 'more' : 'less'} in 30 days if ${dish.sold} are sold again.${fewer > 0 ? ` You could sell ${fewer} fewer and still earn as much as now.` : ''}` : 'None was sold in the last 30 days.'}</Txt> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.sm }}><Txt t="small" c="soft">{ideal > dish.price ? `For a margin of ${target}% it should cost ${money(ideal)}.` : `The price now gives more than the ${target}% you want. ${money(ideal)} would be enough for that.`}</Txt>{ideal > dish.price && ideal !== p ? <Btn small title={`Try ${money(ideal)}`} onPress={() => setText(String(ideal))} testID="try-ideal" /> : null}<Btn small title={`Change the ${target}%`} onPress={onTarget} testID="change-target" /></View>
      {good && p !== dish.price ? dish.kind === 'menu' ? <Btn kind="main" title={`Put ${money(p)} on the menu`} onPress={save} style={{ alignSelf: 'flex-start' }} testID="put-price" /> : <Txt t="small" c="faint">This is sold only at the counter. Change its price in Billing, Set-up.</Txt> : null}
    </Section>
  );
}

function Ready({ open, dish, onClose }) {
  const [price, setPrice] = useState(''); const [n, setN] = useState('1'); const [err, setErr] = useState('');
  const one = number(price) / number(n);
  const save = async () => { if (!(number(price) > 0) || !(number(n) > 0)) { setErr('Write the price, and for how many pieces it is.'); return; } const r = await act(async () => { await post(`${API}/recipes/ready`, { key: dish.key, price: number(price), amount: number(n) }); await reloadAll(); }, 'Cost saved'); if (r) { done(); setPrice(''); setN('1'); setErr(''); onClose(); } };
  return (
    <Sheet open={open} onClose={onClose} title="What does one cost?" action="Save the cost" onAction={save}>
      <Txt c="soft">{full(dish)}: good for what you buy ready (cookies, water, ice cream), or when you already know the cost. You can write a real recipe later.</Txt>
      <View style={{ flexDirection: 'row', gap: S.md }}><Field label="You pay, in rupees" value={price} onChangeText={(v) => { setPrice(v); setErr(''); }} keyboardType="decimal-pad" autoFocus style={{ flex: 1 }} testID="ready-price" /><Field label="For how many" value={n} onChangeText={(v) => { setN(v); setErr(''); }} keyboardType="number-pad" style={{ flex: 1 }} testID="ready-count" /></View>
      {err ? <Txt t="small" c="bad">{err}</Txt> : one > 0 && Number.isFinite(one) ? <Txt t="small" c="soft">One costs {small(one)}. {dish.price > 0 ? `You sell it for ${money(dish.price)} and ${dish.price < one ? 'lose' : 'earn'} ${small(Math.abs(dish.price - one))}.` : ''}</Txt> : null}
    </Sheet>
  );
}

const SCALES = [[1, 'The same'], [0.5, 'Half'], [1.25, 'A quarter more'], [1.5, 'Half more'], [2, 'Double']];
function CopySheet({ open, d, dish, onClose, onDone }) {
  const [to, setTo] = useState([]); const [scale, setScale] = useState(1); const [own, setOwn] = useState(''); const [q, setQ] = useState('');
  const sizes = d.rows.filter((r) => r.id === dish.id && r.key !== dish.key); const words = q.trim().toLowerCase();
  const found = words ? d.rows.filter((r) => r.id !== dish.id && r.kind !== 'gone' && full(r).toLowerCase().includes(words)).slice(0, 12) : d.rows.filter((r) => to.includes(r.key) && r.id !== dish.id);
  const times = scale === 'own' ? number(own) : scale; const flip = (k) => setTo(to.includes(k) ? to.filter((x) => x !== k) : [...to, k]);
  const send = async (replace) => {
    try { await post(`${API}/recipes/copy`, { from: dish.key, to, scale: times, replace }); await reloadAll(); done(); const k = to[0]; setTo([]); setQ(''); onDone(k); } catch (e) {
      if (e.code === 'exists') { if (await ask('Write over the recipe?', `${e.message} It would be replaced.`, 'Replace it')) await send(true); } else act(() => { throw e; });
    }
  };
  const pick = (r) => <Tick key={r.key} title={full(r)} sub={r.recipe ? 'Has a recipe already' : 'No recipe yet'} on={to.includes(r.key)} onPress={() => flip(r.key)} />;
  return (
    <Sheet open={open} onClose={onClose} title={`Use the recipe of ${full(dish)}`} action="Copy the recipe" onAction={() => send(false)} actionOff={!to.length || !(times > 0)}>
      <View style={{ gap: S.sm }}><Label>How big?</Label><Chips value={scale} onChange={setScale} options={[...SCALES, ['own', 'Another size']]} />{scale === 'own' ? <Field label="How many times this recipe" value={own} onChangeText={setOwn} keyboardType="decimal-pad" placeholder="1.3" /> : null}<Txt t="small" c="faint">Every amount is multiplied. You can change single amounts afterwards.</Txt></View>
      {sizes.length ? <View><Label>Other sizes</Label>{sizes.map(pick)}</View> : null}
      <View style={{ gap: S.sm }}><Label>Other dishes</Label><SearchBox value={q} onChange={setQ} placeholder="Search a dish" /><View>{found.map(pick)}</View>{words && !found.length ? <Txt t="small" c="faint">No dish has these words.</Txt> : null}</View>
    </Sheet>
  );
}

function Target({ open, value, onClose }) {
  const [n, setN] = useState(value);
  const save = async () => { const r = await act(async () => { await put(`${API}/settings`, { target: n }); await reloadAll(); }, 'Margin saved'); if (r) onClose(); };
  return (
    <Sheet open={open} onClose={onClose} title="The margin you want" action="Save" onAction={save}>
      <Txt c="soft">The margin is the part of the price that stays after the ingredients. Wages and rent are paid from it. Many cafes aim for 65 to 75%.</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}><Stepper value={n} min={5} max={95} label="percent" onChange={setN} /><Txt>percent of the price</Txt></View>
      <Txt t="small" c="faint">From {n}% a dish is called Good, from {Math.max(0, n - 15)}% Fair, below it Low.</Txt>
    </Sheet>
  );
}
