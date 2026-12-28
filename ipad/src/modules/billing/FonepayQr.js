// A Fonepay QR made for exactly this amount. The iPad asks the cafe's server every two seconds; when Fonepay confirms the
// money the bill is saved by itself. Only the server decides that it is paid.
import React, { useEffect, useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { get, imageUrl, post, request } from '../../core/api';
import { done as buzz } from '../../core/haptic';
import { useNav } from '../../nav/context';
import { Bone, Btn, Icons as I, toast, Txt } from '../../ui';
import { askPaid } from '../bills/paidIn';
import { cash } from './rules';

const url = (ref) => `/api/desk/fonepay/${encodeURIComponent(ref)}/cancel`;
const clock = (ms) => { const t = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

export default function FonepayQr({ amount, purpose, billNo, size, onPaid, onFail, onPrinted, onQr, onEnd }) {
  const C = useC();
  const { go } = useNav();
  const [q, setQ] = useState(null);
  const [state, setState] = useState('making'); // making | wait | paid | expired | failed | mismatch
  const [left, setLeft] = useState(0);
  const [turn, setTurn] = useState(0);
  const cb = useRef({}); cb.current = { onPaid, onFail, onQr, onEnd };
  const ended = () => { if (cb.current.onEnd) cb.current.onEnd(); }; // no longer asked about here
  const before = useRef([]); // the QRs shown here so far: a customer may still pay one of them
  useEffect(() => {
    let on = true; let ref = ''; let beat = 0; let over = false; let asking = false;
    setState('making'); setQ(null);
    (async () => {
      let v;
      const early = before.current.length ? await askPaid(before.current) : null;
      if (early) { over = true; if (on) { setState('paid'); buzz(); setTimeout(() => cb.current.onPaid(early.ref), 1200); } return; }
      if (!on) return;
      try { v = await request('/api/desk/fonepay/start', { method: 'POST', body: { amount, purpose, billId: billNo || 'COUNTER' }, timeout: 12000 }); } catch (e) { if (on) cb.current.onFail(e.offline ? 'Fonepay is not answering.' : e.message); return; }
      ref = v.ref;
      before.current = [...before.current, { ref }].slice(-3);
      if (cb.current.onQr) cb.current.onQr(ref);
      if (!on) { post(url(ref)).catch(() => {}); return; }
      setQ(v); setState('wait'); setLeft(Date.parse(v.expiresAt) - Date.now());
      let n = 0;
      beat = setInterval(async () => {
        setLeft(Date.parse(v.expiresAt) - Date.now());
        n += 1;
        if (n % 2 || asking) return;
        asking = true;
        try {
          const p = await get(`/api/pay/fonepay/${encodeURIComponent(ref)}`);
          if (!on || over) return;
          if (p.status === 'paid') { over = true; clearInterval(beat); setState('paid'); buzz(); setTimeout(() => cb.current.onPaid(ref), 1200); } else if (['expired', 'failed', 'mismatch'].includes(p.status)) { over = true; clearInterval(beat); ended(); setState(p.status); }
        } catch (e) { /* asked again in two seconds */ } finally { asking = false; }
      }, 1000);
    })();
    // Left before it was paid: the server stops waiting for this QR.
    return () => { on = false; clearInterval(beat); if (!over) ended(); if (ref && !over) post(url(ref)).catch(() => {}); };
  }, [amount, purpose, billNo, turn]); // eslint-disable-line react-hooks/exhaustive-deps

  const bad = { expired: 'This QR has run out.', failed: 'The payment did not go through.', mismatch: 'Fonepay shows a different amount. Do not hand over the order yet: check it in Money, Fonepay.' }[state];
  // The owner may have looked at it in Money and said that it is right.
  const again = async () => { const p = await askPaid(before.current); if (p) onPaid(p.ref); else toast('Fonepay still shows a different amount.', 'bad'); };
  const px = bad ? size / 2 : size;
  if (state === 'paid') return <View style={{ alignItems: 'center', gap: S.md, paddingVertical: S.xxxl }} testID="fp-paid"><I.CircleCheck size={96} color={C.ok} strokeWidth={1.6} /><Txt t="hero" c="ok">{cash(amount)}</Txt><Txt t="head">Paid. Fonepay confirmed it.</Txt><Txt c="soft">Saving the bill…</Txt></View>;
  return (
    <View style={{ alignItems: 'center', gap: S.md }}>
      <Txt c="soft">Fonepay, the amount is already in the QR</Txt>
      <Txt t="hero">{cash(amount)}</Txt>
      {q ? <View style={{ backgroundColor: '#FFFFFF', padding: S.lg, borderRadius: R.lg, opacity: bad ? 0.25 : 1 }}><Image source={{ uri: imageUrl(q.qrPng) }} style={{ width: px, height: px }} accessibilityLabel={`Fonepay QR for ${cash(amount)}`} testID="fp-qr" /></View> : <Bone w={Math.min(size, 240)} h={Math.min(size, 240)} r={R.lg} />}
      {bad ? <Txt t="strong" c="bad" center accessibilityRole="alert">{bad}</Txt> : <Txt c="soft">{q ? `Waiting for the payment, ${clock(left)}` : 'Making the QR…'}</Txt>}
      {bad ? null : <Txt t="small" c="faint" center>The bill is saved by itself when Fonepay confirms the money.</Txt>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: S.sm }}>
        {bad && state !== 'mismatch' ? <Btn kind="main" title="Make a new QR" onPress={() => setTurn((t) => t + 1)} testID="fp-new" /> : null}
        {state === 'mismatch' ? <Btn kind="main" title="Open Fonepay payments" onPress={() => go('money', 'fonepay')} testID="fp-check" /> : null}
        {state === 'mismatch' ? <Btn title="Ask Fonepay again" onPress={again} testID="fp-again" /> : null}
        {onPrinted && state !== 'mismatch' ? <Btn title="Use the printed QR" onPress={onPrinted} testID="fp-printed" /> : null}
      </View>
    </View>
  );
}
