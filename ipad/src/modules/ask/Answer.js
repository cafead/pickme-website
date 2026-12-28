// One turn of the conversation: her question (with its photo), or Claude's answer with graphs, cards and what can be done with it.
import React, { memo, useEffect, useState } from 'react';
import { Image, Platform, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import * as Clipboard from 'expo-clipboard';
import { S, R, useC } from '../../core/theme';
import { appear } from '../../core/motion';
import { authHeader, imageUrl } from '../../core/api';
import { num, rs } from '../../core/format';
import { saveNote, useNotes } from '../../core/notes';
import { shareText } from '../../core/out';
import { Bars, Btn, Card, IconBtn, Split, toast, Txt, Icons as I } from '../../ui';
import Words, { plain } from './Words';
import Change from './Change';

export const Question = memo(function Question({ m }) {
  const C = useC();
  return (
    <View style={{ alignSelf: 'flex-end', maxWidth: '84%', alignItems: 'flex-end', gap: S.sm }}>
      {m.photo ? <Photo url={m.photo} /> : null}
      {m.text ? <View style={{ maxWidth: '100%', backgroundColor: C.goldSoft, borderRadius: R.lg, borderBottomRightRadius: S.xs, paddingHorizontal: S.lg, paddingVertical: S.md }}><Txt selectable>{m.text}</Txt></View> : null}
    </View>
  );
});
function Photo({ url }) {
  const C = useC();
  const [gone, setGone] = useState(false);
  const [copy, setCopy] = useState('');
  // The iPad sends her sign-in with the picture; a browser cannot, so there it is fetched first.
  useEffect(() => { if (Platform.OS === 'web') fetch(imageUrl(url), { headers: authHeader() }).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('gone')))).then((b) => setCopy(URL.createObjectURL(b))).catch(() => setGone(true)); }, [url]);
  if (gone) return <Txt t="small" c="faint">The photo is no longer kept.</Txt>;
  return <Image source={Platform.OS === 'web' ? { uri: copy } : { uri: imageUrl(url), headers: authHeader() }} accessibilityLabel="Your photo" onError={() => Platform.OS !== 'web' && setGone(true)} style={{ width: 240, height: 180, borderRadius: R.lg, backgroundColor: C.sunk }} />;
}

const FLOAT = { '0%': { opacity: 0.35, transform: [{ scale: 0.8 }] }, '50%': { opacity: 1, transform: [{ scale: 1 }] }, '100%': { opacity: 0.35, transform: [{ scale: 0.8 }] } };
// While Claude works: what it is looking at now, and what it has read already. Three quiet dots, no wheel.
export function Working({ m }) {
  const C = useC();
  const still = useReducedMotion();
  const steps = m.steps || [];
  const now = steps[steps.length - 1];
  return (
    <View accessible accessibilityLiveRegion="polite" accessibilityLabel={now || 'Claude is thinking'} style={{ gap: S.sm, paddingVertical: S.xs }}>
      {steps.slice(0, -1).map((t, i) => <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><I.Check size={16} color={C.ok} /><Txt t="small" c="faint" style={{ flex: 1 }}>{t}</Txt></View>)}
      <Animated.View key={now || 'think'} entering={still ? undefined : appear} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <View style={{ flexDirection: 'row', gap: S.xs }}>{[0, 1, 2].map((i) => <Animated.View key={i} style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.gold }, still ? null : { animationName: FLOAT, animationDuration: '1500ms', animationDelay: `${i * 180}ms`, animationIterationCount: 'infinite', animationTimingFunction: 'ease-in-out' }]} />)}</View>
        <Txt c="soft" style={{ flex: 1 }}>{now || (m.think ? 'Thinking it through' : 'Thinking')}</Txt>
      </Animated.View>
    </View>
  );
}

function Graph({ g }) {
  const format = g.unit === 'pieces' ? num : rs;
  const best = g.points.reduce((a, p, i) => (p.value > g.points[a].value ? i : a), 0);
  const rows = g.points.map((p, i) => ({ key: `${i}`, value: p.value, label: p.label, name: p.label, what: g.unit === 'pieces' ? 'Pieces' : 'Rupees' }));
  return (
    <Card style={{ gap: S.md }} testID="answer-graph">
      <Txt t="strong">{g.title}</Txt>
      {g.kind === 'parts' ? <Split parts={g.points.map((p) => ({ name: p.label, value: p.value }))} format={format} /> : <Bars rows={rows} height={170} format={format} on={g.kind === 'line' ? undefined : `${best}`} name={g.title} />}
    </Card>
  );
}

// An answer is kept once: its note has the answer's own id, so a second tap cannot make another one.
function Keep({ id, title, words }) {
  const own = `answer-${id}`.slice(0, 40);
  const kept = useNotes().rows.some((r) => r.id === own);
  const keep = () => { if (!kept) saveNote({ id: own, kind: 'note', title: title.slice(0, 120), text: words, deleted: false }); toast(kept ? 'It is in Notes and tasks already' : 'Saved in Notes and tasks'); };
  return <IconBtn icon={kept ? I.Check : I.NotebookPen} size={18} on={kept} label={kept ? 'Saved in Notes and tasks' : 'Save the answer as a note'} onPress={keep} testID="answer-note" />;
}

export const Answer = memo(function Answer({ m, chat, title, last, offline, onAgain }) {
  const C = useC();
  if (m.state === 'working') return <Working m={m} />;
  const failed = m.state === 'failed';
  const words = plain(m.text);
  return (
    <View style={{ gap: S.lg }}>
      {m.text ? <Words text={m.text} /> : null}
      {failed || m.state === 'stopped' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, flexWrap: 'wrap' }}>
          {failed ? <I.TriangleAlert size={18} color={C.warn} /> : null}
          <Txt c="soft" style={{ flexShrink: 1 }}>{failed ? m.error : 'You stopped this answer.'}</Txt>
          {last && !['off', 'limit', 'refused'].includes(m.code) ? <Btn small icon={I.RefreshCw} title="Ask again" disabled={offline} onPress={() => onAgain(m.think)} testID="ask-again" /> : null}
        </View>
      ) : null}
      {(m.graphs || []).map((g, i) => <Graph key={i} g={g} />)}
      {(m.cards || []).map((k) => <Change key={k.id} chat={chat} card={k} offline={offline} />)}
      {m.state === 'done' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginLeft: -S.md, marginTop: -S.sm }}>
          <IconBtn icon={I.Copy} size={18} label="Copy the answer" onPress={async () => { await Clipboard.setStringAsync(words); toast('Copied'); }} testID="answer-copy" />
          <IconBtn icon={I.Share} size={18} label="Share the answer" onPress={() => { shareText(words).catch(() => {}); }} testID="answer-share" />
          <Keep id={m.id} title={title} words={words} />
          {last && !m.think && !(m.cards || []).some((k) => k.state === 'yes') ? <Btn kind="quiet" small icon={I.Lightbulb} title="Think harder about this" disabled={offline} onPress={() => onAgain(true)} testID="answer-harder" /> : null}
          {m.steps.length ? <Txt t="tiny" c="faint" style={{ flexGrow: 1, flexShrink: 1, flexBasis: 180, marginLeft: S.sm }} numberOfLines={2}>{m.steps.join(' · ')}</Txt> : null}
        </View>
      ) : null}
    </View>
  );
});
