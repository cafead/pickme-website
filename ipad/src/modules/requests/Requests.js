import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { ago } from '../../core/format';
import { refresh, useLive } from '../../core/live';
import { put, useOutbox } from '../../core/outbox';
import { VERSION } from '../../core/version';
import { act, Btn, Card, Empty, Field, Load, Long, Pill, Screen, Section, Seg, Sheet, Txt, Line, Icons as I } from '../../ui';

const PATH = '/api/admin/ipad/reports';
const STATUS = { new: ['Waiting', 'gold'], planned: ['Planned', 'blue'], done: ['Done', 'ok'], no: ['Not possible', 'plain'] };
export default function Requests() {
  const live = useLive(PATH, 60);
  const there = new Set(((live.data && live.data.rows) || []).map((r) => r.once));
  const waiting = useOutbox().filter((r) => r.path === PATH && r.body.kind !== 'crash' && !there.has(r.body.id)); // in the list already: only its answer was lost
  const [tab, setTab] = useState('wish');
  const [open, setOpen] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    const r = await act(() => put(PATH, { kind: open, text: text.trim(), version: VERSION }));
    setBusy(false);
    if (r) { setText(''); setOpen(''); setTab('wish'); refresh(PATH); }
  };
  return (
    <Screen title="Ask for a feature" note="Tell what the app should do, or what does not work" live={live} actions={<><Btn icon={I.Bug} title="Report a fault" onPress={() => setOpen('bug')} testID="report-bug" /><Btn kind="main" icon={I.Plus} title="Ask for a feature" onPress={() => setOpen('feature')} testID="ask-feature" /></>}>
      <Seg value={tab} onChange={setTab} options={[['wish', 'Yours'], ['auto', 'Found by the app']]} />
      {waiting.length ? <Section title="Not sent yet" note="It goes by itself as soon as the cafe can be reached">{waiting.map((r) => <Txt key={r.id} t="small" c="soft">{r.body.text}</Txt>)}</Section> : null}
      <Card>
        <Load of={live} empty={(d) => (d.rows.some((r) => (r.kind === 'crash') === (tab === 'auto')) ? null : tab === 'auto' ? <Empty icon={I.ShieldCheck} title="No faults found" text="When something in the app breaks, it is reported here by itself. You do not need to do anything." /> : <Empty quiet icon={I.Lightbulb} title="Nothing asked for yet" text="Anything you wish the app could do. A few words are enough." action="Ask for a feature" onAction={() => setOpen('feature')} />)}>
          {(d) => (
            <View style={{ gap: S.md }}>
              {d.rows.filter((r) => (r.kind === 'crash') === (tab === 'auto')).map((r, i) => (
                <React.Fragment key={r.id}>
                  {i ? <Line /> : null}
                  <View style={{ gap: S.xs }}>
                    <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center' }}><Pill text={(STATUS[r.status] || STATUS.new)[0]} tone={(STATUS[r.status] || STATUS.new)[1]} />{r.kind === 'bug' ? <Pill text="Fault" icon={I.Bug} /> : null}<Txt t="tiny" c="faint">{ago(r.at)}{r.count > 1 ? `, ${r.count} times` : ''}</Txt></View>
                    <Long text={r.text} />
                    {r.where && r.kind === 'crash' ? <Txt t="small" c="faint">Where: {r.where}</Txt> : null}
                    {r.answer ? <Txt t="small" c="soft">Answer: {r.answer}</Txt> : null}
                  </View>
                </React.Fragment>))}
            </View>)}
        </Load>
      </Card>
      <Sheet open={Boolean(open)} onClose={() => { setOpen(''); setText(''); }} title={open === 'bug' ? 'Report a fault' : 'Ask for a feature'} action="Send" onAction={send} actionOff={!text.trim()} busy={busy}>
        <Field label={open === 'bug' ? 'What went wrong, and what were you doing?' : 'What should the app do?'} value={text} onChangeText={setText} maxLength={3000} multiline autoFocus testID="request-text" />
        <Txt t="small" c="faint">It goes to the list both owners see. The answer shows here.</Txt>
      </Sheet>
    </Screen>
  );
}
