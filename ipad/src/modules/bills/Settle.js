// The payment of a bill that waits, and the bill of an online order: one panel for each.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { get, post } from '../../core/api';
import { newId, time } from '../../core/format';
import { useNav } from '../../nav/context';
import { ask, Btn, Chips, Load, Sheet, toast, Txt, Icons as I } from '../../ui';
import Pay from './Pay';
import Paper from './Paper';
import { again, billPath, payAt, SETUP, usePaper, ways, rs } from './data';
import { billRows, cents } from './rows';
import { refresh } from '../../core/live';
import { usePaidIn } from './paidIn';
import { asBill, comesTo } from '../billing/store';
import { sameAsPrinted, setTerms } from '../billing/rules';

const LOST = 'No answer from the cafe. Press again, it will not be saved twice.';

export function Settle({ bill, onClose, onDone }) {
  const paper = usePaper();
  const { go } = useNav();
  // A discount or points given in Billing after this bill was printed: that order makes a new bill, so it is paid there.
  const inBilling = async (text, tab) => { onClose(); if (await ask('This order was changed after its bill was printed', `${text} Open it in Billing to take the payment.`, 'Open in Billing', { bad: false, no: 'Not now' })) go('billing', 'main', { tab }); again(bill.id, bill.no); };
  useEffect(() => {
    if (!bill || !bill.tabId) return;
    get('/api/desk/tabs').then((list) => { if (paper.web.data) setTerms(paper.web.data.loyalty); const t = list.find((v) => v.id === bill.tabId); if (t && !t.bill?.stale && t.bill && !sameAsPrinted(asBill(t), t.bill)) inBilling(`It comes to ${rs(comesTo(t))} now, the bill says ${rs(bill.total)}.`, t.id); }).catch(() => {});
  }, [bill && bill.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const pay = async (how) => {
    const ready = (b) => { toast(`Bill ${b.no} is paid.`); again(b.id, b.no); onClose(); if (onDone) onDone(b); return null; };
    try {
      return ready(await post(`${billPath(bill.id)}/settle`, how));
    } catch (e) {
      // The answer can get lost after the server did the job: the bill itself says whether this payment is on it.
      const now = await get(billPath(bill.id)).catch(() => null);
      if (now && !now.unpaid && !now.cancelled && (how.fonepayRef ? now.fonepay && now.fonepay.ref === how.fonepayRef : !e.status)) return ready(now);
      if (how.fonepayRef) { again(bill.id, bill.no); return e; }
      // Items were added at the counter after the paper was printed: that order makes a new bill, so it is paid in Billing.
      if (e.code === 'changed' && e.data && e.data.tab) { await inBilling(e.message, e.data.tab.id); return e; }
      toast(e.status ? e.message : LOST, 'bad'); again(bill.id, bill.no); return e;
    }
  };
  return (
    <Sheet open={Boolean(bill)} onClose={onClose} title="Take the payment">
      {bill ? <><View style={{ alignItems: 'center' }}><Txt t="small" c="soft" center>{[`Bill ${bill.no}`, bill.name || (bill.customer && bill.customer.name), payAt(bill)].filter(Boolean).join(', ')}</Txt><Txt t="hero">{rs(bill.total)}</Txt></View>
        <Load of={{ ...paper.setup, data: paper.ready ? true : null }}>{() => <Pay key={bill.id} total={bill.total} setup={paper.setup.data} content={paper.web.data} purpose="settle" billId={bill.no} keep={`bill:${bill.id}`} doneText="Mark as paid" onPaid={pay} />}</Load></> : null}
    </Sheet>
  );
}

/* ---------- the bill of an online order ---------- */
// What the server is asked to write: the order's own items and prices, with what the customer already saved online.
export function bodyOf(o) {
  const was = o.paid && o.billed ? Math.max(0, o.billed.was - o.total) : 0; // the discount on its first bill, which was cancelled: the new one says what was paid
  const lines = (o.lines || []).map((l) => ({ key: '', name: l.name + ((l.extras || []).length ? ` + ${l.extras.join(', ')}` : ''), label: l.label || '', price: l.price, qty: l.qty, note: l.note || '' }));
  if (o.deliveryFee) lines.push({ key: '', name: 'Delivery charge', label: '', price: o.deliveryFee, qty: 1, note: '' });
  const off = [[(o.points && (o.points.value || o.points.used)) || 0, 'Pick Me points'], [(o.referral && o.referral.welcome) || 0, "Friend's welcome"], [(o.wheel && o.wheel.amount) || 0, `Santa's wheel ${o.wheel ? o.wheel.percent : ''}%`], [was, (o.billed && o.billed.reason) || 'Discount on the first bill']].filter(([v]) => v > 0);
  const subtotal = cents(lines.reduce((t, l) => t + l.price * l.qty, 0));
  const amount = cents(off.reduce((t, [v]) => t + v, 0));
  return { lines, subtotal, total: Math.max(0, cents(subtotal - amount)), discount: { kind: 'amount', value: amount, amount, reason: off.map(([, why]) => why).join(' + ') }, customer: { name: o.name || '', pan: '', phone: o.phone || '' }, table: o.type === 'dinein' && o.tableNo ? String(o.tableNo) : '', note: '', orderId: o.id };
}
// The same rule as the server's bill (paidHow in server/billing.js), so the paper here says what will be printed.
const paidBy = (o, payments = []) => { const p = o.payment || {}; const m = String((p.collected && p.collected.method) || p.method || '').toLowerCase(); return payments.find((v) => v.toLowerCase().includes(m === 'fonepay' ? 'fone' : m || '~')) || { esewa: 'eSewa', fonepay: 'Fonepay', cash: 'Cash' }[m] || ''; }; // '' = nobody wrote it down
export const isPaid = (o) => Boolean(o.paid);

export function MakeBill({ order, onClose, onMade }) {
  const paper = usePaper();
  return (
    <Sheet open={Boolean(order)} onClose={onClose} title="Make the bill">
      {order ? <Load of={{ ...paper.setup, data: paper.ready ? true : null }}>{() => <Make key={order.id} o={order} setup={paper.setup.data} content={paper.web.data} onClose={onClose} onMade={onMade} />}</Load> : null}
    </Sheet>
  );
}
function Make({ o, setup, content, onClose, onMade }) {
  const paidIn = usePaidIn().rows[`order:${o.id}`]; // paid with Fonepay, the bill not saved yet: go on with that payment
  const [made] = useState(() => newId('ipad')); const ref = (paidIn && paidIn.billRef) || made; // the same press sent twice stays one bill
  const [paying, setPaying] = useState(Boolean(paidIn));
  const known = isPaid(o) ? paidBy(o, setup.payments) : ''; const [way, setWay] = useState('');
  const { discount, total, subtotal, ...rest } = bodyOf(o);
  const look = { ...rest, no: 'New bill', at: o.createdAt, subtotal, discount, total, payment: known || way, unpaid: !isPaid(o), payWhen: o.type === 'delivery' ? 'delivery' : o.type === 'pickup' ? 'pickup' : 'counter', address: o.type === 'delivery' ? o.address || '' : '' };
  const save = async (more) => {
    try {
      const b = await post('/api/desk/bills', { ref, ...rest, discount: { kind: 'amount', value: discount.value, reason: discount.reason }, ...more });
      toast(b.unpaid ? `Bill ${b.no} is made. It waits for the payment.` : `Bill ${b.no} is made.`); again(b.id, b.no); refresh(SETUP); onClose(); if (onMade) onMade(b.id); return null;
    } catch (e) { if (!more.fonepayRef) toast(e.status ? e.message : LOST, 'bad'); if (e.data && e.data.billNo) { again(); if (!more.fonepayRef) { onClose(); if (onMade) onMade(e.data.billNo); } } return e; }
  };
  if (paidIn || (paying && !isPaid(o))) return <><View style={{ alignItems: 'center' }}><Txt t="small" c="soft">{o.name || `Order ${o.id}`}</Txt><Txt t="hero">{rs(total)}</Txt></View><Pay total={total} setup={setup} content={content} purpose="bill" billRef={ref} keep={`order:${o.id}`} doneText="Mark as paid and save" onPaid={(how) => save(how)} />{paidIn ? null : <Btn kind="quiet" icon={I.ChevronLeft} title="Back to the bill" onPress={() => setPaying(false)} style={{ alignSelf: 'center' }} />}</>;
  return (
    <>
      <Txt t="small" c="soft" center>{`Order ${o.id}, ${time(o.createdAt)}. ${isPaid(o) ? known ? `Already paid (${known}), so nothing more is taken.` : 'Marked as paid, but nobody wrote down how.' : 'Not paid yet.'}`}</Txt>
      {isPaid(o) && !known ? <View style={{ gap: S.sm }}><Txt t="strong">How was it paid?</Txt><Chips options={ways(setup, content)} value={way} onChange={setWay} /></View> : null}
      {isPaid(o) ? <Btn kind="main" icon={I.Receipt} title="Make the bill" disabled={!known && !way} onPress={() => save(way ? { payment: way } : {})} testID="make-paid" />
        : <><Btn kind="main" icon={I.Banknote} title={`Take ${rs(total)} now`} onPress={() => setPaying(true)} testID="make-pay" /><Btn icon={I.Receipt} title={o.type === 'delivery' ? 'Make the bill, the rider takes the money' : 'Make the bill, pay later'} onPress={() => save({ payLater: true })} testID="make-later" /></>}
      <Paper rows={billRows(look, setup, content)} setup={setup} />
    </>
  );
}
