// Everything she buys for the dishes, with today's price. Biggest money first, those without a price before them.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { useLive } from '../../core/live';
import { useNav } from '../../nav/context';
import { Btn, Card, Empty, Icons as I, Load, Pill, Row, SearchBox, Section, Txt } from '../../ui';
import { API, Beside, money, priceText, TWO } from './bits';
import { Ingredient } from './Ingredient';
import { AddIngredient, PickIngredient } from './Pick';

export default function Ingredients({ push }) {
  const live = useLive(`${API}/ingredients`, 120); const { width } = useNav(); const two = width >= TWO;
  const [q, setQ] = useState(''); const [at, setAt] = useState(''); const [pick, setPick] = useState(false); const [fresh, setFresh] = useState(null);
  const open = (id) => (two ? setAt(id) : push('ingredient', { id }));
  return (
    <Load of={live} rows={6}>{(d) => {
      const words = q.trim().toLowerCase(); const list = d.rows.filter((r) => r.name.toLowerCase().includes(words)).sort((a, b) => Boolean(a.now) - Boolean(b.now) || b.use30.money - a.use30.money || (a.name < b.name ? -1 : 1));
      const on = d.rows.find((r) => r.id === at) || (two ? list[0] : null); const no = d.rows.filter((r) => !r.now).length;
      const sheets = <><PickNew open={pick} things={d} onClose={() => setPick(false)} onNew={(x) => { setPick(false); setFresh(x); }} onPick={(r) => { setPick(false); open(r.id); }} /><AddIngredient from={fresh} onClose={() => setFresh(null)} onAdded={(i) => { setFresh(null); open(i.id); }} /></>;
      if (!d.rows.length) return <><Section><Empty icon={I.ShoppingBasket} title="No ingredients yet" text="Add milk, coffee, sugar and the others with what you pay for them. You can also add them while you write a recipe." action="Add the first one" onAction={() => setPick(true)} /></Section>{sheets}</>;
      const left = (
        <>
          <View style={{ flexDirection: 'row', gap: S.sm }}><SearchBox value={q} onChange={setQ} placeholder="Search an ingredient" style={{ flex: 1 }} /><Btn icon={I.Plus} title="Add" label="Add an ingredient" onPress={() => setPick(true)} testID="add-ingredient" /></View>
          {no ? <Txt t="small" c="warn">{no} without a price, on top of the list</Txt> : null}
          <Card pad={0} style={{ paddingHorizontal: S.lg }}>
            {list.length ? list.map((r, i) => <Row key={r.id} last={i === list.length - 1} title={r.name} sub={r.now ? priceText(r.now) : 'Write what you pay for it'} value={r.use30.money > 0 ? money(r.use30.money) : undefined} right={!r.now ? <Pill text="No price" tone="warn" style={{ alignSelf: 'center' }} /> : two && on && on.id === r.id ? <Pill text="Open" tone="gold" style={{ alignSelf: 'center' }} /> : null} onPress={() => open(r.id)} testID={`ing-${i}`} />) : <Empty icon={I.Search} title="No ingredient has these words" action="Clear the search" onAction={() => setQ('')} />}
          </Card>
          <Txt t="small" c="faint">The money at the right is what your recipes used of it in the last 30 days.</Txt>{sheets}
        </>
      );
      return two ? <Beside at={on ? on.id : ''} left={left} right={on ? <Ingredient key={on.id} i={on} d={d} push={push} onGone={() => setAt('')} /> : null} /> : left;
    }}</Load>
  );
}
// The same picker as in a recipe; here an ingredient she has already simply opens.
const PickNew = ({ things, ...rest }) => <PickIngredient {...rest} things={things} have={[]} />;
