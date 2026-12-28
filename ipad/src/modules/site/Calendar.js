// The coming days of the event calendar, soonest first, each with one press to make its event.
import React from 'react';
import { View } from 'react-native';
import { bsLabel, today } from '../../core/format';
import { Btn, Pill, Row, Txt, toast } from '../../ui';
import { longDay } from './Dates';
import { editAll } from './draft';
import { addEvent, between, dates, fromTemplate, inDays, madeFor } from './events';

// Puts the event in the draft and gives its path, to open it.
export function makeEvent(t, d) {
  const e = fromTemplate(t, d);
  editAll((c) => addEvent(c, e));
  toast(`${t.name} event made. Add photos, then save.`);
  return [{ k: 'events.items', s: `@${e.id}` }];
}
export default function Calendar({ c, open }) {
  const rows = (c.eventTemplates || []).map((t) => ({ t, d: dates(t)[0] })).sort((a, b) => (a.d || '9999').localeCompare(b.d || '9999'));
  if (!rows.length) return <Txt t="small" c="faint">No days yet. Add one below.</Txt>;
  return (
    <View>
      {rows.map(({ t, d }, i) => {
        const made = d && madeFor(c, t, d);
        const right = made ? <Pill text="Event made" tone="ok" style={{ alignSelf: 'center' }} /> : d ? <Btn small title="Make the event" label={`Make the ${t.name} event`} onPress={() => open(makeEvent(t, d), 'events')} /> : null;
        return <Row key={t.key} title={t.name} sub={d ? `${longDay(d)} · ${bsLabel(d)} · ${inDays(between(today(), d))}` : `No date yet, usually ${t.usual || 'different every year'}. Type it below.`} right={right} last={i === rows.length - 1} />;
      })}
    </View>
  );
}
