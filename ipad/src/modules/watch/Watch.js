import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { useLive } from '../../core/live';
import { shareFile } from '../../core/out';
import { dayName, plural, rs, time } from '../../core/format';
import { act, ask, Btn, Card, Chips, FilterGroup, Filters, IconBtn, Load, Screen, Seg, Txt, Icons as I } from '../../ui';
import { csv } from '../sales/csv';
import { nepaliText, PeriodBar, spanText, useHeld, usePeriod } from '../sales/period';
import { TwoPane, useTwo } from '../sales/TwoPane';
import { markSeen, pathOf } from './data';
import { Entry } from './Entry';
import { KINDS, kindOf } from './kinds';
import { Days, Entries, People, Usual } from './Lists';
import { Rules } from './Rules';

const ONLY = [['look', 'Worth a look'], ['new', 'New'], ['all', 'Everything']];
const NONE = { kind: '', person: '', day: '', q: '', only: 'all' };
export default function Watch({ params, push }) {
  const period = usePeriod('month', params);
  const q = { from: period.from, to: period.to }; const path = pathOf(q); const live = useHeld(useLive(path, 60)); const d = live.data;
  const [rules, setRules] = useState(false); const [tab, setTab] = useState('entries'); const [f, setF] = useState({ ...NONE, only: 'look' }); const [picked, setPicked] = useState('');
  // Another part may open it at one kind or one entry: go('watch', 'main', { from, to, kind, id, only }).
  useEffect(() => { if (params.kind || params.id || params.only) { setTab('entries'); setF({ ...NONE, kind: params.kind || '', only: params.only || 'all' }); setPicked(params.id || ''); } }, [params]);
  const view = { tab, setTab, f, setF, picked, setPicked };
  const share = () => act(() => shareFile(csv([['Date', 'Time', 'Kind', 'What', 'Details', 'Amount (Rs)', 'Signed in', 'Bill', 'Worth a look', 'Seen', 'Note'], ...d.rows.map((r) => [r.day, time(r.at), kindOf(r.kind).one, r.title, r.text, r.amount, r.name, r.billNo, r.look ? 'yes' : '', r.seen ? 'yes' : '', (r.seen && r.seen.note) || '']), ...(d.total > d.rows.length ? [['', '', '', `Only the newest ${d.rows.length} of ${d.total} entries. Choose fewer days for the others.`]] : [])]), `Pick Me watch ${d.from} to ${d.to}.csv`, 'text/csv'), d.total > d.rows.length ? `The file holds the newest ${d.rows.length} of ${d.total}` : undefined);
  return (
    <Screen title="Watch" note={[spanText(period.from, period.to), nepaliText(period.from, period.to)].filter(Boolean).join(', ')} live={live} scroll={false}
      actions={<><IconBtn icon={I.Share} label="Share this list as a file" disabled={!d} onPress={share} testID="watch-share" /><IconBtn icon={I.Settings} label="Rules: what is worth a look" disabled={!d} onPress={() => setRules(true)} testID="rules" /></>}
      head={<PeriodBar period={period} ids={['today', 'week', 'month', 'quarter']} />}>
      <View style={{ height: S.lg }} />
      <Load of={live} rows={8}>{(v) => <View style={{ flex: 1, opacity: live.old ? 0.45 : 1 }} pointerEvents={live.old ? 'none' : 'auto'}><Body d={v} path={path} q={q} view={view} push={push} /></View>}</Load>
      {d ? <Rules open={rules} onClose={() => setRules(false)} rules={d.rules} staffLimit={d.staffLimit} /> : null}
    </Screen>
  );
}

function Body({ d, path, q, view, push }) {
  const two = useTwo(); const right = useRef(null);
  const { tab, setTab, f, setF, picked, setPicked } = view;
  const set = (v) => { setF((o) => ({ ...o, ...v })); setTab('entries'); setPicked(''); };
  const base = useMemo(() => {
    const words = f.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return d.rows.filter((r) => (!f.person || r.name === f.person) && (!f.day || r.day === f.day) && (f.only === 'all' || (f.only === 'look' ? r.look : r.isNew)) && words.every((w) => `${r.title} ${r.text} ${r.name} ${r.billNo} ${r.orderId} ${(r.seen && r.seen.note) || ''}`.toLowerCase().includes(w)));
  }, [d, f]);
  const count = (k) => base.filter((r) => r.kind === k).length; const news = d.rows.filter((r) => r.isNew).length; const unseen = d.rows.filter((r) => r.look && !r.seen).length;
  // Opened with nothing left to look at: the newest entries, under their own heading, not an empty list under a filter she never chose.
  const calm = tab === 'entries' && !base.length && f.only === 'look' && !f.kind && !f.person && !f.day && !f.q && !news && !unseen && d.total > 0;
  const rows = calm ? d.rows.slice(0, 8) : f.kind ? base.filter((r) => r.kind === f.kind) : base; const fresh = rows.filter((r) => r.isNew); const chosen = d.rows.find((r) => r.id === picked) || rows.find((r) => r.isNew) || rows[0];
  // The entry stays chosen after it is marked, although it is not new any more.
  useEffect(() => { if (two && !picked && chosen) setPicked(chosen.id); }, [two, picked, chosen, setPicked]);
  const id = chosen ? chosen.id : ''; useEffect(() => { if (right.current) right.current.scrollTo({ y: 0, animated: false }); }, [id]);
  const open = (v) => { if (two) setPicked(v); else push('entry', { ...q, id: v }); };
  const filtered = Boolean(f.kind || f.person || f.day || f.q || f.only !== 'all');
  const all = async () => { if (await ask(`Mark ${plural(fresh.length, 'entry', 'entries')} as seen?`, 'They stay in the list, and each can be marked as not seen again.', 'Mark as seen', { bad: false, no: 'Not now' })) markSeen(path, fresh.map((r) => r.id)); };
  return (
    <TwoPane rightRef={right} right={chosen ? <Entry e={chosen} path={path} /> : null} left={(
      <>
        <Card style={{ gap: S.sm }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.md }}>
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 240 }}>
              <Txt t="figure">{news ? `${news} new to look at` : unseen ? 'Nothing new' : 'You have seen everything'}</Txt>
              <Txt t="small" c="soft">{!news && unseen ? `${plural(unseen, 'older one is', 'older ones are')} not marked as seen. ` : ''}{plural(d.total, 'entry', 'entries')}. In the same days {plural(d.bills, 'bill was', 'bills were')} made, {rs(d.sales)}. It shows what was written down, not who is right or wrong.</Txt>
            </View>
            {calm ? <Btn small title={`Show all ${plural(d.total, 'entry', 'entries')}`} onPress={() => set(NONE)} testID="show-all" /> : fresh.length > 1 ? <Btn small title="Mark all as seen" onPress={all} testID="all-seen" /> : null}
          </View>
        </Card>
        <Seg options={[['entries', 'Entries'], ['people', 'People'], ['days', 'Days'], ['usual', 'Usual']]} value={tab} onChange={setTab} />
        {tab === 'entries' ? (
          <View style={{ gap: S.md }}>
            <Filters value={f.q} onChange={(v) => set({ q: v })} placeholder="Search a bill number, name or reason" set={Boolean(f.kind) || f.only !== 'all'} onClear={() => set(NONE)}>
              <FilterGroup label="Which entries"><Seg small options={ONLY} value={f.only} onChange={(v) => set({ only: v })} /></FilterGroup>
              <FilterGroup label="Kind"><Chips value={f.kind} onChange={(v) => set({ kind: v })} options={[['', 'All kinds'], ...Object.entries(KINDS).filter(([k]) => count(k) || f.kind === k).map(([k, v]) => [k, `${v.name} ${count(k)}`])]} /></FilterGroup>
            </Filters>
            {!calm && (f.only !== 'all' || f.kind) ? <Txt t="small" c="soft">Shown: {[(ONLY.find(([v]) => v === f.only) || ONLY[2])[1].toLowerCase(), f.kind && KINDS[f.kind] ? KINDS[f.kind].name.toLowerCase() : ''].filter(Boolean).join(', ')}, {rows.length} of {d.rows.length}</Txt> : null}
            {f.person || f.day ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{f.person ? <Btn small icon={I.X} title={f.person} label={`Stop showing only ${f.person}`} onPress={() => set({ person: '' })} /> : null}{f.day ? <Btn small icon={I.X} title={dayName(f.day)} label={`Stop showing only ${dayName(f.day)}`} onPress={() => set({ day: '' })} /> : null}</View> : null}
            {d.total > d.rows.length ? <Txt t="small" c="faint">These are the newest {d.rows.length} of {d.total}. Choose fewer days to see the others.</Txt> : null}
          </View>
        ) : null}
        {calm && d.total > rows.length ? <Txt t="strong" accessibilityRole="header">The newest {rows.length} of {d.total}</Txt> : null}
        {tab === 'entries' ? <Entries rows={rows} chosen={two && chosen ? chosen.id : ''} onPick={open} filtered={filtered && d.total > 0} onClear={() => set(NONE)} /> : tab === 'people' ? <People d={d} onPick={(person) => set({ ...NONE, person })} /> : tab === 'days' ? <Days d={d} onPick={(day) => set({ ...NONE, day })} /> : <Usual d={d} onPick={(kind) => set({ ...NONE, kind })} />}
      </>
    )} />
  );
}
