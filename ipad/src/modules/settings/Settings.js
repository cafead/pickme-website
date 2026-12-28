import React from 'react';
import { View } from 'react-native';
import { S, useLook } from '../../core/theme';
import { useSession } from '../../core/session';
import { refresh, useLive } from '../../core/live';
import { post } from '../../core/api';
import { useNotes } from '../../core/notes';
import { useOutbox } from '../../core/outbox';
import { ago } from '../../core/format';
import { VERSION } from '../../core/version';
import { act, ask, Btn, Load, Row, Screen, Section, Seg, Txt, Icons as I } from '../../ui';

export default function Settings() {
  const { look, setLook } = useLook();
  const { name, signOut } = useSession();
  const devices = useLive('/api/admin/ipad/devices', 120);
  const unsent = useNotes().waiting + useOutbox().filter((r) => r.body.kind !== 'crash').length;
  const leave = async () => { if (await ask('Sign out of this iPad?', `${unsent ? `${unsent} not sent yet will be lost. ` : ''}To come back, the admin password is needed again.`, 'Sign out', { no: 'Stay signed in' })) await signOut(); };
  const out = async (d) => { if (await ask(`Sign out ${d.device}?`, 'That iPad shows nothing of the cafe any more until someone signs in there again.', 'Sign it out', { no: 'Leave it' })) { await act(() => post(`/api/admin/ipad/devices/${d.id}/out`), 'Signed out'); refresh('/api/admin/ipad/devices'); } };
  return (
    <Screen title="Settings" note={`Signed in as ${name}`} live={devices}>
      <Section title="Look" note="The first choice turns dark whenever the iPad itself does">
        <Seg value={look} onChange={setLook} options={[['auto', 'Same as the iPad'], ['light', 'White and gold'], ['dark', 'Dark']]} />
        <Txt t="small" c="faint">Text follows the size chosen in the iPad's own settings, under Display and Brightness.</Txt>
      </Section>
      <Section title="iPads signed in" note="If an iPad is lost, sign it out here or in the website's admin">
        <Load of={devices} rows={1}>{(d) => <View>{d.rows.map((r, i) => <Row key={r.id} icon={I.ShieldCheck} title={`${r.device}${r.id === d.here ? ' (this one)' : ''}`} sub={`${r.name}, last opened ${ago(r.seen || r.at)}`} last={i === d.rows.length - 1} right={r.id === d.here ? null : <Btn small kind="bad" title="Sign out" onPress={() => out(r)} />} />)}</View>}</Load>
      </Section>
      <Section title="This iPad">
        <Txt t="small" c="soft">The app asks for your finger each time it opens. You sign in only once.</Txt>
        <Btn kind="bad" icon={I.LogOut} title="Sign out of this iPad" onPress={leave} style={{ alignSelf: 'flex-start' }} testID="sign-out" />
      </Section>
      <Txt t="small" c="faint" center style={{ paddingTop: S.sm }}>Pick Me Owner {VERSION}</Txt>
    </Screen>
  );
}
