// One bill: the receipt, what can be done with it, and what happened to it. Used beside the list on a wide screen and as a
// page of its own (BillPage.js).
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { whatsapp } from '../../core/out';
import { choosePhoto } from '../../core/photo';
import { dayName, dayOf, time, today } from '../../core/format';
import { useNav } from '../../nav/context';
import { act, Btn, Chips, Columns, Field, Load, Pic, Pill, Row, Section, Sheet, toast, Txt, Icons as I } from '../../ui';
import Paper from './Paper';
import { Settle } from './Settle';
import { billRows, cafeOf, rowsText } from './rows';
import { asData } from './logo';
import { pdfRows, printRows } from './print';
import { again, isCash, payAt, person, placeOf, usePaper, rs } from './data';
import { useLive } from '../../core/live';

const CASH = '/api/desk/cash';

export const StatePill = ({ b, style = { alignSelf: 'center' } }) => <Pill style={style} {...(b.cancelled ? { tone: 'bad', text: 'Cancelled' } : b.unpaid ? { tone: 'warn', text: 'Not paid' } : { tone: 'ok', text: b.payment })} />;

export default function BillView({ bill, onOpen, side = false }) {
  const paper = usePaper();
  return <Load of={{ ...paper.setup, error: paper.setup.error || paper.web.error, data: paper.ready ? true : null }} rows={6}>{() => <View key={bill.id}><Shown b={bill} setup={paper.setup.data} content={paper.web.data} onOpen={onOpen} side={side} /></View>}</Load>;
}
function Shown({ b, setup, content, onOpen, side }) {
  const { go, width } = useNav();
  const stack = side || width < 740; // one under the other: what can be done comes first
  const [sheet, setSheet] = useState('');
  const [photo, setPhoto] = useState('');
  // A photo of the guests under a dine-in bill of today. It stays on this iPad and is gone when the bill is closed.
  const photoOk = setup.guestPhoto !== false && b.table && !b.cancelled && !b.unpaid && dayOf(b.at) === today();
  const rows = billRows(b, setup, content, { copy: true, photo: Boolean(photo) });
  const seen = billRows(b, setup, content, { photo: Boolean(photo) });
  const more = async () => ({ title: b.no, photo: photo ? await asData(photo) : '' });
  const take = (camera) => act(async () => { const p = await choosePhoto({ camera, side: 900 }); if (p) setPhoto(p.uri); return true; });
  const send = () => { const p = String(b.customer.phone || '').replace(/\D/g, ''); if (p.length >= 10) act(() => whatsapp(p, rowsText(billRows(b, setup, content), cafeOf(content).name)).then(() => true)); else setSheet('phone'); };
  const actions = (
    <View style={{ gap: S.sm }}>
      {b.unpaid && !b.cancelled ? <Btn kind="main" icon={I.Banknote} title={`Take ${rs(b.total)}`} onPress={() => setSheet('pay')} testID="bill-pay" /> : null}
      <View style={{ flexDirection: 'row', gap: S.sm }}>
        <Btn kind={b.unpaid && !b.cancelled ? 'plain' : 'main'} title="Print" onPress={() => act(async () => { await printRows(rows, setup, await more()); return true; })} style={{ flex: 1, paddingHorizontal: S.sm }} testID="bill-print" />
        <Btn title="PDF" label="Share as a PDF" onPress={() => act(async () => { await pdfRows(seen, setup, `Pick Me Cafe ${b.no}`, await more()); return true; })} style={{ flex: 1, paddingHorizontal: S.sm }} testID="bill-pdf" />
        <Btn title="WhatsApp" onPress={send} style={{ flex: 1, paddingHorizontal: S.sm }} testID="bill-whatsapp" />
      </View>
      {side ? null : <Txt t="small" c="faint">Print uses a printer the iPad can find (AirPrint). The receipt printer at the counter prints from the staff phones.</Txt>}
      {photoOk ? (photo
        ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}><Pic uri={photo} size={44} /><Txt t="small" c="soft" style={{ flex: 1 }}>This photo prints under the bill.</Txt><Btn small kind="quiet" title="Take it off" onPress={() => setPhoto('')} /></View>
        : <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}><Txt t="small" c="soft" style={{ flex: 1 }}>Guest photo</Txt><Btn small kind="quiet" icon={I.Camera} title="Camera" label="Take a guest photo" onPress={() => take(true)} /><Btn small kind="quiet" icon={I.Image} title="Photos" label="Choose a guest photo" onPress={() => take(false)} /></View>) : null}
    </View>
  );
  const story = <Section title="What happened"><History b={b} onOpen={onOpen} onOrder={b.orderId ? () => go('orders', 'order', { id: b.orderId }) : null} />{b.cancelled ? null : <Btn kind="bad" icon={I.CircleX} title="Cancel this bill" onPress={() => setSheet('cancel')} style={{ alignSelf: 'flex-start' }} testID="bill-cancel" />}</Section>;
  const receipt = <Paper rows={seen} setup={setup} photo={photo} />;
  return (
    <View>
      {stack ? <View style={{ gap: S.lg }}>{actions}{receipt}{story}</View> : <Columns at={600} share={1.15} left={receipt} right={<><Section>{actions}</Section>{story}</>} />}
      <Settle bill={sheet === 'pay' ? b : null} onClose={() => setSheet('')} />
      <Cancel b={b} open={sheet === 'cancel'} onClose={() => setSheet('')} />
      <Phone open={sheet === 'phone'} onClose={() => setSheet('')} onSend={(p) => { setSheet(''); act(() => whatsapp(p, rowsText(billRows(b, setup, content), cafeOf(content).name)).then(() => true)); }} />
    </View>
  );
}

const at = (iso) => `${dayName(dayOf(iso))}, ${time(iso)}`;
function History({ b, onOpen, onOrder }) {
  const p = b.points || {}; const d = b.discount || {}; const f = b.fonepay; const list = [];
  list.push([I.Receipt, `Made by ${b.byName || person(b.by)}`, `${at(b.at)}, ${placeOf(b)}`]);
  if (b.replaces) list.push([I.Copy, 'Made new because the order changed', 'Open the bill it replaced', () => onOpen(b.replaces)]);
  if (onOrder) list.push([I.Globe, `Online order ${b.orderId}`, 'Open the order', onOrder]);
  if (d.amount) list.push([/wheel/i.test(d.reason || '') ? I.Sparkles : I.Percent, `Discount ${rs(d.amount)}${d.kind === 'percent' ? ` (${d.value}%)` : ''}`, d.reason || 'No reason was written']);
  if (p.used) list.push([I.Gift, `${p.used} Pick Me points used`, `${rs(p.value)} less to pay${p.phone ? `, ${p.phone}` : ''}`]);
  if (p.earned) list.push([I.Gift, `${p.earned} Pick Me points earned`, p.phone || '']);
  if (b.unpaid && !b.cancelled) list.push([I.Clock, 'Not paid yet', `${rs(b.total)}, ${payAt(b)}`]);
  else if (!b.unpaid) list.push([I.Banknote, `Paid with ${b.payment}`, b.paidAt ? `${at(b.paidAt)}${b.paidVia === 'rider' ? `, taken by ${person(b.paidBy)}` : b.paidVia === 'online' ? ', paid online' : b.paidBy ? `, taken by ${person(b.paidBy)}` : ''}` : 'When the bill was made']);
  if (f) list.push([I.ShieldCheck, f.checked === false ? 'Fonepay marked as paid by hand' : 'Fonepay has confirmed the money', [f.trace && `Trace ${f.trace}`, f.ref].filter(Boolean).join(', ')]);
  if (b.cancelled) list.push([I.CircleX, `Cancelled by ${person(b.cancelled.by)}`, `${at(b.cancelled.at)}. ${b.cancelled.reason}${b.cancelled.back && b.cancelled.back.how !== 'no' ? `. ${rs(b.cancelled.back.amount)} given back ${b.cancelled.back.how === 'cash' ? 'in cash' : 'online'}` : ''}`]);
  if (b.cancelled && b.cancelled.replacedBy) list.push([I.Copy, `Replaced by ${b.cancelled.replacedBy}`, 'Open the new bill', () => onOpen(b.cancelled.replacedBy)]);
  return <View>{list.map(([Icon, title, sub, press], i) => <Row key={title} icon={Icon} tone={Icon === I.CircleX ? 'bad' : undefined} title={title} sub={sub} lines={4} onPress={press} last={i === list.length - 1} />)}</View>;
}

const WHY = ['Made by mistake', 'Wrong items', 'The customer left', 'Made twice'];
const BACK = [['cash', 'Yes, in cash'], ['online', 'Yes, online'], ['no', 'No']];
function Cancel({ b, open, onClose }) {
  const [why, setWhy] = useState(''); const [back, setBack] = useState('');
  const [busy, setBusy] = useState(false);
  const till = useLive(open ? CASH : null, 30).data; const drawer = till && till.open;
  // Cash that lies in the drawer that is open now simply comes off again; every other paid bill needs the answer.
  const points = Boolean(b.asPoints); // its order was cancelled and the money became points: nothing can go back a second time
  const plain = b.unpaid || points || (!b.orderId && isCash(b.payment) && drawer && (b.paidAt || b.at) >= drawer.openedAt);
  const save = async () => { setBusy(true); try { await post(`/api/admin/bills/${encodeURIComponent(b.id)}/cancel`, { reason: why.trim(), ...(points ? { back: 'no' } : plain ? {} : { back }) }); toast(`Bill ${b.no} is cancelled.`); again(b.id, b.no); onClose(); } catch (e) { toast(e.message, 'bad'); } setBusy(false); };
  const then = plain || !back ? '' : back === 'no' ? (b.orderId ? 'Only this bill goes. The order stays paid and can get a new bill.' : 'Nothing comes off the drawer.') : `${back === 'cash' ? `${rs(b.total)} comes off the cash that should be in the drawer.` : `${rs(b.total)} comes off the money paid online.`}${b.orderId ? ' The order is not paid any more, and can get a new bill.' : ''}`;
  return (
    <Sheet open={open} onClose={onClose} title={`Cancel bill ${b.no}`}>
      <Txt c="soft">{`The bill stays in the list as cancelled${b.orderId && !b.unpaid ? '' : ` and its ${rs(b.total)} no longer counts`}. This cannot be taken back.`}{b.points && b.points.used ? ' The points used go back to the customer.' : ''}{b.orderId && b.unpaid ? ' The online order can then get a new bill.' : ''}{b.unpaid && !b.orderId ? ' Counted stock goes back.' : ' Counted stock does not go back.'}</Txt>
      <Chips options={WHY} value={why} onChange={setWhy} />
      <Field label="Why is it cancelled?" value={why} onChangeText={setWhy} maxLength={120} placeholder="The staff see this reason" testID="cancel-why" />
      {points ? <Txt c="soft">The order was cancelled and its {rs(b.total)} was kept as Pick Me points. The customer keeps the points, and nothing comes off the drawer.</Txt> : null}
      {plain ? null : <View style={{ gap: S.sm }}><Txt t="strong">Did the customer get {rs(b.total)} back?</Txt><Chips options={BACK} value={back} onChange={setBack} />{then ? <Txt t="small" c="soft">{then}</Txt> : null}</View>}
      <Btn kind="bad" icon={I.CircleX} title="Cancel the bill" disabled={!why.trim() || (!plain && !back)} busy={busy} onPress={save} testID="cancel-yes" />
    </Sheet>
  );
}
function Phone({ open, onClose, onSend }) {
  const [v, setV] = useState('');
  const good = v.replace(/\D/g, '').length >= 10;
  return (
    <Sheet open={open} onClose={onClose} title="Send the bill by WhatsApp">
      <Field label="The customer's WhatsApp number" value={v} onChangeText={setV} keyboardType="phone-pad" placeholder="98XXXXXXXX" hint="The number is only used for this message." testID="wa-phone" />
      <Btn kind="main" icon={I.Send} title="Open WhatsApp" disabled={!good} onPress={() => onSend(v)} />
    </Sheet>
  );
}
