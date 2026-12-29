import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { S, R, T } from './theme';
import { useApp } from './store';
import { placeBooking } from './api';
import { askPermission } from './notify';
import { Body, Button, Chip, Field, DatePick, TimePick, Note, Small, Photo, Sheet, Stepper } from './ui';

// Book a table: a sheet (29 Dec 2026; it was a tab), opened from Home, Orders and Me.
export default function BookSheet({ open, onClose, openOrder }) {
  const { content: c } = useApp();
  return <Sheet open={open} onClose={onClose} title={((c && c.booking) || {}).title || 'Book a table'}>{open ? <Book openOrder={openOrder} /> : null}</Sheet>;
}

function Book({ openOrder }) {
  const { content: c, profile, setProfile, addOrder } = useApp();
  const k = c.booking || {};
  const max = Number(k.maxPeople) || 30;
  const seats = String(k.seating || '').split(',').map((x) => x.trim()).filter(Boolean);
  const [day, setDay] = useState(null);
  const [time, setTime] = useState('');
  const [people, setPeople] = useState(2);
  const [seating, setSeating] = useState('');
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const send = async () => {
    setErr('');
    if (!day || !time) return setErr('Please choose a day and a time.');
    // 4 Dec sweep: a number that is there but wrong (too long, letters) gets its own message
    if (!phone.trim()) return setErr('Please enter your phone number so we can confirm your table.');
    if (!/^\+?\d[\d\s-]{6,17}$/.test(phone.trim())) return setErr('That phone number does not look right. Please check it.');
    setBusy(true);
    try {
      const r = await placeBooking({ name: name.trim(), phone: phone.trim(), people, date: day.ad, time, dateBs: day.bs, seating, remarks: remarks.trim() });
      setProfile({ ...profile, name: name.trim(), phone: phone.trim() });
      addOrder({ kind: 'booking', id: r.id, key: r.key, status: 'pending', people, date: day.ad, time, bs: day.bs, createdAt: new Date().toISOString() });
      askPermission();
      setDay(null); setTime(''); setRemarks('');
      openOrder(r.id);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <View>
      {k.text ? <Body style={{ marginBottom: S.m }}>{k.text}</Body> : null}
      {k.image ? <Photo uri={k.image} style={{ width: '100%', height: 150, borderRadius: R.m }} /> : null}

      <Text style={st.h}>Day</Text>
      <DatePick value={day && day.ad} onChange={(d) => { setDay(d); setTime(''); }} days={30} />
      {day ? <Small style={{ marginTop: 4 }}>{day.bs}</Small> : null}

      <Text style={st.h}>Time</Text>
      <TimePick content={c} date={day && day.ad} lead={0} value={time} onChange={setTime} />

      <Text style={st.h}>People</Text>
      <Stepper n={people} min={1} less="One less person" more="One more person" onLess={() => setPeople((n) => Math.max(1, n - 1))} onMore={() => setPeople((n) => Math.min(max, n + 1))} />

      {seats.length ? (
        <>
          <Text style={st.h}>Seating (optional)</Text>
          <View style={st.wrap}>{seats.map((x) => <Chip key={x} text={x} on={seating === x} onPress={() => setSeating(seating === x ? '' : x)} />)}</View>
        </>
      ) : null}

      <View style={{ marginTop: S.xl }}>
        <Field label="Your name" value={name} onChangeText={setName} placeholder="Optional" maxLength={80} />
        <Field label="Phone" value={phone} onChangeText={setPhone} placeholder="98XXXXXXXX" keyboardType="phone-pad" maxLength={20} />
        <Field label="Anything we should know" value={remarks} onChangeText={setRemarks} placeholder="Birthday, decoration, a quiet corner…" multiline maxLength={600} />
      </View>
      {err ? <Note kind="bad">{err}</Note> : null}
      <Button title={busy ? 'Sending…' : (k.button || 'Request booking')} onPress={send} disabled={busy} />
    </View>
  );
}

const st = StyleSheet.create({
  h: { ...T.label, marginTop: S.xl, marginBottom: S.s },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
