// The bill itself: what is on it, who it is for, what is taken off, the total, and what happens next.
import React from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { S, useC } from '../../core/theme';
import { plural } from '../../core/format';
import { Btn, Empty, Icons as I, Line, Notice, Pill, Press, Row, Stepper, Txt } from '../../ui';
import { cash, earns, getTerms, lineKey, pointsFault, setQty, titleOf, totals } from './rules';
import { change, clear, useBill } from './store';
import { printedFresh, printedOf } from './actions';
import DeliveryBox from './DeliveryBox';

const nums = { fontVariant: ['tabular-nums'] };

function BillLine({ l, i, onEdit, still }) {
  const C = useC();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs, minHeight: 56, paddingVertical: S.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }}>
      <Press still disabled={still} onPress={() => onEdit(i)} label={`${l.name}${l.label ? `, ${l.label}` : ''}${still ? '' : ': note, extras or remove'}`} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}><Txt t="small" style={{ fontWeight: '600', flexShrink: 1 }} numberOfLines={3}>{l.name}</Txt>{still ? null : <I.Pencil size={12} color={C.faint} />}</View>
        {l.label ? <Txt t="tiny" c="soft">{l.label}, {l.price.toLocaleString('en-IN')} each</Txt> : l.qty > 1 ? <Txt t="tiny" c="soft">{l.price.toLocaleString('en-IN')} each</Txt> : null}
        {l.note ? <Txt t="tiny" c="goldText">{l.note}</Txt> : null}
      </Press>
      {still ? <Txt t="small" style={nums}>× {l.qty}</Txt> : <Stepper value={l.qty} min={0} max={999} label={l.name} onChange={(n) => change((b) => ({ lines: setQty(b.lines, i, n) }))} />}
      <Txt t="small" style={[nums, { width: 58, textAlign: 'right', fontWeight: '600' }]}>{(l.price * l.qty).toLocaleString('en-IN')}</Txt>
    </View>
  );
}
const Sum = ({ k, v, c }) => <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Txt t="small" c="soft">{k}</Txt><Txt t="small" c={c || 'ink'} style={nums}>{v}</Txt></View>;

export function BillState({ b }) {
  const saved = b.saved && !b.dirty;
  if (!b.paid && (!b.tabId || (!b.saved && !b.lines.length))) return null;
  return <View style={{ alignSelf: 'center' }}>{b.paid ? <Pill text="Paid" tone="ok" /> : <Pill text={saved ? 'Saved' : 'Not saved yet'} tone={saved ? 'ok' : 'warn'} />}</View>;
}

export default function Cart({ shop, order, act, onHide }) {
  const { bill: b, points, last } = useBill();
  const C = useC();
  const t = totals(b);
  const { bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const printed = printedOf(b, shop.tabs); const good = printedFresh(b, shop.tabs);
  const loyalty = (shop.content && shop.content.loyalty) || {};
  const pointsOn = ((shop.content && shop.content.features) || {}).points !== false;
  const any = b.lines.length > 0;
  const isDelivery = b.kind === 'delivery' && !b.orderId;
  const rider = order && order.type === 'delivery' && order.driver && !order.paid && order.status !== 'done';
  const again = b.tabId && !isDelivery && !b.paid;
  const customer = [b.phone, points && pointsOn && !isDelivery ? `${plural(points.balance, 'point')}` : '', b.pan ? `PAN ${b.pan}` : ''].filter(Boolean).join(', ');
  const plus = pointsOn && points && !b.orderId && !isDelivery && !b.paid && any ? earns(t, loyalty.percent) : 0;

  return (
    <View style={{ flex: 1, backgroundColor: C.card }} testID="cart">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingLeft: S.lg, paddingRight: S.sm, minHeight: 56 }}>
        <Txt t="head" style={{ flex: 1 }} numberOfLines={1} accessibilityRole="header">{titleOf(b)}</Txt>
        <BillState b={b} />
        {onHide ? <Btn kind="quiet" small title={width < 360 ? 'Menu' : 'Back to the menu'} label="Back to the menu" onPress={onHide} testID="cart-hide" /> : null}
      </View>
      <Line />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: S.lg, paddingBottom: S.lg, gap: S.md }} keyboardShouldPersistTaps="handled">
        {b.paid || printed || order || b.sent || b.paidRef ? (
          <View style={{ gap: S.sm, paddingTop: S.md }}>
            {b.paid ? <Notice tone="ok" text={`Paid with bill ${b.paid}. It stays in the list until it is collected.`} /> : null}
            {b.sent ? <Notice tone="warn" text="The cafe did not answer when this bill was saved. It is asked again now: wait a moment before you change anything." /> : null}
            {b.paidRef ? <Notice tone="ok" text={`${cash(b.paidRef.total)} is paid with Fonepay and the bill is not saved yet. Press Take payment and save it: nobody pays again.`} /> : null}
            {printed && good ? <Notice tone="gold" text={`Bill ${printed.no} is printed and waits for the payment.`} /> : null}
            {printed && !good ? <Notice tone="warn" text={`Bill ${printed.no} was printed before this change. Print it again or take the payment: a new bill replaces it.`} /> : null}
            {rider ? <Notice tone="gold" text="Paid at the door: the rider takes the money. Print the bill for him to carry. Take the payment here only if the customer pays you." /> : order && !order.paid ? <Notice tone="gold" text="Taking the payment marks the order paid." /> : null}
            {order && order.paid ? <Notice tone="ok" text="The customer has paid. Its bill says how, nothing is taken twice." /> : null}
          </View>
        ) : null}
        {any ? <View>{b.lines.map((l, i) => <BillLine key={`${lineKey(l)}${i}`} l={l} i={i} onEdit={act.editLine} still={Boolean(b.paid)} />)}</View> : (
          <Empty icon={I.ShoppingBasket} title="Nothing on it yet" text="Tap a price in the menu to add it." action={!b.tabId && !b.orderId && last.length ? 'Repeat the last bill' : ''} onAction={act.repeat} style={{ paddingVertical: S.xl }} />
        )}
        {isDelivery ? <DeliveryBox b={b} shop={shop} act={act} /> : null}
        <View>
          <Row icon={I.User} title={b.name || (points && points.name) || 'Customer'} sub={customer || (isDelivery ? 'Phone, name, note' : pointsOn ? 'Phone for Pick Me points, name, PAN' : 'Phone, name, PAN')} onPress={b.paid ? undefined : act.customer} testID="customer" last={isDelivery || Boolean(b.paid)} />
          {isDelivery || b.paid ? null : <Row icon={I.Percent} title="Discount" sub={!t.discount ? 'None' : b.dReason || (b.dKind === 'percent' ? `${b.dValue}% off` : 'No reason written')} value={t.discount ? `− ${cash(t.discount)}` : undefined} onPress={act.discount} last testID="discount" />}
          {b.note ? <Txt t="small" c="soft">Note on the bill: {b.note}</Txt> : null}
        </View>
        {any && !b.paid ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
            {again && b.saved ? <Btn small icon={I.Move} title="Move to a table" onPress={act.move} testID="move" /> : null}
            {b.tabId && b.saved ? <Btn small kind="bad" icon={I.Trash2} title="Delete this order" onPress={act.remove} testID="delete" /> : null}
            {!b.sent && ((!b.tabId && !b.orderId) || (b.tabId && !b.saved)) ? <Btn small kind="bad" icon={I.X} title="Clear" onPress={clear} testID="clear" /> : null}
            {order ? <Btn small icon={I.ArrowUpRight} title="Open the order" onPress={act.openOrder} /> : null}
            {order && order.type === 'delivery' && order.status !== 'done' ? <Btn small icon={I.Link} title="Tracking link" onPress={act.link} /> : null}
            {order && order.status !== 'done' ? <Btn small kind="bad" icon={I.X} title="Cancel the order" onPress={act.cancelOrder} testID="cancel-order" /> : null}
          </View>
        ) : null}
      </ScrollView>
      <Line />
      <View style={{ padding: S.lg, paddingBottom: Math.max(S.lg, bottom), gap: S.sm }}>
        {t.own || t.discount || t.points || t.fee ? <Sum k="Items" v={cash(t.subtotal)} /> : null}
        {t.own ? <Sum k={b.ownWhy} v={`− ${cash(t.own)}`} c="ok" /> : null}
        {t.discount ? <Sum k="Discount" v={`− ${cash(t.discount)}`} c="ok" /> : null}
        {t.points ? <Sum k="Points used" v={`− ${cash(t.points)}`} c="ok" /> : null}
        {pointsFault(b) ? <Txt t="small" c="bad" accessibilityRole="alert" testID="points-fault">{pointsFault(b)} No points are used.</Txt> : null}
        {Number(b.usePoints) && !t.usePoints && !pointsFault(b) && !isDelivery && !b.orderId && any ? <Txt t="small" c="warn" testID="points-small">No points are used: they can be used from {getTerms().least}, and less than that is left to pay.</Txt> : null}
        {isDelivery ? <Sum k="Delivery fee" v={t.fee ? cash(t.fee) : 'Free'} /> : null}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <View><Txt t="head">Total</Txt>{plus ? <Txt t="tiny" c="faint">Earns {plural(plus, 'point')}</Txt> : null}</View>
          <Txt t="figure" testID="total">{cash(t.total)}</Txt>
        </View>
        <Actions b={b} any={any} isDelivery={isDelivery} good={good} order={order} rider={rider} act={act} />
      </View>
    </View>
  );
}

const Two = ({ children }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{React.Children.map(children, (c) => (c ? <View style={{ flexGrow: 1, flexBasis: 150 }}>{c}</View> : null))}</View>;
function Actions({ b, any, isDelivery, good, order, rider, act }) {
  const pay = (kind) => <Btn kind={kind} icon={I.Banknote} title="Take payment" disabled={!any} onPress={act.pay} testID="pay" />;
  const print = (kind) => <Btn kind={kind} icon={I.Printer} title={good ? 'Print again' : 'Print the bill'} disabled={!any} onPress={act.print} testID="print-bill" />;
  if (b.paid) return <><Btn kind="main" icon={I.Check} title="Collected, take it off the list" onPress={act.collected} testID="collected" /><Btn icon={I.Plus} title="New order for more" onPress={act.more} testID="more-order" /></>;
  if (isDelivery) return <><Btn kind="main" icon={I.Bike} title="Send to the rider" disabled={!any} onPress={act.send} testID="send" /><Btn title={b.saved && !b.dirty ? 'Saved' : 'Save for later'} icon={b.saved && !b.dirty ? I.Check : I.Save} disabled={!any || (b.saved && !b.dirty)} onPress={act.save} testID="save" /></>;
  if (b.tabId && (b.dirty || !b.saved)) return <><Btn kind="main" icon={I.Save} title="Save the order" disabled={!any} onPress={act.save} testID="save" /><Two>{pay('plain')}{print('plain')}</Two></>;
  if (rider) return <><Btn kind="main" icon={I.Printer} title="Print the bill" onPress={act.print} testID="print-bill" />{pay('plain')}</>;
  if (order && order.paid) return <Btn kind="main" icon={I.Printer} title="Make its bill" onPress={act.print} testID="print-bill" />;
  return <>{pay('main')}{any ? print('plain') : null}</>;
}
