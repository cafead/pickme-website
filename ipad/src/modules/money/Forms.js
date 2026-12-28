// Writing down an expense, a deposit, or cash taken from the cafe. Each is one short sheet; the iPad keeps what is half written.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { done } from '../../core/haptic';
import { useLive } from '../../core/live';
import { act, ask, Chips, Field, Seg, Sheet, Txt } from '../../ui';
import { exact, amountOf, dropDraft, reload, useDraft, useOnlineName } from './data';

const WHAT = ['Milk', 'Gas', 'Vegetables', 'Eggs', 'Sugar', 'Ice', 'Water jars', 'Packaging', 'Cleaning things', 'Repair', 'Transport', 'Staff food'];
const wrongAmount = (t) => (amountOf(t) > 0 ? '' : 'Type the amount in rupees.');
// Saves, and keeps the sheet open with the reason when the server says no.
function useSave(key, path, words, onClose) {
  const [busy, setBusy] = useState(false); const [tried, setTried] = useState(false);
  const save = async (body, fine) => {
    setTried(true);
    if (!fine) return;
    setBusy(true);
    const r = await act(() => post(path, body), words);
    setBusy(false);
    if (r) { done(); setTried(false); dropDraft(key); reload(); onClose(); }
  };
  return { busy, tried, save, close: () => { setTried(false); onClose(); } };
}
// One 0 too many is the likely slip: more than the cafe should hold is asked about first.
const tooMuch = async (n, left) => left !== null && n > left && !(await ask(`${exact(n)} is more than the cafe should hold`, `By the bills and the counts there should be ${exact(left)} now. Is the amount right?`, 'Yes, save it', { bad: false, no: 'Change the amount' }));
function useHeld(open) { const live = useLive(open ? '/api/desk/handovers' : null, 30).data; return live && live.left !== null && live.left !== undefined ? live.left : null; }
const Amount = (p) => <Field label="How much, in rupees" keyboardType="decimal-pad" autoFocus testID="amount" {...p} />;

export function ExpenseSheet({ open, onClose }) {
  const [v, put] = useDraft('exp', { amount: '', what: '', method: '', note: '' });
  const s = useSave('exp', '/api/desk/expenses', 'The expense is saved', onClose);
  const online = useOnlineName();
  const wrong = { amount: wrongAmount(v.amount), what: v.what.trim() ? '' : 'Write what it was for.', method: v.method ? '' : 'Choose how it was paid.' };
  return (
    <Sheet open={open} onClose={s.close} title="Add an expense" action="Save" busy={s.busy} onAction={() => s.save({ amount: amountOf(v.amount), what: v.what.trim(), method: v.method, note: v.note.trim() }, !wrong.amount && !wrong.what && !wrong.method)}>
      <Amount value={v.amount} onChangeText={(amount) => put({ amount })} error={s.tried ? wrong.amount : ''} />
      <View style={{ gap: S.sm }}>
        <Field label="What for" value={v.what} onChangeText={(what) => put({ what })} maxLength={120} placeholder="Milk, a supplier, a repair" error={s.tried ? wrong.what : ''} testID="what" />
        <Chips value={v.what} onChange={(what) => put({ what })} options={WHAT} />
      </View>
      <View style={{ gap: S.sm }}>
        <Txt t="small" c="soft" style={{ fontWeight: '600' }}>How was it paid?</Txt>
        <Seg value={v.method} onChange={(method) => put({ method })} options={[['cash', 'Cash from the drawer'], ['online', 'Online']]} />
        <Txt t="small" c={s.tried && wrong.method ? 'bad' : 'faint'}>{s.tried && wrong.method ? wrong.method : v.method === 'online' ? `${online} or the bank. The drawer stays as it is.` : v.method === 'cash' ? 'It is taken off what should be in the drawer.' : 'Only cash changes what should be in the drawer.'}</Txt>
      </View>
      <Field label="Note, if you want" value={v.note} onChangeText={(note) => put({ note })} maxLength={120} />
    </Sheet>
  );
}
export function DepositSheet({ open, onClose }) {
  const [v, put] = useDraft('dep', { amount: '', ref: '', note: '' });
  const s = useSave('dep', '/api/desk/deposits', 'The deposit is saved', onClose);
  const wrong = wrongAmount(v.amount); const left = useHeld(open);
  return (
    <Sheet open={open} onClose={s.close} title="Add today's deposit" action="Save" busy={s.busy} onAction={async () => { if (wrong || !(await tooMuch(amountOf(v.amount), left))) s.save({ amount: amountOf(v.amount), ref: v.ref.trim(), note: v.note.trim() }, !wrong); }}>
      <Txt c="soft">The cash given to the community bank's collector. It is taken off what should be in the drawer.</Txt>
      <Amount value={v.amount} onChangeText={(amount) => put({ amount })} error={s.tried ? wrong : ''} />
      <Field label="Receipt or passbook number, if any" value={v.ref} onChangeText={(ref) => put({ ref })} maxLength={40} autoCorrect={false} />
      <Field label="Note, if you want" value={v.note} onChangeText={(note) => put({ note })} maxLength={120} />
    </Sheet>
  );
}
// Entered on her iPad the money is already in her hand: the server marks it received at once.
export function HandSheet({ open, onClose }) {
  const [v, put] = useDraft('hand', { amount: '', note: '' });
  const s = useSave('hand', '/api/desk/handovers', 'Saved as received by you', onClose);
  const left = useHeld(open);
  const wrong = wrongAmount(v.amount); const n = amountOf(v.amount);
  return (
    <Sheet open={open} onClose={s.close} title="Take cash home" action="Save" busy={s.busy} onAction={async () => { if (wrong || !(await tooMuch(n, left))) s.save({ amount: n, note: v.note.trim() }, !wrong); }}>
      <Txt c="soft">Cash you take out of the cafe yourself. When staff hand it to you and write it down, press Received instead.</Txt>
      <Amount value={v.amount} onChangeText={(amount) => put({ amount })} error={s.tried ? wrong : ''} hint={left === null ? undefined : n ? n > left ? `That is more than the cafe should hold (${exact(left)}).` : `${exact(left - n)} stays in the cafe as change.` : `The cafe should hold ${exact(left)} now.`} />
      <Field label="Note, if you want" value={v.note} onChangeText={(note) => put({ note })} maxLength={120} />
    </Sheet>
  );
}
