// "Report a problem" from the staff app: what the person wrote, on which phone, and the picture of the screen.
import React, { useEffect, useState } from 'react';
import { Image, Platform, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { R, S, useC } from '../../core/theme';
import { BASE, authHeader } from '../../core/api';
import { useLive } from '../../core/live';
import { ago, dayName, dayOf, time } from '../../core/format';
import { useNav } from '../../nav/context';
import { act, Bone, Btn, Columns, Empty, Icons as I, Load, Pill, Press, Row, Screen, Section, Sheet, Txt } from '../../ui';
import { PROBLEMS, useProblems, useProblemsRead } from './data';

const when = (iso) => `${dayName(dayOf(iso)).replace(/^(Today|Yesterday)$/, (w) => w.toLowerCase())}, ${time(iso)}`;
const firstLine = (r) => r.note || 'No words, only the report';
export default function Problems({ push, back }) {
  const { width } = useNav();
  const wide = width >= 880;
  const { live, mark } = useProblems();
  const [picked, setPicked] = useState('');
  useProblemsRead(live.data);
  const rows = live.data || [];
  const chosen = rows.find((r) => r.id === picked) || rows[0];
  const list = (
    <Section gap={S.xs}>
      <Load of={live} rows={4} empty={(d) => (d.length ? null : <Empty icon={I.CircleCheck} title="No problems reported" text="Staff can send one from the staff app, under More. The last 50 are kept here." />)}>{() => (
        <View>{rows.map((r, i) => <Row key={r.id} icon={I.Bug} tone={r.at > (mark || '') ? 'bad' : undefined} title={firstLine(r)} sub={`${r.name}, ${ago(r.at)}`} last={i === rows.length - 1} right={r.at > (mark || '') ? <Pill text="New" tone="bad" /> : null} onPress={() => (wide ? setPicked(r.id) : push('problem', { id: r.id }))} />)}</View>)}</Load>
    </Section>
  );
  return (
    <Screen title="Problems staff reported" note="Newest first" back={back} live={live} testID="problems">
      {wide && chosen ? <Columns share={0.8} left={list} right={<One key={chosen.id} id={chosen.id} />} /> : list}
    </Screen>
  );
}
export function Problem({ params, back }) {
  return <Screen title="Problem" back={back} testID="problem"><One id={params.id} /></Screen>;
}

function One({ id }) {
  const live = useLive(`${PROBLEMS}/${id}`, 0);
  const [log, setLog] = useState(false);
  const copy = (r) => act(() => Clipboard.setStringAsync([`Problem report ${r.id}`, `${r.name}, ${when(r.at)}`, [r.app, r.phone].filter(Boolean).join(', '), '', r.note, '', r.log].join('\n')), 'Copied');
  return (
    <Load of={live} rows={5}>{(r) => (
      <Section title={firstLine(r)} note={`${r.name}, ${when(r.at)}`} testID="report">
        <View><Row title="Phone" value={(r.phone || 'Not said').replace(/^android/, 'Android').replace(/^ios/, 'iOS')} /><Row title="App" value={r.app || 'Not said'} last /></View>
        {r.shot ? <Shot id={id} /> : <Txt t="small" c="faint">No picture was sent with it.</Txt>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          <Btn icon={I.Copy} title="Copy the whole report" onPress={() => copy(r)} />
          {r.log ? <Btn kind="quiet" title="See the technical lines" onPress={() => setLog(true)} testID="see-log" /> : null}
        </View>
        <Sheet open={log} onClose={() => setLog(false)} title="Technical lines" wide><Txt t="small" c="soft">What the phone noted down before the report. Useful for whoever repairs it.</Txt><Txt t="small" selectable>{r.log}</Txt></Sheet>
      </Section>)}</Load>
  );
}

// The picture is private, so it is asked for with the iPad's sign-in.
function Shot({ id }) {
  const C = useC();
  const uri = `${BASE}${PROBLEMS}/${id}?shot=1`;
  const [src, setSrc] = useState(Platform.OS === 'web' ? null : { uri, headers: authHeader() });
  const [ratio, setRatio] = useState(0.5);
  const [big, setBig] = useState(false);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    let url = '';
    fetch(uri, { headers: authHeader() }).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('none')))).then((b) => { url = URL.createObjectURL(b); setSrc({ uri: url }); }).catch(() => setBad(true));
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [uri]);
  if (bad) return <Txt t="small" c="faint">The picture could not be loaded.</Txt>;
  if (!src) return <Bone h={320} w={180} r={R.md} />;
  const size = (e) => { const s = e.nativeEvent.source || e.nativeEvent.target; const w = s && (s.width || s.naturalWidth); const h = s && (s.height || s.naturalHeight); if (w && h) setRatio(w / h); };
  return (
    <>
      <Press label="Make the picture bigger" onPress={() => setBig(true)} style={{ alignSelf: 'flex-start' }} testID="shot"><Image source={src} onLoad={size} onError={() => setBad(true)} style={{ height: 320, aspectRatio: ratio, maxWidth: '100%', borderRadius: R.md, borderWidth: 1, borderColor: C.line }} resizeMode="contain" accessibilityLabel="Picture of the phone's screen" /></Press>
      <Sheet open={big} onClose={() => setBig(false)} title="Picture of the screen" wide><Image source={src} style={{ width: '100%', aspectRatio: ratio }} resizeMode="contain" /></Sheet>
    </>
  );
}
