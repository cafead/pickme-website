// Her own login: photo, password, the iPads that are signed in, signing everybody out, and how the key for Fonepay stands.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { del, post } from '../../core/api';
import { refresh, useLive } from '../../core/live';
import { useSession } from '../../core/session';
import { choosePhoto, sendPhoto } from '../../core/photo';
import { adLabel, ago, dayOf, plural } from '../../core/format';
import { useNav } from '../../nav/context';
import { act, ask, Btn, Columns, Field, Icons as I, Load, Pic, Pill, Row, Screen, Section, Sheet, toast, Txt } from '../../ui';
import { IPADS, OWNERS } from './data';
import { PasswordField } from './sheets';
import { changePassword, signOutEverywhere } from './safe';

const ME = '/api/auth/me', KEY = '/api/admin/fonepay-key';

export default function Security({ back }) {
  const me = useSession();
  const [sheet, setSheet] = useState('');
  return (
    <Screen title="Your password and safety" note={`Signed in as ${me.name}`} back={back} testID="security">
      <Columns share={1} left={<>
        <Photo name={me.name} />
        <Section title="Your password" note={me.second ? 'For your owner login' : 'For the website\'s admin page and this app'}>
          <Btn icon={I.Key} title="Change your password" onPress={() => setSheet('password')} style={{ alignSelf: 'flex-start' }} testID="change-password" />
        </Section>
        <Section title="Sign out everywhere" note="When a phone is lost, or someone knows a password who should not">
          <Btn kind="bad" icon={I.LogOut} title="Sign everybody out" onPress={() => setSheet('out')} style={{ alignSelf: 'flex-start' }} testID="everybody-out" />
        </Section>
      </>} right={<><Pads /><Fonepay /></>} />
      <ChangeOwn open={sheet === 'password'} me={me} onClose={() => setSheet('')} />
      <EverybodyOut open={sheet === 'out'} me={me} onClose={() => setSheet('')} />
    </Screen>
  );
}

function Photo({ name }) {
  const live = useLive(ME, 0);
  const uri = live.data ? live.data.photo : '';
  const take = (camera) => act(async () => { const p = await choosePhoto({ camera, side: 800, edit: true }); if (!p) return; await sendPhoto(p, '/api/desk/me/photo'); await refresh(ME); toast('Saved'); });
  const drop = () => act(async () => { await del('/api/desk/me/photo'); await refresh(ME); }, 'Removed');
  return (
    <Section title="Your photo" note="Staff see it beside your name in the staff app">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
        <Pic uri={uri} size={72} round icon={I.User} />
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          <Btn icon={I.Image} title={uri ? 'Choose another' : 'Choose a photo'} label={`Choose a photo for ${name}`} onPress={() => take(false)} testID="my-photo" />
          <Btn icon={I.Camera} title="Take one" onPress={() => take(true)} />
          {uri ? <Btn kind="quiet" title="Remove" onPress={drop} testID="drop-photo" /> : null}
        </View>
      </View>
    </Section>
  );
}

const BEFORE = 'Every phone, iPad and browser is signed out: staff, the rider, the other owner, and customers in their accounts too. Each signs in again with the usual password.';
function ChangeOwn({ open, me, onClose }) {
  const least = me.second ? 6 : 8;
  const [d, setD] = useState({ current: '', next: '' });
  const [fault, setFault] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => { setD((x) => ({ ...x, [k]: v })); setFault({}); };
  const close = () => { setD({ current: '', next: '' }); setFault({}); onClose(); };
  const save = async () => {
    if (!d.current) { setFault({ current: 'Type the password you use now.' }); return; }
    if (d.next.length < least) { setFault({ next: `It needs at least ${least} characters.` }); return; }
    setBusy(true);
    try { await changePassword({ ...me, ...d }); close(); toast('Your password is changed'); } catch (e) { setFault(e.status === 401 ? { current: 'That is not the password in use now. Try it again.' } : { next: e.message }); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={close} title="Change your password" action="Change" onAction={save} busy={busy}>
      <PasswordField label="Password now" value={d.current} onChange={set('current')} error={fault.current} textContentType="password" autoFocus testID="pw-now" />
      <PasswordField label="New password" value={d.next} onChange={set('next')} error={fault.next} hint={`At least ${least} characters`} testID="pw-next" />
      <Txt t="small" c="soft">{me.second ? 'You stay signed in here and on your phone.' : `${BEFORE} This iPad stays signed in.`}</Txt>
    </Sheet>
  );
}
function EverybodyOut({ open, me, onClose }) {
  const owners = useLive(me.second ? OWNERS : null, 0);
  const mine = ((owners.data || []).find((o) => o.name === me.name) || {}).username || '';
  const [typed, setTyped] = useState(null);
  const [password, setPassword] = useState('');
  const [fault, setFault] = useState('');
  const [busy, setBusy] = useState(false);
  const username = me.second ? (typed === null ? mine : typed).trim().toLowerCase() : '';
  const close = () => { setPassword(''); setFault(''); onClose(); };
  const go = async () => {
    if (!password) { setFault('Type your password first.'); return; }
    if (!await ask('Sign everybody out now?', BEFORE, 'Sign everybody out', { no: 'Not now' })) return;
    setBusy(true);
    try { await signOutEverywhere({ username, password, signIn: me.signIn }); close(); toast('Everybody is signed out, except this iPad'); } catch (e) { setFault(e.status === 401 && !me.second ? 'That is not the right password. Try it again.' : e.message); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={close} title="Sign everybody out" action="Sign out" onAction={go} busy={busy}>
      <Txt t="body">{BEFORE}</Txt>
      <Txt t="body" c="soft">Passwords stay as they are. If someone knows one who should not, change that one as well. With your password this iPad signs itself in again.</Txt>
      {me.second ? <Field label="Your login ID" value={typed === null ? mine : typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false} /> : null}
      <PasswordField label="Your password" value={password} onChange={(v) => { setPassword(v); setFault(''); }} error={fault} textContentType="password" testID="out-pw" />
    </Sheet>
  );
}

function Pads() {
  const live = useLive(IPADS, 60);
  const [all, setAll] = useState(false);
  const old = (r, here) => r.id !== here && Date.now() - Date.parse(r.seen || r.at) > 30 * 864e5;
  const out = async (d) => { if (await ask(`Sign out ${d.device}?`, 'That iPad shows nothing of the cafe any more until someone signs in there again.', 'Sign it out', { no: 'Leave it' })) { await act(() => post(`${IPADS}/${d.id}/out`), 'Signed out'); refresh(IPADS); } };
  return (
    <Section title="iPads signed in" note="Lost one? Sign it out here at once." gap={S.xs} testID="ipads">
      <Load of={live} rows={2}>{(d) => { const rows = all ? d.rows : d.rows.filter((r) => !old(r, d.here)); const more = d.rows.length - rows.length; return <View>{rows.map((r, i) => <Row key={r.id} icon={I.ShieldCheck} title={r.device} sub={`${r.name}, last opened ${ago(r.seen || r.at)}`} last={i === rows.length - 1} right={r.id === d.here ? <Pill text="This one" tone="gold" style={{ alignSelf: 'center' }} /> : <Btn small kind="quiet" title="Sign out" label={`Sign out ${r.device}`} onPress={() => out(r)} />} />)}{more ? <Btn icon={I.ChevronDown} title={`Show ${plural(more, 'older one', 'older ones')}`} onPress={() => setAll(true)} style={{ alignSelf: 'flex-start', marginTop: S.sm }} testID="old-ipads" /> : null}</View>; }}</Load>
    </Section>
  );
}

// How the key stands; making it, sending it to the bank and testing it are on the Fonepay page of Money.
function Fonepay() {
  const { go } = useNav();
  const live = useLive(KEY, 300);
  return (
    <Section title="Key for Fonepay" note="The bank needs it for a QR that already has the amount" testID="fonepay">
      <Load of={live} rows={1}>{(k) => <Row icon={I.Key} tone={k.publicKeyPem ? 'ok' : undefined} title={k.publicKeyPem ? 'The key is ready' : 'There is no key yet'} sub={k.publicKeyPem ? `Made on ${adLabel(dayOf(k.createdAt))}` : 'It is made once, under Money'} right={<Btn small title="Open Fonepay" onPress={() => go('money', 'fonepay')} />} last />}</Load>
    </Section>
  );
}
