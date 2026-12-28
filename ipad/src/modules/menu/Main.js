// The menu: sections at the left, the chosen one's items at the right, both put in order by dragging. On half a screen the
// sections are one box on top that opens as a list.
import React, { memo, useMemo, useState } from 'react';
import { View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { useNav } from '../../nav/context';
import { plural } from '../../core/format';
import { Btn, Card, Chips, Empty, IconBtn, Pic, Pill, Press, SearchBox, Txt, Icons as I } from '../../ui';
import { edit } from './draft';
import { Page, Scroll, useScroller } from './Page';
import Sort from './Sort';
import { MoveRow, Pick } from './parts';
import More from './More';
import SectionSheet from './SectionSheet';
import { cats, changeItem, everyItem, hoursOf, hoursText, move, newItem, priceLine } from './items';

const REST = [['look', 'How it looks', I.Eye, 'The three looks, and the words above the menu'], ['extras', 'Extras', I.Plus, 'Less sugar, an extra shot, and what goes well together'], ['cakes', 'Whole cakes', I.Cake, 'Sizes, choices, add-ons and notice'], ['gallery', 'Gallery', I.Image, 'Photos of the cafe']];
const FILTERS = [['photo', 'No photo', (x) => !x.image], ['price', 'No price', (x) => !(x.prices || []).some((p) => Number(p.price) > 0)], ['off', 'Not available', (x) => x.available === false], ['hidden', 'Hidden', (x) => x.hidden]];

const ItemRow = memo(function ItemRow({ x, cat, crops, grip, open, sold, last, where }) {
  const h = hoursOf(x, null); const narrow = useNav().width < 560;
  const signs = [x.hidden ? ['Hidden', 'plain'] : null, x.available === false ? ['Not available', 'warn'] : sold ? ['Sold out today', 'warn'] : null, x.badge ? [x.badge, 'gold'] : null].filter(Boolean);
  const pills = signs.slice(0, 2).map(([t, tone]) => <Pill key={t} text={t} tone={tone} />);
  return <MoveRow grip={grip} image={x.image || ''} crops={crops} title={x.name || 'Without a name'} sub={[where ? cat.name : '', priceLine(x), h ? `served ${hoursText(h)}` : ''].filter(Boolean).join(' · ')} off={x.hidden || x.available === false} right={signs.length && !narrow ? <View style={{ alignItems: 'flex-end', gap: S.xs, flexShrink: 0, maxWidth: 130 }}>{pills}</View> : null} under={signs.length && narrow ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.xs, paddingTop: S.xxs }}>{pills}</View> : null} onPress={() => open(x.id)} last={last} testID={`item-${x.id}`} />;
});

function Sections({ list, at, setAt, onAdd }) {
  const C = useC();
  return (
    <Card pad={S.sm} style={{ gap: 0 }}>
      <Sort data={list} labelOf={(c) => c.name} onMove={(a, b) => edit((d) => move(d.menu.categories, a, b))} gripStyle={{ width: 34 }} render={(c, grip) => {
        const on = c.id === at;
        return (
          <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: R.md, backgroundColor: on ? C.goldSoft : C.card }}>
            {grip}
            <Press still onPress={() => setAt(c.id)} label={`${c.name}, ${plural((c.items || []).length, 'item')}`} state={{ selected: on }} testID={`section-${c.id}`} style={{ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingRight: S.md, paddingVertical: S.xs }}>
              <Txt t={on ? 'strong' : 'body'} c={on ? 'goldText' : c.hidden ? 'faint' : 'ink'} style={{ flex: 1 }} numberOfLines={2}>{c.name || 'Without a name'}</Txt>
              {c.hidden ? <I.EyeOff size={16} color={C.faint} /> : null}<Txt t="small" c="faint" style={{ fontVariant: ['tabular-nums'] }}>{(c.items || []).length}</Txt>
            </Press>
          </View>);
      }} />
      <Btn kind="quiet" icon={I.Plus} title="Add a section" onPress={onAdd} style={{ alignSelf: 'flex-start' }} testID="add-section" />
    </Card>
  );
}
export default function Main({ params, push }) {
  const { width } = useNav();
  const side = width >= 700;
  const [pick, setAt] = useState(params.section || ''); const [q, setQ] = useState(''); const [only, setOnly] = useState(''); const [sheet, setSheet] = useState(null);
  const s = useScroller();
  // A picture from the photo maker comes with the page: the next item she presses gets it.
  const [photo, setPhoto] = useState(''); const took = React.useRef(0);
  React.useEffect(() => { if (params.photo && took.current !== params.at) { took.current = params.at; setPhoto(params.photo); } }, [params.photo, params.at]);
  const open = React.useCallback((id) => { if (photo) { edit(changeItem(id, { image: photo })); setPhoto(''); } push('item', { id }); }, [push, photo]);
  // A new item goes into the section that is open.
  const add = () => {
    const x = { ...newItem(), ...(photo ? { image: photo, name: params.name || '' } : {}) }; let put = false;
    edit((d) => { const g = cats(d).find((y) => y.id === pick) || cats(d)[0]; if (g) { g.items = [...(g.items || []), x]; put = true; } });
    if (put) { setPhoto(''); push('item', { id: x.id, fresh: true }); } else setSheet({ fresh: true });
  };
  return (
    <Page title="Menu and photos" fixed actions={<><Btn icon={I.Banknote} title="Prices" onPress={() => push('prices')} testID="to-prices" /><Btn kind="main" icon={I.Plus} title="Add an item" onPress={() => add()} testID="add-item" /><More items={[['Available today', I.CircleCheck, () => push('today'), 'to-today', 'What is on sale and what is sold out'], ...REST.map(([id, name, icon, note]) => [name, icon, () => push(id), `to-${id}`, note]), ['Add a section', I.Plus, () => setSheet({ fresh: true }), 'more-section', 'A new tab of the menu']]} testID="menu-more" /></>}>
      {(c) => {
        const list = cats(c); const cat = list.find((x) => x.id === pick) || list[0];
        const sections = <Sections list={list} at={cat && cat.id} setAt={(id) => { setAt(id); setQ(''); setOnly(''); if (s.ref.current) s.ref.current.scrollTo({ y: 0, animated: false }); }} onAdd={() => setSheet({ fresh: true })} />;
        return (
          <View style={{ flex: 1, flexDirection: 'row', gap: S.lg }}>
            {side ? <Scroll style={{ width: width >= 900 ? 262 : 226, flexGrow: 0 }}>{sections}</Scroll> : null}
            <Scroll s={s} style={{ flex: 1 }}>
                {photo ? (
                  <Card style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }} testID="give-photo">
                    <Pic uri={photo} size={72} />
                    <View style={{ flex: 1, gap: S.xs }}><Txt t="strong">Which item gets this picture?</Txt><Txt t="small" c="soft">Press the item below, or make a new one with it. Nothing changes on the website until you save.</Txt></View>
                    <Btn small title="New item" onPress={add} /><Btn small kind="quiet" title="Not now" onPress={() => setPhoto('')} />
                  </Card>) : null}
                <Finder c={c} q={q} setQ={setQ} only={only} setOnly={setOnly} />
                {q.trim() || only ? <Found c={c} q={q} only={only} open={open} clear={() => { setQ(''); setOnly(''); }} /> : (
                  <>
                    {side ? null : <Narrow list={list} cat={cat} setAt={setAt} order={() => setSheet({ all: true })} add={() => setSheet({ fresh: true })} />}
                    {cat ? <Items c={c} cat={cat} open={open} onEdit={() => setSheet({ id: cat.id })} /> : <Card><Empty icon={I.Utensils} title="The menu has no sections yet" text="A section is one tab of the menu, like Hot Coffee." action="Add a section" onAction={() => setSheet({ fresh: true })} /></Card>}
                  </>)}
            </Scroll>
            <SectionSheet c={c} open={sheet} onClose={() => setSheet(null)} onAdded={(id) => { setAt(id); setQ(''); setOnly(''); }}>{sections}</SectionSheet>
          </View>
        );
      }}
    </Page>
  );
}
function Finder({ c, q, setQ, only, setOnly }) {
  const all = useMemo(() => everyItem(c), [c]);
  const some = FILTERS.map(([id, name, f]) => [id, name, all.filter(({ x }) => f(x)).length]).filter((x) => x[2]);
  return (
    <View style={{ gap: S.sm }}>
      <SearchBox value={q} onChange={setQ} placeholder={`Search ${plural(all.length, 'item')}`} />
      {some.length ? <Chips value={only} onChange={(v) => setOnly(v === only ? '' : v)} options={some.map(([id, name, n]) => [id, `${name} (${n})`])} /> : null}
    </View>
  );
}
function Found({ c, q, only, open, clear }) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean); const f = FILTERS.find((x) => x[0] === only);
  const hits = everyItem(c).filter(({ x, cat }) => (!f || f[2](x)) && words.every((w) => `${x.name} ${x.desc} ${cat.name}`.toLowerCase().includes(w)));
  return (
    <Card style={{ paddingVertical: S.xs }}>
      {hits.length ? hits.map(({ x, cat }, i) => <ItemRow key={x.id} x={x} cat={cat} crops={c.crops} open={open} where sold={(c.soldOut || []).includes(x.id)} last={i === hits.length - 1} />) : <Empty icon={I.Search} title="No item found" text="Try fewer letters, or look at the whole menu." action="Show the whole menu" onAction={clear} />}
    </Card>
  );
}
function Narrow({ list, cat, setAt, order, add }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}>
      <Pick title="Section of the menu" value={cat && cat.id} options={list.map((x) => [x.id, x.name || 'Without a name', plural((x.items || []).length, 'item') + (x.hidden ? ', hidden' : '')])} onChange={setAt} empty="No sections yet" style={{ flex: 1 }} testID="narrow-section" />
      <IconBtn icon={I.Plus} label="Add a section" onPress={add} /><IconBtn icon={I.GripVertical} label="Order of the sections" onPress={order} testID="order-sections" />
    </View>
  );
}
function Items({ c, cat, open, onEdit }) {
  const items = cat.items || []; const h = hoursOf(null, cat);
  const note = [cat.hidden ? 'Hidden from customers' : '', cat.note, h ? `Served ${hoursText(h)}` : ''].filter(Boolean).join(' · ');
  return (
    <Card style={{ paddingVertical: S.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingBottom: S.sm }}>
        <View style={{ flex: 1 }}><Txt t="head" accessibilityRole="header">{cat.name || 'Without a name'}</Txt>{note ? <Txt t="small" c="faint">{note}</Txt> : null}</View>
        <Btn small icon={I.Pencil} title="Change" label={`Change the section ${cat.name}`} onPress={onEdit} testID="edit-section" />
      </View>
      {items.length ? <Sort data={items} labelOf={(x) => x.name} onMove={(a, b) => edit((d) => move(cats(d).find((y) => y.id === cat.id).items, a, b))} render={(x, grip, i) => <ItemRow x={x} cat={cat} crops={c.crops} grip={grip} open={open} sold={(c.soldOut || []).includes(x.id)} last={i === items.length - 1} />} /> : <Empty icon={I.Coffee} title="Nothing in this section yet" text="Press Add an item, and it is put here." />}
    </Card>
  );
}
