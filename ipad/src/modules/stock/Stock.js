// Stock and shopping: supplies, the menu things that are counted, and what is sold out today. The same page keeps all three,
// because the question is always the same: what do we still have?
import React, { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { S } from '../../core/theme';
import { plural } from '../../core/format';
import { useNav } from '../../nav/context';
import { Btn, IconBtn, Screen, Seg, Icons as I } from '../../ui';
import { menuState, shopping, useMenuStock, useSupplies } from './data';
import { EditSheet } from './Sheets';
import { Supplies } from './Supplies';
import { MenuCount } from './MenuCount';
import { SoldOut, useSoldOut } from './SoldOut';

export default function Stock({ params, push }) {
  const { width } = useNav();
  const side = width >= 880;
  const [tab, setTab] = useState(params.tab || 'supplies'); const [filter, setFilter] = useState(params.filter || 'all'); const [chosen, setChosen] = useState(''); const [add, setAdd] = useState(null);
  useEffect(() => { if (params.tab) setTab(params.tab); if (params.filter) setFilter(params.filter); }, [params]);
  const sup = useSupplies(); const menu = useMenuStock(); const sold = useSoldOut();
  const shop = shopping(sup.data).all.length;
  const few = menu.data ? menu.data.counted.filter((x) => menuState(x, menu.data.low) !== 'ok').length : 0;
  const note = { supplies: 'Milk, coffee, cups: everything the cafe uses up', menu: 'Cake slices and other pieces that are sold one by one', sold: 'Hidden on the website and in the app until tomorrow morning' }[tab];
  const tabs = [['supplies', 'Supplies'], ['menu', side ? 'Counted on the menu' : 'On the menu', few], ['sold', 'Sold out today', sold.n]];
  const pad = { gap: S.lg, paddingBottom: S.xxxl };
  return (
    <Screen title="Stock and shopping" note={note} live={tab === 'supplies' ? sup : tab === 'menu' ? menu : sold} scroll={false} testID="stock"
      actions={tab === 'sold' ? null : <>{tab === 'supplies' && width >= 560 ? <IconBtn icon={I.Plus} label="Add a thing to the list" onPress={() => setAdd({ item: null })} /> : null}{tab === 'supplies' ? <Btn icon={I.ShoppingBasket} title={shop ? `Shopping list, ${shop}` : 'Shopping list'} label={`Shopping list, ${plural(shop, 'thing')}`} onPress={() => push('shopping')} testID="to-shopping" /> : null}<Btn kind="main" icon={I.ListChecks} title="Count" label="Start counting" onPress={() => push('count', tab === 'menu' ? { group: 'menu' } : undefined)} testID="to-count" /></>}
      head={<Seg options={tabs} value={tab} onChange={setTab} style={{ marginBottom: S.lg }} />}>
      {tab === 'supplies' ? <Supplies live={sup} side={side} push={push} onAdd={(name) => setAdd({ item: null, name })} filter={filter} setFilter={setFilter} chosen={chosen} setChosen={setChosen} />
        : <ScrollView key={tab} style={{ flex: 1 }} contentContainerStyle={pad} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">{tab === 'menu' ? <MenuCount live={menu} /> : <SoldOut live={sold} onCounts={() => setTab('menu')} />}</ScrollView>}
      <EditSheet job={add} data={sup.data} onClose={() => setAdd(null)} onAdded={(id) => { setFilter('all'); if (side) setChosen(id); else push('item', { id }); }} />
    </Screen>
  );
}
