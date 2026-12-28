// Tables, and which things are counted in Stock.
import React from 'react';
import { View } from 'react-native';
import { S } from '../../../core/theme';
import { plural } from '../../../core/format';
import { useNav } from '../../../nav/context';
import { Btn, Chips, Columns, Section, Stepper, Txt } from '../../../ui';
import { edit } from './draft';

// The same words the staff's Billing page goes by while nothing is chosen.
const PIECES = /cake|pastr|ramen|brownie|muffin|croissant|donut|doughnut|cookie/i;
export default function CounterSetup({ s, setup, content }) {
  const { go } = useNav();
  const groups = [...new Set([...((content.menu || {}).categories || []).map((g) => g.name), ...(s.items || []).map((i) => i.group || 'Other')].filter(Boolean))];
  const own = Array.isArray(s.stockGroups);
  const chosen = own ? s.stockGroups : groups.filter((g) => PIECES.test(g));
  const gone = chosen.filter((g) => !groups.includes(g)); // a section renamed on the menu since
  return (
    <Columns at={720} share={1.2}
      left={<Section title="What is counted in Stock" note={own ? `${plural(chosen.length, 'section')} chosen` : 'Not chosen yet: cakes, pastries, ramen and the like are counted by themselves'}>
        <Chips many options={[...groups, ...gone]} value={chosen} onChange={(v) => edit(setup, 'stockGroups', v)} />
        <Txt t="small" c="faint">Cigarettes and counter-only items can always be counted.{gone.length ? ` ${gone.join(', ')} is no longer on the menu.` : ''}</Txt>
        <Btn kind="quiet" title="Open Stock" onPress={() => go('stock')} style={{ alignSelf: 'flex-start' }} />
      </Section>}
      right={<Section title="The cafe">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><View style={{ flex: 1 }}><Txt>Tables</Txt><Txt t="small" c="faint">In Billing, on the website and in the app</Txt></View><Stepper value={Number(s.tables) || 5} min={1} max={60} label="tables" onChange={(v) => edit(setup, 'tables', v)} /></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><View style={{ flex: 1 }}><Txt>Running low at</Txt><Txt t="small" c="faint">The staff phones get a notice when this many are left</Txt></View><Stepper value={s.lowStock === undefined ? 3 : Number(s.lowStock)} min={0} max={999} label="running low" onChange={(v) => edit(setup, 'lowStock', v)} /></View>
      </Section>}
    />
  );
}
