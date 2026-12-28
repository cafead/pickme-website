// What the riders did: deliveries, kilometres, cash and QR payments, over a week or a month.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { useLive } from '../../core/live';
import { addDays, adLabel, dayName, num, plural, rs, today, weekday } from '../../core/format';
import { Bars } from '../../charts';
import { Btn, Chips, Load, Row, Section, Seg, Txt, Icons as I } from '../../ui';

const spans = () => { const t = today(); const m = `${t.slice(0, 8)}01`; const end = addDays(m, -1); return { week: [addDays(t, -6), t], month: [m, t], last: [`${end.slice(0, 8)}01`, end] }; };
const Figure = ({ label, value, sub, c }) => <View style={{ minWidth: 120, flexGrow: 1, gap: S.xxs }}><Txt t="small" c="soft">{label}</Txt><Txt t="figure" c={c}>{value}</Txt>{sub ? <Txt t="tiny" c="soft">{sub}</Txt> : null}</View>;
// The one record of the riders: on Orders > Riders and in Team. `one`: opened for this rider.
export function Record({ riders, one = '' }) {
  const [span, setSpan] = useState('week'); const [who, setWho] = useState(one); const [all, setAll] = useState(false);
  const [from, to] = spans()[span];
  const live = useLive(`/api/desk/driver-record?from=${from}&to=${to}${who ? `&driver=${encodeURIComponent(who)}` : ''}`, 120);
  return (
    <Section title="What the riders did" note={`${adLabel(from)} to ${adLabel(to)}`} testID="record">
      <Seg options={[['week', '7 days'], ['month', 'This month'], ['last', 'Last month']]} value={span} onChange={setSpan} />
      {riders.length > 1 ? <Chips options={[['', 'All riders'], ...riders.map((r) => [r.id, r.name])]} value={who} onChange={setWho} /> : null}
      <Load of={live} rows={3}>{({ sum, days }) => {
        if (!days.length) return <Txt t="small" c="soft">No delivery was finished in these days.</Txt>;
        const by = Object.fromEntries(days.map((d) => [d.day, d])); const rows = [];
        for (let d = from; d <= to; d = addDays(d, 1)) rows.push({ key: d, value: by[d] ? by[d].count : 0, label: span === 'week' ? weekday(d).slice(0, 2) : String(Number(d.slice(8))), name: `${weekday(d)}, ${adLabel(d)}`, what: 'Deliveries' });
        const list = all ? days : days.slice(0, 7);
        return (
          <View style={{ gap: S.lg }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.lg }}>
              <Figure label="Delivered" value={num(sum.count)} sub={sum.notDelivered ? `${sum.notDelivered} brought back` : undefined} /><Figure label="Ridden" value={`${num(sum.km)} km`} sub="There and back" /><Figure label="Cash taken" value={rs(sum.cash)} /><Figure label="QR at the door" value={rs(sum.online)} />
            </View>
            <Bars rows={rows} height={150} format={num} name="Deliveries day by day" />
            <View>{list.map((d, i) => <Row key={d.day} title={dayName(d.day)} sub={[plural(d.count, 'delivery', 'deliveries'), d.notDelivered && `${d.notDelivered} brought back`, `${d.km} km`, d.cash && d.online ? `cash ${rs(d.cash)} and QR ${rs(d.online)}` : d.online ? 'all by QR' : ''].filter(Boolean).join(', ')} value={rs(d.cash + d.online)} last={i === list.length - 1} />)}</View>
            {days.length > list.length ? <Btn small icon={I.ChevronDown} title={`Show all ${days.length} days`} onPress={() => setAll(true)} style={{ alignSelf: 'flex-start' }} /> : null}
            <Txt t="tiny" c="soft">The amount at the right is all he took at the door that day, cash and QR together.</Txt>
          </View>);
      }}</Load>
    </Section>
  );
}
