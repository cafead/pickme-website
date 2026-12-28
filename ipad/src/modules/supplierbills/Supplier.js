// The shops the cafe buys from: what was bought, what is owed, and their phone.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { patch, post } from '../../core/api';
import { call, whatsapp } from '../../core/out';
import { plural } from '../../core/format';
import { useNav } from '../../nav/context';
import { act, ask, Bars, Btn, Empty, Field, Load, Row, Screen, Section, Sheet, toast, Txt, Icons as I } from '../../ui';
import { day, P, refreshAll, rp } from './data';
import { BillRow, Move, Trend } from './bits';

export function Suppliers({ push }) {
  const C = useC();
  const { width } = useNav(); const side = width >= 880; const live = useLive(`${P}/suppliers`, 60); const [id, setId] = useState('');
  const rows = (live.data && live.data.rows) || []; const shown = side ? id || (rows[0] || {}).id : '';
  const left = (
    <Section title="Suppliers" note="Bought in the last year">
      <Load of={live} empty={(d) => (d.rows.length ? null : <Empty icon={I.Truck} title="No suppliers yet" text="A shop is added by itself with its first bill." />)}>
        {(d) => <View>{d.rows.map((s, i) => <Row key={s.id} icon={I.Truck} title={s.name} sub={[plural(s.count, 'bill'), s.owed ? `${rp(s.owed)} to pay` : '', s.last ? `last on ${day(s.last)}` : ''].filter(Boolean).join(' · ')} value={rp(s.year)} onPress={() => (side ? setId(s.id) : push('supplier', { id: s.id }))} last={i === d.rows.length - 1 || s.id === shown} style={[{ marginHorizontal: -S.sm, paddingHorizontal: S.sm }, s.id === shown && { backgroundColor: C.goldSoft, borderRadius: R.md }]} testID={`supplier-${s.name}`} />)}</View>}
      </Load>
    </Section>
  );
  return side && rows.length ? <View style={{ flexDirection: 'row', gap: S.lg, alignItems: 'flex-start' }}><View style={{ flex: 1 }}>{left}</View><View style={{ flex: 1.15, gap: S.lg }}><Detail id={shown} push={push} onGone={setId} /></View></View> : left;
}
export function SupplierPage({ params, push, back }) {
  const live = useLive(`${P}/supplier/${params.id}`, 60);
  return <Screen title={live.data ? live.data.name : 'Supplier'} back={back} live={live}><Detail id={params.id} push={push} onGone={back} plain /></Screen>;
}

function Detail({ id, push, onGone, plain }) {
  const live = useLive(id ? `${P}/supplier/${id}` : null, 60); const [edit, setEdit] = useState(false);
  return (
    <Load of={live}>
      {(s) => (
        <>
          <Section title={plain ? 'Bought here' : s.name} note={[s.phone, s.pan ? `PAN ${s.pan}` : ''].filter(Boolean).join(' · ') || 'No phone number yet'} action="Change" onAction={() => setEdit(true)}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.xl }}><Fig name="In all" value={rp(s.all)} /><Fig name="To pay" value={rp(s.owed)} c={s.owed ? 'warn' : 'ink'} /></View>
            {s.phone ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Btn small icon={I.Phone} title="Call" onPress={() => call(s.phone).catch((e) => toast(e.message, 'bad'))} /><Btn small icon={I.MessageCircle} title="WhatsApp" onPress={() => whatsapp(s.phone).catch((e) => toast(e.message, 'bad'))} /></View> : null}
            {s.note ? <Txt t="small" c="soft">{s.note}</Txt> : null}
            <Bars height={130} format={rp} name="Bought month by month" rows={s.months.map((m) => ({ key: m.id, value: m.total, label: m.name.slice(0, 3), name: m.name, what: 'Bought' }))} />
          </Section>
          {s.things.length ? <Section title="Things bought here">{<View>{s.things.map((t, i) => <Row key={t.key} title={t.name} sub={`${rp(t.price)} for one ${t.unit}`} right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>{t.rising ? <Move pct={t.move.pct} /> : null}<Trend prices={t.prices} w={56} /></View>} onPress={() => push('thing', { key: t.key, name: t.name })} last={i === s.things.length - 1} />)}</View>}</Section> : null}
          <Section title="Bills">{s.bills.length ? <View>{s.bills.map((b, i) => <BillRow key={b.id} b={b} by="day" onPress={() => push('bill', { id: b.id })} last={i === s.bills.length - 1} />)}</View> : <Empty icon={I.Receipt} title="No bills" />}</Section>
          <Edit s={s} open={edit} onClose={() => setEdit(false)} onGone={onGone} reload={live.reload} />
        </>
      )}
    </Load>
  );
}
const Fig = ({ name, value, c = 'ink' }) => <View><Txt t="small" c="faint">{name}</Txt><Txt t="figure" c={c}>{value}</Txt></View>;

function Edit({ s, open, onClose, ...rest }) { return <Sheet open={open} title="The supplier" onClose={onClose}><EditForm s={s} onClose={onClose} {...rest} /></Sheet>; }
function EditForm({ s, onClose, onGone, reload }) {
  const [f, setF] = useState({ name: s.name, phone: s.phone || '', pan: s.pan || '', note: s.note || '' }); const [err, setErr] = useState(''); const [joining, setJoining] = useState(false);
  const others = useLive(joining ? `${P}/suppliers` : null, 0); const set = (k) => (v) => { setF({ ...f, [k]: v }); setErr(''); };
  const save = async () => { try { await patch(`${P}/supplier/${s.id}`, f); toast('Saved'); refreshAll(); reload(); onClose(); } catch (e) { if (e.code === 'twin') setJoining(true); setErr(e.message); } };
  const join = async (o) => { if (!(await ask(`Join ${s.name} into ${o.name}?`, 'Their bills and prices become one. This cannot be taken apart again.', 'Join them', { bad: false }))) return; if (await act(() => post(`${P}/supplier/${s.id}/join`, { into: o.id }), `Joined into ${o.name}`)) { onClose(); refreshAll(); onGone(o.id); } };
  return (
    <>
      <Field label="Name" value={f.name} onChangeText={set('name')} error={err} />
      <Field label="Phone" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" />
      <Field label="PAN or VAT number" value={f.pan} onChangeText={set('pan')} keyboardType="number-pad" hint="With it, the shop is known again even when its name is written in another way." />
      <Field label="Note" value={f.note} onChangeText={set('note')} multiline />
      <Btn kind="main" title="Save the supplier" onPress={save} testID="supplier-save" />
      <Section title="The same shop twice in the list?" note={joining ? `All bills of ${s.name} go to the one you choose` : 'For example once in Nepali and once in English'} action={joining ? undefined : 'Join them'} onAction={() => setJoining(true)}>
        {joining ? <Load of={others}>{(d) => { const list = d.rows.filter((o) => o.id !== s.id); return list.length ? <View>{list.map((o, i) => <Row key={o.id} title={o.name} sub={plural(o.count, 'bill')} last={i === list.length - 1} right={<Btn small title="Join into this" onPress={() => join(o)} />} />)}</View> : <Txt t="small" c="soft">There is no other supplier in the list.</Txt>; }}</Load> : null}
      </Section>
    </>
  );
}
