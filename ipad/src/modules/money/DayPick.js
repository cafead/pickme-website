// Which day: one back, one on, or any day from the calendar.
import React, { useState } from 'react';
import { Platform, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { S, useC } from '../../core/theme';
import { addDays, adLabel, bsLabel, dayName, today, weekday } from '../../core/format';
import { Btn, Chips, IconBtn, Sheet, Txt, Icons as I } from '../../ui';

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export default function DayPick({ day, onChange }) {
  const C = useC();
  const [open, setOpen] = useState(false);
  const now = today();
  const pick = (d) => { onChange(d > now ? now : d); setOpen(false); };
  const recent = Array.from({ length: 8 }, (_, i) => addDays(now, -i));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <IconBtn icon={I.ChevronLeft} label="The day before" onPress={() => onChange(addDays(day, -1))} testID="day-back" />
      <Btn small icon={I.CalendarDays} title={day >= addDays(now, -1) ? `${dayName(day)}, ${adLabel(day)}` : `${weekday(day).slice(0, 3)}, ${adLabel(day)}`} onPress={() => setOpen(true)} style={{ minHeight: 40 }} testID="day-pick" />
      <IconBtn icon={I.ChevronRight} label="The next day" disabled={day >= now} onPress={() => onChange(addDays(day, 1))} testID="day-next" />
      <Sheet open={open} onClose={() => setOpen(false)} title="Choose a day">
        <Txt c="soft">{dayName(day)} ({bsLabel(day)})</Txt>
        <Chips value={day} onChange={pick} options={recent.map((d, i) => [d, i < 2 ? dayName(d) : `${weekday(d).slice(0, 3)} ${adLabel(d)}`])} />
        {Platform.OS === 'web' ? null : <DateTimePicker value={new Date(`${day}T12:00:00`)} maximumDate={new Date(`${now}T12:00:00`)} mode="date" display="inline" accentColor={C.gold} themeVariant={C.dark ? 'dark' : 'light'} onChange={(e, d) => { if (d) pick(iso(d)); }} style={{ marginHorizontal: -S.sm }} />}
      </Sheet>
    </View>
  );
}
