// Sold out today: one tap hides a menu item on the website and in the app until tomorrow morning, one more brings it back.
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { post } from '../../core/api';
import { change, refresh, useLive } from '../../core/live';
import { saveContent, useContent } from '../../core/content';
import { plural } from '../../core/format';
import { tick } from '../../core/haptic';
import Ban from 'lucide-react-native/icons/ban';
import { act, Btn, Card, Empty, Grid, Load, Pic, Press, SearchBox, Section, Txt, Icons as I } from '../../ui';
import { fullName, MENU } from './data';

// The list, with a photo for each and the ones that are out because their count is at 0.
export function useSoldOut() {
  const live = useLive(MENU, 30); const web = useContent();
  const data = useMemo(() => {
    if (!live.data) return null;
    const pics = new Map(((web.data && web.data.menu.categories) || []).flatMap((g) => (g.items || []).map((it) => [it.id, it.image || ''])));
    const zero = new Set((web.data && web.data.soldOut) || []);
    const groups = live.data.map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, image: pics.get(i.id) || '', zero: !i.out && zero.has(i.id) })) }));
    return { groups, all: groups.flatMap((g) => g.items), on: !web.data || (web.data.features || {}).soldOut !== false };
  }, [live.data, web.data]);
  return { ...live, data, n: data ? data.all.filter((i) => i.out).length : 0 };
}
function flip(i) {
  tick();
  const out = !i.out;
  const show = (v) => change(MENU, (d) => d.map((g) => ({ ...g, items: g.items.map((x) => (x.id === i.id ? { ...x, out: v } : x)) })));
  show(out);
  return act(async () => { await post('/api/desk/soldout', { itemId: i.id, out }); refresh('/api/content'); }, out ? `${i.name} is sold out for today` : `${i.name} is back on the menu`).then((ok) => { if (!ok) show(!out); });
}
function Tile({ i, onCounts }) {
  const C = useC();
  const word = i.off ? 'Switched off in the menu' : i.out ? 'Sold out today' : i.zero ? 'None left by the count' : 'On the menu';
  return (
    <Press onPress={() => (i.zero ? onCounts() : flip(i))} disabled={i.off} label={`${i.name}, ${word}. ${i.zero ? 'Open the counts' : i.out ? 'Bring it back' : 'Mark as sold out'}`} state={{ checked: i.out }} testID={`sold-${i.id}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 64, padding: S.sm, paddingRight: S.md, borderRadius: R.md, backgroundColor: i.out ? C.badSoft : i.zero ? C.warnSoft : C.bg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line }}>
      <Pic uri={i.image} size={46} icon={I.Utensils} style={i.out || i.zero ? { opacity: 0.55 } : null} />
      <View style={{ flex: 1 }}><Txt t="small" style={{ fontWeight: '600' }} numberOfLines={2}>{i.name}</Txt><Txt t="tiny" c={i.out ? 'bad' : i.zero ? 'warn' : 'faint'}>{word}</Txt></View>
      {i.out ? <Ban size={18} color={C.bad} strokeWidth={2} /> : null}
    </Press>
  );
}
// counts: the counted sizes, so a slice at 0 shows here too while the whole cake can still be ordered.
export function SoldOut({ live, counts, onCounts }) {
  const [q, setQ] = useState('');
  return (
    <Load of={live} rows={6}>{(d) => {
      const out = d.all.filter((i) => i.out); const whole = d.all.filter((i) => i.zero); const known = new Map(d.all.map((i) => [i.id, i]));
      const sizes = (counts ? counts.counted : []).filter((x) => x.left <= 0 && !x.counter && known.has(x.id) && !known.get(x.id).zero && !known.get(x.id).out && !known.get(x.id).off).map((x) => ({ id: x.key, name: fullName(x), image: x.image, zero: true })); const zero = [...whole, ...sizes]; const hit = (i) => !q.trim() || i.name.toLowerCase().includes(q.trim().toLowerCase());
      const groups = d.groups.map((g) => ({ ...g, items: g.items.filter(hit) })).filter((g) => g.items.length);
      return (
        <>
          {d.on ? null : <Card style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.lg }}><View style={{ flex: 1, minWidth: 240 }}><Txt t="strong">Sold out today is switched off</Txt><Txt t="small" c="soft">What is marked here is not shown to customers until it is on again.</Txt></View><Btn title="Switch it on" onPress={() => act(() => saveContent((c) => { c.features = { ...c.features, soldOut: true }; }, 'Sold out today switched on'), 'Sold out today is on')} /></Card>}
          <Section title={out.length ? `${plural(out.length, 'item')} sold out` : zero.length ? 'Nothing is marked by hand' : 'Everything is on the menu'} note={out.length ? 'They come back by themselves tomorrow morning. Press one to bring it back now.' : 'Press an item below when it runs out. Customers can no longer order it today.'} testID="sold-now">
            {out.length ? <Grid min={220} gap={S.sm}>{out.map((i) => <Tile key={i.id} i={i} />)}</Grid> : null}
          </Section>
          {zero.length ? <Section title={`${plural(zero.length, 'item')} at 0 in the count`} note="Customers cannot order them either. Press one to change its count." testID="zero-now"><Grid min={220} gap={S.sm}>{zero.map((i) => <Tile key={i.id} i={i} onCounts={onCounts} />)}</Grid></Section> : null}
          <SearchBox value={q} onChange={setQ} placeholder="Find an item on the menu" />
          {groups.length ? groups.map((g) => <Section key={g.id} title={g.name}><Grid min={220} gap={S.sm}>{g.items.map((i) => <Tile key={i.id} i={i} onCounts={onCounts} />)}</Grid></Section>)
            : <Empty icon={I.Search} title={`Nothing on the menu is called "${q.trim()}"`} text="Try fewer letters." action="Clear the search" onAction={() => setQ('')} />}
        </>);
    }}</Load>
  );
}
