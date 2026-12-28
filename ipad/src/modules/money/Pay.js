// One Fonepay payment opened: what was asked, what Fonepay answered, and the few things she can do about it.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { get, post } from '../../core/api';
import { refresh } from '../../core/live';
import { dayName, dayOf, time } from '../../core/format';
import { act, ask, Btn, Card, Field, Pill, Sheet, Txt, Icons as I } from '../../ui';
import { ORDERS, PAYS, exact, payLoose, payState, payWhat } from './data';

const Fact = ({ name, children }) => <View style={{ flexDirection: 'row', gap: S.lg }}><Txt t="small" c="soft" style={{ width: 130 }}>{name}</Txt><Txt t="small" style={{ flex: 1 }} selectable>{children}</Txt></View>;
const madeBy = (by) => (!by ? '' : /^customer/.test(by) ? ', by the guest' : /^owner/.test(by) ? ', by you or the other owner' : `, by ${String(by).replace(/^\w+:/, '')}`);
const at = (iso) => `${dayName(dayOf(iso))}, ${time(iso)}`;

export default function PaySheet({ pay, onClose, onOrder }) {
  const [by, setBy] = useState(false); const [reason, setReason] = useState(''); const [tried, setTried] = useState(false); const [busy, setBusy] = useState(false);
  useEffect(() => { setBy(false); setReason(''); setTried(false); }, [pay && pay.ref]);
  if (!pay) return <Sheet open={false} onClose={onClose} title="" />;
  const [word, tone] = payState(pay); const paid = pay.status === 'paid';
  const again = async () => {
    const r = await act(() => get(`/api/pay/fonepay/${pay.ref}`), 'Asked Fonepay again');
    if (r) refresh(PAYS);
  };
  const close = async () => { if (await ask('Close this QR?', 'The guest can no longer pay with it. If the money came in the same minute, it is still found.', 'Close the QR', { no: 'Keep it' }) && await act(() => post(`/api/desk/fonepay/${pay.ref}/cancel`), 'The QR is closed')) refresh(PAYS); };
  const mark = async () => {
    setTried(true);
    if (!reason.trim()) return;
    if (!(await ask('Did you see the money in the bank?', `${exact(pay.amount)} for ${payWhat(pay)} is written as paid. ${pay.for === 'order' ? 'The order goes to the cafe as paid. ' : ''}This cannot be taken back.`, 'Yes, mark it paid', { bad: false, no: 'Not sure' }))) return;
    setBusy(true);
    const r = await act(() => post(`/api/admin/fonepay/${pay.ref}/mark-paid`, { reason: reason.trim() }), 'Marked as paid');
    setBusy(false);
    if (r) { refresh(PAYS, ORDERS); onClose(); }
  };
  if (by) {
    return (
      <Sheet open onClose={() => setBy(false)} title="Mark it paid by hand" action="Mark paid" onAction={mark} busy={busy}>
        <Txt c="soft">Only when you have seen {exact(pay.amount)} in the bank yourself and Fonepay did not say so. Your name and the reason stay with the payment.</Txt>
        <Field label="How do you know it is paid?" value={reason} onChangeText={setReason} maxLength={200} autoFocus placeholder="Seen in the bank app at 2:10 PM" error={tried && !reason.trim() ? 'Write a few words, so it can be understood later.' : ''} testID="mark-reason" />
      </Sheet>
    );
  }
  return (
    <Sheet open onClose={onClose} title="Fonepay payment">
      <View style={{ gap: S.xs }}><Txt t="head">{payWhat(pay)}</Txt><Txt t="hero">{exact(pay.amount)}</Txt><Pill text={word} tone={tone} /></View>
      {pay.problem ? <Card style={{ gap: S.xs }}><Txt t="strong" c="bad">What Fonepay said</Txt><Txt t="small">{pay.problem}</Txt></Card> : null}
      {payLoose(pay) ? <Card style={{ gap: S.xs }}><Txt t="strong" c="bad">No bill has this money</Txt><Txt t="small">The guest paid, but the bill was not saved with it. Look in Bills for the table or name, or give the money back.</Txt></Card> : null}
      <Card style={{ gap: S.sm }}>
        <Fact name="QR made">{at(pay.createdAt)}{madeBy(pay.by)}</Fact>
        {pay.paidAt ? <Fact name="Paid">{at(pay.paidAt)}</Fact> : <Fact name="Good until">{at(pay.expiresAt)}</Fact>}
        {pay.manual ? <Fact name="Marked by">{`${pay.manual.by}: ${pay.manual.reason}`}</Fact> : null}
        {pay.usedFor ? <Fact name="Used for">{/order/.test(pay.usedFor.kind) ? `Order ${pay.usedFor.id}` : 'A bill at the counter'}</Fact> : null}
        <Fact name="Our number">{pay.ref}</Fact>
        {pay.trace ? <Fact name="Fonepay's number">{pay.trace}</Fact> : null}
      </Card>
      <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}>
        {pay.orderId ? <Btn icon={I.Receipt} title="Open the order" onPress={() => { onClose(); onOrder(pay.orderId); }} /> : null}
        {!paid ? <Btn icon={I.RefreshCw} title="Ask Fonepay again" onPress={again} testID="pay-again" /> : null}
        {!paid ? <Btn title="Mark it paid" onPress={() => setBy(true)} testID="pay-mark" /> : null}
        {pay.status === 'waiting' ? <Btn kind="bad" title="Close this QR" onPress={close} testID="pay-close" /> : null}
      </View>
    </Sheet>
  );
}
