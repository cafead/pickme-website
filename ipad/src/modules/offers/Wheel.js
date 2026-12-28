// Santa's wheel: on or off, which rules, the limits, and every spin with what it gave away.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { S, useC } from '../../core/theme';
import { post, put } from '../../core/api';
import { change, refresh } from '../../core/live';
import { num, plural, rs } from '../../core/format';
import { useNav } from '../../nav/context';
import { act, ask, Btn, Card, Chips, Columns, Empty, Field, Icons as I, Load, Pill, Press, Row, Section, Sheet, Toggle, Txt } from '../../ui';
import { Figures, More, tell } from '../customers/bits';
import { average, isDiscount, moment, SPIN, spinName, spinState } from './data';
import WheelArt from './WheelArt';

const RULES = {
  discount: ['Discount before paying', 'Every spin wins 5%, 10% or 50% off. In the app at checkout, or shown to the staff at the cafe.'],
  cashback: ['Cashback after paying', 'One spin for each paid app order. Half of them win; the prize comes as points.'],
};
export default function Wheel({ live }) {
  const { go } = useNav();
  const [limits, setLimits] = useState(false); const [give, setGive] = useState(null);
  const save = async (x, ok) => { const r = await act(() => put(SPIN, x), ok); if (r && r.ok) { change(SPIN, (d) => ({ ...d, on: r.on, rules: r.rules, maxRs: r.maxRs, days: r.days })); refresh(SPIN); } return r; };
  const flip = async (on) => { if (on && !(await ask('Turn the wheel on?', 'Customers see it in the app and win real money off from now on.', 'Turn it on', { bad: false, no: 'Leave it off' }))) return; await save({ on }, on ? 'The wheel is on' : 'The wheel is off'); };
  const rules = async (to) => { if (await ask(`Change to "${RULES[to][0]}"?`, `${RULES[to][1]} It counts from now on for every customer.`, 'Change the rules', { bad: false, no: 'Keep it as it is' })) await save({ rules: to }, 'The rules are changed'); };
  return (
    <Load of={live} rows={6}>{(w) => {
      const now = isDiscount(w); const odds = now ? w.odds2 : w.odds; const T1 = w.totals; const T2 = w.totals2; const owed = w.rows.filter((r) => r.owed && !r.reversed);
      return (
        <>
          <Columns left={<>
            <Card style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.xl }}>
              <WheelArt odds={odds} off={!w.on} />
              <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260 }}>
                <Toggle title={w.on ? 'The wheel is on' : 'The wheel is off'} note={w.on ? RULES[now ? 'discount' : 'cashback'][1] : 'Customers do not see it.'} value={w.on} onChange={flip} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, paddingTop: S.md }}>{odds.map((o) => <Odd key={o.tier} o={o} discount={now} />)}</View>
              </View>
            </Card>
            {owed.length ? <Section title="To give by hand" note="No points could be given by themselves: there was no phone number on the order, or points were switched off."><View>{owed.map((r, i) => <Row key={r.id} last={i === owed.length - 1} icon={I.Gift} tone="bad" title={`${rs(r.amount)} for ${r.name || 'a guest'}`} sub={[r.phone, r.order, moment(r.at)].filter(Boolean).join(', ')} lines={2} onPress={r.order ? () => go('orders', 'order', { id: r.order }) : undefined} right={<Btn small title="Mark as given" label={`Mark ${rs(r.amount)} as given`} onPress={() => setGive(r)} testID={`give-${r.id}`} />} />)}</View></Section> : null}
            <Section title="Rules"><View accessibilityRole="radiogroup" style={{ gap: S.sm }}>{Object.keys(RULES).map((k) => <RuleRow key={k} on={(k === 'discount') === now} title={RULES[k][0]} text={`${RULES[k][1]} Gives away about ${average(k === 'discount' ? w.odds2 : w.odds).toFixed(1)}% on average.`} onPress={() => rules(k)} id={k} />)}</View></Section>
          </>}
          right={<>
            {T2.spins || now ? <Section title="Discount spins"><Figures min={104} items={[{ label: 'Spins', value: T2.spins }, { label: 'Used', value: T2.used, sub: T2.spins ? `${Math.round((T2.used / T2.spins) * 100)}%` : '' }, { label: 'On app orders', value: T2.orders, sub: `${rs(T2.amount)} off` }, { label: 'At the cafe', value: T2.cafe, sub: 'taken off on the bill' }]} /><Txt t="small" c="soft">Used so far: {T2.count.p50 || 0} at 50%, {T2.count.p10 || 0} at 10%, {T2.count.p5 || 0} at 5%.</Txt></Section> : null}
            {T1.spins || !now ? <Section title="Cashback spins"><Figures min={104} items={[{ label: 'Spins', value: T1.spins }, { label: 'Points given', value: T1.points }, { label: 'To give by hand', value: T1.owed, format: rs }]} /><Txt t="small" c="soft">{T1.count.p50 || 0} at 50%, {T1.count.p10 || 0} at 10%, {T1.count.p5 || 0} at 5%, {T1.count.again || 0} without a prize.</Txt></Section> : null}
            <Section title="Limits" action="Change" onAction={() => setLimits(true)}><View><Row title="Most one spin can give" value={w.maxRs ? rs(w.maxRs) : 'No limit'} last={now} />{now ? null : <Row title="Days to spin after paying" value={num(w.days)} last />}</View></Section>
          </>} />
          <Section title="Every spin" note={w.rows.length >= 300 ? 'The newest 300.' : undefined}><Spins rows={w.rows} /></Section>
          <Limits open={limits} onClose={() => setLimits(false)} w={w} save={save} discount={now} />
          <Give r={give} onClose={() => setGive(null)} />
        </>
      );
    }}</Load>
  );
}
const Odd = ({ o, discount }) => <Pill tone={o.percent === 50 ? 'gold' : o.percent ? 'ok' : 'plain'} text={`${o.percent ? `${o.percent}% ${discount ? 'off' : 'back'}` : 'Try again'}: ${o.chances} in 100`} />;
function RuleRow({ on, title, text, onPress, id }) {
  const C = useC();
  return (
    <Press still role="radio" state={{ checked: on }} label={title} onPress={on ? undefined : onPress} testID={`rules-${id}`} style={{ flexDirection: 'row', gap: S.md, paddingVertical: S.sm }}>
      {on ? <I.CircleCheck size={22} color={C.goldText} /> : <I.Circle size={22} color={C.faint} />}
      <View style={{ flex: 1 }}><Txt t="strong">{title}</Txt><Txt t="small" c="soft">{text}</Txt></View>
    </Press>
  );
}
function Spins({ rows }) {
  const [only, setOnly] = useState('');
  const { go } = useNav();
  if (!rows.length) return <Empty icon={I.Gift} title="Nobody has spun yet" text="Spins show here with the prize and whether it was used." />;
  const list = rows.filter((r) => ({ '': true, order: Boolean(r.order || (r.used && r.used.kind === 'order')), cafe: r.where === 'cafe', big: r.percent >= 10, unused: r.v === 2 && !r.used })[only]);
  return (
    <>
      <Chips options={[['', 'All'], ['order', 'On orders'], ['cafe', 'At the cafe'], ['big', '10% and 50%'], ['unused', 'Not used']]} value={only} onChange={setOnly} />
      {list.length ? <More key={only} list={list} step={12} what="older spins">{(r, i, last) => {
        const [word, tone] = spinState(r); const order = r.order || (r.used && r.used.kind === 'order' && r.used.id);
        return <Row key={r.id} last={last} title={r.name || r.phone || 'A guest'} sub={[moment(r.at), order || (r.where === 'cafe' ? 'at the cafe' : ''), r.givenNote].filter(Boolean).join(', ')} right={<View style={{ alignItems: 'flex-end', gap: S.xxs }}><Txt t="strong" c={r.percent === 50 ? 'goldText' : 'ink'}>{spinName(r)}{r.amount ? `, ${rs(r.amount)}` : ''}</Txt><Pill text={word} tone={tone} /></View>} onPress={order ? () => go('orders', 'order', { id: order }) : undefined} />;
      }}</More> : <Txt c="soft">No spins of this kind yet.</Txt>}
    </>
  );
}
function Limits({ open, onClose, w, save, discount }) {
  const [max, setMax] = useState(''); const [days, setDays] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setMax(w.maxRs ? String(w.maxRs) : ''); setDays(String(w.days)); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = Number(max || 0); const d = Number(days); const badMax = n > 100000 ? 'At most Rs 1,00,000.' : ''; const badDays = !discount && !(d >= 1 && d <= 60) ? 'From 1 to 60 days.' : '';
  const go = async () => { if (badMax || badDays) return; setBusy(true); const r = await save({ maxRs: n, ...(discount ? {} : { days: d }) }); setBusy(false); if (r) { onClose(); tell('The limits are saved'); } };
  return (
    <Sheet open={open} onClose={onClose} title="Limits of the wheel" action="Save" onAction={go} busy={busy} actionOff={Boolean(badMax || badDays)}>
      <Field label="Most one spin can give (Rs)" value={max} onChangeText={(t) => setMax(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoFocus error={badMax} hint={n ? `A 50% win on a Rs 5,000 order gives ${rs(Math.min(2500, n))}.` : 'Empty means no limit: a 50% win on a Rs 5,000 order gives Rs 2,500.'} testID="wheel-max" />
      <Chips options={[['', 'No limit'], ['200', 'Rs 200'], ['500', 'Rs 500'], ['1000', 'Rs 1,000']]} value={max} onChange={setMax} />
      {discount ? <Txt t="small" c="faint">It holds for app orders. At the cafe the staff take the discount off on the bill.</Txt> : <Field label="Days to spin after paying" value={days} onChangeText={(t) => setDays(t.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" error={badDays} hint={`The customer can spin for ${plural(d || 0, 'day')} after paying.`} testID="wheel-days" />}
    </Sheet>
  );
}
function Give({ r, onClose }) {
  const { go: open } = useNav();
  const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (r) setNote(''); }, [r]);
  const go = async () => { setBusy(true); const ok = await act(() => post(`/api/admin/spin/${r.id}/paid`, { note: note.trim() })); setBusy(false); if (ok) { refresh(SPIN); onClose(); tell('Marked as given'); } };
  return (
    <Sheet open={Boolean(r)} onClose={onClose} title="Cashback given" action="Mark as given" onAction={go} busy={busy}>
      {r ? <><Txt>{rs(r.amount)} for {r.name || 'a guest'}{r.order ? `, order ${r.order}` : ''}. Mark it only after the guest has the money or the points.</Txt><Field label="How was it given? (optional)" value={note} onChangeText={setNote} maxLength={120} placeholder="Cash at the counter" testID="give-note" />{r.phone ? <><Txt t="small" c="soft">Not given yet? Add it as points to {r.phone}, then come back and mark it here.</Txt><Btn icon={I.Star} title="Give as points" onPress={() => { onClose(); open('customers', 'customer', { phone: r.phone }); }} style={{ alignSelf: 'flex-start' }} testID="give-points" /></> : <Txt t="small" c="soft">There is no phone number on it, so it cannot be given as points.</Txt>}</> : null}
    </Sheet>
  );
}
