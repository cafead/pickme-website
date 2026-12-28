// Messages from the website: questions, Barista School enquiries (Class) and people who want to work here (Job). They are
// answered on WhatsApp or by phone, then marked as answered, as on the website's admin page.
import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { ago, dayName, dayOf, plural, time } from '../../core/format';
import { useNav } from '../../nav/context';
import { ask, Bones, Btn, Card, Chips, Columns, Empty, FilterGroup, Filters, Line, Load, Pill, Press, Screen, Section, Txt, Icons as I } from '../../ui';
import { dropMessage, kindOf, MESSAGES, setRead, useMessages, useOne } from './data';
import { Call, useStay, WriteSheet } from './bits';

const TONE = { Question: 'plain', Class: 'gold', Job: 'blue' };
const tag = (m) => (m.kind ? `${kindOf(m)}${m.topic ? `: ${m.topic}` : ''}` : 'Question');
const SHOW = [['new', 'New', (m) => !m.read], ['Question', 'Questions', (m) => kindOf(m) === 'Question'], ['Class', 'Classes', (m) => kindOf(m) === 'Class'], ['Job', 'Jobs', (m) => kindOf(m) === 'Job'], ['all', 'All', () => true]];
const texts = (m) => {
  const hi = `Namaste${m.name ? ` ${m.name.split(' ')[0]}` : ''}`;
  if (m.kind === 'job') return [['Come and meet us', `${hi}, thank you for writing to Pick Me Cafe about work${m.topic ? ` (${m.topic})` : ''}. When could you come to the cafe to talk?`], ['No place now', `${hi}, thank you for writing to Pick Me Cafe. We have no free place at the moment. We keep your number and write to you when that changes.`], ['Own words', `${hi}, `]];
  if (m.kind === 'class') return [['About the class', `${hi}, thank you for asking about ${m.topic || 'our barista classes'} at Pick Me Cafe. `], ['Own words', `${hi}, `]];
  return [['Answer', `${hi}, thank you for your message to Pick Me Cafe. `]];
};

function MessageCard({ m, onGone }) {
  const C = useC();
  const [write, setWrite] = useState(false);
  const remove = async () => { if (await ask('Delete this message?', 'It goes to the deleted ones and can be brought back from there.', 'Delete it')) { if (await dropMessage(m) && onGone) onGone(); } };
  return (
    <Section title={m.name || 'Guest without a name'} note={`${dayName(dayOf(m.createdAt))}, ${time(m.createdAt)}`} right={<Pill text={m.read ? 'Answered' : 'New'} tone={m.read ? 'plain' : 'bad'} />} gap={S.lg} testID="message-card">
      <Pill text={tag(m)} tone={TONE[kindOf(m)]} />
      <View style={{ backgroundColor: C.bg, borderRadius: R.md, padding: S.lg }}><Txt selectable>{m.text}</Txt></View>
      {m.phone ? (
        <View style={{ gap: S.md }}>
          <Txt t="strong" selectable style={{ fontVariant: ['tabular-nums'] }}>{m.phone}</Txt>
          <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}><Btn kind={m.read ? 'plain' : 'main'} icon={I.MessageCircle} title="Answer on WhatsApp" onPress={() => setWrite(true)} testID="msg-write" /><Call phone={m.phone} /></View>
        </View>) : <Txt t="small" c="faint">No phone number was left, so this one cannot be answered.</Txt>}
      <Line />
      <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}>
        <Btn small icon={m.read ? I.Mail : I.Check} title={m.read ? 'Mark as new' : 'Mark as answered'} onPress={() => setRead(m, !m.read)} testID="msg-read" />
        <Btn small kind="bad" icon={I.Trash2} title="Delete" onPress={remove} testID="msg-delete" />
      </View>
      <WriteSheet open={write} onClose={() => setWrite(false)} to={m.name || 'the guest'} phone={m.phone} texts={texts(m)} onOpened={() => (m.read ? null : setRead(m, true, ''))} />
    </Section>
  );
}

function MessageRow({ m, on, last, onPress }) {
  const C = useC();
  return (
    <Press still onPress={onPress} label={`${m.read ? '' : 'New, '}${tag(m)}, ${m.name || 'Guest'}: ${m.text}`} state={{ selected: on }} testID={`msg-${m.id}`} style={{ flexDirection: 'row', gap: S.md, padding: S.md, borderRadius: R.md, backgroundColor: on ? C.goldSoft : 'transparent' }}>
      <View style={{ width: 9, height: 9, borderRadius: 5, marginTop: 7, backgroundColor: m.read ? 'transparent' : C.bad }} />
      <View style={{ flex: 1, gap: S.xxs }}>
        <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'baseline' }}><Txt t={m.read ? 'body' : 'strong'} numberOfLines={1} style={{ flex: 1 }}>{m.name || 'Guest'}</Txt><Txt t="tiny" c="faint">{ago(m.createdAt)}</Txt></View>
        <Txt t="small" c="soft" numberOfLines={2}>{m.text}</Txt>
        {m.kind ? <Pill text={tag(m)} tone={on ? 'plain' : TONE[kindOf(m)]} style={{ marginTop: S.xxs }} /> : null}
        {last ? null : <Line style={{ position: 'absolute', left: 0, right: 0, bottom: -S.md }} />}
      </View>
    </Press>
  );
}

export default function Messages({ live, push }) {
  const wide = useNav().width >= 880;
  const [show, setShow] = useState('');
  const [sel, setSel] = useState('');
  const [q, setQ] = useState('');
  const shown = useRef(''); // the card at the right, so it stays in its list
  const list = live.data || [];
  const pick = show || (list.some((m) => !m.read) ? 'new' : 'all');
  const words = q.trim().toLowerCase();
  const rows = list.filter((m) => (words ? `${m.name} ${m.phone} ${m.text} ${m.topic || ''}`.toLowerCase().includes(words) : SHOW.find((s) => s[0] === pick)[2](m) || m.id === sel || (wide && m.id === shown.current)));
  const chosen = useStay(rows, sel, `${pick} ${words}`, () => rows[0]);
  shown.current = chosen && !words ? chosen.id : '';
  // The chosen one stays in the "New" list after it is answered, until she goes to another.
  const chips = <Chips options={SHOW.filter((s) => ['new', 'all'].includes(s[0]) || list.some(s[2])).map(([k, name, f]) => [k, `${name} (${list.filter(f).length})`])} value={pick} onChange={(v) => { shown.current = ''; setShow(v); setSel(''); setQ(''); }} />;
  const left = (
    <Card style={{ gap: S.md }} pad={S.md}>
      {list.length > 8 ? <><Filters value={q} onChange={setQ} placeholder="Name, phone or words" set={Boolean(show)} onClear={() => setShow('')}><FilterGroup label="Which messages">{chips}</FilterGroup></Filters>{words ? null : <Txt t="small" c="faint">{SHOW.find((s) => s[0] === pick)[1]}, {rows.length}</Txt>}</> : chips}
      {rows.length ? <View style={{ gap: S.xs }}>{rows.slice(0, 200).map((m, i, a) => <MessageRow key={m.id} m={m} on={wide && chosen === m} last={i === a.length - 1} onPress={() => (wide ? (shown.current = '', setShow(pick), setSel(m.id)) : push('message', { id: m.id }))} />)}</View> : <Empty icon={words ? I.Search : I.CircleCheck} title={words ? 'No message has these words' : 'Nothing new'} text={words ? undefined : `${plural(list.length, 'message')} in all.`} action={words ? 'Clear the search' : 'Show all messages'} onAction={() => (words ? setQ('') : setShow('all'))} />}
    </Card>);
  return (
    <Load of={live} empty={(d) => (d.length ? null : <Card><Empty icon={I.Mail} title="No messages yet" text="What people write in the website's message box, questions about the Barista School and job requests arrive here." /></Card>)}>
      {() => (wide ? <Columns share={1} left={left} right={chosen ? <MessageCard key={chosen.id} m={chosen} onGone={() => setSel('')} /> : null} /> : left)}
    </Load>
  );
}

export function MessagePage({ params, back }) {
  const live = useMessages();
  const { one: m, looking, unsure } = useOne(MESSAGES, live, params.id);
  return <Screen narrow title="Message" back={back} live={live}><Load of={live}>{() => (m ? <MessageCard m={m} onGone={back} /> : looking ? <Card><Bones rows={4} /></Card> : unsure ? <Card><Empty icon={I.WifiOff} title="The message could not be loaded" text="There is no internet." action="Try again" onAction={live.reload} /></Card> : <Card><Empty icon={I.Mail} title="This message is not in the list any more" text="Deleted messages can be brought back." action="See all messages" onAction={back} /></Card>)}</Load></Screen>;
}
