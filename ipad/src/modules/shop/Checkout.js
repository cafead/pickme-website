// The last steps of a customer's order: how, when, who, how they pay, what comes off, and the button.
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Card, Chips, Columns, Empty, Field, Icons as I, Seg, Toggle, Txt } from '../../ui';
import { S } from '../../core/theme';
import { blobOf } from '../../core/photo';
import { done } from '../../core/haptic';
import { lines as itemsText, rs } from '../../core/format';
import { BS } from '../../core/bs';
import { ask, post, postOnce, upload } from './client';
import { firstSlot, openState, slotText } from './logic';
import { addOrder, addressesOf, clearCart, loadAccount, saveAddresses, set, useShop } from './store';
import { samePhone, sums } from './sums';
import { Notice, Page, SendBtn } from './Stage';
import { Block, Options, SumLines, When } from './parts';
import { Wish } from './Cake';
import { latin } from '../orders/digits';
import { phoneFault } from './Book';
import { Address, WAYS } from './Where';
import { PayWays } from './PayWays';
import { CheckoutSpin } from './Spin';
import { useWheel } from './wheel';

export default function Checkout({ push, back, navigation }) {
  const s = useShop();
  return <Page title="Checkout" back={back} push={push}>{(c) => (s.cart.length ? <Form c={c} push={push} navigation={navigation} /> : <Empty icon={I.ShoppingBasket} title="Nothing in the order yet" action="See the menu" onAction={() => push('main', { tab: 'menu' })} />)}</Page>;
}

function Form({ c, push, navigation }) {
  const s = useShop();
  const { cart, account, cfg } = s;
  const whole = cart.some((l) => l.whole);
  const lead = whole ? Math.max(Number((c.cake || {}).noticeHours) || 0, ...cart.map((l) => (l.whole && l.notice) || 0)) : 0;
  const shut = !whole && !openState(c).open;
  const [f, setF] = useState({ type: '', when: 'now', date: '', time: '', table: '', name: s.profile.name, phone: s.profile.phone, address: s.profile.address, notes: '', method: 'later', change: 0, txn: '', keep: true, usePoints: false });
  const [pin, setPin] = useState(null);
  const [est, setEst] = useState(null);
  const [fonepay, setFonepay] = useState(false);
  const [looked, setLooked] = useState({});
  const [spin, setSpin] = useState(null);
  const [tried, setTried] = useState(false);
  const wheel = useWheel();
  const change = (more) => setF((x) => ({ ...x, ...more }));

  // The spot chosen on the map page.
  useEffect(() => { if (s.picked && s.picked.for === 'checkout') { setPin(s.picked.pin); set({ picked: null }); } }, [s.picked]);
  useEffect(() => { if (wheel && wheel.open && !wheel.open.used) setSpin(wheel.open); }, [wheel]);
  useEffect(() => { loadAccount(); ask('/api/pay/fonepay/available').then((r) => setFonepay(Boolean(r.customers))).catch(() => {}); }, []);
  // Delivery right now: off, or every rider busy.
  useEffect(() => { if (f.type === 'delivery') ask(`/api/delivery/estimate${pin ? `?lat=${pin.lat}&lng=${pin.lng}` : ''}`).then(setEst).catch(() => {}); }, [f.type, pin]);

  // The ways the cafe allows today. A whole cake can always be picked up. One way left is chosen by itself.
  const allow = c.ordering || {};
  const noRider = Boolean(c.deliveryOff || (est && est.off));
  const ways = ['dinein', 'pickup', 'delivery'].filter((k) => (k === 'pickup' && whole) || (allow[k] !== false && !(k === 'delivery' && noRider) && !(k === 'dinein' && whole)));
  const type = ways.length === 1 ? ways[0] : ways.includes(f.type) ? f.type : '';
  const cod = (c.features || {}).cod !== false;
  const door = type === 'delivery' && cod;
  const method = f.method === 'later' && door ? 'cod' : f.method === 'cod' && !door ? 'later' : f.method;
  const later = whole || shut || f.when === 'later';
  // Closed now: the first time the cafe can take is chosen and said.
  useEffect(() => { if (shut && !f.date) { const x = firstSlot(c, 0.5); if (x) change({ date: x.day.ad, time: x.time }); } }, [shut]); // eslint-disable-line react-hooks/exhaustive-deps

  // Points belong to the phone number: the account's own, or looked up once a whole number is typed.
  const mine = account && samePhone(account.me.phone, f.phone) ? account : null;
  const number = f.phone.replace(/\D/g, '').slice(-10);
  const lookedFor = useRef('');
  useEffect(() => {
    if (!s.real || mine || number.length < 10 || lookedFor.current === number || !(cfg && cfg.points)) return undefined;
    const t = setTimeout(() => { lookedFor.current = number; post('/api/lookup', { phone: f.phone.trim(), device: s.device }).then((r) => setLooked((x) => ({ ...x, [number]: r.points ? r.points.balance : 0 }))).catch(() => {}); }, 700);
    return () => clearTimeout(t);
  }, [number, mine, cfg, s.real]); // eslint-disable-line react-hooks/exhaustive-deps
  const points = cfg && cfg.points ? { balance: mine && mine.points ? mine.points.balance : looked[number] || 0, sure: Boolean(mine && mine.canSpend) } : { balance: 0, sure: false };
  const m = sums({ c, cart, type, pin, method, points, usePoints: f.usePoints, welcomeDue: account && account.me.welcomeDue, spin, maxRs: wheel && wheel.maxRs });

  const phoneBad = phoneFault(f.phone);
  const missing = () => {
    setTried(true);
    if (!type) return `Choose how: ${WAYS.filter(([k]) => ways.includes(k)).map(([, title]) => title.toLowerCase()).join(', ')}.`;
    if (phoneBad) return phoneBad;
    if (type === 'delivery' && !f.address.trim() && !pin) return 'Write the delivery address, or pin it on the map. One of the two is needed.';
    if (later && (!f.date || !f.time)) return whole ? 'Choose when the cake is needed.' : 'Choose a day and a time.';
    return '';
  };
  const send = async (owner) => {
    const wish = (whole && s.cakeWish) || {};
    const refPhoto = wish.photo ? (await upload('/api/proof', await blobOf(wish.photo), 'image/jpeg')).file : '';
    const at = type === 'delivery' ? pin : null;
    let r;
    try {
      r = await postOnce('/api/orders', {
        type, name: f.name.trim(), phone: f.phone.trim(), address: type === 'delivery' ? f.address.trim() : '', tableNo: type === 'dinein' ? f.table : '',
        lines: cart.map((l) => ({ itemId: l.itemId, label: l.label, qty: l.qty, extras: l.extras || [], ...(l.addons ? { addons: l.addons } : {}) })),
        when: later ? 'later' : 'now', date: later ? f.date : '', time: later ? f.time : '', dateBs: later ? BS.label(f.date) : '',
        cakeMessage: (wish.message || '').trim(), occasion: (wish.occasion || '').trim(), refPhoto,
        notes: [f.notes.trim(), `Ordered on ${owner}'s iPad`].filter(Boolean).join('\n'),
        method, txn: ['esewa', 'fonepay'].includes(method) ? f.txn.trim() : '', change: method === 'cod' ? f.change : 0,
        device: s.device, location: at ? { lat: at.lat, lng: at.lng, acc: 0 } : null, usePoints: f.usePoints ? m.pointsUse : 0, spinId: spin && m.wheelOff ? spin.id : '',
      });
    } catch (e) { if (/spin/i.test(e.message)) setSpin(null); throw e; }
    set({ profile: { ...s.profile, name: f.name.trim(), phone: f.phone.trim(), address: type === 'delivery' ? f.address.trim() : s.profile.address } });
    const order = {
      kind: 'order', id: r.id, key: r.key, status: 'pending', total: r.total, type, tableNo: type === 'dinein' ? f.table : '', createdAt: new Date().toISOString(), hasWhole: whole,
      sum: { food: m.food, fee: m.fee, welcome: m.welcome, points: m.pointsOff, wheel: m.wheelOff, percent: spin && m.wheelOff ? spin.percent : 0, total: r.total },
      lines: cart.map((l) => ({ itemId: l.itemId, name: l.name, label: l.label, qty: l.qty, extras: l.extraNames || [], extraIds: l.extras || [], whole: Boolean(l.whole) })),
      schedule: later ? { date: f.date, time: f.time, bs: BS.label(f.date) } : null, pointsAsked: f.usePoints && !points.sure ? m.pointsUse : 0,
    };
    const places = addressesOf(s);
    if (type === 'delivery' && f.keep && f.address.trim().length >= 5 && places.length < 10 && !places.some((a) => a.text === f.address.trim())) {
      saveAddresses([...places, { id: s.device.slice(0, 6) + Date.now().toString(36), label: places.length ? '' : 'Home', text: f.address.trim(), ...(at ? { lat: at.lat, lng: at.lng } : {}) }]).catch(() => {});
    }
    // Fonepay: not an order until Fonepay confirms the money, so the basket stays until then.
    if (r.pay === 'fonepay' && r.fonepay) { set({ pay: { ...r.fonepay, key: r.key, id: r.id, total: r.total, type, order } }); navigation.replace('pay'); return; }
    addOrder(order); clearCart(); done(); loadAccount();
    navigation.replace('order', { id: r.id });
  };
  const slot = later && f.date && f.time ? slotText(f.date, f.time) : '';
  const wayName = (WAYS.find(([k]) => k === type) || [])[1];

  return (
    <Columns share={1.35} at={760}
      left={<>
        {shut ? <Notice tone="warn" title={`The cafe is closed ${openState(c).notice ? 'today' : 'now'}`} text={slot ? `The order comes ${slot}. You can choose another time below.` : 'Choose a day and a time.'} /> : null}
        <Card style={{ gap: S.lg }}>
          <Block label="How">
            {ways.length === 1 ? <Notice text={{ dinein: 'At the cafe. The other ways are switched off now.', pickup: 'Pickup from the cafe. The other ways are not open for this order.', delivery: 'Delivery in Hetauda. The other ways are switched off now.' }[type]} />
              : ways.length ? <Options list={WAYS.filter(([k]) => ways.includes(k)).map(([id, title]) => ({ id, title, testID: `how-${id}` }))} value={type} onChange={(v) => change({ type: v })} /> : <Notice tone="bad" text="No way of ordering is switched on." />}
            {tried && !type ? <Txt t="small" c="bad">Choose one of these.</Txt> : null}
            {noRider && allow.delivery !== false ? <Txt t="small" c="soft">Delivery is not available right now.</Txt> : null}
          </Block>
          {type === 'dinein' ? <Block label="Table (optional)"><Chips options={Array.from({ length: Number(c.tables) || 5 }, (_, n) => [String(n + 1), `Table ${n + 1}`])} value={f.table} onChange={(v) => change({ table: v === f.table ? '' : v })} /></Block> : null}
          {type === 'delivery' ? <Address c={c} f={f} change={change} pin={pin} setPin={setPin} est={est} push={push} /> : null}
          {whole || shut ? null : <Block label="When"><Seg options={[['now', 'Now'], ['later', 'Later']]} value={f.when} onChange={(when) => change({ when })} /></Block>}
          {later ? <When c={c} lead={whole ? lead : 0.5} date={f.date} time={f.time} error={tried} onChange={(date, time) => change({ date, time })} /> : null}
          {whole ? <Txt t="small" c="soft">Whole cakes need {lead} hours at least.</Txt> : null}
        </Card>
        {whole ? <Card style={{ gap: S.lg }}><Wish /></Card> : null}
        <Card style={{ gap: S.lg }}>
          <Field label={['esewa', 'fonepay'].includes(method) ? 'Phone (the cafe calls to confirm the payment)' : 'Phone'} value={f.phone} onChangeText={(phone) => change({ phone: latin(phone) })} keyboardType="phone-pad" maxLength={20} placeholder="98XXXXXXXX" error={tried ? phoneBad : ''} testID="phone" />
          <Field label="Name (optional)" value={f.name} onChangeText={(name) => change({ name })} maxLength={80} hint="Ordering from abroad? Write the name and phone of the person who gets it." />
          <Field label="Note for the cafe (optional)" value={f.notes} onChangeText={(notes) => change({ notes })} multiline maxLength={440} placeholder="Less sweet, no ice, extra napkins" />
        </Card>
      </>}
      right={<>
        <CheckoutSpin wheel={wheel} spin={spin} nothing={Boolean(spin) && !m.wheelOff} onSpin={setSpin} />
        <Card style={{ gap: S.lg }}>
          <PayWays c={c} type={type} door={door} fonepay={fonepay} method={method} f={f} change={change} total={m.total} />
          {m.canPoints ? <Toggle title={`Use ${m.pointsUse} of ${points.balance} points`} note={`${rs(m.pointsWorth)} off${points.sure ? '' : '. Staff take them off at the counter, once they know the phone is yours'}`} value={f.usePoints} onChange={(usePoints) => change({ usePoints })} last /> : points.balance ? <Txt t="small" c="soft">This number has {points.balance} points. They can be used from {(c.loyalty || {}).minSpend} points, signed in or when paying at the cafe or the door.</Txt> : null}
        </Card>
        <Card style={{ gap: S.sm }}>
          {cart.map((l, n) => <Txt key={n} t="small" c="soft">{l.qty} × {l.name}{l.label ? ` (${l.label})` : ''}{(l.extraNames || []).length ? `, with ${l.extraNames.join(', ')}` : ''}</Txt>)}
          <SumLines of={{ food: m.food, fee: m.fee, welcome: m.welcome, points: m.pointsOff, wheel: m.wheelOff, percent: spin ? spin.percent : 0 }} />
          <View style={{ flexDirection: 'row', alignItems: 'baseline' }}><Txt t="strong" style={{ flex: 1 }}>To pay</Txt><Txt t="figure" testID="total">{rs(m.total)}</Txt></View>
          {m.earn > 0 && cfg && cfg.points ? <Txt t="small" c="soft">Gives {m.earn} points when it is done.</Txt> : null}
          <SendBtn form={[f, pin]} icon={I.Check} testID="place" title={slot ? `Place the order for ${slot}` : 'Place the order'} looking="Would place the order" check={missing} onSend={send}
            would={[`Send ${rs(m.total)}: ${itemsText(cart)}`, `${wayName || ''}${f.table && type === 'dinein' ? `, table ${f.table}` : ''}${slot ? `, ${slot}` : ', now'}`, method === 'fonepayapi' ? 'Show a Fonepay QR with the amount. The cafe gets the order once it is paid' : 'Ring the phones of the staff until someone receives it', type === 'delivery' ? 'Ask the rider for his time to the cafe' : '', 'Take counted things off the stock']} />
        </Card>
      </>} />
  );
}
