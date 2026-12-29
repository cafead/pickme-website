// Cashback wheel (14 Dec 2026, owner): after paying for an app order, the customer spins once for cashback.
// The SERVER picks the result (server/spin.js); this wheel only turns to land on it. Slice sizes come from the
// server's odds, so the wheel itself is honest (50% cashback is a thin glowing gold sliver: 1 in 100; Try again is
// the biggest). The owner asked for no odds text on the screen: it is framed as the cafe's own wheel ("Santa's magical wheel" only while the Christmas look is on, wheelName in Xmas.js). JavaScript only (plain Views and Animated), so it goes over the air.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, Easing, Platform, AccessibilityInfo, useWindowDimensions } from 'react-native';
import { Pressable, tap } from './press';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { C, SERIF, shadow } from './theme';
import { useApp } from './store';
import { Small, Body, Sheet, Icon } from './ui';
import { spinView, spinGo, spinState, spinNow, spinUsed } from './api';
import { xmasLook, wheelName } from './Xmas';

let Haptics = null;
if (Platform.OS !== 'web') { try { Haptics = require('expo-haptics'); } catch (e) { Haptics = null; } } // eslint-disable-line global-require

// How many slices each prize gets on the wheel (only for looks: the slices of one prize add up to its chances).
const PIECES = { again: 6, p5: 3, p10: 2, p50: 1 }; // one Try again after every prize slice
const SHORT = { again: 'TRY AGAIN', p5: '5%', p5b: '5%', p10: '10%', p50: '50%' };

function colours(look) {
  if (look && look.id !== 'frost') {
    return {
      again: { bg: look.id === 'royal' ? '#5E0D13' : '#0F3D2B', ink: '#F3E3B5' },
      p5: { bg: look.id === 'royal' ? '#0F3D2B' : '#7E1219', ink: '#FFFFFF' },
      p10: { bg: '#C9A24A', ink: '#2A1D12' },
      p50: { bg: '#FFD34D', ink: '#7E1219' },
      p5b: { bg: look.id === 'royal' ? '#5E0D13' : '#0F3D2B', ink: '#F3E3B5' },
      rim: '#C9A24A', rimDark: '#8A6A2A', bulbs: ['#FFE9A8', '#E05A4E'], hub: '#7E1219', hubInk: '#F3E3B5',
    };
  }
  return {
    again: { bg: '#FFFDF9', ink: C.brown },
    p5: { bg: '#EFE5CF', ink: C.brown },
    p10: { bg: '#A8843A', ink: '#FFFFFF' },
    p50: { bg: '#FFD34D', ink: '#4A3220' },
    p5b: { bg: '#FFFDF9', ink: C.brown },
    rim: '#A8843A', rimDark: '#8A6A2A', bulbs: ['#FFF4D6', '#F3E3B5'], hub: '#4A3220', hubInk: '#F3E3B5',
  };
}

// The slices, in order around the wheel: prizes spread out, Try again between them.
function slicesOf(odds) {
  const wins = [];
  const left = {};
  const prizes = odds.filter((o) => o.tier !== 'again').sort((a, b) => b.chances - a.chances);
  prizes.forEach((o) => { left[o.tier] = PIECES[o.tier] || 1; });
  let more = true;
  while (more) {
    more = false;
    for (const o of prizes) if (left[o.tier] > 0) { wins.push(o); left[o.tier] -= 1; more = true; }
  }
  const again = odds.find((o) => o.tier === 'again');
  const nAgain = again ? (PIECES.again || 1) : 0;
  const order = [];
  let a = 0;
  wins.forEach((w) => { order.push(w); if (a < nAgain) { order.push(again); a += 1; } });
  while (a < nAgain) { order.push(again); a += 1; }
  const total = odds.reduce((n, o) => n + o.chances, 0) || 100;
  let at = 0;
  return order.map((o) => {
    const size = (o.chances / (o.tier === 'again' ? nAgain : PIECES[o.tier] || 1)) / total * 360;
    const sl = { tier: o.tier, start: at, size };
    at += size;
    return sl;
  });
}

// Rules "discount" (15 Dec 2026): every slice wins. The 5% slices take two shades so they never run together.
const ORDER2 = ['p5', 'p10', 'p5b', 'p50', 'p5', 'p10', 'p5b'];
function slicesOf2(odds) {
  const tierOf = (k) => (k === 'p5b' ? 'p5' : k);
  const by = Object.fromEntries(odds.map((o) => [o.tier, o]));
  const keys = ORDER2.filter((k) => by[tierOf(k)]);
  const count = {};
  keys.forEach((k) => { count[tierOf(k)] = (count[tierOf(k)] || 0) + 1; });
  const total = odds.reduce((n, o) => n + o.chances, 0) || 100;
  let at = 0;
  return keys.map((k) => {
    const tier = tierOf(k);
    const size = by[tier].chances / count[tier] / total * 360;
    const sl = { tier, paint: k, start: at, size };
    at += size;
    return sl;
  });
}
// How far to turn so the pointer lands inside one slice of the server's prize, away from its edges.
function turnFor(slices, tier, still) {
  const mine = slices.filter((sl) => sl.tier === tier);
  const sl = mine[Math.floor(Math.random() * mine.length)] || slices[0];
  const inSlice = sl.size < 10 ? sl.size / 2 : sl.size * (0.25 + Math.random() * 0.5);
  return 360 * (still ? 1 : 7) + ((360 - (sl.start + inSlice)) % 360);
}

// Words on the right half of the wheel turn the other way, so they never sit upside down when the wheel is still.
const mid = (sl) => (sl.start + sl.size / 2) % 360;
const upright = (sl) => mid(sl) > 0 && mid(sl) < 180;
const flipBadge = (sl) => mid(sl) > 90 && mid(sl) < 270;

// One slice: the classic two-half-circle clip, so any slice up to 180° is drawn with plain Views.
function Slice({ d, start, size, colour }) {
  const r = d / 2;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${start}deg` }] }]}>
      <View style={{ position: 'absolute', left: r, top: 0, width: r, height: d, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: -r, top: 0, width: d, height: d, transform: [{ rotate: `${size}deg` }] }}>
          <View style={{ width: r, height: d, backgroundColor: colour, borderTopLeftRadius: r, borderBottomLeftRadius: r }} />
        </View>
      </View>
    </View>
  );
}

function Wheel({ d, slices, pal, spinTo, onDone, still }) {
  const turn = useRef(new Animated.Value(0)).current;
  const r = d / 2;
  useEffect(() => {
    if (spinTo == null) return;
    turn.setValue(0);
    Animated.timing(turn, {
      toValue: spinTo,
      duration: still ? 900 : 5600,
      easing: Easing.bezier(0.1, 0.7, 0.12, 1),
      useNativeDriver: Platform.OS !== 'web',
    }).start(() => onDone && onDone());
  }, [spinTo]); // eslint-disable-line react-hooks/exhaustive-deps
  const rotate = turn.interpolate({ inputRange: [0, 360], outputRange: ['0deg', '360deg'] });
  const rim = 12;
  const inner = d - rim * 2;
  const bulbs = Array.from({ length: 20 }, (_, n) => n);
  return (
    <View style={{ width: d, height: d + 14, alignItems: 'center' }}>
      <Animated.View style={[{ width: d, height: d, marginTop: 14, borderRadius: r, backgroundColor: pal.rim, transform: [{ rotate }] }, shadow]}>
        {/* the gold rim with little lights */}
        {bulbs.map((n) => (
          <View key={n} pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${n * 18}deg` }] }]}>
            <View style={{ position: 'absolute', top: rim / 2 - 3, left: r - 3, width: 6, height: 6, borderRadius: 3, backgroundColor: pal.bulbs[n % 2] }} />
          </View>
        ))}
        <View style={{ position: 'absolute', left: rim, top: rim, width: inner, height: inner, borderRadius: inner / 2, overflow: 'hidden', backgroundColor: pal.again.bg }}>
          {slices.map((sl, n) => <Slice key={n} d={inner} start={sl.start} size={sl.size} colour={pal[sl.paint || sl.tier].bg} />)}
          {/* thin gold lines between slices */}
          {slices.map((sl, n) => (
            <View key={`l${n}`} pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${sl.start}deg` }] }]}>
              <View style={{ position: 'absolute', left: inner / 2 - 0.5, top: 0, width: 1, height: inner / 2, backgroundColor: pal.rimDark, opacity: 0.55 }} />
            </View>
          ))}
          {/* the thin 50% sliver glows gold */}
          {slices.filter((sl) => sl.size < 10).map((sl, n) => (
            <View key={`g${n}`} pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${sl.start + sl.size / 2}deg` }] }]}>
              <View style={[s.glow, { left: inner / 2 - 4, height: inner / 2 - 6, opacity: 0.85 }]} />
            </View>
          ))}
          {/* words along each slice, from the rim inwards (the thin 50% slice gets its badge on the rim instead) */}
          {slices.map((sl, n) => (sl.size < 10 ? null : (
            <View key={`t${n}`} pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${sl.start + sl.size / 2}deg` }] }]}>
              <View style={{ position: 'absolute', width: inner * 0.36, height: 20, left: inner / 2 - inner * 0.18, top: inner * 0.25 - 10, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: upright(sl) ? '-90deg' : '90deg' }] }}>
                <Text numberOfLines={1} style={{ color: pal[sl.paint || sl.tier].ink, fontWeight: '800', fontSize: sl.tier === 'again' ? 10 : 15, letterSpacing: sl.tier === 'again' ? 1 : 0 }}>{SHORT[sl.tier]}</Text>
              </View>
            </View>
          )))}
        </View>
        {slices.filter((sl) => sl.size < 10).map((sl, n) => (
          <View key={`b${n}`} pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${sl.start + sl.size / 2}deg` }] }]}>
            <View style={[s.jackpot, { left: r - 17, borderColor: pal.rimDark, backgroundColor: pal.p50.bg }]}>
              <Text style={{ color: pal.p50.ink, fontSize: 10, fontWeight: '900', transform: [{ rotate: flipBadge(sl) ? '180deg' : '0deg' }] }}>{SHORT[sl.tier]}</Text>
            </View>
          </View>
        ))}
      </Animated.View>
      {/* the pointer at the top */}
      <View pointerEvents="none" style={[s.pointer, { borderTopColor: pal.hub, left: r - 13 }]} />
      <View pointerEvents="none" style={[s.pointerDot, { left: r - 5, backgroundColor: pal.rim }]} />
    </View>
  );
}

// The part of an order's page with the wheel. Shows nothing for orders that have no spin.
export function SpinCard({ o }) {
  const { content, patchOrder } = useApp();
  const look = xmasLook(content);
  const pal = useMemo(() => colours(look), [look && look.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const { width } = useWindowDimensions();
  const [v, setV] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [spinTo, setSpinTo] = useState(null);
  const [shown, setShown] = useState(false); // the result is shown once the wheel has stopped
  const [still, setStill] = useState(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then((x) => setStill(Boolean(x))).catch(() => {}); }, []);
  useEffect(() => {
    let live = true;
    if (!o.key) return undefined;
    spinView(o.id, o.key).then((x) => { if (live) { setV(x); if (x.state === 'done') setShown(true); } }).catch(() => {});
    return () => { live = false; };
  }, [o.id, o.key, o.paid, o.status]);
  const slices = useMemo(() => (v && v.odds ? slicesOf(v.odds) : []), [v && v.odds]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!v || ['none', 'off'].includes(v.state) || (v.state === 'gone' && !v.result)) return null;
  if (v.state === 'wait') {
    if (o.status === 'cancelled') return null;
    return (
      <View style={[s.card, s.waitCard]}>
        <Icon name="ferris-wheel" color={C.goldDark} />
        <Text style={s.waitText}>Once your payment is confirmed, you can spin {theWheel(content)} here for up to 50% cashback.</Text>
      </View>
    );
  }
  const d = Math.min(300, Math.max(220, width - 96));
  const r = v.result;
  const go = async () => {
    if (busy || spinTo != null) return;
    setBusy(true); setErr(''); tap();
    try {
      const x = await spinGo(o.id, o.key);
      const res = x.result;
      if (!res) throw new Error('Something went wrong. Please try again.');
      // Land inside a slice of the server's prize, away from its edges.
      const mine = slices.filter((sl) => sl.tier === res.tier);
      const sl = mine[Math.floor(Math.random() * mine.length)] || slices[0];
      const inSlice = sl.size < 10 ? sl.size / 2 : sl.size * (0.25 + Math.random() * 0.5);
      const target = sl.start + inSlice;
      setV(x);
      setSpinTo(360 * (still ? 1 : 7) + ((360 - target) % 360));
      patchOrder(o.id, { spin: { state: 'done' } });
    } catch (e) {
      setErr(e.message);
      if (e.status === 409) spinView(o.id, o.key).then(setV).catch(() => {});
    }
    setBusy(false);
  };
  const done = () => {
    setShown(true);
    if (Haptics) Haptics.notificationAsync(r && r.amount > 0 ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
  };
  const spinning = spinTo != null && !shown;
  const ready = v.state === 'ready' && spinTo == null;
  return (
    <View style={[s.card, look && look.id !== 'frost' && { backgroundColor: '#FFFBF2', borderColor: pal.rim }]}>
      <Text style={s.kicker}>{wheelName(content)}</Text>
      <Text style={s.title}>{ready ? 'Spin for cashback' : spinning ? 'Good luck…' : 'Your spin'}</Text>
      {ready ? <Body style={{ textAlign: 'center', marginTop: 4 }}>{xmasLook(content) ? 'Santa left a magical wheel for you. ' : ''}Your payment is confirmed, so spin once for up to 50% back as Pick Me points.</Body> : null}
      {(ready || spinTo != null) ? (
        <View style={{ width: d, alignSelf: 'center', marginTop: 12 }}>
          <Wheel d={d} slices={slices} pal={pal} spinTo={spinTo} onDone={done} still={still} />
          <Pressable onPress={go} disabled={!ready || busy} accessibilityRole="button" accessibilityLabel={`Spin ${theWheel(content)}`} testID="spin-go"
            style={({ pressed }) => [s.hub, { top: 14 + d / 2 - 34, left: d / 2 - 34, backgroundColor: pal.hub, borderColor: pal.rim }, pressed && { transform: [{ scale: 0.95 }] }]}>
            <Text style={[s.hubText, { color: pal.hubInk }]}>{busy ? '…' : ready ? 'SPIN' : ''}</Text>
          </Pressable>
        </View>
      ) : null}
      {ready ? (
        <Pressable onPress={go} disabled={busy} accessibilityRole="button" style={({ pressed }) => [s.spinBtn, { backgroundColor: look ? pal.hub : C.goldDark }, pressed && { opacity: 0.85 }]}>
          <Text style={[s.spinBtnText, { color: look ? pal.hubInk : '#fff' }]}>{busy ? 'One moment…' : 'Spin now'}</Text>
        </Pressable>
      ) : null}
      {shown && r ? <Result r={r} /> : null}
      {err ? <Text style={s.err}>{err}</Text> : null}
      {ready || spinning ? <Small style={{ textAlign: 'center', marginTop: 10 }}>Cashback is on the food you paid for{v.maxRs ? `, up to Rs ${v.maxRs}` : ''}.</Small> : null}
    </View>
  );
}

function Result({ r }) {
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(pop, { toValue: 1, friction: 5, tension: 80, useNativeDriver: Platform.OS !== 'web' }).start(); }, [pop]);
  const style = { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] };
  if (!r.percent) {
    return (
      <Animated.View style={[s.result, style]}>
        <Text style={s.resultBig}>Not this time</Text>
        <Body style={{ textAlign: 'center' }}>Thank you for your order. There is a new spin with your next paid order in the app.</Body>
      </Animated.View>
    );
  }
  const line = r.reversed ? 'This order was cancelled, so its cashback was taken back.'
    : r.credited ? `${r.points} Pick Me points are in your account${r.capped ? ' (the most one spin gives)' : ''}. Use them on your next order.`
      : r.amount ? `The cafe gives you Rs ${r.amount} back. Please ask at the counter.` : 'Your order was too small for cashback this time.';
  return (
    <Animated.View style={[s.result, style]}>
            <Text style={s.resultBig}>You won {r.percent}% cashback</Text>
      {r.amount ? <Text style={s.resultRs}>Rs {r.amount}</Text> : null}
      <Body style={{ textAlign: 'center' }}>{line}</Body>
    </Animated.View>
  );
}


/* ---------- Rules "discount" (owner, 15 Dec 2026): every spin wins a discount before paying ---------- */
// Nepal time without Intl (Hermes on older phones): 5:45 ahead of UTC.
const npt = (t) => new Date((typeof t === 'number' ? t : Date.parse(t) || Date.now()) + 5.75 * 3600e3);
const two = (n) => String(n).padStart(2, '0');
const clock = (t, secs) => { const d = npt(t); const h = d.getUTCHours(); return `${h % 12 || 12}:${two(d.getUTCMinutes())}${secs ? `:${two(d.getUTCSeconds())}` : ''} ${h < 12 ? 'AM' : 'PM'}`; };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dateOf = (t) => { const d = npt(t); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const leftOf = (until, now) => Math.max(0, (Date.parse(until) || 0) - now);
const mmss = (ms) => `${Math.floor(ms / 60000)}:${two(Math.floor(ms / 1000) % 60)}`;

// The rules the server runs now, for this phone. null while loading or when the server is not reachable.
// `quiet` (Home): the content does not say whether the wheel is on, so an "off" answer is kept for 6 hours and Home does
// not ask again until then. Checkout and the wheel's own sheet always ask.
const OFF_FOR = 6 * 3600e3;
let offAt = null; // when the server last said the wheel is off (null: not read from the phone yet)
export function useWheel(device, again, quiet) {
  const [w, setW] = useState(null);
  useEffect(() => {
    let live = true;
    if (!device) return undefined;
    (async () => {
      if (quiet) {
        if (offAt == null) offAt = Number(await AsyncStorage.getItem('pm.wheelOff').catch(() => 0)) || 0;
        if (Date.now() - offAt < OFF_FOR) return;
      }
      const x = await spinState(device);
      const was = offAt; offAt = x && x.on ? 0 : Date.now();
      if (Boolean(was) !== Boolean(offAt) || offAt) AsyncStorage.setItem('pm.wheelOff', String(offAt)).catch(() => {});
      if (live) setW(x);
    })().catch(() => {});
    return () => { live = false; };
  }, [device, again, quiet]);
  return [w, setW];
}
// "the Pick Me wheel" / "Santa's magical wheel" inside a sentence.
const theWheel = (content) => (xmasLook(content) ? wheelName(content) : `the ${wheelName(content)}`);
export const wheelDiscountOn = (w) => Boolean(w && w.on && w.rules === 'discount');

// The wheel that every spin wins. onSpin asks the server and gives back the spin; onLanded runs once it stops.
function DiscountWheel({ odds, size, onSpin, onLanded, testID }) {
  const { content } = useApp();
  const look = xmasLook(content);
  const pal = useMemo(() => colours(look), [look && look.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const slices = useMemo(() => slicesOf2(odds || []), [odds]);
  const [spinTo, setSpinTo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [still, setStill] = useState(false);
  const got = useRef(null);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then((x) => setStill(Boolean(x))).catch(() => {}); }, []);
  const d = size;
  const go = async () => {
    if (busy || spinTo != null) return;
    setBusy(true); setErr(''); tap();
    try {
      const sp = await onSpin();
      if (!sp || !sp.tier) throw new Error('Something went wrong. Please try again.');
      got.current = sp;
      if (sp.used) { onLanded(sp); setBusy(false); return; }
      setSpinTo(turnFor(slices, sp.tier, still));
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const done = () => {
    if (Haptics) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onLanded(got.current);
  };
  const ready = spinTo == null;
  return (
    <View>
      <View style={{ width: d, alignSelf: 'center', marginTop: 8 }}>
        <Wheel d={d} slices={slices} pal={pal} spinTo={spinTo} onDone={done} still={still} />
        <Pressable onPress={go} disabled={!ready || busy} accessibilityRole="button" accessibilityLabel={`Spin ${theWheel(content)}`} testID={testID}
          style={({ pressed }) => [s.hub, { top: 14 + d / 2 - 34, left: d / 2 - 34, backgroundColor: pal.hub, borderColor: pal.rim }, pressed && { transform: [{ scale: 0.95 }] }]}>
          <Text style={[s.hubText, { color: pal.hubInk }]}>{busy ? '…' : ready ? 'SPIN' : ''}</Text>
        </Pressable>
      </View>
      {ready ? (
        <Pressable onPress={go} disabled={busy} accessibilityRole="button" testID={testID ? `${testID}-btn` : undefined} style={({ pressed }) => [s.spinBtn, { backgroundColor: look ? pal.hub : C.goldDark }, pressed && { opacity: 0.85 }]}>
          <Text style={[s.spinBtnText, { color: look ? pal.hubInk : '#fff' }]}>{busy ? 'One moment…' : 'Spin now'}</Text>
        </Pressable>
      ) : null}
      {err ? <Text style={s.err}>{err}</Text> : null}
    </View>
  );
}

// At checkout, before paying: one spin, its % comes off this order (the server works it out again).
export function CheckoutSpin({ w, spin, onSpin }) {
  const { device, content } = useApp();
  const { width } = useWindowDimensions();
  const [opened, setOpened] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(t); }, []);
  useEffect(() => { if (spin && !leftOf(spin.until, now)) onSpin(null); }, [now]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!wheelDiscountOn(w)) return null;
  if (spin) {
    return (
      <View style={[s.won, { marginTop: 10 }]} testID="spin-won">
        <Text style={s.wonBig}>{spin.percent}% off this order</Text>
        <Small>From {theWheel(content)} · use it by {clock(spin.until)}</Small>
      </View>
    );
  }
  const d = Math.min(260, Math.max(210, width - 120));
  return (
    <View style={[s.card, { marginTop: 10 }]}>
      <Text style={s.kicker}>{wheelName(content)}</Text>
      <Text style={[s.title, { fontSize: 22 }]}>Spin before you pay</Text>
      <Body style={{ textAlign: 'center', marginTop: 4 }}>Every spin wins: 5%, 10% or even 50% off this order.</Body>
      {opened ? (
        <DiscountWheel odds={w.odds} size={d} testID="spin2-go"
          onSpin={async () => { const r = await spinNow(device, 'checkout'); return r.spin; }}
          onLanded={(sp) => onSpin(sp)} />
      ) : (
        <Pressable onPress={() => { tap(); setOpened(true); }} accessibilityRole="button" testID="spin2-open" style={({ pressed }) => [s.spinBtn, { backgroundColor: C.goldDark }, pressed && { opacity: 0.85 }]}>
          <Text style={[s.spinBtnText, { color: '#fff' }]}>Spin the wheel</Text>
        </Pressable>
      )}
    </View>
  );
}

// "Spin at the cafe": the screen the customer shows at the counter. No code: a big %, their name, today's date and
// a clock that ticks every second (so an old screenshot gives itself away). Staff enter the % in Billing, then tap Used.
export function CafeSpinSheet({ open, onClose, go }) {
  const { device, custToken, account, content } = useApp();
  const { width } = useWindowDimensions();
  const [again, setAgain] = useState(0);
  const [w, setW] = useWheel(open ? device : '', again);
  const [spin, setSpin] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (open) { setAgain((n) => n + 1); setErr(''); setSure(false); } }, [open]);
  useEffect(() => { if (w) setSpin(w.open || null); }, [w]);
  useEffect(() => {
    if (!open) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [open]);
  const name = (spin && spin.name) || (account && account.me && account.me.name) || '';
  const left = spin ? leftOf(spin.until, now) : 0;
  const used = async () => {
    if (!sure) { setSure(true); return; }
    setBusy(true); setErr('');
    try { const r = await spinUsed(spin.id, device); setSpin(r.spin); setW((x) => (x ? { ...x, open: r.spin, cafeToday: true } : x)); } catch (e) { setErr(e.message); }
    setBusy(false); setSure(false);
  };
  let body = null;
  if (!w) body = <Body style={{ textAlign: 'center', paddingVertical: 30 }}>One moment…</Body>;
  else if (!wheelDiscountOn(w)) body = <Body style={{ textAlign: 'center', paddingVertical: 30 }}>The wheel is resting right now. Please come back soon.</Body>;
  else if (!custToken || !w.signedIn) {
    body = (
      <View style={{ paddingVertical: 20, gap: 12 }}>
        <Body style={{ textAlign: 'center' }}>Please sign in first, so the wheel knows it is you. It takes a minute.</Body>
        <Pressable onPress={() => { onClose(); go('me'); }} accessibilityRole="button" style={({ pressed }) => [s.spinBtn, { backgroundColor: C.goldDark }, pressed && { opacity: 0.85 }]}>
          <Text style={[s.spinBtnText, { color: '#fff' }]}>Sign in</Text>
        </Pressable>
      </View>
    );
  } else if (spin && spin.used) {
    body = (
      <View style={[s.pass, s.passUsed]} testID="cafe-used">
        <Text style={[s.passPct, { color: C.muted }]}>{spin.percent}%</Text>
        <Text style={s.passName}>{name}</Text>
        <Small style={{ textAlign: 'center' }}>Used {spin.used.kind === 'cafe' ? 'at the cafe' : 'on an app order'} at {clock(spin.used.at)} · {dateOf(spin.used.at)}</Small>
        <Body style={{ textAlign: 'center', marginTop: 8 }}>Thank you! The wheel is back tomorrow.</Body>
      </View>
    );
  } else if (spin && left > 0) {
    body = (
      <View>
        <View style={s.pass} testID="cafe-pass">
          <Text style={s.kicker}>{wheelName(content)}</Text>
          <Text style={s.passPct}>{spin.percent}%</Text>
          <Text style={s.passOff}>OFF</Text>
          <Text style={s.passName}>{name}</Text>
          <Text style={s.passDate}>{dateOf(now)}</Text>
          <Text style={s.passClock}>{clock(now, true)}</Text>
          <Text style={s.passLeft}>Good for 30 minutes · {mmss(left)} left</Text>
        </View>
        <Body style={{ textAlign: 'center', marginTop: 12 }}>Show this screen at the counter before you pay.</Body>
        <Pressable onPress={used} disabled={busy} accessibilityRole="button" testID="cafe-used-btn" style={({ pressed }) => [s.staffBtn, sure && { backgroundColor: C.goldDark }, pressed && { opacity: 0.85 }]}>
          <Text style={[s.staffText, sure && { color: '#F3E3B5' }]}>{busy ? 'One moment…' : sure ? `Yes, ${spin.percent}% is on the bill. Mark it used` : `Staff: tap when ${spin.percent}% is entered in Billing`}</Text>
        </Pressable>
        {sure ? <Small style={{ textAlign: 'center', marginTop: 6 }}>Tap once more to confirm. A used spin can't be used again.</Small> : null}
      </View>
    );
  } else if (w.cafeToday) {
    body = <Body style={{ textAlign: 'center', paddingVertical: 30 }}>You've used today's cafe spin. The wheel is back tomorrow.</Body>;
  } else {
    const d = Math.min(300, Math.max(220, width - 96));
    body = (
      <View>
        <Body style={{ textAlign: 'center' }}>Every spin wins: 5%, 10% or even 50% off your bill at the cafe. Spin before you pay, then show the screen at the counter.</Body>
        <DiscountWheel odds={w.odds} size={d} testID="cafe-spin"
          onSpin={async () => { const r = await spinNow(device, 'cafe'); return r.spin; }}
          onLanded={(sp) => { setSpin(sp); setNow(Date.now()); }} />
      </View>
    );
  }
  return (
    <Sheet open={open} onClose={onClose} title="Spin at the cafe">
      {body}
      {err ? <Text style={s.err}>{err}</Text> : null}
    </Sheet>
  );
}

const s = StyleSheet.create({
  card: { marginTop: 14, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 16, backgroundColor: C.card, alignItems: 'stretch' },
  waitCard: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, backgroundColor: C.goldSoft, borderColor: C.goldSoft },
  waitText: { flex: 1, color: C.brown, fontSize: 14, lineHeight: 20 },
  kicker: { textAlign: 'center', color: C.goldDark, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  title: { textAlign: 'center', fontFamily: SERIF, fontSize: 26, color: C.ink, marginTop: 2 },
  hub: { position: 'absolute', width: 68, height: 68, borderRadius: 34, borderWidth: 4, alignItems: 'center', justifyContent: 'center', ...shadow },
  hubText: { fontWeight: '900', fontSize: 16, letterSpacing: 1 },
  pointer: { position: 'absolute', top: 0, width: 0, height: 0, borderLeftWidth: 13, borderRightWidth: 13, borderTopWidth: 26, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  pointerDot: { position: 'absolute', top: 2, width: 10, height: 10, borderRadius: 5 },
  jackpot: { position: 'absolute', top: -2, width: 34, height: 16, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center', shadowColor: '#FFD34D', shadowOpacity: 0.95, shadowRadius: 8, shadowOffset: { width: 0, height: 0 }, elevation: 6 },
  glow: { position: 'absolute', top: 0, width: 8, borderRadius: 4, backgroundColor: '#FFE9A8', shadowColor: '#FFD34D', shadowOpacity: 1, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } },
  spinBtn: { marginTop: 16, borderRadius: 8, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  spinBtnText: { fontSize: 16, fontWeight: '600' },
  result: { marginTop: 14, alignItems: 'center', gap: 4, padding: 14, borderRadius: 14, backgroundColor: C.goldSoft },
  resultBig: { fontFamily: SERIF, fontSize: 24, color: C.ink, textAlign: 'center' },
  resultRs: { fontSize: 30, fontWeight: '800', color: C.goldDark },
  err: { color: C.bad, textAlign: 'center', marginTop: 10 },
  won: { borderRadius: 14, padding: 16, backgroundColor: C.goldSoft, borderWidth: 1, borderColor: C.gold, gap: 2 },
  wonBig: { fontSize: 17, lineHeight: 23, fontWeight: '700', color: C.ink },
  pass: { marginTop: 8, borderRadius: 14, borderWidth: 2, borderColor: C.gold, backgroundColor: '#FFFBF2', paddingVertical: 20, paddingHorizontal: 16, alignItems: 'center' },
  passUsed: { borderColor: C.line, backgroundColor: C.card, opacity: 0.8 },
  passPct: { fontSize: 96, lineHeight: 104, fontWeight: '900', color: '#7E1219', marginTop: 6 },
  passOff: { fontSize: 22, fontWeight: '900', letterSpacing: 6, color: '#7E1219', marginTop: -6 },
  passName: { fontFamily: SERIF, fontSize: 26, color: C.ink, marginTop: 10, textAlign: 'center' },
  passDate: { fontSize: 16, color: C.brown, marginTop: 4, fontWeight: '600' },
  passClock: { fontSize: 34, fontWeight: '800', color: C.ink, marginTop: 6, fontVariant: ['tabular-nums'] },
  passLeft: { fontSize: 14, color: C.goldDark, fontWeight: '700', marginTop: 6 },
  staffBtn: { marginTop: 16, borderRadius: 8, minHeight: 48, justifyContent: 'center', paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', borderWidth: 1, borderColor: C.brown },
  staffText: { fontSize: 15, fontWeight: '700', color: C.brown, textAlign: 'center' },
});
