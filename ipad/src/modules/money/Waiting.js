// "Needs you": everything about money that waits for a person. The box is there only while something waits.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { post } from '../../core/api';
import { dayName, dayOf, plural, time, today } from '../../core/format';
import { RefundSheet } from '../orders/Refund';
import { useLive } from '../../core/live';
import { act, ask, Btn, Card, Line, Txt } from '../../ui';
import I from './icons';
import { CASH, DUTIES, ORDERS, PAYS, RIDER, exact, openedLine, payAsk, payWhat, reload } from './data';

function Item({ icon: Icon, tone = 'gold', title, text, children }) {
  const C = useC();
  const [bg, fg] = { gold: [C.goldSoft, C.goldText], warn: [C.warnSoft, C.warn], bad: [C.badSoft, C.bad] }[tone];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: S.md, paddingVertical: S.sm }}>
      <View style={{ width: 36, height: 36, borderRadius: R.sm, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}><Icon size={18} color={fg} strokeWidth={1.9} /></View>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 230 }}><Txt t="strong">{title}</Txt>{text ? <Txt t="small" c="soft">{text}</Txt> : null}</View>
      <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}>{children}</View>
    </View>
  );
}
const send = (path, body, words) => act(() => post(path, body), words).then((r) => { if (r) reload(); });
const byRider = (rows) => { const m = new Map(); rows.forEach((r) => { const k = r.driverId || r.id; const o = m.get(k) || { driverId: r.driverId, driver: r.driver, total: 0, ids: [] }; o.total += r.total; o.ids.push(r.id); m.set(k, o); }); return [...m.values()]; };

export default function Waiting({ onCount, onOther, onPay }) {
  const du = useLive(DUTIES, 30).data; const cash = useLive(CASH, 30).data; const rider = useLive(RIDER, 30).data; const pays = useLive(PAYS, 120).data; const orders = useLive(ORDERS, 30).data;
  const [back, setBack] = useState('');
  const list = []; const add = (key, el) => list.push(<React.Fragment key={key}>{list.length ? <Line /> : null}{el}</React.Fragment>);
  if (du && du.staleCash) add('stale', <Item icon={I.TriangleAlert} tone="warn" title="An earlier day's drawer is still open" text={cash && cash.open ? `${openedLine(cash.open)}. Count the cash and close it, then open today's.` : ''}><Btn small title="Count and close" onPress={() => onCount('close')} /></Item>);
  else if (du && du.openCash) add('open', <Item icon={I.Banknote} tone="warn" title="Morning cash is not counted yet" text="Without it the app cannot say what should be in the drawer."><Btn small title="Count it" onPress={() => onCount('open')} /></Item>);
  else if (du && du.closeCash) add('close', <Item icon={I.Lock} tone="warn" title="Evening cash is not counted yet" text="The cafe is closed for today."><Btn small title="Count and close" onPress={() => onCount('close')} /></Item>);
  ((du && du.handover && du.handover.waiting) || []).forEach((h) => add(h.id, (
    <Item icon={I.HandCoins} title={`${h.name} handed you ${exact(h.amount)}`} text={[`${dayOf(h.at) === today() ? '' : `${dayName(dayOf(h.at))}, `}${time(h.at)}`, h.note].filter(Boolean).join(', ')}>
      <Btn small icon={I.Check} title="Received" onPress={() => send(`/api/admin/handovers/${h.id}/received`, {}, 'Received')} testID="hand-received" />
      <Btn small title="Other amount" onPress={() => onOther(h)} testID="hand-other" />
    </Item>)));
  byRider((rider && rider.rows) || []).forEach((r) => add(`r${r.ids[0]}`, (
    <Item icon={I.Bike} title={`${r.driver || 'The rider'} has ${exact(r.total)} for the drawer`} text={`Cash from ${plural(r.ids.length, 'delivery', 'deliveries')}`}>
      <Btn small title="Put in the drawer" onPress={() => send('/api/desk/driver-cash/received', { ids: r.ids }, 'Received from the rider')} testID="rider-received" />
    </Item>)));
  ((pays && pays.rows) || []).filter(payAsk).forEach((p) => add(p.ref, (
    <Item icon={I.QrCode} tone="bad" title={p.status === 'mismatch' ? 'A Fonepay payment has another amount' : `${exact(p.amount)} came in, and no bill has it`} text={p.status === 'mismatch' ? `${payWhat(p)}, asked for ${exact(p.amount)}` : `${payWhat(p)}, ${time(p.paidAt || p.createdAt)}`}>
      <Btn small title="Look at it" onPress={() => onPay(p.ref)} testID="pay-look" />
    </Item>)));
  (orders || []).filter((o) => o.refund && o.refund.need).forEach((o) => add(`f${o.id}`, (
    <Item icon={I.Undo2} tone="bad" title={`Give ${exact(o.refund.amount)} back to ${o.name || o.id}`} text={[o.id, o.refund.why, o.phone].filter(Boolean).join(', ')}>
      <Btn small title="Money given back" onPress={() => setBack(o.id)} testID="refund-given" />
      {o.phone ? <Btn small title="Keep as points" onPress={async () => { if (await ask('Keep it as Pick Me points?', `${o.name || 'The guest'} gets ${Math.round(o.refund.amount)} points instead of the money. Ask the guest first.`, 'Give the points', { bad: false, no: 'Not yet' })) await send(`/api/desk/orders/${o.id}/refund`, { how: 'credit' }, 'The points are given'); }} testID="refund-points" /> : null}
    </Item>)));
  (orders || []).filter((o) => o.payment && o.payment.toCheck).forEach((o) => add(`q${o.id}`, (
    <Item icon={I.ScanLine} title={`${exact(o.total)} paid by QR at the door`} text={`${o.id}, ${o.name || 'no name'}. Look in the ${(o.payment.collected && o.payment.collected.method) === 'esewa' ? 'eSewa' : 'Fonepay'} app if it came.`}>
      <Btn small title="It came" onPress={() => send(`/api/desk/orders/${o.id}/qr-seen`, {}, 'Checked')} testID="door-seen" />
    </Item>)));
  if (!list.length) return null;
  return <Card testID="waiting"><Txt t="head" accessibilityRole="header">Needs you</Txt>{list}<RefundSheet o={(orders || []).find((o) => o.id === back && o.refund && o.refund.need) || null} onClose={() => setBack('')} /></Card>;
}
