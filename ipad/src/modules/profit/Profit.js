// Profit: what really stays after ingredients, wages, rent and the rest, and what each dish earns (owner's extras 2 and 4).
import React, { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { S } from '../../core/theme';
import { useLive } from '../../core/live';
import { useNav } from '../../nav/context';
import { Screen, Seg } from '../../ui';
import { API, TWO } from './bits';
import Real from './Real';
import Dishes from './Dishes';
import Ingredients from './Ingredients';
import Costs from './Costs';
import Expenses from './Expenses';

const TABS = [['real', 'Real profit'], ['dishes', 'Dishes'], ['things', 'Ingredients'], ['costs', 'Monthly costs'], ['spent', 'Expenses']];
const SHORT = [['real', 'Profit'], ['dishes', 'Dishes'], ['things', 'Ingredients'], ['costs', 'Costs'], ['spent', 'Expenses']]; // beside another app
const PAGE = { real: Real, dishes: Dishes, things: Ingredients, costs: Costs, spent: Expenses };
const NOTE = { real: 'What stays after ingredients, wages, rent and everything else', dishes: 'What each dish costs you and what it earns', things: 'What you buy, at which price, and since when', costs: 'Wages, rent, electricity: each day carries its part', spent: 'Which expenses are already in the profit, and which come on top' };

export default function Profit({ params, push }) {
  const [tab, setTab] = useState(PAGE[params.tab] ? params.tab : 'real');
  useEffect(() => { if (PAGE[params.tab]) setTab(params.tab); }, [params.tab, params.at]);
  // What the page shows, so that pulling down and the note about old figures without internet are right on each of them.
  const [asked, setAsked] = useState(null);
  const live = useLive({ dishes: `${API}/dishes`, things: `${API}/ingredients`, costs: `${API}/costs` }[tab] || asked, 120);
  const { width } = useNav(); const Page = PAGE[tab]; const beside = width >= TWO && (tab === 'dishes' || (tab === 'things' && live.data && live.data.rows.length > 0));
  return (
    <Screen title="Profit" note={NOTE[tab]} live={live} testID="profit" scroll={!beside}
      head={<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingBottom: S.xs }}><Seg options={width < 620 ? SHORT : TABS} value={tab} onChange={setTab} /></ScrollView>}>
      <Page push={push} setTab={setTab} params={params} onPath={setAsked} />
    </Screen>
  );
}
