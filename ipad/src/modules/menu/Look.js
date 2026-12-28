// How the menu looks: one of three looks, the switch that shows the colour cards to customers, and the words and buttons around it.
import React, { useState } from 'react';
import { View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { ask, act, Btn, Field, Pill, Press, Section, Sheet, Toggle, Txt, Icons as I } from '../../ui';
import { edit, saveNow } from './draft';
import { useNav } from '../../nav/context';
import { Page, Split, SPLIT } from './Page';
import Phone from './Preview';
import { cats, LOOKS } from './items';

const NOTES = { list: 'A small round photo beside the name', cards: 'A large photo on top', pop: 'The photo stands out of a bold colour' };
const put = (x, key) => edit((d) => Object.assign(d.menu, x), key);

export default function Look({ back }) {
  const { width } = useNav(); const [see, setSee] = useState(false);
  return (
    <Page fixed title="How the menu looks" back={back} actions={width < SPLIT ? <Btn icon={I.Eye} title="On a phone" onPress={() => setSee(true)} testID="see" /> : null}>
      {(c) => <><Body c={c} /><Sheet open={see} onClose={() => setSee(false)} title="On a phone"><See c={c} /></Sheet></>}
    </Page>
  );
}
const lookOf = (m) => (LOOKS.some((l) => l[0] === m.layout) ? m.layout : 'list');
function See({ c }) {
  const layout = lookOf(c.menu);
  const cat = cats(c).find((g) => !g.hidden && (g.items || []).some((x) => x.image)) || cats(c)[0];
  const rows = cat ? (cat.items || []).filter((x) => !x.hidden).map((x) => ({ x, cat })) : [];
  return <Section title="On a phone" note={cat ? cat.name : ''}><Phone c={c} rows={rows.slice(0, layout === 'list' ? 6 : 3)} look={layout} title={cat ? cat.name : 'Menu'} /></Section>;
}
function Body({ c }) {
  const C = useC(); const m = c.menu; const marks = m.marks || {};
  const layout = lookOf(m); const live = layout === 'pop' && m.popLive === true;
  const [busy, setBusy] = useState(false);
  // The same switch as on the website's admin dashboard: it works at once and remembers the look before.
  const flip = async (on) => {
    if (busy || !await ask(on ? 'Show the colour cards to everyone?' : 'Switch the colour cards off?', on ? 'Every visitor sees the new menu at once. You can switch it back any time.' : 'Every visitor sees the look from before again, at once.', on ? 'Show them' : 'Switch them off', { bad: false, no: 'Not now' })) return;
    setBusy(true);
    await act(() => saveNow((d) => { const n = d.menu; if (on) { if (n.layout !== 'pop') n.layoutBefore = n.layout || 'list'; n.layout = 'pop'; n.popLive = true; } else { n.layout = n.layoutBefore || 'list'; n.popLive = false; } }, on ? 'Colour cards menu switched on' : 'Colour cards menu switched off'), on ? 'The colour cards are on for every visitor.' : 'The colour cards are off. Visitors see the usual menu.');
    setBusy(false);
  };
  return (
    <Split left={(
      <>
        <Section title="Look of the items">
          {LOOKS.map(([id, name]) => {
            const on = layout === id;
            return (
              <Press key={id} still role="radio" state={{ checked: on }} label={name} onPress={() => put({ layout: id })} testID={`look-${id}`} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 64, padding: S.md, borderRadius: R.lg, borderWidth: 1.5, borderColor: on ? C.gold : C.line, backgroundColor: on ? C.goldSoft : C.card }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: on ? 7 : 1.5, borderColor: on ? C.gold : C.faint }} />
                <View style={{ flex: 1 }}><Txt t="strong">{name}</Txt><Txt t="small" c="soft">{NOTES[id]}</Txt></View>
                {id === 'pop' ? <Pill text={live ? 'Customers see it' : 'Not for customers yet'} tone={live ? 'ok' : 'plain'} /> : null}
              </Press>);
          })}
          <Toggle title="Colour cards for every visitor" note={live ? 'On. Every visitor sees the colour cards' : 'Off. Visitors see the usual menu. This switch works at once, without Save'} value={live} disabled={busy} onChange={flip} last />
        </Section>
        <Section title="Words above the menu">
          <Field label="Title" value={m.title || ''} onChangeText={(title) => put({ title }, 'mtitle')} maxLength={80} testID="menu-title" />
          <Field label="Note under the title" value={m.note || ''} onChangeText={(note) => put({ note }, 'mnote')} multiline maxLength={400} testID="menu-note" />
          <Field label="Handwritten line (phone app only)" value={m.script || ''} onChangeText={(script) => put({ script }, 'mscript')} maxLength={80} />
        </Section>
        <Section title="Finding things" gap={0}>
          <Toggle title="Search box above the menu" value={m.search !== false} onChange={(search) => put({ search })} />
          <Toggle title="Food marks on items" note="Veg, non-veg, eggless, spicy and so on" value={marks.show !== false} onChange={(show) => put({ marks: { ...marks, show } })} />
          <Toggle title="Buttons for veg only and eggless" value={marks.filter !== false} onChange={(filter) => put({ marks: { ...marks, filter } })} />
          <Toggle title="Events under the menu" note="Happening at Pick Me, on the menu page" value={m.showEvents !== false} onChange={(showEvents) => put({ showEvents })} last />
        </Section>
      </>)} right={<See c={c} />} />
  );
}
