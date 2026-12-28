// The three places customers meet Santa's wheel: before paying at checkout, at the cafe, and after paying (cashback).
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Empty, Icons as I, Txt } from '../../ui';
import { R, S, useC } from '../../core/theme';
import { done } from '../../core/haptic';
import { adLabel, dayOf, rs, time, today, weekday } from '../../core/format';
import { ask, post } from './client';
import { patchOrder, useShop } from './store';
import { Notice, Page } from './Stage';
import { Wheel, useWheel } from './wheel';

const left = (until) => Math.max(0, Date.parse(until || 0) - Date.now());
const prizeText = (p, what) => (p.tier === 'again' ? 'Not this time.' : `${{ p5: 5, p10: 10, p50: 50 }[p.tier]}% ${what}.`);
const Sample = ({ p, what }) => <Notice tone="blue" title={`Sample turn: ${prizeText(p, what)}`} text="Nothing was won. In a real spin the cafe's server picks the prize, once." />;

// Before paying: the discount comes off this order. onSpin(spin) keeps it for the order.
export function CheckoutSpin({ wheel, spin, nothing, onSpin }) {
  const { real, device } = useShop();
  const [open, setOpen] = useState(false);
  const [sample, setSample] = useState(null);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => { tick((n) => n + 1); if (spin && !left(spin.until)) onSpin(null); }, 15000); return () => clearInterval(t); }, [spin, onSpin]);
  if (!wheel || !wheel.on || wheel.rules !== 'discount') return null;
  if (spin && nothing) return <Notice tone="blue" title={`Your ${spin.percent}% stays with you`} text={`Nothing is left to take off this order. Keep the spin for another order, until ${time(spin.until)}.`} />;
  if (spin) return <Notice tone="ok" title={`${spin.percent}% off this order`} text={`From Santa's magical wheel. Good until ${time(spin.until)}.`} />;
  return (
    <Card style={{ gap: S.md }}>
      <View><Txt t="head" center>Santa's magical wheel</Txt><Txt t="small" c="soft" center>Spin before you pay. Every spin wins: 5%, 10% or even 50% off this order.</Txt></View>
      {open ? <Wheel odds={wheel.odds} looking={!real} getPrize={async () => (await post('/api/spin', { device, where: 'checkout' })).spin} done={(p) => { if (p.sample) setSample(p); else { done(); onSpin(p); } }} /> : <Btn icon={I.Gift} title="Open the wheel" onPress={() => setOpen(true)} testID="spin-open" />}
      {sample ? <Sample p={sample} what="off this order" /> : null}
    </Card>
  );
}

// After paying: once for each paid order, while the cafe gives cashback.
export function OrderSpin({ o }) {
  const { real } = useShop();
  const [v, setV] = useState(null);
  const [sample, setSample] = useState(null);
  const [turned, setTurned] = useState(null);
  useEffect(() => { let on = true; ask(`/api/orders/${o.id}/spin?key=${o.key}`).then((x) => { if (on) setV(x); }).catch(() => {}); return () => { on = false; }; }, [o.id, o.key, o.paid, o.status]);
  if (!v || ['none', 'off'].includes(v.state) || (v.state === 'gone' && !v.result)) return null;
  if (v.state === 'wait') return o.status === 'cancelled' ? null : <Notice title="Santa's magical wheel" text="Once your payment is confirmed, you can spin here for up to 50% cashback." />;
  const r = turned || (v.state === 'done' ? v.result : null);
  return (
    <Card style={{ gap: S.md }}>
      <Txt t="head" center>{r ? 'Your spin' : 'Spin for cashback'}</Txt>
      {r ? (
        <View style={{ gap: S.xs }}>
          <Txt t="figure" c="goldText" center>{r.percent ? `You won ${r.percent}% cashback` : 'Not this time'}</Txt>
          <Txt t="small" c="soft" center>{!r.percent ? 'There is a new spin with your next paid order.' : r.reversed ? 'This order was cancelled, so its cashback was taken back.' : r.credited ? `${r.points} Pick Me points are in your account. Use them on your next order.` : r.amount ? `The cafe gives you ${rs(r.amount)} back. Please ask at the counter.` : 'Your order was too small for cashback this time.'}</Txt>
        </View>
      ) : (
        <>
          <Txt t="small" c="soft" center>Your payment is confirmed. Spin once for up to 50% back as Pick Me points{v.maxRs ? `, ${rs(v.maxRs)} at most` : ''}.</Txt>
          <Wheel odds={v.odds} looking={!real} getPrize={async () => (await post(`/api/orders/${o.id}/spin`, { key: o.key })).result} done={(p) => { if (p.sample) { setSample(p); return; } done(); setTurned(p); patchOrder(o.id, { spin: { state: 'done' } }); }} />
          {sample ? <Sample p={sample} what="cashback" /> : null}
        </>
      )}
    </Card>
  );
}

// At the cafe: the customer spins, shows this page at the counter, staff enter the discount and tap Used.
export default function CafeSpin({ push, back }) {
  const s = useShop();
  const C = useC();
  const wheel = useWheel();
  const [spin, setSpin] = useState(null);
  const [sample, setSample] = useState(null);
  const [sure, setSure] = useState(false);
  const [err, setErr] = useState('');
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const now = spin || (wheel && wheel.open);
  const ms = now ? left(now.until) : 0;
  const used = async () => {
    if (!sure) { setSure(true); return; }
    try { const r = await post(`/api/spin/${now.id}/used`, { device: s.device }); setSpin(r.spin); done(); } catch (e) { setErr(e.message); }
  };
  const inside = () => {
    if (!wheel) return null;
    if (!wheel.on || wheel.rules !== 'discount') return <Empty icon={I.Gift} title="The wheel is resting" text="Customers do not see this page while the wheel's rules are off." />;
    if (now && now.used) return <Empty icon={I.CircleCheck} title="Discount given" text={`${now.percent}% was used at ${time(now.used.at)}. The next spin is tomorrow.`} />;
    if (now && ms > 0) return (
      <Card style={{ alignItems: 'center', gap: S.sm }}>
        <View style={{ backgroundColor: C.goldSoft, borderRadius: R.lg, paddingHorizontal: S.xxl, paddingVertical: S.lg }}><Txt t="hero" c="goldText">{now.percent}% off</Txt></View>
        <Txt t="head">{now.name || (s.account && s.account.me.name) || 'Pick Me guest'}</Txt>
        <Txt t="small" c="soft">{weekday(today())}, {adLabel(dayOf(new Date().toISOString()))}, {time(new Date().toISOString())}</Txt>
        <Txt t="strong" style={{ fontVariant: ['tabular-nums'] }}>Good for {Math.floor(ms / 60000)}:{String(Math.floor(ms / 1000) % 60).padStart(2, '0')}</Txt>
        <Txt t="small" c="soft" center>Show this at the counter before you pay. Staff enter the discount in Billing and then tap the button.</Txt>
        <Btn title={sure ? 'Yes, the discount is given' : 'Used (staff tap this)'} kind={sure ? 'main' : 'plain'} disabled={!s.real} onPress={used} testID="spin-used" />
        {!s.real ? <Txt t="tiny" c="faint">Works with Order for real.</Txt> : null}
        {err ? <Txt t="small" c="bad">{err}</Txt> : null}
      </Card>
    );
    if (wheel.cafeToday) return <Empty icon={I.Gift} title="Today's spin is used" text="Santa's wheel is back tomorrow." />;
    if (!s.account && s.real) return <Empty icon={I.User} title="Sign in to spin at the cafe" text="One spin a day for each account." action="Sign in" onAction={() => push('signin')} />;
    return (
      <Card style={{ gap: S.md }}>
        <Txt t="head" center>Every spin wins</Txt>
        <Txt t="small" c="soft" center>5%, 10% or even 50% off your bill at the cafe. Spin before you pay, then show the page at the counter within 30 minutes.</Txt>
        <Wheel odds={wheel.odds} looking={!s.real} getPrize={async () => (await post('/api/spin', { device: s.device, where: 'cafe' })).spin} done={(p) => { if (p.sample) setSample(p); else { done(); setSpin(p); } }} />
        {sample ? <Sample p={sample} what="off the bill" /> : null}
      </Card>
    );
  };
  return <Page title="Santa's magical wheel" back={back} push={push}><View style={{ width: '100%', maxWidth: 520, alignSelf: 'center' }}>{inside()}</View></Page>;
}
