// Which days a page is about. Sales and Watch both use it: chips for the usual choices, a sheet with two calendars for others.
import React, { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { S, useC } from '../../core/theme';
import { BS } from '../../core/bs';
import { addDays, adLabel, bsLabel, dayName, today, weekday } from '../../core/format';
import { IconBtn, Icons as I, Chips, Columns, Sheet, Txt } from '../../ui';

const LAST = { today: [0, 0], yesterday: [1, 1], week: [6, 0], month: [29, 0], quarter: [89, 0], year: [364, 0] };
export const NAMES = { today: 'Today', yesterday: 'Yesterday', week: '7 days', month: '30 days', quarter: '90 days', year: '365 days', dates: 'Choose dates' };

export const daysIn = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
export function rangeOf(id, dates) {
  const t = today();
  if (id === 'dates' && dates) return dates;
  if (id === 'nepali') { const b = BS.toBS(t); return b ? { from: BS.toAD(b.y, b.m, 1), to: t } : { from: addDays(t, -29), to: t }; }
  const [a, b] = LAST[id] || LAST.today; return { from: addDays(t, -a), to: addDays(t, -b) };
}
const monthName = (t) => { const b = BS.toBS(t); return b ? `${BS.MONTHS[b.m - 1]} so far` : 'This month'; };
const year = (d, to) => (d.slice(0, 4) === to.slice(0, 4) ? '' : ` ${d.slice(0, 4)}`);
// "Sunday, 28 Dec" for one day, "22 Dec to 28 Dec" for several.
export const spanText = (from, to) => (from === to ? dayName(from) : `${adLabel(from)}${year(from, to)} to ${adLabel(to)}${year(to, today())}`);
export const nepaliText = (from, to) => (from === to ? bsLabel(from) : [bsLabel(from), bsLabel(to)].filter(Boolean).join(' to '));

// const period = usePeriod('week'); period.from, period.to, period.days; <PeriodBar period={period} ids={['today', …]} />
// `params` of the page may name the days: { from, to }, also when another part opens it again later.
export function usePeriod(first, params) {
  const [id, setId] = useState(first); const [dates, setDates] = useState(null);
  const given = useRef(null);
  if (params.from && given.current !== params) { given.current = params; setDates({ from: params.from, to: params.to || params.from }); setId('dates'); }
  const t = today(); // a page left open past midnight moves on with the day
  return useMemo(() => { const r = rangeOf(id, dates); return { id, ...r, days: daysIn(r.from, r.to), today: t, choose: setId, pick: (from, to) => { setDates({ from, to }); setId('dates'); } }; }, [id, dates, t]);
}
// While other days are being fetched the last figures stay, paler, so the page does not jump. `old` = they are not of these days.
export function useHeld(live) {
  const last = useRef(null); if (live.data) last.current = live.data;
  return live.data || live.error || !last.current ? { ...live, old: false } : { ...live, data: last.current, old: true };
}
// The same choice as a button for the page's header.
// nepali: the sheet also offers the Nepali month so far.
export function DatesBtn({ period, nepali }) {
  const [open, setOpen] = useState(false);
  return <><IconBtn icon={I.CalendarDays} label="Choose dates" onPress={() => setOpen(true)} testID="choose-dates" /><DatesSheet quick={nepali ? [monthName(period.today), () => { period.choose('nepali'); setOpen(false); }] : null} open={open} from={period.from} to={period.to} onClose={() => setOpen(false)} onPick={(a, b) => { period.pick(a, b); setOpen(false); }} /></>;
}
// dates={false}: the days are chosen in the header, and only shown here once they are chosen.
export function PeriodBar({ period, ids, dates = true }) {
  const [open, setOpen] = useState(false);
  const chosen = period.id === 'dates' ? spanText(period.from, period.to) : period.id === 'nepali' && !ids.includes('nepali') ? monthName(period.today) : ''; const own = chosen || NAMES.dates;
  return (
    <>
      <Chips value={chosen ? 'dates' : period.id} onChange={(v) => (v === 'dates' ? setOpen(true) : period.choose(v))} options={[...ids.map((i) => [i, i === 'nepali' ? monthName(period.today) : NAMES[i]]), ...(dates || chosen ? [['dates', own]] : [])]} />
      <DatesSheet open={open} from={period.from} to={period.to} onClose={() => setOpen(false)} onPick={(a, b) => { period.pick(a, b); setOpen(false); }} />
    </>
  );
}

const at = (day) => new Date(`${day}T12:00:00`); // midday, so no time zone can move the day
const dayFrom = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function DatesSheet({ quick, open, from, to, onClose, onPick }) {
  const C = useC();
  const [a, setA] = useState(from); const [b, setB] = useState(to);
  React.useEffect(() => { if (open) { setA(from); setB(to); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const one = (title, value, set) => (
    <View style={{ gap: S.sm }}>
      <Txt t="head">{title}</Txt>
      <Txt t="small" c="soft">{weekday(value)}, {adLabel(value)}{bsLabel(value) ? ` (${bsLabel(value)})` : ''}</Txt>
      <DateTimePicker value={at(value)} mode="date" display="inline" maximumDate={at(today())} accentColor={C.gold} themeVariant={C.dark ? 'dark' : 'light'} onChange={(e, d) => { if (d) set(dayFrom(d)); }} />
    </View>
  );
  const turned = a > b;
  return (
    <Sheet open={open} onClose={onClose} title="Choose the days" action="Show these days" onAction={() => (turned ? onPick(b, a) : onPick(a, b))} wide>
      {quick ? <Chips value="" options={[['q', quick[0]]]} onChange={quick[1]} /> : null}
      <Columns at={640} share={1} gap={S.xl} left={one('First day', a, setA)} right={one('Last day', b, setB)} />
      <Txt t="small" c="faint">{turned ? 'The first day is after the last one. They will be put in the right order.' : 'For one day, choose the same day twice.'}</Txt>
    </Sheet>
  );
}
