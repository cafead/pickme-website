// Deleted bookings, reviews and messages, and bringing one back. The server keeps the last 300 deleted things.
import React from 'react';
import { ago } from '../../core/format';
import { post } from '../../core/api';
import { refresh, useLive } from '../../core/live';
import { act, Btn, Empty, Load, Row, Sheet, Icons as I } from '../../ui';
import { BIN, BOOKINGS, COMING, MESSAGES, REVIEWS, whenText } from './data';

const KIND = { bookings: ['Booking', 'CalendarDays'], reviews: ['Review', 'Star'], messages: ['Message', 'Mail'] };
export default function Deleted({ open, onClose }) {
  const live = useLive(open ? BIN : null, 60);
  const back = (t) => act(async () => { await post('/api/admin/bin/restore', { key: t.key }); await refresh(BIN, BOOKINGS, REVIEWS, MESSAGES, COMING); }, `${KIND[t.kind][0]} is back`);
  return (
    <Sheet open={open} onClose={onClose} title="Deleted">
      <Load of={live}>{(d) => {
        const rows = d.filter((t) => KIND[t.kind]);
        return rows.length ? rows.map((t, i) => <Row key={t.key} icon={I[KIND[t.kind][1]]} title={`${KIND[t.kind][0]}: ${t.item.name || 'Guest'}`} sub={`${t.kind === 'bookings' ? whenText(t.item) : t.item.text || ''}. Deleted ${ago(t.at)}.`} last={i === rows.length - 1} right={<Btn small icon={I.Undo2} title="Bring back" onPress={() => back(t)} testID={`back-${t.item.id}`} />} />) : <Empty icon={I.Trash2} title="Nothing was deleted" text="Deleted bookings, reviews and messages wait here, in case one is needed again." />;
      }}</Load>
    </Sheet>
  );
}
