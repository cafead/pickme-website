// What is booked ahead, day by day: orders for a later time, cake orders, counter orders for later and table bookings.
import React from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { useLive } from '../../core/live';
import { bsLabel, dayName, rs, t12 } from '../../core/format';
import { Card, Empty, Load, Pill, Row, Txt, Icons as I } from '../../ui';
import { useNav } from '../../nav/context';
import { KIND, CALM } from './data';

export const useLater = () => useLive('/api/team/coming-up', CALM);
const icon = (r) => (r.cake ? I.Cake : r.kind === 'booking' ? I.Armchair : r.type === 'delivery' ? I.Bike : r.kind === 'tab' ? I.Store : I.ShoppingBasket);
const name = (r) => (r.cake ? `Cake, ${(KIND[r.type] || '').toLowerCase()}` : r.kind === 'booking' ? 'Table booking' : `${KIND[r.type] || 'Takeaway'}${r.kind === 'tab' ? ' from the counter' : ''}`);
export function Later({ live, pick }) {
  const { go, width } = useNav();
  const open = (r) => (r.kind === 'order' ? pick(r.id) : r.kind === 'booking' ? (width >= 880 ? go('bookings', 'main', { id: r.id, day: r.date, at: Date.now() }) : go('bookings', 'booking', { id: r.id })) : go('billing', 'main', { tab: r.id, at: Date.now() }));
  return (
    <Load of={live} rows={4} empty={(d) => (d.rows.length ? null : <Card><Empty icon={I.CalendarDays} title="Nothing booked ahead" text="Cake orders, orders for a later time and table bookings show here, day by day." /></Card>)}>{(d) => {
      const days = [...new Set(d.rows.map((r) => r.date))];
      return <View style={{ gap: S.lg }}>{days.map((day) => { const rows = d.rows.filter((r) => r.date === day); return (
        <Card key={day} style={{ gap: S.xs }}>
          <Txt t="head" accessibilityRole="header">{dayName(day)}</Txt><Txt t="small" c="soft">{bsLabel(day)}</Txt>
          {rows.map((r, i) => (
            <Row key={`${r.kind}${r.id}`} icon={icon(r)} title={`${t12(r.time)}, ${r.name || 'No name'}`} lines={3} last={i === rows.length - 1} onPress={() => open(r)} testID={`later-${r.id}`}
              sub={[r.kind === 'booking' ? '' : name(r), r.what, r.address, r.note].filter(Boolean).map((t) => t.replace(/ · /g, ', ')).join('. ')}
              right={<View style={{ alignItems: 'flex-end', gap: S.xs }}>{r.total ? <Txt t="small" style={{ fontWeight: '600' }}>{rs(r.total)}</Txt> : null}{r.paid ? <Pill text="Paid" tone="ok" /> : r.status === 'pending' ? <Pill text={r.kind === 'booking' ? 'To confirm' : 'New'} tone="bad" /> : null}</View>} />))}
        </Card>); })}</View>;
    }}</Load>
  );
}
