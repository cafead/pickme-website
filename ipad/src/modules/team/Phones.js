// The staff app: the version everyone has, the one she is testing, and what each phone runs. A new version reaches the other
// phones only when she says so (owner, 1 Dec 2026).
import React from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { BASE, post, put } from '../../core/api';
import { change, refresh, useLive } from '../../core/live';
import { ago, plural } from '../../core/format';
import { shareText } from '../../core/out';
import { act, ask, Btn, Chips, Columns, Empty, Icons as I, Load, Pill, Row, Screen, Section, Txt } from '../../ui';
import { ROLE, VERSIONS } from './data';

const person = (l) => (l.id === 'owner' ? 'Your phone' : l.name.replace(/ \([^)]*\)$/, ''));
export default function Phones({ back }) {
  const live = useLive(VERSIONS, 60);
  return (
    <Screen title="Phones and versions" note="The Pick Me Cafe Staff app" back={back} live={live} testID="phones">
      <Load of={live} rows={5}>{(d) => <Columns share={1.2} left={<>{d.testing ? <Testing d={d} /> : null}<List d={d} /></>} right={<><Released d={d} /><Testers d={d} /></>} />}</Load>
    </Screen>
  );
}
const Notes = ({ list }) => (list && list.length ? <View style={{ gap: S.xs }}>{list.map((n) => <View key={n} style={{ flexDirection: 'row', gap: S.sm }}><Txt t="small" c="faint">•</Txt><Txt t="small" c="soft" style={{ flex: 1 }}>{n}</Txt></View>)}</View> : null);

function Testing({ d }) {
  const v = d.testing;
  const release = async () => {
    if (await ask(`Release version ${v.version} to everyone?`, `Every staff and rider phone is offered it now${d.phones.length ? ` (${plural(d.phones.length, 'phone')})` : ''}. This cannot be taken back: a phone cannot go to an older version.`, `Release ${v.version}`, { bad: false, no: 'Not yet' })) { await act(() => post('/api/admin/team/release', { build: v.build }), `Version ${v.version} goes to everyone`); refresh(VERSIONS); }
  };
  const on = d.phones.filter((p) => p.build === v.build);
  return (
    <Section title={`Version ${v.version} is waiting for your test`} right={<Pill text="Test phones only" tone="blue" />} testID="testing">
      <Txt t="body" c="soft">{on.length ? `${on.map((p) => p.login).join(', ')} already ${on.length === 1 ? 'has' : 'have'} it.` : 'No phone has it yet. Open the staff app on a test phone to get it.'} Try it there first; the other phones keep version {d.released.version} until you release it.</Txt>
      <Notes list={v.notes} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <Btn kind="main" icon={I.Send} title={`Release ${v.version} to everyone`} onPress={release} testID="release" />
        {v.url ? <Btn icon={I.Share} title="Share the test app" onPress={() => act(() => shareText(`Pick Me Cafe Staff ${v.version} (test, Android)`, v.url))} /> : null}
      </View>
    </Section>
  );
}
function List({ d }) {
  return (
    <Section title="Phones" note="Seen in the last 45 days" gap={S.xs}>
      {d.phones.length ? <View>{d.phones.map((p, i) => (
        <Row key={`${p.id}${p.platform}`} icon={I.Phone} tone={p.behind ? 'warn' : undefined} last={i === d.phones.length - 1} lines={3} title={p.login}
          sub={[p.phone || (p.platform === 'ios' ? 'iPhone' : 'Android phone'), p.os ? `${p.platform === 'ios' ? 'iOS' : 'Android'} ${p.os}` : '', p.platform === 'ios' ? 'updates from the App Store' : p.auto === 'yes' ? 'updates by itself' : p.auto === 'no' ? 'asks before an update' : '', p.openNow ? 'open now' : `opened ${ago(p.at)}`].filter(Boolean).join(', ')}
          right={<Pill text={p.behind ? `${p.version}, older` : p.version} tone={p.behind ? 'warn' : 'ok'} />} />))}</View>
        : <Empty icon={I.Phone} title="No phone has opened the staff app lately" text="A phone shows here when someone opens the app on it." />}
    </Section>
  );
}
function Released({ d }) {
  return (
    <Section title={`Version ${d.released.version} is for everyone`} note={d.testing ? '' : 'Nothing new is waiting'}>
      <Notes list={d.released.notes} />
      <Btn icon={I.Share} title="Share the app for a new phone" onPress={() => act(() => shareText('Pick Me Cafe Staff, the app for Android', `${BASE}/staff-app`))} style={{ alignSelf: 'flex-start' }} />
    </Section>
  );
}
function Testers({ d }) {
  const save = (ids) => act(async () => { change(VERSIONS, (x) => ({ ...x, testers: ids })); try { await put('/api/admin/team/testers', { ids }); } finally { refresh(VERSIONS); } }, 'Saved');
  return (
    <Section title="Test phones" note="A new version comes to these logins first">
      <Chips many value={d.testers} onChange={save} options={d.logins.map((l) => [l.id, l.role === 'driver' ? `${person(l)} (${ROLE.driver.toLowerCase()})` : person(l)])} />
      {d.testers.length ? null : <Txt t="small" c="warn">Nobody tests now. Choose at least one phone, or a new version is offered to no one.</Txt>}
    </Section>
  );
}
