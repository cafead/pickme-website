// The shopping list: what is low, what the staff asked for, what is on its way. A thing that arrives goes straight into the count.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { S, useC } from '../../core/theme';
import { ago, plural } from '../../core/format';
import { useNav } from '../../nav/context';
import { Btn, Card, Chips, Columns, Empty, Load, Press, Row, Screen, Section, Txt, Icons as I } from '../../ui';
import { amount, leftText, mark, shopping, stateOf, usePerson, useSupplies } from './data';
import { AmountSheet, EditSheet, NeedSheet } from './Sheets';
import { SendList } from './SendList';
import { Jar } from './Jar';

const NONE = 'Not written where';
function Thing({ r, last, onArrived, onAdd, push }) {
  const C = useC();
  const { width } = useNav(); const person = usePerson(); const i = r.item; const need = r.need;
  const side = width >= 700 && Boolean(i); // a thing without a count has three buttons: they go under its name
  const why = [i ? leftText(i) : '', need ? `${person(need.byName, true)} asked ${ago(need.at)}` : ''].filter(Boolean).join('. ');
  const buttons = (
    <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap', marginLeft: side ? 0 : 24 + S.md }}>
      <Btn small icon={I.Check} title="Mark ordered" label={`Mark ${r.name} as ordered`} onPress={() => mark(r, 'ordered', `${r.name} is marked as ordered`)} testID={`ordered-${r.name}`} />
      {i ? <Btn small icon={I.Truck} title="It arrived" label={`${r.name} arrived`} onPress={() => onArrived(i)} testID={`arrived-${r.name}`} />
        : <><Btn small title="Bought" label={`${r.name} is bought, take it off`} onPress={() => mark(r, 'done', `${r.name} is off the list`)} testID={`bought-${r.name}`} /><Btn small title="Keep in stock" label={`Add ${r.name} to the supplies`} onPress={() => onAdd(r)} /></>}
      {i && need && !['low', 'out'].includes(stateOf(i)) ? <Btn small title="Not needed" label={`${r.name} is no longer needed`} onPress={() => mark(r, 'done', `${r.name} is off the list`)} /> : null}
    </View>
  );
  const text = <View style={{ flex: 1, gap: 1 }}><Txt t="strong" numberOfLines={2}>{r.name}</Txt><Txt t="small" c={i ? { out: 'bad', low: 'warn' }[stateOf(i)] || 'soft' : 'soft'}>{i && i.buy ? <Txt t="small" c="goldText" style={{ fontWeight: '600' }}>{`Buy ${amount(i.buy, i.unit)}. `}</Txt> : null}{why}</Txt>{need && need.note ? <Txt t="small" c="soft">{need.note}</Txt> : null}</View>;
  const st = { flexDirection: 'row', alignItems: 'center', gap: S.md };
  return (
    <View style={{ ...(side ? st : {}), gap: S.sm, paddingVertical: S.md, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: C.line }}>
      {i ? <Press still onPress={() => push('item', { id: i.id })} label={`${r.name}, ${why}. Open it`} style={{ ...st, flex: side ? 1 : undefined, minHeight: 44 }}><Jar item={i} w={24} />{text}</Press> : <View style={{ ...st, flex: side ? 1 : undefined, minHeight: 44 }}><View style={{ width: 24, alignItems: 'center' }}><I.Megaphone size={20} color={C.goldText} /></View>{text}</View>}
      {buttons}
    </View>
  );
}
export default function Shopping({ back, push }) {
  const live = useSupplies(); const person = usePerson();
  const { go } = useNav();
  const [place, setPlace] = useState('all'); const [send, setSend] = useState(false); const [job, setJob] = useState(null); const [need, setNeed] = useState(null); const [add, setAdd] = useState(null);
  const s = shopping(live.data);
  const places = [...new Set(s.buy.map((r) => r.where).filter(Boolean))].sort();
  const here = place === 'all' || !(places.includes(place) || place === NONE) ? 'all' : place;
  const buy = s.buy.filter((r) => here === 'all' || (r.where || NONE) === here);
  const act = { push, onArrived: (item) => setJob({ kind: 'arrived', item }), onAdd: (r) => setAdd({ item: null, name: r.name, note: r.need.note, need: r }) };
  return (
    <Screen title="Shopping list" back={back} live={live} testID="shopping" note={live.data ? (s.all.length ? [s.buy.length ? `${plural(s.buy.length, 'thing')} to buy` : 'Everything is ordered', s.ordered.length ? `${s.ordered.length} on the way` : ''].filter(Boolean).join(', ') : 'Nothing to buy right now') : undefined}
      actions={<><Btn icon={I.Plus} title="Add a thing" onPress={() => setNeed({ item: null })} testID="add-need" />{s.buy.length ? <Btn kind="main" icon={I.Send} title="Send the list" onPress={() => setSend(true)} testID="send-list" /> : null}</>}>
      {places.length ? <Chips options={[['all', 'Everywhere'], ...places, ...(s.buy.some((r) => !r.where) ? [NONE] : [])]} value={here} onChange={setPlace} /> : null}
      <Load of={live} rows={6}>{(d) => (
        <Columns share={1.7}
          left={<Section title="To buy" gap={0} testID="to-buy">{buy.length ? buy.map((r, k) => <Thing key={r.key} r={r} last={k === buy.length - 1} {...act} />) : <Empty icon={I.CircleCheck} title={s.ordered.length ? 'Everything is ordered' : 'Nothing to buy'} text="Things that reach their low level come here by themselves, and so does everything the staff ask for." action={d.items.some((i) => i.low) ? 'Add a thing' : 'Set the low levels'} onAction={() => (d.items.some((i) => i.low) ? setNeed({ item: null }) : go('stock', 'main', { tab: 'supplies' }))} style={{ paddingVertical: S.lg }} />}</Section>}
          right={<>
            <Section title="On its way" gap={0}>{s.ordered.length ? s.ordered.map((r, k) => <Slim key={r.key} r={r} last={k === s.ordered.length - 1} {...act} />) : <Txt t="small" c="soft">What you mark as ordered waits here until it arrives.</Txt>}</Section>
            {s.done.length ? <Section title="Off the list in the last two days" gap={0}>{s.done.slice(0, 12).map((n, k, a) => <Row key={n.id} icon={I.Check} tone="ok" title={n.text} sub={`${person(n.doneBy || n.byName, true)}, ${ago(n.doneAt)}`} last={k === a.length - 1} />)}</Section> : null}
          </>} />)}</Load>
      <SendList open={send} rows={buy} onClose={() => setSend(false)} />
      <AmountSheet job={job} onClose={() => setJob(null)} />
      <NeedSheet job={need} data={live.data} onClose={() => setNeed(null)} />
      <EditSheet job={add} data={live.data} onClose={() => setAdd(null)} onAdded={(id) => { const r = add.need; mark(r, 'done'); push('item', { id }); }} />
    </Screen>
  );
}
// In the narrow column the words come first and the buttons under them.
function Slim({ r, last, onArrived, push }) {
  const C = useC(); const person = usePerson(); const i = r.item;
  const words = <><Txt t="strong">{r.name}</Txt><Txt t="small" c="soft">{`${i && i.buy ? `${amount(i.buy, i.unit)}. ` : ''}${person(r.need.statusBy || r.need.byName, true)}, ${ago(r.need.statusAt || r.need.at)}${r.need.note ? `. ${r.need.note}` : ''}`}</Txt></>;
  return (
    <View style={{ gap: S.sm, paddingVertical: S.md, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: C.line }}>
      {i ? <Press still onPress={() => push('item', { id: i.id })} label={`${r.name}, open it`} style={{ minHeight: 40, justifyContent: 'center' }}>{words}</Press> : <View>{words}</View>}
      <View style={{ flexDirection: 'row', gap: S.sm }}>{i ? <Btn small icon={I.Truck} title="It arrived" label={`${r.name} arrived`} onPress={() => onArrived(i)} testID={`arrived-${r.name}`} /> : <Btn small title="It is here" label={`${r.name} is here`} onPress={() => mark(r, 'done', `${r.name} is off the list`)} testID={`bought-${r.name}`} />}<Btn small title="Not ordered" label={`${r.name} is not ordered after all`} onPress={() => mark(r, 'open', 'Back on the list')} /></View>
    </View>
  );
}
