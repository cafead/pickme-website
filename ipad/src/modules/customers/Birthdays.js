// Whose birthday is near, so a greeting or a cake can be ready. The points come by themselves on the day.
import React from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { post } from '../../core/api';
import { refresh, useLive } from '../../core/live';
import { adLabel, bsLabel, dayName, today } from '../../core/format';
import { act, Btn, Empty, Icons as I, Load, Pill, Press, Section, Txt } from '../../ui';
import { comingBirthdays, LEDGER, nameOf, PEOPLE, pointsPath, useRules } from './data';
import { Face, Reach } from './bits';

export default function Birthdays({ live, open }) {
  const rules = useRules(); const ledger = useLive(LEDGER, 300);
  const given = (c) => (ledger.data || []).some((l) => l.kind === 'birthday' && l.phone === c.phone && l.at.slice(0, 4) === today().slice(0, 4));
  const confirm = async (c) => { if (await act(() => post(`/api/desk/customers/${c.id}/confirm-phone`), 'Phone confirmed')) refresh(PEOPLE, pointsPath(c.phone)); };
  const hello = (c) => `Happy birthday${c.name ? `, ${c.name.split(' ')[0]}` : ''}! Best wishes from all of us at Pick Me Cafe.`;
  const sign = (c, isToday) => {
    if (!rules.birthdayPoints) return null;
    if (isToday && given(c)) return <Pill tone="ok" icon={I.Gift} style={{ alignSelf: 'center' }} text={`${rules.birthdayPoints} points given`} />;
    if (!c.phone) return <Pill text="No phone, no points" style={{ alignSelf: 'center' }} />;
    if (!c.phoneVerified) return <Btn small title="Confirm the phone" label={`Confirm the phone of ${nameOf(c)}`} onPress={() => confirm(c)} />;
    return <Pill tone="gold" icon={I.Gift} style={{ alignSelf: 'center' }} text={`Gets ${rules.birthdayPoints} points`} />;
  };
  return (
    <Load of={live} rows={5}>{(d) => {
      const all = comingBirthdays(d.customers, 60);
      const groups = [['Today', all.filter((x) => x.next.inDays === 0)], ['In the next 7 days', all.filter((x) => x.next.inDays > 0 && x.next.inDays <= 7)], ['Later, up to 60 days', all.filter((x) => x.next.inDays > 7)]].filter((g) => g[1].length);
      const known = d.customers.filter((c) => c.birthday).length;
      if (!groups.length) return <Section><Empty icon={I.Cake} title={known ? 'No birthdays in the next 60 days' : 'No birthdays known yet'} text="A customer writes it once in the account settings. You can add it on the customer's page." /></Section>;
      return (
        <>
          {groups.map(([name, list]) => (
            <Section key={name} title={name}>
              <View>{list.map(({ c, next }) => (
                <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, flexWrap: 'wrap', paddingVertical: S.xs }}>
                  <Press still onPress={() => open(c)} label={`${nameOf(c)}, ${dayName(next.day)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 52, flexGrow: 1, flexShrink: 1, flexBasis: 220 }}>
                    <Face c={c} /><View style={{ flex: 1 }}><Txt t="strong" numberOfLines={1}>{nameOf(c)}</Txt><Txt t="small" c="soft">{next.inDays <= 1 ? `${dayName(next.day)}, ${adLabel(next.day)}` : dayName(next.day)}, {bsLabel(next.day)}</Txt></View>
                  </Press>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>{sign(c, next.inDays === 0)}{c.phone ? <Reach small phone={c.phone} text={next.inDays === 0 ? hello(c) : ''} /> : null}</View>
                </View>))}</View>
            </Section>))}
          <Txt t="small" c="faint">{known} of {d.customers.length} customers have told their birthday. WhatsApp opens with a greeting already written on the day itself; you send it.</Txt>
        </>
      );
    }}</Load>
  );
}
