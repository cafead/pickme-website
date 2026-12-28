// One item: how much of it sold, when, in which size, through what, and what is bought with it.
import React from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { useLive } from '../../core/live';
import { h12, num, plural, rs } from '../../core/format';
import { Card, Empty, Grid, Load, Pic, Pill, Row, Screen, Section, Txt, Icons as I } from '../../ui';
import { Figure, Shares, WideBars } from './pieces';
import { byFor, group } from './group';
import { daysIn, spanText } from './period';

export const SOURCES = { counter: 'Bills at the counter', web: 'Website orders', app: 'App orders', phone: 'Phone and WhatsApp deliveries' };
export const query = (q) => `from=${q.from}&to=${q.to}&vs=${q.vs || 'before'}`;

export function ItemDetail({ q, item, onOpen }) {
  const live = useLive(`/api/admin/sales/item?key=${encodeURIComponent(item)}&${query(q)}`, 300);
  return <Load of={live} rows={5}>{(d) => <Detail d={d} onOpen={onOpen} />}</Load>;
}
function Detail({ d, onOpen }) {
  const n = daysIn(d.from, d.to); const by = byFor(n);
  const rows = group({ from: d.from, to: d.to, days: d.days, by }).map((g) => ({ key: g.key, value: g.value, label: by === 'month' ? g.label : g.label.split(' ')[0], name: g.name, more: [['transparent', 'Sold', num(g.orders)]] }));
  const busy = d.hours.map((v, h) => [v, h]).filter(([v]) => v); const a = Math.min(7, ...busy.map(([, h]) => h)); const b = Math.max(21, ...busy.map(([, h]) => h + 1)); const best = busy.slice().sort((p, r) => r[0] - p[0])[0];
  return (
    <View style={{ gap: S.lg }}>
      <Card style={{ gap: S.lg }}>
        <View style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}><Pic uri={d.image} size={64} icon={I.Utensils} /><View style={{ flex: 1, gap: S.xs }}><Txt t="head" accessibilityRole="header">{d.name}</Txt><Pill text={d.section} /></View></View>
        <Grid min={130} gap={S.md}>
          <Figure label="Sold" value={num(d.qty)} now={d.qty} was={d.wasQty} />
          <Figure label="Money" value={rs(d.total)} now={d.total} was={d.wasTotal} />
          <Figure label="In" value={plural(d.sales, 'sale')} note={d.sales ? `${(d.qty / d.sales).toFixed(1).replace('.0', '')} each time` : 'Not sold in these days'} />
          <Figure label="On an average day" value={d.qty / n >= 10 ? num(d.qty / n) : (d.qty / n).toFixed(1).replace('.0', '')} note={spanText(d.from, d.to)} />
        </Grid>
      </Card>
      {!d.qty ? <Card><Empty icon={I.ShoppingBasket} title="Not sold in these days" text={d.wasQty ? `It sold ${d.wasQty} in the days before.` : 'It did not sell in the days before either. Try a longer time to see when it last sold.'} /></Card> : (
        <>
          {n > 1 ? <Section title={by === 'day' ? 'Day by day' : by === 'week' ? 'Week by week' : 'Month by month'} note="Touch a bar for its figures"><WideBars rows={rows} height={140} on="" name={`${d.name}, sales over these days`} /></Section> : null}
          <Section title="At what time" note={best ? `Most often between ${h12(best[1])} and ${h12((best[1] + 1) % 24)}` : ''}><WideBars rows={d.hours.slice(a, b).map((v, i) => ({ key: i + a, value: v, label: h12(i + a).replace(' ', '').toLowerCase(), name: `${h12(i + a)} to ${h12((i + a + 1) % 24)}`, what: 'Sold' }))} format={num} on={best ? best[1] : ''} height={130} name={`${d.name}, sold by hour`} /></Section>
          {d.sizes.length > 1 ? <Section title="Sizes" gap={0}>{d.sizes.map((s, i) => <Row key={s.label} title={s.label || 'Without a size'} sub={rs(s.total)} value={num(s.qty)} last={i === d.sizes.length - 1} />)}</Section> : null}
          <Section title="Sold through"><Shares parts={d.bySource.map((p) => ({ ...p, name: SOURCES[p.key] || p.key, was: undefined }))} plain /></Section>
          {d.mates.length ? <Section title="Often bought with it" gap={0}>{d.mates.map((m, i) => <Row key={m.key} title={m.name} sub={`Together ${plural(m.times, 'time')}, ${Math.round((m.times / d.sales) * 100)}% of its sales`} onPress={() => onOpen(m.key)} last={i === d.mates.length - 1} />)}</Section> : null}
        </>
      )}
    </View>
  );
}
export default function ItemPage({ params, push, back }) {
  return <Screen title="One item" note={spanText(params.from, params.to)} back={back}><ItemDetail q={params} item={params.key} onOpen={(key) => push('item', { ...params, key })} /></Screen>;
}
