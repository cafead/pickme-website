import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { post } from '../../core/api';
import { change, refresh } from '../../core/live';
import { adLabel, dayOf } from '../../core/format';
import { useNav } from '../../nav/context';
import { Bone, Btn, Chips, Empty, Grid, Icons, Load, Notice, Rise, Row, Screen, Section, Toggle, Txt, act, ask } from '../../ui';
import { FILTERS } from './kinds';
import { PATH, useIdeas, useOpened, usePhotoOf } from './data';
import IdeaCard, { Cover } from './IdeaCard';
import Look from './Look';
import OwnSheet from './OwnSheet';
import { useSwitchOn } from '../../core/session';

const usd = (n) => `$${Number(n || 0).toFixed(2)}`;
const PICK = { heart: (r) => r.heart, tried: (r) => r.tried, own: (r) => r.kind === 'own' };
const NONE = {
  heart: ['Nothing loved yet', 'Press the heart on an idea and it stays here.'],
  hidden: ['Nothing hidden', 'Ideas you marked "Not for me" are kept here.'],
  tried: ['Nothing tried yet', 'When you have tried an idea, mark it. Claude then suggests things that go with it.'],
  own: ['None of your own yet', 'Saw something on Instagram or TikTok? Copy its link and keep it here.'],
};
// Cards in columns that end at their own height, like a magazine's page.
function Pages({ rows, n, draw }) {
  return <View style={{ flexDirection: 'row', gap: S.lg }}>{Array.from({ length: n }, (_, i) => <View key={i} style={{ flex: 1, gap: S.lg }}>{rows.filter((_r, k) => k % n === i).map((r, k) => (k < 3 ? <Rise key={r.id} n={k * n + i + 1}>{draw(r)}</Rise> : <View key={r.id}>{draw(r)}</View>))}</View>)}</View>;
}
function Looking() {
  const C = useC();
  return (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: C.goldSoft, borderRadius: R.lg, padding: S.lg, flexDirection: 'row', alignItems: 'center', gap: S.md }}>
      <Icons.Search size={22} color={C.goldText} /><View style={{ flex: 1 }}><Txt t="strong">Claude is looking on the web for you</Txt><Txt t="small" c="soft">This takes a few minutes. You can go on working; the ideas will be here.</Txt></View>
    </View>
  );
}
export default function Ideas({ push }) {
  const live = useIdeas();
  const { width } = useNav();
  const photoOf = usePhotoOf();
  const [pick, setPick] = useState('all'); const how = useSwitchOn();
  const [own, setOwn] = useState(false);
  const seen = useRef(null); // what was new when she opened the page stays marked while she reads
  if (seen.current === null && live.data) seen.current = live.data.seenAt || '';
  useOpened();
  const n = width >= 900 ? 3 : width >= 560 ? 2 : 1;
  const open = (r) => push('idea', { id: r.id });
  const fresh = async () => {
    const d = live.data; const last = d.sets[0];
    if (!(await ask('Look for new ideas now?', `Claude reads the web for a few minutes and is paid from the Claude credit.${last ? ` The last set cost ${usd(last.usd)}.` : ''} This month ${usd(d.credit.usd)} of ${usd(d.credit.limit)} is used.`, 'Look for ideas', { bad: false, no: 'Not now' }))) return;
    await act(async () => { const now = await post(`${PATH}/fresh`); change(PATH, () => now); refresh(PATH); });
  };
  return (
    <Screen title="New ideas" note="What cafes do now, made to fit Pick Me" live={live} actions={<><Btn icon={Icons.Plus} title="My own idea" onPress={() => setOwn(true)} testID="idea-own" />{live.data && !live.data.on ? null : <Btn kind="main" icon={Icons.Sparkles} title="Find new ideas" disabled={!live.data || Boolean(live.data.making)} onPress={fresh} testID="idea-fresh" />}</>}>
      <Load of={live} rows={5}>{(d) => {
        const every = [...d.own, ...d.rows]; const all = every.filter((r) => !r.hidden); const away = every.filter((r) => r.hidden);
        const count = (k) => all.filter(PICK[k]).length;
        const isNew = (r) => r.kind !== 'own' && r.at > seen.current;
        const card = (r) => <IdeaCard key={r.id} r={r} photo={photoOf(r)} isNew={isNew(r)} onPress={() => open(r)} />;
        const list = pick === 'hidden' ? away : pick === 'all' ? all.filter((r) => r.kind !== 'own') : all.filter(PICK[pick] || ((r) => r.kind === pick));
        const newest = d.sets[0] && d.sets[0].id;
        const now = list.filter((r) => r.set === newest); const old = list.filter((r) => r.set !== newest);
        const cover = pick === 'all' && now[0];
        return (
          <>
            <Chips options={[...FILTERS, ['heart', count('heart') ? `Loved ${count('heart')}` : 'Loved'], ['tried', count('tried') ? `Tried ${count('tried')}` : 'Tried'], ['own', count('own') ? `Mine ${count('own')}` : 'Mine'], ...(away.length ? [['hidden', `Hidden ${away.length}`]] : [])]} value={pick} onChange={setPick} />
            {d.on ? null : <Notice title="Claude is not switched on yet" text={`${how} Then Claude finds new ideas here. You can already keep your own.`} />}
            {d.making ? <Looking /> : null}
            {d.error && !d.making ? <Row icon={Icons.TriangleAlert} tone="warn" title="The last search did not work" sub={d.error} last /> : null}
            {!list.length && d.making ? <Grid min={260}>{[1, 2, 3].map((k) => <Bone key={k} h={220} r={R.lg} />)}</Grid> : null}
            {!list.length && !d.making ? (NONE[pick]
              ? <Empty icon={pick === 'heart' ? Icons.Heart : pick === 'tried' ? Icons.CircleCheck : Icons.Lightbulb} title={NONE[pick][0]} text={NONE[pick][1]} action={pick === 'own' ? 'Add my own idea' : 'Show all ideas'} onAction={() => (pick === 'own' ? setOwn(true) : setPick('all'))} />
              : <Empty icon={Icons.Lightbulb} title={d.rows.length ? 'No ideas of this kind now' : 'Your ideas will be here'} text={d.on ? 'Press Find new ideas and Claude looks for drinks, food, design, posts and festivals that fit Pick Me.' : 'Keep your own, or look on Instagram and TikTok below.'} quiet />) : null}
            {cover ? <Cover r={cover} photo={photoOf(cover)} wide={width >= 700} isNew={isNew(cover)} onPress={() => open(cover)} /> : null}
            {pick === 'all' ? <Pages n={n} rows={now.slice(1)} draw={card} /> : <Pages n={n} rows={list} draw={card} />}
            {pick === 'all' && old.length ? <><Txt t="head" accessibilityRole="header" style={{ marginTop: S.lg }}>Earlier ideas</Txt><Pages n={n} rows={old} draw={card} /></> : null}
            <Grid min={340}>
              <Section title="Look yourself"><Look /></Section>
              <Section title="About this page" gap={0}>
                <Toggle title="New ideas every week" disabled={!d.on && !d.weekly} note={!d.on ? 'Not possible until Claude is switched on' : d.sets[0] ? `Last on ${adLabel(dayOf(d.sets[0].at))}, it cost ${usd(d.sets[0].usd)}` : 'Paid from the Claude credit'} value={d.weekly} onChange={(on) => { change(PATH, (q) => ({ ...q, weekly: on })); act(() => post(`${PATH}/weekly`, { on })).then(() => refresh(PATH)); }} />
                <Row icon={Icons.Link} title="Connections" sub="Google, TikTok and WhatsApp" onPress={() => push('connect')} last testID="idea-connect" />
              </Section>
            </Grid>
          </>
        );
      }}</Load>
      <OwnSheet open={own} onClose={(kept) => { setOwn(false); if (kept) setPick('own'); }} />
    </Screen>
  );
}
