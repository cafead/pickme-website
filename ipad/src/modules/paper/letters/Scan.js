// A scanned letter: its number, date, subject and name beside the scan itself. Each is saved when she leaves the box.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../../core/theme';
import { put } from '../../../core/api';
import { change, refresh } from '../../../core/live';
import { adLabel, dayOf } from '../../../core/format';
import { act, Btn, Card, Field, IconBtn, Screen, Txt, Icons as I } from '../../../ui';
import { Bench } from '../page/Bench';
import { LIST, pathOf } from './model';
import { ScanView, printScan, shareScan } from './ScanView';
import { deleteLetter } from './Actions';

export default function Scan({ l, live, back, push, list }) {
  const [now, setNow] = useState({ ref: l.ref, date: l.date, subject: l.subject, to: l.to });
  const [state, setState] = useState('');
  const keep = (k) => {
    if (now[k] === l[k]) return;
    setState('Saving');
    act(async () => { try { const r = await put(pathOf(l.id), { [k]: now[k] }); change(pathOf(l.id), () => r); refresh(LIST()); setState('Saved'); } catch (e) { setState('Not saved yet. Touch the box and leave it to try again.'); throw e; } });
  };
  const box = (k, label, more) => <Field key={k} label={label} value={now[k]} onChangeText={(v) => setNow((x) => ({ ...x, [k]: v }))} onBlur={() => keep(k)} returnKeyType="done" testID={`scan-${k}`} {...more} />;
  const written = l.ref && list && list.letters.find((x) => x.kind === 'written' && x.ref === l.ref);
  const size = l.scan.size > 1e6 ? `${(l.scan.size / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(l.scan.size / 1024))} KB`;
  return (
    <Screen title={l.subject || 'Scanned letter'} note={state || undefined} back={back} live={live} scroll={false} wide actions={<><IconBtn icon={I.Share} label="Share the scan" onPress={() => act(() => shareScan(l))} /><Btn kind="main" small icon={I.Printer} title="Print" onPress={() => act(() => printScan(l))} testID="scan-print" /></>}>
      <Bench editName="Details" wide={0.6} paper={<ScanView l={l} />}>
        <Card style={{ gap: S.md }}>
          {box('ref', 'Number', { autoCorrect: false, placeholder: 'For example 2083/07' })}{box('date', 'Date')}{box('subject', 'Subject')}{box('to', 'To or from')}
          <Txt t="small" c="faint">{l.scan.name || 'Scan'}, {size}, added {adLabel(dayOf(l.createdAt))}</Txt>
        </Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          {written ? <Btn icon={I.FileText} title={`Open the written letter ${written.ref}`} onPress={() => push('letter', { id: written.id })} testID="open-written" /> : null}
          <Btn kind="bad" icon={I.Trash2} title="Delete" label="Delete this scan" onPress={() => act(async () => { if (await deleteLetter(l)) back(); })} />
        </View>
      </Bench>
    </Screen>
  );
}
