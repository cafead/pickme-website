import React, { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import DateTimePicker from '@react-native-community/datetimepicker';
import { S, R, T, useC } from '../../core/theme';
import { settle } from '../../core/motion';
import { addDays, ago, bsLabel, dayName, newId, today } from '../../core/format';
import { dropNote, late, saveNote, taskOrder, useNotes } from '../../core/notes';
import { ask, Btn, Card, Chips, Empty, Field, Grid, IconBtn, Pill, Press, Screen, SearchBox, Section, Sheet, Txt, Icons as I } from '../../ui';

export const tint = (C, color) => ({ gold: C.goldSoft, green: C.okSoft, rose: C.badSoft, blue: C.blueSoft }[color] || C.card);
const COLORS = [['plain', 'White'], ['gold', 'Gold'], ['green', 'Green'], ['rose', 'Rose'], ['blue', 'Blue']];

export function TaskRow({ t, onOpen, last }) {
  const C = useC();
  return (
    <Animated.View layout={settle} style={[{ flexDirection: 'row', alignItems: 'center', minHeight: 48 }, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }]}>
      <IconBtn icon={t.done ? I.CircleCheck : I.Circle} color={t.done ? C.ok : C.faint} label={t.done ? `${t.title} is done. Mark as not done` : `Mark ${t.title} as done`} onPress={() => saveNote({ id: t.id, done: !t.done })} style={{ marginLeft: -10 }} size={22} />
      <Press still onPress={() => onOpen(t)} label={t.title} style={{ flex: 1, paddingVertical: S.sm }}>
        <Txt c={t.done ? 'faint' : 'ink'} style={t.done ? { textDecorationLine: 'line-through' } : null} numberOfLines={2}>{t.title || 'Without a name'}</Txt>
        {t.due ? <Txt t="tiny" c={late(t) ? 'bad' : 'faint'}>{late(t) ? 'Late: ' : ''}{dayName(t.due)}</Txt> : null}
      </Press>
    </Animated.View>
  );
}
// One line to write a task and go on writing the next.
export function QuickTask() {
  const C = useC();
  const [v, setV] = useState('');
  const add = () => { if (v.trim()) { saveNote({ kind: 'task', title: v.trim() }); setV(''); } };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.sunk, borderRadius: R.md, paddingLeft: S.md }}>
      <TextInput value={v} onChangeText={setV} placeholder="Add a task" maxLength={200} accessibilityLabel="Add a task" placeholderTextColor={C.faint} onSubmitEditing={add} submitBehavior="submit" returnKeyType="done" style={[T.body, { flex: 1, minWidth: 0, minHeight: 44, color: C.ink, lineHeight: undefined, outlineStyle: 'none' }]} testID="quick-task" />
      <IconBtn icon={I.Plus} label="Add the task" color={v.trim() ? C.goldText : C.faint} onPress={add} testID="quick-task-add" />
    </View>
  );
}
export function NoteCard({ n, onPress }) {
  const C = useC();
  const left = (n.items || []).filter((x) => !x.done).length;
  return (
    <Press onPress={onPress} label={n.title || n.text.slice(0, 60) || 'Note'} style={{ backgroundColor: tint(C, n.color), borderRadius: R.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, padding: S.lg, gap: S.sm, minHeight: 130 }}>
      <View style={{ flexDirection: 'row', gap: S.sm }}><Txt t="head" numberOfLines={2} style={{ flex: 1 }}>{n.title || n.text.split('\n')[0] || 'Note'}</Txt>{n.pinned ? <I.Pin size={16} color={C.goldText} /> : null}</View>
      {n.title && n.text ? <Txt t="small" c="soft" numberOfLines={6}>{n.text}</Txt> : null}
      {(n.items || []).slice(0, 5).map((x) => <View key={x.id} style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center' }}>{x.done ? <I.CircleCheck size={14} color={C.ok} /> : <I.Circle size={14} color={C.faint} />}<Txt t="small" c={x.done ? 'faint' : 'soft'} numberOfLines={1} style={{ flex: 1 }}>{x.text}</Txt></View>)}
      <Txt t="tiny" c="soft" style={{ marginTop: 'auto' }}>{left ? `${left} left to do, ` : ''}{ago(n.at)}</Txt>
    </Press>
  );
}
export function NoteSheet({ note, onClose }) {
  const C = useC();
  const [n, setN] = useState(null);
  const [day, setDay] = useState(false);
  const [at, setAt] = useState(''); // the line just added: the cursor goes there
  useEffect(() => { setN(note ? { title: '', text: '', items: [], color: 'plain', due: '', pinned: false, ...note } : null); setDay(false); setAt(''); }, [note]);
  if (!n) return <Sheet open={false} onClose={onClose} title="" />;
  const task = n.kind === 'task';
  const put = (x) => setN((o) => ({ ...o, ...x }));
  const items = n.items || [];
  const line = (i) => { const x = { id: newId('i'), text: '', done: false }; setAt(x.id); put({ items: [...items.slice(0, i), x, ...items.slice(i)] }); };
  const words = (x) => JSON.stringify([x.title || '', x.text || '', (x.items || []).filter((i) => i.text.trim()).map((i) => [i.text, Boolean(i.done)]), x.color || 'plain', x.due || '', Boolean(x.pinned)]);
  const changed = words(n) !== words(note || {});
  const drop = async () => { if (await ask(task ? 'Delete this task?' : 'Delete this note?', 'It cannot be brought back.', 'Delete')) { dropNote(n.id); onClose(); } };
  const save = () => {
    const clean = { ...n, title: n.title.trim(), items: items.filter((x) => x.text.trim()) };
    if (clean.title || clean.text.trim() || clean.items.length) { saveNote(clean, note); onClose(); }
    else if (n.id) drop(); // everything was taken out: she means to delete it, but it is asked
    else onClose();
  };
  return (
    <Sheet open typed={changed} onClose={onClose} title={n.id ? (task ? 'Task' : 'Note') : task ? 'New task' : 'New note'} action="Save" onAction={save}>
      <Field label={task ? 'What needs doing?' : 'Title'} value={n.title} onChangeText={(title) => put({ title })} maxLength={200} autoFocus={!n.id} testID="note-title" />
      <Field label={task ? 'More about it (optional)' : 'Note'} value={n.text} onChangeText={(text) => put({ text })} multiline maxLength={100000} testID="note-text" />
      {task ? (
        <View style={{ gap: S.sm }}>
          <Txt t="small" c="soft" style={{ fontWeight: '600' }}>By when?</Txt>
          <Chips value={day ? 'pick' : n.due} onChange={(v) => { if (v === 'pick') { setDay(true); if (!n.due) put({ due: today() }); } else { setDay(false); put({ due: v }); } }} options={[['', 'Any time'], [today(), 'Today'], [addDays(today(), 1), 'Tomorrow'], [addDays(today(), 7), 'In a week'], ['pick', n.due && ![today(), addDays(today(), 1), addDays(today(), 7)].includes(n.due) ? dayName(n.due) : 'Another day']]} />
          {day ? <DateTimePicker value={new Date(`${n.due || today()}T12:00:00`)} mode="date" display="inline" accentColor={C.gold} themeVariant={C.dark ? 'dark' : 'light'} onChange={(e, d) => { if (d) put({ due: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }); }} /> : null}
          {n.due ? <Txt t="small" c="faint">{bsLabel(n.due)}</Txt> : null}
        </View>
      ) : (
        <>
          <View style={{ gap: S.sm }}>
            <Txt t="small" c="soft" style={{ fontWeight: '600' }}>List to tick off</Txt>
            {items.map((x, i) => (
              <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
                <IconBtn icon={x.done ? I.CircleCheck : I.Circle} color={x.done ? C.ok : C.faint} label={x.done ? 'Mark as not done' : 'Mark as done'} onPress={() => put({ items: items.map((y) => (y.id === x.id ? { ...y, done: !y.done } : y)) })} />
                <TextInput value={x.text} autoFocus={x.id === at} maxLength={300} accessibilityLabel={`Line ${i + 1}`} onChangeText={(text) => put({ items: items.map((y) => (y.id === x.id ? { ...y, text } : y)) })} onSubmitEditing={() => line(i + 1)} submitBehavior="submit" style={[T.body, { flex: 1, minHeight: 44, color: C.ink, lineHeight: undefined, outlineStyle: 'none', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }]} />
                <IconBtn icon={I.X} size={18} label="Take this line off" onPress={() => put({ items: items.filter((y) => y.id !== x.id) })} />
              </View>))}
            <Btn kind="quiet" icon={I.Plus} title="Add a line" onPress={() => line(items.length)} style={{ alignSelf: 'flex-start' }} />
          </View>
          <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>Colour</Txt><Chips options={COLORS} value={n.color || 'plain'} onChange={(color) => put({ color })} /></View>
          <Btn icon={I.Pin} title={n.pinned ? 'Take it off the top' : 'Keep it on top'} onPress={() => put({ pinned: !n.pinned })} style={{ alignSelf: 'flex-start' }} />
        </>
      )}
      {n.id ? <Btn kind="bad" icon={I.Trash2} title={task ? 'Delete the task' : 'Delete the note'} onPress={drop} style={{ alignSelf: 'flex-start' }} /> : null}
    </Sheet>
  );
}
export default function Notes({ params }) {
  const { notes, tasks, waiting } = useNotes();
  const [open, setOpen] = useState(null);
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  useEffect(() => { if (params.add) setOpen({ kind: params.add }); }, [params.add, params.at]);
  const hit = (n) => !q || `${n.title} ${n.text} ${(n.items || []).map((x) => x.text).join(' ')}`.toLowerCase().includes(q.toLowerCase());
  const list = notes.filter(hit); const todo = tasks.filter(hit).sort(taskOrder); const done = todo.filter((t) => t.done).length; const shown = all ? todo : todo.filter((t) => !t.done);
  return (
    <Screen title="Notes and tasks" note={waiting ? `${waiting} not sent yet. They are safe on this iPad and go when the internet is back.` : 'Kept on this iPad and on the cafe\'s server'} actions={<><Btn icon={I.ListChecks} title="New task" onPress={() => setOpen({ kind: 'task' })} testID="new-task" /><Btn kind="main" icon={I.Plus} title="New note" onPress={() => setOpen({ kind: 'note' })} testID="new-note" /></>}>
      {notes.length + tasks.length > 5 ? <SearchBox value={q} onChange={setQ} placeholder="Search notes and tasks" /> : null}
      <Section title="To do" right={todo.length - done ? <Pill text={`${todo.length - done} open`} tone="gold" /> : null} action={done ? (all ? 'Hide done' : `Show ${done} done`) : undefined} onAction={() => setAll(!all)} gap={S.sm}>
        <QuickTask />
        {shown.length ? <View>{shown.map((t, i) => <TaskRow key={t.id} t={t} onOpen={setOpen} last={i === shown.length - 1} />)}</View> : <Txt t="small" c="faint">{q ? 'No task has these words.' : done ? 'Everything is done.' : 'Nothing to do yet.'}</Txt>}
      </Section>
      {list.length ? <Grid min={230}>{list.map((n) => <NoteCard key={n.id} n={n} onPress={() => setOpen(n)} />)}</Grid> : <Card><Empty quiet={!q} icon={I.NotebookPen} title={q ? 'No note has these words' : 'No notes yet'} text={q ? 'Try other words, or clear the search.' : 'Recipes, ideas, things to tell the staff. A note can also be a list to tick off.'} action={q ? 'Clear the search' : 'Write a note'} onAction={() => (q ? setQ('') : setOpen({ kind: 'note' }))} /></Card>}
      <NoteSheet note={open} onClose={() => setOpen(null)} />
    </Screen>
  );
}
