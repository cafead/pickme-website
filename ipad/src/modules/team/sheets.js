// The short jobs of this part: a phone number, a name, a new password, and the link an owner chooses a password with.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { S } from '../../core/theme';
import { shareText, whatsapp } from '../../core/out';
import { act, Btn, Card, Field, IconBtn, Icons as I, Sheet, toast, Txt } from '../../ui';
import { latin } from '../orders/digits';

const digits = (v) => String(v || '').replace(/\D/g, '');
export const phoneFault = (v) => (digits(v) && digits(v).length < 7 ? 'This number looks too short. Check it once more.' : '');

// The box for a password: it can be shown, because she types it for someone else.
export function PasswordField({ value, onChange, label = 'New password', hint, error, ...rest }) {
  const [show, setShow] = useState(false);
  return <Field label={label} hint={hint} error={error} value={value} onChangeText={onChange} secureTextEntry={!show} autoCapitalize="none" autoCorrect={false} spellCheck={false} textContentType="newPassword" right={<IconBtn icon={show ? I.EyeOff : I.Eye} label={show ? 'Hide the password' : 'Show the password'} onPress={() => setShow(!show)} />} {...rest} />;
}
// Starts from what is saved each time the sheet opens.
function useDraft(open, from) { const [v, setV] = useState(from); const [fault, setFault] = useState(''); useEffect(() => { if (open) { setV(from); setFault(''); } }, [open]); return [v, (x) => { setV(x); setFault(''); }, fault, setFault]; } // eslint-disable-line react-hooks/exhaustive-deps
function useBusy() { const [busy, set] = useState(false); return [busy, async (run) => { set(true); try { return await run(); } finally { set(false); } }]; }

export function PhoneSheet({ open, p, onClose, save }) {
  const [v, setV, fault, setFault] = useDraft(open, p.phone || '');
  const [busy, wait] = useBusy();
  const go = async () => { const f = phoneFault(v); if (f) { setFault(f); return; } if (await wait(() => save(v.trim()))) onClose(); };
  return <Sheet open={open} onClose={onClose} title="Phone number" action="Save" onAction={go} busy={busy}><Field label={`${p.name}'s phone number`} value={v} onChangeText={(t) => setV(latin(t))} error={fault} keyboardType="phone-pad" autoFocus hint={p.role === 'driver' ? 'Customers call this number about their delivery' : 'For Call and WhatsApp in this app'} testID="phone" /></Sheet>;
}
export function NameSheet({ open, p, onClose, save }) {
  const [v, setV, fault, setFault] = useDraft(open, p.name);
  const [busy, wait] = useBusy();
  const go = async () => { if (!v.trim()) { setFault('Write the name first.'); return; } if (await wait(() => save(v.trim()))) onClose(); };
  return <Sheet open={open} onClose={onClose} title="Name" action="Save" onAction={go} busy={busy}><Field label="Name" value={v} onChangeText={setV} error={fault} autoCapitalize="words" autoFocus testID="name" /></Sheet>;
}
export function PasswordSheet({ open, p, least, onClose, save }) {
  const [v, setV, fault, setFault] = useDraft(open, '');
  const [busy, wait] = useBusy();
  const go = async () => {
    if (v.length < least) { setFault(`It needs at least ${least} characters.`); return; }
    try { await wait(() => save(v)); toast(`Saved. Tell ${p.name} the new password.`); onClose(); } catch (e) { setFault(e.message); }
  };
  return (
    <Sheet open={open} onClose={onClose} title={`New password for ${p.name.split(' ')[0]}`} action="Save" onAction={go} busy={busy}>
      <PasswordField value={v} onChange={setV} error={fault} hint={`At least ${least} characters`} autoFocus testID="password" />
      <Txt t="small" c="soft">{p.name} is signed out on every phone and signs in again with this password. Nobody can look it up later, so pass it on now.</Txt>
    </Sheet>
  );
}

const say = (link) => `Pick Me Cafe owner login: choose your password here ${link}`;
export function LinkCard({ link, name }) {
  return (
    <>
      <Txt t="body" c="soft">Send this link to {name}. It opens a page where {name} chooses a password that nobody else knows. It works once and for 3 days.</Txt>
      <Card><Txt t="strong" selectable testID="link">{link}</Txt></Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <Btn kind="main" icon={I.MessageCircle} title="Send by WhatsApp" onPress={() => act(() => whatsapp('', say(link)))} />
        <Btn icon={I.Copy} title="Copy the link" onPress={() => act(() => Clipboard.setStringAsync(link), 'Copied')} testID="copy-link" />
        <Btn icon={I.Share} title="Share" onPress={() => act(() => shareText(say(link)))} />
      </View>
    </>
  );
}
export function LinkSheet({ link, name, onClose }) { return <Sheet open={Boolean(link)} onClose={onClose} title="Password link">{link ? <LinkCard link={link} name={name} /> : null}</Sheet>; }
