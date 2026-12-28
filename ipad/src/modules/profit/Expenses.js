// The expenses from Billing in three heaps, so that nothing is taken off twice.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { useLive } from '../../core/live';
import { post } from '../../core/api';
import { addDays, dayName, today } from '../../core/format';
import { act, Card, Chips, Columns, Empty, Icons as I, Load, Pill, Row, Section, Seg, Sheet, Toggle, Txt } from '../../ui';
import { API, Fact, Label, money, reloadAll, useKept } from './bits';

const HEAP = { food: ['Ingredients', 'Milk, coffee, cakes you buy ready. The recipes already count them.', 'plain'], fixed: ['Monthly cost', 'Wages, rent, the electricity bill. The monthly costs already count them.', 'blue'], other: ['Other', 'Repairs, cups, decorations. Taken off the profit on the day it was paid.', 'warn'] };

// A supplier's bill with things from more than one heap is counted line by line.
const split = (e) => (e.parts ? Object.entries(HEAP).filter(([k]) => k !== e.kind && e.parts[k] > 0).map(([k, h]) => `${money(e.parts[k])} of it counts as ${h[0].toLowerCase()}`).join(', ') : '');

export default function Expenses({ onPath }) {
  const [days, setDays] = useState(29); const [show, setShow] = useState('all'); const [open, setOpen] = useState(null);
  const path = `${API}/expenses?from=${addDays(today(), -days)}&to=${today()}`; const live = useLive(path, 120); const { data } = useKept(live);
  useEffect(() => onPath(path), [path, onPath]);
  return (
    <>
      <Seg options={[[6, '7 days'], [29, '30 days'], [89, '90 days']]} value={days} onChange={setDays} />
      <Load of={{ ...live, data }} rows={5}>{(d) => {
        const rows = d.rows.filter((r) => show === 'all' || r.kind === show);
        return (
          <Columns
            left={<Section title="Expenses" note="Written in Billing. Press one to move it to another heap." gap={S.sm}>
              <Chips value={show} onChange={setShow} options={[['all', 'All'], ...Object.entries(HEAP).map(([k, h]) => [k, h[0]])]} />
              {rows.length ? <View>{rows.map((e, i) => <Row key={e.id} last={i === rows.length - 1} title={e.what} sub={[`${dayName(e.day)}${e.name ? `, ${e.name}` : ''}`, split(e)].filter(Boolean).join('. ')} value={money(e.amount)} right={<Pill text={HEAP[e.kind][0]} tone={HEAP[e.kind][2]} style={{ alignSelf: 'center' }} />} onPress={() => setOpen(e)} testID={`expense-${i}`} />)}</View> : <Empty icon={I.Wallet} title={d.rows.length ? 'Nothing in this heap' : 'No expenses in this time'} text={d.rows.length ? 'Choose All to see the others.' : 'Expenses that you or the staff write in Billing show here.'} action={d.rows.length ? 'Show all' : undefined} onAction={() => setShow('all')} />}
            </Section>}
            right={<Card style={{ gap: S.lg }} testID="heaps">
              <Txt t="head">What happens with them</Txt>
              {Object.entries(HEAP).map(([k, h]) => <View key={k} style={{ gap: S.xxs }}><Fact label={h[0]} value={money(d.sums[k])} style={{ flexBasis: 'auto' }} /><Txt t="small" c="soft">{h[1]}</Txt></View>)}
              <Txt t="small" c="faint">They are sorted by their words. Until your first recipe is written, the money for ingredients is taken off as it was paid.</Txt>
            </Card>} />);
      }}</Load>
      <Sort e={open} onClose={() => setOpen(null)} />
    </>
  );
}
function Sort({ e, onClose }) {
  const [kind, setKind] = useState(''); const [same, setSame] = useState(true); const now = kind || (e ? e.kind : 'other');
  const close = () => { setKind(''); setSame(true); onClose(); };
  const save = async () => { const r = await act(async () => { await post(`${API}/expenses/${e.id}`, { kind: now, same }); await reloadAll(); }, 'Moved'); if (r) close(); };
  return (
    <Sheet open={Boolean(e)} onClose={close} title={e ? e.what : ''} action="Save" onAction={save}>
      {e ? <><View><Txt t="figure">{money(e.amount)}</Txt><Txt t="small" c="soft">{dayName(e.day)}{e.name ? `, written by ${e.name}` : ''}{e.note ? `. ${e.note}` : ''}</Txt></View>
        <View style={{ gap: S.sm }}><Label>What was it for?</Label><Chips value={now} onChange={setKind} options={Object.entries(HEAP).map(([k, h]) => [k, h[0]])} /><Txt t="small" c="soft">{HEAP[now][1]}</Txt></View>
        <Toggle last title={`The same for every "${e.what}"`} note="Also for the ones that come later" value={same} onChange={setSame} /></> : null}
    </Sheet>
  );
}
