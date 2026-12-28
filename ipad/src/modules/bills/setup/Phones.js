// Which phone rings first for an online order, every phone that can ring, and duty by the clock.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../../core/theme';
import { post, put } from '../../../core/api';
import { refresh, useLive } from '../../../core/live';
import { ago } from '../../../core/format';
import { useNav } from '../../../nav/context';
import { act, Btn, Chips, Columns, Empty, Load, Pill, Section, Stepper, toast, Toggle, Txt, Line, Icons as I } from '../../../ui';
import { saveNow } from './draft';

const RING = '/api/admin/first-ring';
const wait = (n) => (n < 60 ? `${n} seconds` : n % 60 ? `${Math.floor(n / 60)} min ${n % 60} s` : `${n / 60} min`);
export default function PhonesSetup({ setup }) {
  const live = useLive(RING, 20);
  const { go } = useNav();
  const flip = (k) => (v) => act(() => saveNow({ [k]: v }), v ? 'Switched on' : 'Switched off');
  return (
    <Columns at={720} share={1.2}
      left={<>
        <Load of={live} rows={3}>{(r) => <First r={r} />}</Load>
        <Section title="Phones that can ring" note="Signed in to the staff app, with notifications allowed"><Load of={live} rows={3}>{(r) => <Phones r={r} />}</Load></Section>
      </>}
      right={<>
        <Section title="Working hours and sound">
          <View>
            <Toggle title="On duty by the clock" note="Staff and rider phones are on duty from opening to closing, and cannot switch off" value={setup.autoHours !== false} onChange={flip('autoHours')} />
            <Toggle title="Ring on silent too" note="Orders ring at the alarm's volume, also when a phone is on silent" value={setup.loudAll !== false} onChange={flip('loudAll')} last />
          </View>
        </Section>
        <Section title="The staff app"><Txt t="small" c="soft">Which phone has which version, and giving a new version to everyone.</Txt><Btn icon={I.ShieldCheck} title="Phones and versions" onPress={() => go('team')} style={{ alignSelf: 'flex-start' }} /></Section>
      </>}
    />
  );
}
function First({ r }) {
  const [v, setV] = useState({ staffId: r.staffId, sec: r.sec, driver: r.driver });
  const changed = v.staffId !== r.staffId || v.sec !== r.sec || v.driver !== r.driver;
  const save = () => act(async () => { await put(RING, v); await refresh(RING); return true; }, 'Saved. It counts from the next order.');
  return (
    <Section title="Rings first" note="A new online order rings this login's phone, then all the others">
      <Chips value={v.staffId} onChange={(staffId) => setV({ ...v, staffId })} options={[['', 'All at once'], ...r.logins.map((l) => [l.id, l.name.replace(/ \([^)]*\)$/, '')])]} />
      {v.staffId ? <>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><Txt>The others wait</Txt><Txt t="small" c="faint">{wait(v.sec)}</Txt></View><Stepper value={v.sec / 15} min={1} max={40} label="waiting time" onChange={(n) => setV({ ...v, sec: n * 15 })} /></View>
        <Toggle title="The rider's phone waits too" value={v.driver} onChange={(driver) => setV({ ...v, driver })} last />
        {!changed && r.staffId ? <Pill tone={r.ringing ? 'ok' : 'warn'} icon={r.ringing ? I.CircleCheck : I.TriangleAlert} text={r.ringing ? 'Signed in and on duty' : 'Not signed in or off duty: all ring at once'} /> : null}
      </> : <Txt t="small" c="soft">Every staff phone rings the moment an order comes in.</Txt>}
      {changed ? <View style={{ flexDirection: 'row', gap: S.sm }}><Btn kind="main" title="Save who rings first" onPress={save} testID="ring-save" /><Btn kind="quiet" title="Undo" onPress={() => setV({ staffId: r.staffId, sec: r.sec, driver: r.driver })} /></View> : null}
    </Section>
  );
}
function Phones({ r }) {
  const test = (p) => act(async () => { const a = await post('/api/admin/phones/test-ring', { id: p.id }); refresh(RING); if (a.ok) toast(`${p.login}'s phone was rung. It should be ringing now.`); else toast(a.error || 'The ring did not go through.', 'bad'); return true; });
  if (!r.phones.length) return <Empty icon={I.Phone} title="No phone can ring yet" text="Open the staff app on a phone, sign in and allow notifications. It shows here by itself." />;
  return (
    <View>
      {r.phones.map((p, i) => (
        <View key={p.id || i}>
          <View style={{ paddingVertical: S.md, gap: S.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
              <View style={{ flex: 1 }}><Txt t="strong">{p.login}</Txt><Txt t="small" c="soft">{[p.kind === 'driver' ? 'Rider' : '', p.platform === 'ios' ? 'iPhone' : 'Android', p.app, p.tone && `ringtone ${p.tone}`].filter(Boolean).join(', ')}</Txt></View>
              <Btn small icon={I.Bell} title="Test ring" label={`Test ring on ${p.login}'s phone`} onPress={() => test(p)} testID={`ring-${i}`} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.xs }}>
              {p.staffId === r.staffId ? <Pill tone="gold" text="Rings first" /> : null}
              <Pill tone={p.onDuty ? 'ok' : 'bad'} text={p.onDuty ? 'On duty' : 'Off duty, silent'} />
              {p.openNow ? <Pill tone="blue" text="App open now" /> : null}
            </View>
            <Txt t="small" c={p.lastRing && !p.lastRing.ok ? 'bad' : 'faint'}>{p.lastRing ? p.lastRing.ok ? `Last ring reached ${p.platform === 'ios' ? 'Apple' : 'Google'} ${ago(p.lastRing.at)}` : `Last ring failed ${ago(p.lastRing.at)}${p.lastRing.err ? `: ${p.lastRing.err}` : ''}` : `Not rung lately. Signed in ${ago(p.at)}`}</Txt>
          </View>
          {i < r.phones.length - 1 ? <Line /> : null}
        </View>))}
    </View>
  );
}
