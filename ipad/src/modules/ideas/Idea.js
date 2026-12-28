import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { del } from '../../core/api';
import { change, refresh } from '../../core/live';
import { adLabel, bsLabel, dayOf } from '../../core/format';
import { openUrl, whatsapp } from '../../core/out';
import { done } from '../../core/haptic';
import { useNotes } from '../../core/notes';
import { useNav } from '../../nav/context';
import { Btn, Columns, Empty, IconBtn, Icons, Load, Long, Pill, Row, Screen, Section, Txt, act, ask, toast } from '../../ui';
import { EFFORT, KINDS, hostOf } from './kinds';
import { PATH, asText, costOf, mark, taskId, toTask, useIdeas, usePhotoOf } from './data';
import { Heart } from './IdeaCard';
import { Places } from './Look';
import OwnSheet from './OwnSheet';
import Photo from './Photo';

function Steps({ list }) {
  const C = useC();
  return <View style={{ gap: S.md }}>{list.map((t, i) => <View key={i} style={{ flexDirection: 'row', gap: S.md }}><View style={{ width: 28, height: 28, borderRadius: R.pill, backgroundColor: C.goldSoft, alignItems: 'center', justifyContent: 'center' }}><Txt t="small" c="goldText" style={{ fontWeight: '600' }} maxFontSizeMultiplier={1.2}>{i + 1}</Txt></View><Txt style={{ flex: 1, paddingTop: S.xs }}>{t}</Txt></View>)}</View>;
}
// One idea, hers or Claude's: why, how, what it costs, where it was seen, and what to do with it.
export default function Idea({ params, back }) {
  const live = useIdeas();
  const { go } = useNav();
  const photoOf = usePhotoOf();
  const { tasks } = useNotes();
  const [edit, setEdit] = useState(false);
  const made = useRef(0); // the second tap of a double tap lands on the button that took its place
  const d = live.data;
  const r = d && [...d.rows, ...d.own].find((q) => q.id === params.id);
  if (!r) return <Screen title="Idea" back={back} live={live}><Load of={live}>{() => <Empty icon={Icons.Lightbulb} title="This idea is no longer kept" action="Back to the ideas" onAction={back} />}</Load></Screen>;
  const mine = r.kind === 'own';
  const task = tasks.some((t) => t.id === taskId(r));
  const photo = photoOf(r);
  const about = [r.title, r.line || r.text].filter(Boolean).join('. ');
  const drop = async () => {
    if (!(await ask('Delete this idea?', 'It cannot be brought back.', 'Delete the idea'))) return;
    if (await act(() => del(`${PATH}/own/${r.id}`), 'Idea deleted')) { change(PATH, (q) => ({ ...q, own: q.own.filter((o) => o.id !== r.id) })); refresh(PATH); back(); }
  };
  const words = (
    <>
      <Photo uri={photo} style={{ height: 300, borderRadius: R.lg }} />
      {r.near && !mine ? <Txt t="small" c="faint" style={{ marginTop: photo ? -S.sm : 0 }}>It builds on your {r.near}{photo ? ', shown here from the menu' : ''}.</Txt> : null}
      {r.line || r.text || r.why ? <Section gap={S.md}>{r.line || r.text ? <Long t="lead" text={r.line || r.text} /> : null}{r.why ? <View style={{ gap: S.xs }}><Txt t="head">Why now</Txt><Txt c="soft">{r.why}</Txt></View> : null}</Section> : null}
      {r.link ? <Section title="Where I saw it"><Row icon={Icons.Link} title={hostOf(r.link)} sub="Opens in its own app or in Safari" onPress={() => act(() => openUrl(r.link))} last testID="idea-link" /></Section> : null}
      {r.steps && r.steps.length ? <Section title="How to do it at Pick Me"><Steps list={r.steps} /></Section> : null}
      {mine && !photo && !r.text && !r.link ? <Section><Empty icon={Icons.Lightbulb} title="Only the name is kept so far" text="Add what you like about it, a link or a photo, so you still know it later." action="Add to it" onAction={() => setEdit(true)} /></Section> : null}
      {mine ? null : (
        <Section title="What it takes">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.xl }}>
            <View style={{ gap: S.xxs }}><Txt t="small" c="faint">Rough cost</Txt><Txt t="figure">{r.cost[1] ? costOf(r) : 'Nothing'}</Txt>{r.costFor ? <Txt t="small" c="soft">{r.costFor}</Txt> : null}</View>
            <View style={{ gap: S.xxs }}><Txt t="small" c="faint">Work</Txt><Txt t="figure">{EFFORT[r.effort]}</Txt></View>
            {r.date ? <View style={{ gap: S.xxs }}><Txt t="small" c="faint">Day</Txt><Txt t="figure">{adLabel(r.date)}</Txt><Txt t="small" c="soft">{bsLabel(r.date)}. Check it in your calendar.</Txt></View> : null}
          </View>
          {r.buy.length ? <View style={{ gap: S.sm }}><Txt t="small" c="faint">To buy</Txt><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{r.buy.map((b) => <Pill key={b} text={b} />)}</View></View> : null}
          <Txt t="small" c="faint">The cost is Claude's guess. Ask your supplier before you decide.</Txt>
        </Section>
      )}
    </>
  );
  const side = (
    <>
      <Section gap={S.sm}>
        {task ? <Btn icon={Icons.Check} title="It is in your tasks" onPress={() => { if (Date.now() - made.current > 700) go('notes'); }} testID="idea-tasks" /> : <Btn kind="main" icon={Icons.NotebookPen} title="Make it a task" onPress={() => { made.current = Date.now(); const t = toTask(r); done(); toast(t.due ? `In your tasks, for ${adLabel(t.due)}` : 'In your tasks'); }} testID="idea-task" />}
        <Btn icon={Icons.MessageSquarePlus} title="Ask Claude about it" onPress={() => go('ask', 'main', { text: `I like this idea for the cafe: ${/[.!?]$/.test(about) ? about : `${about}.`} How should I start, and what do I need?`, at: Date.now() })} testID="idea-ask" />
        <Btn icon={Icons.WandSparkles} title="Make a picture of it" onPress={() => go('photos', 'main', { words: about.slice(0, 400), at: Date.now() })} testID="idea-picture" />
        <Btn icon={Icons.Send} title="Send by WhatsApp" onPress={() => act(() => whatsapp('', asText(r)))} testID="idea-send" />
        <Btn icon={r.tried ? Icons.CircleCheck : Icons.Circle} title={r.tried ? `Tried on ${adLabel(dayOf(r.tried))}` : 'I have tried it'} onPress={() => { mark(r, 'tried', !r.tried); }} testID="idea-tried" />
        {mine ? null : r.hidden ? <Btn kind="quiet" icon={Icons.Undo2} title="Show it again" onPress={() => { mark(r, 'hidden', false); toast('It is back with your ideas'); }} testID="idea-unhide" />
          : <Btn kind="quiet" title="Not for me" onPress={() => { mark(r, 'hidden', true); toast('Hidden. You find it again under Hidden.'); back(); }} testID="idea-hide" />}
      </Section>
      <Section title="See more like it"><Places words={r.search || r.title || (r.text || '').slice(0, 60)} /></Section>
      {mine ? null : <Section title="Where it comes from" gap={0}>{r.sources.length ? r.sources.map((s, i) => <Row key={s.url} icon={Icons.Link} title={s.title || hostOf(s.url)} sub={hostOf(s.url)} last={i === r.sources.length - 1} onPress={() => act(() => openUrl(s.url))} />) : <Txt t="small" c="soft" style={{ paddingTop: S.sm }}>Claude's own thought. No page was found for it.</Txt>}</Section>}
    </>
  );
  return (
    <Screen title={r.title || 'My idea'} note={mine ? `Kept on ${adLabel(dayOf(r.at))}` : `${KINDS[r.kind].one}, found on ${adLabel(dayOf(r.at))}`} back={back} live={live} actions={<>{mine ? <><IconBtn icon={Icons.Pencil} label="Change my idea" onPress={() => setEdit(true)} testID="idea-edit" /><IconBtn icon={Icons.Trash2} label="Delete my idea" onPress={drop} testID="idea-delete" /></> : null}<Heart r={r} /></>}>
      <Columns at={700} share={1.7} left={words} right={side} />
      {mine ? <OwnSheet open={edit} row={r} onClose={() => setEdit(false)} /> : null}
    </Screen>
  );
}
