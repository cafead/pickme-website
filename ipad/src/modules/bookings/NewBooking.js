// Adding a booking taken by phone, changing one, or booking the same guest again. It goes through the website's own booking
// route, so the cafe's hours, closed days and the largest group count here too.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { BS } from '../../core/bs';
import { S } from '../../core/theme';
import { addDays, hourNow, newId, today } from '../../core/format';
import { done } from '../../core/haptic';
import { refresh } from '../../core/live';
import { Chips, Field, Notice, Sheet, Stepper, toast, Toggle, Txt } from '../../ui';
import { DayField, TimeField } from './Dates';
import { latin } from '../orders/digits';
import { addBooking, BOOKINGS, changeBooking, isOpen, sumUp, useBookings, useCafe, whenOf } from './data';

const digits = (p) => String(p || '').replace(/\D/g, '').slice(-10);
const now = () => { const h = hourNow(); return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`; };
// Which box a refusal of the server belongs to.
const boxOf = (text) => (/phone/i.test(text) ? 'phone' : /people/i.test(text) ? 'people' : 'time');

// what: { day } a new one | { from: booking } the same guest again | { from: booking, change: true } the same booking, changed
export default function NewBooking({ what, onClose, onSaved }) {
  const open = Boolean(what);
  const cafe = useCafe();
  const all = useBookings().data || [];
  const [f, setF] = useState({});
  const [bad, setBad] = useState({});
  const [busy, setBusy] = useState(false);
  const kept = useRef('');
  useEffect(() => { if (!open) setBad({}); }, [open]);
  const from = what && what.from; const changing = Boolean(what && what.change);
  const key = open ? `${changing ? 'change' : 'new'}:${from ? from.id : what.day || ''}:${changing ? `${from.updatedAt || ''}|${pack(from)}` : ''}` : '';
  // Closing the panel by mistake keeps what was written; it starts anew after saving, for another guest or day, or when
  // somebody changed the booking meanwhile.
  useEffect(() => {
    if (!open || kept.current === key) return;
    kept.current = key;
    const first = now() < addMinutes(cafe.close, -30) ? today() : addDays(today(), 1);
    const day = (changing ? from.date : what.day) || first;
    setBad({});
    setF({ name: '', phone: '', people: 2, seating: '', food: '', cakeName: '', decoration: '', remarks: '', ...pickOld(from), day: day < first ? first : day, time: changing && from.date >= today() ? from.time : '', agreed: !from || !changing || from.status !== 'pending', once: newId('ipad'), seen: changing ? from.updatedAt || '' : '' });
  }, [open, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const put = (x) => { setF((o) => ({ ...o, ...x })); setBad((b) => { const n = { ...b }; Object.keys(x).forEach((k) => { delete n[k === 'day' ? 'time' : k]; }); return n; }); };
  const phone = (typed) => { const v = latin(typed); const old = digits(v).length === 10 && all.find((b) => digits(b.phone) === digits(v)); put({ phone: v, ...(old && !f.name ? { name: old.name } : {}) }); };
  const near = useMemo(() => (f.day && f.time ? all.filter((b) => isOpen(b) && b.id !== (changing && from.id) && Math.abs(whenOf(b) - whenOf({ date: f.day, time: f.time })) < 90 * 60e3) : []), [all, f.day, f.time, changing, from]);

  const save = async () => {
    const e = {};
    if (digits(f.phone).length < 7) e.phone = 'A phone number is needed, so the cafe can reach the guest.';
    if (!f.time) e.time = 'Choose the time.';
    setBad(e); if (Object.keys(e).length) { toast(e.phone || e.time, 'bad'); return; } // the box itself may be scrolled away
    setBusy(true);
    try {
      const form = { name: f.name.trim(), phone: f.phone.trim(), people: f.people, date: f.day, dateBs: BS.label(f.day), time: f.time, seating: f.seating, food: f.food.trim(), cakeName: f.cakeName.trim(), decoration: f.decoration.trim(), remarks: f.remarks.trim(), agreed: f.agreed };
      const r = await (changing ? changeBooking(from, { ...form, seen: f.seen }) : addBooking({ ...form, once: f.once }));
      done(); toast(changing ? 'Booking changed' : f.agreed ? 'Booked and confirmed' : 'Booked, still to confirm');
      kept.current = ''; onClose(); onSaved(r.id, f.day);
    } catch (x) {
      // Somebody else changed it while this panel was open: it says what stands there now, and saving again is her answer.
      if (x.code === 'newer') { setF((o) => ({ ...o, seen: x.data.seen })); setBad({ newer: x.message }); toast('Not saved yet. Read the note at the top', 'bad'); refresh(BOOKINGS); return; }
      toast(x.message, 'bad'); if (!x.offline) setBad({ [boxOf(x.message)]: x.message }); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title={changing ? 'Change the booking' : from ? 'Book again' : 'Add a booking'} action={changing ? 'Save the change' : 'Book the table'} onAction={save} busy={busy}>
      {bad.newer ? <Notice tone="warn" title="Changed on another device" text={bad.newer} /> : null}
      <View style={{ flexDirection: 'row', gap: S.md, flexWrap: 'wrap' }}>
        <Field label="Phone number" value={f.phone} onChangeText={phone} keyboardType="phone-pad" error={bad.phone} style={{ flex: 1, minWidth: 200 }} autoFocus={!from} testID="bk-phone" />
        <Field label="Name" value={f.name} onChangeText={(name) => put({ name })} autoCapitalize="words" style={{ flex: 1, minWidth: 200 }} testID="bk-name" />
      </View>
      <View style={{ gap: S.sm }}>
        <Txt t="small" c="soft" style={{ fontWeight: '600' }}>How many people</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, flexWrap: 'wrap' }}><Stepper value={f.people || 2} min={1} max={cafe.max} onChange={(n) => put({ people: n })} label="people" /><Chips options={[2, 4, 6, 8, 10, 15, 20].filter((n) => n <= cafe.max).map((n) => [n, String(n)])} value={f.people} onChange={(n) => put({ people: n })} /></View>
        {bad.people ? <Txt t="small" c="bad">{bad.people}</Txt> : null}
      </View>
      {f.day ? <DayField label="Day" value={f.day} from={today()} to={addDays(today(), 179)} onChange={(day) => put({ day, ...(day === today() && f.time <= now() ? { time: '' } : {}) })} count={(d) => all.filter((b) => b.date === d && isOpen(b)).length} /> : null}
      <TimeField label="Time" value={f.time} open={cafe.open} close={cafe.close} after={f.day === today() ? now() : ''} onChange={(time) => put({ time })} error={bad.time} />
      {f.time ? <Txt t="small" c={near.length ? 'warn' : 'faint'}>{near.length ? `Around that time the cafe already has ${sumUp(near)}.` : 'No other table is booked around that time.'}</Txt> : null}
      {cafe.seating.length ? <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>Where they want to sit</Txt><Chips options={[['', 'No wish'], ...cafe.seating.map((x) => [x, x])]} value={f.seating} onChange={(seating) => put({ seating })} /></View> : null}
      <Field label="Food or drinks to have ready (optional)" value={f.food} onChangeText={(food) => put({ food })} maxLength={600} />
      <View style={{ flexDirection: 'row', gap: S.md, flexWrap: 'wrap' }}>
        <Field label="Name on the cake (optional)" value={f.cakeName} onChangeText={(cakeName) => put({ cakeName })} maxLength={120} style={{ flex: 1, minWidth: 200 }} />
        <Field label="Decoration (optional)" value={f.decoration} onChangeText={(decoration) => put({ decoration })} maxLength={600} style={{ flex: 1, minWidth: 200 }} />
      </View>
      <Field label="Other wishes (optional)" value={f.remarks} onChangeText={(remarks) => put({ remarks })} multiline maxLength={600} />
      <Toggle title="Already agreed with the guest" note="Off: it waits under To confirm" value={f.agreed} onChange={(agreed) => put({ agreed })} last />
      {changing ? <Txt t="small" c="faint">It stays the same booking. In the Pick Me app the guest sees the new time by itself.</Txt> : null}
    </Sheet>
  );
}
function addMinutes(hm, n) { const [h, m] = hm.split(':').map(Number); const t = h * 60 + m + n; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; }
const pack = (b) => [b.date, b.time, b.people, b.name, b.phone, b.seating, b.food, b.cakeName, b.decoration, b.remarks].join('|');
function pickOld(b) { return b ? Object.fromEntries(['name', 'phone', 'people', 'seating', 'food', 'cakeName', 'decoration', 'remarks'].map((k) => [k, b[k] || (k === 'people' ? 2 : '')])) : {}; }
