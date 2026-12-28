// Taking the money. The amount and the ways to pay at the left; what belongs to the chosen way at the right: a number pad and
// the change for cash, a large QR for eSewa and Fonepay. How it is paid is never chosen beforehand (owner's rule).
import React, { useEffect, useRef, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { R, S, useC } from '../../core/theme';
import { imageUrl } from '../../core/api';
import { tick } from '../../core/haptic';
import { useNav } from '../../nav/context';
import { Btn, Card, Columns, Icons as I, Load, Press, Screen, Toggle, Txt, toast } from '../../ui';
import { cash, cents, isCash, isFonepay, payTypes, qrOf, quickCash, titleOf, totals, wantsQr } from './rules';
import { bill as billNow, change as keepPayment, hands, lookQrs, noteQr, useBill } from './store';
import { bodyOf, evenOut, lookSent, makeBill, settle, stillSame } from './actions';
import { askPaid, dropPaid, keepPaid, lookQrsOf, noteQrOf, usePaidIn } from '../bills/paidIn';
import { useShop } from './useShop';
import { ChoiceHost, choose } from './Choice';
import FonepayQr from './FonepayQr';
import { Delete } from './icons';

export default function Pay({ params, navigation }) {
  const shop = useShop();
  const { bill: b } = useBill();
  const C = useC();
  const [m, setM] = useState('');
  const [got, setGot] = useState('');
  const [keep, setKeep] = useState(false);
  const [printed, setPrinted] = useState(''); // why the cafe's printed QR is shown instead of one with the amount
  const { width, setBare } = useNav();
  // One under the other in a narrow window: a QR then goes on top. Decided once, or hiding the list of parts would swap the
  // two on an iPad mini and ask Fonepay for a second QR.
  const [narrow] = useState(width < 640 + 2 * S.xl);
  const one = params.bill; // a bill printed before, paid now
  // Saving empties the bill a moment before this page closes: the amount shown (and asked from Fonepay) stays what it was.
  const sum = useRef(0); if (b.lines.length) sum.current = totals(b).total;
  const total = one ? one.total : sum.current;
  const saving = useRef(false);
  // Fonepay has the money but the bill could not be saved (no internet): kept with the bill, so nobody is asked to pay twice.
  const { rows: paidIn } = usePaidIn();
  const oneIn = one && paidIn[`bill:${one.id}`];
  const orderIn = !one && b.orderId && paidIn[`order:${b.orderId}`]; // the same place the Bills part looks in
  const money = useRef(null);
  if (b.lines.length) money.current = b.paidRef || (orderIn ? { ref: orderIn.ref, total: orderIn.amount } : null);
  // { ref, total, body }: what Fonepay confirmed, and the bill it was for. The order may come to something else by now.
  const owed = one ? (oneIn ? { ref: oneIn.ref, total: oneIn.amount } : null) : money.current;
  const place = one ? `bill:${one.id}` : b.orderId ? `order:${b.orderId}` : ''; // where Bills looks for it too
  const [no, setNo] = useState(''); // why the server refused the bill of a paid QR

  useEffect(() => { hands.paying = true; return () => { hands.paying = false; }; }, []);
  // Behind this page: is the order still as this iPad shows it, is it saved already, and was an earlier QR paid after all?
  useEffect(() => {
    (async () => {
      if (!one && billNow().sent) { const v = await lookSent(); if (v && v.id) { show(v); return; } }
      if (!one && !(await stillSame())) { navigation.goBack(); return; }
    })();
    // Asked again now and then: a customer may finish paying a QR that is not on the screen any more.
    const look = () => { if (!saving.current) { if (place) lookQrsOf(place, onScreen.current); else lookQrs(onScreen.current); } };
    look(); const t = setInterval(look, 5000);
    return () => clearInterval(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const waits = !one && Boolean(b.sent);
  useEffect(() => {
    if (!waits) return undefined;
    const t = setInterval(async () => { if (saving.current) return; const v = await lookSent(); if (v && v.id) show(v); }, 5000);
    return () => clearInterval(t);
  }, [waits]); // eslint-disable-line react-hooks/exhaustive-deps
  const withAmount = !owed && isFonepay(m) && shop.setup && shop.setup.fonepayQr === true && !printed;
  const qr = qrOf(m, shop.content);
  const showing = !owed && (withAmount || Boolean(qr));
  // The QR gets the whole screen: the list of parts steps aside while a customer scans.
  useEffect(() => { setBare(showing); return () => setBare(false); }, [showing, setBare]);

  const show = (r) => { if (place) dropPaid(place); if (r.unpaid) { navigation.goBack(); return; } navigation.popToTop(); navigation.push('receipt', { id: r.id, bill: r }); };
  const finish = async (fonepayRef = '', body) => {
    if (saving.current) return;
    saving.current = true;
    let ref = fonepayRef;
    // Closed with the printed QR or cash: was a QR shown before paid after all? Then that is how it was paid.
    if (!ref) { const q = await askPaid(one || b.orderId ? shown.current : b.qrs); if (q && isFonepay(m)) ref = q.ref; else if (q) { saving.current = false; hold(q.ref); toast('The customer has paid with Fonepay already. No other money is needed.'); return; } }
    if (ref) hold(ref); // first of all: whatever happens now, nobody is asked to pay twice
    const way = ref ? types.find(isFonepay) || m : m;
    if (orderIn && orderIn.billRef !== b.ref) keepPayment({ ref: orderIn.billRef }, false);
    const how = { payment: way, received: isCash(m) && !ref ? got : 0, fonepayRef: ref };
    const r = one ? await settle(one, how) : await makeBill({ ...how, keepPaid: keep && b.kind === 'later', body });
    saving.current = false;
    // Another device made this order's bill first and it is not paid: this payment goes on that one.
    if (r && r.id && r.unpaid && b.orderId) { navigation.replace('pay', { bill: r }); return; }
    if (r && r.id) { show(r); return; }
    if (r && r.no) { setNo(r.no); return; }
    // Changed or closed on another device meanwhile: back to the order, which shows how it is now.
    if (r) { if (place && one) dropPaid(place); navigation.goBack(); }
  };
  const onScreen = useRef(''); // the QR a customer may be scanning now: that one closes the bill by itself
  const shown = useRef([]); // the QRs shown on this page for a printed bill or an online order
  const noted = (ref) => { onScreen.current = ref; shown.current = [...shown.current, { ref }].slice(-3); if (place) noteQrOf(place, { ref, amount: total, billRef: b.ref }); else noteQr({ ref, total, body: bodyOf(billNow()) }); };
  const hold = (ref) => {
    if (owed && owed.ref === ref) return;
    if (place) keepPaid(place, { ref, amount: total, billRef: b.ref }); else keepPayment({ paidRef: b.qrs.find((q) => q.ref === ref) || { ref, total, body: bodyOf(billNow()) }, qrs: [] }, false);
  };
  const giveBack = async () => {
    const yes = 'I gave it back';
    if (await choose({ title: `Give ${cash(owed.total)} back?`, text: 'Send it back to the customer in the Fonepay business app first. This order is then not paid and the payment is taken again.', options: [yes], bad: yes }) !== yes) return;
    setNo(''); if (place) dropPaid(place); keepPayment({ paidRef: null, qrs: [] }, false); money.current = null;
  };
  // The order was closed or emptied while paying: nothing is left to pay here.
  useEffect(() => { if (!one && shop.setup && !b.lines.length && !saving.current) { const t = setTimeout(() => { if (!saving.current) navigation.popToTop(); }, 400); return () => clearTimeout(t); } return undefined; }, [b.lines.length, one, shop.setup, navigation]);

  const change = cents((Number(got) || 0) - total);
  const short = Number(got) > 0 && change < 0;
  const types = payTypes(shop.setup, shop.content);
  const paidBtn = (title) => <Btn kind="main" icon={I.Check} title={title} disabled={isCash(m) && short} onPress={() => finish()} testID="paid" />;
  const size = Math.max(240, Math.min(440, width * 0.42));

  const asPaid = owed && !one ? evenOut(owed.body || bodyOf(b), owed.total) : null;
  const same = owed && owed.total === total;
  const right = owed ? (
    <Card style={{ gap: S.lg, alignItems: 'center' }}>
      <I.CircleCheck size={72} color={C.ok} strokeWidth={1.6} />
      <Txt t="title" center>{same ? 'Paid with Fonepay' : `${cash(owed.total)} paid with Fonepay`}</Txt>
      {no ? <Txt c="bad" center accessibilityRole="alert">The bill was not saved: {no}</Txt> : null}
      <Txt c="soft" center>{no ? 'The money is in. Save the bill for exactly this amount, or give the money back.' : same ? 'The bill is not saved yet. Do not ask the customer to pay again.' : `The order comes to ${cash(total)} now. Save the bill as it was paid; what was added after it stays open.`}</Txt>
      {no ? null : <Btn kind="main" title={same ? 'Save the bill' : 'Save it as it was paid'} onPress={() => finish(owed.ref, same ? undefined : owed.body)} testID="save-paid" />}
      {no && asPaid ? <Btn kind="main" title={`Save it for ${cash(owed.total)}`} onPress={() => finish(owed.ref, asPaid)} testID="save-even" /> : null}
      <Btn kind="quiet" title="Give the money back" onPress={giveBack} testID="give-back" />
    </Card>
  ) : !m ? <What of={one || b} total={total} />
    : isCash(m) ? (
      <Card style={{ gap: S.lg }}>
        <View style={{ flexDirection: 'row', gap: S.md }}>
          <Amount label="Received" value={got ? cash(got) : '…'} />
          <Amount label={short ? 'Still missing' : 'Change to give'} value={!got ? '…' : cash(Math.abs(change))} c={short ? 'bad' : got && change > 0 ? 'ok' : 'ink'} id="pay-change" />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{quickCash(total).map((v) => <Btn key={v} title={v === total ? 'Exact' : v.toLocaleString('en-IN')} onPress={() => setGot(String(v))} style={{ flexGrow: 1, minHeight: 48 }} testID={`cash-${v === total ? 'exact' : v}`} />)}</View>
        <Pad value={got} onChange={setGot} />
        {paidBtn('Paid, close the bill')}
      </Card>
    ) : withAmount ? <Card style={{ gap: S.lg }}><Awake /><FonepayQr key={m} amount={total} purpose={one ? 'settle' : 'bill'} billNo={one ? one.no : ''} size={size} onPaid={(ref) => finish(ref)} onQr={noted} onEnd={() => { onScreen.current = ''; }} onFail={(why) => { toast(`${why || 'Fonepay is not answering.'}${qr ? ' Here is the printed QR.' : ''}`, 'bad'); setPrinted(why || 'Fonepay is not answering.'); }} onPrinted={() => setPrinted('own')} /></Card>
      : qr ? <PrintedQr m={m} p={qr} total={total} size={Math.max(260, Math.min(540, width * 0.46))}>{paidBtn('The customer paid, close the bill')}</PrintedQr>
        : (
          <Card style={{ gap: S.lg }}>
            <Txt t="head">{m}</Txt>
            <Txt c="soft">{wantsQr(m) ? `There is no ${m} QR picture in the website's settings yet. Take the payment the usual way, look at the customer's phone, then close the bill.` : 'Take the payment, then close the bill.'}</Txt>
            {paidBtn('Paid, close the bill')}
          </Card>
        );

  const left = (
    <Card style={{ gap: S.lg }}>
      <View><Txt c="soft">{one ? `Bill ${one.no}${one.customer && one.customer.name ? `, ${one.customer.name}` : ''}` : titleOf(b)}</Txt><Txt t="hero" testID="pay-total">{cash(total)}</Txt></View>
      {narrow && m && !owed ? <Btn title="Choose another way to pay" onPress={() => { setM(''); setGot(''); }} testID="other-way" /> : null}
      {owed || (narrow && m) ? null : <View accessibilityRole="radiogroup" style={{ gap: S.sm }}>{types.map((x) => <Way key={x} name={x} on={m === x} onPress={() => { setM(x); setPrinted(''); }} />)}</View>}
      {!one && b.kind === 'later' ? <Toggle last title="Collected later" note="It stays in the list as paid until the customer comes." value={keep} onChange={setKeep} /> : null}
    </Card>
  );
  const qrFirst = showing && narrow;
  return (
    <Screen title="Take payment" back={() => navigation.goBack()}>
      {shop.setup && shop.content ? <Columns at={narrow ? 9999 : 640} share={0.72} left={qrFirst ? right : left} right={qrFirst ? left : right} /> : <Load of={shop.live}>{() => null}</Load>}
      <ChoiceHost />
    </Screen>
  );
}
// Until a way to pay is chosen: what is being paid.
function What({ of, total }) {
  const C = useC();
  const sum = cents(of.lines.reduce((n, l) => n + l.price * l.qty, 0));
  const two = (k, v, c) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: S.md }}><Txt c={c || 'ink'} style={{ flex: 1 }}>{k}</Txt><Txt c={c || 'ink'} style={{ fontVariant: ['tabular-nums'] }}>{v}</Txt></View>;
  return (
    <Card style={{ gap: S.md }} testID="pay-what">
      <Txt t="head">On this bill</Txt>
      {of.lines.map((l, i) => <View key={i}>{two(`${l.qty} × ${l.name}${l.label ? `, ${l.label}` : ''}`, cash(l.price * l.qty))}</View>)}
      {sum !== total ? <View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.md }}>{two(total < sum ? 'Taken off' : 'Delivery fee', `${total < sum ? '− ' : ''}${cash(Math.abs(sum - total))}`, 'soft')}</View> : null}
    </Card>
  );
}
// The screen stays on while a customer scans.
function Awake() {
  useEffect(() => { const on = activateKeepAwakeAsync('billing-qr').catch(() => {}); return () => { on.then(() => deactivateKeepAwake('billing-qr')).catch(() => {}); }; }, []);
  return null;
}
const Amount = ({ label, value, c = 'ink', id }) => { const C = useC(); return <View style={{ flex: 1, backgroundColor: C.sunk, borderRadius: R.md, padding: S.md }}><Txt t="small" c="soft">{label}</Txt><Txt t="figure" c={c} testID={id} numberOfLines={1} adjustsFontSizeToFit>{value}</Txt></View>; };
function Way({ name, on, onPress }) {
  const C = useC();
  const Icon = isCash(name) ? I.Banknote : wantsQr(name) ? I.QrCode : I.CreditCard;
  return (
    <Press onPress={onPress} role="radio" label={name} state={{ checked: on }} testID={`way-${name}`} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 64, paddingHorizontal: S.lg, borderRadius: R.md, borderWidth: 1.5, borderColor: on ? C.gold : C.line, backgroundColor: on ? C.goldSoft : C.card }}>
      <Icon size={22} color={on ? C.goldText : C.soft} /><View style={{ flex: 1 }}><Txt t="strong" c={on ? 'goldText' : 'ink'}>{name}</Txt><Txt t="tiny" c="soft">{isCash(name) ? 'Goes in the drawer' : 'Goes to the bank'}</Txt></View>{on ? <I.CircleCheck size={20} color={C.goldText} /> : null}
    </Press>
  );
}
function Pad({ value, onChange }) {
  const C = useC();
  const press = (k) => { tick(); if (k === 'back') onChange(value.slice(0, -1)); else if (k === '.' ? !value.includes('.') : !/\.\d\d$/.test(value) && value.length < 8) onChange((value === '0' && k !== '.' ? '' : value) + (k === '.' && !value ? '0.' : k)); };
  return (
    <View style={{ gap: S.sm }}>{[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['.', '0', 'back']].map((r) => <View key={r[0]} style={{ flexDirection: 'row', gap: S.sm }}>{r.map((k) => (
      <Pressable key={k} onPress={() => press(k)} accessibilityRole="button" accessibilityLabel={k === 'back' ? 'Delete the last number' : k === '.' ? 'Point' : k} testID={`key-${k}`} style={({ pressed }) => ({ flex: 1, minHeight: 56, borderRadius: R.md, backgroundColor: pressed ? C.goldSoft : C.sunk, alignItems: 'center', justifyContent: 'center' })}>{k === 'back' ? <Delete size={24} color={C.ink} /> : <Txt t="figure" style={{ fontWeight: '500' }}>{k}</Txt>}</Pressable>))}</View>)}
    </View>
  );
}
function PrintedQr({ m, p, total, size, children }) {
  return (
    <Card style={{ gap: S.md, alignItems: 'center' }}>
      <Awake />
      <Txt c="soft">{p.name || m}{p.account ? `, ${p.account}` : ''}</Txt>
      <Txt t="hero">{cash(total)}</Txt>
      <View style={{ backgroundColor: '#FFFFFF', padding: S.md, borderRadius: R.lg }}><Image source={{ uri: imageUrl(p.qr) }} resizeMode="contain" style={{ width: size, height: size }} accessibilityLabel={`${m} QR of the cafe`} testID="printed-qr" /></View>
      <Txt t="small" c="soft" center>The customer types the amount. Close the bill when their phone shows that it went through. Hard to scan? Make the iPad's screen brighter.</Txt>
      {children}
    </Card>
  );
}
