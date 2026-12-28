// The four ways to look at the same days: each entry, by person, by day, and beside what is usual.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { S, useC } from '../../core/theme';
import { adLabel, dayName, num, plural, rs, time, weekday } from '../../core/format';
import { Btn, Card, Empty, Level, Press, Row, Section, Txt, Icons as I } from '../../ui';
import { WideBars } from '../sales/pieces';
import { KINDS, kindOf } from './kinds';

export function Entries({ rows, chosen, onPick, onClear, filtered }) {
  const [many, setMany] = useState(60);
  if (!rows.length) return <Card>{filtered ? <Empty icon={I.Filter} title="Nothing here" text="No entry fits what you chose above. Everything that was listed is one tap away." action="Show everything" onAction={onClear} /> : <Empty icon={I.ShieldCheck} title="Nothing to look at" text="No cancelled bills, unusual discounts or cash differences in these days." />}</Card>;
  const days = []; for (const r of rows.slice(0, many)) { const l = days[days.length - 1]; if (l && l.day === r.day) l.rows.push(r); else days.push({ day: r.day, rows: [r] }); }
  return (
    <>
      {days.map((d) => <View key={d.day} style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }} accessibilityRole="header">{dayName(d.day)}</Txt><Card pad={0} style={{ overflow: 'hidden' }}>{d.rows.map((r, i) => <EntryRow key={r.id} r={r} on={chosen === r.id} onPress={() => onPick(r.id)} last={i === d.rows.length - 1} />)}</Card></View>)}
      {rows.length > many ? <Btn title={`Show ${Math.min(60, rows.length - many)} more`} onPress={() => setMany(many + 60)} /> : null}
    </>
  );
}
function EntryRow({ r, on, onPress, last }) {
  const C = useC(); const Icon = kindOf(r.kind).icon; const warm = r.look && !r.seen;
  return (
    <Press still onPress={onPress} label={`${r.isNew ? 'New. ' : ''}${r.title}. ${r.text}. ${r.name}, ${time(r.at)}`} state={{ selected: on }} testID={`entry-${r.kind}`} style={[{ flexDirection: 'row', gap: S.md, padding: S.md, paddingHorizontal: S.lg, backgroundColor: on ? C.goldSoft : 'transparent' }, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }]}>
      <View style={{ width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.card : warm ? C.warnSoft : C.sunk }}><Icon size={18} color={warm ? C.warn : C.soft} strokeWidth={1.9} /></View>
      <View style={{ flex: 1, gap: S.xxs }}>
        <Txt t="strong">{r.title}</Txt>
        <Txt t="small" c="soft" numberOfLines={2}>{r.text}</Txt>
        <Txt t="tiny" c={warm ? 'warn' : 'faint'}>{[r.isNew ? 'New' : r.seen ? 'Seen' : '', r.name, time(r.at)].filter(Boolean).join(', ')}{r.seen && r.seen.note ? `. "${r.seen.note}"` : ''}</Txt>
      </View>
      {r.amount ? <Txt t="strong" style={{ fontVariant: ['tabular-nums'] }}>{rs(r.amount)}</Txt> : null}
    </Press>
  );
}

export function People({ d, onPick }) {
  const people = d.people.filter((p) => p.bills || p.n);
  if (!people.length) return <Card><Empty icon={I.Users} title="Nobody made a bill in these days" text="Choose a longer time." /></Card>;
  return (
    <>
      <Txt t="small" c="soft">Someone who makes more bills has more entries, so look at the number for each 100 bills. The name is who was signed in, which is not always who decided.</Txt>
      {people.map((p) => (
        <Card key={p.name} style={{ gap: S.sm }}>
          <Row icon={I.User} title={p.name} sub={`${plural(p.bills, 'bill')}, ${rs(p.sales)}`} value={plural(p.n, 'entry', 'entries')} onPress={p.n ? () => onPick(p.name) : undefined} last testID="person" />
          <Txt t="small" c="soft">{Object.entries(KINDS).filter(([k]) => p.kinds[k]).map(([k, v]) => `${v.name} ${p.kinds[k]}`).join(', ') || 'Nothing listed'}</Txt>
          <Txt t="small" c="soft">{p.per100 === null ? 'Too few bills to compare' : `${p.per100} for each 100 bills${p.usual === null ? '' : `, usually ${p.usual}`}`}{p.off ? `. Discounts of ${rs(p.off)} in all` : ''}{p.look ? `. ${p.look} worth a look` : ''}.</Txt>
        </Card>
      ))}
    </>
  );
}

export function Days({ d, onPick }) {
  const all = Object.entries(d.days); const some = all.filter(([, v]) => v.n).reverse(); const [many, setMany] = useState(30);
  if (!some.length) return <Card><Empty icon={I.CalendarDays} title="Nothing listed on any day" text="Choose a longer time to see earlier days." /></Card>;
  const bars = all.slice(-62);
  return (
    <>
      {bars.length > 1 ? <Section title="Entries on each day" note={bars.length < all.length ? 'The last 62 days' : undefined}><WideBars height={150} format={num} on="" onPick={(k) => { if (d.days[k].n) onPick(k); }} name="Entries on each day" rows={bars.map(([k, v]) => ({ key: k, value: v.n, label: bars.length > 8 ? String(Number(k.slice(8))) : weekday(k).slice(0, 3), name: `${weekday(k)}, ${adLabel(k)}`, what: 'Entries', more: [['transparent', 'Worth a look', num(v.look)]] }))} /></Section> : null}
      <Card style={{ paddingVertical: S.xs }}>{some.slice(0, many).map(([k, v], i) => <Row key={k} title={dayName(k)} sub={`${v.look ? `${v.look} worth a look, ` : ''}${rs(v.amount)} together`} value={plural(v.n, 'entry', 'entries')} onPress={() => onPick(k)} last={i === Math.min(many, some.length) - 1} testID="day" />)}</Card>
      {some.length > many ? <Btn title="Show more days" onPress={() => setMany(many + 60)} /> : null}
    </>
  );
}

export function Usual({ d, onPick }) {
  if (!d.usual) return <Card><Empty icon={I.ChartColumn} title="Not enough earlier days yet" text="After a week with at least 30 bills before these days, each kind is shown beside what is usual for the cafe." /></Card>;
  const top = Math.max(1, ...Object.keys(KINDS).flatMap((k) => [d.per100[k], d.usual.per100[k]]));
  return (
    <Section title="Beside what is usual" note={`For each 100 bills. Usual is from ${num(d.usual.bills)} bills on ${d.usual.days} days before.`} gap={S.lg}>
      {Object.entries(KINDS).map(([k, v]) => { const a = d.per100[k]; const b = d.usual.per100[k]; const more = a >= b * 1.5 && d.kinds[k].n >= 3; return (
        <Press key={k} still disabled={!d.kinds[k].n} onPress={() => onPick(k)} label={`${v.name}: ${a} for each 100 bills, usually ${b}`} style={{ gap: S.xs, minHeight: 44 }}>
          <View style={{ flexDirection: 'row', gap: S.sm }}><Txt t="small" style={{ flex: 1, fontWeight: '600' }}>{v.name}</Txt><Txt t="small" c={more ? 'warn' : 'soft'} style={{ fontWeight: '600' }}>{a === b ? 'As usual' : !b ? 'Not seen before' : a > b ? (more ? 'More than usual' : 'About usual') : a <= b / 1.5 ? 'Less than usual' : 'About usual'}</Txt></View>
          <Level value={a / top} tone={more ? 'warn' : 'gold'} h={8} /><Level value={b / top} tone="before" h={4} />
          <Txt t="tiny" c="faint">{a} now ({d.kinds[k].n} in all), usually {b}</Txt>
        </Press>); })}
    </Section>
  );
}
