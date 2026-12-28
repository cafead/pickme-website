// Choosing a day in the Nepali calendar, with the English day small under it. Bills carry Nepali dates.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { BS } from '../../core/bs';
import { addDays, adLabel, today, weekday } from '../../core/format';
import { Btn, IconBtn, Press, Sheet, Txt, Icons as I } from '../../ui';
import { day as label } from './data';

const monthOf = (ad) => { const b = BS.toBS(ad) || BS.toBS(today()); return { y: b.y, m: b.m }; };
const step = ({ y, m }, n) => { const t = y * 12 + m - 1 + n; return { y: Math.floor(t / 12), m: (t % 12) + 1 }; };
const inside = ({ y }) => y >= 2082 && y <= 2090;

// max / min: the last and first day that can be chosen (English days).
function Month({ value, onPick, max, min }) {
  const C = useC();
  const [at, setAt] = useState(() => monthOf(value || today()));
  const first = BS.toAD(at.y, at.m, 1); const next = step(at, 1); const many = inside(next) ? Math.round((Date.parse(BS.toAD(next.y, next.m, 1)) - Date.parse(first)) / 864e5) : 30;
  const lead = new Date(`${first}T00:00:00Z`).getUTCDay();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: many }, (_, i) => addDays(first, i))];
  while (cells.length % 7) cells.push(null);
  return (
    <View style={{ gap: S.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <IconBtn icon={I.ChevronLeft} label="The month before" onPress={() => inside(step(at, -1)) && setAt(step(at, -1))} />
        <View style={{ flex: 1 }}><Txt t="head" center>{BS.MONTHS[at.m - 1]} {at.y}</Txt><Txt t="tiny" c="faint" center>{adLabel(first)} to {adLabel(addDays(first, many - 1))}</Txt></View>
        <IconBtn icon={I.ChevronRight} label="The month after" onPress={() => inside(next) && setAt(next)} disabled={Boolean(max && addDays(first, many) > max)} />
      </View>
      <View style={{ flexDirection: 'row' }}>{BS.WEEK.map((w) => <Txt key={w} t="tiny" c="faint" center style={{ flex: 1 }}>{w}</Txt>)}</View>
      {Array.from({ length: cells.length / 7 }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
            if (!d) return <View key={i} style={{ flex: 1 }} />;
            const on = d === value; const off = Boolean((max && d > max) || (min && d < min));
            return (
              <Press key={d} label={`${weekday(d)}, ${label(d)}, ${adLabel(d)}`} state={{ selected: on }} disabled={off} onPress={() => onPick(d)} style={{ flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: R.md, backgroundColor: on ? C.goldFill : 'transparent', borderWidth: 1, borderColor: d === today() && !on ? C.gold : 'transparent' }}>
                <Txt t="strong" c={on ? 'onGold' : 'ink'} style={{ fontVariant: ['tabular-nums'] }}>{BS.toBS(d).d}</Txt>
                <Txt t="tiny" c={on ? 'onGold' : 'faint'}>{Number(d.slice(8))}</Txt>
              </Press>
            );
          })}
        </View>
      ))}
    </View>
  );
}
// quick: [['In a week', '2027-01-04'], …]. onPick('') takes the day away when `clear` says how that is called.
export function DaySheet({ open, title, value, onPick, onClose, max, min, quick, clear }) {
  const pick = (d) => { onPick(d); onClose(); };
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      {quick || clear ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{(quick || []).map(([t, d]) => <Btn key={t} small title={t} onPress={() => pick(d)} />)}{clear && value ? <Btn small kind="quiet" title={clear} onPress={() => pick('')} /> : null}</View> : null}
      <Month value={value} onPick={pick} max={max} min={min} />
    </Sheet>
  );
}
// A box like a field that opens the calendar.
export function DayField({ label: name, value, onChange, error, empty = 'Choose the day', style, ...sheet }) {
  const C = useC();
  const [open, setOpen] = useState(false);
  return (
    <View style={[{ gap: S.sm }, style]}>
      <Txt t="small" c="soft" style={{ fontWeight: '600' }}>{name}</Txt>
      <Press still label={`${name}: ${value ? label(value) : empty}`} onPress={() => setOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 47, borderRadius: R.md, backgroundColor: C.sunk, paddingHorizontal: S.md, borderWidth: 1.5, borderColor: error ? C.bad : 'transparent' }}>
        <I.CalendarDays size={18} color={C.soft} />
        <Txt c={value ? 'ink' : 'faint'} style={{ flex: 1 }}>{value ? label(value) : empty}</Txt>
        {value ? <Txt t="small" c="faint">{adLabel(value)}</Txt> : null}
      </Press>
      {error ? <Txt t="small" c="bad">{error}</Txt> : null}
      <DaySheet open={open} title={name} value={value} onPick={onChange} onClose={() => setOpen(false)} {...sheet} />
    </View>
  );
}
