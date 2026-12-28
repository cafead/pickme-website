// Every saved version of the website. Going back puts one of them on the website again; the one from now stays in the list.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { get } from '../../core/api';
import { refresh, useLive } from '../../core/live';
import { saveContent } from '../../core/content';
import { adLabel, ago, dayOf, plural, t12, time } from '../../core/format';
import { useNav } from '../../nav/context';
import { act, ask, Btn, Columns, Empty, Icons as I, Line, Load, Pill, Row, Screen, SearchBox, Section, toast, Txt } from '../../ui';
import { HISTORY, short, stamp, useWho } from './data';
import { DAY } from './words';

const nice = (s) => String(s || '').replace(/ › /g, ', ').replace(/\b([a-z]{3,})([A-Z][a-z]+)\b/g, (_, x, y) => `${x} ${y.toLowerCase()}`).replace(DAY, (_, d) => adLabel(d)).replace(/^(?!iPad\b)./, (c) => c.toUpperCase());
// The server writes raw values: true, "07:00". She reads On and 7:00 AM.
// A long text is cut by the server: when both beginnings are the same, the arrow would say nothing.
const value = (s) => { const [a, b, more] = s.split(' → '); return more === undefined && a === b && a.endsWith('..."') ? `The text was changed further on: ${a.slice(1, -1)}` : told(s); };
const told = (s) => s.split(' → ').map((x) => (x === 'true' ? 'On' : x === 'false' ? 'Off' : /^"\d\d:\d\d"$/.test(x) ? t12(x.slice(1, -1)) : x === '""' ? 'Empty' : x.replace(/^"(.*)"$/s, '$1'))).join(' → ');
// A version's own note, else its first change in words.
const titleOf = (v) => nice(v.note) || (v.changes.length ? nice(v.changes[0].split(': ')[0]) + (v.changes.length > 1 ? ` and ${v.changes.length - 1} more` : '') : 'Saved without a change');

export function VersionRow({ v, now, on, who, last, onPress }) {
  return <Row icon={now ? I.Globe : I.History} tone={now ? 'ok' : undefined} title={titleOf(v)} sub={`${who(v.by)}, ${short(v.at)}`} last={last} onPress={onPress} right={now ? <Pill text="Live now" tone="ok" /> : on ? <Pill text="Shown" tone="gold" /> : null} testID="version" />;
}

export default function Versions({ params, push, back }) {
  const { width } = useNav();
  const wide = width >= 880;
  const live = useLive(HISTORY, 60);
  const who = useWho();
  const [picked, setPicked] = useState(params.id || '');
  const [find, setFind] = useState('');
  const [many, setMany] = useState(30);
  const all = live.data || [];
  const rows = all.filter((v) => `${v.note} ${v.changes.join(' ')} ${who(v.by)} ${stamp(v.at)}`.toLowerCase().includes(find.trim().toLowerCase()));
  const chosen = rows.find((v) => v.id === picked) || rows[0];
  const list = (
    <>
      <SearchBox value={find} onChange={setFind} placeholder="Search a price, a text or a day" />
      <Section gap={S.xs}>
        <Load of={live} rows={6}>{() => (rows.length ? <View>{rows.slice(0, many).map((v, i, shown) => <VersionRow key={v.id} v={v} now={v.id === all[0].id} on={wide && chosen.id === v.id && v.id !== all[0].id} who={who} last={i === shown.length - 1} onPress={() => (wide ? setPicked(v.id) : push('version', { id: v.id }))} />)}</View> : <Empty icon={I.Search} title="Nothing found" text="Try another word, or a day such as 27 December." action="Show all versions" onAction={() => setFind('')} />)}</Load>
        {rows.length > many ? <Btn kind="quiet" title="Show older ones" onPress={() => setMany(many + 60)} /> : null}
      </Section>
    </>
  );
  return (
    <Screen title="Website versions" note={all.length ? `${plural(all.length, 'version')}, newest first. The last 150 are kept.` : ''} back={back} live={live} testID="versions">
      {wide && chosen ? <Columns share={1} left={list} right={<Detail key={chosen.id} v={chosen} all={all} who={who} done={() => setPicked('')} />} /> : list}
    </Screen>
  );
}
export function Version({ params, back }) {
  const live = useLive(HISTORY, 60);
  const who = useWho();
  const v = (live.data || []).find((x) => x.id === params.id);
  return (
    <Screen title="Version" note={v ? nice(stamp(v.at)) : ''} back={back} live={live} testID="version-page">
      <Load of={live} rows={5}>{(all) => (v ? <Detail v={v} all={all} who={who} done={back} /> : <Empty icon={I.History} title="This version is no longer kept" text="Only the last 150 versions stay." action="Back to the versions" onAction={back} />)}</Load>
    </Screen>
  );
}

function Changes({ list, max = 40 }) {
  return <View style={{ gap: S.sm }}>{list.slice(0, max).map((c, i) => { const at = c.indexOf(': '); return <View key={i}><Txt t="small" c="faint">{nice(at > 0 ? c.slice(0, at) : c)}</Txt>{at > 0 ? <Txt t="body">{value(c.slice(at + 2))}</Txt> : null}</View>; })}{list.length > max ? <Txt t="small" c="faint">And {list.length - max} more</Txt> : null}</View>;
}
function Detail({ v, all, who, done }) {
  const at = all.findIndex((x) => x.id === v.id);
  const later = all.slice(0, at); // saved after it: undone when she goes back
  const goBack = async () => {
    if (!await ask('Put this version on the website?', `The menu, prices, texts and photos become as they were ${stamp(v.at)}. ${plural(later.length, 'later save')} no longer ${later.length === 1 ? 'counts' : 'count'}. Orders, bills and customers are not touched. Today's website stays in the list, so you can come back to it.`, 'Put it on the website', { bad: false, no: 'Leave it' })) return;
    const old = await act(() => get(`${HISTORY}/${v.id}`));
    if (!old) return;
    const r = await act(() => saveContent((c) => ({ ...old, _rev: c._rev }), `Went back to ${adLabel(dayOf(v.at))}, ${time(v.at)}`));
    if (r) { await refresh(HISTORY); toast(`The website is back to ${stamp(v.at)}`); done(); }
  };
  return (
    <>
      <Section title={titleOf(v)} note={`${who(v.by)}, ${stamp(v.at)} (${ago(v.at)})`} testID="version-detail">
        {v.changes.length ? <><Txt t="small" c="soft">What was changed with this save</Txt><Changes list={v.changes} /></> : <Txt t="body" c="soft">No single change was written down for this one.</Txt>}
      </Section>
      {at === 0 ? <Section><Row icon={I.Globe} tone="ok" title="This is the website now" sub="Choose an older version to go back" last /></Section> : (
        <Section title="Go back to this version" note={`${plural(later.length, 'later save')} would be undone`}>
          <Btn kind="main" icon={I.Undo2} title="Put this version on the website" onPress={goBack} style={{ alignSelf: 'flex-start' }} testID="go-back" />
          <Line />
          <Txt t="small" c="soft">This is what would be undone</Txt>
          {later.map((x) => <View key={x.id} style={{ gap: S.xs }}><Txt t="small" style={{ fontWeight: '600' }}>{who(x.by)}, {stamp(x.at)}</Txt>{x.changes.length ? <Changes list={x.changes} max={5} /> : <Txt t="small" c="faint">{nice(x.note) || 'No change written down'}</Txt>}</View>).slice(0, 12)}
          {later.length > 12 ? <Txt t="small" c="faint">And {plural(later.length - 12, 'more save')}</Txt> : null}
        </Section>
      )}
    </>
  );
}
