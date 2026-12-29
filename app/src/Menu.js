import React, { memo, useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, TextInput, StyleSheet, RefreshControl, Platform } from 'react-native';
import { useFrame } from './frame';
import { Pressable } from './press';
import { C, S, R, T } from './theme';
import { useApp } from './store';
import { menuGroups, hoursOf, servedNow, hoursText, extrasFor, offText, vegFilterOn, isVeg, rs } from './logic';
import { Photo, Title, Small, Body, Sheet, Button, Chip, Icon, Tag, Stepper } from './ui';

// Version 16: the pages are a native pager on phones (smooth, follows the finger); the web preview keeps a paging list.
const PagerView = Platform.OS === 'web' ? null : require('react-native-pager-view').default; // eslint-disable-line global-require

const MARK = { veg: 'Veg', nonveg: 'Non-veg', eggless: 'Eggless', sugarfree: 'Sugar-free', nuts: 'Nuts', spicy: 'Spicy' };

// One page per menu group, swiped sideways; the group chip follows the finger (it changes once the next page is half in
// view). Pages are drawn when they are next to the one in view, and kept once seen, so a swipe never waits.
// While searching, every match shows on one list. "Favourites" comes first when the guest has hearted something.
export default function Menu({ go, pickItem }) {
  const { content: c, refresh, favourites, toggleFav } = useApp();
  const base = useMemo(() => menuGroups(c), [c]);
  const groups = useMemo(() => {
    if (!favourites || !favourites.length) return base;
    const all = base.flatMap((g) => g.items.map((it) => ({ it, g })));
    const items = favourites.map((id) => all.find((x) => x.it.id === id)).filter(Boolean);
    return items.length ? [{ id: 'favs', name: 'Favourites', fav: true, items: items.map((x) => x.it), from: Object.fromEntries(items.map((x) => [x.it.id, x.g])) }, ...base] : base;
  }, [base, favourites]);
  const { width } = useFrame();
  const [q, setQ] = useState('');
  // Veg only: the website's filter and rule. The groups stay where they are; a group with nothing left says so.
  const canVeg = useMemo(() => vegFilterOn(c), [c]);
  const [vegOn, setVeg] = useState(false);
  const veg = canVeg && vegOn;
  const shown = (list) => (veg ? list.filter(isVeg) : list);
  const [busy, setBusy] = useState(false);
  const pages = useRef(null);
  const bar = useRef(null);
  const chipAt = useRef({});
  const barW = useRef(0);
  const [at, setAt] = useState(0);
  const atRef = useRef(0);
  const seen = useRef(new Set([0]));
  const centre = (i) => {
    const g = groups[i];
    const k = g && chipAt.current[g.id];
    if (!k || !bar.current) return;
    bar.current.scrollTo({ x: Math.max(0, k.x - (barW.current - k.w) / 2), animated: true });
  };
  const mark = (i) => {
    if (i === atRef.current) return;
    atRef.current = i;
    seen.current.add(i); seen.current.add(i + 1); seen.current.add(i - 1);
    setAt(i);
    centre(i);
  };
  const choose = (i) => {
    mark(i);
    if (PagerView && pages.current) pages.current.setPage(i);
    else if (pages.current) pages.current.scrollTo({ x: i * width, animated: true });
  };
  // A heart taken off the last favourite: the pages move back by one, so keep the same group in view.
  const favCount = groups[0] && groups[0].id === 'favs' ? 1 : 0;
  const lastFav = useRef(favCount);
  if (lastFav.current !== favCount) {
    const shift = favCount - lastFav.current;
    lastFav.current = favCount;
    const i = Math.max(0, Math.min(groups.length - 1, atRef.current + shift));
    atRef.current = i; seen.current = new Set([i - 1, i, i + 1]);
    setTimeout(() => { setAt(i); if (PagerView && pages.current) pages.current.setPageWithoutAnimation(i); }, 0);
  }
  const term = q.trim().toLowerCase();
  const found = term
    ? base.map((g) => ({ ...g, items: shown(g.items).filter((it) => `${it.name} ${it.desc || ''}`.toLowerCase().includes(term)) })).filter((g) => g.items.length)
    : [];
  const onPick = useCallback((it, gid, p) => pickItem(it, gid, p), [pickItem]);
  const onCake = useCallback((id) => go('cake', id), [go]);
  const favSet = useMemo(() => new Set(favourites || []), [favourites]);
  const pull = <RefreshControl refreshing={busy} onRefresh={async () => { setBusy(true); await refresh(); setBusy(false); }} colors={[C.gold]} />;
  const groupView = (g) => (
    <View key={g.id}>
      {term ? <Text style={st.group} accessibilityRole="header">{g.name}</Text> : null}
      {g.note ? <Small style={{ marginBottom: S.m }}>{g.note}</Small> : null}
      {!shown(g.items).length ? <Body style={{ marginTop: S.xl, textAlign: 'center', color: C.muted }}>Nothing here matches the filter.</Body> : null}
      {shown(g.items).map((it) => { const og = (g.from && g.from[it.id]) || g; return <Item key={it.id} it={it} g={og} fav={favSet.has(it.id)} onFav={toggleFav} onPick={onPick} onCake={onCake} />; })}
    </View>
  );
  const page = (g, i) => (
    <View key={g.id} style={{ width, flex: 1 }} collapsable={false}>
      {seen.current.has(i) || Math.abs(i - at) <= 1 ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 150 }} nestedScrollEnabled refreshControl={pull}>
          {groupView(g)}
        </ScrollView>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: S.l, paddingTop: S.s }}>
        <Title>{(c.menu || {}).title || 'Our Menu'}</Title>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s, marginTop: S.m, marginBottom: S.m }}>
          <View style={st.search}>
            <Icon name="search" color={C.muted} />
            <TextInput value={q} onChangeText={setQ} placeholder="Search the menu" placeholderTextColor={C.muted} style={st.searchBox} testID="menu-search" accessibilityLabel="Search the menu" />
            {q ? <Pressable onPress={() => setQ('')} style={st.clear} accessibilityRole="button" accessibilityLabel="Clear the search"><Icon name="x" color={C.muted} /></Pressable> : null}
          </View>
          {canVeg ? <Chip pill icon="leaf" text="Veg only" on={veg} onPress={() => setVeg((v) => !v)} testID="menu-veg" /> : null}
        </View>
      </View>
      {term ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 150 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          {found.map(groupView)}
          {!found.length ? <Body style={{ marginTop: 30, textAlign: 'center' }}>Nothing matches “{q}”{veg ? ' with Veg only on' : ''}.</Body> : null}
        </ScrollView>
      ) : (
        <>
          <ScrollView ref={bar} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: S.l, gap: S.s, paddingBottom: S.m }}
            onLayout={(e) => { barW.current = e.nativeEvent.layout.width; }}>
            {groups.map((g, i) => (
              <View key={g.id} onLayout={(e) => { const l = e.nativeEvent.layout; chipAt.current[g.id] = { x: l.x, w: l.width }; }}>
                <Chip pill icon={g.fav ? 'heart' : undefined} text={g.name} on={at === i} onPress={() => choose(i)} />
              </View>
            ))}
          </ScrollView>
          {PagerView ? (
            <PagerView ref={pages} style={{ flex: 1 }} initialPage={0} offscreenPageLimit={1} overdrag
              onPageScroll={(e) => { const { position, offset } = e.nativeEvent; mark(offset > 0.5 ? position + 1 : position); }}
              onPageSelected={(e) => mark(e.nativeEvent.position)}>
              {groups.map(page)}
            </PagerView>
          ) : (
            <ScrollView ref={pages} horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ flex: 1 }}
              scrollEventThrottle={16} onScroll={(e) => mark(Math.max(0, Math.min(groups.length - 1, Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width)))))} decelerationRate="fast">
              {groups.map(page)}
            </ScrollView>
          )}
        </>
      )}
    </View>
  );
}

// One menu item: a round photo, a heart, the name and a button per size. Drawn again only when it changes.
const Item = memo(function Item({ it, g, fav, onFav, onPick, onCake }) {
  const hrs = hoursOf(it, g);
  const later = hrs && !servedNow(hrs);
  const off = it.available === false;
  const prices = (it.prices || []).filter((p) => Number(p.price) > 0);
  return (
    <View style={st.item}>
      <View style={[st.ring, (off || later) && { opacity: 0.55 }]}><Photo uri={it.image} style={st.pic} round noel="top" /></View>
      <View style={{ flex: 1 }}>
        <View style={{ paddingTop: S.m, paddingRight: 44 }}>
          <Text style={T.head}>{it.name}</Text>
          {it.badge ? <View style={{ marginTop: S.xs }}><Tag text={it.badge} /></View> : null}
        </View>
        <View style={{ paddingRight: S.m, paddingBottom: S.m, paddingTop: 2 }}>
          {it.desc ? <Small numberOfLines={2}>{it.desc}</Small> : null}
          {(it.tags || []).length ? <Small>{it.tags.map((t) => MARK[t]).filter(Boolean).join(' · ')}</Small> : null}
          {off ? <Text style={st.off}>{offText(it)}</Text> : later ? <Text style={st.off}>{hoursText(hrs)}</Text> : null}
          <View style={st.prices}>
            {prices.map((p) => (
              <Pressable key={p.label || 'one'} disabled={off} onPress={() => (p.whole ? onCake(it.id) : onPick(it, g.id, p))}
                style={({ pressed }) => [st.price, prices.length > 1 && st.half, p.whole && st.whole, off && { opacity: 0.45 }, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityState={{ disabled: off }}
                accessibilityLabel={`${p.whole ? 'Pre-order' : 'Add'} ${it.name} ${p.label || ''} ${rs(p.price)}`}>
                <View style={{ flexShrink: 1 }}>
                  {p.label || p.whole ? <Text style={[st.size, p.whole && { color: '#F7EEDB' }]}>{p.whole ? `Pre-order${p.label ? ` ${p.label}` : ''}` : p.label}</Text> : null}
                  <Text style={[T.price, { lineHeight: 20 }, p.whole && { color: '#fff' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{rs(p.price)}</Text>
                </View>
                {off ? null : <Icon name={p.whole ? 'cake' : 'plus'} color={p.whole ? '#fff' : C.goldDark} />}
              </Pressable>
            ))}
          </View>
        </View>
        <Pressable onPress={() => onFav(it.id)} style={st.heart} accessibilityRole="button" accessibilityState={{ selected: fav }} accessibilityLabel={`${fav ? 'Remove from' : 'Add to'} favourites: ${it.name}`}>
          <Icon name={fav ? 'heart-fill' : 'heart'} color={fav ? '#B23B42' : C.muted} />
        </Pressable>
      </View>
    </View>
  );
});

// Choose the size, extras and how many, then add to the order.
export function ItemSheet({ pick, onClose, onAdded }) {
  const { content: c, addToCart } = useApp();
  // The parent gives this sheet a new key for every item, so these start fresh each time.
  const [label, setLabel] = useState(pick && pick.price ? pick.price.label || '' : null);
  const [extras, setExtras] = useState([]);
  const [qty, setQty] = useState(1);
  if (!pick) return null;
  const it = pick.item;
  const prices = (it.prices || []).filter((p) => Number(p.price) > 0 && !p.whole);
  const price = prices.find((p) => (p.label || '') === (label === null ? (prices[0] || {}).label || '' : label)) || prices[0];
  const opts = extrasFor(c, pick.groupId, it.name, price ? price.label || '' : '');
  const chosen = extras.filter((id) => opts.some((o) => o.id === id)); // a size change can drop an extra that no longer fits
  const extraCost = opts.filter((o) => chosen.includes(o.id)).reduce((s, o) => s + (Number(o.price) || 0), 0);
  const unit = (price ? Number(price.price) : 0) + extraCost;
  const add = () => {
    addToCart({ itemId: it.id, label: price.label || '', name: it.name, image: it.image, price: unit, extras: chosen, extraNames: opts.filter((o) => chosen.includes(o.id)).map((o) => o.name), qty, whole: false });
    onAdded(`${qty} × ${it.name} added`);
  };
  return (
    <Sheet open={Boolean(pick)} onClose={onClose} title={it.name}
      footer={<Button title={`Add to order · ${rs(unit * qty)}`} onPress={add} disabled={!price || it.available === false} />}>
      <Photo uri={it.image} style={{ width: '100%', height: 190, borderRadius: R.m, marginBottom: S.m }} />
      {it.available === false ? <Text style={[st.off, { marginBottom: S.s }]}>{offText(it)}</Text> : null}
      {it.desc ? <Body style={{ marginBottom: S.m }}>{it.desc}</Body> : null}
      {prices.length > 1 ? (
        <>
          <Text style={st.h}>Size</Text>
          <View style={st.wrap}>{prices.map((p) => <Chip key={p.label} text={p.label || 'Regular'} sub={`${p.note ? p.note + ' · ' : ''}${rs(p.price)}`} on={price === p} onPress={() => setLabel(p.label || '')} />)}</View>
        </>
      ) : null}
      {opts.length ? (
        <>
          <Text style={st.h}>{(c.extras || {}).title || 'Make it yours'}</Text>
          <View style={st.wrap}>
            {opts.map((o) => {
              const on = chosen.includes(o.id);
              return <Chip key={o.id} text={o.name} sub={Number(o.price) > 0 ? `+ ${rs(o.price)}` : null} on={on} onPress={() => setExtras((x) => (on ? x.filter((y) => y !== o.id) : [...chosen, o.id]))} />;
            })}
          </View>
        </>
      ) : null}
      <Text style={st.h}>How many</Text>
      <Stepper n={qty} min={1} onLess={() => setQty((n) => Math.max(1, n - 1))} onMore={() => setQty((n) => Math.min(50, n + 1))} />
    </Sheet>
  );
}

const st = StyleSheet.create({
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: S.s, minHeight: 44, borderWidth: 1, borderColor: '#D9CCB4', backgroundColor: '#fff', borderRadius: R.s, paddingLeft: S.m },
  searchBox: { flex: 1, minWidth: 0, minHeight: 44, paddingVertical: 0, fontSize: 15, color: C.ink },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  group: { ...T.section, marginTop: S.s, marginBottom: S.m },
  item: { flexDirection: 'row', backgroundColor: C.card, borderRadius: R.l, borderWidth: 1, borderColor: C.line, marginBottom: S.m },
  // The gold ring round the photo is the cafe's own look (the website's menu has it too).
  ring: { width: 72, height: 72, borderRadius: 36, padding: 2, backgroundColor: C.gold, margin: S.m },
  pic: { width: 68, height: 68 },
  heart: { position: 'absolute', top: 0, right: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  off: { color: C.bad, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  prices: { flexDirection: 'row', flexWrap: 'wrap', gap: S.s, marginTop: S.s },
  price: { flexGrow: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.xs, borderWidth: 1, borderColor: '#D9C79B', borderRadius: R.s, paddingLeft: 10, paddingRight: S.s, paddingVertical: 5 },
  half: { flexBasis: '45%' },
  size: { color: C.muted, fontSize: 12, lineHeight: 16 },
  whole: { backgroundColor: C.goldDark, borderColor: C.goldDark },
  h: { ...T.label, marginTop: S.l, marginBottom: S.s },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: S.s },
});
