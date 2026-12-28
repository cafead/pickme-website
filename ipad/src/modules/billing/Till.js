// One order: the menu at the left and its bill always in sight at the right. Upright (and in a narrow window) the bill is a
// bar at the bottom that opens over the menu.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { R, S, useC } from '../../core/theme';
import { useNav } from '../../nav/context';
import { Empty, IconBtn, Icons as I, Load, Press, Txt, act as run, toast } from '../../ui';
import { cash, discountFault, titleOf, totals } from './rules';
import { change, hands, lastBill, useBill } from './store';
import { billFirst, cancelOrder, collected, deleteTab, fault, leave, lookSent, moveTo, oneBill, orderLink, printedFresh, saveTab, sendDelivery, startNew } from './actions';
import { useShop } from './useShop';
import { ChoiceHost } from './Choice';
import { CustomerSheet, DiscountSheet, ItemSheet, LineSheet, MoveSheet, NewItemSheet } from './panels';
import { LinkSheet } from './StartSheets';
import Cart, { BillState } from './Cart';
import MapPin from './MapPin';
import Menu from './Menu';

const SIDE = 380;
export default function Till({ navigation }) {
  const shop = useShop();
  const { bill: b } = useBill();
  const C = useC();
  const { width, go } = useNav();
  const still = useReducedMotion();
  const [panel, setPanel] = useState(''); // customer | discount | move | pin
  const [line, setLine] = useState(null);
  const [item, setItem] = useState(null);
  const [fresher, setFresher] = useState(null); // the new item being typed
  const [link, setLink] = useState(null);
  const [up, setUp] = useState(false);
  const beside = width >= 800;
  const order = useMemo(() => (b.orderId ? (shop.orders || []).find((o) => o.id === b.orderId) || null : null), [b.orderId, shop.orders]);
  const t = totals(b);

  const back = useCallback(async () => { if (await leave()) navigation.popToTop(); }, [navigation]);
  // Swiping back at the screen's edge keeps the order too.
  useEffect(() => navigation.addListener('beforeRemove', (e) => { if (['GO_BACK', 'POP'].includes(e.data.action.type)) leave(); }), [navigation]);
  const receipt = (bill, more) => { navigation.popToTop(); navigation.push('receipt', { id: bill.id, bill, ...more }); };
  // A save that got no answer: asked again until the cafe says whether the bill is there.
  const waits = Boolean(b.sent);
  useEffect(() => {
    if (!waits) return undefined;
    const ask = async () => { if (hands.paying) return; const v = await lookSent(); if (v && v.id) receipt(v); };
    ask(); const n = setInterval(ask, 5000);
    return () => clearInterval(n);
  }, [waits]); // eslint-disable-line react-hooks/exhaustive-deps
  const wrong = (why) => { toast(why, 'bad'); setPanel(discountFault(b) ? 'discount' : 'customer'); };
  const act = {
    editLine: setLine,
    customer: () => setPanel('customer'), discount: () => setPanel('discount'), move: () => setPanel('move'), pin: () => setPanel('pin'),
    repeat: () => change({ lines: lastBill().map((l) => ({ ...l })) }),
    save: async () => { if ((await saveTab()) === true) toast(`${titleOf(b)} is saved.`); },
    pay: async () => {
      const why = await fault();
      if (why) { wrong(why); return; }
      // Its bill is printed already: that bill is paid, not a second one.
      const p = printedFresh(b, shop.tabs);
      if (p) { const bill = await run(() => oneBill(p.id)); if (bill) navigation.push('pay', { bill }); return; }
      navigation.push('pay');
    },
    print: async () => { const why = await fault(); if (why) { wrong(why); return; } const bill = await billFirst(shop.tabs, order); if (bill && bill.id) receipt(bill, { print: true }); },
    send: async () => { const sent = await sendDelivery(); if (sent) setLink(sent); },
    remove: async () => { const tab = (shop.tabs || []).find((v) => v.id === b.tabId); if (tab && await deleteTab(tab)) navigation.popToTop(); },
    collected: async () => { if (await collected({ id: b.tabId, title: titleOf(b) })) navigation.popToTop(); },
    more: () => startNew({ name: b.name, phone: b.phone }),
    openOrder: () => go('orders', 'order', { id: b.orderId }),
    cancelOrder: async () => { if (await cancelOrder(order)) navigation.popToTop(); },
    link: async () => { const l = await run(() => orderLink(order)); if (l) setLink(l); },
  };
  const newItem = useCallback((name, group) => setFresher({ name, group }), []);
  const ready = shop.content && shop.setup;

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: C.bg }}>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingLeft: S.md, paddingRight: S.xl, paddingTop: S.md, paddingBottom: S.sm }}>
          <IconBtn icon={I.ChevronLeft} label="Back to all orders" size={26} onPress={back} testID="back" />
          <Txt t="title" style={{ flex: 1 }} numberOfLines={1} accessibilityRole="header">{titleOf(b)}</Txt>
          {beside ? null : <BillState b={b} />}
        </View>
        {b.paid ? (beside ? <Empty icon={I.CircleCheck} title="Paid, waits to be collected" text="Nothing can be added to it any more. If the customer wants something else, make a new order." action="New order for more" onAction={act.more} /> : <Cart shop={shop} order={order} act={act} />) : ready ? <Menu shop={shop} lines={b.lines} onInfo={setItem} onNew={newItem} bottom={beside ? 0 : 84} /> : <View style={{ paddingHorizontal: S.xl }}><Load of={shop.live} rows={8}>{() => null}</Load></View>}
        {beside || b.paid ? null : <Dock t={t} b={b} onPress={() => setUp(true)} />}
        {!beside && up && !b.paid ? (
          <Animated.View entering={still ? undefined : FadeIn.duration(140)} exiting={still ? undefined : FadeOut.duration(100)} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}>
            <Cart shop={shop} order={order} act={act} onHide={() => setUp(false)} />
          </Animated.View>
        ) : null}
      </View>
      {beside ? <View style={{ width: SIDE, borderLeftWidth: 1, borderLeftColor: C.line }}><Cart shop={shop} order={order} act={act} /></View> : null}
      <LineSheet at={line} shop={shop} onClose={() => setLine(null)} />
      <CustomerSheet open={panel === 'customer'} shop={shop} onClose={() => setPanel('')} />
      <DiscountSheet open={panel === 'discount'} shop={shop} onClose={() => setPanel('')} />
      <MoveSheet open={panel === 'move'} shop={shop} onClose={() => setPanel('')} onPick={async (n) => { await moveTo(n); setPanel(''); }} />
      <MapPin open={panel === 'pin'} shop={shop} start={b.loc} onClose={() => setPanel('')} onPick={(p) => { change({ loc: p.loc, km: p.km, ...(b.feeTyped ? {} : { fee: p.fee }) }); setPanel(''); }} />
      <ItemSheet item={item} shop={shop} onClose={() => setItem(null)} />
      <NewItemSheet start={fresher} shop={shop} onClose={() => setFresher(null)} />
      <LinkSheet link={link} onClose={() => { if (link.first) navigation.popToTop(); setLink(null); }} />
      <ChoiceHost />
    </View>
  );
}
// The bill in one line, upright: how many, the last things tapped, the total.
function Dock({ t, b, onPress }) {
  const C = useC();
  const { bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const last = b.lines.slice(-3).reverse().map((l) => `${l.qty}× ${l.name}`).join(', ');
  return (
    <Press still onPress={onPress} label={`See the bill, ${t.count} items, ${cash(t.total)}`} testID="dock" style={{ position: 'absolute', left: S.lg, right: S.lg, bottom: Math.max(S.lg, bottom), minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, borderRadius: R.lg, backgroundColor: C.card, borderWidth: 1.5, borderColor: t.count ? C.gold : C.line, boxShadow: '0 6px 24px rgba(33,26,19,0.18)' }}>
      <View style={{ minWidth: 34, height: 34, borderRadius: R.pill, backgroundColor: C.goldSoft, alignItems: 'center', justifyContent: 'center' }}><Txt t="strong" c="goldText">{t.count}</Txt></View>
      <Txt t="small" c="soft" style={{ flex: 1 }} numberOfLines={2}>{last || 'Tap a price to add it'}</Txt>
      <Txt t="figure">{cash(t.total)}</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>{width < 360 ? null : <Txt t="small" c="goldText" style={{ fontWeight: '600' }}>See the bill</Txt>}<I.ChevronUp size={18} color={C.goldText} /></View>
    </Press>
  );
}
