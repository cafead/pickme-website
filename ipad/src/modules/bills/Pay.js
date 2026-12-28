// Taking a payment: choose how, then cash with the change to give, the printed QR, or the Fonepay QR made for this amount
// (the server asks Fonepay itself; the bill closes only when Fonepay has confirmed the money).
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { BASE, get, post, request } from '../../core/api';
import { done as buzz } from '../../core/haptic';

import { useNav } from '../../nav/context';
import { ask, Btn, Chips, Field, Grid, Pic, Press, toast, Txt, Icons as I } from '../../ui';
import { isCash, isFonepay, printedQr, ways, rs } from './data';
import { cents } from './rows';
import { dropPaid, keepPaid, lookQrsOf, noteQrOf, usePaidIn } from './paidIn';

const iconOf = (m) => (isCash(m) ? I.Banknote : /card/i.test(m) ? I.CreditCard : I.QrCode);
// onPaid({ payment, received, fonepayRef }) saves it. It tells a fault itself, only with a fonepayRef it gives the fault back:
// that money is in already, so the panel stays on it until the bill is saved. keep: the name this payment is remembered under.
export default function Pay({ total, setup, content, purpose, billId = '', billRef = '', keep, doneText, onPaid }) {
  const C = useC();
  const [how, setHow] = useState('');
  const [got, setGot] = useState('');
  const [live, setLive] = useState(false); // the Fonepay QR with the amount is on the screen
  const [plain, setPlain] = useState(''); // why the printed QR is shown instead
  const amount = Number(String(got).replace(/,/g, '')) || 0;
  const short = isCash(how) && amount > 0 && amount < total;
  const change = amount > total ? cents(amount - total) : 0;
  const withAmount = isFonepay(how) && setup.fonepayQr === true && !plain;
  const qr = !withAmount && printedQr(how, content);
  const paidIn = usePaidIn(); const money = paidIn.rows[keep];
  // Was a QR that was shown for this bill before paid after all? Then the money is here already.
  useEffect(() => { if (!paidIn.ready) return undefined; lookQrsOf(keep); const t = setInterval(() => lookQrsOf(keep), 5000); return () => clearInterval(t); }, [paidIn.ready, keep]);
  if (!paidIn.ready) return null;
  const close = async () => {
    if (await lookQrsOf(keep)) { toast('The customer has paid with Fonepay already. No other money is needed.'); return; }
    if (!await onPaid({ payment: how, received: isCash(how) ? amount : 0 })) dropPaid(keep);
  };
  if (money) return <Saving keep={keep} money={money} onSave={() => onPaid({ payment: ways(setup, content).find(isFonepay) || 'Fonepay', received: 0, fonepayRef: money.ref })} onOther={() => setLive(false)} />;
  if (live) return <FonepayQr before={() => lookQrsOf(keep)} onQr={(ref) => noteQrOf(keep, { ref, amount: total, billRef })} total={total} purpose={purpose} billId={billId} onPaid={(ref) => keepPaid(keep, { ref, amount: total, billRef })} onBack={() => setLive(false)} onPrinted={(why) => { setPlain(why || 'Using the printed QR.'); setLive(false); }} />;
  return (
    <View style={{ gap: S.lg }}>
      <View style={{ gap: S.sm }}>
        <Txt t="small" c="soft" style={{ fontWeight: '600' }}>How does the customer pay?</Txt>
        <Grid even min={150} gap={S.sm}>
          {ways(setup, content).map((m) => { const on = m === how; const Icon = iconOf(m); return (
            <Press key={m} onPress={() => { setHow(m); setPlain(''); }} label={m} state={{ selected: on }} testID={`pay-${m}`} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 64, paddingHorizontal: S.lg, borderRadius: R.md, borderWidth: 1.5, borderColor: on ? C.gold : C.line, backgroundColor: on ? C.goldSoft : C.card }}>
              <Icon size={20} color={on ? C.goldText : C.soft} strokeWidth={1.9} /><Txt t="strong" c={on ? 'goldText' : 'ink'} style={{ flex: 1 }} numberOfLines={1}>{m}</Txt>{on ? <I.CircleCheck size={18} color={C.goldText} /> : null}
            </Press>); })}
        </Grid>
      </View>
      {isCash(how) ? (
        <View style={{ gap: S.md }}>
          <Field label="Money received (optional)" value={got} onChangeText={setGot} keyboardType="decimal-pad" placeholder={String(total)} error={short ? `That is ${rs(total - amount)} less than the bill.` : ''} testID="pay-received" />
          <Chips value={got} onChange={setGot} options={[[String(total), 'Exact'], ...[100, 500, 1000, 5000].filter((v) => v > total).slice(0, 3).map((v) => [String(v), rs(v)])]} />
          {change ? <View accessible style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.okSoft, borderRadius: R.md, padding: S.lg }}><Txt c="ok" t="strong">Change to give</Txt><Txt c="ok" t="figure">{rs(change)}</Txt></View> : null}
          <Txt t="small" c="faint">Cash goes in the drawer.</Txt>
        </View>
      ) : null}
      {qr ? (
        <View style={{ alignItems: 'center', gap: S.sm }}>
          {plain ? <Txt t="small" c="warn" center>{plain}</Txt> : null}
          <Pic uri={qr.qr} size={280} />
          <Txt t="strong" center>{[qr.name, qr.account].filter(Boolean).join(', ')}</Txt>
          <Txt t="small" c="soft" center style={{ maxWidth: 380 }}>The customer scans it and types {rs(total)}. Press the button when their phone shows that the payment went through.</Txt>
        </View>
      ) : null}
      {how && !isCash(how) && !qr && !withAmount ? <Txt t="small" c="soft">{plain ? `${plain} ` : ''}{isFonepay(how) || /esewa/i.test(how) ? `There is no ${how} QR picture on the website yet. Take the payment the usual way, then press the button.` : `${how} goes straight to the bank.`}</Txt> : null}
      {withAmount ? <Btn kind="main" icon={I.QrCode} title={`Show the QR for ${rs(total)}`} onPress={() => setLive(true)} testID="pay-qr" /> : null}
      {how && !withAmount ? <Btn kind="main" icon={I.Check} title={doneText} disabled={short} onPress={close} testID="pay-done" /> : null}
    </View>
  );
}

const clock = (until, now) => { const s = Math.max(0, Math.ceil((Date.parse(until) - now) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const FAULT = { mismatch: 'Fonepay shows a different amount. Do not hand over the order yet: check it in Money, Fonepay.', failed: 'The payment did not go through.', expired: 'This QR has run out.' };
function FonepayQr({ before, onQr, total, purpose, billId, onPaid, onBack, onPrinted }) {
  const C = useC();
  const [v, setV] = useState(null);
  const [now, setNow] = useState(Date.now());
  const { go } = useNav();
  const [turn, setTurn] = useState(0);
  const at = useRef({ ref: '', open: false });
  const calls = useRef({}); calls.current = { onPaid, onPrinted, before, onQr };
  useEffect(() => {
    let alive = true; let timer = 0; let n = 0; const me = at.current; me.open = false; setV(null);
    const drop = (ref) => post(`/api/desk/fonepay/${encodeURIComponent(ref)}/cancel`).catch(() => {});
    const look = async () => {
      let x; try { x = await get(`/api/pay/fonepay/${encodeURIComponent(me.ref)}`); } catch (e) { return; }
      if (!alive || !me.open || x.status === 'waiting') return;
      me.open = false; clearInterval(timer); setV((o) => ({ ...o, ...x }));
      if (x.status === 'paid') { buzz(); calls.current.onPaid(me.ref); }
    };
    (async () => {
      if (await calls.current.before() || !alive) return;
      let x; try { x = await request('/api/desk/fonepay/start', { method: 'POST', body: { amount: total, purpose, billId: billId || 'COUNTER' }, timeout: 12000 }); } catch (e) { if (alive) calls.current.onPrinted(e.offline ? 'Fonepay is not answering. Here is the printed QR.' : e.message); return; }
      if (!alive) { drop(x.ref); return; }
      me.ref = x.ref; me.open = true; calls.current.onQr(x.ref); setV(x);
      timer = setInterval(() => { setNow(Date.now()); n += 1; if (n % 2 === 0) look(); }, 1000);
    })();
    // Closing the QR tells the server; money that comes in anyway is still caught there and the owner is told.
    return () => { alive = false; clearInterval(timer); if (me.open) { me.open = false; drop(me.ref); } };
  }, [turn, total, purpose, billId]);
  const st = v && v.status;
  return (
    <View style={{ alignItems: 'center', gap: S.md }}>
      <Txt t="small" c="soft">Fonepay, the amount is already in the QR</Txt>
      {v ? <Pic uri={`${BASE}${v.qrPng}`} size={300} style={FAULT[st] ? { opacity: 0.15 } : null} /> : <View style={{ width: 240, height: 240, borderRadius: R.md, backgroundColor: C.sunk, alignItems: 'center', justifyContent: 'center' }}><Txt t="small" c="soft">Making the QR</Txt></View>}
      {FAULT[st] ? <Txt t="strong" c="bad" center accessibilityLiveRegion="polite" style={{ maxWidth: 380 }}>{FAULT[st]}</Txt> : v ? <Txt t="strong" style={{ fontVariant: ['tabular-nums'] }}>Waiting for the payment, {clock(v.expiresAt, now)} left</Txt> : null}
      {FAULT[st] ? null : <Txt t="small" c="soft" center style={{ maxWidth: 380 }}>The bill closes by itself when Fonepay confirms the money.</Txt>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, justifyContent: 'center' }}>
        {st === 'failed' || st === 'expired' ? <Btn kind="main" icon={I.RefreshCw} title="Make a new QR" onPress={() => setTurn(turn + 1)} /> : null}
        {st === 'mismatch' ? <Btn kind="main" title="Open Fonepay payments" onPress={() => go('money', 'fonepay')} /> : null}
        <Btn title="Choose another way" onPress={onBack} />
        {st === 'mismatch' ? null : <Btn kind="quiet" title="Use the printed QR" onPress={() => onPrinted('')} />}
      </View>
    </View>
  );
}

// The money is in: the bill is saved with it, again and again while the internet is away.
function Saving({ keep, money, onSave, onOther }) {
  const C = useC();
  const [fault, setFault] = useState(null);
  const [busy, setBusy] = useState(true);
  const call = useRef(onSave); call.current = onSave;
  const alive = useRef(true); const timer = useRef(0);
  const go = async () => {
    clearTimeout(timer.current); setBusy(true);
    const e = await call.current();
    if (!e) { dropPaid(keep); return; }
    if (!alive.current) return;
    setFault(e); setBusy(false);
    if (!e.status || e.status >= 500) timer.current = setTimeout(go, 5000); // a refusal does not change by asking again
  };
  // The tick is seen for a moment before the panel closes.
  useEffect(() => { alive.current = true; timer.current = setTimeout(go, 1200); return () => { alive.current = false; clearTimeout(timer.current); }; }, []);
  const other = async () => { if (await ask('Take the payment another way?', `Fonepay has already confirmed ${rs(money.amount)} for this bill. The customer would pay twice.`, 'Take it another way')) { dropPaid(keep); onOther(); } };
  return (
    <View style={{ alignItems: 'center', gap: S.sm, paddingVertical: S.xl }} accessibilityLiveRegion="polite" testID="paid-in">
      <I.CircleCheck size={64} color={C.ok} strokeWidth={1.6} />
      <Txt t="strong" c="ok">Paid. Fonepay has confirmed it.</Txt>
      {fault ? <>
        <Txt t="strong" c="warn" center>The money is in, the bill is not saved yet.</Txt>
        <Txt t="small" c="soft" center style={{ maxWidth: 380 }}>{fault.message} {fault.status && fault.status < 500 ? '' : 'The iPad tries again by itself. The customer does not pay again.'}</Txt>
        <Btn kind="main" icon={I.RefreshCw} title="Save it again" busy={busy} onPress={go} testID="save-again" />
        {fault.status && fault.status < 500 ? <Btn kind="quiet" title="Take the payment another way" onPress={other} /> : null}
      </> : <Txt t="small" c="soft">Saving the bill</Txt>}
    </View>
  );
}
