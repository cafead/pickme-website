// Whole cakes to order ahead: the cake, its size, choices, add-ons, the words on it and a picture of the cake they want.
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Columns, Empty, Field, Icons as I, Press, Stepper, Txt, act } from '../../ui';
import { R, S, useC } from '../../core/theme';
import { call } from '../../core/out';
import { choosePhoto } from '../../core/photo';
import { rs } from '../../core/format';
import { cakeAddons, cakeOptions, cakePhoto, live, pounds, wholeCakes } from './logic';
import { addToCart, set, useShop } from './store';
import { Head, Notice, Page, menu, site } from './Stage';
import { Block, Options, Photo, Strip } from './parts';

export default function CakePage({ params, push, back }) { return <Page title="Order a cake" back={back} push={push}>{(c) => <Cakes c={c} push={push} at={params.id} />}</Page>; }

export function Cakes({ c, push, at }) {
  const cakes = useMemo(() => wholeCakes(c).filter((x) => live(x.item) && !(c.soldOut || []).includes(x.item.id)), [c]);
  const k = c.cake || {};
  const [id, setId] = useState(at || '');
  const [size, setSize] = useState('');
  const [opts, setOpts] = useState([]);
  const [adds, setAdds] = useState({});
  const [qty, setQty] = useState(1);
  React.useEffect(() => { if (at) setId(at); }, [at]);
  const cake = cakes.find((x) => x.item.id === id) || cakes[0];
  if (!cake) return <Empty icon={I.Cake} title="No whole cakes on the menu" text="Give a cake a whole size and a price, and customers can order it here." action={(c.brand || {}).phone ? 'Call the cafe' : undefined} onAction={() => act(() => call(c.brand.phone))} />;
  const sz = cake.sizes.find((p) => p.label === size) || cake.sizes[0];
  const lb = pounds(sz.label);
  const choices = cakeOptions(c); const addons = cakeAddons(c);
  const cost = (o) => Math.round((Number(o.price) || 0) * (o.perPound ? lb : 1));
  const picked = choices.filter((o) => opts.includes(o.id)); const more = addons.filter((o) => adds[o.id] > 0);
  const each = Number(sz.price) + picked.reduce((n, o) => n + cost(o), 0) + more.reduce((n, o) => n + Number(o.price) * adds[o.id], 0);
  const notice = Math.max(Number(k.noticeHours) || 0, ...picked.map((o) => Number(o.notice) || 0));
  const next = () => {
    addToCart({ itemId: cake.item.id, label: sz.label || '', name: cake.item.name, image: cakePhoto(c, cake.item), price: each, extras: picked.map((o) => o.id), addons: more.length ? Object.fromEntries(more.map((o) => [o.id, adds[o.id]])) : undefined, extraNames: [...picked.map((o) => o.name), ...more.map((o) => (adds[o.id] > 1 ? `${o.name} × ${adds[o.id]}` : o.name))], qty, whole: true, notice });
    push('checkout');
  };
  return (
    <>
      <Head script={k.script} title={k.title || 'Order a cake'} text={k.text} change={site('cake', 'the cake page, choices and add-ons')} />
      <Columns share={1} at={700}
        left={<>
          <Photo uri={cakePhoto(c, cake.item)} px={960} style={{ width: '100%', aspectRatio: 4 / 3 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><Txt t="head">{cake.item.name}</Txt>{cake.item.desc ? <Txt t="small" c="soft">{cake.item.desc}</Txt> : null}</View>{menu({ item: cake.item.id, group: cake.groupId }, cake.item.name)}</View>
          <Block label="Choose the cake"><Strip>{cakes.map((x) => <Pick key={x.item.id} c={c} item={x.item} on={x === cake} onPress={() => { setId(x.item.id); setSize(''); }} />)}</Strip></Block>
        </>}
        right={<>
          <Block label="Size"><Options list={cake.sizes.map((p) => ({ id: p.label, title: p.label || 'Whole', sub: rs(p.price) }))} value={sz.label} onChange={setSize} /></Block>
          {k.serveMin && k.serveMax ? <Txt t="small" c="soft">Serves about {Math.max(1, Math.round(k.serveMin * lb))} to {Math.round(k.serveMax * lb)} people.</Txt> : null}
          {choices.length ? <Block label="Choices"><Options many list={choices.map((o) => ({ id: o.id, title: o.name, sub: [cost(o) ? `+ ${rs(cost(o))}` : 'Free', o.note].filter(Boolean).join(', ') }))} value={opts} onChange={setOpts} /></Block> : null}
          {addons.length ? <Block label="Add to each cake"><Card pad={S.md}>{addons.map((o, n) => <View key={o.id} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingTop: n ? S.sm : 0 }}><View style={{ flex: 1 }}><Txt>{o.name}</Txt><Txt t="small" c="soft">{rs(o.price)} each</Txt></View><Stepper value={adds[o.id] || 0} max={20} label={o.name} onChange={(v) => setAdds({ ...adds, [o.id]: v })} /></View>)}</Card></Block> : null}
          <Wish />
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt style={{ flex: 1 }}>How many cakes</Txt><Stepper value={qty} min={1} max={20} onChange={setQty} label="cakes" /></View>
          <Notice text={`Order at least ${notice} hours before you need it. The day and time come at the next step.`} />
          <Btn kind="main" title={`Go on, ${rs(each * qty)}`} onPress={next} testID="cake-next" />
        </>} />
    </>
  );
}
function Pick({ c, item, on, onPress }) {
  const C = useC();
  return (
    <Press onPress={onPress} label={item.name} role="radio" state={{ selected: on }} style={{ width: 116, padding: S.sm, gap: S.xs, alignItems: 'center', borderRadius: R.md, borderWidth: 1, borderColor: on ? C.gold : C.line, backgroundColor: on ? C.goldSoft : C.card }}>
      <Photo uri={cakePhoto(c, item)} px={160} style={{ width: 72, height: 72, borderRadius: 36 }} /><Txt t="tiny" center numberOfLines={2} style={{ fontWeight: '600' }}>{item.name}</Txt>
    </Press>
  );
}

// The words on the cake, the occasion and the picture: asked here and shown again at checkout.
export function Wish() {
  const { cakeWish } = useShop();
  const w = cakeWish || {};
  const change = (more) => set({ cakeWish: { ...w, ...more } });
  const photo = async (camera) => { const p = await choosePhoto({ camera, side: 1400, quality: 0.8 }); if (p) change({ photo: p }); };
  return (
    <>
      <Field label="Name or message on the cake" value={w.message || ''} onChangeText={(message) => change({ message })} maxLength={120} placeholder="Happy Birthday Aarav" />
      <Field label="Occasion" value={w.occasion || ''} onChangeText={(occasion) => change({ occasion })} maxLength={80} placeholder="Birthday, anniversary" />
      <Block label="A picture of the cake you want">
        {w.photo ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}><Photo uri={w.photo.uri} style={{ width: 88, height: 88 }} /><Txt t="small" c="soft" style={{ flex: 1 }}>The kitchen sees this picture with the order.</Txt><Btn small kind="bad" title="Remove" onPress={() => change({ photo: null })} /></View> : (
          <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}><Btn icon={I.Image} title="Choose a picture" onPress={() => act(() => photo(false))} testID="cake-photo" /><Btn icon={I.Camera} title="Take a photo" onPress={() => act(() => photo(true))} /></View>)}
      </Block>
    </>
  );
}
