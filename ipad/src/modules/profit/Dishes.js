// All dishes and sizes: what each costs, earns and brings in a month. It begins with the best sellers that have no recipe yet.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S, useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { useNav } from '../../nav/context';
import { Btn, Card, Chips, Empty, Icons as I, Level, Load, Pic, Pill, Press, SearchBox, Section, Txt } from '../../ui';
import { API, Beside, full, money, percent, small, TWO, verdict } from './bits';
import { Dish } from './Dish';

const SORT = { made: ['Profit in 30 days', (d) => d.made], margin: ['Margin', (d) => d.margin], each: ['Profit on one', (d) => d.each], sold: ['Most sold', (d) => d.sold], low: ['Lowest margin', (d) => (d.margin === null ? null : -d.margin)] };

export default function Dishes({ push, params }) {
  const live = useLive(`${API}/dishes`, 120);
  return <Load of={live} rows={6}>{(d) => <List d={d} push={push} first={params.key} />}</Load>;
}
function List({ d, push, first }) {
  const { width } = useNav(); const two = width >= TWO;
  const done = d.best.filter((k) => (d.rows.find((r) => r.key === k) || {}).recipe).length; const todo = d.best.length - done;
  const [show, setShow] = useState(todo ? 'best' : 'with'); const [sort, setSort] = useState('made'); const [q, setQ] = useState(''); const [at, setAt] = useState(first || ''); const [more, setMore] = useState(40);
  const by = (k) => d.rows.find((r) => r.key === k);
  const value = SORT[sort][1]; const order = (a, b) => { const x = value(a), y = value(b); return x === null ? (y === null ? b.sold - a.sold : 1) : y === null ? -1 : y - x; };
  const words = q.trim().toLowerCase();
  const list = words ? d.rows.filter((r) => `${full(r)} ${r.group}`.toLowerCase().includes(words)) : show === 'best' ? [...d.best, ...(todo ? [] : d.next)].map(by).filter(Boolean).sort((a, b) => Boolean(a.recipe) - Boolean(b.recipe)) : d.rows.filter((r) => (show === 'with' ? r.recipe : show === 'without' ? !r.recipe : true)).sort(order);
  const open = by(at) || (two ? list[0] : null);
  const press = (r) => (two ? setAt(r.key) : push('dish', { key: r.key }));
  const rank = (r) => d.best.indexOf(r.key) + 1;
  const left = (
    <>
      <Card style={{ gap: S.sm }} testID="progress">
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.sm }}><Txt t="head" style={{ flex: 1 }}>{!d.best.length ? 'Nothing sold in 30 days' : todo ? `${done} of ${d.best.length} best sellers have a recipe` : 'All best sellers have a recipe'}</Txt>{d.covered !== null ? <Txt t="small" c="soft">{percent(d.covered * 100)} of sales</Txt> : null}</View>
        <Level value={d.best.length ? done / d.best.length : 0} tone={todo ? 'gold' : 'ok'} />
        <Txt t="small" c="faint">{todo ? 'Begin at the top: these sell most, so each one makes the profit surer.' : d.next.length ? 'The next ones that sell are in the list below.' : 'Every dish that sold in the last 30 days has its cost.'}</Txt>
      </Card>
      <SearchBox value={q} onChange={(v) => { setQ(v); setMore(40); }} placeholder="Search a dish" />
      <Chips value={words ? '' : show} onChange={(v) => { setShow(v); setQ(''); setMore(40); }} options={[['best', 'Best sellers'], ['with', 'With recipe'], ['without', 'Without'], ['all', 'All']]} />
      {show !== 'best' && !words && show !== 'without' ? <Sorts value={sort} onChange={setSort} /> : null}
      <Card pad={0} style={{ overflow: 'hidden' }}>
        {list.length ? list.slice(0, more).map((r, i) => <DishRow key={r.key} r={r} n={show === 'best' && !words ? rank(r) : 0} on={two && open && open.key === r.key} target={d.target} onPress={() => press(r)} last={i === Math.min(list.length, more) - 1} />) : <Empty icon={I.ChefHat} title={words ? 'No dish has these words' : show === 'with' ? 'No recipe yet' : 'Nothing here'} text={words ? 'Try other words, or clear the search.' : show === 'with' ? 'Write the first one: it takes about two minutes.' : 'The best sellers of the last 30 days show here.'} action={words ? 'Clear the search' : 'Show all dishes'} onAction={() => { setQ(''); setShow('all'); }} />}
      </Card>
      {list.length > more ? <Btn title={`Show ${Math.min(40, list.length - more)} more`} onPress={() => setMore(more + 40)} style={{ alignSelf: 'center' }} /> : null}
    </>
  );
  if (!two) return left;
  return <Beside at={open ? open.key : ''} left={left} right={open ? <Dish key={open.key} d={d} dish={open} push={push} open={setAt} /> : <Section><Empty icon={I.ChefHat} title="Choose a dish" text="Its cost, its profit and its recipe show here." /></Section>} />;
}
const Sorts = ({ value, onChange }) => <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>In the order of</Txt><Chips value={value} onChange={onChange} options={Object.entries(SORT).map(([k, v]) => [k, v[0]])} /></View>;

function DishRow({ r, n, on, target, onPress, last }) {
  const C = useC(); const [word, tone] = verdict(r.margin, target);
  return (
    <Press still onPress={onPress} label={`${full(r)}, ${r.margin === null ? (r.recipe ? 'recipe not complete' : 'no recipe yet') : `margin ${percent(r.margin)}, ${word}`}`} state={{ selected: Boolean(on) }} testID={`dish-${r.key}`} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 68, paddingVertical: S.sm, paddingHorizontal: S.lg, backgroundColor: on ? C.goldSoft : 'transparent', borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      <Pic uri={r.image} size={44} />
      <View style={{ flex: 1, gap: S.xxs }}>
        <Txt t="strong" numberOfLines={2}>{n ? `${n}. ` : ''}{full(r)}</Txt>
        <Txt t="small" c="soft" numberOfLines={2}>{r.sold} sold{r.cost !== null ? `, costs ${small(r.cost)} of ${money(r.price)}` : `, price ${money(r.price)}`}</Txt>
      </View>
      <View style={{ alignItems: 'flex-end', gap: S.xs }}>
        {r.margin !== null ? <Pill text={`${percent(r.margin)} ${word}`} tone={tone} /> : <Pill text={r.recipe ? 'Price missing' : 'No recipe'} tone={r.recipe ? 'warn' : 'plain'} />}
        {r.made !== null && r.sold ? <Txt t="small" style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{money(r.made)}</Txt> : null}
      </View>
    </Press>
  );
}
