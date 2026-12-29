import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, Image, Linking, RefreshControl, StyleSheet } from 'react-native';
import { useFrame } from './frame';
import { Pressable } from './press';
import { C, SERIF, S, R, T, NUM } from './theme';
import { useApp } from './store';
import { eventSlides, openState, menuGroups, extrasFor, heroGreet, offText, schoolOn, jobsOn, rs } from './logic';
import { Photo, Button, Body, Small, Sheet, Note, Icon, Row, Rows, Tag } from './ui';
import { openPage } from './web';
import { wheelName, xmasLook } from './Xmas';
import { CafeSpinSheet, useWheel, wheelDiscountOn } from './Spin';

const LOGO = require('../assets/logo.png');

const Section = ({ children }) => <Text style={st_.section} accessibilityRole="header">{children}</Text>;

export default function Home({ go, openEvent, orderUsual, pickRef }) {
  const { content: c, refresh } = useApp();
  const [busy, setBusy] = useState(false);
  const st = openState(c);
  const b = c.brand || {};
  const h = c.hero || {};
  const greet = heroGreet(c);
  const reload = async () => { setBusy(true); await refresh(); setBusy(false); };

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 140 }} refreshControl={<RefreshControl refreshing={busy} onRefresh={reload} colors={[C.gold]} />}>
      <View style={st_.head}>
        <Image source={LOGO} style={st_.logo} />
        <View style={{ flex: 1 }}>
          <Text style={st_.brand}>PICK ME CAFE</Text>
          <Text style={st_.tag}>{b.tagline || 'Coffee • Cakes • Icecream'}</Text>
        </View>
        <Tag text={st.open ? 'Open now' : 'Closed'} color={st.open ? C.ok : C.bad} soft={st.open ? C.okSoft : C.badSoft} />
      </View>

      {st.notice ? <View style={{ paddingHorizontal: 16 }}><Note kind="bad">{st.notice}{st.text ? `\n${st.text}` : ''}</Note></View> : null}

      <View style={st_.hero}>
        <Photo uri={h.image} style={StyleSheet.absoluteFill} />
        {/* The New Year greeting takes the top of the photo while it is on; the cafe's name steps back to one line. */}
        {greet ? (
          <View style={st_.greet} accessible accessibilityLabel={`${greet.line || ''} ${greet.big || ''}`.trim()} testID="hero-greet">
            {greet.line ? <Text style={st_.greetLine}>{greet.line}</Text> : null}
            {greet.big ? <Text style={st_.greetBig} numberOfLines={1} adjustsFontSizeToFit>{greet.big}</Text> : null}
          </View>
        ) : null}
        <View style={{ padding: S.l }}>
          {!greet ? <Text style={st_.heroScript}>{h.script || 'Welcome to'}</Text> : null}
          <Text style={[st_.heroTitle, greet && { fontSize: 20, lineHeight: 26 }]}>{h.title || 'Pick Me Cafe'}</Text>
          {h.tagline && !greet ? <Text style={st_.heroLine}>{h.tagline}</Text> : null}
        </View>
      </View>

      <View style={st_.actions}>
        <Action icon="coffee" text="See the menu" onPress={() => go('menu')} />
        <Action icon="cake" text="Order a cake" onPress={() => go('cake')} />
        <Action icon="calendar-days" text="Book a table" onPress={() => go('book')} last />
      </View>

      <CafeSpin go={go} />

      <Usual orderUsual={orderUsual} />

      <Events go={go} openEvent={openEvent} />

      <Favourites go={go} pickRef={pickRef} />

      <School />

      <View style={st_.block}>
        <Section>Visit us</Section>
        <Body>{b.address}</Body>
        <Small style={{ marginTop: S.xs }}>{b.hoursText}</Small>
        <View style={{ flexDirection: 'row', gap: S.s, marginTop: S.l }}>
          <Button kind="soft" title="Call" icon="phone" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${b.phone}`)} />
          <Button kind="soft" title="WhatsApp" icon="message-circle" style={{ flex: 1 }} onPress={() => Linking.openURL(`https://wa.me/${b.whatsapp || ''}`)} />
        </View>
        {(c.visit || {}).mapLink ? <Button kind="line" title="Open in Google Maps" icon="map-pin" style={{ marginTop: S.s }} onPress={() => Linking.openURL(c.visit.mapLink)} /> : null}
      </View>
    </ScrollView>
  );
}

// The wheel at the cafe (15 Dec 2026, rules "discount"): spin before paying and show the screen at the counter.
function CafeSpin({ go }) {
  const { device, content } = useApp();
  const [open, setOpen] = useState(false);
  const [w] = useWheel(device, open, true); // `true`: when the wheel was off a short while ago, the server is not asked again
  if (!wheelDiscountOn(w)) return null;
  return (
    <View>
      <Offer icon="ferris-wheel" title="Spin at the cafe" text={`${wheelName(content)}: every spin wins a discount.`}
        onPress={() => setOpen(true)} testID="cafe-spin-open" label="Spin at the cafe" festive={Boolean(xmasLook(content))} />
      <CafeSpinSheet open={open} onClose={() => setOpen(false)} go={go} />
    </View>
  );
}

// Version 16: "Order my usual" — the order this phone (or account) made most often, at today's prices, in one tap.
export function usualOrder(c, orders) {
  const groups = menuGroups(c);
  const find = (l) => { for (const g of groups) { const it = g.items.find((x) => (l.itemId ? x.id === l.itemId : x.name === l.name)); if (it) return { it, g }; } return null; };
  const tally = {};
  for (const o of orders) {
    if (o.kind === 'booking' || o.status === 'cancelled' || o.status === 'declined' || !Array.isArray(o.lines)) continue;
    const lines = o.lines.filter((l) => !l.whole && (l.itemId || l.name));
    if (!lines.length) continue;
    const sig = lines.map((l) => `${l.itemId || l.name}|${l.label || ''}|${(l.extraIds || []).slice().sort().join(',')}|${l.qty}`).sort().join(';');
    tally[sig] = tally[sig] || { n: 0, lines, at: o.createdAt };
    tally[sig].n += 1;
  }
  const best = Object.values(tally).sort((a, b) => b.n - a.n || String(b.at).localeCompare(String(a.at)))[0];
  if (!best) return null;
  const out = [];
  for (const l of best.lines) {
    const f = find(l);
    if (!f || f.it.available === false) continue;
    const p = (f.it.prices || []).find((x) => (x.label || '') === (l.label || '') && !x.whole && Number(x.price) > 0);
    if (!p) continue;
    const opts = extrasFor(c, f.g.id, f.it.name, p.label || '');
    const ids = (l.extraIds || []).filter((id) => opts.some((o) => o.id === id));
    const extra = opts.filter((o) => ids.includes(o.id)).reduce((s, o) => s + (Number(o.price) || 0), 0);
    out.push({ itemId: f.it.id, label: p.label || '', name: f.it.name, image: f.it.image, price: Number(p.price) + extra, extras: ids, extraNames: opts.filter((o) => ids.includes(o.id)).map((o) => o.name), qty: l.qty || 1, whole: false });
  }
  return out.length ? { lines: out, times: best.n } : null;
}
function Usual({ orderUsual }) {
  const { content: c, orders } = useApp();
  const u = React.useMemo(() => usualOrder(c, orders), [c, orders]);
  if (!u || !orderUsual) return null;
  const total = u.lines.reduce((s, l) => s + l.price * l.qty, 0);
  const text = u.lines.map((l) => `${l.qty > 1 ? `${l.qty} × ` : ''}${l.name}${l.label ? ` (${l.label})` : ''}`).join(', ');
  return (
    <Offer icon="rotate-ccw" title="Order my usual" text={text} price={rs(total)} onPress={() => orderUsual(u.lines)} label={`Order my usual: ${text}, ${rs(total)}`} />
  );
}

// One thing to do now: an icon, what it is, and the price or an arrow.
function Offer({ icon, title, text, price, onPress, label, testID, festive }) {
  return (
    <Pressable onPress={onPress} testID={testID} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [st_.offer, festive && { borderColor: C.gold }, pressed && { backgroundColor: C.goldSoft }]}>
      <Icon name={icon} color={festive ? '#7E1219' : C.goldDark} />
      <View style={{ flex: 1 }}>
        <Text style={T.head}>{title}</Text>
        <Small numberOfLines={2}>{text}</Small>
      </View>
      {price ? <Text style={T.price}>{price}</Text> : <Icon name="chevron-right" color={C.muted} />}
    </Pressable>
  );
}

// The three ways to start: one strip, split by hairlines (not three boxes).
const Action = ({ icon, text, onPress, last }) => (
  <Pressable onPress={onPress} style={({ pressed }) => [st_.action, last && { borderRightWidth: 0 }, pressed && { backgroundColor: C.goldSoft }]} accessibilityRole="button" accessibilityLabel={text}>
    <Icon name={icon} color={C.goldDark} />
    <Text style={st_.actionText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{text}</Text>
  </Pressable>
);

// Barista School and Work at Pick Me: the website's own pages, opened inside the app. The job form is on the school page.
function School() {
  const { content: c } = useApp();
  if (!schoolOn(c)) return null;
  const k = c.school || {};
  const j = c.jobs || {};
  return (
    <View style={st_.block}>
      <Section>Learn and work with us</Section>
      <Rows>
        <Row icon="graduation-cap" title={k.title || 'Barista School'} sub="Barista, mocktail and waiter classes, with a certificate" onPress={() => openPage('/school')} testID="home-school" />
        {jobsOn(c) ? <Row icon="briefcase-business" title={j.title || 'Work at Pick Me'} sub={j.hiring === false ? 'Leave your name for later' : 'Tell us about yourself'} onPress={() => openPage('/school')} testID="home-jobs" /> : null}
      </Rows>
    </View>
  );
}

// "Happening at Pick Me": every photo of every event that is on, one slide each.
// It moves on its own; a finger held on it pauses it; a quick tap opens the event.
function Events({ openEvent }) {
  const { content: c } = useApp();
  const { width } = useFrame();
  const slides = eventSlides(c);
  const [i, setI] = useState(0);
  const ref = useRef(null);
  const held = useRef(false);
  const secs = Math.max(2, Number((c.events || {}).seconds) || 5);
  const w = width - 32;

  useEffect(() => {
    if (slides.length < 2) return undefined;
    const t = setInterval(() => {
      if (held.current) return;
      setI((n) => {
        const next = (n + 1) % slides.length;
        if (ref.current) ref.current.scrollTo({ x: next * w, animated: true });
        return next;
      });
    }, secs * 1000);
    return () => clearInterval(t);
  }, [slides.length, secs, w]);

  if (!slides.length || (c.sections || []).some((x) => x.id === 'events' && x.show === false)) return null;
  return (
    <View style={{ marginTop: S.xxl }}>
      <View style={{ paddingHorizontal: S.l }}><Section>{(c.events || {}).title || 'Happening at Pick Me'}</Section></View>
      <ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: 16 }}
        onScrollBeginDrag={() => { held.current = true; }}
        onMomentumScrollEnd={(e) => { setI(Math.round(e.nativeEvent.contentOffset.x / w)); held.current = false; }}
        onTouchStart={() => { held.current = true; }}
        onTouchEnd={() => { held.current = false; }}
      >
        {slides.map((sl) => (
          <Pressable key={sl.key} onPress={() => openEvent(sl.e)} style={[st_.slide, { width: w }]} accessibilityRole="button" accessibilityLabel={sl.heading}>
            <Photo uri={sl.image} style={st_.slidePic} noel />
            <View style={st_.slideText}>
              <Small>{sl.e.tag ? `${sl.e.tag} · ` : ''}{sl.left} day{sl.left === 1 ? '' : 's'} left</Small>
              <Text style={st_.slideHead}>{sl.heading}</Text>
              {sl.text ? <Text style={[st_.slideBody]} numberOfLines={3}>{sl.text}</Text> : null}
              <View style={st_.slideLink}><Text style={st_.slideLinkText}>{sl.e.button || 'See the specials'}</Text><Icon name="arrow-right" color={C.goldDark} /></View>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      {slides.length > 1 ? (
        <View style={st_.dots}>
          {slides.map((sl, n) => <View key={sl.key} style={[st_.dot, n === i && st_.dotOn]} />)}
        </View>
      ) : null}
    </View>
  );
}

// A few dishes to start with: the house favourites on the website, or the first items of the menu.
function Favourites({ go, pickRef }) {
  const { content: c } = useApp();
  const groups = menuGroups(c).filter((g) => !g.special);
  const picks = [];
  for (const g of groups) {
    const it = g.items.find((x) => x.badge && x.available !== false) || g.items.find((x) => x.available !== false && x.image);
    if (it) picks.push(it);
    if (picks.length >= 6) break;
  }
  if (!picks.length) return null;
  return (
    <View style={{ marginTop: S.xxl }}>
      <View style={{ paddingHorizontal: S.l }}><Section>Guest favourites</Section></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
        {picks.map((it) => {
          const p = (it.prices || []).find((x) => Number(x.price) > 0);
          return (
            <Pressable key={it.id} onPress={() => { if (!(pickRef && pickRef.current && pickRef.current(it.id))) go('menu'); }} style={({ pressed }) => [st_.fav, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`${it.name}${p ? `, ${rs(p.price)}` : ''}`}>
              <Photo uri={it.image} style={st_.favPic} />
              <Text style={st_.favName} numberOfLines={2}>{it.name}</Text>
              {p ? <Text style={st_.favPrice}>{rs(p.price)}</Text> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

// The event's own page: its message, photos and special items to order.
export function EventSheet({ event, onClose, onAdd }) {
  const { content: c } = useApp();
  if (!event) return null;
  const items = (event.menu || []).filter((it) => !it.hidden);
  const photos = (event.photos || []).filter((p) => p && p.image);
  return (
    <Sheet open={Boolean(event)} onClose={onClose} title={event.title}>
      {event.tag ? <View style={{ marginBottom: S.s }}><Tag text={event.tag} /></View> : null}
      {event.text ? <Body style={{ marginBottom: 12 }}>{event.text}</Body> : null}
      {event.message ? <Note>{event.message}</Note> : null}
      {photos.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 10, paddingBottom: 6, paddingHorizontal: 20 }}>
          {photos.map((p, n) => (
            <View key={n} style={{ width: 230 }}>
              <Photo uri={p.image} style={{ width: 230, height: 160, borderRadius: R.m }} />
              {p.caption ? <Text style={[T.head, { marginTop: S.s }]}>{p.caption}</Text> : null}
              {p.text ? <Small>{p.text}</Small> : null}
            </View>
          ))}
        </ScrollView>
      ) : null}
      {items.length ? (
        <View style={{ marginTop: 16 }}>
          <Section>{event.menuTitle || 'Specials'}</Section>
          {items.map((it) => (
            <View key={it.id} style={st_.evItem}>
              <Photo uri={it.image} style={{ width: 56, height: 56 }} round />
              <View style={{ flex: 1, marginHorizontal: 12 }}>
                <Text style={T.head}>{it.name}</Text>
                {it.desc ? <Small>{it.desc}</Small> : null}
                {it.available === false ? <Small style={{ color: C.bad }}>{offText(it)}</Small> : null}
              </View>
              <View style={{ gap: 6 }}>
                {(it.prices || []).filter((p) => Number(p.price) > 0).map((p) => (
                  <Pressable key={p.label} disabled={it.available === false} onPress={() => onAdd(it, 'event-' + event.id, p)} style={[st_.priceBtn, it.available === false && { opacity: 0.4 }]} accessibilityRole="button" accessibilityState={{ disabled: it.available === false }} accessibilityLabel={`Add ${it.name} ${p.label || ''} ${rs(p.price)}`}>
                    <Text style={st_.priceText}>{p.label ? `${p.label}  ` : ''}{rs(p.price)}</Text>
                    {it.available === false ? null : <Icon name="plus" color="#fff" />}
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </View>
      ) : null}
      {!items.length && !photos.length && !event.message ? <Small>{(c.brand || {}).hoursText}</Small> : null}
    </Sheet>
  );
}

const glyphShade = { textShadowColor: 'rgba(0,0,0,0.75)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 10 }; // no shade on the photo itself (owner, 29 Nov 2026)
const st_ = StyleSheet.create({
  section: { ...T.section, marginBottom: S.m },
  block: { paddingHorizontal: S.l, marginTop: S.xxl },
  head: { flexDirection: 'row', alignItems: 'center', gap: S.m, paddingHorizontal: S.l, paddingTop: S.s, paddingBottom: S.m },
  logo: { width: 44, height: 44, resizeMode: 'contain' },
  brand: { fontFamily: SERIF, fontSize: 20, lineHeight: 25, letterSpacing: 2, color: C.brown },
  tag: T.small,
  hero: { marginHorizontal: S.l, height: 224, borderRadius: R.l, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: C.goldSoft },
  heroScript: { ...glyphShade, fontFamily: SERIF, fontStyle: 'italic', color: '#F3E6C6', fontSize: 17, lineHeight: 23 },
  heroTitle: { ...glyphShade, fontFamily: SERIF, color: '#fff', fontSize: 32, lineHeight: 39 },
  heroLine: { ...glyphShade, color: '#F7EEDB', fontSize: 15, lineHeight: 21, marginTop: S.xs },
  greet: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: S.l, paddingHorizontal: S.l },
  greetLine: { ...glyphShade, fontFamily: SERIF, fontStyle: 'italic', color: '#F3E6C6', fontSize: 24, lineHeight: 31, textAlign: 'center' },
  greetBig: { ...glyphShade, fontFamily: SERIF, color: '#fff', fontSize: 64, lineHeight: 72, letterSpacing: 2, textAlign: 'center' },
  actions: { flexDirection: 'row', marginHorizontal: S.l, marginTop: S.m, backgroundColor: C.card, borderRadius: R.l, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  action: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 76, paddingHorizontal: S.xs, gap: S.s, borderRightWidth: 1, borderRightColor: C.line },
  actionText: { color: C.brown, fontSize: 14, lineHeight: 19, fontWeight: '500' },
  offer: { flexDirection: 'row', alignItems: 'center', gap: S.l, marginHorizontal: S.l, marginTop: S.m, minHeight: 72, paddingVertical: S.m, paddingHorizontal: S.l, borderRadius: R.l, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  slide: { backgroundColor: C.card, borderRadius: R.l, overflow: 'hidden', borderWidth: 1, borderColor: C.line },
  slidePic: { width: '100%', height: 200 },
  slideText: { padding: S.l },
  slideHead: { fontFamily: SERIF, color: C.brown, fontSize: 20, lineHeight: 26, marginTop: 2 },
  slideBody: { ...T.body, marginTop: S.xs },
  slideLink: { flexDirection: 'row', alignItems: 'center', gap: S.s, marginTop: S.m },
  slideLinkText: { color: C.goldDark, fontWeight: '600', fontSize: 15 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: S.m },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D3C5A8' },
  dotOn: { backgroundColor: C.goldDark, width: 18 },
  // Two lines are kept for every name, so the prices stand on one line across the row.
  fav: { width: 140 },
  favPic: { width: 140, height: 140, borderRadius: R.m },
  favName: { color: C.brown, fontSize: 15, lineHeight: 20, height: 40, fontWeight: '500', marginTop: S.s },
  favPrice: { ...T.price, color: C.muted, fontWeight: '400', marginTop: 2 },
  evItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: S.m, borderBottomWidth: 1, borderBottomColor: C.line },
  priceBtn: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.s, backgroundColor: C.goldDark, borderRadius: R.s, paddingHorizontal: S.m },
  priceText: { color: '#fff', fontSize: 14, fontWeight: '600', ...NUM },
});
