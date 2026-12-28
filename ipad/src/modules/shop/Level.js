// One level of the Barista School: highlights, chapters, a closer look, the days or weeks, and what is included.
import React, { useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Chips, Columns, Empty, Icons as I, Pill, Txt } from '../../ui';
import { S } from '../../core/theme';
import { useContent } from '../../core/content';
import { Head, Page, site } from './Stage';
import { Photo, Strip, Ticks } from './parts';
import { Batch, Certificate, Hidden, Numbers, list, topicsOf } from './School';
import { Ask } from './ClassForm';

export default function Level({ params, push, back }) {
  const { data: c } = useContent();
  const s = (c && c.school) || {}; const levels = s.levels || [];
  const l = levels.find((x) => x.id === params.id);
  if (!l) return <Page title="Barista School" back={back} push={push}><Empty icon={I.Coffee} title="This level is not there" action="Back" onAction={back} /></Page>;
  const next = levels[levels.indexOf(l) + 1];
  const looks = l.looks || [];
  return (
    <Page title={l.name} back={back} push={push}>
      <Hidden c={c} />
      <Columns share={1} at={700} left={<Photo uri={l.image} px={960} style={{ width: '100%', height: 300 }} />} right={<View style={{ gap: S.md }}><View style={{ flexDirection: 'row', gap: S.sm }}><Pill tone="gold" text={l.level} />{l.tag ? <Pill text={l.tag} /> : null}</View><Head title={l.headline} text={l.text} change={site('levels', l.name)} /><Txt t="strong" c="goldText">{l.length}</Txt></View>} />
      {(l.highlights || []).length ? <><Head title={l.highlightsTitle || 'The highlights'} /><Strip>{l.highlights.map((h) => <Card key={h.title} pad={0} style={{ width: 260, overflow: 'hidden' }}><Photo uri={h.image} px={480} style={{ width: 260, height: 170, borderRadius: 0 }} /><View style={{ padding: S.lg, gap: S.xs }}><Txt t="strong">{h.title}</Txt><Txt t="small" c="soft">{h.text}</Txt></View></Card>)}</Strip></> : null}
      {(l.chapters || []).map((h) => <Columns key={h.title} share={1} at={700} left={<Photo uri={h.image} px={960} style={{ width: '100%', height: 240 }} />} right={<View style={{ gap: S.sm }}><Txt t="small" c="goldText">{h.kicker}</Txt><Txt t="figure">{h.title}</Txt><Txt c="soft">{h.text}</Txt><Ticks list={list(h.facts)} /></View>} />)}
      <Numbers text={l.stats} />
      {looks.length ? <Looks title={l.looksTitle} looks={looks} /> : null}
      {list(l.path).length ? <Card style={{ gap: S.md }}><Txt t="head">{l.pathTitle}</Txt>{list(l.path).map((t, n) => <View key={t} style={{ flexDirection: 'row', gap: S.md }}><Txt t="strong" c="goldText" style={{ width: 76 }}>{l.pathUnit || 'Day'} {n + 1}</Txt><Txt style={{ flex: 1 }}>{t}</Txt></View>)}</Card> : null}
      <Columns share={1} at={700} left={<Card style={{ gap: S.md }}><Txt t="head">{l.includesTitle || 'What is included'}</Txt><Ticks list={list(l.includes)} /><Txt t="small" c="goldText">{s.feeText}</Txt></Card>} right={<><Certificate s={s} name={c.brand.name} course={l.name} /><Batch b={s.batch} /></>} />
      {l.endTitle ? <Head title={l.endTitle} /> : null}
      <Ask c={c} kind="class" title={s.askTitle || 'Ask the fee and dates'} text={s.askText} topics={topicsOf(s)} topic={l.name} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{next ? <Btn icon={I.ArrowRight} title={`Next: ${next.name}`} onPress={() => push('level', { id: next.id })} /> : null}<Btn title="All levels" onPress={back} /></View>
    </Page>
  );
}
function Looks({ title, looks }) {
  const [at, setAt] = useState(0);
  const x = looks[at] || looks[0];
  return <Card style={{ gap: S.md }}><Head title={title || 'Take a closer look'} /><Chips options={looks.map((k, n) => [n, k.name])} value={at} onChange={setAt} /><Columns share={1} at={700} left={<Photo uri={x.image} px={960} style={{ width: '100%', height: 220 }} />} right={<Txt c="soft">{x.text}</Txt>} /></Card>;
}
