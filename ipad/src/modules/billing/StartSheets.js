// The two orders that need a few words before the items: a takeaway for later, and a delivery by phone or WhatsApp. And the
// link the customer gets to follow a delivery.
import React, { useState } from 'react';
import { View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { S } from '../../core/theme';
import { addDays, adLabel, dayName, npNow, t12, today } from '../../core/format';
import { shareText, whatsapp } from '../../core/out';
import { Btn, Chips, Field, Icons as I, Sheet, Txt, act } from '../../ui';
import { digits } from './rules';

const Label = ({ children }) => <Txt t="small" c="soft" style={{ fontWeight: '600' }}>{children}</Txt>;
const two = (n) => String(n).padStart(2, '0');
const minutes = (hm, or) => { const [h, m] = String(hm || or).split(':').map(Number); return h * 60 + (m || 0); };
// Half hours of that day while the cafe is open, never a time that has passed.
function times(day, brand) {
  const d = npNow(); const now = day === today() ? d.getUTCHours() * 60 + d.getUTCMinutes() : 0;
  const out = [];
  for (let m = Math.ceil(minutes(brand.open, '07:00') / 30) * 30; m <= minutes(brand.close, '20:00'); m += 30) if (m > now) out.push(`${two(Math.floor(m / 60))}:${two(m % 60)}`);
  return out;
}
// "4:45 pm", "16:45" or "1645" as 16:45; '' when it is not a time.
function readTime(text) {
  const m = String(text).trim().toLowerCase().match(/^(\d{1,2})[:. ]?(\d{2})?\s*(am|pm)?$/);
  if (!m) return '';
  let h = Number(m[1]); const min = Number(m[2] || 0);
  if (m[3] === 'pm' && h < 12) h += 12; if (m[3] === 'am' && h === 12) h = 0;
  return h < 24 && min < 60 ? `${two(h)}:${two(min)}` : '';
}

// A number that cannot be called; '' when it is fine or empty. While typing, only a number that is long enough is judged.
const badPhone = (p, typing) => { const n = digits(p).length; return !p.trim() || (n >= 10 && n <= 13) || (typing && n < 7) ? '' : 'A phone number has 10 digits.'; };

export function LaterSheet({ open, shop, onClose, onStart }) { return <Sheet open={open} onClose={onClose} title="Takeaway for later">{open ? <Later brand={(shop.content && shop.content.brand) || {}} onStart={onStart} /> : null}</Sheet>; }
function Later({ brand, onStart }) {
  const [name, setName] = useState(''); const [phone, setPhone] = useState('');
  const [date, setDate] = useState(times(today(), brand).length ? today() : addDays(today(), 1));
  const [time, setTime] = useState(''); const [own, setOwn] = useState('');
  const at = own ? readTime(own) : time;
  const d = npNow(); const passed = Boolean(own && at && date === today() && minutes(at) <= d.getUTCHours() * 60 + d.getUTCMinutes());
  const shut = own && at && !passed && (minutes(at) < minutes(brand.open, '07:00') || minutes(at) > minutes(brand.close, '20:00'));
  const wrong = badPhone(phone, true);
  return (
    <>
      <Field label="Customer's name" value={name} onChangeText={setName} maxLength={80} autoFocus autoCapitalize="words" testID="later-name" />
      <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={20} placeholder="98XXXXXXXX" error={wrong} testID="later-phone" />
      <View style={{ gap: S.sm }}><Label>Day</Label><Chips value={date} onChange={(d) => { setDate(d); setTime(''); }} options={Array.from({ length: 14 }, (_, i) => addDays(today(), i)).map((d, i) => [d, i < 2 ? dayName(d) : adLabel(d)])} /></View>
      <View style={{ gap: S.sm }}><Label>Time</Label><Chips value={own ? '' : time} onChange={(t) => { setTime(t); setOwn(''); }} options={times(date, brand).map((t) => [t, t12(t)])} /></View>
      <Field label="Or another time" value={own} onChangeText={setOwn} placeholder="4:45 pm" error={own.length > 2 && !at ? 'Write it like 4:45 pm.' : passed ? 'That time has passed today. Choose a later one or another day.' : ''} hint={shut ? `${t12(at)}: the cafe is closed then. Make sure somebody is there.` : own && at ? t12(at) : undefined} testID="later-time" />
      <Btn kind="main" title="Choose the items" disabled={!name.trim() || !at || passed || Boolean(badPhone(phone))} onPress={() => onStart({ name, phone, date, time: at })} testID="later-go" />
    </>
  );
}

export function DeliverySheet({ open, onClose, onStart, off }) { return <Sheet open={open} onClose={onClose} title="Delivery by phone or WhatsApp">{open ? <Delivery onStart={onStart} off={off} /> : null}</Sheet>; }
function Delivery({ onStart, off }) {
  const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [address, setAddress] = useState('');
  return (
    <>
      {off ? <Txt c="warn">Delivery is switched off right now, or the rider is on leave. The order can be written, but not sent to the rider until it is on again.</Txt> : null}
      <Field label="Customer's name" value={name} onChangeText={setName} maxLength={80} autoFocus autoCapitalize="words" testID="del-name" />
      <Field label="Phone, the rider calls it" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={20} placeholder="98XXXXXXXX" error={badPhone(phone, true)} testID="del-phone" />
      <Field label="Address" value={address} onChangeText={setAddress} maxLength={200} placeholder="Tole, landmark, ward" hint="You can also pin it on the map in the next step." testID="del-address" />
      <Btn kind="main" title="Choose the items" disabled={!name.trim() || !phone.trim() || Boolean(badPhone(phone))} onPress={() => onStart({ name, phone, address })} testID="del-go" />
    </>
  );
}

export function LinkSheet({ link, onClose }) {
  const text = link ? `Hello${link.name ? ` ${String(link.name).split(' ')[0]}` : ''}, this is Pick Me Cafe. Follow your order ${link.id} here: ${link.link}` : '';
  return (
    <Sheet open={link} onClose={onClose} title={link && link.first ? 'Sent to the rider' : 'Tracking link'}>
      {link ? (
        <>
          <Txt>Send the customer this link for order {link.id}. It shows the steps of the order and the rider coming.</Txt>
          <Txt c="goldText" selectable testID="link">{link.link}</Txt>
          <Btn kind="main" icon={I.MessageCircle} title={`WhatsApp ${link.phone || ''}`} disabled={!link.phone} onPress={() => act(() => whatsapp(link.phone, text))} />
          <Btn icon={I.Share} title="Another app" onPress={() => act(() => shareText(text))} />
          <Btn icon={I.Copy} title="Copy the message" onPress={() => act(() => Clipboard.setStringAsync(text), 'Copied')} />
        </>
      ) : null}
    </Sheet>
  );
}
