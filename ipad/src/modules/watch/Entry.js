// One entry: the facts, why it is listed, the bill itself, and the mark with a note. It says what was written down, never more.
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { adLabel, bsLabel, dayName, dayOf, rs, time } from '../../core/format';
import { useNav } from '../../nav/context';
import { Btn, Card, Empty, Field, Load, Pill, Row, Screen, Section, Txt, Icons as I } from '../../ui';
import { kindOf } from './kinds';
import { markSeen, pathOf } from './data';

export const whenText = (iso) => `${dayName(dayOf(iso))}, ${time(iso)}`;
const Fact = ({ label, value }) => <View accessible style={{ flexDirection: 'row', gap: S.md, minHeight: 32, alignItems: 'center' }}><Txt t="small" c="soft" style={{ width: 120 }}>{label}</Txt><Txt t="small" style={{ flex: 1, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{value}</Txt></View>;

export function Entry({ e, path }) {
  const C = useC(); const { go } = useNav(); const k = kindOf(e.kind);
  return (
    <View style={{ gap: S.lg }}>
      <Card style={{ gap: S.md }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Pill text={k.one} icon={k.icon} />{e.look ? <Pill text="Worth a look" tone="warn" /> : <Pill text="For information" />}{e.seen ? <Pill text="Seen" tone="ok" icon={I.Check} /> : null}</View>
        <View style={{ gap: S.xs }}><Txt t="head" accessibilityRole="header">{e.title}</Txt><Txt c="soft">{e.text}</Txt></View>
        <View><Fact label="When" value={`${whenText(e.at)}${bsLabel(e.day) ? ` (${bsLabel(e.day)})` : ''}`} /><Fact label="Signed in" value={e.name} />{e.facts.map(([a, b], i) => <Fact key={`${a}${i}`} label={a} value={b} />)}</View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          {e.billId ? <Btn title="Open the bill" icon={I.FileText} onPress={() => go('bills', 'bill', { id: e.billId })} testID="open-bill" /> : null}
          {e.orderId ? <Btn title="Open the order" icon={I.Receipt} onPress={() => go('orders', 'order', { id: e.orderId })} /> : null}
          {e.kind === 'cash' || e.kind === 'money' ? <Btn title="Open Money" icon={I.Wallet} onPress={() => go('money')} /> : null}
        </View>
      </Card>
      <Section title="Why it is listed" gap={S.sm}>
        {e.why.map((w) => <View key={w} style={{ flexDirection: 'row', gap: S.sm }}><View style={{ width: S.xs, height: S.xs, borderRadius: R.pill, backgroundColor: C.gold, marginTop: 8 }} /><Txt style={{ flex: 1 }}>{w}</Txt></View>)}
      </Section>
      <Mark key={e.id} e={e} path={path} />
      {e.billId ? <BillLines id={e.billId} /> : null}
    </View>
  );
}
const DRAFTS = new Map(); // a note begun and not saved stays with its entry while she looks at another one
function Mark({ e, path }) {
  const old = (e.seen && e.seen.note) || ''; const [note, put] = useState(DRAFTS.has(e.id) ? DRAFTS.get(e.id) : old); const was = useRef(old);
  const setNote = (v) => { put(v); if (v.trim() === old) DRAFTS.delete(e.id); else DRAFTS.set(e.id, v); };
  useEffect(() => { if (was.current !== old) { was.current = old; DRAFTS.delete(e.id); put(old); } }, [old, e.id]);
  const same = note.trim() === old;
  return (
    <Section title={e.seen ? 'Seen' : 'Have you looked at it?'} note={e.seen ? `${dayName(dayOf(e.seen.at))}, ${time(e.seen.at)}, by ${e.seen.by}` : 'It leaves the number beside Watch. It stays in the list.'}>
      <Field label="Your note" placeholder="For example: asked Niruta, typed twice" value={note} onChangeText={setNote} maxLength={400} multiline testID="note" hint={same ? 'Only owner logins see it.' : 'Not saved yet. It stays here while you look at other entries.'} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        {e.seen ? <Btn kind="main" title="Save the note" disabled={same} onPress={() => markSeen(path, [e.id], { note: note.trim(), done: 'Note saved' })} testID="save-note" /> : <Btn kind="main" icon={I.Eye} title={note.trim() ? 'Mark as seen with the note' : 'Mark as seen'} onPress={() => markSeen(path, [e.id], { note: note.trim() })} testID="seen" />}
        {e.seen ? <Btn title="Mark as not seen" onPress={() => markSeen(path, [e.id], { on: false })} testID="unseen" /> : null}
      </View>
    </Section>
  );
}
function BillLines({ id }) {
  const live = useLive(`/api/desk/bills/${id}`, 0);
  return (
    <Section title="What is on the bill" gap={0}>
      <Load of={live} rows={3}>{(b) => (
        <View>
          {(b.lines || []).map((l, i) => <Row key={`${l.key}${i}`} title={`${l.qty} × ${l.name}${l.label ? ` (${l.label})` : ''}`} sub={l.note || ''} value={rs(l.qty * l.price)} last={i === b.lines.length - 1} style={{ minHeight: 44 }} />)}
          {b.discount && b.discount.amount ? <Fact label="Discount" value={`${rs(b.discount.amount)} less`} /> : null}
          <Fact label="Total" value={`${rs(b.total)}, ${b.cancelled ? 'cancelled' : b.unpaid ? 'not paid yet' : `paid with ${b.payment}`}`} />
          <Fact label="Made" value={`${adLabel(dayOf(b.at))}, ${time(b.at)}${b.byName ? `, ${b.byName}` : ''}`} />
        </View>
      )}</Load>
    </Section>
  );
}
export default function EntryPage({ params, back }) {
  const path = pathOf(params); const live = useLive(path, 60);
  return <Screen title="One entry" back={back} live={live}><Load of={live} rows={6}>{(d) => { const e = d.rows.find((r) => r.id === params.id); return e ? <Entry e={e} path={path} /> : <Empty icon={I.Eye} title="This entry is no longer listed" text="The bill or the rules may have changed since." action="Back to the list" onAction={back} />; }}</Load></Screen>;
}
