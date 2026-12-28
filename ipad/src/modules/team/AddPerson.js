// A new login: counter staff, a rider or another owner. When it is made the same sheet shows what to pass on to the person.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { S } from '../../core/theme';
import { BASE, post } from '../../core/api';
import { refresh } from '../../core/live';
import { shareText, whatsapp } from '../../core/out';
import { act, Btn, Card, Field, Icons as I, Seg, Sheet, Txt } from '../../ui';
import { NOW, OWNERS, RIDERS, STAFF, usePeople } from './data';
import { LinkCard, PasswordField, phoneFault } from './sheets';
import { latin } from '../orders/digits';

const NEW = { role: 'staff', name: '', username: '', typed: false, phone: '', password: '' };
const FOR = {
  staff: 'Sees the counter: orders, bills, stock, bookings and chats. Not the sales or the settings.',
  driver: 'Sees only the deliveries, and customers see where the rider is while the food is on the way.',
  owner: 'Sees and changes everything, like you. The new owner chooses a password through a link.',
};
// A login ID nobody has yet: the first name, or "staff2" when the name is not in English letters.
const idFrom = (name, role, taken) => {
  if (!name.trim()) return '';
  const word = name.trim().split(/\s+/)[0].toLowerCase().normalize('NFD').replace(/[^a-z0-9._-]/g, '').slice(0, 26);
  const base = word.length > 2 ? word : role === 'driver' ? 'rider' : role;
  let id = word.length > 2 ? base : `${base}1`;
  for (let n = 2; taken.includes(id); n += 1) id = `${base}${n}`;
  return id;
};

export default function AddPerson({ open, onClose, made }) {
  const people = usePeople(); const taken = [...people.team, ...people.heads].map((p) => p.username);
  const [d, setD] = useState(NEW);
  const [fault, setFault] = useState({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  useEffect(() => { if (open && done) { setDone(null); setD(NEW); } if (open) setFault({}); }, [open]); // a half-written one is still there // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (v) => { setD((x) => ({ ...x, [k]: v, ...((k === 'name' || k === 'role') && !x.typed ? { username: idFrom(k === 'name' ? v : x.name, k === 'role' ? v : x.role, taken) } : {}), ...(k === 'username' ? { typed: true, username: v.toLowerCase().trim() } : {}) })); setFault((f) => ({ ...f, [k]: '', all: '', ...(k === 'name' ? { username: '' } : {}) })); };
  const owner = d.role === 'owner';
  const save = async () => {
    const f = {};
    if (!d.name.trim()) f.name = 'Write the name first.';
    if (!/^[a-z0-9._-]{3,30}$/.test(d.username)) f.username = 'It needs 3 to 30 small letters, numbers, dots or dashes.';
    if (!owner && phoneFault(d.phone)) f.phone = phoneFault(d.phone);
    if (!owner && d.password.length < 6) f.password = 'It needs at least 6 characters.';
    if (Object.keys(f).length) { setFault(f); return; }
    setBusy(true);
    try {
      const r = await (owner ? post(OWNERS, { name: d.name, username: d.username }) : post(STAFF, { name: d.name, username: d.username, phone: d.phone, role: d.role, password: d.password }));
      setDone({ ...d, name: d.name.trim(), link: r.setupLink || '' });
      await refresh(STAFF, OWNERS, NOW, RIDERS);
      made(r);
    } catch (e) { setFault(/login ID/.test(e.message) ? { username: e.message } : /password/.test(e.message) ? { password: e.message } : { all: e.message }); } finally { setBusy(false); }
  };
  if (done) return <Sheet open={open} onClose={onClose} title={`${done.name} is added`}>{done.link ? <LinkCard link={done.link} name={done.name} /> : <PassOn d={done} />}</Sheet>;
  return (
    <Sheet open={open} onClose={onClose} title="Add a person" action="Add" onAction={save} busy={busy}>
      <View style={{ gap: S.sm }}>
        <Txt t="small" c="soft" style={{ fontWeight: '600' }}>Work</Txt>
        <Seg value={d.role} onChange={set('role')} options={[['staff', 'Counter staff'], ['driver', 'Rider'], ['owner', 'Owner']]} />
        <Txt t="small" c="faint">{FOR[d.role]}</Txt>
      </View>
      <Field label="Name" value={d.name} onChangeText={set('name')} error={fault.name} autoCapitalize="words" autoCorrect={false} testID="new-name" />
      <Field label="Login ID" value={d.username} onChangeText={set('username')} error={fault.username} hint="Small English letters. Typed when signing in; it cannot be changed later." autoCapitalize="none" autoCorrect={false} testID="new-id" />
      {owner ? null : <Field label={d.role === 'driver' ? 'Phone number' : 'Phone number (if you like)'} value={d.phone} onChangeText={(t) => set('phone')(latin(t))} error={fault.phone} hint={d.role === 'driver' ? 'Customers call it about their delivery' : ''} keyboardType="phone-pad" testID="new-phone" />}
      {owner ? null : <PasswordField label="Password" value={d.password} onChange={set('password')} error={fault.password} hint="At least 6 characters. You pass it on; it can be changed any time." testID="new-pass" />}
      {fault.all ? <Txt t="small" c="bad" accessibilityLiveRegion="polite">{fault.all}</Txt> : null}
    </Sheet>
  );
}

function PassOn({ d }) {
  const app = `${BASE}/staff-app`;
  const text = `Pick Me Cafe, your login for the Pick Me Cafe Staff app\nLogin ID: ${d.username}\nPassword: ${d.password}\nThe app for Android: ${app}`;
  return (
    <>
      <Txt t="body" c="soft">Pass this on to {d.name}. The password is not shown again.</Txt>
      <Card style={{ gap: S.xs }}><Txt t="strong" selectable>Login ID: {d.username}</Txt><Txt t="strong" selectable>Password: {d.password}</Txt><Txt t="small" c="soft" selectable>App for Android: {app}</Txt></Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <Btn kind="main" icon={I.MessageCircle} title="Send by WhatsApp" onPress={() => act(() => whatsapp(d.phone, text))} />
        <Btn icon={I.Copy} title="Copy" onPress={() => act(() => Clipboard.setStringAsync(text), 'Copied')} />
        <Btn icon={I.Share} title="Share" onPress={() => act(() => shareText(text))} />
      </View>
    </>
  );
}
