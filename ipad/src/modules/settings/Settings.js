import React from 'react';
import { View } from 'react-native';
import { S, useLook } from '../../core/theme';
import { useSession } from '../../core/session';
import { refresh, useLive } from '../../core/live';
import { post } from '../../core/api';
import { unsaved } from '../../core/drafts';
import { useNotes } from '../../core/notes';
import { useOutbox } from '../../core/outbox';
import { useUnsent } from '../chats/outbox';
import { ago, dayName, dayOf } from '../../core/format';
import { VERSION } from '../../core/version';
import { fixedAt } from '../../core/renew';
import { act, ask, Btn, Load, Row, Screen, Section, Seg, Txt, Icons as I } from '../../ui';

export default function Settings() {
  const { look, setLook } = useLook();
  const { name, signOut } = useSession();
  const devices = useLive('/api/admin/ipad/devices', 120);
  const unsent = useNotes().waiting + useUnsent() + useOutbox().filter((r) => r.body.kind !== 'crash').length;
  const leave = async () => { const open = await unsaved().catch(() => []); if (await ask('Sign out of this iPad?', `${unsent ? `${unsent} not sent yet will be lost. ` : ''}${open.length ? `What you have not saved (${open.join(', ')}) stays on this iPad for you. ` : ''}To come back, the admin password is needed again.`, 'Sign out', { no: 'Stay signed in' })) await signOut(); };
  const out = async (d) => { if (await ask(`Sign out ${d.device}?`, 'That iPad shows nothing of the cafe any more until someone signs in there again.', 'Sign it out', { no: 'Leave it' })) { await act(() => post(`/api/admin/ipad/devices/${d.id}/out`), 'Signed out'); refresh('/api/admin/ipad/devices'); } };
  const [older, setOlder] = React.useState(false);
  const used = (r) => Date.now() - Date.parse(r.seen || r.at) < 30 * 864e5;
  return (
    <Screen title="Settings" note={`Signed in as ${name}`} live={devices}>
      <Section title="Look" note="The first choice turns dark whenever the iPad itself does">
        <Seg value={look} onChange={setLook} options={[['auto', 'Same as the iPad'], ['light', 'White and gold'], ['dark', 'Dark']]} />
        <Txt t="small" c="faint">Text follows the size chosen in the iPad's own settings, under Display and Brightness.</Txt>
      </Section>
      <Section title="iPads signed in" note="If an iPad is lost, sign it out here or in the website's admin">
        <Load of={devices} rows={1}>{(d) => { const now = d.rows.filter((r) => r.id === d.here || used(r)); const list = older ? d.rows : now; const more = d.rows.length - now.length; return <View>{list.map((r, i) => <Row key={r.id} icon={I.Tablet} title={`${r.device}${r.id === d.here ? ' (this one)' : ''}`} sub={`${r.name}${r.version ? `, app ${r.version}` : ''}. Signed in ${dayName(dayOf(r.at)).replace(/^(Today|Yesterday)$/, (w) => w.toLowerCase())}, last opened ${ago(r.seen || r.at)}`} last={i === list.length - 1} right={r.id === d.here ? null : <Btn small kind="quiet" title="Sign out" label={`Sign out ${r.device}`} onPress={() => out(r)} />} />)}{more ? <Btn small kind="quiet" title={older ? 'Hide the ones not used for a month' : `Show ${more} not used for a month`} onPress={() => setOlder(!older)} style={{ alignSelf: 'flex-start' }} /> : null}</View>; }}</Load>
      </Section>
      <Section title="This iPad">
        <Txt t="small" c="soft">The app asks for your finger each time it opens. You sign in only once.</Txt>
        <Btn kind="bad" icon={I.LogOut} title="Sign out of this iPad" onPress={leave} style={{ alignSelf: 'flex-start' }} testID="sign-out" />
      </Section>
      <Txt t="small" c="faint" center style={{ paddingTop: S.sm }}>Pick Me Owner {VERSION}{fixedAt() ? `, with the fixes of ${dayName(dayOf(fixedAt())).replace(/^(Today|Yesterday)$/, (w) => w.toLowerCase())}` : ''}</Txt>
    </Screen>
  );
}
