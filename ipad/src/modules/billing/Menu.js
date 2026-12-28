// The menu to bill from: sections on top, one row for each item, one button for each size. Tapping a price adds one; the
// button then shows how many and a minus, and never moves or grows, so quick taps always land on the same thing.
import React, { memo, useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { R, S, styles, useC } from '../../core/theme';
import { tick } from '../../core/haptic';
import { Btn, Empty, Icons as I, Pic, Press, SearchBox, Txt, toast } from '../../ui';
import { addOne, cash, lessOne } from './rules';
import { OFTEN, left, search, sections } from './shelf';
import { change } from './store';

const CELL = 112; const GAP = 6;
const useS = styles((C) => ({
  cell: { width: CELL, height: 50, borderRadius: R.md, backgroundColor: C.sunk, flexDirection: 'row', overflow: 'hidden' },
  on: { backgroundColor: C.goldSoft, borderWidth: 1.5, borderColor: C.gold },
  part: { flex: 1, alignItems: 'center', justifyContent: 'center' }, less: { width: 44, alignItems: 'center', justifyContent: 'center' },
  num: { fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 62, paddingVertical: S.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
}));

function PriceButton({ name, p, n, have }) {
  const s = useS(); const C = useC();
  const what = `${name}${p.label ? `, ${p.label}` : ''}`;
  const add = () => {
    if (have !== null && n >= have) { toast(have === 0 ? `${name} is sold out.` : `Only ${have} left of ${name}.`, 'bad'); return; }
    tick(); change((b) => ({ lines: addOne(b.lines, { key: p.key, name, label: p.label, price: p.price }) }));
  };
  const top = have === 0 ? 'Sold out' : have !== null ? `${p.label ? `${p.label}, ` : ''}${have} left` : p.label;
  return (
    <View style={[s.cell, n > 0 && s.on, have === 0 && !n && { opacity: 0.5 }]}>
      {n ? <Pressable onPress={() => { tick(); change((b) => ({ lines: lessOne(b.lines, p.key) })); }} accessibilityRole="button" accessibilityLabel={`One less ${what}`} style={({ pressed }) => [s.less, pressed && { backgroundColor: C.sunk }]}><I.Minus size={18} color={C.goldText} /></Pressable> : null}
      <Pressable onPress={add} accessibilityRole="button" accessibilityLabel={`Add ${what}, ${cash(p.price)}${n ? `, ${n} on the bill` : ''}`} style={({ pressed }) => [s.part, pressed && { backgroundColor: C.line }]}>
        <Txt t="tiny" c={n ? 'goldText' : 'soft'} numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ maxWidth: '94%' }}>{n ? top || cash(p.price) : top || 'Rs'}</Txt>
        <Txt t="strong" c={n ? 'goldText' : 'ink'} style={s.num} maxFontSizeMultiplier={1.2}>{n ? `× ${n}` : p.price.toLocaleString('en-IN')}</Txt>
      </Pressable>
    </View>
  );
}
// `counts` and `stock` are plain text, so a tap draws only the row it belongs to.
const ItemRow = memo(function ItemRow({ item, counts, stock, across, onInfo }) {
  const s = useS();
  const n = counts.split(','); const st = stock.split(',');
  return (
    <View style={s.row}>
      <Press onPress={() => onInfo(item)} label={`About ${item.name}`}><Pic uri={item.image} size={44} icon={I.Coffee} /></Press>
      <View style={{ flex: 1 }}><Txt t="strong" style={{ fontWeight: '500' }} numberOfLines={2}>{item.name}</Txt></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: GAP, width: Math.min(across, item.prices.length) * (CELL + GAP) - GAP }}>
        {item.prices.map((p, i) => <PriceButton key={p.key} name={item.name} p={p} n={Number(n[i])} have={st[i] === '' ? null : Number(st[i])} />)}
      </View>
    </View>
  );
});

function Sections({ list, at, onPick }) {
  const C = useC(); const ref = useRef(null); const spots = useRef({});
  const pick = (id) => { onPick(id); const x = spots.current[id]; if (ref.current && x !== undefined) ref.current.scrollTo({ x: Math.max(0, x - 120), animated: true }); };
  return (
    <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: S.sm, paddingHorizontal: S.xl, paddingBottom: S.sm }} keyboardShouldPersistTaps="handled">
      {list.map((x) => { const on = x.id === at; return (
        <Pressable key={x.id} onLayout={(e) => { spots.current[x.id] = e.nativeEvent.layout.x; }} onPress={() => pick(x.id)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ minHeight: 44, paddingHorizontal: S.lg, borderRadius: R.pill, justifyContent: 'center', backgroundColor: on ? C.goldSoft : C.card, borderWidth: 1, borderColor: on ? C.gold : C.line, flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
          {x.id === OFTEN ? <I.Star size={15} color={on ? C.goldText : C.soft} /> : null}
          <Txt t="small" c={on ? 'goldText' : 'soft'} style={{ fontWeight: '600' }} maxFontSizeMultiplier={1.3}>{x.name}</Txt>
        </Pressable>); })}
    </ScrollView>
  );
}

export default function Menu({ shop, lines, onInfo, onNew, bottom = 0, searchHere }) {
  const [at, setAt] = useState(OFTEN);
  const [q, setQ] = useState('');
  const [w, setW] = useState(0);
  const list = useRef(null);
  const secs = useMemo(() => sections(shop.all, shop.often), [shop.all, shop.often]);
  const now = secs.find((x) => x.id === at) || secs[0];
  const items = useMemo(() => (q.trim() ? search(shop.all, q) : now.items), [q, shop.all, now]);
  const counts = useMemo(() => { const m = {}; lines.forEach((l) => { if (l.key) m[l.key] = (m[l.key] || 0) + l.qty; }); return m; }, [lines]);
  const across = Math.max(1, Math.floor((w - 2 * S.xl - 44 - 150) / (CELL + GAP)));
  const info = useCallback((i) => onInfo(i), [onInfo]);
  const pick = (id) => { setQ(''); setAt(id); if (list.current) list.current.scrollToOffset({ offset: 0, animated: false }); };
  const more = <Btn icon={I.Plus} title={w < 380 ? 'Add an item not on the list' : 'Add an item that is not on the list'} onPress={() => onNew(q.trim(), now.id === OFTEN || q.trim() ? '' : now.name)} style={{ marginTop: S.lg, alignSelf: 'flex-start', maxWidth: '100%' }} testID="new-item" />;
  return (
    <View style={{ flex: 1 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View style={{ paddingHorizontal: S.xl, paddingBottom: S.sm }}><SearchBox value={q} onChange={setQ} placeholder="Search the whole menu" style={searchHere} /></View>
      <Sections list={secs} at={q.trim() ? '' : now.id} onPick={pick} />
      {w ? (
        <FlatList
          ref={list} data={items} keyExtractor={(i) => i.id} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" initialNumToRender={14} windowSize={7}
          contentContainerStyle={{ paddingHorizontal: S.xl, paddingBottom: S.xxl + bottom }}
          renderItem={({ item }) => <ItemRow item={item} across={across} onInfo={info} counts={item.prices.map((p) => counts[p.key] || 0).join(',')} stock={item.prices.map((p) => { const v = left(shop.setup, p.key); return v === null ? '' : v; }).join(',')} />}
          ListEmptyComponent={q.trim() ? <Empty icon={I.Search} title={`Nothing called “${q.trim()}”`} text="Check the spelling, or add it below: it is then on this list for everyone at the counter." /> : <Empty icon={I.Star} title="Nothing here yet" text="The ten most sold items show here by themselves after a few days. Tap an item's photo in any section to add it here." />}
          ListFooterComponent={more}
        />
      ) : null}
    </View>
  );
}
