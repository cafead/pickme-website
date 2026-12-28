// The real profit of a day, a week or a month: sales, then what is taken off, step by step, and how sure the figure is.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { S, R, T, useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { put } from '../../core/api';
import { addDays, adLabel, bsLabel, dayName, plural, today, weekday } from '../../core/format';
import { act, Btn, Card, Columns, Count, Empty, Icons as I, IconBtn, Level, Line, Load, Pill, Row, Section, Seg, Sheet, Split, Toggle, Txt } from '../../ui';
import { API, full, money, percent, reloadAll, since, useKept } from './bits';
import { DayProfit, Steps } from './graphs';

export default function Real({ push, setTab, onPath }) {
  const [by, setBy] = useState('day');
  const [day, setAt] = useState(''); const at = day || today(); // '' = today, also after midnight
  const path = `${API}/report?by=${by}&at=${at}`; const live = useLive(path, 60);
  useEffect(() => onPath(path), [path, onPath]);
  const { data: d, old } = useKept(live);
  const name = !d ? ' ' : d.by === 'day' ? dayName(d.from) : d.by === 'month' ? d.name : `${adLabel(d.from)} to ${adLabel(d.to)}`;
  const last = !d || d.to >= d.today;
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.md }}>
        <Seg options={[['day', 'Day'], ['week', 'Week'], ['month', 'Month']]} value={by} onChange={setBy} />
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <IconBtn icon={I.ChevronLeft} label={`The ${by} before`} disabled={!d || (d.first && d.from <= d.first)} onPress={() => setAt(addDays(d.from, -1))} testID="before" />
          <Txt t="strong" center style={{ minWidth: 150 }}>{name}</Txt>
          <IconBtn icon={I.ChevronRight} label={`The ${by} after`} disabled={last} onPress={() => setAt(addDays(d.to, 1) >= d.today ? '' : addDays(d.to, 1))} testID="after" />
        </View>
        {(d ? last : at === today()) ? null : <Btn kind="quiet" small title={by === 'day' ? 'Go to today' : `Go to this ${by}`} onPress={() => setAt('')} />}
      </View>
      {!d ? <Card><Load of={live} rows={5}>{() => null}</Load></Card> : (
        <View style={{ gap: S.lg, opacity: old ? 0.6 : 1 }}>
          {d.ready.costs && d.ready.recipes ? null : <First d={d} setTab={setTab} />}
          <Answer d={d} by={d.by} />
          {d.ready.costs && d.ready.recipes ? <First d={d} setTab={setTab} /> : null}
          <Columns
            left={<><Section title="Day by day" note={d.ready.costs > 0 && d.ready.recipes > 0 ? 'Up is profit, down is loss. Press a day to open it.' : 'What was left of the sales, before the missing costs. Press a day to open it.'}><DayProfit sure={d.ready.costs > 0 && d.ready.recipes > 0} days={d.graph} on={d.by === 'day' ? d.from : null} onPick={(day) => { setBy('day'); setAt(day); }} /></Section><Taken d={d} setTab={setTab} /></>}
            right={<><Sure d={d} push={push} setTab={setTab} /><Even d={d} setTab={setTab} /></>} />
        </View>)}
    </>
  );
}

// Until the first figures are in: what to do, in order. On top while the profit is not real at all, below it afterwards.
function First({ d, setTab }) {
  const dishes = useLive(`${API}/dishes`, 300);
  const best = dishes.data ? dishes.data.best : []; const has = new Set((dishes.data ? dishes.data.rows : []).filter((r) => r.recipe).map((r) => r.key)); const done = best.filter((k) => has.has(k)).length;
  if (!dishes.data || (d.ready.costs && best.length && done === best.length)) return null;
  return (
    <Section title="To make this figure real" gap={0}>
      <Row icon={d.ready.costs ? I.CircleCheck : I.Banknote} tone={d.ready.costs ? 'ok' : undefined} title="Write your monthly costs" sub={d.ready.costs ? plural(d.ready.costs, 'cost', 'costs') : 'Wages, rent, electricity, internet, gas. About five minutes, once.'} right={<Btn small kind={d.ready.costs ? 'plain' : 'main'} title={d.ready.costs ? 'Open' : 'Start'} onPress={() => setTab('costs')} testID="first-costs" />} />
      <Row last icon={I.ChefHat} title={`Recipes of your ${best.length} best sellers`} sub={`${done} of ${best.length} done. One dish takes about two minutes.`} right={<Btn small kind={d.ready.costs ? 'main' : 'plain'} title={done ? 'Go on' : 'Start'} onPress={() => setTab('dishes')} testID="first-recipes" />} />
      <Level value={best.length ? done / best.length : 0} />
    </Section>
  );
}

const HOW = [
  ['Sales', 'Every paid bill on the day it was paid, and orders without a bill, also those still open and not paid yet, after discounts and points. The same total as on the Sales page. Delivery charges are in it.'],
  ['Ingredients', 'What the recipes say went into everything that was sold, at the price of that day. Dishes without a recipe are estimated at your average, or left out when you switch that off. Extras that a guest adds to a drink have no cost yet.'],
  ['Monthly costs', 'Wages, rent and the others, shared out over the days of the month. Each day carries its part, also a day with no sales.'],
  ['Other expenses', 'What was written as an expense in Billing and is neither an ingredient nor a monthly cost. It counts on the day it was paid.'],
  ['When you change a recipe', 'The new recipe counts for past days too. A new price counts only from its day.'],
];
const beside = (d, by) => (by === 'day' ? `last ${weekday(d.before.from)}` : d.before.from === d.before.to ? adLabel(d.before.from) : `${adLabel(d.before.from)} to ${adLabel(d.before.to)}`);
function Answer({ d, by }) {
  const C = useC();
  const s = d.sums; const loss = s.profit < 0; const diff = s.profit - d.before.profit; const now = d.until === d.today;
  const words = loss || d.before.profit < 0 ? ['better', 'worse'] : ['more', 'less'];
  const sure = d.ready.costs > 0 && d.ready.recipes > 0; // before that the figure is not a profit yet, and does not say so
  const parts = s.guessed > 0 ? `${money(s.known)} from your recipes, about ${money(s.guessed)} estimated` : d.sure.bought ? 'What was spent on ingredients, until your first recipe is written' : 'From your recipes';
  const steps = [
    { id: 'sales', name: 'Sales', value: s.sales, kind: 'start', about: `${plural(s.count, 'sale')}${s.fees ? `, with ${money(s.fees)} of delivery charges` : ''}` },
    { id: 'food', name: 'Ingredients', value: s.food, kind: 'less', about: parts },
    { id: 'fixed', name: 'Monthly costs', value: s.fixed, kind: 'less', about: d.fixed.length ? d.fixed.slice(0, 4).map((c) => `${c.name} ${money(c.amount)}`).join(', ') + (d.fixed.length > 4 ? ` and ${d.fixed.length - 4} more` : '') : 'No wages or rent written yet' },
    { id: 'other', name: 'Other expenses', value: s.other, kind: 'less', about: d.others.length ? d.others.slice(0, 3).map((e) => `${e.what} ${money(e.amount)}`).join(', ') + (d.others.length > 3 ? ' and more' : '') : 'Nothing else was spent' },
    { id: 'profit', name: !sure ? 'Left so far' : loss ? 'Loss' : 'Profit', value: s.profit, kind: 'end', calm: !sure, about: s.sales > 0 ? `${money(s.profit)} is ${percent((s.profit / s.sales) * 100)} of the sales` : 'No sales' },
  ];
  const costs = steps.filter((x) => x.kind === 'less' && x.value); // one cost and what is left: a line says it, bars would only be heavy
  const none = steps.filter((x) => x.kind === 'less' && !x.value).map((x) => (x.id === 'food' ? 'No ingredients are taken off yet' : x.about));
  return (
    <Card pad={S.xl} style={{ gap: S.lg }} testID="answer">
      <View>
        <Txt t="small" c="soft">{!sure ? 'Sales less what was spent' : loss ? 'Real loss' : 'Real profit'}{now ? (by === 'day' ? ' today, so far' : ', up to today') : ''}</Txt>
        <Count value={s.profit} format={money} style={[sure ? T.hero : T.figure, { color: loss ? C.bad : C.ink }]} maxFontSizeMultiplier={1.3} testID="profit-figure" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.sm }}>
          {!sure ? <Txt t="small" c="soft">Not your profit yet: {[d.ready.costs ? '' : 'the monthly costs', d.ready.recipes ? '' : 'the recipes'].filter(Boolean).join(' and ')} are still missing.</Txt> : now && by === 'day' && d.before.sales > 0 ? <Txt t="small" c="soft">{beside(d, by).replace(/^l/, 'L')} ended with {money(d.before.profit)}</Txt> : d.before.sales > 0 ? <><Pill tone={diff >= 0 ? 'ok' : 'bad'} icon={diff >= 0 ? I.TrendingUp : I.TrendingDown} text={`${money(Math.abs(diff))} ${diff >= 0 ? words[0] : words[1]}`} /><Txt t="small" c="soft" style={{ flexShrink: 1 }}>than {beside(d, by)} ({money(d.before.profit)})</Txt></> : <Txt t="small" c="soft">{by === 'day' ? bsLabel(d.from) : plural(d.days, 'day')}</Txt>}
        </View>
        {s.open > 0 ? <Txt t="small" c="faint" style={{ marginTop: S.xs }} testID="profit-open">{money(s.open)} of the sales is from orders that are not paid yet.</Txt> : null}
        {now && by === 'day' && s.fixed > 0 ? <Txt t="small" c="faint" style={{ marginTop: S.xs }}>The whole day of wages and rent is already taken off, so the figure starts below zero and climbs with each sale.</Txt> : null}
      </View>
      {costs.length > 1 || (loss && costs.length) ? <Steps steps={[steps[0], ...costs, steps[4]]} hint="Press a bar to see what is in it" /> : costs.length && s.sales > 0 ? <><Split order={[steps[4].name, '', '', '']} parts={[{ name: costs[0].name, value: costs[0].value }, { name: steps[4].name, value: s.profit }]} />{costs[0].about ? <Txt t="small" c="faint">{costs[0].name}: {costs[0].about}</Txt> : null}</> : null}
      {none.length ? <Txt t="small" c="faint" center={costs.length > 1}>{none.join('. ')}.</Txt> : null}
    </Card>
  );
}

function Sure({ d, push, setTab }) {
  const [how, setHow] = useState(false);
  const s = d.sure; const pc = s.covered === null ? 0 : s.covered * 100; const word = pc >= 85 ? ['Very sure', 'ok'] : pc >= 60 ? ['Quite sure', 'warn'] : ['Not sure yet', 'bad'];
  const flip = (estimate) => act(async () => { await put(`${API}/settings`, { estimate }); await reloadAll(); }, estimate ? 'Estimated again' : 'Only your recipes count now');
  return (
    <Section title="How sure is this?" right={s.covered === null ? null : <Pill text={word[0]} tone={word[1]} />} testID="sure">
      {s.covered === null ? <Txt t="small" c="soft">Nothing was sold in this time.</Txt> : <>
        <Level value={s.covered} tone={word[1]} />
        <Txt t="small" c="soft">{s.bought ? 'No dish that sold in the last 30 days has a recipe yet. Until then, the money spent on ingredients is taken off instead.' : `Your recipes cover ${percent(pc)} of these sales. ${pc >= 99.5 ? '' : s.estimate ? `The rest is estimated at your average: ingredients take ${percent(s.share * 100)} of the price.` : 'For the rest no ingredients are taken off, so the profit looks better than it is.'}`}</Txt>
      </>}
      {s.bought ? null : <Toggle last title="Estimate what has no recipe" value={s.estimate} onChange={flip} />}
      {s.missing.length ? <View><Line /><Txt t="small" c="soft" style={{ fontWeight: '600', paddingTop: S.md }}>Would make it surer</Txt>{s.missing.slice(0, 5).map((m, i, a) => <Row key={`${m.key}${m.name}`} last={i === a.length - 1} title={full(m)} sub={m.menu ? `${plural(m.qty, 'sold', 'sold')}, ${money(m.money)}` : `${money(m.money)}, typed by hand at the counter`} onPress={m.menu ? () => push('dish', { key: m.key }) : undefined} />)}</View> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{s.missing.length > 5 ? <Btn small title="See all dishes" onPress={() => setTab('dishes')} /> : null}<Btn small title="How it is worked out" onPress={() => setHow(true)} testID="how" /></View>
      <Sheet open={how} onClose={() => setHow(false)} title="How it is worked out">{HOW.map(([name, text]) => <View key={name} style={{ gap: S.xxs }}><Txt t="strong">{name}</Txt><Txt c="soft">{text}</Txt></View>)}</Sheet>
    </Section>
  );
}

// How much must be sold in a day before anything is earned.
function Even({ d, setTab }) {
  const C = useC();
  if (!d.even) return null;
  const today0 = d.graph[d.graph.length - 1]; const ok = today0.sales >= d.even.sales;
  return (
    <Section title="From when a day earns" testID="even">
      <View><Txt t="figure">{money(d.even.sales)}</Txt><Txt t="small" c="soft">of sales in a day pay for the ingredients and for {money(d.even.fixed)} of wages, rent and the like. Everything above it is profit.</Txt></View>
      <View style={{ gap: S.sm, borderRadius: R.md, backgroundColor: C.sunk, padding: S.md }}><Txt t="small" style={{ fontWeight: '600' }}>{dayName(today0.day)}: {money(today0.sales)}{ok ? ', it is paid for' : `, ${money(d.even.sales - today0.sales)} to go`}</Txt><View style={{ backgroundColor: C.card, borderRadius: R.xs }}><Level value={today0.sales / d.even.sales} tone={ok ? 'ok' : 'gold'} /></View></View>
      <Btn small title="Change the monthly costs" onPress={() => setTab('costs')} style={{ alignSelf: 'flex-start' }} />
    </Section>
  );
}

function Taken({ d, setTab }) {
  const rows = [...d.fixed.map((c) => ({ id: c.id, name: c.name, note: 'Monthly cost', value: c.amount })), ...d.others.map((e) => ({ id: e.id, name: e.what, note: `Expense, ${since(e.day)}`, value: e.amount }))];
  return (
    <Section title="What was taken off" gap={0}>
      {!rows.length ? <Empty icon={I.Banknote} title="No monthly costs and no other expenses" text="Without wages and rent the profit looks better than it is." action="Write the monthly costs" onAction={() => setTab('costs')} style={{ paddingVertical: S.lg }} /> : null}
      {rows.map((r, i) => <Row key={r.id} last={i === rows.length - 1} title={r.name} sub={r.note} value={money(r.value)} />)}
      {d.spent.food + d.spent.fixed > 0 ? <View style={{ paddingTop: S.md, gap: S.sm }}><Txt t="small" c="faint">{[d.spent.food > 0 && !d.sure.bought ? `${money(d.spent.food)} spent on ingredients` : '', d.spent.fixed > 0 ? `${money(d.spent.fixed)} paid for monthly costs` : ''].filter(Boolean).join(' and ') || 'Everything that was spent'} {d.sure.bought && !d.spent.fixed ? 'is in the figures above.' : 'is not taken off again, because the recipes and monthly costs already count it.'}</Txt><Btn small title="Check the expenses" onPress={() => setTab('spent')} style={{ alignSelf: 'flex-start' }} /></View> : null}
    </Section>
  );
}
