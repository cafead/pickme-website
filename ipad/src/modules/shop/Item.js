// One thing on the menu: its photo, sizes, extras and how many, then into the basket. Also the page of an event.
import React, { useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Columns, Empty, Icons as I, Pill, Stepper, Txt, act, toast } from '../../ui';
import { S } from '../../core/theme';
import { rs } from '../../core/format';
import { tick } from '../../core/haptic';
import { activeEvents, extrasFor, findItem, hoursOf, hoursText, live, makeLine, menuGroups, pricesOf } from './logic';
import { addToCart, favsOf, toggleFav, useShop } from './store';
import { Change, Head, Notice, Page, menu, site } from './Stage';
import { Block, Heart, Options, Photo, Strip } from './parts';
import { TAGS } from './Menu';

export default function Item({ params, push, back }) {
  const s = useShop();
  const [label, setLabel] = useState(params.label);
  const [extras, setExtras] = useState([]);
  const [qty, setQty] = useState(1);
  const c = s.content;
  const hit = c && findItem(c, params.id);
  if (!hit) return <Page title="Menu" back={back} push={push}>{() => <Empty icon={I.Utensils} title="This is not on the menu now" action="Back to the menu" onAction={back} />}</Page>;
  const { it } = hit;
  const g = menuGroups(c).find((x) => x.id === params.group) || hit.g;
  const sizes = pricesOf(it);
  const whole = pricesOf(it, true);
  const price = sizes.find((p) => (p.label || '') === label) || sizes[0];
  const opts = price ? extrasFor(c, g.id, it.name, price.label || '') : [];
  const line = price && makeLine(c, it, g.id, price, extras, qty);
  const sold = (c.soldOut || []).includes(it.id);
  const off = !price || !live(it) || sold;
  const hours = hoursOf(it, g);
  return (
    <Page title={it.name} back={back} push={push} foot={
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <Stepper value={qty} min={1} max={50} onChange={(n) => { tick(); setQty(n); }} label={it.name} />
        <View style={{ flex: 1 }}><Btn kind="main" icon={I.ShoppingBasket} disabled={off} title={off ? 'Cannot be ordered today' : `Add to the basket, ${rs(line.price * qty)}`} onPress={() => { addToCart(line); toast(`${qty} × ${it.name} added`); back(); }} testID="add" /></View>
      </View>}>
      <Columns share={1} at={700}
        left={<Photo uri={it.image} px={960} style={{ width: '100%', aspectRatio: 4 / 3 }} />}
        right={<>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: S.sm }}>
            {it.badge ? <Pill tone="gold" text={it.badge} /> : null}
            {(it.tags || []).map((t) => (TAGS[t] ? <Pill key={t} tone={t === 'nonveg' || t === 'spicy' ? 'warn' : 'ok'} text={TAGS[t]} /> : null))}
            <View style={{ flex: 1 }} />
            <Heart on={favsOf(s).includes(it.id)} name={it.name} onPress={() => act(() => toggleFav(it.id))} />
            {menu({ item: it.id, group: g.id }, it.name)}
          </View>
          {it.desc ? <Txt c="soft">{it.desc}</Txt> : null}
          {sold || !live(it) ? <Notice tone="bad" text={sold ? 'Sold out today.' : 'Not available today.'} /> : hours ? <Notice tone="warn" text={`${hoursText(hours)}.`} /> : null}
          {sizes.length > 1 ? <Block label="Size"><Options list={sizes.map((p) => ({ id: p.label || '', title: p.label || 'Regular', sub: [p.note, rs(p.price)].filter(Boolean).join(', ') }))} value={price.label || ''} onChange={setLabel} /></Block> : price ? <Txt t="figure" c="goldText">{rs(price.price)}</Txt> : null}
          {opts.length ? <Block label={(c.extras || {}).title || 'Make it yours'} right={<Change to="menu" params={{ section: 'extras' }} what="the extras" />}><Options many list={opts.map((o) => ({ id: o.id, title: o.name, sub: Number(o.price) > 0 ? `+ ${rs(o.price)}` : 'Free' }))} value={line.extras} onChange={setExtras} /></Block> : null}
          {whole.length ? <Card><Block label="Also as a whole cake"><Txt t="small" c="soft">{whole.map((p) => `${p.label || 'Whole'} ${rs(p.price)}`).join(', ')}</Txt><Btn icon={I.Cake} title="Order the whole cake" onPress={() => push('cake', { id: it.id })} /></Block></Card> : null}
        </>} />
      <Upsell c={c} push={push} from={[g.id]} />
    </Page>
  );
}
// The website's "goes well with" pairs: a few things of the matching sections, not what is in the basket already.
export function Upsell({ c, push, from }) {
  const { cart } = useShop();
  const u = c.upsell || {};
  const groups = from || menuGroups(c).filter((g) => g.items.some((it) => cart.some((l) => l.itemId === it.id))).map((g) => g.id);
  const to = (u.pairs || []).filter((p) => groups.includes(p.from)).map((p) => p.to);
  const list = u.show === false ? [] : menuGroups(c).filter((g) => to.includes(g.id)).flatMap((g) => g.items.filter((it) => live(it) && pricesOf(it).length && !(c.soldOut || []).includes(it.id) && !cart.some((l) => l.itemId === it.id)).slice(0, 4).map((it) => ({ it, g }))).slice(0, 8);
  if (!list.length) return null;
  return (
    <View style={{ gap: S.md }}>
      <Head title={u.title || 'Goes well with it'} change={site('upsell', 'what goes well together')} />
      <Strip>{list.map((x) => <Card key={x.it.id} pad={S.md} onPress={() => push('item', { id: x.it.id, group: x.g.id })} label={x.it.name} style={{ width: 150, gap: S.xs, alignItems: 'center' }}><Photo uri={x.it.image} px={160} style={{ width: 80, height: 80, borderRadius: 40 }} /><Txt t="small" center numberOfLines={2}>{x.it.name}</Txt><Txt t="small" c="goldText">{rs((pricesOf(x.it)[0] || {}).price)}</Txt></Card>)}</Strip>
    </View>
  );
}

export function EventPage({ params, push, back }) {
  const { content: c } = useShop();
  const hit = c && activeEvents(c).find((x) => x.e.id === params.id);
  const e = hit && hit.e;
  const photos = e ? [...(e.photos || []).filter((p) => p && p.image), ...(!(e.photos || []).length && e.image ? [{ image: e.image }] : [])] : [];
  const items = e ? (e.menu || []).filter((it) => !it.hidden) : [];
  return (
    <Page title={e ? e.title : 'Event'} back={back} push={push}>
      {() => (!e ? <Empty icon={I.CalendarDays} title="This event is over" action="Back" onAction={back} /> : (
        <>
          <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center' }}>{e.tag ? <Pill tone="gold" text={e.tag} /> : null}<Pill text={hit.left === 1 ? 'Last day' : `${hit.left} days left`} /><View style={{ flex: 1 }} />{site('events', e.title)}</View>
          {photos.length ? <Strip>{photos.map((p, n) => <View key={n} style={{ width: 300, gap: S.xs }}><Photo uri={p.image} style={{ width: 300, height: 210 }} />{p.caption ? <Txt t="strong">{p.caption}</Txt> : null}{p.text ? <Txt t="small" c="soft">{p.text}</Txt> : null}</View>)}</Strip> : null}
          {e.text ? <Txt c="soft">{e.text}</Txt> : null}
          {e.message ? <Notice text={e.message} /> : null}
          {items.length ? <Head title={e.menuTitle || 'Specials'} /> : <Btn icon={I.Cake} title={e.button || 'See the cakes'} onPress={() => push('cake')} style={{ alignSelf: 'flex-start' }} />}
          {items.map((it) => <Card key={it.id} pad={S.md} onPress={() => push(pricesOf(it).length ? 'item' : 'cake', { id: it.id, group: `event-${e.id}` })} label={it.name} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}><Photo uri={it.image} px={160} style={{ width: 64, height: 64, borderRadius: 32 }} /><View style={{ flex: 1 }}><Txt t="strong">{it.name}</Txt>{it.desc ? <Txt t="small" c="soft">{it.desc}</Txt> : null}</View><Txt t="strong">{rs((it.prices || []).map((p) => Number(p.price)).filter((n) => n > 0).sort((a, b) => a - b)[0])}</Txt></Card>)}
        </>
      ))}
    </Page>
  );
}
