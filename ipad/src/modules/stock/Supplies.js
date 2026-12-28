// The list of supplies. Wide screen: the list at the left, the chosen thing (or how it stands) at the right.
import React, { useMemo, useState } from 'react';
import { ScrollView, SectionList, StyleSheet, View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { Btn, Chips, Empty, Load, Press, SearchBox, Txt, Icons as I } from '../../ui';
import { counted, leftText, shopping, stateOf, usedOne } from './data';
import { groupIcon, groupsOf } from './groups';
import { lasts, useSpeeds } from './use';
import { AmountSheet } from './Sheets';
import { ItemPanel } from './ItemPanel';
import { Overview } from './Overview';
import { Jar } from './Jar';

const Line = React.memo(function Line({ i, on, last, first, rest, ordered, onOpen, onCount }) {
  const C = useC();
  const state = stateOf(i);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: on ? C.goldSoft : C.card, borderColor: C.line, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth, borderTopWidth: first ? StyleSheet.hairlineWidth : 0, borderBottomWidth: StyleSheet.hairlineWidth, borderTopLeftRadius: first ? R.lg : 0, borderTopRightRadius: first ? R.lg : 0, borderBottomLeftRadius: last ? R.lg : 0, borderBottomRightRadius: last ? R.lg : 0, paddingRight: S.sm }}>
      <Press still onPress={() => onOpen(i.id)} state={{ selected: on }} label={`${i.name}, ${leftText(i)}${ordered ? ', ordered' : ''}`} testID={`sup-${i.name}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 62, paddingVertical: S.sm, paddingLeft: S.lg }}>
        <Jar item={i} w={26} />
        <View style={{ flex: 1 }}>
          <Txt t="strong" numberOfLines={2}>{i.name}</Txt>
          <Txt t="small" c={state === 'out' ? 'bad' : state === 'low' ? 'warn' : 'soft'}>{leftText(i)}{ordered ? <Txt t="small" c="blue">, ordered</Txt> : null}{rest && state !== 'out' ? <Txt t="small" c="faint">{`. ${rest}`}</Txt> : null}{i.waiting ? <Txt t="small" c="warn">. Not sent yet</Txt> : null}</Txt>
        </View>
      </Press>
      {!counted(i) ? <Btn small title="Count" onPress={() => onCount(i)} label={`Count ${i.name}`} /> : i.left > 0 ? <Btn small title="−1" label={`Used 1 ${i.unit} of ${i.name}`} onPress={() => { usedOne(i); }} testID={`minus-${i.name}`} /> : null}
    </View>
  );
});

export function Supplies({ live, side, push, onAdd, filter, setFilter, chosen, setChosen }) {
  const [q, setQ] = useState(''); const [job, setJob] = useState(null);
  const d = live.data; const speeds = useSpeeds(d && d.items);
  const orders = useMemo(() => new Set(shopping(d).ordered.map((r) => r.key)), [d]);
  const n = { out: 0, low: 0, ok: 0, unknown: 0 }; (d ? d.items : []).forEach((i) => { n[stateOf(i)] += 1; });
  const fits = (i) => (!q.trim() || `${i.name} ${i.group} ${i.where}`.toLowerCase().includes(q.trim().toLowerCase())) && (filter === 'all' || (filter === 'ordered' ? orders.has(i.id) : filter === 'low' ? ['low', 'out'].includes(stateOf(i)) : stateOf(i) === filter));
  const sections = d ? groupsOf(d.items.filter(fits)) : [];
  const open = (id) => (side ? setChosen(id) : push('item', { id }));
  const chips = [['all', `All ${d ? d.items.length : ''}`], ['low', `Low ${n.low + n.out}`], ['unknown', `Not counted ${n.unknown}`], ...(orders.size ? [['ordered', `Ordered ${orders.size}`]] : [])];
  if (['out', 'ok'].includes(filter)) chips.push([filter, filter === 'out' ? `Finished ${n.out}` : `Enough ${n.ok}`]);
  const over = <Overview data={d || { items: [], needs: [] }} speeds={speeds} onPick={open} onFilter={(k) => setFilter(k)} push={push} short={!side} />;
  const list = (
    <Load of={live} rows={8}>{() => (
      <SectionList
        sections={sections} keyExtractor={(i) => i.id} stickySectionHeadersEnabled={false} initialNumToRender={16} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: S.xxxl }} showsVerticalScrollIndicator={!side} testID="supplies"
        ListHeaderComponent={<View style={{ gap: S.md }}>{side || q ? null : <View style={{ gap: S.lg, paddingBottom: S.sm }}>{over}</View>}<SearchBox value={q} onChange={setQ} placeholder="Find milk, cups, sugar" /><Chips options={chips} value={filter} onChange={setFilter} /></View>}
        renderSectionHeader={({ section }) => { const Icon = groupIcon(section.name); return <Head icon={Icon} name={section.name} n={section.data.length} />; }}
        renderItem={({ item: i, index, section }) => { const s = speeds(i); return <Line i={i} on={side && chosen === i.id} first={index === 0} last={index === section.data.length - 1} rest={s && s.days < 21 ? lasts(s.days) : ''} ordered={orders.has(i.id)} onOpen={open} onCount={(x) => setJob({ kind: 'set', item: x })} />; }}
        ListEmptyComponent={<Empty icon={I.Search} title={q ? `Nothing is called "${q.trim()}"` : filter === 'low' || filter === 'out' ? 'Nothing is running low' : 'Nothing here'} text={q ? 'Try fewer letters, or add it to the list.' : 'Choose All to see every supply.'} action={q ? 'Add it to the list' : 'Show all'} onAction={() => { if (q) onAdd(q.trim()); else setFilter('all'); }} />}
        ListFooterComponent={sections.length ? <Btn icon={I.Plus} title="Add a thing to the list" onPress={() => onAdd('')} style={{ marginTop: S.xl, alignSelf: 'flex-start' }} testID="add-item" /> : null} />)}</Load>
  );
  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: S.xl }}>
      <View style={side ? { width: '42%' } : { flex: 1 }}>{list}</View>
      {side ? <ScrollView key={chosen || 'over'} style={{ flex: 1 }} contentContainerStyle={{ gap: S.lg, paddingBottom: S.xxxl }} showsVerticalScrollIndicator={false}>{d ? (d.items.some((i) => i.id === chosen) ? <><Btn kind="quiet" icon={I.ChevronLeft} title="How it stands" onPress={() => setChosen('')} style={{ alignSelf: 'flex-start', marginBottom: -S.sm }} /><Name i={d.items.find((i) => i.id === chosen)} /><ItemPanel id={chosen} data={d} onGone={() => setChosen('')} /></> : over) : null}</ScrollView> : null}
      <AmountSheet job={job} onClose={() => setJob(null)} />
    </View>
  );
}
const Name = ({ i }) => <View><Txt t="figure" accessibilityRole="header">{i.name}</Txt><Txt t="small" c="soft">{i.group}</Txt></View>;
export function Head({ icon: Icon, name, n }) {
  const C = useC();
  return <View accessibilityRole="header" style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingTop: S.xl, paddingBottom: S.sm, paddingHorizontal: S.xs }}>{Icon ? <Icon size={18} color={C.goldText} strokeWidth={1.8} /> : null}<Txt t="strong" style={{ flexShrink: 1 }}>{name}</Txt><Txt t="small" c="faint">{n}</Txt></View>;
}
