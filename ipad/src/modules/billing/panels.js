// The small panels of a bill: one line, the customer, the discount, one item, a new item, moving to a table.
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { del, post, upload } from '../../core/api';
import { refresh } from '../../core/live';
import { blobOf, choosePhoto } from '../../core/photo';
import { plural } from '../../core/format';
import { Btn, Chips, Field, Grid, Icons as I, Pic, Seg, Sheet, Toggle, Txt, act, toast } from '../../ui';
import { addOne, badPan, badPhone, cash, cents, discountFault, getTerms, phoneRide, pointsFault, pointsOf, totals } from './rules';
import { lineParts, withExtras } from './shelf';
import { bill, change, comesTo, useBill } from './store';
import { OFTEN, SETUP } from './actions';

/* ---------- one line: extras, note, remove ---------- */
export function LineSheet({ at, shop, onClose }) {
  const { bill: b } = useBill();
  const l = at === null ? null : b.lines[at];
  return <Sheet open={l} onClose={onClose} title={l ? 'Note and extras' : ''} >{l ? <LineForm key={at} l={l} at={at} shop={shop} onClose={onClose} /> : null}</Sheet>;
}
function LineForm({ l, at, shop, onClose }) {
  const parts = lineParts(shop.content, shop.all, l);
  const [ids, setIds] = useState(parts.chosen);
  const [note, setNote] = useState(l.note || '');
  const next = withExtras(l, parts, ids, note);
  const save = () => { change((b) => ({ lines: b.lines.map((v, i) => (i === at ? next : v)) })); onClose(); };
  return (
    <>
      <View><Txt t="head">{parts.base.name}{l.label ? `, ${l.label}` : ''}</Txt><Txt c="soft">{cash(next.price)} each{l.qty > 1 ? `, ${l.qty} on the bill` : ''}</Txt></View>
      {parts.options.length ? <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>Extras</Txt><Chips many value={ids} onChange={setIds} options={parts.options.map((o) => [o.id, Number(o.price) ? `${o.name} + ${cash(o.price)}` : o.name])} /></View> : null}
      <Field label="Note for this item" value={note} onChangeText={setNote} maxLength={80} placeholder="Less ice, no onion" returnKeyType="done" onSubmitEditing={save} testID="line-note" />
      <Btn kind="main" title="Done" onPress={save} testID="line-save" />
      <Btn kind="bad" icon={I.Trash2} title="Take it off the bill" onPress={() => { change((b) => ({ lines: b.lines.filter((_, i) => i !== at) })); onClose(); }} testID="line-remove" />
    </>
  );
}

/* ---------- the customer: points, name, PAN, a note on the bill ---------- */
export function CustomerSheet({ open, shop, onClose }) {
  const { bill: b, points } = useBill();
  const ride = phoneRide(b); // its points and its bill belong to the online order it becomes
  const on = !ride && ((shop.content && shop.content.features) || {}).points !== false;
  const { rate, least } = getTerms();
  const t = totals({ ...b, usePoints: '' });
  const have = pointsOf(b) === null ? (points ? points.balance : 0) : pointsOf(b);
  const most = points ? Math.min(have, Math.floor((t.total - t.fee) / rate)) : 0;
  const used = Number(b.usePoints) || 0;
  const wrong = pointsFault(b);
  return (
    <Sheet open={open} onClose={onClose} title="Customer" keeps>
      <Field label="Phone" value={b.phone} onChangeText={(v) => change({ phone: v })} keyboardType="phone-pad" maxLength={20} placeholder="98XXXXXXXX" hint={on ? 'With a phone number the bill earns Pick Me points.' : undefined} error={b.orderId ? '' : badPhone(b.phone, true)} testID="phone" />
      {on && points ? (
        <View style={{ gap: S.sm }}>
          <Txt>{points.name ? `${points.name} has ` : 'This number has '}<Txt t="strong" c="goldText">{plural(have, 'point')}</Txt>.{b.orderId ? ' Points of an online order are used in the order itself.' : ''}</Txt>
          {!b.orderId && (have >= least || used) ? (
            <>
              <Field label={`Points to use, 1 point is ${cash(rate)}`} value={String(b.usePoints)} onChangeText={(v) => change({ usePoints: v.replace(/\D/g, '') })} keyboardType="number-pad" placeholder="0" error={wrong} testID="use-points" />
              <View style={{ flexDirection: 'row', gap: S.sm }}>{most >= least ? <Btn small title={`Use ${most}`} onPress={() => change({ usePoints: String(most) })} testID="use-all" /> : null}{used ? <Btn small kind="quiet" title="Use none" onPress={() => change({ usePoints: '' })} /> : null}</View>
            </>
          ) : b.orderId ? null : <Txt t="small" c="faint">Points can be used from {least}.</Txt>}
        </View>
      ) : null}
      <Field label="Name" value={b.name} onChangeText={(v) => change({ name: v })} maxLength={80} autoCapitalize="words" testID="name" />
      {ride ? null : <Field label="PAN number, for a bill to a company" value={b.pan} onChangeText={(v) => change({ pan: v.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={9} placeholder="9 digits" error={b.pan.length > 0 && badPan(b) ? 'A PAN number has 9 digits.' : ''} testID="pan" />}
      <Field label={ride ? 'Note for the kitchen and the rider' : 'Note printed on the bill'} value={b.note} onChangeText={(v) => change({ note: v })} maxLength={200} testID="bill-note" />
      <Btn kind="main" title="Done" disabled={Boolean(wrong) || badPan(b) || (!b.orderId && Boolean(badPhone(b.phone)))} onPress={onClose} testID="customer-done" />
    </Sheet>
  );
}

/* ---------- discount ---------- */
export function DiscountSheet({ open, shop, onClose }) {
  const { bill: b } = useBill();
  const t = totals(b);
  const wheel = shop.wheel && shop.wheel.on && shop.wheel.rules === 'discount' && !b.orderId;
  const wrong = discountFault(b);
  // Without a discount its reason goes too.
  const close = () => { if (!t.discount && b.dReason && !wrong) change({ dReason: '', dWheel: false }); onClose(); };
  const set = (next) => change({ dWheel: false, ...(b.dWheel ? { dReason: '' } : {}), ...next });
  return (
    <Sheet open={open} onClose={close} title="Discount" keeps>
      <Seg value={b.dKind} onChange={(v) => set({ dKind: v, dValue: '' })} options={[['amount', 'Rupees off'], ['percent', '% off']]} />
      <Field label={b.dKind === 'percent' ? 'How many %' : 'How many rupees'} value={String(b.dValue)} onChangeText={(v) => set({ dValue: v.replace(/[^\d.]/g, '') })} keyboardType="decimal-pad" placeholder="0" error={wrong} testID="discount-value" />
      <Chips value={b.dKind === 'percent' && !b.dWheel ? String(b.dValue) : ''} onChange={(v) => set({ dKind: 'percent', dValue: v })} options={['5', '10', '15', '20'].map((v) => [v, `${v}%`])} />
      {wheel ? (
        <View style={{ gap: S.sm }}>
          <Txt t="small" c="soft" style={{ fontWeight: '600' }}>Santa's wheel, as the customer's phone shows it</Txt>
          <Chips value={b.dWheel ? String(b.dValue) : ''} onChange={(v) => change({ dKind: 'percent', dValue: v, dWheel: true, dReason: "Santa's wheel" })} options={['5', '10', '50'].map((v) => [v, `Wheel ${v}%`])} />
        </View>
      ) : null}
      {b.dWheel ? null : <Field label="Reason, shown in the daily summary" value={b.dReason} onChangeText={(v) => change({ dReason: v })} maxLength={80} placeholder="Regular customer, a delay, birthday" testID="discount-reason" />}
      <Txt c="soft">{t.discount ? `${cash(t.discount)} off. New total: ${cash(t.total)}.` : 'No discount on this bill.'}</Txt>
      <Btn kind="main" title="Done" disabled={Boolean(wrong)} onPress={close} testID="discount-done" />
      {b.dValue ? <Btn kind="quiet" title="Remove the discount" onPress={() => { change({ dValue: '', dReason: '', dWheel: false }); onClose(); }} /> : null}
    </Sheet>
  );
}

/* ---------- about one item: Frequent, and the picture of a counter-only item ---------- */
export function ItemSheet({ item, shop, onClose }) {
  const it = item && (shop.all.find((i) => i.id === item.id) || item);
  const often = shop.often || { top: [], added: [] };
  const added = it && (often.added || []).includes(it.id); const top = it && (often.top || []).includes(it.id);
  const again = () => refresh(SETUP, OFTEN);
  const picture = async (camera) => { let p; try { p = await choosePhoto({ camera, side: 900 }); } catch (e) { toast(e.message, 'bad'); return; } if (p && await act(async () => upload(`/api/desk/items/${encodeURIComponent(it.id)}/photo`, await blobOf(p), 'image/jpeg'), 'Picture saved')) again(); };
  return (
    <Sheet open={item} onClose={onClose} title={it ? it.name : ''}>
      {it ? (
        <>
          <View style={{ flexDirection: 'row', gap: S.lg, alignItems: 'center' }}>
            <Pic uri={it.image} size={120} icon={I.Coffee} />
            <View style={{ flex: 1, gap: S.xs }}><Txt t="strong">{it.group}</Txt>{it.counter ? <Txt t="small" c="soft">Only at the counter, not on the website{it.by ? `. Added by ${it.by}` : ''}.</Txt> : null}{it.prices.map((p) => <Txt key={p.key}>{p.label ? `${p.label}, ` : ''}{cash(p.price)}</Txt>)}</View>
          </View>
          <Toggle last title="Keep it in Frequent" note={top && !added ? 'It is one of the ten most sold, so it is there by itself.' : 'It then shows first, for everyone at the counter.'} value={added || top} disabled={top && !added} onChange={async (v) => { if (await act(() => post(OFTEN, { id: it.id, on: v }))) again(); }} />
          {it.counter ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Btn icon={I.Image} title={it.image ? 'Change the picture' : 'Add a picture'} onPress={() => picture(false)} /><Btn icon={I.Camera} title="Take a photo" onPress={() => picture(true)} />{it.image ? <Btn kind="bad" title="Remove the picture" onPress={async () => { if (await act(() => del(`/api/desk/items/${encodeURIComponent(it.id)}/photo`), 'Picture removed')) again(); }} /> : null}</View> : null}
        </>
      ) : null}
    </Sheet>
  );
}

/* ---------- something that is not on the list ---------- */
export function NewItemSheet({ start, shop, onClose }) {
  return <Sheet open={start} onClose={onClose} title="New item">{start ? <NewItemForm start={start} shop={shop} onClose={onClose} /> : null}</Sheet>;
}
function NewItemForm({ start, shop, onClose }) {
  const [name, setName] = useState(start.name || ''); const [price, setPrice] = useState(''); const [group, setGroup] = useState(start.group || 'Other');
  const groups = [...new Set(['Other', ...shop.all.map((i) => i.group)])];
  const cost = cents(price); // whole paisa, as the cafe keeps it
  const ready = name.trim() && cost > 0;
  const put = (key, n, p) => change((b) => ({ lines: addOne(b.lines, { key, name: n, label: '', price: p }) }));
  const save = async () => {
    const r = await act(() => post('/api/desk/items', { name: name.trim(), price: cost, group }));
    if (!r) return;
    put(`${r.item.id}|`, r.item.name, Number(r.item.price));
    toast(r.existed ? `${r.item.name} was on the list already. Added to the bill.` : `${r.item.name} is on the list now and on this bill.`);
    refresh(SETUP); onClose();
  };
  return (
    <>
      <Field label="Name" value={name} onChangeText={setName} maxLength={80} autoFocus testID="item-name" />
      <Field label="Price in rupees" value={price} onChangeText={(v) => setPrice(v.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" testID="item-price" />
      <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>Section</Txt><Chips value={group} onChange={setGroup} options={groups} /></View>
      <Btn kind="main" title="Keep it on the list and add it" disabled={!ready} onPress={save} testID="item-save" />
      <Btn title="Only on this bill" disabled={!ready} onPress={() => { put('', name.trim(), cost); onClose(); }} testID="item-once" />
      <Txt t="small" c="faint">Items added here are only for billing. They never show on the website or in the customers' app.</Txt>
    </>
  );
}

/* ---------- to another table ---------- */
export function MoveSheet({ open, shop, onClose, onPick }) {
  const C = useC();
  const [busy, setBusy] = useState(0);
  useEffect(() => { if (!open) setBusy(0); }, [open]);
  const n = Number((shop.setup || {}).tables) || 5;
  const me = open ? bill() : null;
  const off = me ? totals(me) : null;
  return (
    <Sheet open={open} onClose={onClose} title="Move to a table">
      <Txt c="soft">A table that already has an order: the two become one.</Txt>
      {off && (off.discount || off.points) ? <Txt c="warn" testID="move-warn">When they become one, {[off.discount && `the discount of ${cash(off.discount)}`, off.points && `the ${off.usePoints} points`].filter(Boolean).join(' and ')} of this order does not come along. Give it again there if it still holds.</Txt> : null}
      <Grid min={130} gap={S.md}>
        {Array.from({ length: n }, (_, i) => i + 1).filter((t) => !me || me.kind !== 'table' || t !== me.tableNo).map((t) => {
          const tab = (shop.tabs || []).find((v) => v.kind === 'table' && v.table === t);
          return <Pressable key={t} disabled={Boolean(busy)} onPress={async () => { setBusy(t); await onPick(t); }} accessibilityRole="button" accessibilityLabel={`Table ${t}, ${tab ? 'has an order' : 'free'}`} testID={`move-${t}`} style={{ minHeight: 72, borderRadius: R.md, borderWidth: 1, borderColor: tab ? C.gold : C.line, backgroundColor: tab ? C.goldSoft : C.card, justifyContent: 'center', alignItems: 'center', opacity: busy && busy !== t ? 0.5 : 1 }}><Txt t="head">Table {t}</Txt><Txt t="small" c={tab ? 'goldText' : 'faint'}>{tab ? `Join, ${cash(comesTo(tab))}` : 'Free'}</Txt></Pressable>;
        })}
      </Grid>
    </Sheet>
  );
}
