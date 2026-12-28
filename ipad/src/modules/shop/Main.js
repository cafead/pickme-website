// The customers' app on the iPad: its tabs, on one page.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Badge, Icons as I, Press, Seg, Txt } from '../../ui';
import { S, useC } from '../../core/theme';
import { useShop } from './store';
import { finished } from './logic';
import { Page, useStage } from './Stage';
import Home from './Home';
import Menu from './Menu';
import { Cakes } from './Cake';
import Orders from './Orders';
import Me from './Me';
import Cafe from './Cafe';

const TABS = [['home', 'Home', I.House], ['menu', 'Menu', I.Utensils], ['cakes', 'Cakes', I.Cake], ['orders', 'Orders', I.Receipt], ['me', 'Me', I.User], ['cafe', 'The cafe', I.Coffee]];
const VIEW = { home: Home, menu: Menu, cakes: Cakes, orders: Orders, me: Me, cafe: Cafe };
export default function Main({ params, push }) {
  const [now, setNow] = useState({ tab: params.tab || 'home', at: params.at });
  useEffect(() => { if (params.tab) setNow({ tab: params.tab, at: params.at }); }, [params.tab, params.at]);
  const setTab = (tab, at) => setNow({ tab, at });
  const View1 = VIEW[now.tab] || Home;
  return <Page title="What customers see" push={push} tabs={<Tabs value={now.tab} onChange={setTab} />} key={now.tab}>{(c) => <View1 c={c} push={push} setTab={setTab} at={now.at} />}</Page>;
}
// In the phone frame the tabs sit at the bottom with their pictures, as on a phone.
function Tabs({ value, onChange }) {
  const C = useC();
  const { phone } = useStage();
  const { orders } = useShop();
  const open = orders.filter((o) => !finished(o)).length;
  if (!phone) return <Seg options={TABS.map(([id, t]) => [id, id === 'orders' && open ? `${t} (${open})` : t])} value={value} onChange={onChange} />;
  return (
    <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.card, paddingBottom: S.sm, paddingHorizontal: S.xs }}>
      {TABS.map(([id, t, Icon]) => <Press key={id} onPress={() => onChange(id)} label={open && id === 'orders' ? `${t}, ${open} open` : t} role="tab" state={{ selected: value === id }} style={{ flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', gap: S.xxs }}><Icon size={21} color={value === id ? C.goldText : C.faint} /><Txt t="tiny" c={value === id ? 'goldText' : 'faint'} numberOfLines={1}>{t}</Txt>{id === 'orders' && open ? <View style={{ position: 'absolute', top: 2, right: 8 }}><Badge n={open} /></View> : null}</Press>)}
    </View>
  );
}
