// Deleted orders, bookings, reviews and messages. Each can come back as it was.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { refresh, useLive } from '../../core/live';
import { adLabel, plural, rs, t12 } from '../../core/format';
import { act, Btn, Chips, Empty, Icons as I, Load, Row, Screen, Section } from '../../ui';
import { BIN, short, useWho } from './data';

const KIND = {
  orders: ['Orders', I.Receipt, (x) => [`Order ${x.id}`, [x.name, rs(x.total)]], '/api/desk/orders'],
  bookings: ['Bookings', I.CalendarDays, (x) => [`Booking of ${x.name || 'a guest'}`, [x.people ? plural(Number(x.people), 'person', 'people') : '', x.date ? adLabel(x.date) : '', x.time ? t12(x.time) : '']], '/api/desk/bookings'],
  reviews: ['Reviews', I.Star, (x) => [`Review from ${x.name || 'a guest'}`, [x.stars || x.rating ? `${x.stars || x.rating} stars` : '', x.text]], '/api/admin/reviews'],
  messages: ['Messages', I.Mail, (x) => [`Message from ${x.name || 'a guest'}`, [x.text || x.message]], '/api/admin/messages'],
};
export default function Bin({ back }) {
  const live = useLive(BIN, 60);
  const who = useWho();
  const [kind, setKind] = useState('');
  const [many, setMany] = useState(40);
  const all = (live.data || []).filter((e) => KIND[e.kind]);
  const kinds = Object.keys(KIND).filter((k) => all.some((e) => e.kind === k));
  const rows = all.filter((e) => !kind || e.kind === kind);
  const restore = async (e) => { if (await act(() => post(`${BIN}/restore`, { key: e.key }), 'It is back in its list')) refresh(BIN, KIND[e.kind][3]); };
  return (
    <Screen title="Bin" note="The last 300 deleted things are kept" back={back} live={live} testID="bin">
      {kinds.length > 1 ? <Chips value={kind} onChange={setKind} options={[['', 'All'], ...kinds.map((k) => [k, KIND[k][0]])]} /> : null}
      <Section gap={S.xs}>
        <Load of={live} rows={5} empty={() => (all.length ? null : <Empty icon={I.Trash2} title="The bin is empty" text="Deleted orders, bookings, reviews and messages wait here, in case one was deleted by mistake." />)}>{() => (
          <View>{rows.slice(0, many).map((e, i, shown) => { const [title, parts] = KIND[e.kind][2](e.item || {}); return <Row key={e.key} icon={KIND[e.kind][1]} title={title} lines={3} sub={`${parts.filter(Boolean).join(', ')}${parts.some(Boolean) ? '. ' : ''}Deleted by ${who(e.by)}, ${short(e.at)}`} last={i === shown.length - 1} right={<Btn small icon={I.Undo2} title="Bring back" label={`Bring back: ${title}`} onPress={() => restore(e)} testID="bring-back" />} />; })}</View>)}</Load>
        {rows.length > many ? <Btn kind="quiet" title="Show older ones" onPress={() => setMany(many + 80)} /> : null}
      </Section>
    </Screen>
  );
}
