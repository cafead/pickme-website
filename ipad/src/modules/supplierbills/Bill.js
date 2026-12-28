// One bill, in whatever state it is: being read, waiting for the check, saved, or being corrected.
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { useLive } from '../../core/live';
import { post, upload } from '../../core/api';
import { blobOf, choosePhoto } from '../../core/photo';
import { newId } from '../../core/format';
import { act, ask, Bone, Btn, Empty, IconBtn, Load, Screen, Section, toast, Txt, Icons as I } from '../../ui';
import { billPath, P, refreshAll } from './data';
import Beside from './Beside';
import Check from './Check';
import Saved, { DeleteSheet } from './Saved';

export default function Bill({ params, push, back }) {
  const [reading, setReading] = useState(false); const [correct, setCorrect] = useState(false); const [bin, setBin] = useState(false);
  const live = useLive(billPath(params.id), reading ? 2 : 0); const setup = useLive(`${P}/setup`, 0); const b = live.data;
  // The form starts from what the server says now, never from the copy that the iPad kept: an old copy would write over a newer one.
  const [since] = useState(() => Date.now()); const fresh = live.at >= since; const dirty = useRef(null);
  useEffect(() => { if (b) setReading(Boolean(b.reading)); }, [b]);
  const { reload } = live;
  useEffect(() => { reload(); }, [reload]);
  const again = async (careful) => {
    if (b.lines.length && !(await ask('Read the bill again?', 'What is written now is replaced by the new reading, also your corrections.', 'Read it again', { no: 'Leave it as it is' }))) return;
    if (await act(() => post(`${billPath(b.id)}/read`, { careful }))) { setReading(true); await reload(); refreshAll(); }
  };
  const byHand = async () => { if (await act(() => post(`${billPath(b.id)}/stop`))) { await reload(); refreshAll(); } };
  const photo = async () => { try { const p = await choosePhoto({ side: 2000, quality: 0.85 }); if (!p) return; await upload(`${billPath(b.id)}/file?fid=${newId('p')}`, await blobOf(p), 'image/jpeg'); toast('The photo is added'); await reload(); } catch (e) { toast(e.message, 'bad'); } };
  const trash = async () => {
    if (b.status === 'saved') return setBin(true);
    if (!(await ask('Delete this bill?', 'It is not saved yet, so nothing else changes.', 'Delete it'))) return undefined;
    if (await act(() => post(`${billPath(b.id)}/delete`), 'The bill is deleted')) { refreshAll(); back(); }
    return undefined;
  };
  const leave = async () => { if (correct && dirty.current && dirty.current.current && !(await ask('Leave without saving?', 'The correction is lost.', 'Leave', { no: 'Go on' }))) return; if (correct) setCorrect(false); else { refreshAll(); back(); } };
  const draft = b && b.status === 'draft'; const claude = (setup.data && setup.data.claude) || {}; const can = claude.on && !claude.usedUp;
  const actions = !b || b.deletedAt ? null : (
    <>
      {draft && fresh && !b.reading && b.files.length && can && b.lines.length ? <Btn icon={I.RefreshCw} title="Read again" label="Read again more carefully" onPress={() => again(true)} testID="read-careful" /> : null}
      {b.status === 'saved' && !correct ? <Btn icon={I.Pencil} title="Correct the bill" onPress={() => setCorrect(true)} disabled={!fresh} testID="bill-correct" /> : null}
      {correct ? null : <IconBtn icon={I.Trash2} label="Delete the bill" onPress={trash} testID="bill-delete" />}
    </>
  );
  return (
    <Screen title={!b ? 'Supplier bill' : correct ? `Correct ${b.no}` : draft ? (b.reading ? 'Reading the bill' : b.files.length ? 'Check the bill' : 'Write the bill') : b.no} back={leave} scroll={false} padded={false} live={live} actions={actions}>
      <View style={{ flex: 1 }}>
        <Load of={live}>
          {() => {
            if (b.deletedAt) return <Empty icon={I.Trash2} title="This bill is deleted" text="It is kept for 30 days." action="Bring it back" onAction={async () => { if (await act(() => post(`${billPath(b.id)}/restore`), 'The bill is back')) { await reload(); refreshAll(); } }} />;
            if (b.reading) return <Reading b={b} onStop={byHand} />;
            if (draft || correct) {
              if (!fresh || !setup.data) return live.offline ? <Empty icon={I.WifiOff} title="This needs the internet" text="A bill can be checked when the connection is back. Nothing is lost." action="Try again" onAction={reload} /> : <View style={{ padding: S.xl }}><Bone h={320} r={18} /></View>;
              if (b.fault && !correct && !b.lines.length && !b.total) return <Fault b={b} can={can} onAgain={() => again(b.errorCode === 'unclear')} onHand={byHand} />;
              return <Check key={`${b.id}${(b.read || {}).at || ''}${correct}`} b={b} setup={setup.data} correcting={correct} dirtyRef={dirty} onAddPhoto={photo} onOpen={(id) => push('bill', { id })} onCancel={leave} onSaved={async () => { await reload(); setCorrect(false); }} />;
            }
            return <Saved b={b} push={push} reload={reload} onAddPhoto={photo} />;
          }}
        </Load>
      </View>
      {b && b.status === 'saved' ? <DeleteSheet b={b} open={bin} onClose={() => setBin(false)} onGone={back} /> : null}
    </Screen>
  );
}
function Reading({ b, onStop }) {
  return (
    <Beside files={b.files}>
      <Section title={b.readCareful ? 'Claude is going through it figure by figure' : 'Claude is reading the bill'} note={b.readCareful ? 'This takes a minute or two' : 'Usually less than a minute'}>
        <View accessibilityLabel="Loading" style={{ gap: S.lg }}>{[62, 48, 70, 40].map((w) => <View key={w} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Bone w={`${w}%`} h={18} /><Bone w={64} h={18} /></View>)}</View>
        <Txt t="small" c="soft">You can go on with something else. The bill then waits under "To check".</Txt>
        <Btn title="Stop, I write it by hand" onPress={onStop} style={{ alignSelf: 'flex-start' }} testID="read-stop" />
      </Section>
    </Beside>
  );
}
function Fault({ b, can, onAgain, onHand }) {
  return <Beside files={b.files}><Section title="The bill was not read" testID="read-fault"><Txt c="soft">{b.fault}</Txt><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{can ? <Btn kind="main" icon={I.RefreshCw} title="Try again" onPress={onAgain} /> : null}<Btn kind={can ? 'plain' : 'main'} icon={I.Pencil} title="Write it by hand" onPress={onHand} testID="fault-hand" /></View></Section></Beside>;
}
