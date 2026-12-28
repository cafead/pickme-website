// Booking a table, with the same questions as in the customers' app and on the website.
import React, { useState } from 'react';
import { View } from 'react-native';
import { Card, Chips, Columns, Field, Icons as I, Stepper, Txt } from '../../ui';
import { S } from '../../core/theme';
import { done } from '../../core/haptic';
import { BS } from '../../core/bs';
import { postOnce } from './client';
import { addOrder, set, useShop } from './store';
import { slotText } from './logic';
import { Head, Page, SendBtn, site } from './Stage';
import { Block, Photo, When } from './parts';
import { latin } from '../orders/digits';

export const PHONE = /^\+?\d[\d\s-]{6,17}$/;
export const phoneFault = (p) => (!p.trim() ? 'Write a phone number, so the cafe can reach the customer.' : PHONE.test(p.trim()) ? '' : 'This phone number does not look right. Check it.');

export default function Book({ push, back, navigation }) {
  const s = useShop();
  const [f, setF] = useState({ date: '', time: '', people: 2, seating: '', name: s.profile.name, phone: s.profile.phone, food: '', cake: '', deco: '', remarks: '' });
  const [tried, setTried] = useState(false);
  const change = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const phoneBad = phoneFault(f.phone);
  const send = async (name) => {
    const r = await postOnce('/api/bookings', { name: f.name.trim(), phone: f.phone.trim(), people: f.people, date: f.date, time: f.time, dateBs: BS.label(f.date), seating: f.seating, food: f.food, cakeName: f.cake, decoration: f.deco, remarks: [f.remarks.trim(), `Booked on ${name}'s iPad`].filter(Boolean).join('\n') });
    set({ profile: { ...s.profile, name: f.name.trim(), phone: f.phone.trim() } });
    addOrder({ kind: 'booking', id: r.id, key: r.key, status: 'pending', people: f.people, date: f.date, bs: BS.label(f.date), time: f.time, seating: f.seating, createdAt: new Date().toISOString() });
    done();
    navigation.replace('order', { id: r.id });
  };
  return (
    <Page title="Book a table" back={back} push={push}>
      {(c) => {
        const k = c.booking || {};
        const seats = String(k.seating || '').split(',').map((x) => x.trim()).filter(Boolean);
        return (
          <>
            <Head script={k.script} title={k.title} text={k.text} change={site('booking', 'the table booking page')} />
            <Columns share={1.4} at={700}
              left={<Card style={{ gap: S.lg }}>
                <When c={c} date={f.date} time={f.time} error={tried} onChange={(date, time) => setF((x) => ({ ...x, date, time }))} />
                <View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt style={{ flex: 1 }}>People</Txt><Stepper value={f.people} min={1} max={Number(k.maxPeople) || 30} onChange={change('people')} label="people" /></View>
                {seats.length ? <Block label="Where would you like to sit?"><Chips options={seats} value={f.seating} onChange={(v) => change('seating')(v === f.seating ? '' : v)} /></Block> : null}
                <Field label="Phone" value={f.phone} onChangeText={(t) => change('phone')(latin(t))} keyboardType="phone-pad" maxLength={20} placeholder="98XXXXXXXX" error={tried ? phoneBad : ''} testID="phone" />
                <Field label="Name (optional)" value={f.name} onChangeText={change('name')} maxLength={80} />
              </Card>}
              right={<>
                {k.image ? <Photo uri={k.image} style={{ width: '100%', height: 180 }} /> : null}
                <Card style={{ gap: S.md }}>
                  <Field label="Food or drinks to have ready (optional)" value={f.food} onChangeText={change('food')} maxLength={200} placeholder="2 Iced Latte, 1 Blueberry Cheese Cake" />
                  <Field label="Name on the cake (optional)" value={f.cake} onChangeText={change('cake')} maxLength={80} placeholder="Happy Anniversary" />
                  <Field label="Decoration (optional)" value={f.deco} onChangeText={change('deco')} maxLength={120} placeholder="Candles, balloons" />
                  <Field label="Anything else (optional)" value={f.remarks} onChangeText={change('remarks')} multiline maxLength={200} />
                </Card>
                <SendBtn form={f} icon={I.CalendarDays} title={k.button || 'Request the table'} looking="Would ask for the table" testID="book-send"
                  check={() => { setTried(true); return !f.date || !f.time ? 'Choose a day and a time first.' : phoneBad; }} onSend={send}
                  would={[`Ask for a table for ${f.people}, ${slotText(f.date, f.time)}${f.seating ? `, ${f.seating}` : ''}`, 'Ring the phones of the staff', `Wait for them to call or message ${f.phone || 'the customer'}`]} />
              </>} />
          </>
        );
      }}
    </Page>
  );
}
