// Paying with Fonepay: the QR with the amount in it, a clock, and the server is asked every three seconds.
import React, { useCallback, useContext, useEffect, useState } from 'react';
import { Btn, Card, Empty, Icons as I, SearchBox, Txt } from '../../ui';
import { S } from '../../core/theme';
import { done } from '../../core/haptic';
import { openUrl } from '../../core/out';
import { rs } from '../../core/format';
import { Active } from '../../core/live';
import { ask, post } from './client';
import { addOrder, clearCart, now, set, useShop } from './store';
import { Notice, Page } from './Stage';
import { Block, Options, Photo } from './parts';

const clock = (until) => { const n = Math.max(0, Math.ceil((Date.parse(until || 0) - Date.now()) / 1000)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
const linkOf = (b, qr) => { const base = String(b.scheme || '').replace(/\/+$/, ''); return /^[a-z][a-z0-9+.-]*:\/\//i.test(base) && qr ? `${base}/?qrPayload=${encodeURIComponent(qr)}` : ''; };

export default function Pay({ push, back, navigation }) {
  const { pay } = useShop();
  const on = useContext(Active);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);
  const finish = useCallback((p, paid) => {
    set({ pay: null }); addOrder({ ...p.order, ...(paid ? { paid: true } : {}) }); clearCart(); done();
    navigation.replace('order', { id: p.id });
  }, [navigation]);
  const look = useCallback(async () => {
    const p = now().pay;
    if (!p) return;
    try {
      const r = await ask(`/api/pay/fonepay/${p.ref}?key=${p.key}`);
      if (!now().pay || now().pay.ref !== p.ref) return;
      if (r.committed) finish(p, r.status === 'paid'); else set({ pay: { ...p, status: r.status, expiresAt: r.expiresAt || p.expiresAt } });
    } catch (e) { if (e.status === 404) set({ pay: null }); }
  }, [finish]);
  useEffect(() => {
    if (!on) return undefined;
    look();
    const a = setInterval(() => tick((n) => n + 1), 1000); const b = setInterval(look, 3000);
    return () => { clearInterval(a); clearInterval(b); };
  }, [on, look]);
  const run = async (fn) => { setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(e.message); } setBusy(false); };
  const again = () => run(async () => { const r = await post('/api/pay/fonepay/again', { ref: pay.ref, key: pay.key }); set({ pay: { ...pay, ...r, banks: r.banks && r.banks.length ? r.banks : pay.banks } }); });
  const instead = () => run(async () => { const r = await post('/api/pay/fonepay/instead', { ref: pay.ref, key: pay.key }); finish(pay, r.status === 'paid'); });

  if (!pay) return <Page title="Pay with Fonepay" back={back} push={push}><Empty icon={I.QrCode} title="No payment is waiting" action="Back" onAction={back} /></Page>;
  const over = ['expired', 'failed', 'cancelled'].includes(pay.status);
  return (
    <Page title="Pay with Fonepay" back={back} push={push}>
      <Card style={{ width: '100%', maxWidth: 560, alignSelf: 'center', alignItems: 'center', gap: S.md }}>
        <Txt t="hero">{rs(pay.total)}</Txt>
        <Txt t="small" c="soft" center>Order {pay.id}. The cafe gets it once Fonepay confirms the payment.</Txt>
        {pay.status === 'paid' ? <Notice tone="ok" title="Paid" text="The order is going to the cafe." />
          : pay.status === 'mismatch' ? <Notice tone="bad" title="A different amount" text="Fonepay shows another amount for this payment. Call the cafe to sort it out." />
            : over ? <>
              <Notice tone="bad" title={pay.status === 'failed' ? 'The payment did not go through' : 'This QR has run out'} text="If the money did leave the account, the order is made as soon as Fonepay says so." />
              <Btn kind="main" icon={I.QrCode} title="Make a new QR" busy={busy} onPress={again} testID="pay-again" />
              <Btn title={pay.type === 'delivery' ? 'Pay the rider at the door instead' : pay.type === 'pickup' ? 'Pay at pickup instead' : 'Pay at the counter instead'} disabled={busy} onPress={instead} testID="pay-instead" />
            </> : <>
              <Photo uri={pay.qrPng} px={640} style={{ width: 300, height: 300 }} />
              <Txt t="strong" style={{ fontVariant: ['tabular-nums'] }}>Waiting for the payment, {clock(pay.expiresAt)} left</Txt>
              <Txt t="small" c="soft" center>Scan it with any bank or wallet app that pays with Fonepay. The amount is filled in. This page changes by itself.</Txt>
            </>}
        {err ? <Notice tone="bad" text={err} /> : null}
      </Card>
      {!over && pay.status !== 'paid' ? <Banks list={(pay.banks || []).filter((b) => linkOf(b, pay.qr))} qr={pay.qr} /> : null}
    </Page>
  );
}
// On a phone customers choose their bank here. An iPad seldom has a bank app, so the QR stays the first way.
function Banks({ list, qr }) {
  const [find, setFind] = useState('');
  const [err, setErr] = useState('');
  if (!list.length) return null;
  const open = async (b) => { setErr(''); try { await openUrl(linkOf(b, qr)); } catch (e) { setErr(`${b.name} did not open. Its app may not be on this iPad. Scan the QR with a phone instead.`); } };
  const shown = list.filter((b) => b.name.toLowerCase().includes(find.trim().toLowerCase()));
  return (
    <Block label="Or open a bank app on this iPad">
      {list.length > 8 ? <SearchBox value={find} onChange={setFind} placeholder="Find a bank" /> : null}
      <Options list={shown.map((b) => ({ id: b.code || b.name, title: b.name }))} onChange={(id) => open(shown.find((b) => (b.code || b.name) === id))} />
      {err ? <Notice tone="bad" text={err} /> : null}
    </Block>
  );
}
