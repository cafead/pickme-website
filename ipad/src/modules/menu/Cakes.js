// Whole cakes: which cakes and sizes, their photos, the choices and add-ons, notice and words of the cake page.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { rs, plural } from '../../core/format';
import { ask, Btn, Card, Columns, Empty, Field, Section, Sheet, Toggle, Txt, Icons as I } from '../../ui';
import { edit } from './draft';
import { Page } from './Page';
import Sort from './Sort';
import { MoveRow, NumField, PhotoBox, Pick } from './parts';
import { cats, catOf, move, newItem, serves, uid, wholeCakes, wrongServe } from './items';

const put = (x, key) => edit((d) => Object.assign(d.cake, x), key);
export default function Cakes({ push, back }) { return <Page title="Whole cakes" note="What guests see on the cake page and in the app" back={back}>{(c) => <Body c={c} push={push} />}</Page>; }

function Body({ c, push }) {
  const k = c.cake; const cakes = wholeCakes(c);
  const [fresh, setFresh] = useState(false); const [at, setAt] = useState(null); const [list, setList] = useState(null); // list = ['options' | 'addons', id]
  const photos = k.photos || {}; const one = at && cakes.find((r) => r.x.id === at);
  const setPhoto = (id, url) => edit((d) => { const p = { ...(d.cake.photos || {}) }; if (url) p[id] = url; else delete p[id]; d.cake.photos = p; });
  const addTo = (kind) => { const id = uid(kind === 'options' ? 'opt' : 'add'); edit((d) => { d.cake[kind] = [...(d.cake[kind] || []), { id, name: '', ...(kind === 'options' ? { note: '', perPound: false, notice: 0 } : {}), price: 0, show: true }]; }); setList([kind, id]); };
  const optionLine = (o) => [Number(o.price) ? `${rs(o.price)}${o.perPound ? ' a pound' : ''}` : 'Free', Number(o.notice) ? `${o.notice} hours before` : '', o.show === false ? 'Hidden' : ''].filter(Boolean).join(' · ');
  const addonLine = (o) => [Number(o.price) > 0 ? `${rs(o.price)} each` : 'No price yet, so guests do not see it', o.show === false ? 'Hidden' : ''].filter(Boolean).join(' · ');
  const rows = (kind, line) => <Sort data={k[kind] || []} labelOf={(o) => o.name} onMove={(a, b) => edit((d) => move(d.cake[kind], a, b))} render={(o, grip, i) => <MoveRow grip={grip} title={o.name || 'Without a name'} sub={line(o)} off={o.show === false || (kind === 'addons' && !(Number(o.price) > 0))} onPress={() => setList([kind, o.id])} last={i === k[kind].length - 1} testID={`${kind}-${o.id}`} />} />;
  return (
    <>
      <Columns share={1.2} at={680} left={(
        <>
          <Section title="Cakes to order" note={plural(cakes.length, 'cake')} action="Add a cake" onAction={() => setFresh(true)} gap={0}>
            {cakes.length ? cakes.map(({ x, cat }, i) => { const sizes = x.prices.filter((p) => p.whole); return <MoveRow key={x.id} image={photos[x.id] || x.image || ''} crops={c.crops} title={x.name || 'Without a name'} sub={sizes.map((p) => `${p.label || 'Whole'} ${rs(p.price)}`).join(', ')} off={x.hidden || cat.hidden || x.available === false} onPress={() => setAt(x.id)} last={i === cakes.length - 1} testID={`cake-${x.id}`} />; }) : <Empty icon={I.Cake} title="No whole cakes yet" text="A cake is an item of the menu with a size that is ordered ahead." action="Add a cake" onAction={() => setFresh(true)} />}
          </Section>
          <Section title="Choices for a cake" note="Eggless, a photo printed on it and so on" action="Add a choice" onAction={() => addTo('options')} gap={0}>{(k.options || []).length ? rows('options', optionLine) : <Empty icon={I.ListChecks} title="No choices yet" />}</Section>
          <Section title="Add-ons" note="Candles, a tiara. Guests choose how many" action="Add an add-on" onAction={() => addTo('addons')} gap={0}>{(k.addons || []).length ? rows('addons', addonLine) : <Empty icon={I.Gift} title="No add-ons yet" />}</Section>
        </>)} right={(
        <>
          <Section title="Notice and servings" note="Servings are for one pound of cake">
            <NumField label="Hours of notice for a whole cake" value={k.noticeHours} onChange={(noticeHours) => put({ noticeHours }, 'notice')} hint="Guests cannot choose an earlier time." testID="notice" />
            <View style={{ flexDirection: 'row', gap: S.md }}><NumField label="Serves at least" value={k.serveMin} onChange={(serveMin) => put({ serveMin }, 'smin')} style={{ flex: 1 }} testID="serve-min" /><NumField label="Serves at most" value={k.serveMax} onChange={(serveMax) => put({ serveMax }, 'smax')} style={{ flex: 1 }} testID="serve-max" /></View>
            {wrongServe(k) ? <Txt t="small" c="bad" accessibilityLiveRegion="polite">"Serves at least" is more than "Serves at most". Change one of them to save.</Txt> : null}
          </Section>
          <Section title="Words of the cake page">
            <Field label="Title" value={k.title || ''} onChangeText={(title) => put({ title }, 'ctitle')} maxLength={80} testID="cake-title" />
            <Field label="Text" value={k.text || ''} onChangeText={(text) => put({ text }, 'ctext')} multiline maxLength={600} />
            <Field label="Words on the button" value={k.button || ''} onChangeText={(button) => put({ button }, 'cbutton')} maxLength={40} />
            <Field label="Handwritten line (phone app only)" value={k.script || ''} onChangeText={(script) => put({ script }, 'cscript')} maxLength={80} />
          </Section>
          <Section title="Photo before a cake is chosen"><PhotoBox url={k.image} crops={c.crops} name="the cake page" onChange={(image) => put({ image })} onAdjust={() => push('photo', { url: k.image, name: 'Cake page', shape: 'tall' })} /></Section>
        </>)} />
      <NewCake c={c} open={fresh} onClose={() => setFresh(false)} onAdded={(id) => { setFresh(false); push('item', { id }); }} />
      <Sheet open={Boolean(one)} onClose={() => setAt(null)} title={one ? one.x.name || 'Cake' : ''} keeps>
        {one ? (
          <>
            <PhotoBox url={photos[one.x.id] || one.x.image} crops={c.crops} name={one.x.name} keep={!photos[one.x.id]} onChange={(url) => setPhoto(one.x.id, url)} onAdjust={() => { setAt(null); push('photo', { url: photos[one.x.id] || one.x.image, name: one.x.name, shape: 'tall' }); }} hint={photos[one.x.id] ? 'This photo is only for the cake page. Remove it to use the menu photo again.' : 'This is the photo from the menu. A new one here is only for the cake page.'} />
            <Card style={{ paddingVertical: S.xs }}>{one.x.prices.filter((p) => p.whole).map((p, i, l) => <MoveRow key={i} title={`${p.label || 'Whole cake'}, ${rs(p.price)}`} sub={serves(k, p.label)} last={i === l.length - 1} />)}</Card>
            <Btn icon={I.Pencil} title="Change the sizes, prices and name" onPress={() => { const { id } = one.x; setAt(null); push('item', { id }); }} testID="cake-item" />
          </>) : null}
      </Sheet>
      <Extra k={k} at={list} onClose={() => setList(null)} />
    </>
  );
}
function NewCake({ c, open, onClose, onAdded }) {
  const [name, setName] = useState(''); const [size, setSize] = useState('1 Pound'); const [price, setPrice] = useState(0); const [cat, setCat] = useState('');
  const first = wholeCakes(c)[0]; const where = cat || (first && first.cat.id) || (cats(c)[0] || {}).id;
  const add = () => { const x = { ...newItem([{ label: size.trim(), price, whole: true }]), name: name.trim() }; edit((d) => { const g = catOf(d, where); g.items = [...(g.items || []), x]; }); setName(''); setPrice(0); onAdded(x.id); };
  return (
    <Sheet open={open} onClose={onClose} title="New whole cake" action="Add it" actionOff={!name.trim() || !price || !where} onAction={add}>
      <Field label="Name of the cake" value={name} onChangeText={setName} autoFocus maxLength={80} testID="new-cake-name" />
      <View style={{ flexDirection: 'row', gap: S.md }}><Field label="Size" value={size} onChangeText={setSize} style={{ flex: 1 }} maxLength={40} testID="new-cake-size" /><NumField label="Price in rupees" value={price} onChange={setPrice} style={{ flex: 1 }} testID="new-cake-price" /></View>
      <Pick label="Section of the menu" value={where} options={cats(c).map((g) => [g.id, g.name])} onChange={setCat} hint="It shows there with a Pre-order button. More sizes and a photo come next." />
    </Sheet>
  );
}
// One choice (eggless …) or one add-on (candle …).
function Extra({ k, at, onClose }) {
  const kind = at && at[0]; const o = at && (k[kind] || []).find((x) => x.id === at[1]);
  if (!o) return <Sheet open={false} onClose={onClose} title="" />;
  const choice = kind === 'options';
  const set = (x, key) => edit((d) => Object.assign(d.cake[kind].find((y) => y.id === o.id), x), key && `${key}:${o.id}`);
  const drop = async () => { if (await ask(`Delete ${o.name || 'this one'}?`, 'You can undo it until you save. Hiding it keeps it for later.', 'Delete it')) { onClose(); edit((d) => { d.cake[kind] = d.cake[kind].filter((y) => y.id !== o.id); }); } };
  return (
    <Sheet open onClose={onClose} title={choice ? 'Cake choice' : 'Add-on'} keeps>
      <Field label="Name" value={o.name} onChangeText={(name) => set({ name }, 'oname')} autoFocus={!o.name} maxLength={60} testID="extra-name" />
      {choice ? <Field label="Small note under the name (optional)" value={o.note || ''} onChangeText={(note) => set({ note }, 'onote')} maxLength={160} /> : null}
      <NumField label={choice ? 'Extra price in rupees' : 'Price of one in rupees'} value={o.price} onChange={(price) => set({ price }, 'oprice')} hint={choice ? 'Leave it at 0 when it is free.' : 'Guests see it once it has a price.'} testID="extra-price" />
      {choice ? <><Toggle title="Price for each pound" note="A two-pound cake costs it twice" value={o.perPound === true} onChange={(perPound) => set({ perPound })} last /><NumField label="Hours of notice it needs" value={o.notice} onChange={(notice) => set({ notice }, 'onotice')} hint="0 is the same as for every cake." /></> : null}
      <Toggle title="Show it to guests" value={o.show !== false} onChange={(show) => set({ show })} last />
      <Btn kind="bad" icon={I.Trash2} title="Delete it" onPress={drop} style={{ alignSelf: 'flex-start' }} testID="extra-delete" />
    </Sheet>
  );
}
