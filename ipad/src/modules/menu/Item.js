// One item: its words, photo, sizes and prices, extras, and a phone that shows it as customers will see it while she types.
import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { useNav } from '../../nav/context';
import { rs } from '../../core/format';
import { ask, Btn, Chips, Empty, Field, IconBtn, Section, Seg, Sheet, Toggle, Txt, Icons as I } from '../../ui';
import { edit, useDraft, useDraftState } from './draft';
import { Page, Split, SPLIT } from './Page';
import Phone from './Preview';
import Sizes from './Sizes';
import { Hours, PhotoBox, Pick } from './parts';
import { cutOf, usePop } from './pop';
import { cats, changeItem, copyItem, deleteItem, everyItem, find, MARKS, moveToSection, offered, renameInRules, renameSizeInRules, setOffered, setsOf, uid } from './items';

export default function Item({ params, push, back, navigation }) {
  const go = (id) => navigation.setParams({ id, fresh: false });
  const { c: now } = useDraft(); const it = now && find(now, params.id);
  return (
    <Page fixed back={back} title={it ? it.x.name || 'New item' : 'Item'} note={it ? it.cat.name : ''} actions={<Steps r={it} c={now} go={go} />}>
      {(c) => { const r = find(c, params.id); return r ? <Form key={params.id} c={c} x={r.x} cat={r.cat} fresh={params.fresh} push={push} back={back} go={go} /> : <Empty icon={I.Utensils} title="This item is not in the menu any more" text="It was deleted, or adding it was undone." action="Back to the menu" onAction={back} />; }}
    </Page>
  );
}
// Through the section one after another, without going back to the list each time.
function Steps({ r, c, go }) {
  const { width } = useNav(); const [see, setSee] = useState(false);
  if (!r) return null;
  const i = r.cat.items.indexOf(r.x); const at = (n) => r.cat.items[i + n];
  return (
    <>
      {width < SPLIT ? <Btn icon={I.Eye} title="On a phone" onPress={() => setSee(true)} testID="see" /> : null}
      <IconBtn icon={I.ChevronUp} label="The item before" disabled={!at(-1)} onPress={() => go(at(-1).id)} testID="item-before" /><IconBtn icon={I.ChevronDown} label="The next item" disabled={!at(1)} onPress={() => go(at(1).id)} testID="item-next" />
      <Sheet open={see} onClose={() => setSee(false)} title="On a phone"><Look c={c} x={r.x} cat={r.cat} /></Sheet>
    </>);
}
function Form({ c, x, cat, fresh, push, back, go }) {
  const was = useRef(''); const { nameless } = useDraftState(); // Save was pressed without a name: the box says so too
  const put = (to, key) => edit(changeItem(x.id, to), key && `${key}:${x.id}`);
  const twin = everyItem(c).some((r) => r.x.id !== x.id && r.cat.id === cat.id && r.x.name.trim().toLowerCase() === x.name.trim().toLowerCase());
  const copy = () => { const id = uid('item'); edit((d) => copyItem(d, x.id, id)); go(id); };
  const drop = async () => { if (await ask(`Delete ${x.name || 'this item'}?`, 'You can undo it until you save. To take it off the menu for a while, hide it instead.', 'Delete the item')) { back(); edit((d) => deleteItem(d, x.id)); } };
  return (
    <Split left={(
      <>
        <Section title="Name and words">
          <Field label="Name" value={x.name} onChangeText={(name) => put({ name }, 'name')} onFocus={() => { was.current = x.name; }} onBlur={() => edit((d) => renameInRules(d, was.current, x.name), `name:${x.id}`)} autoFocus={Boolean(fresh)} maxLength={80} error={!x.name.trim() && (!fresh || nameless) ? 'Give the item a name.' : twin && x.name.trim() ? 'Another item in this section has the same name.' : ''} testID="item-name" />
          <Field label="Short description (optional)" value={x.desc || ''} onChangeText={(desc) => put({ desc }, 'desc')} multiline maxLength={300} testID="item-desc" />
          <Field label="Small badge (optional)" value={x.badge || ''} onChangeText={(badge) => put({ badge }, 'badge')} maxLength={24} hint="For example Bestseller. Items with a badge are suggested first in the basket." testID="item-badge" />
          <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>Marks</Txt><Chips many options={MARKS} value={x.tags || []} onChange={(tags) => put({ tags })} /></View>
        </Section>
        <Sizes prices={x.prices || []} onChange={(prices, key) => put({ prices }, key)} onRename={(from, to, key) => edit((d) => renameSizeInRules(d, x.name, from, to), `${key}:${x.id}`)} />
        <Section title="Photo"><PhotoBox url={x.image} crops={c.crops} name={x.name} onChange={(image) => put({ image })} onAdjust={() => push('photo', { url: x.image, name: x.name, shape: c.menu.layout === 'cards' ? 'wide' : 'round' })} /></Section>
        <Section title="On the menu" gap={S.sm}>
          <Toggle title="Available today" note="Off: customers see it with the words Not available today" value={x.available !== false} onChange={(v) => put({ available: v })} />
          <Toggle title="Hide from customers" note="Off the website and the app; nothing is deleted" value={x.hidden === true} onChange={(v) => put({ hidden: v })} />
          <View style={{ gap: S.lg, paddingTop: S.sm }}>
            <Hours from={x.timeFrom} to={x.timeTo} what="this item" onChange={(to) => put(to)} />
            <Pick label="Section" value={cat.id} options={cats(c).map((g) => [g.id, g.name || 'Without a name', g.hidden ? 'Hidden' : ''])} onChange={(id) => edit((d) => moveToSection(d, x.id, id))} testID="item-section" />
          </View>
        </Section>
        <ItemExtras c={c} x={x} cat={cat} push={push} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Btn icon={I.Copy} title="Make a copy" onPress={copy} testID="copy-item" /><Btn kind="bad" icon={I.Trash2} title="Delete the item" onPress={drop} testID="delete-item" /></View>
      </>)} right={<Look c={c} x={x} cat={cat} />} />
  );
}
function Look({ c, x, cat }) {
  const now = c.menu.layout === 'cards' || c.menu.layout === 'pop' ? c.menu.layout : 'list';
  const live = now === 'pop' && !c.menu.popLive ? 'list' : now;
  const [look, setLook] = useState(live);
  const pop = usePop(look === 'pop'); const cut = look === 'pop' && cutOf(pop, x);
  const near = (cat.items || []).filter((y) => !y.hidden || y.id === x.id); const i = near.findIndex((y) => y.id === x.id);
  return (
    <Section title="On a phone" note={look === live ? 'The look customers have now' : 'Customers do not have this look now'}>
      <Seg small options={[['list', 'Rounded'], ['cards', 'Tall'], ['pop', 'Colour']]} value={look} onChange={setLook} />
      <Phone c={c} rows={near.slice(i, i + (look === 'list' ? 4 : 2)).map((y) => ({ x: y, cat }))} look={look} title={cat.name} />
      {x.hidden ? <Txt t="small" c="warn">This item is hidden, so customers do not see it.</Txt> : null}
      {cut && cut.own ? <Txt t="small" c="faint">The colour cards have a picture of {x.name} with its background cut out. They keep showing that one after you change the photo.</Txt> : null}
    </Section>
  );
}
function ItemExtras({ c, x, cat, push }) {
  const sets = setsOf(c, cat.id); const off = (c.extras || {}).show === false;
  const cakeOnly = (x.prices || []).length > 0 && x.prices.every((p) => p.whole);
  if (cakeOnly) return null;
  return (
    <Section title="Extras with this item" note={off ? 'Extras are switched off for the whole menu' : 'What guests can tick when they add it'} action="All extras" onAction={() => push('extras')} gap={S.sm}>
      {sets.length ? sets.flatMap((g) => (g.options || []).filter((o) => o.show !== false).map((o) => ({ g, o }))).map(({ g, o }, i, all) => {
        const has = offered(o, x);
        return <Toggle key={`${g.id}${o.id}`} title={o.name} note={`${Number(o.price) ? rs(o.price) : 'Free'}${has === 'some' ? ', with some sizes only' : ''}`} value={has !== 'no'} disabled={off || !x.name.trim()} onChange={(v) => edit((d) => { const t = d.extras.groups.find((y) => y.id === g.id).options.find((y) => y.id === o.id); setOffered(t, x, v); })} last={i === all.length - 1} />;
      }) : <Txt t="small" c="soft">No extras for {cat.name}. Add this section to a set of extras to offer them.</Txt>}
    </Section>
  );
}
