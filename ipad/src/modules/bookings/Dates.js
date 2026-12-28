// Choosing a day and a time by touch, with the Nepali date under each day.
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { BS } from '../../core/bs';
import { addDays, bsLabel, dayName, t12, today } from '../../core/format';
import { Chips, IconBtn, Press, Txt, Icons as I } from '../../ui';
import { fullDay, weekStart } from './data';

const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const nepaliMonths = (a, b) => { const x = BS.toBS(a), y = BS.toBS(b); if (!x || !y) return ''; return x.m === y.m ? `${BS.MONTHS[x.m - 1]} ${x.y}` : `${BS.MONTHS[x.m - 1]} and ${BS.MONTHS[y.m - 1]} ${y.y}`; };

// A month. from / to: days outside cannot be chosen. count(day) = how many things that day has (a dot).
export function Month({ value, onChange, from = '', to = '', count }) {
  const C = useC();
  const [first, setFirst] = useState(`${(value || today()).slice(0, 7)}-01`);
  const next = `${addDays(first, 32).slice(0, 7)}-01`; const prev = `${addDays(first, -1).slice(0, 7)}-01`; const last = addDays(next, -1);
  const start = weekStart(first); const rows = Math.ceil((Date.parse(next) - Date.parse(start)) / 864e5 / 7);
  return (
    <View style={{ gap: S.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}><Txt t="strong">{LONG[Number(first.slice(5, 7)) - 1]} {first.slice(0, 4)}</Txt><Txt t="tiny" c="faint">{nepaliMonths(first, last)}</Txt></View>
        <IconBtn icon={I.ChevronLeft} label="Month before" disabled={Boolean(from) && prev < `${from.slice(0, 7)}-01`} onPress={() => setFirst(prev)} />
        <IconBtn icon={I.ChevronRight} label="Next month" disabled={Boolean(to) && next > to} onPress={() => setFirst(next)} />
      </View>
      <View style={{ flexDirection: 'row' }}>{BS.WEEK.map((d) => <Txt key={d} t="tiny" c="faint" center style={{ flex: 1 }}>{d}</Txt>)}</View>
      {Array.from({ length: rows }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {[0, 1, 2, 3, 4, 5, 6].map((k) => {
            const day = addDays(start, r * 7 + k); const off = (from && day < from) || (to && day > to); const on = day === value; const n = count ? count(day) : 0; const b = BS.toBS(day);
            if (day.slice(0, 7) !== first.slice(0, 7)) return <View key={day} style={{ flex: 1 }} />;
            return (
              <Pressable key={day} disabled={Boolean(off)} onPress={() => onChange(day)} accessibilityRole="button" accessibilityState={{ selected: on, disabled: Boolean(off) }} accessibilityLabel={`${dayName(day)}, ${bsLabel(day)}${n ? `, ${n} booked` : ''}`} testID={`day-${day}`} style={{ flex: 1, minHeight: 50, borderRadius: R.md, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.35 : 1, backgroundColor: on ? C.goldFill : 'transparent', borderWidth: 1, borderColor: day === today() && !on ? C.gold : 'transparent' }}>
                <Txt t="strong" c={on ? 'onGold' : 'ink'} maxFontSizeMultiplier={1.3} style={{ fontVariant: ['tabular-nums'] }}>{Number(day.slice(8))}</Txt>
                <Txt t="tiny" c={on ? 'onGold' : 'faint'} maxFontSizeMultiplier={1.2}>{b ? b.d : ''}</Txt>
                {n ? <View style={{ position: 'absolute', top: 6, right: 8, width: 6, height: 6, borderRadius: 3, backgroundColor: on ? C.onGold : C.gold }} /> : null}
              </Pressable>);
          })}
        </View>))}
    </View>
  );
}
// The day as one line; a touch opens the month under it.
export function DayField({ label, value, onChange, error, ...rest }) {
  const C = useC();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: S.sm }}>
      <Txt t="small" c="soft" style={{ fontWeight: '600' }}>{label}</Txt>
      <Press still onPress={() => setOpen(!open)} label={`${label}: ${fullDay(value)}. ${open ? 'Close' : 'Open'} the calendar`} testID="day-field" style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 52, paddingHorizontal: S.md, borderRadius: R.md, backgroundColor: C.sunk }}>
        <I.CalendarDays size={18} color={C.goldText} />
        <View style={{ flex: 1 }}><Txt t="strong">{fullDay(value)}</Txt><Txt t="tiny" c="faint">{bsLabel(value)}</Txt></View>
        {open ? <I.ChevronUp size={18} color={C.faint} /> : <I.ChevronDown size={18} color={C.faint} />}
      </Press>
      {open ? <View style={{ backgroundColor: C.card, borderRadius: R.md, padding: S.md }}><Month value={value} onChange={(d) => { onChange(d); setOpen(false); }} {...rest} /></View> : null}
      {error ? <Txt t="small" c="bad" accessibilityLiveRegion="polite">{error}</Txt> : null}
    </View>
  );
}
// Hour first, then the quarter. Only the hours the cafe is open, and no time that is already gone.
const MIN = ['00', '15', '30', '45'];
export function TimeField({ label, value, onChange, open, close, after = '', error }) {
  const [h, m] = (value || ':').split(':');
  const ok = (hh, mm) => { const t = `${hh}:${mm}`; return t >= open && t <= close && t > after; };
  const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).filter((x) => MIN.some((q) => ok(x, q)));
  const hour = (hh) => { const q = m && ok(hh, m) ? m : MIN.find((x) => ok(hh, x)); onChange(`${hh}:${q}`); };
  return (
    <View style={{ gap: S.sm }}>
      <Txt t="small" c="soft" style={{ fontWeight: '600' }}>{label}{value ? `: ${t12(value)}` : ''}</Txt>
      {hours.length ? <Chips options={hours.map((x) => [x, `${Number(x) % 12 || 12} ${Number(x) < 12 ? 'AM' : 'PM'}`])} value={h} onChange={hour} /> : <Txt t="small" c="warn">The cafe is closed for the rest of this day. Choose another day.</Txt>}
      {h && hours.includes(h) ? <Chips options={MIN.filter((q) => ok(h, q)).map((q) => [q, t12(`${h}:${q}`)])} value={m} onChange={(q) => onChange(`${h}:${q}`)} /> : null}
      {error ? <Txt t="small" c="bad" accessibilityLiveRegion="polite">{error}</Txt> : null}
    </View>
  );
}
