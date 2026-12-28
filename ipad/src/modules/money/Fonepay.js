// Fonepay: is it connected, what is switched on, the cafe's own QR, and every payment made through it.
import React, { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { S, R } from '../../core/theme';
import { get, imageUrl, post, put } from '../../core/api';
import { refresh, useLive } from '../../core/live';
import { saveContent, useContent } from '../../core/content';
import { choosePhoto, sendPhoto } from '../../core/photo';
import { shareText } from '../../core/out';
import { useSession } from '../../core/session';
import { useNav } from '../../nav/context';
import { adLabel, dayName, dayOf, time } from '../../core/format';
import { act, ask, Btn, Chips, Columns, Empty, Field, Load, Notice, Pill, Row, Screen, Section, Sheet, Toggle, Txt, Icons as I } from '../../ui';
import { NUM, PAYS, exact, payLook, payState, payWhat } from './data';
import PaySheet from './Pay';

const SETUP = '/api/desk/bill-setup', READY = '/api/pay/fonepay/available', KEY = '/api/admin/fonepay-key';
const KINDS = [['all', 'All'], ['look', 'To look at'], ['paid', 'Paid'], ['waiting', 'Waiting'], ['not', 'Not paid']];
const inKind = { all: () => true, look: payLook, paid: (p) => p.status === 'paid', waiting: (p) => p.status === 'waiting', not: (p) => ['expired', 'cancelled', 'failed'].includes(p.status) };

function Payments({ live, onOpen }) {
  const [kind, setKind] = useState('all'); const [more, setMore] = useState(30);
  return (
    <Section title="Payments" note="A payment is paid only when Fonepay itself says so">
      <Chips options={KINDS} value={kind} onChange={(k) => { setKind(k); setMore(30); }} />
      <Load of={live} rows={5}>{(d) => {
        const rows = d.rows.filter(inKind[kind]);
        if (!rows.length) return <Empty icon={I.QrCode} title={d.rows.length ? 'No payment of this kind' : 'No payment yet'} text={d.rows.length ? undefined : 'When a guest pays with a QR made for the exact amount, it shows here.'} />;
        return (
          <View>
            {rows.slice(0, more).map((p, i, a) => { const [word, tone] = payState(p); return (
              <Row key={p.ref} title={payWhat(p)} sub={`${dayName(dayOf(p.createdAt))}, ${time(p.createdAt)}`} last={i === a.length - 1} onPress={() => onOpen(p.ref)} testID="pay-row"
                right={<View style={{ alignItems: 'flex-end', gap: S.xxs }}><Txt t="strong" style={NUM}>{exact(p.amount)}</Txt><Pill text={payLook(p) && p.status === 'paid' ? 'No bill has it' : word} tone={payLook(p) ? 'bad' : tone} style={{ alignSelf: 'flex-end' }} /></View>} />); })}
            {rows.length > more ? <Btn kind="quiet" title={`Show more (${rows.length - more})`} onPress={() => setMore(more + 50)} /> : null}
          </View>);
      }}</Load>
    </Section>
  );
}
function Connection({ ready }) {
  const key = useLive(KEY, 600);
  const [test, setTest] = useState(null); const [open, setOpen] = useState(false);
  const run = async () => { const r = await act(() => get('/api/admin/fonepay/test')); if (r) setTest(r); };
  const make = async () => { if (await ask('Make the key?', 'It is made once. Then its public part goes to the bank.', 'Make the key', { bad: false, no: 'Not now' }) && await act(() => post(KEY, {}), 'The key is made')) refresh(KEY); };
  const pem = key.data && key.data.publicKeyPem;
  return (
    <Section title={ready.data && !ready.data.setUp ? 'Connection details' : 'Connection'}>
      <Load of={ready} rows={1}>{(d) => (
        <View style={{ gap: S.md }}>
          <Pill tone={d.setUp ? 'ok' : 'warn'} icon={d.setUp ? I.Check : I.Clock} text={d.setUp ? 'Account details are in place' : 'Not connected yet'} />
          {d.setUp ? null : <Txt t="small" c="soft">The cafe's server has no Fonepay account details yet. They are typed in on the server itself, never on the iPad. Until then guests pay with the printed QR.</Txt>}
          {test ? <Txt t="small" c={test.ok ? 'ok' : 'bad'}>{test.ok ? `It works. Fonepay answered and listed ${test.banks} bank apps.` : test.error || 'Fonepay did not answer.'}</Txt> : null}
          {test && test.ok && (test.names || []).length ? <Txt t="small" c="faint">{test.names.join(', ')}</Txt> : null}
          <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}>
            {d.setUp ? <Btn icon={I.RefreshCw} title="Test the connection" onPress={run} testID="fp-test" /> : null}
            {key.data ? pem ? <Btn icon={I.Key} title="Key for the bank" onPress={() => setOpen(true)} testID="fp-key" /> : <Btn icon={I.Key} title="Make the key" onPress={make} testID="fp-make" /> : null}
          </View>
        </View>)}</Load>
      <Sheet open={open} onClose={() => setOpen(false)} title="Key for the bank">
        <Txt c="soft">This is the public part: it may be sent to the bank. The secret part never leaves the server. Made on {key.data && key.data.createdAt ? adLabel(dayOf(key.data.createdAt)) : ''}.</Txt>
        <Field multiline editable={false} value={pem || ''} accessibilityLabel="Public key" style={{ minHeight: 210 }} numberOfLines={10} />
        <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}><Btn kind="main" icon={I.Copy} title="Copy it" onPress={() => act(() => Clipboard.setStringAsync(pem), 'Copied')} /><Btn icon={I.Share} title="Share it" onPress={() => act(() => shareText(pem))} /></View>
      </Sheet>
    </Section>
  );
}
const ASK = {
  shopOn: ['Guests can pay on the website and app?', 'They get a QR for the exact amount, and the order comes once it is paid.', 'Switch it on'],
  shopOff: ['Stop paying on the website and app?', 'Guests can still order and pay later. You alone still see it, to try it.', 'Switch it off'],
  counterOn: ['Make a QR for each bill?', 'The counter shows a QR with the bill\'s amount, and the bill saves itself when it is paid.', 'Switch it on'],
  counterOff: ['Go back to the printed QR?', 'Staff then look at the guest\'s phone to see that it is paid.', 'Switch it off'],
  fonepayOff: ['Stop taking Fonepay?', 'It goes away from checkout, billing and the rider\'s app, everywhere at once.', 'Stop taking it'],
  esewaOn: ['Take eSewa?', 'It shows at checkout, in billing and in the rider\'s app, with the eSewa QR below.', 'Take eSewa'],
  esewaOff: ['Stop taking eSewa?', 'It goes away from checkout, billing and the rider\'s app, everywhere at once.', 'Stop taking it'],
};
const sure = (k) => { const q = ASK[k]; return q ? ask(q[0], q[1], q[2], { bad: /Off$/.test(k), no: 'Leave it' }) : Promise.resolve(true); };
function Switches() {
  const web = useContent(120); const setup = useLive(SETUP, 120); const ready = useLive(READY, 600).data;
  const [now, setNow] = useState({}); // the switch moves at once and goes back when it could not be saved
  const turn = async (name, on, run) => {
    if (!(await sure(`${name}${on ? 'On' : 'Off'}`))) return;
    setNow((o) => ({ ...o, [name]: on }));
    const r = await act(run, on ? 'Switched on' : 'Switched off');
    if (r) refresh(SETUP, READY);
    setNow((o) => { const n = { ...o }; delete n[name]; return n; });
  };
  const content = (edit, note) => () => saveContent(edit, note);
  const on = (name, v) => (now[name] === undefined ? v : now[name]);
  return (
    <Section title="Switches">
      <Load of={web} rows={4}>{(c) => (
        <View>
          <Toggle title="Take Fonepay" note="At checkout, in billing and at the door" value={on('fonepay', c.payment.fonepay && c.payment.fonepay.enabled !== false)} onChange={(v) => turn('fonepay', v, content((x) => { x.payment.fonepay.enabled = v; }, 'Fonepay'))} />
          <Toggle title="Guests pay on the website and app" note={ready && !ready.setUp ? 'Works once Fonepay is connected' : 'A QR for the exact amount, checked by Fonepay'} value={on('shop', c.features && c.features.fonepayCheckout)} onChange={(v) => turn('shop', v, content((x) => { x.features.fonepayCheckout = v; }, 'Fonepay checkout'))} />
          <Toggle title="A QR for each bill at the counter" note={ready && !ready.setUp ? 'Works once Fonepay is connected' : 'The bill saves itself when it is paid'} value={on('counter', setup.data && setup.data.fonepayQr)} disabled={!setup.data} onChange={(v) => turn('counter', v, () => put('/api/admin/bill-setup', { fonepayQr: v }))} />
          <Toggle title="Take eSewa" note="Beside Fonepay, in the same places" value={on('esewa', c.payment.esewa && c.payment.esewa.enabled !== false)} onChange={(v) => turn('esewa', v, content((x) => { x.payment.esewa.enabled = v; }, 'eSewa'))} last />
        </View>)}</Load>
    </Section>
  );
}
// The printed QR (one for every amount): guests see it at checkout, staff at the counter, the rider at the door.
function CafeQr({ name, field }) {
  const web = useContent(120); const p = web.data && web.data.payment && web.data.payment[field];
  const [big, setBig] = useState(false); const [account, setAccount] = useState(null);
  const change = async () => {
    const photo = await act(async () => (await choosePhoto({ side: 2000, quality: 0.95 })) || { none: true });
    if (!photo || photo.none) return;
    if (!(await ask(`Use this as the ${name} QR?`, 'Guests pay to the account in this picture. Check it with your own phone before you change it.', 'Use it', { no: 'Keep the old one' }))) return;
    await act(async () => { const { url } = await sendPhoto(photo); await saveContent((c) => { c.payment[field].qr = url; }, `${name} QR`); }, 'The new QR is in use');
  };
  const saveName = async () => { if (await act(() => saveContent((c) => { c.payment[field].account = account.trim(); }, `${name} name`), 'Saved')) setAccount(null); };
  return (
    <Section title={`The cafe's ${name} QR`} note="One QR for every amount. The guest types the rupees.">
      <Load of={web} rows={2}>{() => (
        <View style={{ gap: S.md }}>
          {p && p.qr ? <View style={{ backgroundColor: '#FFFFFF', borderRadius: R.md, padding: S.md, alignSelf: 'center' }}><Image source={{ uri: imageUrl(p.qr, 640) }} style={{ width: 200, height: 220 }} resizeMode="contain" accessibilityLabel={`${name} QR of the cafe`} /></View> : <Empty icon={I.QrCode} title="No QR picture yet" text="Add the picture the bank gave you." style={{ paddingVertical: S.md }} />}
          <Field label="Name shown under the QR" value={account === null ? (p && p.account) || '' : account} onChangeText={setAccount} maxLength={80} right={account !== null && account !== ((p && p.account) || '') ? <Btn small kind="quiet" title="Save" onPress={saveName} /> : null} />
          <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}>{p && p.qr ? <Btn icon={I.ScanLine} title="Show it large" onPress={() => setBig(true)} testID="qr-large" /> : null}<Btn icon={I.Image} title={p && p.qr ? 'Change' : 'Add the picture'} onPress={change} /></View>
        </View>)}</Load>
      <Sheet open={big} onClose={() => setBig(false)} title={`Pay with ${name}`} scroll={false}>
        <View style={{ flex: 1, backgroundColor: '#FFFFFF', padding: S.xl }}><Image source={{ uri: p ? imageUrl(p.qr, 1600) : '' }} style={{ flex: 1 }} resizeMode="contain" accessibilityLabel={`${name} QR of the cafe`} /></View>
      </Sheet>
    </Section>
  );
}
export default function Fonepay({ params = {}, back }) {
  const { second } = useSession(); // the second owner is the one who can connect it
  const live = useLive(PAYS, 20); const web = useContent(120).data; const { go } = useNav();
  const [ref, setRef] = useState(params.ref || '');
  useEffect(() => { if (params.ref) setRef(params.ref); }, [params.ref, params.at]);
  const pay = (live.data && live.data.rows.find((p) => p.ref === ref)) || null;
  const esewa = web && web.payment && web.payment.esewa && web.payment.esewa.enabled !== false;
  const ready = useLive(READY, 600); const off = Boolean(ready.data && !ready.data.setUp); const [details, setDetails] = useState(false);
  return (
    <Screen title="Fonepay" note="Money that goes straight to your bank account" back={back} live={live} testID="fonepay">
      {off ? <Notice title="Fonepay with the exact amount is not connected yet" text={`${second ? 'The bank has to connect it first, and its details go on Railway.' : 'Dipendra has to connect it with the bank.'} Until then guests pay with the printed QR.`} /> : null}
      <Columns share={1.3} left={<><Payments live={live} onOpen={setRef} /><CafeQr name="Fonepay" field="fonepay" />{esewa ? <CafeQr name="eSewa" field="esewa" /> : null}</>} right={<>{off ? null : <Connection ready={ready} />}<Switches /></>} />
      {off ? details ? <Connection ready={ready} /> : <Btn kind="quiet" title={second ? 'Connection details' : 'For Dipendra: connection details'} onPress={() => setDetails(true)} style={{ alignSelf: 'flex-start' }} testID="fp-details" /> : null}
      <PaySheet pay={pay} onClose={() => setRef('')} onOrder={(id) => go('orders', 'order', { id })} />
    </Screen>
  );
}
