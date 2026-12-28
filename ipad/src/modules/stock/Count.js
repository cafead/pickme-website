// Quick counting: one thing at a time, big enough to use while walking with the iPad in one hand. Every number is saved as
// she goes on to the next; without internet it waits on the iPad.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Delete from 'lucide-react-native/icons/delete';
import { S, R, T, useC } from '../../core/theme';
import { ago } from '../../core/format';
import { tick } from '../../core/haptic';
import { useNav } from '../../nav/context';
import { Btn, Card, Chips, Empty, Level, Load, Pill, Press, Screen, Txt, Icons as I } from '../../ui';
import { amount, counted, fullName, keepStock, leftText, n2, setCount, shopping, stateOf, TONE, toNum, units, useMenuStock, useSupplies } from './data';
import { groupIcon, groupsOf } from './groups';
import { useRound } from './round';
import { Head } from './Supplies';
import { Jar } from './Jar';

const MENU = 'On the menu';
const asItem = (x, low) => ({ ...x, id: x.key, name: fullName(x), unit: 'piece', group: MENU, left: x.left, low, menu: x });

export default function Count({ params, back, push }) {
  const { width } = useNav(); const side = width >= 880;
  const sup = useSupplies(60); const menu = useMenuStock(60); const round = useRound();
  const [group, setGroup] = useState(params.group === 'menu' ? MENU : 'all'); const [pick, setPick] = useState('');
  const top = useRef(null);
  const all = useMemo(() => [...groupsOf(sup.data ? sup.data.items : []).flatMap((g) => g.data), ...(menu.data ? menu.data.counted.map((x) => asItem(x, menu.data.low)) : [])], [sup.data, menu.data]);
  const list = all.filter((i) => group === 'all' || i.group === group);
  const isDone = (i) => round.done[i.id] !== undefined;
  const now = list.find((i) => i.id === pick) || list.find((i) => !isDone(i));
  const ready = list.filter(isDone).length;
  const next = (from) => { const k = list.findIndex((i) => i.id === from.id); const rest = [...list.slice(k + 1), ...list.slice(0, k)].filter((i) => !isDone(i)); setPick(rest.length ? rest[0].id : 'end'); };
  const save = (i, left) => {
    tick(); round.mark(i.id, left); next(i);
    (i.menu ? keepStock(i.menu, left) : setCount(i, left)).then((r) => { if (!r) { round.unmark(i.id); setPick(i.id); } });
  };
  const open = (i) => { setPick(i.id); if (top.current) top.current.scrollTo({ y: 0, animated: true }); };
  const waiting = sup.waiting + menu.waiting;
  const names = groupsOf(all).map((g) => g.name);
  const card = !round.ready ? null : now ? <Now key={now.id} i={now} done={round.done[now.id]} onNext={(n) => save(now, n)} onSkip={() => next(now)} last={list.filter((i) => !isDone(i)).length <= 1} />
    : <Finished low={shopping(sup.data).all.length} group={group} onList={() => push('shopping')} onAll={() => { setGroup('all'); setPick(''); }} onAgain={() => { round.again(); setPick(''); }} />;
  const rows = groupsOf(list).map((g) => <View key={g.name}><Head icon={groupIcon(g.name)} name={g.name} n={`${g.data.filter(isDone).length} of ${g.data.length}`} /><Card pad={0} style={{ overflow: 'hidden' }}>{g.data.map((i, k) => <Line key={i.id} i={i} on={now && now.id === i.id} done={isDone(i)} last={k === g.data.length - 1} onPress={() => open(i)} />)}</Card></View>);
  return (
    <Screen title="Counting" back={back} live={sup} scroll={false} testID="counting"
      note={waiting ? `${waiting} waiting for the internet. They are safe on this iPad.` : 'Every number is saved when you go on to the next'}
      actions={Object.keys(round.done).length && now ? <Btn title="Start again" onPress={() => { round.again(); setPick(''); }} testID="again" /> : null}
      head={<View style={{ gap: S.md, paddingBottom: S.lg }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}><Chips options={[['all', 'Everything'], ...names]} value={group} onChange={(g) => { setGroup(g); setPick(''); }} style={{ flexWrap: 'nowrap' }} /></ScrollView>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}><Level value={list.length ? ready / list.length : 0} h={8} style={{ flex: 1 }} /><Txt t="small" c="soft" style={{ fontVariant: ['tabular-nums'] }} testID="progress">{ready} of {list.length} counted</Txt></View>
      </View>}>
      <Load of={sup} rows={6}>{() => (side
        ? <View style={{ flex: 1, flexDirection: 'row', gap: S.xl }}><ScrollView style={{ flexGrow: 0, width: '38%' }} contentContainerStyle={{ paddingBottom: S.xxxl, marginTop: -S.lg }}>{rows}</ScrollView><ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: S.xxxl }} showsVerticalScrollIndicator={false}>{card}</ScrollView></View>
        : <ScrollView ref={top} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: S.xxxl }}>{card}{rows}</ScrollView>)}</Load>
    </Screen>
  );
}
function Line({ i, on, done, last, onPress }) {
  const C = useC();
  return (
    <Press still onPress={onPress} state={{ selected: on }} label={`${i.name}, ${leftText(i)}${done ? ', counted' : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 56, paddingHorizontal: S.lg, paddingVertical: S.sm, backgroundColor: on ? C.goldSoft : 'transparent', borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: C.line }}>
      {done ? <I.CircleCheck size={22} color={C.ok} /> : <I.Circle size={22} color={C.before} />}
      <Txt t="strong" style={{ flex: 1 }} numberOfLines={2}>{i.name}</Txt>
      <Txt t="small" c={done ? 'ink' : 'faint'} style={{ fontVariant: ['tabular-nums'] }}>{counted(i) ? (i.left > 0 ? amount(i.left, i.unit) : 'None') : ''}</Txt>
    </Press>
  );
}
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'x'];
function Now({ i, done, onNext, onSkip, last }) {
  const C = useC();
  const [v, setV] = useState(counted(i) ? n2(i.left) : ''); const [typed, setTyped] = useState(false);
  const n = toNum(v); const whole = Boolean(i.menu);
  // The next card stands where the last one was: a second quick tap on Save must not count it unseen.
  const born = useRef(Date.now()); const calm = (f) => () => { if (Date.now() - born.current > 600) f(); };
  const press = (k) => { tick(); setTyped(true); setV((o) => { const was = typed || k === 'x' ? o : ''; if (k === 'x') return o.slice(0, -1); if (k === '.') return whole || was.includes('.') ? was : `${was || '0'}.`; const s = was === '0' ? k : was + k; return s.length > 6 || /\.\d{3}/.test(s) ? was : s; }); };
  const step = (by) => { tick(); setTyped(true); setV(n2(Math.max(0, (n || 0) + by))); };
  const seen = n === null ? { ...i, left: null } : { ...i, left: n }; const state = stateOf(seen);
  const Round = ({ icon: Icon, by, label }) => <Press onPress={() => step(by)} disabled={by < 0 && !n} label={label} testID={by < 0 ? 'count-less' : 'count-more'} style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: C.sunk, alignItems: 'center', justifyContent: 'center' }}><Icon size={30} color={C.ink} strokeWidth={2} /></Press>;
  return (
    <Card pad={S.xl} style={{ gap: S.xl }} testID="now">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
        <Jar item={seen} w={52} />
        <View style={{ flex: 1, gap: S.xxs }}><Txt t="figure" numberOfLines={2} accessibilityRole="header" testID="now-name">{i.name}</Txt><Txt t="small" c="soft">{done !== undefined ? 'Counted on this walk. Change it if it was wrong.' : counted(i) ? `It was ${i.left > 0 ? amount(i.left, i.unit) : 'finished'}${i.at ? `, ${ago(i.at)}` : ''}` : 'Never counted before'}</Txt></View>
        <Pill text={{ out: 'None left', low: 'Running low', ok: 'Enough', unknown: 'No number yet' }[state]} tone={TONE[state]} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: S.xl }}>
        {Round({ icon: I.Minus, by: -1, label: 'One less' })}
        <View accessible accessibilityLiveRegion="polite" accessibilityLabel={n === null ? 'No number yet' : amount(n, i.unit)} style={{ minWidth: 150, alignItems: 'center' }}><Txt style={{ fontSize: 72, lineHeight: 80, fontWeight: '700', fontVariant: ['tabular-nums'], color: v ? C.ink : C.before }} maxFontSizeMultiplier={1.1} testID="now-n">{v || '0'}</Txt><Txt c="soft">{i.menu ? 'left' : units(i.unit, n === null ? 0 : n)}</Txt></View>
        {Round({ icon: I.Plus, by: 1, label: 'One more' })}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, width: 312, maxWidth: '100%', alignSelf: 'center' }}>
        {KEYS.map((k) => (k === '.' && whole ? <View key={k} style={{ width: 98 }} /> : <Press key={k} onPress={() => press(k)} label={k === 'x' ? 'Take the last figure off' : k === '.' ? 'Point' : k} testID={`key-${k}`} style={{ width: 98, height: 54, borderRadius: R.md, backgroundColor: C.bg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>{k === 'x' ? <Delete size={22} color={C.soft} /> : <Txt style={[T.figure, { color: C.ink }]} maxFontSizeMultiplier={1.2}>{k}</Txt>}</Press>))}
      </View>
      <View style={{ flexDirection: 'row', gap: S.md }}>
        <Btn title="Skip" onPress={calm(onSkip)} style={{ flex: 1, minHeight: 56 }} testID="skip" />
        <Btn kind="main" icon={last ? I.Check : I.ArrowRight} title={last ? 'Save, that was the last' : n !== null && counted(i) && n === i.left && !typed ? 'Still right, next' : 'Save, next'} disabled={n === null} onPress={calm(() => onNext(n))} style={{ flex: 2, minHeight: 56 }} testID="next" />
      </View>
    </Card>
  );
}
function Finished({ low, group, onList, onAll, onAgain }) {
  return (
    <Card pad={S.xl}>
      <Empty icon={I.CircleCheck} title={group === 'all' ? 'Everything is counted' : group === MENU ? 'The menu items are counted' : `${group}: all counted`} text={low ? `${low === 1 ? 'One thing is' : `${low} things are`} on the shopping list now.` : 'There is enough of everything.'} action={low ? 'Open the shopping list' : undefined} onAction={onList} />
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: S.sm, flexWrap: 'wrap' }}>{group === 'all' ? null : <Btn title="Go on with the rest" onPress={onAll} />}<Btn title="Start again" onPress={onAgain} /></View>
    </Card>
  );
}
