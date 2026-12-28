// The points of everybody: what customers hold, what was given and used, and every change with its reason.
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { useLive } from '../../core/live';
import { addDays, dayOf, num, rs, today } from '../../core/format';
import { useNav } from '../../nav/context';
import { Bars, Btn, Chips, Columns, Empty, Field, Icons as I, Load, Row, Section, Seg, Sheet, Split, Txt } from '../../ui';
import { date, nameOf, phone10, pointDays, points, useRules, WHAT, worth } from './data';
import { Figures, Ledger, Rules } from './bits';

const FROM = ['earn', 'birthday', 'cashback', 'referral', 'adjust'];
const FROM_NAME = { earn: 'Orders', birthday: 'Birthdays', cashback: 'Santa\'s wheel', referral: 'Referrals', adjust: 'By hand' };
export default function Points({ people, ledger, open }) {
  const rules = useRules(); const { go } = useNav();
  const [days, setDays] = useState(30); const [kind, setKind] = useState(''); const [look, setLook] = useState(false);
  const from = addDays(today(), 1 - days);
  const sum = useLive(`/api/admin/summary?from=${from}&to=${today()}`, 120);
  const everyone = useMemo(() => { const m = new Map(); if (people.data) { people.data.guests.forEach((g) => m.set(g.phone, { ...g, guest: true, id: `p${g.phone}`, name: '' })); people.data.customers.forEach((c) => c.phone && m.set(c.phone, c)); } return m; }, [people.data]);
  const top = [...everyone.values()].filter((c) => c.points > 0).sort((a, b) => b.points - a.points).slice(0, 5);
  const list = ledger.data || []; const full = list.length >= 500; const start = full && dayOf(list[list.length - 1].at) > from ? dayOf(list[list.length - 1].at) : from;
  const came = FROM.map((k) => ({ name: FROM_NAME[k], value: list.filter((l) => l.kind === k && l.amount > 0 && dayOf(l.at) >= start).reduce((s, l) => s + l.amount, 0) }));
  const kinds = Object.keys(WHAT).filter((k) => list.some((l) => l.kind === k)).map((k) => [k, FROM_NAME[k] || { spend: 'Used', refund: 'Given back', reverse: 'Taken back', closed: 'Account closed' }[k]]);
  const left = (
    <>
      <Section title="Points given and used" right={<Seg small value={days} onChange={setDays} options={[[7, '7 days'], [30, '30 days'], [365, 'A year']]} />}>
        <Load of={sum} rows={2}>{(d) => <Figures items={[
          { label: 'Held by customers now', value: d.points.owed, sub: `worth ${rs(d.points.value)}` },
          { label: 'Earned', value: d.points.earned, sub: 'orders and birthdays' }, { label: 'Used', value: d.points.spent, sub: `saved guests ${worth(d.points.spent, rules)}` }]} />}</Load>
        <Load of={ledger} rows={3}>{(l) => (l.length ? <View style={{ gap: S.sm }}><Txt t="small" c="soft">Points given each day, last 14 days</Txt><Bars rows={pointDays(l)} height={140} format={num} name="Points given each day" /></View> : null)}</Load>
      </Section>
      {top.length ? <Section title="Most points">{<View>{top.map((c, i) => <Row key={c.id} last={i === top.length - 1} title={nameOf(c)} sub={c.guest ? 'No account' : c.name ? c.phone : ''} value={num(c.points)} onPress={() => open(c)} lines={1} />)}</View>}</Section> : null}
    </>
  );
  const right = (
    <>
      <Section title="Look up a phone" note="As at the counter: a number is enough, no account needed."><Btn kind="main" icon={I.Phone} title="Type a phone number" onPress={() => setLook(true)} testID="lookup-open" /></Section>
      {came.some((x) => x.value) ? <Section title="Where points came from" note={`Since ${date(`${start}T06:00:00Z`)}`}><Split parts={came} format={num} /></Section> : null}
      <Rules title="The rules now" onDoor={() => go('site', 'main', { panel: 'loyalty', stamp: Date.now() })} lines={rules.on ? [
        `An order gives ${rules.percent || 0}% of what was paid.`, `1 point is worth ${worth(1, rules)}, to use from ${points(rules.minSpend || 0)}.`,
        `Points last ${rules.expiryMonths || 0} months.`, rules.birthdayPoints ? `A birthday gives ${rules.birthdayPoints} points for ${rules.birthdayDays} days.` : '',] : ['Points are switched off on the website.']} />
      <LookUp open={look} onClose={() => setLook(false)} onFound={(phone) => { setLook(false); open(everyone.get(phone) || { guest: true, phone }); }} />
    </>
  );
  return (
    <>
      <Columns left={left} right={right} />
      <Section title="Every change" note={full ? 'The newest 500. Older ones are on each customer\'s page.' : undefined}>
        <Load of={ledger} empty={(l) => (l.length ? null : <Empty icon={I.Star} title="No points yet" text={`They start with the first order that is done: ${rules.percent || 0}% of what was paid.`} />)}>{(l) => (
          <>
            {kinds.length > 1 ? <Chips options={[['', 'All'], ...kinds]} value={kind} onChange={setKind} /> : null}
            <Ledger key={kind} list={l.filter((x) => !kind || x.kind === kind)} who={(x) => nameOf(everyone.get(x.phone) || { phone: x.phone })} onPick={(x) => open(everyone.get(x.phone) || { guest: true, phone: x.phone })} />
          </>)}</Load>
      </Section>
    </>
  );
}
function LookUp({ open, onClose, onFound }) {
  const [v, setV] = useState(''); const [tried, setTried] = useState(false);
  React.useEffect(() => { if (open) { setV(''); setTried(false); } }, [open]);
  const p = phone10(v); const go = () => { if (p.length === 10) onFound(p); else setTried(true); };
  return (
    <Sheet open={open} onClose={onClose} title="Look up a phone" action="Look up" onAction={go}>
      <Field label="Phone number" value={v} onChangeText={setV} keyboardType="phone-pad" autoFocus placeholder="98XXXXXXXX" error={tried && p.length !== 10 && 'Write all 10 digits.'} onSubmitEditing={go} testID="lookup-phone" />
    </Sheet>
  );
}
