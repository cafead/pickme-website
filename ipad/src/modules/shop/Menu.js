// The menu as customers get it: sections, search, veg only, hearts, sizes and prices, and what is sold out today.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Btn, Card, Empty, Grid, Icons as I, Pill, Press, SearchBox, Txt, act } from '../../ui';
import { R, S, useC } from '../../core/theme';
import { rs } from '../../core/format';
import { hoursOf, hoursText, live, menuGroups, servedNow } from './logic';
import { favsOf, toggleFav, useShop } from './store';
import { ChangeIcon, Head, itemDoor, menu, useStage } from './Stage';
import { Heart, Photo } from './parts';

export const TAGS = { veg: 'Veg', nonveg: 'Non-veg', eggless: 'Eggless', sugarfree: 'Sugar-free', nuts: 'Nuts', spicy: 'Spicy' };
const FAVS = 'favourites';

export default function Menu({ c, push, setTab, at }) {
  const s = useShop();
  const { phone } = useStage();
  const favs = favsOf(s);
  const [q, setQ] = useState('');
  const [veg, setVeg] = useState(false);
  const [group, setGroup] = useState(at || '');
  useEffect(() => { if (at) { setGroup(at); setQ(''); } }, [at]);
  const base = useMemo(() => menuGroups(c), [c]);
  const groups = useMemo(() => {
    const all = base.flatMap((g) => g.items.map((it) => ({ it, g })));
    const mine = favs.map((id) => all.find((x) => x.it.id === id)).filter(Boolean);
    return mine.length ? [{ id: FAVS, name: 'Favourites', items: mine.map((x) => x.it), from: Object.fromEntries(mine.map((x) => [x.it.id, x.g])) }, ...base] : base;
  }, [base, favs]);
  const now = groups.find((g) => g.id === group) || base[0];
  const word = q.trim().toLowerCase();
  const fits = (it) => (!veg || (it.tags || []).includes('veg')) && (!word || `${it.name} ${it.desc || ''}`.toLowerCase().includes(word));
  const shown = (word ? base : now ? [now] : []).map((g) => ({ ...g, items: g.items.filter(fits) })).filter((g) => g.items.length);
  return (
    <>
      <Head script={(c.menu || {}).script} title={(c.menu || {}).title || 'Our menu'} text={(c.menu || {}).note} change={menu('main', 'the menu')} />
      <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center' }}>
        <SearchBox value={q} onChange={setQ} placeholder="Search the menu" style={{ flex: 1 }} />
        <Btn icon={veg ? I.Check : undefined} kind={veg ? 'main' : 'plain'} title="Veg only" onPress={() => setVeg(!veg)} testID="veg" />
      </View>
      {word ? null : <Tabs groups={groups} at={now && now.id} onPick={setGroup} />}
      {shown.map((g) => (
        <View key={g.id} style={{ gap: S.md }}>
          {word || g.note ? <View>{word ? <Txt t="head" accessibilityRole="header">{g.name}</Txt> : null}{g.note ? <Txt t="small" c="soft">{g.note}</Txt> : null}</View> : null}
          <Grid min={phone ? 300 : 320} gap={S.md}>
            {g.items.map((it) => { const og = (g.from && g.from[it.id]) || g; return <Item key={it.id} it={it} g={og} fav={favs.includes(it.id)} sold={(c.soldOut || []).includes(it.id)} push={push} toCake={() => setTab('cakes', it.id)} />; })}
          </Grid>
        </View>
      ))}
      {!shown.length ? <Empty icon={I.Search} title={word ? `Nothing matches "${q.trim()}"` : 'Nothing here for this choice'} text="Try another word, or show the whole menu." action="Show everything" onAction={() => { setQ(''); setVeg(false); }} /> : null}
    </>
  );
}

// The sections: a strip that slides; the chosen one moves to the middle.
function Tabs({ groups, at, onPick }) {
  const C = useC();
  const strip = useRef(null); const spots = useRef({}); const wide = useRef(0);
  useEffect(() => { const k = spots.current[at]; if (k && strip.current) strip.current.scrollTo({ x: Math.max(0, k.x - (wide.current - k.w) / 2), animated: true }); }, [at]);
  return (
    <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} onLayout={(e) => { wide.current = e.nativeEvent.layout.width; }} contentContainerStyle={{ gap: S.sm }}>
      {groups.map((g) => { const on = g.id === at; return (
        <View key={g.id} onLayout={(e) => { const l = e.nativeEvent.layout; spots.current[g.id] = { x: l.x, w: l.width }; }}>
          <Press onPress={() => onPick(g.id)} label={g.name} role="tab" state={{ selected: on }} style={{ minHeight: 44, paddingHorizontal: S.lg, borderRadius: R.pill, flexDirection: 'row', gap: S.xs, alignItems: 'center', backgroundColor: on ? C.goldSoft : C.card, borderWidth: 1, borderColor: on ? C.gold : C.line }}>
            {g.id === FAVS ? <I.Heart size={15} color={C.bad} fill={C.bad} /> : g.special ? <I.Sparkles size={15} color={C.goldText} /> : null}
            <Txt t="small" c={on ? 'goldText' : 'soft'} style={{ fontWeight: '600' }}>{g.name}</Txt>
          </Press>
        </View>); })}
    </ScrollView>
  );
}

function Item({ it, g, fav, sold, push, toCake }) {
  const { content } = useShop();
  const C = useC();
  const hours = hoursOf(it, g);
  const later = hours && !servedNow(hours);
  const off = !live(it) || sold;
  const prices = (it.prices || []).filter((p) => Number(p.price) > 0);
  return (
    <Card pad={S.md} style={{ flexDirection: 'row', gap: S.md }}>
      <View>
        <Press onPress={() => push('item', { id: it.id, group: g.id })} label={`Open ${it.name}`}><Photo uri={it.image} px={320} style={{ width: 88, height: 88, borderRadius: 44, opacity: off ? 0.5 : 1 }} /></Press>
        <Heart on={fav} name={it.name} onPress={() => act(() => toggleFav(it.id))} style={{ alignSelf: 'center' }} />
      </View>
      <View style={{ flex: 1, gap: S.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
          <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: S.xs, alignItems: 'center' }}><Txt t="strong">{it.name}</Txt>{it.badge ? <Pill tone="gold" text={it.badge} /> : null}</View>
          <ChangeIcon to={itemDoor(content, it.id)} what={it.name} />
        </View>
        {it.desc ? <Txt t="small" c="soft" numberOfLines={2}>{it.desc}</Txt> : null}
        {(it.tags || []).length ? <Txt t="tiny" c="ok">{it.tags.map((t) => TAGS[t]).filter(Boolean).join(', ')}</Txt> : null}
        {off ? <Txt t="small" c="bad">{sold ? 'Sold out today' : 'Not available today'}</Txt> : later ? <Txt t="small" c="warn">{hoursText(hours)}</Txt> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, paddingTop: S.xs }}>
          {prices.map((p) => (
            <Press key={`${p.label}${p.whole}`} disabled={off} onPress={() => (p.whole ? toCake() : push('item', { id: it.id, group: g.id, label: p.label || '' }))} label={`${p.whole ? 'Pre-order' : 'Choose'} ${it.name} ${p.label || ''}, ${rs(p.price)}`}
              style={{ minHeight: 44, paddingHorizontal: S.md, borderRadius: R.md, flexDirection: 'row', gap: S.xs, alignItems: 'center', backgroundColor: p.whole ? C.goldSoft : C.sunk }}>
              <Txt t="small" c="soft">{p.label}</Txt><Txt t="small" style={{ fontWeight: '700' }}>{rs(p.price)}</Txt>{p.whole ? <I.Cake size={15} color={C.goldText} /> : <I.Plus size={15} color={C.goldText} />}
            </Press>
          ))}
        </View>
      </View>
    </Card>
  );
}
