// Everything about one supply: its picture, what can be done, how fast it goes, and who changed what. Beside the list on a
// wide screen, a page of its own on a narrow one.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S, T, useC } from '../../core/theme';
import { adLabel, ago, dayOf, time, today, weekday } from '../../core/format';
import { useLive } from '../../core/live';
import { ask, Bars, Bones, Btn, Pill, Row, Section, Txt, Icons as I } from '../../ui';
import { amount, counted, dropItem, leftText, mark, n2, shopping, stateOf, SUP, TONE, units, usedOne, usePerson } from './data';
import { byDay, drops, lasts, speed, until } from './use';
import { AmountSheet, EditSheet, NeedSheet } from './Sheets';
import { groupIcon } from './groups';
import { Jar } from './Jar';

const WORD = { out: 'None left', low: 'Running low', ok: 'Enough', unknown: 'Not counted' };
function line(r, unit, person) {
  const by = person(r.byName, true) || 'The first list';
  const q = Number.isFinite(r.qty) ? amount(r.qty, unit) : '';
  return { use: `${by} used ${q}`, set: r.left > 0 ? `${by} counted ${q}` : `${by} counted: none left`, arrived: `${q} arrived, written by ${person(r.byName) || 'the first list'}`, new: `${by} put it on the list`, edit: `${by} changed the details`, need: `${by} asked for it`, ordered: `${by} marked it as ordered`, 'need-done': `${by} marked it as done`, 'need-open': `${by} put it back to buy` }[r.kind] || by;
}
const SIGN = { use: I.Minus, set: I.ListChecks, arrived: I.Truck, new: I.Plus, edit: I.Pencil, need: I.Megaphone, ordered: I.Check, 'need-done': I.CircleCheck, 'need-open': I.Undo2 };

// an average is a guess: whole numbers from 10 on, one decimal below
const rough = (n) => String(n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);
export function ItemPanel({ id, data, onGone }) {
  const C = useC();
  const live = useLive(`${SUP}/${id}/history`, 60); const person = usePerson();
  const [job, setJob] = useState(null); const [edit, setEdit] = useState(null); const [need, setNeed] = useState(null); const [all, setAll] = useState(false);
  const item = data.items.find((i) => i.id === id);
  if (!item) return null;
  const state = stateOf(item); const Icon = groupIcon(item.group);
  const rows = live.data ? live.data.rows : []; const use = drops(rows); const s = speed(use, item.left);
  const days = byDay(use); const used = Object.values(days).reduce((a, b) => a + b, 0);
  const shop = shopping(data).all.find((r) => r.key === id);
  const drop = async () => { if (await ask(`Remove ${item.name} from the list?`, 'Its count and its place on the shopping list go too. It can be added again later, but its history cannot be brought back here.', 'Remove it') && await dropItem(item) && onGone) onGone(); };
  const shown = all ? rows : rows.slice(0, 6);
  return (
    <>
      <Section gap={S.lg} pad={S.xl} testID="item">
        <View style={{ flexDirection: 'row', gap: S.xl, alignItems: 'center' }}>
          <Jar item={item} w={84} label={`${item.name}: ${leftText(item)}`} />
          <View style={{ flex: 1, gap: S.xs }}>
            <Pill text={WORD[state]} tone={TONE[state]} />
            <Txt style={[T.hero, { color: C.ink }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} testID="item-left">{counted(item) ? n2(item.left) : '?'}<Txt t="head" c="soft">{`  ${units(item.unit, item.left)}`}</Txt></Txt>
            <Txt t="small" c="soft">{s && s.days !== null && state !== 'out' ? `${lasts(s.days)}${s.days < 14 && s.days >= 1 ? `, until ${until(s.days)}` : ''}` : item.waiting ? 'Counted without internet, sent when it is back' : counted(item) ? `Changed ${ago(item.at)}${person(item.byName) ? ` by ${person(item.byName)}` : ''}` : 'Count it once, then the app keeps the level.'}</Txt>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          {counted(item) && item.left > 0 ? <Btn icon={I.Minus} title={`Used 1 ${item.unit}`} onPress={() => usedOne(item)} testID="used-one" /> : null}
          {counted(item) && item.left > 0 ? <Btn title="Used more" onPress={() => setJob({ kind: 'use', item })} testID="used" /> : null}
          <Btn icon={I.ListChecks} title={counted(item) ? 'Count again' : 'Count it'} onPress={() => setJob({ kind: 'set', item })} testID="recount" />
          <Btn icon={I.Truck} title="It arrived" onPress={() => setJob({ kind: 'arrived', item })} testID="arrived" />
        </View>
      </Section>

      <Section title={shop ? (shop.ordered ? 'Ordered' : 'On the shopping list') : 'Buying'} right={shop && shop.ordered ? <Pill tone="blue" icon={I.Truck} text="On its way" /> : null} gap={0}
        note={shop ? (shop.ordered ? `Marked by ${person(shop.need.statusBy || shop.need.byName)}, ${ago(shop.need.statusAt || shop.need.at)}` : shop.need ? `${person(shop.need.byName, true)} asked ${ago(shop.need.at)}${shop.need.note ? `: ${shop.need.note}` : ''}` : 'Because it is at or under its low level') : undefined}>
        <Row title="Running low at" value={item.low ? amount(item.low, item.unit) : 'Not set'} onPress={() => setEdit({ item })} />
        <Row title="Usually bought" value={item.buy ? amount(item.buy, item.unit) : 'Not set'} onPress={() => setEdit({ item })} />
        <Row title="Where" sub={item.where || 'Not written'} last={!item.note} />
        {item.note ? <Row title="Note" sub={item.note} lines={6} last /> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, paddingTop: S.md }}>
          {shop ? (shop.ordered ? <Btn icon={I.Undo2} title="Not ordered after all" onPress={() => mark(shop, 'open', 'Back on the shopping list')} /> : <Btn icon={I.Check} title="Mark as ordered" onPress={() => mark(shop, 'ordered', `${item.name} is marked as ordered`)} testID="order" />) : <Btn icon={I.ShoppingBasket} title="Put on the shopping list" onPress={() => setNeed({ item })} testID="need" />}
          {shop && shop.need && state !== 'low' && state !== 'out' ? <Btn title="No longer needed" onPress={() => mark(shop, 'done', 'Off the shopping list')} /> : null}
          <Btn icon={I.Pencil} title="Change the details" onPress={() => setEdit({ item })} testID="edit" />
        </View>
      </Section>

      <Section title="How fast it goes" note={s ? `About ${rough(s.perDay * 7 >= 1 ? s.perDay * 7 : s.perDay * 30)} ${units(item.unit)} a ${s.perDay * 7 >= 1 ? 'week' : 'month'}. ${live.data.used7 ? `${amount(live.data.used7, item.unit)} written as used in the last 7 days.` : ''}` : undefined}>
        {!live.data ? (live.error ? <Txt t="small" c="soft">The history needs the internet. {live.error}</Txt> : <Bones rows={2} />)
          : used ? <Bars rows={Object.keys(days).map((d) => ({ key: d, value: days[d], label: weekday(d).slice(0, 2), name: d === today() ? 'Today' : `${weekday(d)}, ${adLabel(d)}`, what: 'Used' }))} height={130} format={(v) => (v ? amount(v, item.unit) : 'Nothing')} name={`${item.name} used, the last 14 days`} />
            : <Txt t="small" c="soft">Nothing was used in the last 14 days, or nobody wrote it down. Press "Used 1 {item.unit}" each time, or count again now and then: the app sees the difference itself.</Txt>}
        {used && !s ? <Txt t="small" c="faint">After two days of counting, it also says how long the rest lasts.</Txt> : null}
      </Section>

      <Section title="What happened" action={rows.length > 6 ? (all ? 'Show less' : `Show all ${rows.length}`) : undefined} onAction={() => setAll(!all)} gap={0}>
        {!live.data ? (live.error ? <Txt t="small" c="soft">{live.error}</Txt> : <Bones rows={3} />) : !rows.length ? <Txt t="small" c="soft">Nothing yet. Every count, use and delivery is written here with the name.</Txt>
          : shown.map((r, i) => <Row key={`${r.at}${r.kind}`} icon={SIGN[r.kind] || Icon} tone={r.kind === 'arrived' ? 'ok' : r.kind === 'ordered' ? 'blue' : undefined} title={line(r, item.unit, person)} sub={[`${dayOf(r.at) === today() ? 'Today' : `${weekday(dayOf(r.at))}, ${adLabel(dayOf(r.at))}`}, ${time(r.at)}`, String(r.note || '').replace(/^SB-\d+-\d+\s*/, 'Supplier bill, ')].filter(Boolean).join('. ')} right={Number.isFinite(r.left) && ['use', 'arrived'].includes(r.kind) ? <Txt t="small" c="faint" style={{ fontVariant: ['tabular-nums'] }}>{amount(r.left, item.unit)} left</Txt> : null} last={i === shown.length - 1} />)}
      </Section>
      <Btn kind="bad" icon={I.Trash2} title="Remove from the list" onPress={drop} style={{ alignSelf: 'flex-start' }} testID="remove" />

      <AmountSheet job={job} onClose={() => setJob(null)} />
      <EditSheet job={edit} data={data} onClose={() => setEdit(null)} />
      <NeedSheet job={need} data={data} onClose={() => setNeed(null)} />
    </>
  );
}
