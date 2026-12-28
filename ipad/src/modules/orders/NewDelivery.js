// A delivery ordered by phone or WhatsApp: who, where, what, how it is paid. It goes to the rider like an online order, and
// the customer gets a tracking link. What is half written stays on the iPad until it is sent or cleared.
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { S, useC } from '../../core/theme';
import { get, post } from '../../core/api';
import { refresh, useLive } from '../../core/live';
import { newId, rs } from '../../core/format';
import { done } from '../../core/haptic';
import { ask, Btn, Chips, Columns, Empty, Field, Line, Row, Screen, Section, Stepper, Txt, Icons as I } from '../../ui';
import { CALM, LIVE, ORDER_PATHS, useOrders } from './data';
import { Notice } from './bits';
import { latin } from './digits';
import { addTo, each, lineSub, sumOf, useMenu } from './menu';
import { LineSheet, MenuSheet } from './ItemSheets';
import { PinSheet, quote, wayText } from './PinSheet';
import { ShareSheet } from './OrderSheets';

const KEEP = 'pm.orders.delivery';
const EMPTY = { name: '', phone: '', address: '', pin: null, way: null, lines: [], fee: 'auto', typed: '', pay: 'cod', change: 0, notes: '' };
const PHONE = /^\+?\d[\d\s-]{6,17}$/; // the server's own rule
const digits = (t) => String(t || '').replace(/\D/g, '').slice(-10);
// No answer does not mean "not sent": the server may have made the order while the internet broke off. So after a try without
// an answer the list is looked through first, and the same delivery is never made twice.
// `once` goes along too, for the day the server keeps its own guard on this route as it does for the website's orders.
async function sendOnce(body, total, before) {
  const made = async (since) => (await get(LIVE)).find((o) => o.source === 'phone' && digits(o.phone) === digits(body.phone) && Number(o.total) === total && Date.parse(o.createdAt) > since - 120e3);
  if (before) { const o = await made(before); if (o) return o; }
  try { return await post('/api/desk/orders/phone', body); } catch (e) {
    if (!e.offline) throw e;
    const o = await made(before || Date.now() - 25e3).catch(() => null);
    if (o) return o;
    throw Object.assign(new Error('No answer yet. Nothing is lost: press Send again when the internet is back. It will not go twice.'), { offline: true });
  }
}
export default function NewDelivery({ back, push }) {
  const C = useC();
  const [d, setD] = useState(EMPTY); const [ready, setReady] = useState(false); const [sent, setSent] = useState(''); const [fault, setFault] = useState(''); const [tried, setTried] = useState(false);
  const [adding, setAdding] = useState(false); const [line, setLine] = useState(null); const [pinning, setPinning] = useState(false); const sending = useRef(false);
  const menu = useMenu(); const orders = useOrders(); const riders = useLive('/api/driver/state', CALM);
  const set = (more) => setD((v) => ({ ...v, ...more }));
  useEffect(() => { AsyncStorage.getItem(KEEP).then((t) => { if (t) setD({ ...EMPTY, ...JSON.parse(t) }); }).catch(() => {}).finally(() => setReady(true)); }, []);
  useEffect(() => { if (ready) (JSON.stringify(d) === JSON.stringify(EMPTY) ? AsyncStorage.removeItem(KEEP) : AsyncStorage.setItem(KEEP, JSON.stringify(d))).catch(() => {}); }, [d, ready]);

  // A pin filled in from an earlier order: its way and fee are asked too.
  useEffect(() => { if (d.pin && !d.way) quote(d.pin).then((way) => setD((v) => (v.pin === d.pin ? { ...v, way } : v))).catch(() => {}); }, [d.pin, d.way]);

  const c = menu.content || {}; const p = c.payment || {}; const a = c.delivery || {};
  const near = Number(p.deliveryFee) || 0; const far = Number(p.farFee) || 0; const km = Number(p.farKm) || 0;
  const cafe = Number(a.lat) && Number(a.lng) ? { lat: Number(a.lat), lng: Number(a.lng) } : null;
  const auto = d.way ? Number(d.way.fee) : near;
  const fee = d.fee === 'auto' ? auto : d.fee === 'none' ? 0 : d.fee === 'other' ? Number(d.typed) || 0 : d.fee === 'far' ? far : near;
  const items = sumOf(d.lines); const total = items + fee;
  const off = (riders.data || {}).deliveryOff;
  // Has this phone ordered before? Then name, address and pin are one press away.
  const before = digits(d.phone).length >= 7 ? (orders.data || []).find((o) => digits(o.phone) === digits(d.phone) && (o.address || o.location) && o.type === 'delivery') || (orders.data || []).find((o) => digits(o.phone) === digits(d.phone)) : null;
  const useIt = before && (!d.name || (before.address && !d.address && !d.pin));
  const wrong = { name: !d.name.trim() && 'Write the name.', phone: !PHONE.test(d.phone.trim()) && 'Write the phone number. The rider calls it.', place: !d.address.trim() && !d.pin && 'Write the address or put a pin on the map.', fee: d.fee === 'other' && !d.typed && 'Write the fee, or choose No fee.', lines: !d.lines.length && 'Add what the customer wants.' };
  const bad = tried ? wrong : {};
  const send = async () => {
    setTried(true);
    if (Object.values(wrong).some(Boolean) || sending.current) return;
    sending.current = true; const started = Date.now();
    const once = d.once || newId('d'); setFault('');
    try {
      const r = await sendOnce({
        once, name: d.name.trim().replace(/\s+/g, ' '), phone: d.phone.trim(), address: d.address.trim(), ...(d.pin ? { location: d.pin } : {}), fee, pay: d.pay, ...(d.pay === 'cod' && d.change ? { change: d.change } : {}), notes: d.notes.trim(),
        lines: d.lines.map((l) => ({ key: l.key, name: l.name, label: l.label, price: each(l), qty: l.qty, extras: l.extras.map((x) => x.name), note: l.note })),
      }, total, d.sentAt);
      done(); setD(EMPTY); setTried(false); setSent(r.id);
    } catch (e) { setFault(e.message); set({ once, ...(e.offline ? { sentAt: d.sentAt || started } : {}) }); }
    sending.current = false;
    refresh(...ORDER_PATHS, '/api/desk/bill-setup');
  };
  const clear = async () => { if (await ask('Clear this delivery?', 'Name, address and items are taken away.', 'Clear it')) { setD(EMPTY); setTried(false); setFault(''); } };
  const change = (i, next) => set({ lines: next ? d.lines.map((l, k) => (k === i ? next : l)) : d.lines.filter((l, k) => k !== i) });
  const some = d.lines.length || d.name || d.phone || d.address || d.pin;
  return (
    <Screen title="New delivery" note="Ordered by phone or WhatsApp" back={back} testID="new-delivery-page" scroll={false} padded={false} actions={some ? <Btn title="Clear" icon={I.Trash2} onPress={clear} testID="clear" /> : null}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ width: '100%', maxWidth: 1180, alignSelf: 'center', paddingHorizontal: S.xl, paddingBottom: S.xl, gap: S.lg }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
      {off ? <Notice tone="warn" title="Delivery is off right now" text={off === 'leave' ? 'Every rider is on leave. Put one back to work first.' : 'Switch it on first. Then this order can be sent.'}><Btn small title="Open Riders" onPress={() => push('riders')} /></Notice> : null}
      <Columns share={1.1} at={760} left={<View style={{ gap: S.lg }}>
        <Section title="Customer">
          <Field label="Phone" value={d.phone} onChangeText={(phone) => set({ phone: latin(phone) })} keyboardType="phone-pad" maxLength={18} error={bad.phone || undefined} testID="phone" />
          {useIt ? <Row icon={I.User} title={before.name || 'Ordered before'} sub={before.address || 'No address written then'} last right={<Btn small title="Fill in" onPress={() => set({ name: before.name || d.name, address: d.address || before.address || '', ...(before.location && !d.pin ? { pin: { lat: before.location.lat, lng: before.location.lng }, way: null } : {}) })} testID="fill" />} /> : null}
          <Field label="Name" value={d.name} onChangeText={(name) => set({ name })} maxLength={80} autoCapitalize="words" error={bad.name || undefined} testID="name" />
        </Section>
        <Section title="Where to">
          <Field label="Address and landmark" value={d.address} onChangeText={(address) => set({ address })} maxLength={300} multiline error={bad.place || undefined} testID="address" />
          {d.pin ? <Row icon={I.MapPin} tone={d.way && d.way.out ? 'warn' : 'ok'} title="Pinned on the map" sub={d.way ? `${wayText(d.way)}${d.way.out ? '. Outside your delivery area' : ''}` : 'The fee is worked out from the pin'} last /> : null}
          <View style={{ flexDirection: 'row', gap: S.md, flexWrap: 'wrap' }}>
            <Btn small icon={I.MapPin} title={d.pin ? 'Move the pin' : 'Find or pin on the map'} onPress={() => setPinning(true)} testID="pin" />
            {d.pin ? <Btn small title="Remove the pin" onPress={() => set({ pin: null, way: null })} /> : null}
          </View>
        </Section>
        <Section title="Delivery fee" right={<Txt t="strong">{rs(fee)}</Txt>}>
          <Chips value={d.fee} onChange={(v) => set({ fee: v })} options={[['auto', d.way ? `From the pin, ${rs(auto)}` : `Usual, ${rs(near)}`], ...(d.way && auto !== near ? [['near', rs(near)]] : []), ...(far && !(d.way && auto === far) ? [['far', `${rs(far)}, over ${km} km`]] : []), ['other', 'Another amount'], ['none', 'No fee']]} />
          {d.fee === 'other' ? <Field label="Fee in rupees" value={d.typed} keyboardType="number-pad" maxLength={4} error={bad.fee || undefined} onChangeText={(t) => set({ typed: t.replace(/\D/g, '') })} style={{ maxWidth: 160 }} testID="fee" /> : null}
        </Section>
      </View>} right={<View style={{ gap: S.lg }}>
        <Section title="Items" action={d.lines.length ? 'Add more' : undefined} onAction={() => setAdding(true)} testID="lines">
          {!d.lines.length ? <Empty icon={I.Utensils} title="Nothing added yet" text={bad.lines || 'Coffee, cakes, snacks: everything on your menu.'} action="Add items" onAction={() => setAdding(true)} /> : d.lines.map((l, i) => (
            <View key={`${l.key}${i}`} style={{ gap: S.xxs }}>
              {i ? <Line /> : null}
              <Row title={l.name} sub={[lineSub(l), `${rs(each(l))} each`].filter(Boolean).join('. ')} value={rs(each(l) * l.qty)} last lines={3} />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Btn small kind="quiet" title="Extras or a note" label={`Extras or a note for ${l.name}`} onPress={() => setLine({ i, l })} testID={`edit-${i}`} /><Stepper value={l.qty} min={0} max={99} label={l.name} onChange={(qty) => change(i, qty ? { ...l, qty } : null)} /></View>
            </View>))}
        </Section>
        <Section title="Payment">
          <Chips value={d.pay} onChange={(v) => set({ pay: v })} options={[['cod', 'Pay the rider, cash or QR'], ['paid', 'Paid already']]} />
          {d.pay === 'cod' ? <><Txt t="small" c="soft">Will the customer pay with a big note? The rider then brings change.</Txt><Chips value={d.change} onChange={(v) => set({ change: v })} options={[[0, 'Not said'], [500, 'Rs 500 note'], [1000, 'Rs 1,000 note']]} /></> : <Txt t="small" c="soft">See the money in the bank first. It is written as paid with Fonepay, and the rider takes nothing.</Txt>}
          <Field label="Note for the kitchen and the rider" value={d.notes} onChangeText={(notes) => set({ notes })} maxLength={500} multiline testID="notes" />
        </Section>
      </View>} />
      </ScrollView>
      <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, backgroundColor: C.card, paddingHorizontal: S.xl, paddingVertical: S.md }}>
        <View style={{ width: '100%', maxWidth: 1132, alignSelf: 'center', gap: S.sm }}>
          {tried && Object.values(wrong).some(Boolean) ? <Txt t="small" c="bad">{Object.values(wrong).filter(Boolean).join(' ')}</Txt> : null}
          {fault ? <Txt t="small" c="bad" accessibilityLiveRegion="polite" testID="fault">{fault}</Txt> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
            <View style={{ flex: 1 }}><Txt t="figure" testID="total">{rs(total)}</Txt><Txt t="small" c="soft">Items {rs(items)}, delivery {rs(fee)}</Txt></View>
            <Btn kind="main" icon={I.Bike} title="Send to the rider" disabled={Boolean(off)} onPress={send} testID="send" />
          </View>
        </View>
      </View>
      </KeyboardAvoidingView>
      <MenuSheet open={adding} onClose={() => setAdding(false)} menu={menu} lines={d.lines} onAdd={(it, z) => setD((v) => ({ ...v, lines: addTo(v.lines, it, z) }))} />
      <LineSheet line={line && line.l} content={menu.content} onClose={() => setLine(null)} onSave={(l) => { change(line.i, l); setLine(null); }} onRemove={() => { change(line.i, null); setLine(null); }} />
      <PinSheet open={pinning} onClose={() => setPinning(false)} start={d.pin} cafe={cafe} onSave={(pin, way) => { set({ pin, way }); setPinning(false); }} />
      <ShareSheet id={sent} first onClose={() => { const id = sent; setSent(''); push('order', { id }); }} />
    </Screen>
  );
}
