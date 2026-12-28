// Counting the drawer, morning and evening: by notes (the iPad adds them up) or the whole amount at once. What is typed is
// kept until it is saved, also when the sheet is closed in the middle.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S, R, T, useC } from '../../core/theme';
import { post } from '../../core/api';
import { done, tick } from '../../core/haptic';
import { useLive } from '../../core/live';
import { act, ask, Btn, Field, IconBtn, Line, Pill, Seg, Sheet, Txt, Icons as I } from '../../ui';
import { CASH, DUTIES, NUM, RIDER, amountOf, apart, dropDraft, exact, over, reload, useDraft } from './data';

const NOTES = [1000, 500, 100, 50, 20, 10, 5];
const BLANK = { how: 'notes', n: {}, coins: '', total: '' };
const whole = (t) => { const n = amountOf(t); return n === null ? 0 : Math.floor(n); };
const totalOf = (v) => (v.how === 'total' ? amountOf(v.total) : NOTES.some((k) => v.n[k]) || v.coins ? NOTES.reduce((t, k) => t + k * whole(v.n[k]), 0) + (amountOf(v.coins) || 0) : null);

function NoteRow({ note, value, onChange }) {
  const C = useC();
  const n = whole(value);
  const step = (d) => { tick(); onChange(String(Math.max(0, n + d) || '')); };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 52 }}>
      <View style={{ width: 84, height: 34, borderRadius: R.sm, backgroundColor: C.goldSoft, alignItems: 'center', justifyContent: 'center' }}><Txt t="strong" c="goldText" style={NUM} maxFontSizeMultiplier={1.2}>Rs {note}</Txt></View>
      <View style={{ flex: 1 }} />
      <IconBtn icon={I.Minus} label={`One ${note} rupee note less`} disabled={!n} onPress={() => step(-1)} />
      <Field accessibilityLabel={`How many ${note} rupee notes`} value={value || ''} onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, 5))} keyboardType="number-pad" placeholder="0" selectTextOnFocus style={{ width: 76 }} textAlign="center" testID={`note-${note}`} />
      <IconBtn icon={I.Plus} label={`One ${note} rupee note more`} onPress={() => step(1)} testID={`note-${note}-more`} />
      <Txt t="body" c={n ? 'ink' : 'faint'} style={[NUM, { width: 96, textAlign: 'right' }]}>{exact(n * note)}</Txt>
    </View>
  );
}
function Total({ total, should, evening }) {
  const C = useC();
  const diff = total === null || should === null ? null : total - should;
  return (
    <View style={{ backgroundColor: C.card, borderRadius: R.lg, padding: S.lg, gap: S.xs }} accessibilityLiveRegion="polite">
      <Txt t="small" c="soft">Counted</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, flexWrap: 'wrap' }}>
        <Txt style={[T.hero, { color: total === null ? C.faint : C.ink }]} maxFontSizeMultiplier={1.2} testID="count-total">{total === null ? 'Rs 0' : exact(total)}</Txt>
        {diff !== null ? <Pill tone={apart(diff) ? 'bad' : 'ok'} icon={apart(diff) ? I.TriangleAlert : I.Check} text={over(diff)} style={{ alignSelf: 'center' }} /> : null}
      </View>
      {should !== null ? <Txt t="small" c="soft">{evening ? `The app expects ${exact(should)}` : `The last count left ${exact(should)}`}</Txt> : null}
    </View>
  );
}
// kind: 'open' (morning) or 'close' (evening). onAfter(kind) opens another short job from the result.
export default function CountSheet({ kind, onClose, onNext }) {
  const evening = kind === 'close';
  const cash = useLive(kind ? CASH : null, 30).data; const duties = useLive(kind ? DUTIES : null, 30).data; const rider = useLive(kind ? RIDER : null, 30).data;
  const [v, put] = useDraft(`count-${kind}`, BLANK);
  const [busy, setBusy] = useState(false);
  const [end, setEnd] = useState(null);
  const total = totalOf(v);
  const should = !cash ? null : evening ? (cash.open ? cash.open.expected : null) : cash.carry ? cash.carry.expected : null;
  const close = () => { setEnd(null); onClose(); };
  const save = async () => {
    const diff = should === null ? 0 : total - should;
    if (evening && !(await ask('Close the drawer?', `${exact(total)} counted${apart(diff) ? `, ${over(diff)}` : ', it matches'}. After this the drawer opens again with the next morning's count.`, 'Close the drawer', { bad: false, no: 'Count again' }))) return;
    setBusy(true);
    const r = await act(() => (evening ? post('/api/desk/cash/close', { counted: total }) : post('/api/desk/cash/open', { float: total })), 'The count is saved');
    setBusy(false);
    if (!r) return;
    done(); dropDraft(`count-${kind}`); reload();
    setEnd(evening ? { ...r.closed, diff: r.closed.diff, amount: r.closed.counted, against: r.closed.expected } : { amount: r.open.float, diff: r.open.carry ? r.open.carry.diff : 0, against: r.open.carry ? r.open.carry.expected : null });
  };
  if (end) return <Sheet open keeps onClose={close} title={evening ? 'The drawer is closed' : 'The drawer is open'}><Result end={end} evening={evening} onClose={close} onNext={(k) => { setEnd(null); onNext(k); }} /></Sheet>;
  return (
    <Sheet open={Boolean(kind)} keeps onClose={close} title={evening ? 'Count the evening cash' : 'Count the morning cash'} action={evening ? 'Close the drawer' : 'Open'} onAction={save} actionOff={total === null} busy={busy}>
      <Total total={total} should={should} evening={evening} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <Seg value={v.how} onChange={(how) => put({ how })} options={[['notes', 'Count the notes'], ['total', 'Type the total']]} />
        <View style={{ flex: 1 }} />
        {total !== null ? <Btn kind="quiet" small title="Start again" onPress={() => dropDraft(`count-${kind}`)} /> : null}
      </View>
      {v.how === 'total' ? <Field label="Rupees in the drawer" value={v.total} onChangeText={(t) => put({ total: t })} keyboardType="decimal-pad" autoFocus testID="count-typed" /> : (
        <View>
          {NOTES.map((k, i) => <React.Fragment key={k}>{i ? <Line /> : null}<NoteRow note={k} value={v.n[k]} onChange={(t) => put({ n: { ...v.n, [k]: t } })} /></React.Fragment>)}
          <Line />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 60 }}>
            <View style={{ flex: 1 }}><Txt t="strong">Coins and the rest</Txt><Txt t="small" c="faint">In rupees, all together</Txt></View>
            <Field accessibilityLabel="Coins and the rest, in rupees" value={v.coins} onChangeText={(t) => put({ coins: t })} keyboardType="decimal-pad" placeholder="0" style={{ width: 120 }} textAlign="right" testID="note-coins" />
          </View>
        </View>)}
      {evening && duties && !duties.deposit.count ? <Reminder text="No deposit is written down today. If the collector came, add it before you close." button="Add the deposit" onPress={() => onNext('dep')} /> : null}
      {evening && rider && rider.total > 0 ? <Reminder text={`${exact(rider.total)} from deliveries is still with the rider. Take it first, so it is counted today.`} /> : null}
    </Sheet>
  );
}
function Reminder({ text, button, onPress }) {
  const C = useC();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.warnSoft, borderRadius: R.md, padding: S.md }}><I.Info size={18} color={C.warn} /><Txt t="small" style={{ flex: 1 }}>{text}</Txt>{button ? <Btn small title={button} onPress={onPress} /> : null}</View>;
}
function Result({ end, evening, onClose, onNext }) {
  const C = useC();
  const off = apart(end.diff);
  return (
    <View style={{ gap: S.lg, alignItems: 'center', paddingVertical: S.lg }}>
      <View style={{ width: 72, height: 72, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: off ? C.badSoft : C.okSoft }}>{off ? <I.TriangleAlert size={32} color={C.bad} /> : <I.Check size={34} color={C.ok} />}</View>
      <Txt t="figure" center>{off ? over(end.diff) : evening ? 'The cash matches' : `${exact(end.amount)} to start with`}</Txt>
      <Txt c="soft" center style={{ maxWidth: 420 }}>{off ? `${exact(end.amount)} counted, and it should be ${exact(end.against)}. It is written in the day's log. ${end.diff < 0 ? 'An expense, a deposit or cash handed to you may not be written down yet.' : 'A bill paid in cash may be missing, or something was entered twice.'}` : evening ? `${exact(end.amount)} is in the drawer, as it should be.` : end.against === null ? 'From now on the app adds up every cash bill.' : 'The same as the last count left.'}</Txt>
      <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap', justifyContent: 'center' }}>
        {evening ? <Btn icon={I.HandCoins} title="Take cash home" onPress={() => onNext('hand')} /> : null}
        <Btn kind="main" title="Done" onPress={onClose} testID="count-done" />
      </View>
    </View>
  );
}
