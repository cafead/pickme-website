// What can be ordered today: one quick list of the whole menu.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { S, useC } from '../../core/theme';
import { Card, Empty, Pill, Press, SearchBox, Section, Txt, Icons as I } from '../../ui';
import { edit } from './draft';
import { Page } from './Page';
import { catOf, cats, changeItem } from './items';

function Box({ on, title, label, onPress, testID }) {
  const C = useC();
  return <Press still role="checkbox" state={{ checked: on }} label={label} onPress={onPress} testID={testID} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingHorizontal: S.xs }}>{on ? <I.CircleCheck size={20} color={C.goldText} /> : <I.Circle size={20} color={C.faint} />}<Txt t="small" c={on ? 'ink' : 'faint'}>{title}</Txt></Press>;
}
export default function Today({ back }) {
  const C = useC(); const [q, setQ] = useState('');
  const w = q.trim().toLowerCase();
  return (
    <Page title="Available today" note="Not available: customers see it but cannot order it. Not shown: they do not see it" back={back} head={<SearchBox value={q} onChange={setQ} placeholder="Search an item" />}>
      {(c) => {
        const list = cats(c).map((g) => ({ g, items: (g.items || []).filter((x) => !w || x.name.toLowerCase().includes(w)) })).filter((r) => r.items.length || !w);
        if (!list.length) return <Card><Empty icon={I.Search} title={w ? 'No item found' : 'The menu is still empty'} action={w ? 'Show every item' : 'Back to the menu'} onAction={w ? () => setQ('') : back} /></Card>;
        return list.map(({ g, items }) => (
          <Section key={g.id} title={g.name} gap={0} right={<Box on={!g.hidden} title="Show section" label={`Show the section ${g.name}`} onPress={() => edit((d) => { catOf(d, g.id).hidden = !g.hidden; })} testID={`show-${g.id}`} />}>
            {items.map((x, i) => (
              <View key={x.id} style={[{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 52 }, i < items.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }]}>
                <Txt c={g.hidden || x.hidden || x.available === false ? 'soft' : 'ink'} style={{ flex: 1 }}>{x.name}</Txt>
                {(c.soldOut || []).includes(x.id) ? <Pill text="Sold out today" tone="warn" /> : null}
                <Box on={x.available !== false} title="Available" label={`${x.name} is available`} onPress={() => edit(changeItem(x.id, { available: x.available === false }))} testID={`avail-${x.id}`} />
                <Box on={!x.hidden} title="Show" label={`Show ${x.name}`} onPress={() => edit(changeItem(x.id, { hidden: !x.hidden }))} testID={`shown-${x.id}`} />
              </View>))}
          </Section>));
      }}
    </Page>
  );
}
