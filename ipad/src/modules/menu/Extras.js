// Extras guests can tick (less sugar, an extra shot) in sets for whole sections, and what the basket suggests.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { S, useC } from '../../core/theme';
import { plural, rs } from '../../core/format';
import { ask, Btn, Card, Chips, Columns, Empty, Field, IconBtn, Press, SearchBox, Section, Sheet, Toggle, Txt, Icons as I } from '../../ui';
import { edit } from './draft';
import { Page } from './Page';
import Sort from './Sort';
import { MoveRow, NumField, Pick, RemoveBtn } from './parts';
import { catOf, cats, move, readRule, uid, writeRule } from './items';

const setOf = (d, id) => (d.extras.groups || []).find((g) => g.id === id);
const itemsIn = (rule) => new Set(readRule(rule).map((r) => r.name.toLowerCase())).size; // two sizes of one item are one item
const optionLine = (o) => [Number(o.price) ? rs(o.price) : 'Free', o.only ? `only with ${plural(itemsIn(o.only), 'item')}` : '', o.skip ? `not with ${plural(itemsIn(o.skip), 'item')}` : '', o.show === false ? 'Hidden' : ''].filter(Boolean).join(' · ');

export default function Extras({ back }) { return <Page title="Extras" note="What guests can add to an item, and what the basket suggests" back={back}>{(c) => <Body c={c} />}</Page>; }
function Body({ c }) {
  const e = c.extras || {}; const u = c.upsell || {}; const groups = e.groups || [];
  const [at, setAt] = useState(null); // [set, extra]
  const addSet = () => { const id = uid('set'); edit((d) => { d.extras.groups = [...(d.extras.groups || []), { id, name: 'New set', categories: [], show: true, options: [] }]; }); setAt([id]); };
  const addOption = (id) => { const o = { id: uid('x'), name: '', price: 0, show: true }; edit((d) => { const g = setOf(d, id); g.options = [...(g.options || []), o]; }); setAt([id, o.id]); };
  const names = (g) => (g.categories || []).map((x) => (catOf(c, x) || {}).name).filter(Boolean);
  return (
    <>
      <Columns share={1.35} at={680} left={(
        <>
          {groups.map((g) => (
            <Section key={g.id} title={g.name || 'Without a name'} note={g.show === false ? 'Switched off' : names(g).length ? `With ${names(g).join(', ')}` : 'No section chosen yet, so nobody sees it'} right={<Btn small icon={I.Pencil} title="Edit" label={`Change the set ${g.name}`} onPress={() => setAt([g.id])} testID={`set-${g.id}`} />} gap={S.xs}>
              <Sort data={g.options || []} labelOf={(o) => o.name} onMove={(a, b) => edit((d) => move(setOf(d, g.id).options, a, b))} render={(o, grip, i) => <MoveRow grip={grip} title={o.name || 'Without a name'} sub={optionLine(o)} off={g.show === false || o.show === false} onPress={() => setAt([g.id, o.id])} last={i === g.options.length - 1} testID={`option-${g.id}-${o.id}`} />} />
              <Btn kind="quiet" icon={I.Plus} title="Add an extra" label={`Add an extra to ${g.name}`} onPress={() => addOption(g.id)} style={{ alignSelf: 'flex-start' }} testID={`add-option-${g.id}`} />
            </Section>))}
          {groups.length ? <Btn icon={I.Plus} title="Add a set of extras" onPress={addSet} style={{ alignSelf: 'flex-start' }} testID="add-set" /> : <Section title="Sets of extras"><Empty icon={I.Plus} title="No extras yet" text="A set belongs to whole sections of the menu, for example all coffees." action="Add a set of extras" onAction={addSet} /></Section>}
        </>)} right={(
        <>
          <Section title="For the whole menu">
            <Toggle title="Offer extras" value={e.show !== false} onChange={(show) => edit((d) => { d.extras.show = show; })} last />
            <Field label="Heading above the extras" value={e.title || ''} onChangeText={(title) => edit((d) => { d.extras.title = title; }, 'etitle')} maxLength={60} testID="extras-title" />
          </Section>
          <Suggest c={c} u={u} />
        </>)} />
      <SetSheet c={c} at={at} onClose={() => setAt(null)} />
      <OptionSheet c={c} at={at} onClose={() => setAt(null)} />
    </>
  );
}
function Suggest({ c, u }) {
  const C = useC(); const pairs = u.pairs || []; const list = cats(c).map((g) => [g.id, g.name]);
  const put = (i, x) => edit((d) => Object.assign(d.upsell.pairs[i], x));
  return (
    <Section title="Goes well with" note="The basket suggests up to three items, the ones with a badge first">
      <Toggle title="Suggest things in the basket" value={u.show !== false} onChange={(show) => edit((d) => { d.upsell.show = show; })} last />
      <Field label="Heading" value={u.title || ''} onChangeText={(title) => edit((d) => { d.upsell.title = title; }, 'utitle')} maxLength={60} />
      {pairs.map((p, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: S.sm, paddingTop: S.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line }}>
          <View style={{ flex: 1, gap: S.sm }}><Pick label="With something from" value={p.from} options={list} onChange={(from) => put(i, { from })} testID={`pair-from-${i}`} /><Pick label="Suggest from" value={p.to} options={list} onChange={(to) => put(i, { to })} testID={`pair-to-${i}`} /></View>
          <RemoveBtn label="Take this pair away" onPress={() => edit((d) => { d.upsell.pairs.splice(i, 1); })} testID={`pair-remove-${i}`} />
        </View>))}
      <Btn kind="quiet" icon={I.Plus} title="Add a pair" onPress={() => edit((d) => { d.upsell.pairs = [...(d.upsell.pairs || []), { from: '', to: '' }]; })} style={{ alignSelf: 'flex-start' }} testID="add-pair" />
    </Section>
  );
}
function SetSheet({ c, at, onClose }) {
  const g = at && !at[1] && setOf(c, at[0]);
  if (!g) return <Sheet open={false} onClose={onClose} title="" />;
  const put = (x, key) => edit((d) => Object.assign(setOf(d, g.id), x), key && `${key}:${g.id}`);
  const drop = async () => { if (await ask(`Delete the set ${g.name}?`, 'Its extras go with it. You can undo it until you save.', 'Delete the set')) { onClose(); edit((d) => { d.extras.groups = d.extras.groups.filter((y) => y.id !== g.id); }); } };
  return (
    <Sheet open onClose={onClose} title="Set of extras" keeps>
      <Field label="Name (only you see it)" value={g.name || ''} onChangeText={(name) => put({ name }, 'sname')} maxLength={60} testID="set-name" />
      <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>Sections that get these extras</Txt><Chips many options={cats(c).map((x) => [x.id, x.name])} value={g.categories || []} onChange={(categories) => put({ categories })} /></View>
      <Toggle title="Switched on" value={g.show !== false} onChange={(show) => put({ show })} last />
      <Btn kind="bad" icon={I.Trash2} title="Delete the set" onPress={drop} style={{ alignSelf: 'flex-start' }} testID="set-delete" />
    </Sheet>
  );
}
function OptionSheet({ c, at, onClose }) {
  const [list, setList] = useState(''); // choosing items for 'only' or 'skip'
  const g = at && at[1] && setOf(c, at[0]); const o = g && (g.options || []).find((x) => x.id === at[1]);
  if (!o) return <Sheet open={false} onClose={onClose} title="" />;
  const put = (x, key) => edit((d) => Object.assign(setOf(d, g.id).options.find((y) => y.id === o.id), x), key && `${key}:${o.id}`);
  const drop = async () => { if (await ask(`Delete ${o.name || 'this extra'}?`, 'You can undo it until you save. Hiding it keeps it for later.', 'Delete it')) { onClose(); edit((d) => { const s = setOf(d, g.id); s.options = s.options.filter((y) => y.id !== o.id); }); } };
  if (list) return <Items c={c} g={g} title={list === 'only' ? 'Only with these' : 'Never with these'} value={o[list]} onChange={(v) => put({ [list]: v })} onClose={() => setList('')} />;
  const rule = (k, name, none) => { const n = readRule(o[k]); return <MoveRow title={name} sub={n.length ? n.map((r) => (r.size ? `${r.name} (${r.size})` : r.name)).join(', ') : none} onPress={() => setList(k)} last={k === 'skip'} testID={`rule-${k}`} />; };
  return (
    <Sheet open onClose={onClose} title="Extra" keeps>
      <Field label="Name" value={o.name || ''} onChangeText={(name) => put({ name }, 'xname')} autoFocus={!o.name} maxLength={60} testID="option-name" />
      <NumField label="Extra price in rupees" value={o.price} onChange={(price) => put({ price }, 'xprice')} hint="Leave it at 0 when it is free." testID="option-price" />
      <Toggle title="Show it to guests" value={o.show !== false} onChange={(show) => put({ show })} last />
      <Card style={{ paddingVertical: S.xs }}>{rule('only', 'Only with some items', 'Every item of its sections')}{rule('skip', 'Never with some items', 'None left out')}</Card>
      <Btn kind="bad" icon={I.Trash2} title="Delete the extra" onPress={drop} style={{ alignSelf: 'flex-start' }} testID="option-delete" />
    </Sheet>
  );
}
// Ticks items, or single sizes of them. Names that are not in the set's sections any more are kept and can be taken off.
function Items({ c, g, title, value, onChange, onClose }) {
  const C = useC(); const [q, setQ] = useState('');
  const now = readRule(value); const low = (s) => String(s || '').trim().toLowerCase();
  const has = (n, z) => now.some((r) => low(r.name) === low(n) && low(r.size) === low(z));
  const flip = (n, z) => onChange(writeRule(has(n, z) ? now.filter((r) => !(low(r.name) === low(n) && low(r.size) === low(z))) : [...now.filter((r) => z || low(r.name) !== low(n)), { name: n, size: z }]));
  const items = (g.categories || []).flatMap((id) => (catOf(c, id) || {}).items || []).filter((x, i, l) => x.name && l.findIndex((y) => y.name === x.name) === i);
  const strays = now.filter((r) => !items.some((x) => low(x.name) === low(r.name)));
  const tick = (n, z, name, inner) => { const on = has(n, z) || (z && has(n, '')); return <Press still role="checkbox" state={{ checked: Boolean(on) }} label={z ? `${n}, ${z}` : n} disabled={Boolean(z && has(n, ''))} onPress={() => flip(n, z)} testID={`rule-item-${n}${z ? `-${z}` : ''}`} style={{ minHeight: inner ? 44 : 48, flexDirection: 'row', alignItems: 'center', gap: S.md, paddingLeft: inner ? S.xxl : 0 }}>{on ? <I.CircleCheck size={20} color={C.goldText} /> : <I.Circle size={20} color={C.faint} />}<Txt t={inner ? 'small' : 'body'} style={{ flex: 1 }}>{name}</Txt></Press>; };
  return (
    <Sheet open onClose={onClose} title={title} keeps>
      <SearchBox value={q} onChange={setQ} placeholder="Search an item" />
      {strays.map((r) => <View key={`${r.name}${r.size}`} style={{ flexDirection: 'row', alignItems: 'center' }}><Txt style={{ flex: 1 }}>{r.name}{r.size ? ` (${r.size})` : ''}<Txt t="small" c="faint">, not in these sections</Txt></Txt><IconBtn icon={I.X} label={`Take off ${r.name}`} onPress={() => flip(r.name, r.size)} /></View>)}
      {items.length ? <View>{items.filter((x) => low(x.name).includes(low(q))).map((x) => { const sizes = (x.prices || []).filter((p) => p.label && !p.whole); return <View key={x.id} style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }}>{tick(x.name, '', sizes.length > 1 ? `${x.name}, every size` : x.name)}{sizes.length > 1 ? sizes.map((p) => <React.Fragment key={p.label}>{tick(x.name, p.label, p.label, true)}</React.Fragment>) : null}</View>; })}</View> : <Empty icon={I.Utensils} title="No sections chosen for this set" text="Choose the sections in the set first." action="Go back" onAction={onClose} />}
    </Sheet>
  );
}
