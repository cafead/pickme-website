// Choosing a day or a time. The month shows the English and the Nepali day together, because holidays here go by both.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { BS } from '../../core/bs';
import { addDays, bsLabel, t12, today, weekday, adLabel } from '../../core/format';
import { S, R, T, useC } from '../../core/theme';
import { Btn, Card, Chips, IconBtn, Press, Txt, Icons as I } from '../../ui';

const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const longDay = (d) => `${weekday(d).slice(0, 3)}, ${adLabel(d)} ${d.slice(0, 4)}`;
const good = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');

export function Month({ value, from, to, min, onPick }) {
  const C = useC();
  const [at, setAt] = useState((good(value) ? value : today()).slice(0, 7));
  const [y, m] = at.split('-').map(Number);
  const first = `${at}-01`;
  const lead = new Date(`${first}T00:00:00Z`).getUTCDay();
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const go = (n) => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); setAt(d.toISOString().slice(0, 7)); };
  const a = BS.toBS(first); const b = BS.toBS(`${at}-${count}`);
  const cells = [...Array(lead).fill(''), ...Array.from({ length: count }, (_, i) => addDays(first, i))];
  while (cells.length % 7) cells.push('');
  return (
    <Card pad={S.md} style={{ maxWidth: 420, gap: S.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <IconBtn icon={I.ChevronLeft} label="The month before" onPress={() => go(-1)} />
        <View style={{ flex: 1, alignItems: 'center' }}><Txt t="strong">{LONG[m - 1]} {y}</Txt>{a && b ? <Txt t="tiny" c="faint">{BS.MONTHS[a.m - 1]} and {BS.MONTHS[b.m - 1]} {b.y}</Txt> : null}</View>
        <IconBtn icon={I.ChevronRight} label="The month after" onPress={() => go(1)} />
      </View>
      <View style={{ flexDirection: 'row' }}>{BS.WEEK.map((d) => <Txt key={d} t="tiny" c="faint" center style={{ flex: 1 }}>{d}</Txt>)}</View>
      {Array.from({ length: cells.length / 7 }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
            if (!d) return <View key={i} style={{ flex: 1, height: 46 }} />; // eslint-disable-line react/no-array-index-key
            const on = d === value; const inside = from && to && d >= from && d <= to; const off = min && d < min; const n = BS.toBS(d);
            return (
              <Press key={d} still disabled={off} label={`${longDay(d)}, ${bsLabel(d)}`} state={{ selected: on }} onPress={() => onPick(d)} testID={`day-${d}`}
                style={{ flex: 1, height: 46, borderRadius: R.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.goldFill : inside ? C.goldSoft : 'transparent', borderWidth: d === today() && !on ? 1 : 0, borderColor: C.gold }}>
                <Text style={[T.strong, { color: on ? C.onGold : C.ink, lineHeight: 20 }]} maxFontSizeMultiplier={1.2}>{Number(d.slice(8))}</Text>
                <Text style={[T.tiny, { color: on ? C.onGold : C.faint, lineHeight: 14 }]} maxFontSizeMultiplier={1.1}>{n ? n.d : ''}</Text>
              </Press>
            );
          })}
        </View>
      ))}
      <Txt t="tiny" c="faint" center>Large: English day. Small: Nepali day.</Txt>
    </Card>
  );
}
// Looks like the text boxes of the kit, but is pressed.
export function Box({ label, value, sub, onPress, open, empty, hint, icon: Icon = I.CalendarDays, testID }) {
  const C = useC();
  return (
    <View style={{ gap: S.sm }}>
      <Txt t="small" c="soft" style={{ fontWeight: '600' }}>{label}</Txt>
      <Press still onPress={onPress} label={`${label}: ${value || empty}`} state={{ expanded: Boolean(open) }} testID={testID} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 48, paddingHorizontal: S.md, paddingVertical: S.xs, borderRadius: R.md, borderWidth: 1.5, borderColor: open ? C.gold : 'transparent', backgroundColor: open ? C.card : C.sunk }}>
        <Icon size={18} color={C.soft} />
        <View style={{ flex: 1 }}><Txt c={value ? 'ink' : 'faint'}>{value || empty}</Txt>{sub ? <Txt t="tiny" c="faint">{sub}</Txt> : null}</View>
        <I.ChevronDown size={18} color={C.faint} />
      </Press>
      {hint ? <Txt t="small" c="faint">{hint}</Txt> : null}
    </View>
  );
}
export function DateBox({ label, value, onChange, empty = 'No date', clear, hint, min, testID }) {
  const [open, setOpen] = useState(false);
  const v = good(value) ? value : '';
  return (
    <View style={{ gap: S.sm }}>
      <Box label={label} value={v && longDay(v)} sub={v && bsLabel(v)} empty={empty} hint={hint} open={open} onPress={() => setOpen(!open)} testID={testID} />
      {open ? <><Month value={v} min={min} onPick={(d) => { onChange(d); setOpen(false); }} />{clear && v ? <Btn kind="quiet" small title={clear} onPress={() => { onChange(''); setOpen(false); }} style={{ alignSelf: 'flex-start' }} /> : null}</> : null}
    </View>
  );
}
// Two days that belong together. The last day can never be before the first.
export function RangeBox({ from, to, onChange, labels = ['First day', 'Last day'], hint, testID }) {
  const [open, setOpen] = useState('');
  const pickDay = (d) => {
    if (open === 'from') { onChange(d, !to || to < d ? d : to); setOpen('to'); } else { onChange(!from || from > d ? d : from, d); setOpen(''); }
  };
  const n = good(from) && good(to) ? Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1 : 0;
  return (
    <View style={{ gap: S.sm }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
        {[['from', labels[0], from], ['to', labels[1], to]].map(([k, l, v]) => <View key={k} style={{ flexGrow: 1, flexBasis: 200 }}><Box label={l} value={good(v) && longDay(v)} sub={good(v) && bsLabel(v)} empty="Choose a day" open={open === k} onPress={() => setOpen(open === k ? '' : k)} testID={`${testID || 'range'}-${k}`} /></View>)}
      </View>
      {open ? <Month key={open} value={open === 'from' ? from : to} from={from} to={to} onPick={pickDay} /> : null}
      <Txt t="small" c="faint">{n > 0 ? `${n} ${n === 1 ? 'day' : 'days'} in all.${hint ? ` ${hint}` : ''}` : hint || ''}</Txt>
    </View>
  );
}
const HOURS = Array.from({ length: 18 }, (_, i) => i + 5);
export function TimeBox({ label, value, onChange, clear, hint, testID }) {
  const [open, setOpen] = useState(false);
  const [h, m] = /^\d{2}:\d{2}$/.test(value || '') ? value.split(':') : ['', ''];
  const put = (hh, mm) => onChange(`${String(hh).padStart(2, '0')}:${mm || '00'}`);
  const mins = ['00', '15', '30', '45']; if (m && !mins.includes(m)) mins.push(m);
  return (
    <View style={{ gap: S.sm }}>
      <Box label={label} value={h && t12(value)} empty="Any time" hint={hint} icon={I.Clock} open={open} onPress={() => setOpen(!open)} testID={testID} />
      {open ? (
        <Card pad={S.md} style={{ gap: S.md }}>
          <Txt t="small" c="soft">Hour</Txt>
          <Chips options={HOURS.map((x) => [x, `${x % 12 || 12} ${x < 12 ? 'AM' : 'PM'}`])} value={h === '' ? null : Number(h)} onChange={(x) => put(x, m)} />
          <Txt t="small" c="soft">Minutes</Txt>
          <Chips options={mins.map((x) => [x, x])} value={m} onChange={(x) => put(h || 7, x)} />
          <View style={{ flexDirection: 'row', gap: S.sm }}><Btn small title="Close" onPress={() => setOpen(false)} />{clear && h ? <Btn small kind="quiet" title={clear} onPress={() => { onChange(''); setOpen(false); }} /> : null}</View>
        </Card>
      ) : null}
    </View>
  );
}
