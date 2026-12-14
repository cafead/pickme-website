import React, { memo, useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, TextInput, StyleSheet, RefreshControl, Platform } from 'react-native';
import { useFrame } from './frame';
import { Pressable } from './press';
import { C, SERIF } from './theme';
import { useApp } from './store';
import { menuGroups, hoursOf, servedNow, hoursText, extrasFor, rs } from './logic';
import { Photo, Script, Title, Small, Body, Sheet, Button, Chip } from './ui';

// Version 16: the pages are a native pager on phones (smooth, follows the finger); the web preview keeps a paging list.
const PagerView = Platform.OS === 'web' ? null : require('react-native-pager-view').default; // eslint-disable-line global-require

const MARK = { veg: 'Veg', nonveg: 'Non-veg', eggless: 'Eggless', sugarfree: 'Sugar-free', nuts: 'Nuts', spicy: 'Spicy' };

// One page per menu group, swiped sideways; the group chip follows the finger (it changes once the next page is half in
// view). Pages are drawn when they are next to the one in view, and kept once seen, so a swipe never waits.
// While searching, every match shows on one list. "♥ Favourites" comes first when the guest has hearted something.
export default function Menu({ go, pickItem }) {
  const { content: c, refresh, favourites, toggleFav } = useApp();
  const base = useMemo(() => menuGroups(c), [c]);
  const groups = useMemo(() => {
    if (!favourites || !favourites.length) return base;
    const all = base.flatMap((g) => g.items.map((it) => ({ it, g })));
    const items = favourites.map((id) => all.find((x) => x.it.id === id)).filter(Boolean);
    return items.length ? [{ id: 'favs', name: '♥ Favourites', items: items.map((x) => x.it), from: Object.fromEntries(items.map((x) => [x.it.id, x.g])) }, ...base] : base;
  }, [base, favourites]);
  const { width } = useFrame();
  const [q, setQ] = useState('');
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
    ? base.map((g) => ({ ...g, items: g.items.filter((it) => `${it.name} ${it.desc || ''}`.toLowerCase().includes(term)) })).filter((g) => g.items.length)
    : [];
  const onPick = useCallback((it, gid, p) => pickItem(it, gid, p), [pickItem]);
  const onCake = useCallback((id) => go('cake', id), [go]);
  const favSet = useMemo(() => new Set(favourites || []), [favourites]);
  const pull = <RefreshControl refreshing={busy} onRefresh={async () => { setBusy(true); await refresh(); setBusy(false); }} colors={[C.gold]} />;
  const groupView = (g) => (
    <View key={g.id}>
      {term ? <Text style={st.group}>{g.special ? '✦ ' : ''}{g.name}</Text> : null}
      {g.note ? <Small style={{ marginBottom: 8 }}>{g.note}</Small> : null}
      {g.items.map((it) => { const og = (g.from && g.from[it.id]) || g; return <Item key={it.id} it={it} g={og} fav={favSet.has(it.id)} onFav={toggleFav} onPick={onPick} onCake={onCake} />; })}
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
      <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
        <Script>{(c.menu || {}).script || 'Freshly made'}</Script>
        <Title>{(c.menu || {}).title || 'Our Menu'}</Title>
        <TextInput value={q} onChangeText={setQ} placeholder="Search the menu (latte, cheesecake…)" placeholderTextColor="#B3A593" style={st.search} testID="menu-search" />
      </View>
      {term ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 150 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          {found.map(groupView)}
          {!found.length ? <Body style={{ marginTop: 30, textAlign: 'center' }}>Nothing matches “{q}”.</Body> : null}
        </ScrollView>
      ) : (
        <>
          <ScrollView ref={bar} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 10 }}
            onLayout={(e) => { barW.current = e.nativeEvent.layout.width; }}>
            {groups.map((g, i) => (
              <View key={g.id} onLayout={(e) => { const l = e.nativeEvent.layout; chipAt.current[g.id] = { x: l.x, w: l.width }; }}>
                <Chip text={(g.special ? '✦ ' : '') + g.name} on={at === i} onPress={() => choose(i)} />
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
    <View style={[st.item, (off || later) && { opacity: 0.6 }]}>
      <View style={st.ring}><Photo uri={it.image} style={st.pic} round noel="top" /></View>
      <Pressable onPress={() => onFav(it.id)} style={st.heart} hitSlop={8} accessibilityRole="button" accessibilityState={{ selected: fav }} accessibilityLabel={`${fav ? 'Remove from' : 'Add to'} favourites: ${it.name}`}>
        <Text style={[st.heartText, fav && { color: '#C4434B' }]}>{fav ? '♥' : '♡'}</Text>
      </Pressable>
      <View style={{ flex: 1, paddingVertical: 10, paddingRight: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <Text style={st.name}>{it.name}</Text>
          {it.badge ? <Text style={st.badge}>{it.badge}</Text> : null}
        </View>
        {it.desc ? <Text style={st.desc} numberOfLines={2}>{it.desc}</Text> : null}
        {(it.tags || []).length ? <Text style={st.marks}>{it.tags.map((t) => MARK[t]).filter(Boolean).join(' · ')}</Text> : null}
        {off ? <Text style={st.off}>Not available today</Text> : later ? <Text style={st.off}>{hoursText(hrs)}</Text> : null}
        <View style={st.prices}>
          {prices.map((p) => (
            <Pressable key={p.label || 'one'} disabled={off} onPress={() => (p.whole ? onCake(it.id) : onPick(it, g.id, p))}
              style={({ pressed }) => [st.price, p.whole && st.whole, pressed && { opacity: 0.8 }]} accessibilityRole="button"
              accessibilityLabel={`${p.whole ? 'Pre-order' : 'Add'} ${it.name} ${p.label || ''} ${rs(p.price)}`}>
              <Text style={[st.priceText, p.whole && { color: '#fff' }]}>{p.label ? `${p.label} ` : ''}{rs(p.price)}{p.whole ? '  🛒' : '  +'}</Text>
            </Pressable>
          ))}
        </View>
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
      footer={<Button title={`Add to order · ${rs(unit * qty)}`} onPress={add} disabled={!price} />}>
      <Photo uri={it.image} style={{ width: '100%', height: 190, borderRadius: 20, marginBottom: 12 }} />
      {it.desc ? <Body style={{ marginBottom: 12 }}>{it.desc}</Body> : null}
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
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Chip text="−" onPress={() => setQty((n) => Math.max(1, n - 1))} style={{ width: 52 }} />
        <Text style={{ fontSize: 20, color: C.brown, minWidth: 28, textAlign: 'center' }}>{qty}</Text>
        <Chip text="+" onPress={() => setQty((n) => Math.min(50, n + 1))} style={{ width: 52 }} />
      </View>
    </Sheet>
  );
}

const st = StyleSheet.create({
  search: { borderWidth: 1, borderColor: C.line, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 18, paddingVertical: 11, fontSize: 15, color: C.ink, marginTop: 10, marginBottom: 12 },
  group: { fontFamily: SERIF, color: C.brown, fontSize: 21, marginBottom: 8 },
  item: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 60, borderWidth: 1, borderColor: C.line, marginBottom: 10, minHeight: 104 },
  ring: { width: 104, height: 104, borderRadius: 52, padding: 3, backgroundColor: C.gold, marginRight: 12 },
  pic: { width: 98, height: 98 },
  name: { color: C.brown, fontSize: 16, fontWeight: '600', flexShrink: 1 },
  badge: { fontSize: 10, color: C.goldDark, borderWidth: 1, borderColor: C.gold, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1, textTransform: 'uppercase', letterSpacing: 0.8 },
  desc: { color: C.muted, fontSize: 13, marginTop: 2 },
  marks: { color: C.ok, fontSize: 11, marginTop: 3 },
  off: { color: C.bad, fontSize: 12, marginTop: 3 },
  prices: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  price: { borderWidth: 1, borderColor: C.gold, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  whole: { backgroundColor: C.gold },
  priceText: { color: C.goldDark, fontSize: 13, fontWeight: '600' },
  h: { color: C.muted, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', marginTop: 14, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  heart: { position: 'absolute', left: 74, bottom: 2, width: 30, height: 30, borderRadius: 15, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  heartText: { fontSize: 16, color: C.muted, marginTop: -1 },
});
