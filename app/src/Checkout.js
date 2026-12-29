import React, { useEffect, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { View, Text, StyleSheet, Modal, Image, ScrollView } from 'react-native';
import { useFrame } from './frame';
import { Pressable } from './press';
import { C, SERIF, S, R, T, NUM } from './theme';
import { wheelName, xmasLook } from './Xmas';
import { useApp } from './store';
import { CheckoutSpin, useWheel, wheelDiscountOn } from './Spin';
import { placeOrder, uploadPhoto, lookup, deliveryEstimate, deliveryQuote, fonepayAvailable } from './api';
import { startFonepay } from './Fonepay';
import { MapPicker } from './MapView';
import { askPermission } from './notify';
import { rs, openState, servedNow, firstSlot, slotText, lineOff } from './logic';
import { imageUrl } from './api';
import { Sheet, Button, Chip, Field, DatePick, TimePick, Note, Small, Body, Photo, Stepper } from './ui';

// The cart, then the order details: dine-in, pickup or delivery, when, contact and payment.
export default function Checkout({ open, onClose, onPlaced, startAt }) {
  const { content: c, refresh, cart, setQty, clearCart, profile, setProfile, addOrder, device, account, cfg, refreshAccount, addresses, saveAddresses } = useApp();
  const [saveAddr, setSaveAddr] = useState(true);
  const on = (k) => ((c.features || {})[k] !== false);
  const [step, setStep] = useState(startAt || 'cart');
  // Every order starts as: at the cafe, now, pay later.
  // 28 Nov 2026: "At the cafe" is preselected only when this phone is at the cafe; otherwise the guest chooses.
  const [type, setType] = useState('');
  const nearRef = useRef(undefined);
  const [when, setWhen] = useState('now');
  const [day, setDay] = useState(null);
  const [time, setTime] = useState('');
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [address, setAddress] = useState(profile.address);
  const [table, setTable] = useState('');
  const [notes, setNotes] = useState('');
  const [cakeMessage, setCakeMessage] = useState('');
  const [occasion, setOccasion] = useState('');
  const [method, setMethod] = useState('later');
  const [fpOn, setFpOn] = useState(false); // 9 Dec 2026: Fonepay checkout switched on by the owner
  useEffect(() => { if (open) fonepayAvailable().then((j) => setFpOn(Boolean(j && j.customers))).catch(() => {}); }, [open]);
  const [txn, setTxn] = useState('');
  const [busy, setBusy] = useState(false);
  const [big, setBig] = useState(false);
  const { width, height } = useFrame();
  const [err, setErr] = useState('');
  // Version 1.0.2: the delivery spot on the map, cash on delivery with change, points, and a cake picture to copy.
  const [loc, setLoc] = useState(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [change, setChange] = useState(0);
  const [usePts, setUsePts] = useState(false);
  const [ref, setRef] = useState(null); // { uri, file }
  const [refBusy, setRefBusy] = useState(false);
  const [guestPts, setGuestPts] = useState({});
  const [est, setEst] = useState(null); // delivery right now: { off } or { busy, text } or { rideMin }
  const [spin, setSpin] = useState(null); // the wheel: the spin won at checkout, until the order is made
  const [wheelAgain, setWheelAgain] = useState(0);
  const [wheelInfo] = useWheel(open && step === 'details' ? device : '', wheelAgain);
  useEffect(() => { if (wheelInfo) setSpin(wheelDiscountOn(wheelInfo) && wheelInfo.open && !wheelInfo.open.used ? wheelInfo.open : null); }, [wheelInfo]);
  // What is sold out is asked again when the order opens; a line that cannot be made any more stops the order here.
  useEffect(() => { if (open) refresh(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const gone = cart.filter((l) => lineOff(c, l));

  const pay = c.payment || {};
  const hasWhole = cart.some((l) => l.whole);
  const lead = hasWhole ? Math.max(Number((c.cake || {}).noticeHours) || 0, ...cart.filter((l) => l.whole).map((l) => l.notice || 0)) : 0;
  // Version 25 (23 Dec 2026): while the cafe is closed there is no "Now"; the first time it can take is chosen and said.
  const shut = !hasWhole && !openState(c).open;
  const later = hasWhole || when === 'later' || shut;
  const [pickTime, setPickTime] = useState(false);
  const [other, setOther] = useState(false);
  useEffect(() => {
    if (!open || !shut || (day && time)) return;
    const s0 = firstSlot(c, 0.5);
    if (s0 && !pickTime) { setDay(s0.day); setTime(s0.time); }
  }, [open, shut]); // eslint-disable-line react-hooks/exhaustive-deps
  const slot = later && day && time ? slotText(day.ad, time) : '';
  const subtotal = cart.reduce((s, l) => s + l.price * l.qty, 0);
  const fee = type === 'delivery' ? feeFor(c, loc) : 0;
  // 4 Dec 2026: a spot without a road distance (a saved address) asks the server for the closest road route.
  useEffect(() => {
    if (!loc || loc.road || !Number(loc.lat)) return undefined;
    let live = true;
    deliveryQuote(loc).then((q) => { if (live && q && q.road) setLoc((p) => (p && p.lat === loc.lat && p.lng === loc.lng ? { ...p, km: q.km, road: true, min: q.min, fee: q.fee } : p)); }).catch(() => {});
    return () => { live = false; };
  }, [loc && loc.lat, loc && loc.lng, loc && loc.road]);
  // Points (2% back, content.loyalty.percent): an account with a confirmed phone spends them at once; otherwise staff take them off at the counter.
  const L = (cfg && cfg.loyalty) || c.loyalty || {};
  const ptsOn = Boolean(cfg && cfg.points);
  const digits = (v) => String(v || '').replace(/\D/g, '').slice(-10);
  const mine = account && account.me && account.me.phone && digits(account.me.phone) === digits(phone) ? account : null;
  const bal = mine && mine.points ? mine.points.balance : guestPts[digits(phone)] || 0;
  const sure = Boolean(mine && mine.canSpend);
  const value = Number(L.rupeesPerPoint) || 1;
  // Version 16: a friend's welcome (Rs 100) comes off a referred account's first order; the server checks it again.
  const welcome = account && account.me && account.me.welcomeDue ? Math.min(Number(account.me.welcomeDue) || 0, subtotal) : 0;
  const canPts = ptsOn && Math.min(bal, Math.floor((subtotal - welcome) / value)) >= Math.max(1, Number(L.minSpend) || 0) && (sure || method === 'later' || method === 'cod');
  const ptsUse = canPts ? Math.min(bal, Math.floor((subtotal - welcome) / value)) : 0;
  const ptsOff = canPts && usePts && sure ? ptsUse * value : 0;
  const earn = ptsOn ? Math.floor(Math.max(0, subtotal - ptsOff - welcome) * (Number(L.percent) || 0) / 100 / value) : 0;
  // The wheel (15 Dec 2026, rules "discount"): the spin's % comes off the food before paying; the server checks it. Only
  // while those rules are on, as in `spinId` below, so the total shown is the total charged.
  const wheelOff = spin && wheelDiscountOn(wheelInfo) ? Math.min(Math.floor(Math.max(0, subtotal - ptsOff - welcome) * spin.percent / 100), Number(wheelInfo && wheelInfo.maxRs) > 0 ? Number(wheelInfo.maxRs) : Infinity) : 0;
  const total = Math.max(0, subtotal + fee - ptsOff - welcome - wheelOff);
  const codOn = on('cod');
  const pinOn = on('mapPin');
  const online = ['esewa', 'fonepay'].filter((m) => pay[m] && pay[m].enabled !== false && pay[m].qr && !(m === 'fonepay' && fpOn));
  const screenshot = !['later', 'cod', 'fonepayapi'].includes(method); // paying now to a printed QR (staff call to confirm)
  const st = openState(c);
  // A whole-cake pre-order is picked up later, as on the website.
  useEffect(() => { if (open && hasWhole) setType((t) => (t === 'dinein' ? 'pickup' : t)); }, [open, hasWhole]);
  // Deliveries are paid in cash to the driver (or online); "Pay later" is for the cafe and pickup.
  useEffect(() => {
    if (type === 'delivery' && codOn && method === 'later') setMethod('cod');
    if (type !== 'delivery' && method === 'cod') setMethod('later');
  }, [type, codOn, method]);
  // A guest without an account: look up the points of the phone number (only after it is typed in full).
  const lastLook = useRef('');
  useEffect(() => {
    const d = digits(phone);
    if (!ptsOn || mine || d.length < 10 || lastLook.current === d || step !== 'details') return undefined;
    const t = setTimeout(() => {
      lastLook.current = d;
      lookup(phone.trim(), device).then((r) => setGuestPts((g) => ({ ...g, [d]: r.points ? r.points.balance : 0 }))).catch(() => {});
    }, 700);
    return () => clearTimeout(t);
  }, [phone, ptsOn, mine, device, step]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickRef = async () => {
    setErr('');
    try {
      const p = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (p && p.granted === false && p.accessPrivileges !== 'limited') { setErr('Please allow photos for Pick Me Cafe in the phone settings.'); return; }
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: false });
      if (r.canceled || !r.assets || !r.assets[0]) return;
      const a = r.assets[0];
      setRefBusy(true);
      const file = await uploadPhoto(a.uri, a.mimeType);
      setRef({ uri: a.uri, file });
    } catch (e) { setErr(e.message || 'That photo could not be sent.'); }
    setRefBusy(false);
  };

  useEffect(() => {
    if (!open || nearRef.current !== undefined || type) return;
    nearRef.current = null;
    (async () => {
      try {
        const seo = c.seo || {};
        if (!(Number(seo.lat) && Number(seo.lng))) return;
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== 'granted') return;
        // No Google "Location Accuracy" window just for opening the order (seen in the emulator, 1 Dec 2026): a rough place is enough here.
        const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced, mayShowUserSettingsDialog: false });
        const r = Math.PI / 180, a = Number(seo.lat), b = Number(seo.lng), x = (p.coords.latitude - a) * r, y = (p.coords.longitude - b) * r;
        const h = Math.sin(x / 2) ** 2 + Math.cos(a * r) * Math.cos(p.coords.latitude * r) * Math.sin(y / 2) ** 2;
        nearRef.current = 12742000 * Math.asin(Math.sqrt(h)) <= 400;
        if (nearRef.current && ((c.ordering || {}).dinein !== false)) setType((t) => t || 'dinein');
      } catch (e) { nearRef.current = null; }
    })();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Delivery right now: switched off (driver on leave), or every driver busy (the server works out the minutes).
  const locKey = loc ? `${loc.lat},${loc.lng}` : '';
  useEffect(() => {
    if (!open || type !== 'delivery') return undefined;
    let live = true;
    deliveryEstimate(loc).then((r) => { if (live) { setEst(r); if (r && r.off) setType(''); } }).catch(() => {});
    return () => { live = false; };
  }, [open, type, locKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const noDelivery = Boolean(c.deliveryOff || (est && est.off));
  // 13 Dec 2026 (owner): admin chooses the ways of ordering online (c.ordering); whole cakes can always be picked up.
  // With one way left it is chosen for the customer and the choice is not shown.
  const ow = c.ordering || {};
  const ways = ['dinein', 'pickup', 'delivery'].filter((k) => (k === 'pickup' && hasWhole) || (ow[k] !== false && !(k === 'delivery' && noDelivery && (ow.dinein !== false || ow.pickup !== false || hasWhole))));
  const oneWay = ways.length === 1;
  useEffect(() => { if (noDelivery && type === 'delivery' && !oneWay) setType(''); }, [noDelivery, type, oneWay]);
  useEffect(() => { if (oneWay && type !== ways[0]) setType(ways[0]); else if (type && !ways.includes(type)) setType(''); }, [ways.join(), type]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => { setErr(''); onClose(); setTimeout(() => setStep('cart'), 300); };

  const send = async () => {
    setErr('');
    if (gone.length) return setErr(`${gone.map((l) => l.name).join(', ')}: sold out or no longer on the menu. Go back to your order and take it off.`);
    if (!type) return setErr('Please choose how you would like it: At the cafe, Pickup or Delivery.');
    if (!/^\+?\d[\d\s-]{6,17}$/.test(phone.trim())) return setErr('Please enter your phone number so we can reach you.'); // 13 Dec 2026: every order
    if (screenshot && !/^\+?\d[\d\s-]{6,17}$/.test(phone.trim())) return setErr('Please enter your phone number: we call you to confirm the payment.');
    if (method === 'fonepayapi' && !/^\+?\d[\d\s-]{6,17}$/.test(phone.trim())) return setErr('Please enter your phone number so we can reach you about your order.');
    if (type === 'delivery' && !address.trim() && !(pinOn && loc)) return setErr(pinOn ? 'Please write your delivery address, or pin it on the map. One of the two is needed.' : 'Please write your delivery address.');
    if (refBusy) return setErr('The cake picture is still sending. One moment, please.');
    if (later && (!day || !time)) return setErr(hasWhole ? 'Please choose when you want the cake.' : 'Please choose a day and a time.');
    if (hasWhole && !cakeMessage.trim() && !occasion.trim()) { /* the name on the cake is optional */ }
    setBusy(true);
    try {
      const r = await placeOrder({
        type, name: name.trim(), phone: phone.trim(), address: type === 'delivery' ? address.trim() : '', tableNo: type === 'dinein' ? table.trim() : '',
        lines: cart.map((l) => ({ itemId: l.itemId, label: l.label, qty: l.qty, extras: l.extras || [], ...(l.addons ? { addons: l.addons } : {}) })),
        when: later ? 'later' : 'now', date: later ? day.ad : '', time: later ? time : '', dateBs: later ? day.bs : '',
        cakeMessage: hasWhole ? cakeMessage.trim() : '', occasion: hasWhole ? occasion.trim() : '',
        notes: notes.trim(), method, txn: screenshot ? txn.trim() : '',
        device, location: type === 'delivery' && loc ? { lat: loc.lat, lng: loc.lng, acc: 0 } : null,
        change: method === 'cod' ? change : 0, usePoints: canPts && usePts ? ptsUse : 0,
        refPhoto: hasWhole && ref ? ref.file : '',
        spinId: spin && wheelDiscountOn(wheelInfo) ? spin.id : '',
      });
      setProfile((x) => ({ ...x, name: name.trim(), phone: phone.trim() || x.phone, address: address.trim() || x.address }));
      const snapshot = {
        kind: 'order', id: r.id, key: r.key, status: 'pending', total: r.total, type, tableNo: type === 'dinein' ? table.trim() : '', createdAt: new Date().toISOString(),
        lines: cart.map((l) => ({ itemId: l.itemId, name: l.name, label: l.label, qty: l.qty, extras: l.extraNames || [], extraIds: l.extras || [], whole: Boolean(l.whole) })),
        schedule: later ? { date: day.ad, time, bs: day.bs } : null, hasWhole,
        pointsAsked: canPts && usePts && !sure ? ptsUse : 0,
      };
      // Fonepay: not an order until Fonepay confirms the money. The pay screen (Fonepay.js) adds it and empties the cart.
      if (r.pay === 'fonepay' && r.fonepay) {
        const f = r.fonepay;
        await startFonepay({ ref: f.ref, key: r.key, id: r.id, total: r.total, type, qr: f.qr, qrPng: f.qrPng, expiresAt: f.expiresAt, banks: f.banks || [], order: snapshot, at: new Date().toISOString() });
        setBusy(false);
        close();
        return;
      }
      if (type === 'delivery' && saveAddr && address.trim() && !addresses.some((a) => a.text === address.trim()) && addresses.length < 10) {
        saveAddresses([...addresses, { id: Math.random().toString(36).slice(2, 10), label: addresses.length ? '' : 'Home', text: address.trim(), ...(loc ? { lat: loc.lat, lng: loc.lng } : {}) }]).catch(() => {});
      }
      addOrder(snapshot);
      clearCart();
      askPermission();
      setStep('cart'); setNotes(''); setCakeMessage(''); setOccasion(''); setTxn(''); setDay(null); setTime(''); setWhen('now'); setPickTime(false); setMethod('later'); setType(oneWay ? ways[0] : nearRef.current && ways.includes('dinein') ? 'dinein' : '');
      setLoc(null); setChange(0); setUsePts(false); setRef(null); setSpin(null); setWheelAgain((n) => n + 1);
      refreshAccount();
      onPlaced(r.id);
    } catch (e) { setErr(e.message); if (/spin/i.test(e.message)) { setSpin(null); setWheelAgain((n) => n + 1); } }
    setBusy(false);
  };

  if (step === 'cart') {
    return (
      <Sheet open={open} onClose={close} title="Your order"
        footer={cart.length ? <View style={{ gap: 6 }}>{c.deliveryOff ? null : <Small style={{ textAlign: 'center' }}>Delivery (inside Hetauda) adds {feeRule(c)}.</Small>}{gone.length ? <Note kind="bad">{gone.length === 1 ? `${gone[0].name} cannot be ordered now.` : 'Some items cannot be ordered now.'} Take {gone.length === 1 ? 'it' : 'them'} off to go on.</Note> : null}<Button title={`Continue · ${rs(subtotal)}`} onPress={() => setStep('details')} disabled={gone.length > 0} /></View> : null}>
        {!cart.length ? <Body style={{ paddingVertical: 30, textAlign: 'center' }}>Your order is empty. Add something from the menu.</Body> : null}
        {cart.map((l, i) => {
          const off = lineOff(c, l);
          return (
            <View key={l.uid} style={[s.line, i === cart.length - 1 && { borderBottomWidth: 0 }]}>
              <Photo uri={l.image} style={{ width: 56, height: 56 }} round />
              <View style={{ flex: 1 }}>
                <Text style={T.head}>{l.name}{l.label ? ` (${l.label})` : ''}</Text>
                {(l.extraNames || []).length ? <Small>+ {l.extraNames.join(', ')}</Small> : null}
                {off ? <Text style={s.off}>{off}</Text> : null}
                <Text style={[T.price, { fontWeight: '400' }]}>{rs(l.price * l.qty)}</Text>
              </View>
              <Stepper bin n={l.qty} onLess={() => setQty(l.uid, l.qty - 1)} onMore={() => setQty(l.uid, l.qty + 1)} less={`One less ${l.name}`} more={`One more ${l.name}`} />
            </View>
          );
        })}
      </Sheet>
    );
  }

  return (
    <Sheet open={open} onClose={close} onBack={() => setStep('cart')} title="Order details"
      footer={<View style={{ gap: 8 }}>
        {fee || ptsOff || welcome || wheelOff ? (
          <View style={{ gap: 2 }}>
            <View style={s.sumRow}><Small>Subtotal</Small><Small style={NUM}>{rs(subtotal)}</Small></View>
            {fee ? <View style={s.sumRow}><Small>Delivery charge</Small><Small style={NUM}>+{rs(fee)}</Small></View> : null}
            {welcome ? <View style={s.sumRow}><Small>Friend's welcome (first order)</Small><Small style={NUM}>−{rs(welcome)}</Small></View> : null}
            {ptsOff ? <View style={s.sumRow}><Small>Points</Small><Small style={NUM}>−{rs(ptsOff)}</Small></View> : null}
            {wheelOff ? <View style={s.sumRow}><Small>{xmasLook(c) ? "Santa's wheel" : wheelName(c)} {spin.percent}%</Small><Small style={NUM}>−{rs(wheelOff)}</Small></View> : null}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Small>Total to pay</Small><Text style={s.total}>{rs(total)}</Text></View>
        {err ? <Note kind="bad">{err}</Note> : null}{/* next to the button, so it is seen without scrolling */}
        <Button title={busy ? 'Sending…' : slot ? `Place order for ${slot}` : 'Place order'} onPress={send} disabled={busy} />
      </View>}>
      <Pressable onPress={() => setStep('cart')} accessibilityRole="button" accessibilityLabel="Back to your order" style={{ minHeight: 44, justifyContent: 'center' }}><Text style={s.back}>‹ Back to your order</Text></Pressable>
      {shut ? (
        <View style={{ marginTop: 8 }}>
          <Note>We are closed {st.notice ? 'today' : 'now'}. {slot ? `Your order will come ${slot}.` : 'Please choose a day and a time.'}</Note>
          {!pickTime ? <Button kind="soft" title="Change time" onPress={() => setPickTime(true)} style={{ marginTop: 8 }} /> : null}
        </View>
      ) : null}
      <CheckoutSpin w={wheelInfo} spin={spin} onSpin={setSpin} />

      <Text style={s.h}>How</Text>
      {oneWay ? <Note>{{ dinein: 'At the cafe', pickup: 'Pickup from the cafe', delivery: 'Delivery in Hetauda' }[ways[0]]}</Note> : (
        <View style={s.wrap}>
          {[['dinein', 'At the cafe'], ['pickup', 'Pickup'], ['delivery', 'Delivery']].filter(([k]) => ways.includes(k)).map(([k, t]) => <Chip key={k} testID={`how-${k}`} text={t} on={type === k} onPress={() => { setType(k); setErr(''); }} />)}
        </View>
      )}
      {noDelivery ? <Small style={{ marginTop: 8 }}>{ways.length > 1 || !ways.includes('delivery') ? 'Delivery is not available right now.' : 'Delivery is not available right now. Please call us or try again later.'}</Small> : null}
      {type === 'delivery' && est && est.busy ? <View style={{ marginTop: 8 }}><Note kind="bad">{est.text}</Note></View> : null}
      {type === 'delivery' && est && !est.busy && est.rideMin ? <Small style={{ marginTop: 8 }}>About {est.rideMin} minutes' ride from the cafe to you, after your order is ready.</Small> : null}
      {type === 'delivery' ? <View style={{ marginTop: 8 }}><Note>Delivery charge {loc && feeFar(c) ? `${rs(fee)}${loc.km ? ` (${loc.km} km${loc.road ? ' by road' : ''})` : ''}` : feeRule(c)}, added to your total. {pay.deliveryNote || 'Delivery inside Hetauda only.'}</Note></View> : null}
      {type === 'delivery' && pinOn ? (
        <View style={{ marginTop: 10 }}>
          {loc ? <Note kind="ok">Delivery spot set on the map{loc.km ? ` · ${loc.km} km${loc.road ? ' by road' : ''} from the cafe` : ''}</Note> : null}
          <Button kind="soft" icon="map-pin" title={loc ? 'Change the spot' : 'Pin it on the map'} onPress={() => setMapOpen(true)} style={{ marginTop: loc ? 8 : 0 }} />
        </View>
      ) : null}
      {type === 'dinein' ? (
        <View style={{ marginTop: 12 }}>
          <Text style={[s.h, { marginTop: 0 }]}>Your table (optional)</Text>
          <View style={s.wrap}>
            {Array.from({ length: Number(c.tables) || 5 }, (_, i) => String(i + 1)).map((n) => <Chip key={n} text={`Table ${n}`} on={table === n} onPress={() => setTable(table === n ? '' : n)} />)}
          </View>
        </View>
      ) : null}

      {!hasWhole ? (shut ? null :
        <>
          <Text style={s.h}>When</Text>
          <View style={s.wrap}>
            <Chip text="Now" on={when === 'now'} onPress={() => setWhen('now')} />
            <Chip text="Later" on={when === 'later'} onPress={() => setWhen('later')} />
          </View>
        </>
      ) : <Text style={s.h}>When do you want the cake?</Text>}
      {later && (!shut || pickTime) ? (
        <View style={{ marginTop: 8 }}>
          <DatePick value={day && day.ad} onChange={(d) => { setDay(d); setTime(''); }} days={30} />
          {day ? <Small style={{ marginVertical: 6 }}>{day.bs}</Small> : null}
          <View style={{ marginTop: 6 }}><TimePick content={c} date={day && day.ad} lead={lead} value={time} onChange={setTime} /></View>
          {hasWhole ? <Small style={{ marginTop: 6 }}>Cakes need at least {lead} hours' notice.</Small> : null}
        </View>
      ) : null}

      {hasWhole ? (
        <View style={{ marginTop: 16 }}>
          <Field label="Name or words on the cake" value={cakeMessage} onChangeText={setCakeMessage} placeholder="Happy Birthday Sita" maxLength={120} />
          <Field label="Occasion (optional)" value={occasion} onChangeText={setOccasion} placeholder="Birthday, anniversary…" maxLength={80} />
          <Text style={[s.h, { marginTop: 4 }]}>Have a picture of the cake you want?</Text>
          {ref ? <Image source={{ uri: ref.uri }} style={{ width: 120, height: 120, borderRadius: R.m, marginBottom: 8 }} accessibilityLabel="Your cake picture" /> : null}
          <View style={s.wrap}>
            <Button kind="soft" icon="image" title={refBusy ? 'Sending…' : ref ? 'Choose another' : 'Add a photo'} onPress={pickRef} disabled={refBusy} />
            {ref ? <Button kind="line" title="Remove" onPress={() => setRef(null)} /> : null}
          </View>
          <Small style={{ marginTop: 6 }}>A photo you downloaded or made with AI. We make a cake like it, as close as we can.</Small>
        </View>
      ) : null}

      <View style={{ marginTop: 16 }}>
        <Field label="Your name" value={name} onChangeText={setName} placeholder="Optional" maxLength={80} />
        <Field label={screenshot ? 'Phone (we call to confirm the payment)' : 'Phone'} value={phone} onChangeText={setPhone} placeholder="98XXXXXXXX" keyboardType="phone-pad" maxLength={20} />
        <Pressable onPress={() => setOther(!other)} accessibilityRole="button" accessibilityState={{ expanded: other }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={s.back}>Ordering for someone else? {other ? '−' : '+'}</Text></Pressable>
        {other ? <Small style={{ marginBottom: 10 }}>Write the name and phone of the person who gets the order. You can also order from abroad this way.</Small> : null}
        {type === 'delivery' && addresses.length ? (
          <View style={{ marginBottom: 10 }}>
            <Text style={[s.h, { marginTop: 0 }]}>Saved addresses</Text>
            <View style={s.wrap}>
              {addresses.map((a, i) => <Chip key={a.id} text={a.label || `Address ${i + 1}`} sub={a.text.length > 28 ? `${a.text.slice(0, 28)}…` : a.text} on={address.trim() === a.text} onPress={() => { setAddress(a.text); if (a.lat && a.lng && !loc) setLoc({ lat: a.lat, lng: a.lng, km: '' }); }} />)}
            </View>
          </View>
        ) : null}
        {type === 'delivery' ? <Field label={pinOn ? 'Delivery address (or pin it on the map)' : 'Delivery address'} value={address} onChangeText={setAddress} placeholder="Tole, landmark, ward" multiline maxLength={300} /> : null}
        {type === 'delivery' && address.trim().length >= 5 && !addresses.some((a) => a.text === address.trim()) && addresses.length < 10 ? (
          <Chip text="Save this address for next time" on={saveAddr} onPress={() => setSaveAddr(!saveAddr)} style={{ alignSelf: 'flex-start', marginBottom: 12 }} />
        ) : null}
        <Field label="Note for the cafe (optional)" value={notes} onChangeText={setNotes} placeholder="Less sweet, no ice, extra napkins…" multiline maxLength={500} />
      </View>

      <Text style={s.h}>Payment</Text>
      <View style={s.wrap}>
        {type === 'delivery' && codOn
          ? <Chip text="Pay on delivery" sub="cash or QR to the rider" on={method === 'cod'} onPress={() => setMethod('cod')} />
          : <Chip text={type === 'pickup' ? 'Pay at pickup' : 'Pay later'} sub={type === 'delivery' ? 'on delivery' : type === 'pickup' ? 'cash or QR' : 'at the counter'} on={method === 'later'} onPress={() => setMethod('later')} />}
        {fpOn ? <Chip testID="pay-fonepay" text="Fonepay" sub="QR with the amount" on={method === 'fonepayapi'} onPress={() => setMethod('fonepayapi')} /> : null}
        {online.map((m) => <Chip key={m} text={pay[m].name || m} sub="scan the QR" on={method === m} onPress={() => setMethod(m)} />)}
      </View>
      {method === 'cod' ? (
        <View style={{ marginTop: 12 }}>
          <Small style={{ marginBottom: 6 }}>Need change? The rider brings change for one note:</Small>
          <View style={s.wrap}>
            {[[0, 'No change needed'], [500, 'Rs. 500 note'], [1000, 'Rs. 1000 note']].map(([v, t]) => <Chip key={v} text={t} on={change === v} onPress={() => setChange(v)} />)}
          </View>
        </View>
      ) : null}
      {ptsOn && (canPts || bal > 0 || earn > 0) ? (
        <View style={{ marginTop: 14 }}>
          {canPts ? <Chip text={`Use ${ptsUse} of my ${bal} points · ${rs(ptsUse * value)} off`} sub={sure ? '' : 'staff take them off at the counter'} on={usePts} onPress={() => setUsePts(!usePts)} style={{ alignSelf: 'flex-start' }} />
            : bal > 0 ? <Small>This number has {bal} points.{Math.min(bal, Math.floor(subtotal / value)) < (Number(L.minSpend) || 0) ? ` You can use them from ${L.minSpend} points.` : ' To use them with an online payment, sign in first, or pay in cash.'}</Small> : null}
          {earn > 0 ? <Small style={{ marginTop: 6 }}>{digits(phone).length >= 7 ? `This order gives ${earn} points to ${phone.trim()} when it is done.` : `Add your phone number to get ${earn} points for this order.`}</Small> : null}
        </View>
      ) : null}
      {method === 'fonepayapi' ? <Note>Next you get a Fonepay QR with the amount already in it, and your bank apps. Your order is sent to us as soon as Fonepay confirms the payment.</Note> : null}
      {screenshot ? (
        <View style={{ marginTop: 12, alignItems: 'center' }}>
          <Pressable onPress={() => setBig(true)} accessibilityRole="button" accessibilityLabel="Show the QR code full screen" style={{ alignItems: 'center' }}>
            <Photo uri={pay[method].qr} style={{ width: 220, height: 220, borderRadius: 12 }} />
            <Small style={{ marginTop: 6, color: C.goldDark, textDecorationLine: 'underline' }}>Tap the QR to make it big</Small>
          </Pressable>
          {pay[method].account ? <Small style={{ marginTop: 6 }}>{pay[method].account}</Small> : null}
          <PaySteps total={total} pay={pay} />
          <View style={{ alignSelf: 'stretch', marginTop: 10 }}><Field label="Transaction code (optional)" value={txn} onChangeText={setTxn} maxLength={60} autoCapitalize="characters" /></View>
        </View>
      ) : null}
      <Modal visible={big && screenshot} animationType="fade" onRequestClose={() => setBig(false)} statusBarTranslucent>
        <ScrollView style={{ flex: 1, backgroundColor: '#fff' }} contentContainerStyle={{ alignItems: 'center', padding: 18, paddingTop: 50 }}>
          <Text style={s.bigName}>{(pay[method] || {}).name || 'Pay'}{(pay[method] || {}).account ? ` · ${pay[method].account}` : ''}</Text>
          {pay[method] && imageUrl(pay[method].qr) ? <Image source={{ uri: imageUrl(pay[method].qr) }} style={{ width: Math.min(width - 36, height * 0.62, 520), height: Math.min(width - 36, height * 0.62, 520), marginVertical: 12 }} resizeMode="contain" accessibilityLabel="Payment QR code" /> : null}
          <Small>Amount to pay</Small>
          <Text style={s.bigAmount}>{rs(total)}</Text>
          <PaySteps total={total} pay={pay} />
          <View style={{ alignSelf: 'stretch', marginTop: 16 }}><Button title="Back to my order" onPress={() => setBig(false)} /></View>
        </ScrollView>
      </Modal>

      <MapPicker open={mapOpen} content={c} start={loc} onClose={() => setMapOpen(false)} onPick={(p) => { setLoc(p); setMapOpen(false); }} />
    </Sheet>
  );
}

// What to do with the QR, the same words as on the website.
// Version 2.0.1 (owner, 2 Dec 2026): delivery costs Rs 150 up to 9 km from the cafe and Rs 250 further
// (payment.farFee / farKm). The server works it out again from the pin; without a pin it is the near fee.
const feeFar = (c) => { const p = (c && c.payment) || {}; return Number(p.farKm) > 0 && Number(p.farFee) > 0 ? { km: Number(p.farKm), fee: Number(p.farFee) } : null; };
function kmFrom(a, b) {
  const r = (d) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat); const dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
function feeFor(c, loc) {
  const near = Number(((c && c.payment) || {}).deliveryFee) || 0;
  const far = feeFar(c);
  const area = Object.assign({ lat: 27.4287, lng: 85.0322 }, (c && c.delivery) || {});
  if (!far || !loc || !Number(loc.lat)) return near;
  if (loc.road && Number.isFinite(Number(loc.fee))) return Number(loc.fee); // the server's fee for the road distance
  return kmFrom(loc, area) > far.km ? far.fee : near;
}
const feeRule = (c) => { const near = Number(((c && c.payment) || {}).deliveryFee) || 0; const far = feeFar(c); return far ? `${rs(near)} up to ${far.km} km by road, ${rs(far.fee)} further`.replace(/Rs\. /g, 'Rs.\u00A0') : rs(near); };

// A payment switched off in admin (eSewa for now, owner 2 Dec 2026) is never named to customers.
function PaySteps({ total, pay }) {
  const names = ['esewa', 'fonepay'].filter((m) => pay && pay[m] && pay[m].enabled !== false).map((m) => pay[m].name || (m === 'esewa' ? 'eSewa' : 'Fonepay'));
  const steps = ['Take a screenshot of this QR.', `Open ${names.length ? names.join(', ') : 'your payment app'} or your bank app and scan the QR from your screenshot.`, `Pay ${rs(total)}.`, 'Come back to this app and place your order.'];
  return (
    <View style={{ alignSelf: 'stretch', marginTop: 10, gap: 4 }}>
      {steps.map((t, i) => <Body key={i}>{i + 1}. {t}</Body>)}
      <Small style={{ marginTop: 4 }}>We will call you on your phone number to confirm the payment.</Small>
    </View>
  );
}

const s = StyleSheet.create({
  bigName: { color: C.brown, fontSize: 16, fontWeight: '600' },
  bigAmount: { fontFamily: SERIF, fontSize: 30, color: C.brown, marginBottom: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: S.m, paddingVertical: S.m, borderBottomWidth: 1, borderBottomColor: C.line },
  off: { color: C.bad, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  h: { ...T.label, marginTop: S.xl, marginBottom: S.s },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  back: { color: C.goldDark, fontSize: 15, lineHeight: 20, fontWeight: '600' },
  total: { fontFamily: SERIF, fontSize: 24, lineHeight: 30, color: C.brown, ...NUM },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between' },
});
