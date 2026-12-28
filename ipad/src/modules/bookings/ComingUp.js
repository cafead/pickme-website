// What is coming, day by day: tables, whole cakes, and orders for a later time (website, app and the counter).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { S, useC } from '../../core/theme';
import { addDays, adLabel, bsLabel, plural, rs, t12 } from '../../core/format';
import { BS } from '../../core/bs';
import { useNav } from '../../nav/context';
import { Card, Chips, Columns, Empty, Line, Load, Pill, Press, Row, Section, Txt, Icons as I } from '../../ui';
import { fullDay, people } from './data';
import { Call } from './bits';

const KIND = { table: ['Table', 'gold', 'Armchair'], cake: ['Cake', 'warn', 'Cake'], delivery: ['Delivery', 'blue', 'Bike'], pickup: ['Pickup', 'ok', 'ShoppingBasket'], dinein: ['At the cafe', 'gold', 'Coffee'] };
const kindOf = (r) => (r.kind === 'booking' ? 'table' : r.cake ? 'cake' : KIND[r.type] ? r.type : 'pickup');
const WAY = { delivery: 'to be delivered', pickup: 'they pick it up', dinein: 'eaten at the cafe' };
const toGo = (at) => { const h = Math.round((Date.parse(at) - Date.now()) / 36e5); return h < 1 ? 'now' : h < 36 ? `in ${plural(h, 'hour')}` : `in ${plural(Math.round(h / 24), 'day')}`; };

export default function ComingUp({ live, push, onAdd }) {
  const { go, width } = useNav();
  const [show, setShow] = useState('all');
  const rows = (live.data && live.data.rows) || [];
  const day = (live.data && live.data.today) || '';
  const kinds = [...new Set(rows.map(kindOf))];
  const list = rows.filter((r) => show === 'all' || kindOf(r) === show);
  const days = [...new Set(list.map((r) => r.date))];
  const open = (r) => (r.kind === 'booking' ? push('booking', { id: r.id }) : r.kind === 'order' ? go('orders', 'order', { id: r.id }) : go('billing', 'main', { tab: r.id }));
  const cakes = rows.filter((r) => r.cake && r.status !== 'ready');
  const left = (
    <Card style={{ gap: S.lg }} testID="coming">
      {kinds.length > 1 ? <Chips options={[['all', `All (${rows.length})`], ...Object.keys(KIND).filter((k) => kinds.includes(k)).map((k) => [k, `${{ table: 'Tables', cake: 'Cakes', delivery: 'Deliveries', pickup: 'Pickups', dinein: 'At the cafe' }[k]} (${rows.filter((r) => kindOf(r) === k).length})`])]} value={kinds.includes(show) ? show : 'all'} onChange={setShow} /> : null}
      {!rows.length ? <Empty icon={I.CalendarDays} title="Nothing is coming up" text="Booked tables, whole cakes and orders for later show here, day by day." quiet action="Add a booking" onAction={onAdd} /> : null}
      {days.map((d) => <Day key={d} d={d} rows={list.filter((r) => r.date === d)} onOpen={open} />)}
    </Card>);
  const right = <>{cakes.length ? <Cakes list={cakes} onOpen={open} /> : null}{rows.length ? <Next day={day} rows={rows} /> : null}</>;
  return <Load of={live}>{() => (rows.length ? <Columns at={860} left={width >= 880 ? left : <>{cakes.length ? <Cakes list={cakes} onOpen={open} /> : null}{left}</>} right={width >= 880 ? right : <Next day={day} rows={rows} />} /> : left)}</Load>;
}

function Day({ d, rows, onOpen }) {
  const C = useC();
  return (
    <View style={{ gap: S.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.sm }}><Txt t="head" accessibilityRole="header">{fullDay(d)}</Txt><Txt t="small" c="faint">{bsLabel(d)}</Txt></View>
      {rows.map((r, i) => {
        const [name, tone, icon] = KIND[kindOf(r)]; const Icon = I[icon]; const color = { gold: C.goldText, warn: C.warn, blue: C.blue, ok: C.ok }[tone]; const soft = { gold: C.goldSoft, warn: C.warnSoft, blue: C.blueSoft, ok: C.okSoft }[tone];
        return (
          <View key={`${r.kind}${r.id}`} style={{ flexDirection: 'row', gap: S.md }}>
            <Txt t="small" style={{ width: 70, paddingTop: S.lg, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{t12(r.time)}</Txt>
            <View style={{ width: 34, alignItems: 'center' }}>
              <View style={{ position: 'absolute', top: i ? 0 : S.lg, bottom: i === rows.length - 1 ? undefined : 0, height: i === rows.length - 1 ? S.lg : undefined, width: StyleSheet.hairlineWidth * 2, backgroundColor: C.line }} />
              <View style={{ width: 34, height: 34, borderRadius: 17, marginTop: S.sm, backgroundColor: soft, alignItems: 'center', justifyContent: 'center' }}><Icon size={17} color={color} strokeWidth={1.9} /></View>
            </View>
            <View style={{ flex: 1, paddingVertical: S.sm, gap: S.xs, borderBottomWidth: i === rows.length - 1 ? 0 : StyleSheet.hairlineWidth, borderBottomColor: C.line }}>
              <Press still onPress={() => onOpen(r)} label={`${t12(r.time)}, ${name}, ${r.name || 'no name'}, ${r.what}`} testID={`up-${r.id}`} style={{ gap: S.xxs, minHeight: 44, justifyContent: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, flexWrap: 'wrap' }}><Txt t="strong">{r.name || 'No name'}</Txt><Pill text={name} tone={tone} />{r.kind === 'booking' && r.status === 'pending' ? <Pill text="To confirm" tone="bad" /> : null}{r.kind === 'order' && r.status === 'pending' ? <Pill text="Not received yet" tone="bad" /> : null}</View>
                <Txt t="small" c="soft">{[r.what.replace(/ · /g, ', '), r.cake && WAY[r.type]].filter(Boolean).join(', ')}</Txt>
                {r.address ? <Txt t="small" c="soft">To {r.address}</Txt> : null}
                {r.note ? <Txt t="small" c="goldText">{r.note.replace(/ · /g, ', ')}</Txt> : null}
              </Press>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, flexWrap: 'wrap' }}>
                <Txt t="small" c="faint" style={{ flexGrow: 1, flexShrink: 1 }}>{[r.phone, r.kind === 'tab' && `written in at the counter${r.by ? ` by ${r.by}` : ''}`].filter(Boolean).join(', ')}</Txt>
                {r.total ? <Txt t="small" c={r.paid ? 'ok' : 'soft'} style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{rs(r.total)}{r.paid ? ' paid' : ' to pay'}</Txt> : null}
                {r.phone ? <Call phone={r.phone} small /> : null}
              </View>
            </View>
          </View>);
      })}
    </View>
  );
}
function Cakes({ list, onOpen }) {
  return (
    <Section title="Cakes to make" note="The soonest first" gap={0}>
      {list.slice(0, 8).map((r, i, a) => <Row key={r.id} icon={I.Cake} tone={Date.parse(r.at) - Date.now() < 24 * 36e5 ? 'warn' : undefined} title={r.what} lines={3} sub={`${fullDay(r.date)}, ${t12(r.time)}, ${toGo(r.at)}${r.note ? `. ${r.note.replace(/ · /g, ', ')}` : ''}`} onPress={() => onOpen(r)} last={i === a.length - 1} />)}
    </Section>
  );
}
// The seven days from today: what each one holds, and the money still to come in.
function Next({ day, rows }) {
  const C = useC();
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(day, i));
  const later = rows.filter((r) => r.date > days[6]).length;
  const due = rows.filter((r) => r.total && !r.paid).reduce((n, r) => n + r.total, 0);
  const part = (d) => { const m = rows.filter((r) => r.date === d); const g = people(m.filter((r) => r.kind === 'booking')); const c = m.filter((r) => r.cake).length; const o = m.filter((r) => r.kind !== 'booking' && !r.cake).length; return [g && plural(g, 'guest'), c && plural(c, 'cake'), o && plural(o, 'order')].filter(Boolean).join(', '); };
  return (
    <Section title="The next 7 days" gap={S.xs}>
      {days.map((d, i) => { const t = part(d); return <View key={d} accessible style={{ flexDirection: 'row', gap: S.md, paddingVertical: S.sm }}><Txt t="small" c={t ? 'ink' : 'faint'} style={{ width: 92, fontWeight: t ? '600' : '400' }}>{i === 0 ? 'Today' : `${BS.WEEK[new Date(`${d}T00:00:00Z`).getUTCDay()]}, ${adLabel(d)}`}</Txt><Txt t="small" c={t ? 'soft' : 'faint'} style={{ flex: 1 }}>{t || 'Nothing'}</Txt></View>; })}
      {later || due ? <><Line style={{ marginVertical: S.xs }} />{later ? <Txt t="small" c="soft">{plural(later, 'thing')} later than that</Txt> : null}{due ? <Txt t="small" c="soft">{rs(due)} still to be paid for these orders</Txt> : null}</> : null}
    </Section>
  );
}
