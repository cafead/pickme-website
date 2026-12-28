// The customer's details, photo and birthday; and a page for the password, the phone and deleting the account.
import React, { useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Chips, Empty, Field, Icons as I, Pic, Txt, act, ask as sure } from '../../ui';
import { S } from '../../core/theme';
import { blobOf, choosePhoto } from '../../core/photo';
import { rs } from '../../core/format';
import { del, post, upload } from './client';
import { loadAccount, saveMe, set, setMe, signOut, signedIn, useShop } from './store';
import { Notice, Page } from './Stage';
import { Block } from './parts';
import { latin } from '../orders/digits';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const Out = ({ push }) => <Empty icon={I.User} title="Not signed in as a customer" action="Sign in" onAction={() => push('signin')} />;

export function Details({ push, back }) {
  const { account } = useShop();
  return <Page title="My details" back={back} push={push}>{(c) => (account ? <><Mine me={account.me} /><Birthday c={c} me={account.me} /></> : <Out push={push} />)}</Page>;
}
function Mine({ me }) {
  const s = useShop();
  const [name, setName] = useState(me.name || '');
  const [phone, setPhone] = useState(me.phone || '');
  const photo = (camera) => act(async () => { const p = await choosePhoto({ camera, side: 512, edit: true }); if (!p) return; const r = await upload('/api/account/photo', await blobOf(p), 'image/jpeg'); setMe({ ...me, photo: r.photo }); });
  const noPhoto = () => act(async () => { await del('/api/account/photo'); setMe({ ...me, photo: '' }); }, 'Photo removed');
  const save = () => act(async () => { await saveMe({ name: name.trim(), phone: phone.trim() }); set({ profile: { ...s.profile, name: name.trim(), phone: phone.trim() } }); await loadAccount(); }, 'Saved');
  return (
    <Card style={{ gap: S.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, flexWrap: 'wrap' }}>
        {me.photo ? <Pic uri={me.photo} size={72} round /> : null}
        <Btn icon={I.Image} title={me.photo ? 'Change the photo' : 'Add a photo'} onPress={() => photo(false)} testID="me-photo" /><Btn icon={I.Camera} title="Take one" onPress={() => photo(true)} />{me.photo ? <Btn kind="bad" title="Remove" onPress={noPhoto} /> : null}
      </View>
      <Txt t="small" c="soft">Signed in as {me.username || me.email || me.phone}{me.email && me.username ? `, ${me.email}` : ''}</Txt>
      <Field label="Name" value={name} onChangeText={setName} maxLength={80} testID="d-name" />
      <Field label={me.phone && me.phoneVerified ? 'Phone (confirmed)' : 'Phone'} value={phone} onChangeText={(t) => setPhone(latin(t))} keyboardType="phone-pad" maxLength={20} testID="d-phone" />
      <Btn kind="main" title="Save" onPress={save} testID="d-save" />
    </Card>
  );
}
function Birthday({ c, me }) {
  const [m, setM] = useState(0); const [d, setD] = useState(0);
  if (me.birthday) return <Txt c="soft">Birthday: {Number(me.birthday.slice(3))} {MONTHS[Number(me.birthday.slice(0, 2)) - 1]}</Txt>;
  const two = (n) => String(n).padStart(2, '0');
  const save = () => act(() => saveMe({ birthday: `${two(m)}-${two(d)}` }), 'Birthday saved');
  return (
    <Card style={{ gap: S.md }}>
      <Txt t="head">Birthday</Txt><Txt t="small" c="soft">Gives {(c.loyalty || {}).birthdayPoints || 100} points in the birthday week. It can be set once.</Txt>
      <Chips options={MONTHS.map((x, n) => [n + 1, x])} value={m} onChange={(v) => { setM(v); setD(0); }} />
      {m ? <Block label="Day"><Chips options={Array.from({ length: DAYS[m - 1] }, (_, n) => [n + 1, String(n + 1)])} value={d} onChange={setD} /></Block> : null}
      <Btn title="Save the birthday" disabled={!m || !d} onPress={save} testID="d-birthday" />
    </Card>
  );
}

export function Security({ push, back }) {
  const s = useShop();
  return <Page title="Account and security" back={back} push={push}>{s.account ? <><Password me={s.account.me} push={push} />{s.cfg && s.cfg.sms && s.account.me.phone && !s.account.me.phoneVerified ? <Confirm me={s.account.me} device={s.device} /> : null}<Leave account={s.account} back={back} /></> : <Out push={push} />}</Page>;
}
function Password({ me, push }) {
  const [cur, setCur] = useState(''); const [pw, setPw] = useState('');
  const save = () => act(async () => { const r = await saveMe({ current: cur, password: pw }); if (r.token) await signedIn(r); setCur(''); setPw(''); }, 'Password changed. Other phones are signed out');
  return (
    <Card style={{ gap: S.md }}>
      <Txt t="head">{me.hasPassword ? 'Change the password' : 'Set a password'}</Txt>
      {me.hasPassword ? <Field label="Current password" value={cur} onChangeText={setCur} secureTextEntry maxLength={200} testID="s-cur" /> : null}
      <Field label="New password" value={pw} onChangeText={setPw} secureTextEntry maxLength={200} hint="At least 4 characters." testID="s-new" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Btn title="Save the password" disabled={!pw} onPress={save} testID="s-save" />{me.hasPassword ? <Btn kind="quiet" title="Forgotten password" onPress={() => push('signin', { mode: 'reset' })} /> : null}</View>
    </Card>
  );
}
function Confirm({ me, device }) {
  const [sent, setSent] = useState(false); const [code, setCode] = useState('');
  const send = () => act(async () => { await post('/api/account/code', { to: me.phone, purpose: 'change' }); setSent(true); }, 'Code sent');
  const check = () => act(async () => { const r = await post('/api/account/verify', { to: me.phone, code: code.trim(), purpose: 'change' }); await post('/api/account/email', { ticket: r.ticket, device }); await loadAccount(); }, 'Phone confirmed');
  return (
    <Card style={{ gap: S.md }}>
      <Txt t="head">Confirm the phone</Txt><Txt t="small" c="soft">A code by SMS to {me.phone}. After that the points can be spent straight away.</Txt>
      {sent ? <><Field label="The 6-digit code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} testID="s-code" /><Btn title="Confirm the phone" disabled={code.length < 6} onPress={check} testID="s-confirm" /></> : <Btn title="Send the code" onPress={send} testID="s-send" />}
    </Card>
  );
}
function Leave({ account, back }) {
  const p = account.points;
  const go = async () => {
    if (!await sure('Delete this customer\'s account?', `The login, the details and the points${p && p.balance ? ` (${p.balance}, worth ${rs(p.balance)})` : ''} are gone for good. Past orders stay in the cafe's records.`, 'Delete the account', { no: 'Keep the account' })) return;
    const ok = await act(async () => { await del('/api/account/me'); await signOut(); return true; }, 'Account deleted');
    if (ok) back();
  };
  return <Card style={{ gap: S.md }}><Txt t="head">Delete the account</Txt><Notice tone="warn" text="Every phone signed in to it is signed out. This cannot be undone." /><View style={{ flexDirection: 'row' }}><Btn kind="bad" title="Delete the account" onPress={go} testID="s-delete" /></View></Card>;
}
