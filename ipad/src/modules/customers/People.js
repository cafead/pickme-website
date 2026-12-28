// Everyone with an account, and phones that hold points without one. On a wide page the chosen person stands beside the list.
import React, { useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { ago, plural, rs } from '../../core/format';
import { useNav } from '../../nav/context';
import { Btn, Chips, Empty, IconBtn, Icons as I, Load, Pill, Press, SearchBox, Sheet, Txt } from '../../ui';
import { FILTERS, listOf, nameOf, ORDERS, ordersOf, phone10, points, SORTS, spentOn } from './data';
import { Face } from './bits';
import { Person } from './Person';

export default function People({ live, open }) {
  const C = useC();
  const { width } = useNav();
  const beside = width >= 880;
  const orders = useLive(ORDERS, 120);
  const [view, setView] = useState({ q: '', sort: 'new', only: '' });
  const [sheet, setSheet] = useState(false);
  const [chosen, setChosen] = useState(null);
  const put = (x) => setView((v) => ({ ...v, ...x }));
  const spent = useMemo(() => { const seen = new Map(); return (c) => { if (!seen.has(c.id)) seen.set(c.id, spentOn(ordersOf(orders.data, c))); return seen.get(c.id); }; }, [orders.data]);
  const list = useMemo(() => (live.data ? listOf(live.data, view, spent) : []), [live.data, view, spent]);
  const changed = view.sort !== 'new' || view.only;
  // A phone that nobody in the list has: it may still have points from the counter.
  const typed = phone10(view.q); const look = typed.length === 10 && !/[a-z]/i.test(view.q) && !list.some((c) => c.phone === typed) ? { guest: true, id: `p${typed}`, phone: typed, points: 0 } : null;
  const on = beside ? list.find((c) => c.id === chosen) || (chosen && look && chosen === look.id ? look : null) || list[0] || look : null;
  const side = beside && Boolean(on || live.data === null || view.q || changed); // nobody yet: the words take the whole width, not a narrow column
  const pick = (c) => (beside ? setChosen(c.id) : open(c));
  const row = ({ item: c }) => {
    const sel = on && on.id === c.id;
    const second = view.sort === 'spent' && spent(c) ? `${rs(spent(c))} in recent orders` : view.sort === 'seen' && c.lastLoginAt ? `Signed in ${ago(c.lastLoginAt)}` : c.guest ? 'No account' : (c.name && c.phone) || c.email || c.username || (c.name ? 'No phone yet' : 'Without a name');
    return (
      <Press still onPress={() => pick(c)} state={{ selected: Boolean(sel) }} label={`${nameOf(c)}, ${second}, ${points(c.points || 0)}`} testID={`person-${c.id}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 64, paddingHorizontal: S.md, paddingVertical: S.sm, borderRadius: R.md, backgroundColor: sel ? C.goldSoft : 'transparent' }}>
        <Face c={c} />
        <View style={{ flex: 1, gap: S.xxs }}><Txt t="strong" numberOfLines={1}>{nameOf(c)}</Txt><Txt t="small" c="soft" numberOfLines={1}>{second}</Txt></View>
        <View style={{ alignItems: 'flex-end', gap: S.xxs }}><Txt t="strong" c={c.points ? 'goldText' : 'faint'} style={{ fontVariant: ['tabular-nums'] }}>{(c.points || 0).toLocaleString('en-IN')}</Txt><Txt t="tiny" c="faint">{c.points === 1 ? 'point' : 'points'}</Txt></View>
      </Press>
    );
  };
  const nothing = view.q ? <Empty icon={I.Search} title={look ? 'No account' : 'Nobody found'} text={look ? `${typed} has no account.${beside ? ' Its points and orders are shown beside.' : ' It may still have points from the counter.'}` : 'Search by name, phone number, email or login. Type a whole phone number to look up its points.'} action={look && !beside ? `Look up ${typed}` : 'Clear the search'} onAction={() => (look && !beside ? pick(look) : put({ q: '' }))} />
    : view.only ? <Empty icon={I.Filter} title="Nobody in this group" action="Show everyone" onAction={() => put({ only: '' })} />
      : <Empty icon={I.Users} title="No accounts yet" text="A customer makes one on the website or in the app. Guests who only have points show here too." />;
  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: S.xl, marginTop: S.md }}>
      <View style={{ width: side ? 340 : undefined, flex: side ? undefined : 1 }}>
        <View style={{ flexDirection: 'row', gap: S.xs, alignItems: 'center' }}>
          <SearchBox value={view.q} onChange={(q) => put({ q })} placeholder="Name, phone or email" style={{ flex: 1 }} />
          <IconBtn icon={I.SlidersHorizontal} label="Sort and filter" on={Boolean(changed)} onPress={() => setSheet(true)} testID="people-sort" />
        </View>
        {live.data && (changed || view.q) ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingTop: S.sm, flexWrap: 'wrap' }}>
            <Txt t="small" c="faint">{plural(list.length, 'person', 'people')}</Txt>
            {view.only ? <Pill tone="gold" text={FILTERS.find((f) => f[0] === view.only)[1]} /> : null}{view.sort !== 'new' ? <Pill text={SORTS.find((f) => f[0] === view.sort)[1]} /> : null}
          </View>) : null}
        <Load of={live} rows={8} empty={(d) => (list.length || look || d.customers.length || d.guests.length ? null : nothing)}>{() => (
          <FlatList data={list} keyExtractor={(c) => c.id} renderItem={row} extraData={on && on.id} style={{ flex: 1, marginTop: S.sm, marginHorizontal: -S.md }} contentContainerStyle={{ paddingBottom: S.xxxl }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" initialNumToRender={14}
            ItemSeparatorComponent={() => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginLeft: 68 }} />} ListEmptyComponent={nothing} />
        )}</Load>
      </View>
      {side ? (
        <ScrollView key={on ? on.id : 'none'} style={{ flex: 1, marginRight: -S.xl }} contentContainerStyle={{ paddingRight: S.xl, paddingBottom: S.xxxl, gap: S.lg }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          {on ? <Person id={on.guest ? '' : on.id} phone={on.phone} onGone={() => setChosen(null)} title /> : null}
        </ScrollView>) : null}
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Sort and filter">
        <View style={{ gap: S.sm }}><Txt t="head">Sort by</Txt><Chips options={SORTS} value={view.sort} onChange={(sort) => put({ sort })} />{view.sort === 'spent' ? <Txt t="small" c="faint">Counts the newest 400 orders, without counter bills.</Txt> : null}</View>
        <View style={{ gap: S.sm }}><Txt t="head">Show</Txt><Chips options={FILTERS} value={view.only} onChange={(only) => put({ only })} /></View>
        {changed ? <Btn title="Back to normal" onPress={() => put({ sort: 'new', only: '' })} style={{ alignSelf: 'flex-start' }} /> : null}
      </Sheet>
    </View>
  );
}
