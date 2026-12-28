// After a bill is made or paid: what happened, the change to give, and the paper (AirPrint, PDF, WhatsApp).
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { whatsapp } from '../../core/out';
import { useNav } from '../../nav/context';
import { Btn, Card, Columns, Field, Icons as I, Load, Screen, Sheet, Txt, act } from '../../ui';
import { cash, digits } from './rules';
import { BILLS } from './actions';
// The paper is the Bills part's: a bill looks the same wherever it is printed.
import Paper from '../bills/Paper';
import { billRows, cafeOf, rowsText } from '../bills/rows';
import { pdfRows, printRows } from '../bills/print';
import { useShop } from './useShop';
import { ChoiceHost } from './Choice';

export default function Receipt({ params, navigation }) {
  const shop = useShop();
  const live = useLive(`${BILLS}/${encodeURIComponent(params.id)}`, 30);
  // The bill just made is handed over with the page, so nothing has to load first.
  const b = live.data || params.bill;
  const done = () => navigation.popToTop();
  return (
    <Screen title={b ? `Bill ${b.no}` : 'Bill'} back={done} actions={<Btn title="Done" onPress={done} testID="receipt-done" />}>
      {b && shop.setup ? <Inside b={b} shop={shop} params={params} navigation={navigation} /> : <Load of={live.error ? live : shop.live}>{() => <Load of={live}>{() => null}</Load>}</Load>}
      <ChoiceHost />
    </Screen>
  );
}
function Inside({ b, shop, params, navigation }) {
  const C = useC(); const { go } = useNav();
  const [ask, setAsk] = useState(false);
  const rows = billRows(b, shop.setup, shop.content, { copy: Boolean(params.copy) });
  const words = () => rowsText(rows, cafeOf(shop.content).name);
  const print = () => act(() => printRows(rows, shop.setup, { title: `Bill ${b.no}` }));
  // "Print the bill" asks nothing more: the iPad's print window opens by itself, once.
  const sent = useRef(!params.print);
  useEffect(() => { if (!sent.current) { sent.current = true; print(); } }); // eslint-disable-line react-hooks/exhaustive-deps
  const paid = !b.unpaid && !b.cancelled;
  const where = { delivery: 'The rider takes the money at the door.', pickup: 'The customer pays when collecting it.', counter: 'The order stays open until it is paid.' }[b.payWhen] || '';
  const Icon = paid ? I.CircleCheck : b.cancelled ? I.CircleX : I.Clock;
  const color = paid ? C.ok : b.cancelled ? C.bad : C.warn;
  const phone = digits((b.customer || {}).phone);
  const left = (
    <>
      <Card style={{ gap: S.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <Icon size={30} color={color} />
          <View style={{ flex: 1 }}><Txt t="head" c={paid ? 'ok' : b.cancelled ? 'bad' : 'warn'}>{paid ? `Paid by ${b.payment}` : b.cancelled ? 'Cancelled' : 'Waiting for the payment'}</Txt><Txt t="small" c="soft">{paid ? (b.fonepay ? `Fonepay confirmed the money${b.fonepay.trace ? `, trace ${b.fonepay.trace}` : ''}.` : b.points && b.points.earned ? `The customer earned ${b.points.earned} Pick Me points.` : b.payment && /cash/i.test(b.payment) ? 'The cash goes in the drawer.' : 'It goes straight to the bank.') : b.cancelled ? b.cancelled.reason : where}</Txt></View>
        </View>
        <Txt t="hero" testID="receipt-total">{cash(b.total)}</Txt>
        {b.change ? <View style={{ backgroundColor: C.okSoft, borderRadius: R.md, padding: S.lg }}><Txt t="small" c="ok">Change to give, from {cash(b.received)}</Txt><Txt t="hero" c="ok" testID="change">{cash(b.change)}</Txt></View> : null}
        {b.unpaid && !b.cancelled ? <Btn kind="main" icon={I.Banknote} title="Take payment" onPress={() => navigation.push('pay', { bill: b })} testID="receipt-pay" /> : <Btn kind="main" icon={I.Plus} title="Next order" onPress={() => navigation.popToTop()} testID="receipt-next" />}
      </Card>
      <Card style={{ gap: S.sm }}>
        <Btn icon={I.Printer} title="Print with AirPrint" onPress={print} testID="print" />
        <Btn icon={I.MessageCircle} title="Send by WhatsApp" onPress={() => (phone.length >= 10 ? act(() => whatsapp(phone, words())) : setAsk(true))} testID="whatsapp" />
        <Btn icon={I.Share} title="Share as a PDF" onPress={() => act(() => pdfRows(rows, shop.setup, `Bill ${b.no}`, { title: `Bill ${b.no}` }))} testID="pdf" />
        {b.orderId ? <Btn kind="quiet" icon={I.ArrowUpRight} title={`Open order ${b.orderId}`} onPress={() => go('orders', 'order', { id: b.orderId })} /> : null}
        <Txt t="small" c="faint">The receipt printer at the counter needs an Android phone: an iPad cannot reach it. From here a bill goes to an AirPrint printer. The guest photo under a bill belongs to the receipt printer and is not on this one.</Txt>
      </Card>
    </>
  );
  return (
    <>
      <Columns at={680} share={1} left={left} right={<View style={{ alignItems: 'center' }}><Paper rows={rows} setup={shop.setup} /></View>} />
      <WhatsApp open={ask} onClose={() => setAsk(false)} onSend={(p) => { setAsk(false); act(() => whatsapp(p, words())); }} />
    </>
  );
}
function WhatsApp({ open, onClose, onSend }) {
  const [p, setP] = useState('');
  return <Sheet open={open} onClose={onClose} title="Send by WhatsApp"><Field label="Customer's WhatsApp number" value={p} onChangeText={setP} keyboardType="phone-pad" placeholder="98XXXXXXXX" autoFocus testID="wa-phone" /><Btn kind="main" title="Open WhatsApp" disabled={digits(p).length < 10} onPress={() => onSend(p)} /></Sheet>;
}
