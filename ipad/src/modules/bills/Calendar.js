// Choosing a day: a month at a time by the Nepali or the English calendar, the other date small under it, and what was
// taken that day. The bills cannot be in the future, so later days are not for pressing.
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { S, R, T, useC } from '../../core/theme';
import { BS } from '../../core/bs';
import { useLive } from '../../core/live';
import { addDays, adLabel, bsLabel, rsShort, today, weekday } from '../../core/format';
import { Btn, IconBtn, Press, Seg, Sheet, Txt, Icons as I } from '../../ui';
import { rs } from './data';

let kind = 'bs'; // the calendar she used last
const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthOf = (k, day) => { if (k === 'bs') { const b = BS.toBS(day); if (b) return { y: b.y, m: b.m }; } const [y, m] = day.split('-').map(Number); return { y, m }; };
const step = ({ y, m }, n) => { const t = y * 12 + (m - 1) + n; return { y: Math.floor(t / 12), m: (t % 12) + 1 }; };
const firstOf = (k, { y, m }) => (k === 'bs' ? BS.toAD(y, m, 1) : `${y}-${String(m).padStart(2, '0')}-01`);

export default function Calendar({ open, day, onPick, onClose, title = 'Choose a day' }) {
  return <Sheet open={open} onClose={onClose} title={title}>{open ? <Month day={day} onPick={onPick} /> : null}</Sheet>;
}
function Month({ day, onPick }) {
  const C = useC();
  const [k, setK] = useState(kind);
  const [at, setAt] = useState(() => monthOf(kind, day));
  const now = today();
  const first = firstOf(k, at); const last = addDays(firstOf(k, step(at, 1)), -1);
  const days = useMemo(() => { const out = []; for (let d = first; d <= last; d = addDays(d, 1)) out.push(d); return out; }, [first, last]);
  const got = useLive(first <= now ? `/api/desk/bills-summary?from=${first}&to=${last < now ? last : now}` : null, 120);
  const sums = useMemo(() => new Map(((got.data || {}).days || []).map((d) => [d.day, d])), [got.data]);
  const blank = new Date(`${first}T00:00:00Z`).getUTCDay();
  const swap = (v) => { kind = v; setK(v); setAt(monthOf(v, first <= now && last >= now ? now : first)); };
  const early = k === 'bs' && at.y === 2082 && at.m === 1; // the Nepali table starts here, before the cafe did
  const cells = [...Array.from({ length: blank }, () => ''), ...days]; while (cells.length % 7) cells.push('');
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const other = k === 'bs' ? [adLabel(first), `${adLabel(last)} ${last.slice(0, 4)}`] : [bsLabel(first).replace(/ \d{4}$/, ''), bsLabel(last)];
  return (
    <View style={{ gap: S.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: S.sm }}>
        <Seg small value={k} onChange={swap} options={[['bs', 'Nepali'], ['ad', 'English']]} />
        <View style={{ flex: 1 }} />
        <Btn small title="Yesterday" onPress={() => onPick(addDays(now, -1))} /><Btn small title="Today" onPress={() => onPick(now)} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <IconBtn icon={I.ChevronLeft} label="The month before" disabled={early} onPress={() => setAt(step(at, -1))} />
        <View style={{ flex: 1 }}><Txt t="head" center accessibilityRole="header">{k === 'bs' ? BS.MONTHS[at.m - 1] : FULL[at.m - 1]} {at.y}</Txt><Txt t="tiny" c="faint" center>{other.join(' to ')}</Txt></View>
        <IconBtn icon={I.ChevronRight} label="The month after" disabled={last >= now} onPress={() => setAt(step(at, 1))} />
      </View>
      <View style={{ gap: S.xs }}>
        <View style={{ flexDirection: 'row' }}>{BS.WEEK.map((d) => <Txt key={d} t="tiny" c="faint" center style={{ flex: 1, fontWeight: '600' }}>{d}</Txt>)}</View>
        {weeks.map((w, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: S.xs }}>
            {w.map((d, n) => {
              if (!d) return <View key={n} style={{ flex: 1 }} />;
              const on = d === day; const late = d > now; const sum = sums.get(d); const b = BS.toBS(d); const ad = Number(d.slice(8));
              return (
                <Press key={d} disabled={late} onPress={() => onPick(d)} state={{ selected: on }} testID={`day-${d}`} label={`${weekday(d)}, ${bsLabel(d)}, ${adLabel(d)}${sum ? `, ${rs(sum.total)}` : ''}`}
                  style={{ flex: 1, minHeight: 58, borderRadius: R.md, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.goldSoft : C.card, borderWidth: d === now || on ? 1.5 : 1, borderColor: d === now || on ? C.gold : C.line }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.xs }}><Txt style={[T.strong, { fontVariant: ['tabular-nums'] }]} c={on ? 'goldText' : 'ink'}>{k === 'bs' && b ? b.d : ad}</Txt><Txt t="tiny" c="faint">{k === 'bs' ? ad : b ? b.d : ''}</Txt></View>
                  <Txt t="tiny" c="soft" style={{ fontVariant: ['tabular-nums'] }}>{sum && sum.total ? rsShort(sum.total) : ' '}</Txt>
                </Press>
              );
            })}
          </View>
        ))}
      </View>
      <Txt t="tiny" c="faint">Under each date: what was taken that day, in rupees.</Txt>
    </View>
  );
}
