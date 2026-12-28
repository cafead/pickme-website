// The first page customers see: the photo, what is on, the wheel, their usual, what the cafe is known for.
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Btn, Card, Grid, IconBtn, Icons as I, Pill, Press, Row, Txt, act } from '../../ui';
import { R, S, SERIF, useC } from '../../core/theme';
import { call, openUrl, whatsapp } from '../../core/out';
import { lines as itemsText, rs } from '../../core/format';
import { eventSlides, lineSum, live, menuGroups, openState, usualOrder } from './logic';
import { addToCart, useShop } from './store';
import { Head, Notice, menu, site, useStage } from './Stage';
import { Photo, Strip } from './parts';
import { useWheel } from './wheel';

export default function Home({ c, push, setTab }) {
  const s = useShop();
  const open = openState(c);
  const wheel = useWheel();
  const usual = usualOrder(c, s.orders);
  const shows = (id) => !(c.sections || []).some((x) => x.id === id && x.show === false);
  return (
    <>
      {open.notice ? <Notice tone="bad" title={open.notice} text={open.text} /> : null}
      <Hero c={c} open={open} setTab={setTab} push={push} />
      {wheel && wheel.on && wheel.rules === 'discount' ? <Card pad={S.md}><Row last icon={I.Gift} title="Spin at the cafe" sub="Santa's magical wheel: every spin wins a discount on the bill. Spin before you pay." onPress={() => push('spin')} testID="cafe-spin" /></Card> : null}
      {usual ? <Card pad={S.md}><Row last icon={I.RefreshCw} title="Order my usual" sub={itemsText(usual)} value={rs(lineSum(usual))} onPress={() => { usual.forEach(addToCart); push('checkout'); }} testID="usual" /></Card> : null}
      {shows('events') ? <Events c={c} push={push} /> : null}
      <Favourites c={c} push={push} />
      {shows('highlights') ? <Known c={c} setTab={setTab} /> : null}
      <Visit c={c} />
    </>
  );
}

function Hero({ c, open, setTab, push }) {
  const { w, phone } = useStage();
  const C = useC();
  const h = c.hero || {}; const b = c.brand || {}; const k = h.card || {};
  return (
    <View style={{ gap: S.md }}>
      <Photo uri={h.image} px={1280} style={{ width: '100%', height: phone ? 230 : Math.min(400, w * 0.42), alignItems: 'stretch', justifyContent: 'flex-end' }}>
        <LinearGradient colors={['transparent', 'rgba(20,14,8,0.72)']} style={{ padding: phone ? S.lg : S.xl, paddingTop: S.xxxl, gap: S.xs }}>
          {h.script ? <Txt t="body" c="#F3E6C6">{h.script}</Txt> : null}
          <Txt t="title" c="#FFFFFF" style={{ fontFamily: SERIF }}>{h.title || b.name}</Txt>
          {h.line ? <Txt t="strong" c="#FFFFFF">{h.line}</Txt> : null}
          {h.tagline ? <Txt t="small" c="#F7EEDB">{h.tagline}</Txt> : null}
        </LinearGradient>
      </Photo>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, flexWrap: 'wrap' }}>
        <View><Pill tone={open.open ? 'ok' : 'bad'} icon={I.Clock} text={open.open ? 'Open now' : 'Closed now'} /></View>
        <Txt t="small" c="soft" style={{ flexGrow: 1, flexShrink: 1 }}>{b.hoursText}</Txt>
        {site('hero', 'the top photo and its words')}
      </View>
      <Grid min={phone ? 100 : 200} gap={S.md}>
        <Way icon={I.Utensils} title="Menu" onPress={() => setTab('menu')} />
        <Way icon={I.Cake} title="Order a cake" onPress={() => setTab('cakes')} />
        <Way icon={I.CalendarDays} title="Book a table" onPress={() => push('book')} />
      </Grid>
      {k.show !== false && k.title ? <Card pad={S.md} onPress={() => setTab('cakes')} label={k.title} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}><Photo uri={k.image} px={160} style={{ width: 72, height: 72 }} /><View style={{ flex: 1 }}><Txt t="tiny" c="goldText">{k.label}</Txt><Txt t="strong">{k.title}</Txt><Txt t="small" c="soft">{k.text}</Txt></View><I.ChevronRight size={18} color={C.faint} /></Card> : null}
    </View>
  );
}
function Way({ icon: Icon, title, onPress }) {
  const C = useC();
  return <Card onPress={onPress} label={title} pad={S.md} style={{ alignItems: 'center', gap: S.sm, minHeight: 88, justifyContent: 'center' }}><Icon size={24} color={C.goldText} strokeWidth={1.7} /><Txt t="small" center style={{ fontWeight: '600' }}>{title}</Txt></Card>;
}

// Every photo of every event that is on, one after another. A finger on it holds it still.
function Events({ c, push }) {
  const { w, phone } = useStage();
  const C = useC();
  const slides = eventSlides(c);
  const [i, setI] = useState(0);
  const strip = useRef(null); const held = useRef(false);
  const sec = Math.max(2, Number((c.events || {}).seconds) || 5);
  const show = (n) => { const k = (n + slides.length) % slides.length; setI(k); if (strip.current) strip.current.scrollTo({ x: k * w, animated: true }); };
  useEffect(() => {
    if (slides.length < 2) return undefined;
    const t = setInterval(() => { if (!held.current) show(i + 1); }, sec * 1000);
    return () => clearInterval(t);
  }, [i, slides.length, sec, w]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!slides.length) return null;
  return (
    <View style={{ gap: S.md }}>
      <Head script={(c.events || {}).script} title={(c.events || {}).title || 'Happening at Pick Me'} change={site('events', 'the events')} />
      <ScrollView ref={strip} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onTouchStart={() => { held.current = true; }} onTouchEnd={() => { held.current = false; }} onMomentumScrollEnd={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / w))}>
        {slides.map((x) => (
          <Press key={x.key} still onPress={() => push('event', { id: x.e.id })} label={`${x.heading}, ${x.left} days left`} style={{ width: w, flexDirection: phone ? 'column' : 'row', backgroundColor: C.card, borderRadius: R.lg, overflow: 'hidden' }}>
            <Photo uri={x.image} px={960} style={{ width: phone ? w : w * 0.55, height: phone ? 190 : 280, borderRadius: 0 }} />
            <View style={{ flex: phone ? undefined : 1, padding: S.lg, gap: S.sm, justifyContent: 'center' }}>
              <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}>{x.e.tag ? <Pill tone="gold" text={x.e.tag} /> : null}<Pill text={x.left === 1 ? 'Last day' : `${x.left} days left`} /></View>
              <Txt t="figure">{x.heading}</Txt>
              {x.text ? <Txt t="small" c="soft" numberOfLines={4}>{x.text}</Txt> : null}
              <Txt t="strong" c="goldText">{x.e.button || 'See the specials'}</Txt>
            </View>
          </Press>
        ))}
      </ScrollView>
      {slides.length > 1 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          <IconBtn icon={I.ChevronLeft} label="Slide before" onPress={() => show(i - 1)} />
          <Txt t="small" c="soft" style={{ fontVariant: ['tabular-nums'] }}>{i + 1} of {slides.length}</Txt>
          <IconBtn icon={I.ChevronRight} label="Next slide" onPress={() => show(i + 1)} />
        </View>
      ) : null}
    </View>
  );
}

function Favourites({ c, push }) {
  const picks = menuGroups(c).filter((g) => !g.special).map((g) => ({ g, it: g.items.find((x) => x.badge && live(x)) || g.items.find((x) => live(x) && x.image) })).filter((x) => x.it).slice(0, 6);
  if (!picks.length) return null;
  return (
    <View style={{ gap: S.md }}>
      <Head script="From our menu" title="Guest favourites" change={menu({}, 'the guest favourites (items with a badge)')} />
      <Strip>
        {picks.map(({ g, it }) => { const p = (it.prices || []).find((x) => Number(x.price) > 0); return (
          <Press key={it.id} onPress={() => push('item', { id: it.id, group: g.id })} label={`${it.name}${p ? `, ${rs(p.price)}` : ''}`} style={{ width: 132, gap: S.xs, alignItems: 'center' }}>
            <Photo uri={it.image} px={320} style={{ width: 120, height: 120, borderRadius: 60 }} />
            <Txt t="small" center numberOfLines={2} style={{ fontWeight: '600' }}>{it.name}</Txt>
            {p ? <Txt t="small" c="goldText">{rs(p.price)}</Txt> : null}
          </Press>); })}
      </Strip>
    </View>
  );
}

function Known({ c, setTab }) {
  const h = c.highlights || {};
  const from = (id) => { const all = menuGroups(c).filter((g) => g.id === id).flatMap((g) => g.items.filter(live)).flatMap((i) => (i.prices || []).map((p) => Number(p.price))).filter((n) => n > 0); return all.length ? `From ${rs(Math.min(...all))}` : ''; };
  if (!(h.cards || []).length) return null;
  return (
    <View style={{ gap: S.md }}>
      <Head script={h.script} title={h.title} change={site('highlights', 'the three things we are known for')} />
      <Grid min={240}>
        {h.cards.map((k) => (
          <Card key={k.title} pad={0} onPress={() => setTab('menu', k.category)} label={k.title} style={{ overflow: 'hidden' }}>
            <Photo uri={k.image} px={640} style={{ width: '100%', height: 150, borderRadius: 0 }} />
            <View style={{ padding: S.lg, gap: S.xs }}><Txt t="head">{k.title}</Txt><Txt t="small" c="soft">{k.text}</Txt><Txt t="small" c="goldText">{from(k.category)}</Txt></View>
          </Card>
        ))}
      </Grid>
    </View>
  );
}

export function Visit({ c }) {
  const b = c.brand || {}; const v = c.visit || {};
  return (
    <View style={{ gap: S.md }}>
      <Head script={v.script} title={v.title || 'Visit us'} change={site('visit', 'the address, hours and map')} />
      <Card>
        <Row icon={I.MapPin} title={b.address} />
        <Row icon={I.Clock} title={b.hoursText} />
        <Row icon={I.Phone} title={b.phone} last />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, paddingTop: S.md }}>
          <Btn icon={I.Phone} title="Call" onPress={() => act(() => call(b.phone))} />
          <Btn icon={I.MessageCircle} title="WhatsApp" onPress={() => act(() => whatsapp(b.whatsapp || b.phone, `Hello ${b.name}`))} />
          {v.mapLink ? <Btn icon={I.MapPin} title="Open in Google Maps" onPress={() => act(() => openUrl(v.mapLink))} /> : null}
        </View>
      </Card>
    </View>
  );
}
