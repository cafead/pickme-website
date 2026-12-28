// One whole order. In landscape it stands beside the list, in portrait it is its own page (OrderPage).
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { del, get, patch } from '../../core/api';
import { useLive } from '../../core/live';
import { whatsapp } from '../../core/out';
import { dayName, dayOf, exact as rs, time } from '../../core/format';
import { act, ask, Btn, Card, Columns, Pill, Section, Txt, Icons as I } from '../../ui';
import { useNav } from '../../nav/context';
import { useSession } from '../../core/session';
import { useNames } from '../team/data';
import { byName, CALM, doIt, dueText, FROM, isOpen, KIND, riding, settled, STEP, statusOf, useRides, useRiderStatus, useTick, waits, who } from './data';
import { Attention, Call } from './Attention';
import { Fact } from './bits';
import { Items } from './Items';
import { NextStep } from './NextStep';
import { Place, Rider } from './Delivery';
import { DeliveredSheet } from './RiderSheets';
import { MakeBill, Settle } from '../bills/Settle';
import { CancelSheet, ShareSheet, StatusSheet } from './OrderSheets';

// named: with its own heading (beside a list). toTop: the page scrolls up when something new waits for her, so she sees it.
export function OrderView({ o, onGone, named, toTop }) {
  useTick();
  const { go } = useNav();
  const rides = useRides(); const riders = useRiderStatus();
  const [sheet, setSheet] = useState('');
  const close = () => setSheet('');
  const st = (riders.data || {})[o.id]; const back = Object.values(rides.data || {}).find((r) => r.back && r.order === o.id); const ride = (rides.data || {})[o.id];
  const n = waits(o, st).length; const was = useRef(n);
  useEffect(() => { if (n > was.current && toTop) toTop(); was.current = n; }, [n]); // eslint-disable-line react-hooks/exhaustive-deps
  // Its bill waits for the payment: that bill is paid (and the order with it), so the money is counted.
  const [bill, setBill] = useState(null); const [make, setMake] = useState(false);
  const paid = async () => {
    if (o.billNo && !o.paid) { const b = await doIt(() => get(`/api/desk/bills/${encodeURIComponent(o.billNo)}`)); if (!b) return; if (b.unpaid && !b.cancelled) { setBill(b); return; } }
    // How it was paid is always asked, so the money lands in the drawer or in "Paid online".
    else if (!o.paid && o.status !== 'cancelled') { setMake(true); return; }
    else if (o.paid && o.billNo) {
      const b = await doIt(() => get(`/api/desk/bills/${encodeURIComponent(o.billNo)}`)); if (!b) return;
      if (!b.unpaid && !b.cancelled && !b.byTick) { if (await ask(`Bill ${b.no} is paid`, 'Cancel that bill there. You are asked if the money went back, and the order can then get a new bill.', 'Open the bill', { bad: false, no: 'Not now' })) go('bills', 'bill', { id: b.no, at: Date.now() }); return; }
    }
    doIt(() => patch(`/api/desk/orders/${encodeURIComponent(o.id)}`, { paid: !o.paid }), o.paid ? 'Marked as not paid' : 'Marked as paid');
  };
  const remove = async () => { if (await ask('Delete this order?', `${o.billNo ? `It leaves the lists of orders. Its bill ${o.billNo} stays and still counts: cancel it in Bills if the money was given back.` : 'It leaves every list and the sales.'} It can be brought back from the bin, in Backups and history.`, 'Delete the order') && await doIt(() => del(`/api/admin/orders/${encodeURIComponent(o.id)}`), 'Order deleted') !== null && onGone) onGone(); };
  const head = <Head o={o} named={named} onShare={() => setSheet('share')} />;
  const paper = o.status === 'cancelled' && !o.billNo ? null : (
    <Section title="Bill" testID="paper">
      <Txt t="small" c="soft">{o.billNo ? `Bill ${o.billNo} is made${o.paid || o.status === 'cancelled' ? '' : ', waiting for the payment'}.` : o.paid ? 'It is paid, but it has no bill yet.' : o.back ? `Bill ${o.back.no} was cancelled and ${rs(o.back.amount)} given back ${o.back.how === 'cash' ? 'in cash' : 'online'}. The order counts again when it is paid.` : 'No bill yet.'}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
        {o.billNo ? <Btn small icon={I.FileText} title="Open the bill" onPress={() => go('bills', 'bill', { id: o.billNo, at: Date.now() })} testID="open-bill" /> : null}
        {!o.billNo && o.status !== 'cancelled' ? <Btn small icon={I.Printer} title="Print the bill" onPress={() => go('billing', 'order', { id: o.id, print: true, at: Date.now() })} testID="print-bill" /> : null}
        {!o.paid && o.status !== 'cancelled' ? <Btn small icon={I.Banknote} title="Take the payment" onPress={() => go('billing', 'order', { id: o.id, at: Date.now() })} testID="take-pay" /> : null}
      </View>
    </Section>);
  const more = (
    <Section title="Change something" testID="more">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
        {o.status === 'cancelled' && o.refund && !o.refund.need ? null : <Btn small title="Another step" icon={I.ListChecks} onPress={() => setSheet('status')} testID="other-step" />}
        {settled(o) || (o.status === 'cancelled' && !o.paid) ? null : <Btn small title={o.paid ? 'Mark as not paid' : 'Mark as paid'} icon={I.Banknote} onPress={paid} testID="toggle-paid" />}
        {isOpen(o) ? <Btn small kind="bad" title="Cancel the order" icon={I.CircleX} onPress={() => setSheet('cancel')} testID="cancel" /> : null}
        <Btn small kind="bad" title="Delete" icon={I.Trash2} onPress={remove} testID="delete" />
      </View>
    </Section>);
  return (
    <View style={{ gap: S.lg }} testID="order-view">
      <Attention o={o} st={st} />
      <Columns at={760} share={1.3}
        left={<>{head}<NextStep o={o} ride={ride} onDelivered={() => setSheet('delivered')} /><Items o={o} /></>}
        right={<>{o.type === 'delivery' ? <><Rider o={o} st={st} ride={ride || back} /><Place o={o} st={st} /></> : null}{paper}{more}<Past o={o} /></>} />
      <Settle bill={bill} onClose={() => setBill(null)} />
      <MakeBill order={make && !o.paid ? o : null} onClose={() => setMake(false)} />
      <CancelSheet o={o} open={sheet === 'cancel'} onClose={close} />
      <StatusSheet o={o} open={sheet === 'status'} onClose={close} onCancel={() => setSheet('cancel')} />
      <ShareSheet id={sheet === 'share' ? o.id : ''} onClose={close} />
      <DeliveredSheet o={o} open={sheet === 'delivered' && riding(o)} onClose={close} />
    </View>
  );
}
function Head({ o, named, onShare }) {
  const { go } = useNav(); const { second } = useSession();
  const [word, tone] = statusOf(o);
  const chats = useLive('/api/desk/chats', CALM); const unread = (((chats.data || {}).rows || []).find((r) => r.id === o.id) || {}).unread;
  const hello = `Hello${o.name ? ` ${o.name.split(' ')[0]}` : ''}, this is Pick Me Cafe. Your order ${o.id} is ${o.status === 'pending' ? 'with us' : STEP[o.status][0].toLowerCase()}.`;
  return (
    <Card style={{ gap: S.md }} testID="order-head">
      {named ? <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.md }}><Txt t="figure" accessibilityRole="header" numberOfLines={2} style={{ flex: 1 }}>{who(o)}{o.tableNo && o.name ? `, ${o.name}` : ''}</Txt><Txt t="figure">{rs(o.total)}</Txt></View> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Pill text={word} tone={tone} />{settled(o) ? <Pill text={o.refund.how === 'credit' ? 'Kept as points' : 'Refunded'} /> : o.status === 'cancelled' && !o.paid ? null : <Pill text={o.paid ? 'Paid' : 'Not paid'} tone={o.paid ? 'ok' : 'warn'} />}{o.hasWhole ? <Pill text="Cake order" tone="gold" icon={I.Cake} /> : null}</View>
      <View style={{ gap: S.xs }}>
        <Fact label="Order">{o.id}, {KIND[o.type] || o.type}</Fact>
        <Fact label="For" c={o.schedule ? 'goldText' : 'ink'}>{dueText(o.schedule)}</Fact>
        <Fact label="Came in">{dayName(dayOf(o.createdAt))}, {time(o.createdAt)}, {FROM[o.source] || 'Website'}{o.takenBy ? `, taken by ${byName((o.ack || {}).by, o.takenBy.name || o.takenBy, second)}` : ''}</Fact>
        {o.phone ? <Fact label="Phone">{o.phone}</Fact> : null}
        {o.cancelReason ? <Fact label="Why" c="bad">{o.cancelReason}</Fact> : null}
        {o.refund && !o.refund.need ? <Fact label="Refund">{o.refund.how === 'credit' ? `${rs(o.refund.amount)} kept as Pick Me points` : `${rs(o.refund.amount)} given back`}{o.refund.by || o.refund.name ? `, by ${byName(o.refund.by, o.refund.name, second)}` : ''}</Fact> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
        <Call phone={o.phone} name={o.name ? o.name.split(' ')[0] : ''} />
        {o.phone ? <Btn small icon={I.Send} title="WhatsApp" onPress={() => act(() => whatsapp(o.phone, hello))} testID="whatsapp" /> : null}
        <Btn small icon={I.MessageCircle} title={unread ? `Chat, ${unread} new` : 'Chat'} onPress={() => go('chats', 'main', { id: o.id, at: Date.now() })} testID="chat" />
        {o.type === 'delivery' ? <Btn small icon={I.Link} title="Send the tracking link" onPress={onShare} testID="share-link" /> : null}
      </View>
    </Card>
  );
}
const plain = (t) => String(t || '').replace(/\bDriver\b/g, 'Rider').replace(/\bdriver\b/g, 'rider').replace(/\bAcknowledged\b/g, 'Received').replace(/\backnowledged\b/g, 'received').replace(/\bpending\b/g, 'new');
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
function Past({ o }) {
  const [all, setAll] = useState(false); const names = useNames();
  const by = (b) => (b === 'customer' ? 'The customer' : b === 'auto' ? 'By itself' : cap(names(b)));
  const log = (o.log || []).slice().reverse(); const shown = all ? log : log.slice(0, 4);
  if (!log.length) return null;
  return (
    <Section title="What happened" action={log.length > 4 ? (all ? 'Show less' : `Show all ${log.length}`) : undefined} onAction={() => setAll(!all)} gap={S.sm} testID="past">
      {shown.map((l, i) => <View key={`${l.at}${i}`} style={{ flexDirection: 'row', gap: S.md }}><Txt t="small" c="soft" style={{ width: 68, fontVariant: ['tabular-nums'] }}>{time(l.at)}</Txt><View style={{ flex: 1 }}><Txt t="small">{plain(l.what || l.text)}</Txt><Txt t="tiny" c="faint">{by(l.by)}</Txt></View></View>)}
    </Section>
  );
}
