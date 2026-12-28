// New prices for many items at once: a table to type in, or one step up or down for everything chosen, shown before it is used.
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { S, useC } from '../../core/theme';
import { plural, rs } from '../../core/format';
import { Btn, Card, Chips, Empty, FilterGroup, Filters, Press, Section, Seg, toast, Txt, Icons as I } from '../../ui';
import { edit } from './draft';
import { Page } from './Page';
import { Cell, NumField } from './parts';
import { cats, find } from './items';

const KINDS = [['all', 'All sizes'], ['normal', 'Without whole cakes'], ['whole', 'Whole cakes only']];
const ROUNDS = [[0, 'Exact rupee'], [5, 'To Rs 5'], [10, 'To Rs 10']];
const nice = (n, r) => (r && Math.round(n / r) * r) || Math.round(n); // a small price never becomes 0 by rounding: then to the exact rupee

export default function Prices({ back }) {
  return <Page title="Change prices" note="On the website, in the app and in Billing" back={back} narrow>{(c) => (cats(c).length ? <Body c={c} /> : <Empty icon={I.Banknote} title="The menu is still empty" action="Back to the menu" onAction={back} />)}</Page>;
}
function Body({ c }) {
  const [how, setHow] = useState('type'); const [up, setUp] = useState('up'); const [by, setBy] = useState(0); const [round, setRound] = useState(5);
  const [kind, setKind] = useState('all'); const [where, setWhere] = useState([]); const [q, setQ] = useState(''); const [off, setOff] = useState({});
  const many = how !== 'type';
  const words = q.trim().toLowerCase();
  const groups = useMemo(() => cats(c).filter((g) => !where.length || where.includes(g.id)).map((g) => ({ g, items: (g.items || []).map((x) => ({ x, sizes: (x.prices || []).map((p, i) => ({ p, i })).filter(({ p }) => kind === 'all' || (kind === 'whole') === Boolean(p.whole)) })).filter(({ x, sizes }) => sizes.length && (!words || x.name.toLowerCase().includes(words))) })).filter((r) => r.items.length), [c, where, kind, words]);
  const next = (p) => { const n = Number(p.price) || 0; if (!many || !by || !n) return n; const step = (up === 'up' ? 1 : -1) * by; const v = how === 'percent' ? n * (1 + step / 100) : n + step; return v < 1 ? n : nice(v, round); };
  // Too low for this step: they would end at nothing, so they stay as they are.
  const low = many && by && up === 'down' ? groups.flatMap(({ items }) => items.filter(({ x }) => !off[x.id]).flatMap(({ sizes }) => sizes.filter(({ p }) => { const n = Number(p.price) || 0; return n && (how === 'percent' ? n * (1 - by / 100) : n - by) < 1; }))).length : 0;
  const hits = many ? groups.flatMap(({ items }) => items.filter(({ x }) => !off[x.id]).flatMap(({ x, sizes }) => sizes.filter(({ p }) => next(p) !== (Number(p.price) || 0)).map(({ p, i }) => ({ id: x.id, i, price: next(p) })))) : [];
  const use = () => {
    edit((d) => hits.forEach((h) => { const r = find(d, h.id); if (r && r.x.prices[h.i]) r.x.prices[h.i].price = h.price; }));
    setBy(0); toast(`${plural(hits.length, 'new price')} ready. Press Save to put them on the website.`);
  };
  const flip = (ids, on) => setOff((o) => { const n = { ...o }; ids.forEach((id) => { if (on) delete n[id]; else n[id] = true; }); return n; });
  return (
    <>
      <Card style={{ gap: S.md }}>
        <Seg options={[['type', 'Type them'], ['percent', 'By percent'], ['rupees', 'By rupees']]} value={how} onChange={(v) => { setHow(v); setBy(0); }} />
        {many ? (
          <View style={{ gap: S.md }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: S.md }}>
              <Seg options={[['up', 'Up'], ['down', 'Down']]} value={up} onChange={setUp} style={{ alignSelf: 'flex-end' }} />
              <NumField key={how} label={how === 'percent' ? 'Percent' : 'Rupees'} value={by} onChange={(v) => setBy(how === 'percent' ? Math.min(v, up === 'down' ? 90 : 300) : v)} style={{ width: 130 }} testID="by" />
              <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>Round</Txt><Seg options={ROUNDS} value={round} onChange={setRound} /></View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.md }}>
              <Txt t="small" c="soft" style={{ flexGrow: 1, flexShrink: 1, flexBasis: 220 }}>{by ? `${plural(hits.length, 'price')} will change. Untick what should stay.${low ? ` ${plural(low, 'price')} would be 0 or less, so ${low === 1 ? 'it stays' : 'they stay'}.` : ''}` : 'Type a number and the new prices show below first.'}</Txt>
              <Btn icon={I.Check} title="Use these prices" disabled={!hits.length} onPress={use} testID="use-prices" />
            </View>
          </View>
        ) : <Txt t="small" c="soft">Type a new price in any box. Nothing is on the website until you save.</Txt>}
      </Card>
      <Filters value={q} onChange={setQ} placeholder="Search an item" title="Which prices to show" set={where.length > 0 || kind !== 'all'} onClear={() => { setWhere([]); setKind('all'); }}>
        <FilterGroup label="Sections"><Chips many options={cats(c).map((g) => [g.id, g.name])} value={where} onChange={setWhere} /></FilterGroup>
        <FilterGroup label="Sizes"><Chips options={KINDS} value={kind} onChange={setKind} /></FilterGroup>
      </Filters>
      {groups.length ? groups.map(({ g, items }) => {
        const ids = items.map(({ x }) => x.id); const all = ids.every((id) => !off[id]);
        return (
          <Section key={g.id} title={g.name} gap={0} right={many ? <Btn small kind="quiet" title={all ? 'Untick all' : 'Tick all'} label={`${all ? 'Untick' : 'Tick'} all of ${g.name}`} onPress={() => flip(ids, !all)} /> : null}>
            {items.map(({ x, sizes }, n) => <Line key={x.id} x={x} sizes={sizes} many={many} on={!off[x.id]} flip={() => flip([x.id], Boolean(off[x.id]))} next={next} last={n === items.length - 1} />)}
          </Section>);
      }) : <Card><Empty icon={I.Search} title="No item found" action="Show every item" onAction={() => { setQ(''); setWhere([]); setKind('all'); }} /></Card>}
    </>
  );
}
function Line({ x, sizes, many, on, flip, next, last }) {
  const C = useC();
  const Name = many ? Press : View;
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: S.lg, rowGap: S.sm, paddingVertical: S.sm, minHeight: 60 }, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }]}>
      <Name {...(many ? { still: true, role: 'checkbox', state: { checked: on }, label: x.name, onPress: flip, testID: `tick-${x.id}` } : {})} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 170, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        {many ? on ? <I.CircleCheck size={20} color={C.goldText} /> : <I.Circle size={20} color={C.faint} /> : null}
        <Txt c={many && !on ? 'faint' : 'ink'} style={{ flex: 1 }}>{x.name}</Txt>
      </Name>
      <View style={{ flexGrow: 0, flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', columnGap: S.lg, rowGap: S.sm, marginLeft: 'auto' }}>{sizes.map(({ p, i }) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
          {p.label ? <Txt t="small" c="soft">{p.label}</Txt> : null}
          {many ? <Change was={Number(p.price) || 0} is={on ? next(p) : Number(p.price) || 0} /> : <Cell number label={`${x.name} ${p.label || ''}, price in rupees`} value={p.price} onChange={(price) => edit((d) => { const r = find(d, x.id); if (r && r.x.prices[i]) r.x.prices[i].price = price; }, `price:${x.id}:${i}`)} style={{ width: 92 }} testID={`price-${x.id}-${i}`} />}
        </View>))}</View>
    </View>
  );
}
function Change({ was, is }) {
  const C = useC();
  const num = { fontVariant: ['tabular-nums'] };
  if (was === is) return <Txt c="soft" style={num}>{was ? rs(was) : 'No price'}</Txt>;
  return <View accessible accessibilityLabel={`${rs(was)} becomes ${rs(is)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><Txt t="small" c="faint" style={[num, { textDecorationLine: 'line-through' }]}>{rs(was)}</Txt><I.ArrowRight size={14} color={C.faint} /><Txt t="strong" c="goldText" style={num}>{rs(is)}</Txt></View>;
}
