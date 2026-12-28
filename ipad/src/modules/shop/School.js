// The Barista School, from the owner's own copy of the website: customers may not see it yet.
import React, { useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Chips, Columns, Empty, Field, Grid, Icons as I, Pill, Txt } from '../../ui';
import { R, S, useC } from '../../core/theme';
import { useContent } from '../../core/content';
import { ask } from './client';
import { Head, Notice, Page, site, useStage } from './Stage';
import { Block, Options, Photo, Strip, Ticks } from './parts';
import { Questions } from './Read';
import { Ask } from './ClassForm';

export const list = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);
const tagsOf = (l) => String(l.tags || '').split(',').map((x) => x.trim()).filter(Boolean);
export const topicsOf = (s) => [...(s.levels || []).map((l) => l.name), ...(s.classes || []).filter((k) => !((s.levels || []).length && k.id === 'barista')).map((k) => k.title), 'Not sure yet'];

export default function School({ push, back }) {
  const web = useContent();
  const c = web.data;
  return (
    <Page title="Barista School" back={back} push={push}>
      {() => (c && c.school ? <Inside c={c} s={c.school} push={push} /> : <Empty icon={I.Coffee} title={web.error ? 'The school could not be read' : 'Reading the school'} text={web.error || undefined} action={web.error ? 'Try again' : undefined} onAction={web.reload} />)}
    </Page>
  );
}
export const Hidden = ({ c }) => (c.schoolHidden ? <Notice tone="warn" title="Customers do not see this yet" text="Only you see it while its LIVE switch is off. Look at the words, photos and lengths first." /> : null);
export function Batch({ b }) {
  if (!b || b.show === false) return null;
  return <Card style={{ gap: S.xs }}><Txt t="strong">{b.title || 'Next batch'}{b.date ? `: ${b.date}` : ''}</Txt>{b.text ? <Txt t="small" c="soft">{b.text}</Txt> : null}{b.seats ? <Txt t="small" c="goldText">{b.seats} seats left</Txt> : null}</Card>;
}
// "10 days" becomes a big 10 with "days" under it.
export function Numbers({ text }) {
  const all = list(text);
  return all.length ? <Card><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.xl }}>{all.map((t) => { const [n, ...rest] = t.split(' '); return <View key={t} style={{ minWidth: 90 }}><Txt t="figure" c="goldText">{n}</Txt><Txt t="small" c="soft">{rest.join(' ')}</Txt></View>; })}</View></Card> : null;
}

function Inside({ c, s, push }) {
  const levels = s.levels || [];
  const [topic, setTopic] = useState('');
  const short = (s.classes || []).filter((k) => !(levels.length && k.id === 'barista'));
  const more = (s.more || []).filter((k) => !(levels.length && /professional/i.test(k.title || '')));
  const grads = (s.graduates || []).filter((g) => g && g.image);
  const faq = (s.faq || []).filter((q) => q && q.q);
  return (
    <>
      <Hidden c={c} />
      <Columns share={1} at={700} left={<Photo uri={s.image} px={960} style={{ width: '100%', height: 280 }} />} right={<View style={{ gap: S.md }}><Head script={s.script} title={s.title} text={s.text} change={site('school', 'the Barista School')} /><Batch b={s.batch} /></View>} />
      <Numbers text={s.stats} />
      {levels.length ? <Levels s={s} levels={levels} push={push} /> : null}
      {short.length ? <><Head title={levels.length ? s.shortTitle || 'Short courses' : s.classesTitle} /><Grid min={260}>{short.map((k) => <Card key={k.id || k.title} pad={0} style={{ overflow: 'hidden' }}><Photo uri={k.image} style={{ width: '100%', height: 150, borderRadius: 0 }} /><View style={{ padding: S.lg, gap: S.sm }}><Txt t="head">{k.title}</Txt><Txt t="small" c="goldText">{k.length}</Txt><Txt t="small" c="soft">{k.text}</Txt><Ticks list={list(k.learn)} /></View></Card>)}</Grid></> : null}
      <Quiz s={s} push={push} onTopic={setTopic} />
      <Tools s={s} />
      {more.length ? <><Head title={s.moreTitle || 'More ways to learn'} /><Grid min={220}>{more.map((k) => <Card key={k.title} style={{ gap: S.xs }}><Txt t="strong">{k.title}</Txt><Txt t="small" c="soft">{k.text}</Txt></Card>)}</Grid></> : null}
      <Columns share={1} at={700}
        left={<Card style={{ gap: S.md }}><Txt t="head">{s.enrollTitle || 'How to join'}</Txt>{list(s.enroll).map((t, n) => <Txt key={t}>{n + 1}. {t}</Txt>)}<Txt t="small" c="goldText">{s.feeText}</Txt></Card>}
        right={<><Certificate s={s} name={c.brand.name} /><Check title={s.checkTitle} /></>} />
      {list(s.careers).length ? <Card style={{ gap: S.md }}><Txt t="head">{s.careersTitle || 'Where it leads'}</Txt><Ticks list={list(s.careers)} />{[s.welcome, s.refer].filter(Boolean).map((t) => <Txt key={t} t="small" c="soft">{t}</Txt>)}</Card> : null}
      {grads.length ? <Block label={s.graduatesTitle || 'Our graduates'}><Strip>{grads.map((g, n) => <View key={n} style={{ width: 180, gap: S.xs }}><Photo uri={g.image} px={480} style={{ width: 180, height: 180 }} /><Txt t="small" center>{g.caption}</Txt></View>)}</Strip></Block> : null}
      {faq.length ? <><Head title={s.faqTitle || 'Questions'} /><Questions list={faq} open={-1} /></> : null}
      <Ask key={topic} c={c} kind="class" title={s.askTitle || 'Ask the fee and dates'} text={s.askText} topics={topicsOf(s)} topic={topic} />
    </>
  );
}
const BARS = [['hands', 'Hands-on'], ['career', 'Career'], ['difficulty', 'Difficulty']];
function Bar({ label, v }) {
  const C = useC();
  const n = Math.max(0, Math.min(100, Number(v) || 0));
  return <View accessibilityLabel={`${label}, ${n} of 100`} style={{ gap: S.xxs }}><Txt t="tiny" c="soft">{label}</Txt><View style={{ height: 6, borderRadius: R.pill, backgroundColor: C.sunk }}><View style={{ height: 6, borderRadius: R.pill, width: `${n}%`, backgroundColor: C.gold }} /></View></View>;
}
function Levels({ s, levels, push }) {
  const { phone } = useStage();
  const rows = [['Length', (l) => l.length], ['For', (l) => l.tag], ['You learn', (l) => tagsOf(l).join(', ')], ['Includes', (l) => { const n = levels.indexOf(l); return n ? `${levels.slice(0, n).map((x) => x.level).join(' and ')} inside` : 'Starts from zero'; }], ['Certificate', () => 'Yes, numbered'], ['Fee', () => 'Ask us']];
  return (
    <>
      <Head title={s.levelsTitle || 'Pick your level'} text={s.levelsText} />
      <Grid min={240}>{levels.map((l) => (
        <Card key={l.id} pad={0} onPress={() => push('level', { id: l.id })} label={`${l.level}, ${l.name}`} style={{ overflow: 'hidden' }}>
          <Photo uri={l.image} style={{ width: '100%', height: 150, borderRadius: 0 }} />
          <View style={{ padding: S.lg, gap: S.sm }}><View style={{ flexDirection: 'row', gap: S.sm }}><Pill tone="gold" text={l.level} /><Pill text={l.tag} /></View><Txt t="head">{l.name}</Txt><Txt t="small" c="goldText">{l.length}</Txt><Txt t="small" c="soft">{tagsOf(l).join(', ')}</Txt>{BARS.map(([k, t]) => <Bar key={k} label={t} v={(l.bars || {})[k]} />)}</View>
        </Card>))}</Grid>
      <Card style={{ gap: S.md }}>
        <Txt t="head">{s.compareTitle || 'Which level is right for you?'}</Txt>
        {rows.map(([t, fn]) => <View key={t} style={{ gap: S.xs }}><Txt t="small" c="faint">{t}</Txt><View style={{ flexDirection: phone ? 'column' : 'row', gap: S.md }}>{levels.map((l) => <Txt key={l.id} t="small" style={{ flex: phone ? undefined : 1 }}>{phone ? `${l.level}: ` : ''}{fn(l)}</Txt>)}</View></View>)}
      </Card>
    </>
  );
}
// Three questions; each answer adds points to a class, the same as on the website.
const QUIZ = [
  ['What sounds most fun?', [['Making coffee and latte art', { foundation: 2, professional: 1 }], ['Colourful fruit drinks', { mocktail: 2 }], ['Looking after guests', { waiter: 2 }], ['Running the whole cafe', { cafe: 3 }]]],
  ['How much time do you have?', [['Just one day', { taster: 4 }], ['About two weeks', { foundation: 1, mocktail: 1, waiter: 1 }], ['About a month', { professional: 2 }], ['Two months', { cafe: 2 }]]],
  ['What is your goal?', [['A job in a cafe or hotel', { professional: 2 }], ['Just for fun', { taster: 2, foundation: 1 }], ['Opening my own cafe', { cafe: 3 }], ['Working abroad', { professional: 2, cafe: 1 }]]],
];
function pick(s, answers) {
  const score = {};
  answers.forEach((n, i) => Object.entries(QUIZ[i][1][n][1]).forEach(([k, v]) => { score[k] = (score[k] || 0) + v; }));
  const found = [...['foundation', 'professional', 'cafe'].map((id) => { const l = (s.levels || []).find((x) => x.id === id); return l && { id, level: id, title: l.name, length: l.length, text: l.text }; }),
    ...['mocktail', 'waiter'].map((id) => { const k = (s.classes || []).find((x) => x.id === id); return k && { id, title: k.title, length: k.length, text: k.text }; }),
    ...(s.more || []).filter((k) => /taster/i.test(k.title || '')).slice(0, 1).map((k) => ({ id: 'taster', title: k.title, text: k.text }))].filter(Boolean);
  return found.reduce((a, x) => (!a || (score[x.id] || 0) > (score[a.id] || 0) ? x : a), null);
}
function Quiz({ s, push, onTopic }) {
  const [a, setA] = useState([]);
  const got = a.length === QUIZ.length ? pick(s, a) : null;
  return (
    <Card style={{ gap: S.md }}>
      <Head title={s.quizTitle || 'Which class is for me?'} text={s.quizText} />
      {got ? <><Txt t="small" c="soft">We suggest</Txt><Txt t="figure">{got.title}</Txt>{got.length ? <Txt c="goldText">{got.length}</Txt> : null}<Txt c="soft">{got.text}</Txt><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{got.level ? <Btn title="See this level" onPress={() => push('level', { id: got.level })} /> : <Btn title="Put it in the form below" onPress={() => onTopic(got.title)} />}<Btn kind="quiet" title="Start again" onPress={() => setA([])} /></View></>
        : <Block label={`Question ${a.length + 1} of ${QUIZ.length}: ${QUIZ[a.length][0]}`}><Options list={QUIZ[a.length][1].map(([title], id) => ({ id, title, testID: `quiz-${id}` }))} onChange={(n) => setA([...a, n])} />{a.length ? <View style={{ flexDirection: 'row' }}><Btn small kind="quiet" title="One question back" onPress={() => setA(a.slice(0, -1))} /></View> : null}</Block>}
    </Card>
  );
}
function Tools({ s }) {
  const tools = (s.tools || []).filter((t) => t && t.name);
  const [at, setAt] = useState(0);
  if (!tools.length) return null;
  return <Card style={{ gap: S.md }}><Head title={s.toolsTitle || 'Tools you will use'} /><Chips options={tools.map((t, n) => [n, t.name])} value={at} onChange={setAt} /><Txt c="soft">{(tools[at] || tools[0]).text}</Txt></Card>;
}
export function Certificate({ s, name, course }) {
  const C = useC();
  if (s.certImage) return <Photo uri={s.certImage} px={960} style={{ width: '100%', aspectRatio: 1.4 }} />;
  return <View accessibilityLabel="A sample certificate" style={{ borderWidth: 2, borderColor: C.gold, backgroundColor: C.card, padding: S.xl, alignItems: 'center', gap: S.xs }}><Txt t="small" c="goldText">{name}</Txt><Txt t="strong">Certificate of completion</Txt><Txt t="figure">Your name here</Txt><Txt t="small" c="soft" center>has completed {course || 'the Barista class'} at {s.title}, Hetauda</Txt><Txt t="tiny" c="faint">No. PMBS-0001</Txt></View>;
}
function Check({ title }) {
  const [no, setNo] = useState(''); const [said, setSaid] = useState(null);
  const look = async () => { try { const r = await ask(`/api/school/certificate?no=${encodeURIComponent(no.trim())}`); setSaid({ tone: 'ok', title: r.name, text: [r.course, r.date].filter(Boolean).join(', ') }); } catch (e) { setSaid({ tone: 'bad', text: e.message }); } };
  return <Card style={{ gap: S.md }}><Field label={title || 'Check a certificate'} value={no} onChangeText={setNo} autoCapitalize="characters" maxLength={30} placeholder="PMBS-0001" testID="cert-no" /><Btn title="Check the number" disabled={!no.trim()} onPress={look} testID="cert-check" />{said ? <Notice {...said} /> : null}</Card>;
}
