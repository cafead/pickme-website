// Signing in as a customer: a code to the phone or email, a password, a new account, or a forgotten password.
import React, { useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Field, Seg, Txt } from '../../ui';
import { S } from '../../core/theme';
import { post } from './client';
import { signedIn, useShop } from './store';
import { Notice, Page } from './Stage';
import { latin } from '../orders/digits';

const MOBILE = /^(\+?977)?9[678]\d{8}$/;
const PURPOSE = { phone: 'login', code: 'login', mail: 'signup', reset: 'reset' };
export default function SignIn({ params, push, back }) {
  const { cfg, real } = useShop();
  return (
    <Page title="Customer sign-in" back={back} push={push}>
      {(c) => (
        <View style={{ width: '100%', maxWidth: 520, alignSelf: 'center', gap: S.lg }}>
          <Notice text={real ? 'This signs in a customer on this side only. You stay signed in as the owner.' : 'While looking, only signing in with a password works. Codes and new accounts need "Order for real".'} />
          {cfg ? <Form c={c} sms={Boolean(cfg.sms)} start={params.mode || 'in'} done={back} /> : <Txt c="soft">Reading how customers sign in.</Txt>}
        </View>
      )}
    </Page>
  );
}
// With SMS on, signing in and a new account are one thing: a code to the mobile number.
function Form({ c, sms, start, done }) {
  const first = (m) => (m === 'reset' ? 'reset' : sms ? 'phone' : m === 'new' ? 'mail' : 'pw');
  const [mode, setMode] = useState(first(start));
  const [step, setStep] = useState(1);
  const [f, setF] = useState({ to: '', code: '', id: '', pw: '', user: '', name: '', phone: '', ref: '' });
  const [isNew, setIsNew] = useState(false);
  const [ticket, setTicket] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const put = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const go = (m) => { setMode(m); setStep(1); setErr(''); setMsg(''); setF((x) => ({ ...x, code: '', pw: '' })); };
  const run = async (fn) => { setErr(''); setMsg(''); setBusy(true); try { await fn(); } catch (e) { setErr(e.message); } setBusy(false); };
  const to = () => (mode === 'phone' ? f.to.replace(/[\s-]/g, '') : f.to.trim());
  const enter = async (r) => { await signedIn(r); done(); };

  const sendCode = () => run(async () => {
    if (mode === 'phone' ? !MOBILE.test(to()) : !to()) throw new Error(mode === 'phone' ? 'Write a mobile number, like 98XXXXXXXX.' : 'Write the email or phone number first.');
    const r = await post('/api/account/code', { to: to(), purpose: PURPOSE[mode] });
    setIsNew(Boolean(r.isNew)); setMsg(`A 6-digit code is on its way to ${r.to}.`); setStep(2);
  });
  const checkCode = () => run(async () => {
    const r = await post('/api/account/verify', { to: to(), code: f.code.trim(), purpose: PURPOSE[mode] });
    if (PURPOSE[mode] !== 'login') { setTicket(r.ticket); setStep(3); return; }
    await enter(await post('/api/account/code-login', { ticket: r.ticket, ...(isNew ? { name: f.name.trim(), ref: f.ref.trim() } : {}) }));
  });
  const finish = () => run(async () => {
    if (!f.pw) throw new Error('Choose a password.');
    await enter(mode === 'reset' ? await post('/api/account/reset', { ticket, password: f.pw }) : await post('/api/account/register', { ticket, username: f.user.trim(), password: f.pw, name: f.name.trim(), phone: f.phone.trim(), ref: f.ref.trim() }));
  });
  const password = () => run(async () => {
    if (!f.id.trim() || !f.pw) throw new Error('Write the login name and the password.');
    await enter(await post('/api/account/login', { id: f.id.trim(), password: f.pw }, { always: true }));
  });
  const friend = (c.referral || {}).on !== false ? <Field label="A friend's code (optional)" value={f.ref} onChangeText={(v) => put('ref')(v.toUpperCase())} autoCapitalize="characters" maxLength={12} placeholder="PM" /> : null;
  const secret = (label, hint) => <Field label={label} value={f.pw} onChangeText={put('pw')} secureTextEntry maxLength={200} hint={hint} testID="c-pw" />;
  const TITLE = { phone: 'Sign in with your mobile number', pw: 'Sign in with a password', code: 'Sign in with a code', mail: 'Create an account', reset: 'Forgotten password' };
  return (
    <Card style={{ gap: S.lg }}>
      {sms || mode === 'reset' || mode === 'code' ? <Txt t="head">{TITLE[mode]}</Txt> : <Seg options={[['pw', 'Sign in'], ['mail', 'Create an account']]} value={mode} onChange={go} />}
      {mode === 'pw' ? <><Field label="Login name, email or phone" value={f.id} onChangeText={put('id')} autoCapitalize="none" maxLength={120} testID="c-id" />{secret('Password')}<Btn kind="main" title="Sign in" busy={busy} onPress={password} testID="c-signin" /></> : null}
      {mode !== 'pw' && step === 1 ? <>
        <Field label={mode === 'phone' ? 'Mobile number' : mode === 'mail' ? 'Email' : sms ? 'Email or phone number' : 'Email'} value={f.to} onChangeText={(t) => put('to')(latin(t))} autoCapitalize="none" keyboardType={mode === 'phone' ? 'phone-pad' : 'email-address'} maxLength={120} placeholder={mode === 'phone' ? '98XXXXXXXX' : undefined} hint={mode === 'phone' ? 'A 6-digit code comes by SMS. For someone new, the same code makes the account.' : mode === 'reset' ? 'A code comes there, then you choose a new password.' : 'A 6-digit code comes there.'} testID="c-to" />
        <Btn kind="main" title="Send the code" busy={busy} onPress={sendCode} testID="c-send" />
      </> : null}
      {mode !== 'pw' && step === 2 ? <>
        <Field label="The 6-digit code" value={f.code} onChangeText={put('code')} keyboardType="number-pad" maxLength={6} textContentType="oneTimeCode" testID="c-code" />
        {isNew && PURPOSE[mode] === 'login' ? <><Field label="Name (optional)" value={f.name} onChangeText={put('name')} maxLength={80} />{friend}</> : null}
        <Btn kind="main" title={PURPOSE[mode] !== 'login' ? 'Check the code' : isNew ? 'Create the account' : 'Sign in'} busy={busy} onPress={checkCode} testID="c-check" />
        <Btn kind="quiet" title="Send a new code" onPress={() => setStep(1)} />
      </> : null}
      {step === 3 ? <>
        {mode === 'mail' ? <Field label="Login name (optional)" value={f.user} onChangeText={put('user')} autoCapitalize="none" maxLength={60} hint="The email works too." /> : null}
        {secret(mode === 'reset' ? 'New password' : 'Password', 'At least 4 characters.')}
        {mode === 'mail' ? <><Field label="Name (optional)" value={f.name} onChangeText={put('name')} maxLength={80} testID="c-name" /><Field label="Phone, for the points" value={f.phone} onChangeText={(t) => put('phone')(latin(t))} keyboardType="phone-pad" maxLength={20} placeholder="98XXXXXXXX" testID="c-phone" />{friend}</> : null}
        <Btn kind="main" title={mode === 'reset' ? 'Save and sign in' : 'Create the account'} busy={busy} onPress={finish} testID="c-finish" />
      </> : null}
      {msg ? <Notice tone="ok" text={msg} /> : null}
      {err ? <Notice tone="bad" text={err} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {mode === 'phone' ? <Btn kind="quiet" small title="Use a password or email" onPress={() => go('pw')} /> : null}
        {mode === 'phone' ? <Btn kind="quiet" small title="New account with an email" onPress={() => go('mail')} /> : null}
        {mode === 'pw' ? <Btn kind="quiet" small title="Forgotten password" onPress={() => go('reset')} testID="c-forgot" /> : null}
        {mode === 'pw' ? <Btn kind="quiet" small title="Sign in with a code" onPress={() => go(sms ? 'phone' : 'code')} testID="c-bycode" /> : null}
        {['reset', 'code'].includes(mode) || (sms && mode === 'mail') ? <Btn kind="quiet" small title="Back to sign in" onPress={() => go(sms ? 'phone' : 'pw')} /> : null}
      </View>
    </Card>
  );
}
