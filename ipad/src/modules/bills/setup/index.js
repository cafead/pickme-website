// The billing set-up. Words, numbers and lists wait for Save; switches, counter-only items and ringing count at once.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { S } from '../../../core/theme';
import { act, Btn, Card, Chips, Load, Screen, Seg, Txt, Icons as I } from '../../../ui';
import { useNav } from '../../../nav/context';
import { usePaper } from '../data';
import { forget, saveDraft, useDraft } from './draft';
import PaperSetup, { tooLong } from './Paper';
import MoneySetup from './Money';
import ItemsSetup from './Items';
import CounterSetup from './Counter';
import PhonesSetup from './Phones';
import Help from './Help';

const PARTS = [['paper', 'Bill paper', PaperSetup], ['money', 'Payments', MoneySetup], ['items', 'Counter items', ItemsSetup], ['counter', 'Tables and stock', CounterSetup], ['phones', 'Ringing', PhonesSetup], ['help', 'Printers', Help]];
export default function Setup({ params, back }) {
  const { width } = useNav();
  const paper = usePaper();
  const draft = useDraft();
  const [part, setPart] = useState((params && params.part) || 'paper');
  const Part = (PARTS.find(([id]) => id === part) || PARTS[0])[2];
  const n = Object.keys(draft).length;
  const names = PARTS.map(([id, name]) => [id, name]);
  const wrong = tooLong(draft.header) || tooLong(draft.footer); // the server would cut it without a word
  const save = () => act(saveDraft, 'The set-up is saved.');
  const bar = n ? (
    <Card pad={S.md} style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: S.sm }}>
      <Txt t="small" c="warn" style={{ flexGrow: 1, flexShrink: 1, flexBasis: 160 }}>{wrong ? `Bill paper: ${wrong}` : 'Not saved yet. It is kept here until you save it.'}</Txt>
      <Btn kind="quiet" title="Undo the changes" onPress={forget} testID="setup-undo" /><Btn kind="main" icon={I.Check} title="Save the set-up" disabled={Boolean(wrong)} onPress={save} testID="setup-save" />
    </Card>) : null;
  // The tabs and Save stay in sight while the form scrolls under them.
  const tabs = <View style={{ paddingBottom: S.md, gap: S.md }}>{width >= 760 ? <Seg options={names} value={part} onChange={setPart} /> : <Chips options={names} value={part} onChange={setPart} />}{bar}</View>;
  return (
    <Screen title="Billing set-up" back={back} live={paper.setup} head={tabs} scroll={false}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView key={part} style={{ flex: 1, marginHorizontal: -S.xl }} contentContainerStyle={{ paddingHorizontal: S.xl, paddingBottom: S.xxxl, gap: S.lg }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          <Load of={{ ...paper.setup, error: paper.setup.error || paper.web.error, data: paper.ready ? true : null }} rows={6}>{() => <Part s={{ ...paper.setup.data, ...draft }} setup={paper.setup.data} content={paper.web.data} />}</Load>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
