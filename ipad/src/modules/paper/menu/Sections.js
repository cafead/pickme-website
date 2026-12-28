// The sections of the paper menu: which are on it, in which column and order; one opened; one line of it.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { S, useC } from '../../../core/theme';
import { plural } from '../../../core/format';
import { ask, Btn, Card, Chips, Empty, Field, IconBtn, Line, Press, Section, Seg, Toggle, Txt, Icons as I } from '../../../ui';
import { Arrows, Choose, Nudge, PanelTop } from '../page/controls';
import { edit } from './store';
import { NONE, SUB_PLACES, addItem, dropColumn, dropRow, groupOf, groupsOf, itemOf, lc, move, newLine, newSection, priceText, rowName, sectionOf, sectionTitle, sideOf, sizesOf } from './model';
import { setWords, wordsOf } from './TextPanel';
import { Cell } from '../../menu/parts';

const PRICE = 84; // room for Rs 1,750

export function SectionsPanel({ d, open }) {
  const C = useC();
  const [order, setOrder] = useState(false);
  const list = d.printMenu.sections;
  const used = new Set(list.flatMap((s) => s.groups));
  const loose = groupsOf(d).filter((g) => !used.has(g.id));
  const add = (title, groups) => { const id = edit((x) => { const s = newSection(title, groups); x.printMenu.sections.push(s); return s.id; }); open({ p: 'section', id }); };
  return (
    <>
      {loose.map((g) => <Card key={g.id} pad={S.md} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}><I.Info size={18} color={C.warn} /><Txt t="small" style={{ flex: 1 }}>{g.name} is on the website but not on the paper.</Txt><Btn small title="Add it" onPress={() => add(g.name, [g.id])} /></Card>)}
      <Section title="Sections" note="Items and prices are the website menu's own" gap={S.xs} action={order ? 'Done' : 'Change the order'} onAction={() => setOrder(!order)}>
        {list.length ? list.map((s, i) => {
          const off = s.show === false; const n = s.rows.filter((r) => !r.hide).length;
          return (
            <Press key={s.id} still onPress={() => open({ p: 'section', id: s.id })} label={sectionTitle(s)} testID={`sec-${s.id}`} style={[{ flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 56 }, i < list.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }]}>
              <View style={{ flex: 1 }}>
                <Txt t="strong" c={off ? 'faint' : 'ink'} numberOfLines={2}>{sectionTitle(s)}</Txt>
                <Txt t="small" c="soft">{off ? 'Not on the paper' : `${sideOf(s) === 'right' ? 'Right' : 'Left'} column, ${plural(n, 'item')}`}{s.groups.length ? '' : ', paper only'}</Txt>
              </View>
              {order ? <Arrows i={i} n={list.length} name={s.title} onMove={(by) => edit((x) => move(x.printMenu.sections, i, by))} /> : <><IconBtn icon={off ? I.EyeOff : I.Eye} label={off ? `Show ${s.title} on the paper` : `Take ${s.title} off the paper`} onPress={() => edit((x) => { sectionOf(x, s.id).show = off; })} /><I.ChevronRight size={18} color={C.faint} /></>}
            </Press>);
        }) : <Empty icon={I.Layers} title="No sections yet" text="A section is a heading with its items under it." />}
      </Section>
      <Btn icon={I.Plus} title="Add a section" onPress={() => add('New section', [])} style={{ alignSelf: 'flex-start' }} />
    </>
  );
}

export function SectionPanel({ d, at, back, open }) {
  const [order, setOrder] = useState(false);
  const [asking, setAsking] = useState(false);
  const [room, setRoom] = useState(0); // how wide this column is: a name that cannot be read beside its prices stands above them
  const s = sectionOf(d, at.id);
  const above = room > 0 && room - 44 - s.cols.length * (PRICE + S.sm) < 150;
  const put = (fn, key) => edit((x) => fn(sectionOf(x, s.id), x), key);
  const drop = async () => { if (await ask(`Take the section "${s.title}" off the paper menu?`, 'The website menu is not changed. Undo brings it back.', 'Take it off')) { back(); edit((x) => { x.printMenu.sections = x.printMenu.sections.filter((y) => y.id !== s.id); }); } };
  const newItem = (gid) => { setAsking(false); const id = edit((x) => { const r = addItem(x, sectionOf(x, s.id), gid); return r && r.id; }); if (id) open({ p: 'line', id: s.id, row: id }); };
  const newPaper = () => { const id = edit((x) => { const r = newLine(s.cols.length); sectionOf(x, s.id).rows.push(r); return r.id; }); open({ p: 'line', id: s.id, row: id }); };
  const words = (key, label, hint) => <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: S.xs }}><Field style={{ flex: 1 }} label={label} placeholder={hint} value={wordsOf(d, key)} onChangeText={(v) => edit((x) => setWords(x, key, v), `w:${key}`)} /><Look open={open} id={key} name={label} /></View>;
  const sizes = sizesOf(d, s);
  return (
    <>
      <PanelTop title={sectionTitle(s)} onBack={back} />
      <Section title="Items" action={order ? 'Done' : 'Change the order'} onAction={() => setOrder(!order)} gap={S.sm}>
        <View onLayout={(e) => setRoom(e.nativeEvent.layout.width)} style={{ gap: above && !order ? S.md : S.sm }}>
        {!order && s.cols.some((c) => c.label) ? <View style={{ flexDirection: 'row', gap: S.sm, paddingRight: 44 }}><View style={{ flex: 1 }} />{s.cols.map((c, j) => <Txt key={j} t="tiny" c="faint" center style={{ width: PRICE }}>{c.label || `Price ${j + 1}`}</Txt>)}</View> : null}
        {s.rows.map((r, i) => {
          const name = rowName(d, r);
          const box = <Cell lines={above ? false : 14} style={above ? undefined : { flex: 1 }} label={`Name of line ${i + 1}`} value={name} onChange={(v) => edit((x) => setWords(x, `r:${r.id}:n`, v), `w:r:${r.id}:n`)} testID={`line-${i}`} />;
          return (
            <View key={r.id} style={{ gap: S.xs, opacity: r.hide ? 0.5 : 1 }}>
              {above && !order ? box : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
              {order ? <><Txt style={{ flex: 1 }} numberOfLines={1}>{name}</Txt><Arrows i={i} n={s.rows.length} name={name} onMove={(by) => put((x) => move(x.rows, i, by))} /></> : (
                <>
                  {above ? <View style={{ flex: 1 }} /> : box}
                  {s.cols.map((c, j) => <Field key={j} style={{ width: PRICE }} accessibilityLabel={`${name}, ${c.label || 'price'}`} value={priceText(d, r, s, j)} placeholder="–" keyboardType={r.item ? 'number-pad' : 'default'} onChangeText={(v) => edit((x) => setWords(x, `r:${r.id}:p${j}`, v), `w:r:${r.id}:p${j}`)} testID={`price-${i}-${j}`} />)}
                  <IconBtn icon={r.hide ? I.EyeOff : I.Ellipsis} label={`More about ${name}`} onPress={() => open({ p: 'line', id: s.id, row: r.id })} style={{ marginHorizontal: -S.xs }} testID={`more-${i}`} />
                </>
              )}
              </View>
            </View>);
        })}
        {s.rows.length ? null : <Txt t="small" c="faint">No items yet.</Txt>}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          {s.groups.length ? <Btn small icon={I.Plus} title="Add an item" onPress={() => (s.groups.length > 1 ? setAsking(!asking) : newItem(s.groups[0]))} testID="add-item" /> : null}
          <Btn small icon={I.Plus} title="Add a line, paper only" onPress={newPaper} testID="add-line" />
        </View>
        {asking ? <View style={{ gap: S.sm }}><Txt t="small" c="soft">In which group of the website menu?</Txt><Chips value="" options={s.groups.map((g) => [g, (groupOf(d, g) || {}).name || g])} onChange={newItem} /></View> : null}
      </Section>
      <Section title="Heading">
        {words(`s:${s.id}:title`, 'Heading')}
        <Seg options={[['small', 'Small heading'], ['big', 'Big heading']]} value={s.look === 'big' ? 'big' : 'small'} onChange={(v) => put((x) => { x.look = v; })} />
        {words(`s:${s.id}:sub`, 'Second word or line (optional)', 'For example Tail or Coffee')}
        <Choose label="Where the second word goes" value={s.subStyle || 'none'} options={SUB_PLACES} onChange={(v) => put((x) => { x.subStyle = v; })} last />
      </Section>
      <Section title="Place on the paper" gap={S.sm}>
        <Seg options={[['left', 'Left column'], ['right', 'Right column']]} value={sideOf(s)} onChange={(v) => put((x) => { x.column = v; })} />
        <Nudge label="Extra space above" value={s.gap || 0} unit="mm" min={-20} max={60} onChange={(v) => put((x) => { x.gap = v; }, `gap:${s.id}`)} />
        <Toggle title="Show it on the paper" value={s.show !== false} onChange={(v) => put((x) => { x.show = v; })} last />
      </Section>
      <Section title="Price columns" gap={S.lg}>
        {s.cols.map((c, j) => (
          <View key={j} style={{ gap: S.sm }}>
            {words(`s:${s.id}:c${j}`, `Name of column ${j + 1}`, 'Empty: no name')}
            <Txt t="small" c="soft">Shows these sizes from the website</Txt>
            <Chips many options={sizes.map((x) => [x, x || 'Without a size name'])} value={(c.from || []).map((f) => sizes.find((x) => lc(x) === lc(f))).filter((x) => x !== undefined)} onChange={(v) => put((x) => { x.cols[j].from = v; })} />
            {s.cols.length > 1 ? <Btn small kind="bad" title="Take this column off" onPress={() => put((x) => dropColumn(x, j))} style={{ alignSelf: 'flex-start' }} /> : null}
            {j < s.cols.length - 1 ? <Line style={{ marginTop: S.sm }} /> : null}
          </View>))}
        <Nudge label="Width of a price column" value={Number(s.priceWidth) || Number(d.printMenu.page.priceWidth) || 17} unit="mm" min={5} max={60} onChange={(v) => put((x) => { x.priceWidth = v; }, `pw:${s.id}`)} last />
        <Btn icon={I.Plus} title="Add a price column" disabled={s.cols.length >= 4} onPress={() => put((x) => { x.cols.push({ label: 'Large', from: ['Large'] }); })} style={{ alignSelf: 'flex-start' }} />
      </Section>
      <Section title="Groups of the website menu" note={s.groups.length ? 'Items of the chosen groups show here with their website prices' : 'Nothing chosen: this section is on the paper only'}>
        <Chips many options={groupsOf(d).map((g) => [g.id, g.name])} value={s.groups} onChange={(v) => put((x) => { x.groups = v; })} />
      </Section>
      <Btn kind="bad" icon={I.Trash2} title="Take this section off the paper" onPress={drop} style={{ alignSelf: 'flex-start' }} />
    </>
  );
}
// The way to a text's own size, font and colour.
export const Look = ({ open, id, name }) => <IconBtn icon={I.Type} label={`Size, font and colour: ${name}`} onPress={() => open({ p: 'text', key: id })} />;

export function LinePanel({ d, at, back, open }) {
  const s = sectionOf(d, at.id); const i = s.rows.findIndex((r) => r.id === at.row); const r = s.rows[i];
  const it = itemOf(d, r); const name = rowName(d, r);
  const put = (fn, key) => edit((x) => { const sec = sectionOf(x, s.id); fn(sec.rows.find((y) => y.id === r.id), sec, x); }, key);
  const drop = async () => {
    const both = r.item && !r.extra && it;
    if (both && !await ask(`Delete "${it.name}" from the website menu and the paper?`, 'To keep it on the website, take it only off the paper instead.', 'Delete it')) return;
    back(); edit((x) => { const sec = sectionOf(x, s.id); dropRow(x, sec, sec.rows.find((y) => y.id === r.id)); });
  };
  const nk = `r:${r.id}:n`;
  return (
    <>
      <PanelTop title={name || 'Line'} note={r.extra && it ? `An extra line for ${it.name}` : `In ${sectionTitle(s)}`} onBack={back} right={<Arrows i={i} n={s.rows.length} name={name} onMove={(by) => put((x, sec) => move(sec.rows, i, by))} />} />
      <Card style={{ gap: S.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: S.xs }}><Field style={{ flex: 1 }} label={r.item && r.name ? 'Name on the paper' : 'Name'} value={name} onChangeText={(v) => edit((x) => setWords(x, nk, v), `w:${nk}`)} testID="line-name" /><Look open={open} id={nk} name="name" /></View>
        {it ? <Toggle title="Another name on the paper" note={r.name ? `The website says ${it.name}` : 'Now the name is the same as on the website'} value={Boolean(r.name)} onChange={(v) => put((x) => { x.name = v ? name : ''; })} last /> : null}
      </Card>
      <Section title={s.cols.length > 1 ? 'Prices' : 'Price'} note={it ? 'The website menu\'s own prices: they change there too' : undefined} gap={S.md}>
        {s.cols.map((c, j) => {
          const pk = `r:${r.id}:p${j}`; const sizes = it ? it.prices || [] : [];
          return (
            <View key={j} style={{ gap: S.xs }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: S.xs }}><Field style={{ flex: 1 }} label={c.label || (s.cols.length > 1 ? `Price ${j + 1}` : 'In rupees')} value={priceText(d, r, s, j)} keyboardType={r.item ? 'number-pad' : 'default'} onChangeText={(v) => edit((x) => setWords(x, pk, v), `w:${pk}`)} /><Look open={open} id={pk} name="price" /></View>
              {it && (sizes.length > 1 || r.extra) ? <Choose label="Which size" value={r.from[j] === undefined || r.from[j] === null ? 'auto' : r.from[j]} options={[['auto', 'Found by itself'], ...sizes.map((p) => [p.label, p.label || 'Without a size name']), [NONE, 'Leave it empty']]} onChange={(v) => put((x) => { for (let q = 0; q < j; q += 1) if (x.from[q] === undefined) x.from[q] = null; x.from[j] = v === 'auto' ? null : v; })} last /> : null}
            </View>);
        })}
      </Section>
      <Card>
        <Toggle title="Show on the paper" value={!r.hide} onChange={(v) => put((x) => { x.hide = !v; })} last={!it} />
        {it ? <Toggle title="Show on the website" value={!it.hidden} onChange={(v) => edit((x) => { itemOf(x, r).hidden = !v; })} last /> : null}
      </Card>
      <Btn kind="bad" icon={I.Trash2} title={r.item && !r.extra ? 'Delete from website and paper' : 'Take this line off'} onPress={drop} style={{ alignSelf: 'flex-start' }} />
    </>
  );
}
