// When the phones are on duty, which one rings first for a new order, and whether each phone can ring at all.
import React from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post, put } from '../../core/api';
import { change, refresh, useLive } from '../../core/live';
import { useContent } from '../../core/content';
import { ago, t12 } from '../../core/format';
import { useNav } from '../../nav/context';
import { act, Btn, Chips, Columns, Empty, Icons as I, Load, Pill, Row, Screen, Section, Toggle, Txt } from '../../ui';
import { RING } from './data';

const SETUP = '/api/desk/bill-setup';
const SECS = [15, 30, 60, 120, 300];
const inWords = (s) => (s < 60 ? `${s} seconds` : s % 60 ? `${s} seconds` : `${s / 60} minute${s === 60 ? '' : 's'}`);
const TONES = { classic: 'Classic', bell: 'Bell', chime: 'Chime', phone: 'Phone', loud: 'Loud' };

export default function Ringing({ back }) {
  const { go } = useNav();
  const ring = useLive(RING, 30); const setup = useLive(SETUP, 120); const web = useContent();
  const b = web.data && web.data.brand;
  const saveRing = (patch) => { const next = { staffId: ring.data.staffId, sec: ring.data.sec, driver: ring.data.driver, ...patch }; return act(async () => { change(RING, (d) => ({ ...d, ...patch })); try { await put(RING, next); } finally { refresh(RING); } }, 'Saved'); };
  const saveSetup = (patch) => act(async () => { change(SETUP, (d) => ({ ...d, ...patch })); try { await put('/api/admin/bill-setup', patch); } finally { refresh(SETUP); } }, 'Saved');
  return (
    <Screen title="Working hours and ringing" back={back} live={[ring, setup]} testID="ringing">
      <Columns share={1} left={<>
        <Section title="Working hours" note={b ? `The cafe is open from ${t12(b.open)} to ${t12(b.close)}` : ' '} action="Change" onAction={() => go('site', 'main', { panel: 'brand', stamp: Date.now() })} gap={S.xs}>
          <Load of={setup} rows={2}>{(d) => <View>
            <Toggle title="On duty by the clock" note="Staff and rider phones go on duty at opening time and off at closing time. In between nobody can switch their phone off." value={d.autoHours !== false} onChange={(v) => saveSetup({ autoHours: v })} />
            <Toggle title="Ring on silent too" note="A new order sounds like an alarm clock, also when the phone is on silent" value={d.loudAll !== false} onChange={(v) => saveSetup({ loudAll: v })} last />
          </View>}</Load>
        </Section>
        <Section title="Which phone rings first" note="For new orders from the website and the app">
          <Load of={ring} rows={2}>{(d) => <View style={{ gap: S.md }}>
            <Chips value={d.staffId} onChange={(v) => saveRing({ staffId: v })} options={[['', 'All at once'], ...d.logins.map((l) => [l.id, l.id === 'owner' ? 'Your phone' : l.name.replace(/ \([^)]*\)$/, '')])]} />
            {d.staffId ? <>
              <Txt t="small" c="soft">If nobody receives the order, all the other phones ring after</Txt>
              <Chips value={d.sec} onChange={(v) => saveRing({ sec: v })} options={[...new Set([...SECS, d.sec])].sort((x, y) => x - y).map((s) => [s, inWords(s)])} />
              <Toggle title="The rider waits too" note="A delivery goes to the rider only when the counter has received it, or after that time" value={d.driver} onChange={(v) => saveRing({ driver: v })} last />
              {d.ringing ? null : <Txt t="small" c="warn">That phone is off duty or not signed in to the staff app just now, so every phone rings at once.</Txt>}
            </> : <Txt t="small" c="soft">Every phone on duty rings for a new order.</Txt>}
          </View>}</Load>
        </Section>
      </>} right={<Section title="Phones that can ring" note="Each phone with the staff app, and its last ring" gap={S.xs}>
        <Load of={ring} rows={3} empty={(d) => (d.phones.length ? null : <Empty icon={I.Bell} title="No phone can ring yet" text="Someone signs in to the staff app and allows notifications, then the phone shows here." />)}>{(d) => <View>{d.phones.map((p, i) => <Phone key={p.id} p={p} last={i === d.phones.length - 1} />)}</View>}</Load>
      </Section>} />
    </Screen>
  );
}
function Phone({ p, last }) {
  const test = async () => { const r = await act(() => post('/api/admin/phones/test-ring', { id: p.id })); if (r) { if (r.ok) await act(async () => {}, `Sent. ${p.login} should ring now.`); else await act(async () => { throw new Error(`The ring did not go out: ${r.error || 'no answer'}`); }); refresh(RING); } };
  const r = p.lastRing;
  return (
    <Row icon={I.Phone} tone={r && !r.ok ? 'bad' : undefined} last={last} lines={3} title={p.login} style={{ alignItems: 'flex-start' }}
      sub={[p.app, p.tone ? `${TONES[p.tone] || p.tone} ringtone` : '', r ? `rang ${ago(r.at)}${r.ok ? '' : `, not sent: ${r.err}`}` : 'not rung since the last restart'].filter(Boolean).join(', ')}
      right={<View style={{ alignItems: 'flex-end', gap: S.sm }}><Pill text={p.onDuty ? 'On duty' : 'Off duty'} tone={p.onDuty ? 'ok' : 'plain'} /><Btn small title="Test ring" label={`Test ring on ${p.login}'s phone`} onPress={test} testID="test-ring" /></View>} />
  );
}
