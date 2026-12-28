// The bell: what happened in the cafe in the last four days, by day. Opening the page marks everything as seen; what was new
// stays marked until she leaves the page.
import React, { useContext, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { post } from '../../core/api';
import { Active, change, refresh, useLive } from '../../core/live';
import { ago, dayName, dayOf, plural, time } from '../../core/format';
import { useNav } from '../../nav/context';
import { Chips, Empty, Icons as I, Load, Row, Screen, Section } from '../../ui';
import { about, FILTERS, open, plain } from './kinds';
import PushCard from './PushCard';

const LIST = '/api/desk/notices';
export default function Notices() {
  const { go } = useNav();
  const live = useLive(LIST, 20);
  const fresh = useFresh(live.data);
  const [filter, setFilter] = useState('');
  const rows = (live.data ? live.data.rows : []).map((n) => ({ ...n, about: about(n) })).filter((n) => !filter || n.about.filter === filter);
  const days = [...new Set(rows.map((n) => dayOf(n.at)))];
  const n = rows.filter((x) => fresh.has(x.id)).length;
  const list = (
    <Load of={live} rows={6} empty={(d) => (d.rows.length ? null : <Section><Empty icon={I.Bell} title="Nothing has rung in the last four days" text="New orders, cash, low stock and what staff ask for show here." /></Section>)}>{() => (days.length ? days.map((day) => (
      <Section key={day} title={dayName(day)} gap={S.xs}>
        <View>{rows.filter((x) => dayOf(x.at) === day).map((x, i, all) => <Notice key={x.id} n={x} isNew={fresh.has(x.id)} last={i === all.length - 1} onPress={x.about.to ? () => open(go, x.about.to) : undefined} />)}</View>
      </Section>)) : <Section><Empty icon={I.Bell} title="Nothing of this kind" text="The last four days are kept here." action="Show all" onAction={() => setFilter('')} /></Section>)}</Load>
  );
  return (
    <Screen title="Notifications" note={live.data ? (n ? `${plural(n, 'new one', 'new ones')} since you last looked` : 'You have seen everything') : 'Everything the bell has rung for'} live={live} testID="notices">
      <Chips options={FILTERS} value={filter} onChange={setFilter} />
      <PushCard folded />{list}
    </Screen>
  );
}
function Notice({ n, isNew, last, onPress }) {
  const C = useC();
  const body = plain(n.body);
  return <Row icon={n.about.icon} tone={n.about.tone} title={plain(n.title)} sub={[isNew ? ago(n.at) : time(n.at), body].filter(Boolean).join('. ')} lines={3} last={last} onPress={onPress} testID={`notice-${n.kind}`}
    right={isNew ? <View accessibilityLabel="New" style={{ width: S.sm, height: S.sm, borderRadius: R.pill, backgroundColor: C.gold }} /> : null} />;
}
// The ids that were new in this visit. Seen by the server as soon as they are on her screen.
function useFresh(data) {
  const active = useContext(Active);
  const [ids, setIds] = useState(() => new Set());
  const busy = useRef(false); const top = useRef('');
  useEffect(() => { if (!active) { setIds(new Set()); top.current = ''; } }, [active]);
  // The list on the iPad may be a minute old when she opens the page: what the cafe adds to it now is new as well.
  useEffect(() => {
    if (!active || !data) return;
    const added = top.current ? data.rows.filter((r) => r.at > top.current).map((r) => r.id) : [];
    top.current = data.rows.reduce((t, r) => (r.at > t ? r.at : t), top.current || ' ');
    if (added.length) setIds((s) => new Set([...s, ...added]));
  }, [active, data]);
  useEffect(() => {
    if (!active || !data || !data.unread || busy.current) return;
    setIds((s) => new Set([...s, ...data.rows.filter((r) => r.unread).map((r) => r.id)]));
    busy.current = true;
    change(LIST, (d) => ({ unread: 0, rows: d.rows.map((r) => ({ ...r, unread: false })) }));
    post('/api/desk/notices/seen').catch(() => {}).finally(() => { busy.current = false; refresh(LIST); });
  }, [active, data]);
  return ids;
}
