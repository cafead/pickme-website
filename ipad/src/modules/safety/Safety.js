// The way back when something went wrong: older versions of the website, backups, the bin, and who did what.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { refresh, useLive } from '../../core/live';
import { CONTENT } from '../../core/content';
import { ago, plural } from '../../core/format';
import { useNav } from '../../nav/context';
import { act, ask, Btn, Columns, Empty, Icons as I, Load, Row, Screen, Section, Txt } from '../../ui';
import { AUTO, BIN, HISTORY, LOG, SEED, size, stamp, useWho } from './data';
import { VersionRow } from './Versions';
import { MakeSheet } from './Backups';
import { words } from './words';

const unknown = (live) => (live.offline ? 'Not known without internet' : live.error ? 'Could not be loaded' : ' ');
export default function Safety({ push }) {
  const { width } = useNav();
  const versions = useLive(HISTORY, 60); const auto = useLive(AUTO, 120); const bin = useLive(BIN, 120); const log = useLive(LOG, 60);
  const who = useWho();
  const [make, setMake] = useState(false);
  const openVersion = (id) => (width >= 880 ? push('versions', { id }) : push('version', { id }));
  const last = log.data && log.data[0];
  return (
    <Screen title="Backups and history" note="Nothing on the website is lost for good: here is the way back" live={[versions, auto, bin]} testID="safety">
      <Seed />
      <Columns share={1.35} left={
        <Section title="Website versions" note="Every time something is saved, the website before it is kept" action={versions.data && versions.data.length > 6 ? `All ${versions.data.length}` : undefined} onAction={() => push('versions')} gap={S.xs}>
          <Load of={versions} rows={5} empty={(d) => (d.length ? null : <Empty icon={I.History} title="No versions yet" text="The first one is kept when something on the website is changed." />)}>{(d) => <View>{d.slice(0, 6).map((v, i, all) => <VersionRow key={v.id} v={v} now={i === 0} who={who} last={i === all.length - 1} onPress={() => openVersion(v.id)} />)}</View>}</Load>
        </Section>
      } right={<>
        <Section title="Backups" note="A copy of everything, in one file">
          <Btn kind="main" icon={I.Archive} title="Make a backup file" onPress={() => setMake(true)} testID="make-backup" />
          <View>
            <Row icon={I.Clock} tone={!auto.data ? undefined : auto.data.files.length ? 'ok' : 'warn'} title="Every night by itself" sub={!auto.data ? unknown(auto) : auto.data.files.length ? `Last one ${auto.data.last ? `${ago(auto.data.last.at)}, ${size(auto.data.last.bytes)}` : size(auto.data.files[0].bytes)}` : 'None kept yet'} onPress={() => push('backups')} testID="to-backups" />
            <Row icon={I.Undo2} title="Put a backup back" sub="From a file on this iPad" onPress={() => push('restore')} last testID="to-restore" />
          </View>
        </Section>
        <Section gap={S.xs}>
          <Row icon={I.Trash2} title="Bin" sub={bin.data ? (bin.data.length ? `${plural(bin.data.length, 'deleted thing')} can come back` : 'Nothing was deleted') : unknown(bin)} onPress={() => push('bin')} testID="to-bin" />
          <Row icon={I.ListChecks} title="Who did what" sub={last ? `${who(last.by)}: ${words(last).text}` : 'Sign-ins, bills, changes'} onPress={() => push('log')} last testID="to-log" />
        </Section>
      </>} />
      <MakeSheet open={make} onClose={() => setMake(false)} />
    </Screen>
  );
}

// A backup that came along with a new version of the website (the same question as in the website's admin).
function Seed() {
  const live = useLive(SEED, 600);
  const [busy, setBusy] = useState(false);
  const d = live.data;
  if (!d || !d.file) return null;
  const answer = async (use) => {
    if (use && !await ask('Bring this backup back now?', 'The menu, texts and photos of the website become those of the backup. The website as it is now stays in the list of versions.', 'Bring it back', { no: 'Not now' })) return;
    setBusy(true);
    await act(() => post(SEED, { file: d.file, use }), use ? 'The backup is back' : 'Left out');
    setBusy(false);
    refresh(SEED, HISTORY, CONTENT);
  };
  return (
    <Section title="A backup came with the new version of the website" testID="seed">
      <Txt t="body" c="soft">It is from {d.createdAt ? stamp(d.createdAt) : 'an earlier day'}. Use it to bring back your photos, menu and texts, or leave it out if the website looks right.</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Btn title="Bring it back" icon={I.Undo2} busy={busy} onPress={() => answer(true)} /><Btn kind="quiet" title="Leave it out" disabled={busy} onPress={() => answer(false)} testID="seed-skip" /></View>
    </Section>
  );
}
