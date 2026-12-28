// Every item of the menu and what else was sold: best, least and not sold at all, by number or money, by section, with search.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { num, plural, rs, today } from '../../core/format';
import { Btn, Card, Chips, Empty, FilterGroup, Filters, Load, Pic, Press, Screen, Seg, Txt, Icons as I } from '../../ui';
import { Change } from './pieces';
import { spanText } from './period';
import { TwoPane, useTwo } from './TwoPane';
import { ItemDetail, query } from './ItemDetail';

// One item in a list, with a thin bar that shows it beside the best one.
export function ItemLine({ i, by, top, best, on, onPress, last, compare = true }) {
  const C = useC(); const v = by === 'total' ? i.total : i.qty;
  return (
    <Press still onPress={onPress} label={`${i.name}: ${i.qty} sold, ${rs(i.total)}`} state={on === undefined ? undefined : { selected: on }} style={[{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 60, paddingVertical: S.sm, paddingHorizontal: S.lg, backgroundColor: on ? C.goldSoft : 'transparent' }, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }]}>
      <Pic uri={i.image} size={40} icon={I.Utensils} />
      <View style={{ flex: 1, gap: S.xs }}>
        <Txt t="strong" numberOfLines={2}>{i.name}</Txt>
        {v > 0 ? <View style={{ height: 4, borderRadius: R.xs, backgroundColor: C.sunk }}><View style={{ height: 4, borderRadius: R.xs, width: `${Math.max(1, (v / top) * 100)}%`, backgroundColor: best ? C.gold : C.before }} /></View> : <Txt t="tiny" c="faint">{i.section}</Txt>}
      </View>
      <View style={{ alignItems: 'flex-end', minWidth: 92 }}>
        <Txt t="strong" style={{ fontVariant: ['tabular-nums'] }}>{!i.qty ? 'None sold' : by === 'total' ? rs(i.total) : `${num(i.qty)} sold`}</Txt>
        {!compare ? null : i.qty || i.wasQty ? <Change now={v} was={by === 'total' ? i.wasTotal : i.wasQty} t="tiny" /> : null}
      </View>
      <I.ChevronRight size={18} color={C.faint} />
    </Press>
  );
}

const ORDERS = [['best', 'Best'], ['least', 'Least'], ['none', 'Not sold'], ['name', 'A to Z']];
function List({ d, chosen, onPick, onFirst }) {
  const [q, setQ] = useState(''); const [order, setOrder] = useState('best'); const [by, setBy] = useState('qty'); const [section, setSection] = useState(''); const [many, setMany] = useState(40);
  const names = useMemo(() => [...new Set(d.items.map((i) => i.section))], [d]);
  const list = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const some = d.items.filter((i) => (!section || i.section === section) && words.every((w) => `${i.name} ${i.section}`.toLowerCase().includes(w)) && (order === 'best' ? i.qty > 0 || words.length : order === 'none' ? !i.qty && i.live : order === 'least' ? i.qty > 0 : true));
    const f = (i) => i[by]; return some.sort((a, b) => (order === 'name' || order === 'none' ? a.name.localeCompare(b.name) : order === 'least' ? f(a) - f(b) : f(b) - f(a)) || a.name.localeCompare(b.name));
  }, [d, q, order, by, section]);
  const lost = chosen !== undefined && !list.some((i) => i.key === chosen); const first = lost ? (list[0] || {}).key || '' : null; // the right side follows the list
  useEffect(() => { if (first !== null) onFirst(first); }, [first]); // eslint-disable-line react-hooks/exhaustive-deps
  const top = Math.max(1, ...list.map((i) => i[by])); const total = list.reduce((n, i) => n + i.total, 0); const qty = list.reduce((n, i) => n + i.qty, 0);
  return (
    <>
      <Seg small options={ORDERS} value={order} onChange={(v) => { setOrder(v); setMany(40); }} />
      <Filters value={q} onChange={setQ} placeholder="Search an item or a section" set={Boolean(section) || by !== 'qty'} onClear={() => { setSection(''); setBy('qty'); }}>
        <FilterGroup label="In the order of"><Seg small options={[['qty', 'How many'], ['total', 'Money']]} value={by} onChange={setBy} /></FilterGroup>
        <FilterGroup label="Section"><Chips value={section} onChange={setSection} options={[['', 'All sections'], ...names]} /></FilterGroup>
      </Filters>
      {list.length ? <Txt t="small" c="soft">{section ? `${section}: ` : ''}{order === 'none' ? `${plural(list.length, 'item')} on the menu sold nothing in these days` : `${plural(list.length, 'item')}, ${num(qty)} sold, ${rs(total)}`}</Txt> : null}
      <Card pad={0} style={{ overflow: 'hidden' }}>
        {list.length ? list.slice(0, many).map((i, k) => <ItemLine key={i.key} i={i} by={by} top={top} best={order === 'best' && k === 0} compare={d.was.orders > 0} on={chosen === undefined ? undefined : chosen === i.key} onPress={() => onPick(i.key)} last={k === Math.min(many, list.length) - 1} />)
          : <Empty icon={I.Search} title={q ? `Nothing found for "${q.trim()}"` : order === 'none' ? 'Everything sold at least once' : 'Nothing found'} text={q ? 'Try fewer letters, or another section.' : section ? `Nothing in ${section}.` : ''} action={q || section ? 'Show all items' : undefined} onAction={() => { setQ(''); setSection(''); }} />}
      </Card>
      {list.length > many ? <Btn title={`Show ${Math.min(40, list.length - many)} more`} onPress={() => setMany(many + 40)} /> : null}
    </>
  );
}

export default function Items({ params: given, push, back }) {
  const params = { ...given, from: given.from || today(), to: given.to || given.from || today() };
  const two = useTwo(); const right = useRef(null); const [picked, setPicked] = useState(params.key || null);
  const live = useLive(`/api/admin/sales?${query(params)}`, 300);
  const open = (key) => { if (two) { setPicked(key); if (right.current) right.current.scrollTo({ y: 0, animated: false }); } else push('item', { from: params.from, to: params.to, vs: params.vs, key }); };
  return (
    <Screen title="All items" note={`${spanText(params.from, params.to)}. Money is before discounts.`} back={back} live={live} scroll={false}>
      <Load of={live} rows={8} empty={(d) => (d.items.length ? null : <Empty icon={I.Utensils} title="No items yet" text="The menu is empty. Add items in Menu and prices." />)}>{(d) => { const key = picked === null ? (d.items[0] || {}).key : picked; return <TwoPane rightRef={right} left={<List d={d} chosen={two ? key : undefined} onPick={open} onFirst={setPicked} />} right={key ? <ItemDetail q={params} item={key} onOpen={open} /> : <Card><Empty icon={I.Utensils} title="No item chosen" text="Choose an item on the left to see when and how it sold." /></Card>} />; }}</Load>
    </Screen>
  );
}
