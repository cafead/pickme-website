// Writing a recipe: pick what goes in, write how much, see the cost at once. A half-written recipe is kept until it is saved.
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { S, R, useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { put } from '../../core/api';
import { newId } from '../../core/format';
import { done } from '../../core/haptic';
import { act, ask, Btn, Card, Chips, Columns, Empty, Field, Icons as I, IconBtn, Load, Pill, Screen, Section, Txt } from '../../ui';
import { API, Fact, full, lineCost, money, number, percent, plainNumber, reloadAll, small, unitWord, verdict } from './bits';
import { AddIngredient, PickIngredient } from './Pick';

const slot = (key) => `pm.recipe.${key}`;
export default function Recipe({ params, back, push }) {
  const dishes = useLive(`${API}/dishes`, 0); const things = useLive(`${API}/ingredients`, 0);
  const both = { ...dishes, data: dishes.data && things.data ? { dish: dishes.data.rows.find((r) => r.key === params.key), target: dishes.data.target, things: things.data } : null, error: dishes.error || things.error, reload: () => Promise.all([dishes.reload(), things.reload()]) };
  if (both.data && both.data.dish) return <Form {...both.data} back={back} push={push} />;
  return <Screen title="Recipe" back={back}><Card><Load of={both} rows={5}>{() => <Empty icon={I.ChefHat} title="This dish is no longer on the menu" action="Back" onAction={back} />}</Load></Card></Screen>;
}

const asForm = (recipe) => ({ lines: ((recipe || {}).lines || []).map((l) => ({ id: newId('l'), ing: l.ing, qty: plainNumber(l.qty), loss: l.loss ? String(l.loss) : '' })), makes: String((recipe || {}).makes || 1), note: (recipe || {}).note || '' });
const same = (a, b) => JSON.stringify([a.lines.map((l) => [l.ing, l.qty, l.loss]), a.makes, a.note]) === JSON.stringify([b.lines.map((l) => [l.ing, l.qty, l.loss]), b.makes, b.note]);

function Form({ dish, target, things, back }) {
  const [f, setF] = useState(() => asForm(dish.recipe)); const first = useRef(f); const [old, setOld] = useState(false);
  const [pick, setPick] = useState(false); const [fresh, setFresh] = useState(null); const [err, setErr] = useState(null); const [busy, setBusy] = useState(false); const [last, setLast] = useState('');
  const changed = !same(f, first.current); const loaded = useRef(false);
  useEffect(() => { AsyncStorage.getItem(slot(dish.key)).then((t) => { const d = t && JSON.parse(t); if (d && !same(d, first.current)) { setF(d); setOld(true); } }).catch(() => {}).finally(() => { loaded.current = true; }); }, [dish.key]);
  useEffect(() => { if (!loaded.current) return; if (changed) AsyncStorage.setItem(slot(dish.key), JSON.stringify(f)).catch(() => {}); else AsyncStorage.removeItem(slot(dish.key)).catch(() => {}); }, [f, changed, dish.key]);
  const by = (id) => things.rows.find((r) => r.id === id);
  const set = (id, x) => { setErr(null); setF((o) => ({ ...o, lines: o.lines.map((l) => (l.id === id ? { ...l, ...x } : l)) })); };
  const add = (ing) => { const l = { id: newId('l'), ing: ing.id, qty: '', loss: '' }; setLast(l.id); setErr(null); setF((o) => ({ ...o, lines: [...o.lines, l] })); };
  const costs = f.lines.map((l) => lineCost((by(l.ing) || {}).cost, number(l.qty), number(l.loss) || 0)); const makes = number(f.makes);
  const sum = costs.reduce((n, c) => n + (c || 0), 0); const each = makes > 0 ? sum / makes : 0; const whole = f.lines.length > 0 && costs.every((c) => c !== null); const margin = dish.price > 0 ? ((dish.price - each) / dish.price) * 100 : null; const [word, tone] = verdict(whole ? margin : null, target);
  const save = async () => {
    const bad = f.lines.find((l) => !(number(l.qty) > 0)); const lossy = f.lines.find((l) => l.loss && !(number(l.loss) >= 0 && number(l.loss) <= 90));
    if (!f.lines.length) return setErr({ text: 'Add at least one ingredient.' });
    if (bad) return setErr({ id: bad.id, field: 'qty', text: `Write how much ${(by(bad.ing) || {}).name || 'of this'} goes in.` });
    if (lossy) return setErr({ id: lossy.id, field: 'loss', text: 'The loss must be between 0 and 90.' });
    if (!(makes > 0)) return setErr({ field: 'makes', text: 'Write how many portions this recipe makes.' });
    setBusy(true);
    const r = await act(async () => { await put(`${API}/recipes`, { key: dish.key, lines: f.lines.map((l) => ({ ing: l.ing, qty: number(l.qty), loss: number(l.loss) || 0 })), makes, note: f.note }); await AsyncStorage.removeItem(slot(dish.key)); await reloadAll(); }, 'Recipe saved');
    setBusy(false); if (r) { done(); first.current = f; back(); }
    return undefined;
  };
  const leave = async () => { if (changed && !(await ask('Leave without saving?', 'What you wrote is kept on this iPad and is here again when you open this recipe.', 'Leave', { bad: false, no: 'Stay here' }))) return; back(); };
  const times = (n) => { setErr(null); setF((o) => ({ ...o, lines: o.lines.map((l) => (number(l.qty) > 0 ? { ...l, qty: plainNumber(number(l.qty) * n) } : l)) })); };
  const list = (
    <Section title="What goes in" note={makes > 1 ? `For all ${plainNumber(makes)} portions together` : 'For one portion'} gap={S.md} testID="lines">
      {f.lines.map((l, i) => <Line key={l.id} l={l} n={i} ing={by(l.ing)} cost={costs[i]} set={set} focus={last === l.id} err={err && err.id === l.id ? err : null} off={() => { setErr(null); setF((o) => ({ ...o, lines: o.lines.filter((x) => x.id !== l.id) })); }} />)}
      {!f.lines.length ? <Txt t="small" c="soft">Milk, coffee, sugar, the cup, the straw: everything you buy for it.</Txt> : null}
      {err && !err.id && err.field !== 'makes' ? <Txt t="small" c="bad" accessibilityLiveRegion="polite">{err.text}</Txt> : null}
      <Btn icon={I.Plus} kind={f.lines.length ? 'plain' : 'main'} title="Add an ingredient" onPress={() => setPick(true)} style={{ alignSelf: 'flex-start' }} testID="add-line" />
    </Section>
  );
  const side = (
    <>
      <Card style={{ gap: S.md }} testID="recipe-cost">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.lg }}><Fact label={whole || !f.lines.length ? 'One costs you' : 'So far'} value={small(each)} />{dish.price > 0 ? <Fact label="You sell it for" value={money(dish.price)} /> : null}</View>
        {whole && margin !== null ? <Pill text={`${percent(margin)} margin, ${word}`} tone={tone} /> : <Txt t="small" c={f.lines.some((l, i) => costs[i] === null && number(l.qty) > 0) ? 'warn' : 'faint'}>{f.lines.some((l, i) => costs[i] === null && number(l.qty) > 0) ? 'An ingredient has no price yet, so the cost is not complete.' : 'The cost shows here while you write.'}</Txt>}
      </Card>
      <Section title="How many does it make?" gap={S.md}>
        <Field label="Portions" value={f.makes} onChangeText={(v) => { setErr(null); setF({ ...f, makes: v }); }} keyboardType="decimal-pad" hint="1 for a cup. For a whole cake that you cut, write the slices, for example 8." error={err && err.field === 'makes' ? err.text : ''} testID="makes" />
        {f.lines.some((l) => number(l.qty) > 0) ? <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>Change all amounts at once</Txt><Chips value={null} onChange={times} options={[[0.5, 'Half'], [1.1, '10% more'], [1.5, 'Half more'], [2, 'Double']]} /></View> : null}
        <Field label="Note (optional)" value={f.note} onChangeText={(note) => setF({ ...f, note })} multiline placeholder="How it is made, which cup" testID="recipe-note" />
      </Section>
    </>
  );
  return (
    <Screen title={dish.recipe ? `Recipe: ${full(dish)}` : `New recipe: ${full(dish)}`} back={leave} testID="recipe" actions={<Btn kind={f.lines.length ? 'main' : 'plain'} title="Save the recipe" onPress={save} busy={busy} testID="save-recipe" />}>
      {old ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.sm }}><Txt t="small" c="soft">This is what you had written and not saved.</Txt><Btn small title="Start again" onPress={() => { setF(first.current); setOld(false); }} /></View> : null}
      <Columns left={list} right={side} at={840} />
      <PickIngredient open={pick} things={things} have={f.lines.map((l) => l.ing)} onClose={() => setPick(false)} onPick={(i) => { setPick(false); add(i); }} onNew={(x) => { setPick(false); setFresh(x); }} />
      <AddIngredient from={fresh} onClose={() => setFresh(null)} onAdded={(i) => { setFresh(null); add(i); }} />
    </Screen>
  );
}

function Line({ l, n, ing, cost, set, off, focus, err }) {
  const C = useC(); const [loss, setLoss] = useState(Boolean(l.loss));
  if (!ing) return <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}><Txt c="bad" style={{ flex: 1 }}>This ingredient is no longer in the list.</Txt><IconBtn icon={I.X} label="Take this line off" onPress={off} /></View>;
  const showLoss = loss || (err && err.field === 'loss');
  return (
    <View style={{ borderWidth: 1, borderColor: err ? C.bad : C.line, borderRadius: R.md, padding: S.md, gap: S.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <View style={{ flex: 1 }}><Txt t="strong">{ing.name}</Txt><Txt t="small" c={ing.cost === null ? 'warn' : 'soft'}>{ing.cost === null ? 'No price yet' : cost !== null ? `Costs ${small(cost)}` : 'Write how much'}</Txt></View>
        <IconBtn icon={I.X} label={`Take ${ing.name} off`} onPress={off} style={{ marginRight: -S.sm }} testID={`off-${n}`} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md, alignItems: 'flex-end' }}>
        <Field label={`How much, in ${unitWord(ing.unit)}`} value={l.qty} onChangeText={(qty) => set(l.id, { qty })} keyboardType="decimal-pad" autoFocus={focus} selectTextOnFocus style={{ flexGrow: 1, flexBasis: 140 }} testID={`qty-${n}`} />
        {showLoss ? <Field label="Lost, in %" value={l.loss} onChangeText={(v) => set(l.id, { loss: v })} keyboardType="decimal-pad" placeholder="0" style={{ flexGrow: 1, flexBasis: 110 }} testID={`loss-${n}`} /> : <Btn small kind="quiet" title="Some is lost" onPress={() => setLoss(true)} label={`Some ${ing.name} is lost when preparing`} style={{ marginBottom: 2 }} testID={`lossy-${n}`} />}
      </View>
      {showLoss ? <Txt t="small" c="faint">Peel, bones, what stays in the jug. With 20% lost, 80 {unitWord(ing.unit)} in the cup cost as much as 100.</Txt> : null}
      {err ? <Txt t="small" c="bad" accessibilityLiveRegion="polite">{err.text}</Txt> : null}
    </View>
  );
}
