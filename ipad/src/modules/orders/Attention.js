// Everything on one order that waits for a person: a payment to check, points, a refund, a rider who does not answer.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { patch, post } from '../../core/api';
import { call } from '../../core/out';
import { rs } from '../../core/format';
import { act, ask, Btn, Icons as I } from '../../ui';
import { asksPoints, doIt, first, isOpen, PAY, riding, toCheck } from './data';
import { Notice } from './bits';
import { Proof } from './Proof';
import { PhoneSheet } from './RiderSheets';

export const Call = ({ phone, name, small = true }) => (phone ? <Btn small={small} icon={I.Phone} title={`Call ${name || phone}`} onPress={() => act(() => call(phone))} /> : null);

export function Attention({ o, st }) {
  const [told, setTold] = useState(false);
  const id = encodeURIComponent(o.id); const p = o.payment || {}; const d = o.delivery || {}; const name = o.driver ? first(o.driver.name) : 'The rider';
  const go = (what, body, text) => doIt(() => post(`/api/desk/orders/${id}/${what}`, body), text);
  const guest = o.name ? first(o.name) : 'the customer';
  const refund = async (how) => { if (await ask(how === 'credit' ? `Give ${rs(o.refund.amount)} as Pick Me points?` : `Is ${rs(o.refund.amount)} back with the customer?`, how === 'credit' ? `The points go to ${o.phone}.` : 'This closes the refund. The app does not send any money itself.', how === 'credit' ? 'Give the points' : 'Yes, it is refunded', { bad: false, no: 'Not yet' })) await go('refund', { how }, how === 'credit' ? 'Kept as Pick Me points' : 'Written down as refunded'); };
  const points = async (approve) => go('points', { approve }, approve ? 'Points taken off the total' : 'No points used');
  return (
    <>
      {d.unreach && isOpen(o) ? <Notice tone="bad" title={`${name} cannot reach the customer`} text="He waits 10 minutes at the address, then brings the order back. Please call the customer too."><Call phone={o.phone} name={guest} /></Notice> : null}
      {st && (st.noAnswer || st.late) ? <Notice tone="bad" icon={I.Timer} testID="rider-silent" title={st.noAnswer ? `${name} has not answered` : `${name} is late`} text="Call him. If he tells you the time, write it down here."><Call phone={st.phone} name={name} /><Btn small title="He told me on the phone" onPress={() => setTold(true)} testID="rider-told" /></Notice> : null}
      {d.locOff && riding(o) ? <Notice tone="bad" icon={I.MapPin} title={`${name}'s location is off`} text="The customer cannot see him on the way. Call him and ask him to turn it on."><Call phone={o.driver && o.driver.phone} name={name} /></Notice> : null}
      {toCheck(o) ? (
        <Notice tone="blue" icon={I.CreditCard} testID="check-payment" title={`${PAY[p.method]} payment of ${rs(o.total)} to check`} text={`${p.proof ? 'The customer sent a picture.' : 'The customer sent no picture.'}${p.txn ? ` Code ${p.txn}.` : ''} See that the money arrived in the bank, then confirm.`}>
          {p.proof ? <View style={{ width: '100%' }}><Proof file={p.proof} title="Payment picture" /></View> : null}
          <Btn small kind="main" title="The money arrived" onPress={() => doIt(() => patch(`/api/desk/orders/${id}`, { paid: true }), 'Payment confirmed')} testID="paid-ok" /><Call phone={o.phone} name={guest} />
        </Notice>) : null}
      {asksPoints(o) ? <Notice tone="gold" icon={I.Gift} testID="points" title={`Wants to use ${o.points.asked} points`} text={`Check that ${o.phone} is really their phone. Then ${rs(o.points.asked)} comes off.`}><Btn small title={`Take ${rs(o.points.asked)} off`} onPress={() => points(true)} testID="points-yes" /><Btn small title="Do not use points" onPress={() => points(false)} testID="points-no" /><Call phone={o.phone} name={guest} /></Notice> : null}
      {p.toCheck ? <Notice tone="warn" icon={I.QrCode} testID="qr-door" title={`${rs(o.total)} was paid by ${p.collected && p.collected.method === 'esewa' ? 'eSewa' : 'Fonepay'} at the door`} text={`${name} saw it on the customer's phone. Look for it in the bank statement.`}><Btn small title="I saw it in the statement" onPress={() => go('qr-seen', {}, 'Payment seen')} testID="qr-seen" /></Notice> : null}
      {o.refund && o.refund.need ? <Notice tone="bad" icon={I.Undo2} testID="refund" title={`Give ${rs(o.refund.amount)} back`} text={`${o.refund.why ? `${o.refund.why}. ` : ''}The customer had already paid.`}><Btn small title="I refunded the money" onPress={() => refund('refunded')} testID="refunded" />{o.phone ? <Btn small title="Keep it as points" onPress={() => refund('credit')} testID="refund-points" /> : null}<Call phone={o.phone} name={guest} /></Notice> : null}
      {p.cashHeld ? <Notice tone="warn" icon={I.HandCoins} testID="cash-held" title={`${name} has ${rs(o.total)} in cash`} text="Press when the money is in the drawer. The order closes then."><Btn small title="Cash received" onPress={() => go('cash-received', {}, 'Cash received. The order is closed')} testID="cash-in" /></Notice> : null}
      <PhoneSheet o={told ? o : null} onClose={() => setTold(false)} />
    </>
  );
}
