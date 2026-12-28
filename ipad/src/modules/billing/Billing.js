// Where Billing opens: the tables, a new order, and everything that still has to be paid. go('billing', 'main', { table: 3 }),
// { tab: '<id>' } or { order: '<id>' } opens that order straight away.
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { R, S, styles, useC } from '../../core/theme';
import { ago, dayName, lines, plural, today } from '../../core/format';
import { useNav } from '../../nav/context';
import { Btn, Card, Columns, Empty, Grid, IconBtn, Icons as I, Load, Pill, Press, Screen, Section, Txt, toast } from '../../ui';
import { TYPE, cash, isOld, tabName, titleOf, totals } from './rules';
import { asBill, clear, comesTo, lookSides, useBill } from './store';
import { billFirst, collected, deliveryBill, laterBill, openOrders, openTab, startNew, startTable, toPay } from './actions';
import { useShop } from './useShop';
import { ChoiceHost } from './Choice';
import { DeliverySheet, LaterSheet } from './StartSheets';

const STEP = { pending: 'New', acknowledged: 'Received', preparing: 'Preparing', ready: 'Ready', done: 'Done' };
const useS = styles((C) => ({
  tile: { minHeight: 92, borderRadius: R.md, borderWidth: 1, borderColor: C.line, backgroundColor: C.sunk, padding: S.md, justifyContent: 'space-between' },
  busy: { backgroundColor: C.goldSoft, borderColor: C.gold }, old: { backgroundColor: C.badSoft, borderColor: C.bad },
  row: { flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 64, paddingVertical: S.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
}));

export default function Billing({ params, push, navigation }) {
  const shop = useShop();
  const C = useC();
  const { bill: b } = useBill();
  const [sheet, setSheet] = useState('');
  const till = () => push('till');
  // A QR that was left before the customer paid: asked now and then whether the money came after all.
  useEffect(() => { lookSides(); const n = setInterval(lookSides, 20000); return () => clearInterval(n); }, []);
  const start = async (run) => { if (await run) till(); };
  // Asked for from another part of the app: opened once the list of open orders is here.
  const wish = useRef('');
  const { table, tab, order } = params;
  useEffect(() => {
    const key = [table, tab, order].filter(Boolean).join();
    if (!key) wish.current = '';
    if (!key || wish.current === key || (!order && (!shop.tabs || !shop.setup))) return;
    wish.current = key;
    navigation.setParams({ table: undefined, tab: undefined, order: undefined });
    const t = tab && shop.tabs.find((v) => v.id === tab);
    if (order) push('order', { id: order, print: params.print });
    else if (table) start(startTable(Number(table), shop.tabs));
    else if (t) start(openTab(t));
    else toast('That order is closed already.', 'bad');
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const print = async (t) => { if (!(await openTab(t))) return; const bill = await billFirst(shop.tabs); if (bill && bill.id) push('receipt', { id: bill.id, bill, print: true }); else till(); };
  const t = totals(b);
  const going = !b.tabId && !b.orderId && b.lines.length;
  const waiting = openOrders(shop.orders);
  const due = (shop.tabs || []).filter((v) => !v.paid).reduce((n, v) => n + comesTo(v), 0);
  const tabs = (shop.tabs || []).slice().sort((x, y) => String(x.openedAt).localeCompare(String(y.openedAt)));

  return (
    <Screen title="Billing" note={shop.tabs ? (tabs.length ? `${plural(tabs.length, 'open order')}, ${due ? `${cash(due)} to be paid` : 'all paid'}` : 'No open orders') : undefined} live={shop.lives}
      actions={<Btn kind="main" icon={I.Plus} title="New takeaway" onPress={() => start(startNew())} testID="new-takeaway" />}>
      {going ? <Card style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, flexWrap: 'wrap' }}><I.ShoppingBasket size={22} color={C.goldText} /><View style={{ flex: 1, minWidth: 180 }}><Txt t="strong">{titleOf(b)}, not finished</Txt><Txt t="small" c="soft" numberOfLines={1}>{lines(b.lines)}</Txt></View><Txt t="strong">{cash(t.total)}</Txt>{b.sent ? null : <Btn title="Clear" kind="quiet" onPress={clear} />}<Btn title="Go on" onPress={till} testID="go-on" /></Card> : null}
      <Load of={shop.live} rows={4}>{() => (
        <>
          <Tables shop={shop} onTable={(n) => start(startTable(n, shop.tabs))} onLater={() => setSheet('later')} onDelivery={() => setSheet('delivery')} />
          <Columns at={760} share={1.1}
            left={<Section title="Open orders" gap={0}>{tabs.length ? tabs.map((x, i) => <OpenRow key={x.id} t={x} last={i === tabs.length - 1} onOpen={() => start(openTab(x))} onPrint={() => print(x)} />) : <Empty icon={I.Armchair} title="No open orders" text="Tap a table to start one. It stays here until it is paid." />}</Section>}
            right={<Section title="Online orders to finish or pay" gap={0}>{waiting.length ? waiting.map((o, i) => <OnlineRow key={o.id} o={o} last={i === waiting.length - 1} push={push} />) : <Empty icon={I.CircleCheck} title="Nothing waiting" text="Website and app orders that are not finished or not paid show here." />}</Section>} />
        </>
      )}</Load>
      <LaterSheet open={sheet === 'later'} shop={shop} onClose={() => setSheet('')} onStart={(v) => { setSheet(''); start(startNew(laterBill(v))); }} />
      <DeliverySheet open={sheet === 'delivery'} off={shop.content && shop.content.deliveryOff} onClose={() => setSheet('')} onStart={(v) => { setSheet(''); start(startNew(deliveryBill(v, shop.content))); }} />
      <ChoiceHost />
    </Screen>
  );
}

function Tables({ shop, onTable, onLater, onDelivery }) {
  const s = useS();
  const { width } = useNav();
  const wide = width < 640 ? 125 : 100; // five tables beside each other, or rows of two or three: never one alone in a row
  const n = Number(shop.setup.tables) || 5;
  return (
    <Section title="Tables">
      <Grid even min={wide} gap={S.md}>
        {Array.from({ length: n }, (_, i) => i + 1).map((no) => {
          const t = (shop.tabs || []).find((v) => v.kind === 'table' && v.table === no); const old = t && isOld(t);
          return (
            <Press key={no} onPress={() => onTable(no)} label={t ? `Table ${no}, ${cash(comesTo(t))}, opened ${ago(t.openedAt || t.at)}` : `Table ${no}, free`} testID={`table-${no}`} style={[s.tile, t && s.busy, old && s.old]}>
              <Txt t="head">Table {no}</Txt>
              {t ? <View><Txt t="strong" c={old ? 'bad' : 'goldText'}>{cash(comesTo(t))}</Txt><Txt t="tiny" c={old ? 'bad' : 'soft'} numberOfLines={1}>{t.bill && !t.bill.stale ? 'Bill printed' : ago(t.openedAt || t.at)}</Txt></View> : <Txt t="small" c="faint">Free</Txt>}
            </Press>
          );
        })}
      </Grid>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Btn icon={I.Clock} title="Takeaway for later" onPress={onLater} testID="new-later" /><Btn icon={I.Bike} title="Delivery by phone" onPress={onDelivery} testID="new-delivery" /></View>
    </Section>
  );
}

function OpenRow({ t, last, onOpen, onPrint }) {
  const s = useS();
  const old = isOld(t);
  const known = asBill(t);
  const when = t.kind === 'later' && t.schedule && t.schedule.date !== today() ? dayName(t.schedule.date) : '';
  return (
    <View style={[s.row, last && { borderBottomWidth: 0 }]}>
      <Press still onPress={onOpen} label={`Open ${tabName(t)}`} testID={`tab-${t.id}`} style={{ flex: 1, minHeight: 48, justifyContent: 'center', gap: S.xxs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, flexWrap: 'wrap' }}><Txt t="strong">{tabName(t)}</Txt>{t.paid ? <Pill text="Paid" tone="ok" /> : known.paidRef ? <Pill text="Paid with Fonepay, save the bill" tone="ok" /> : known.sent ? <Pill text="Is the bill saved? Open it" tone="warn" /> : t.bill ? <Pill text={t.bill.stale ? 'Changed after its bill' : 'Bill printed'} tone={t.bill.stale ? 'warn' : 'gold'} /> : null}{old ? <Pill text="Open over 3 hours" tone="bad" /> : null}</View>
        <Txt t="small" c="soft" numberOfLines={2}>{lines(t.lines)}</Txt>
        <Txt t="tiny" c="faint">{[when, t.kind !== 'later' && t.kind !== 'delivery' ? t.name : t.phone, t.byName, ago(t.openedAt || t.at)].filter(Boolean).join(', ')}</Txt>
      </Press>
      <Txt t="strong" style={{ fontVariant: ['tabular-nums'] }}>{cash(comesTo(t))}</Txt>
      {t.paid ? <Btn small title="Collected" onPress={() => collected(t)} testID={`collected-${t.id}`} /> : t.kind === 'delivery' || !t.lines.length ? <View style={{ width: 44 }} /> : <IconBtn icon={I.Printer} label={`Print the bill of ${tabName(t)}`} onPress={onPrint} testID={`print-${t.id}`} />}
    </View>
  );
}
function OnlineRow({ o, last, push }) {
  const s = useS();
  const open = (more) => push('order', { id: o.id, ...more });
  const paid = o.paid ? 'paid' : o.billNo ? `bill ${o.billNo} waits for the payment` : 'not paid';
  return (
    <View style={[s.row, last && { borderBottomWidth: 0 }]}>
      <Press still onPress={() => open()} label={`Bill of order ${o.id}`} testID={`order-${o.id}`} style={{ flex: 1, minHeight: 48, justifyContent: 'center', gap: S.xxs }}>
        <Txt t="strong">{o.type === 'dinein' && o.tableNo ? `Table ${o.tableNo}` : TYPE[o.type] || o.type}, {o.name || 'Guest'}</Txt>
        <Txt t="small" c="soft" numberOfLines={2}>{lines(o.lines)}</Txt>
        <Txt t="tiny" c="faint">{[o.id, STEP[o.status] || o.status, paid].join(', ')}</Txt>
      </Press>
      <View style={{ alignItems: 'flex-end', gap: S.xs }}>
        <Txt t="strong" style={{ fontVariant: ['tabular-nums'] }}>{cash(o.total)}</Txt>
        <Btn small title={toPay(o) || (o.billNo && !o.paid) ? 'Take payment' : 'Bill'} onPress={() => open()} testID={`bill-${o.id}`} />
      </View>
      <IconBtn icon={I.Printer} label={`Print the bill of order ${o.id}`} onPress={() => open({ print: true })} testID={`print-${o.id}`} />
    </View>
  );
}
