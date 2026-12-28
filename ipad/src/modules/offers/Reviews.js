// After a visit the app asks "How was your visit?" and opens the cafe's Google page. This shows how that goes.
import React from 'react';
import { View } from 'react-native';
import { saveContent } from '../../core/content';
import { openUrl } from '../../core/out';
import { useNav } from '../../nav/context';
import { act, Btn, Columns, Icons as I, Load, Section, Toggle, Txt } from '../../ui';
import { Figures, Rules } from '../customers/bits';

export default function Reviews({ live, content }) {
  const { go } = useNav();
  const c = content.data; const on = !c || (c.features || {}).reviewAsk !== false; const link = c && c.reviews && c.reviews.googleLink;
  const flip = (v) => act(() => saveContent((x) => { x.features = { ...x.features, reviewAsk: v }; }, v ? 'Review asks on' : 'Review asks off'), v ? 'Guests are asked again' : 'Guests are not asked any more');
  return (
    <Columns left={<>
      <Section title="Asked for a Google review">
        <Load of={live} rows={2}>{(d) => <Figures items={[{ label: 'Asked', value: d.asked, sub: 'since the start' }, { label: 'Went on to Google', value: d.tapped, sub: d.asked ? `${Math.round((d.tapped / d.asked) * 100)}% of those asked` : '' }, { label: 'Waiting', value: d.waiting, sub: 'asked an hour after the visit' }]} />}</Load>
        <Toggle title="Ask guests after a visit" note="Only the app asks, never by SMS." value={on} disabled={!c} onChange={flip} last />
      </Section>
      {link ? <View style={{ flexDirection: 'row' }}><Btn icon={I.Star} title="Open your Google review page" onPress={() => act(() => openUrl(link))} /></View> : <Txt c="soft">No Google review link is saved. Add it in the website editor, under Reviews.</Txt>}
    </>} right={<Rules title="How it works" door="Reviews on the website" onDoor={() => go('site', 'main', { panel: 'reviews', stamp: Date.now() })} lines={['About an hour after a table order is done, or a bill with a table and the guest\'s phone.', 'Any number of stars opens Google. Nobody is filtered out.', 'At most twice for one customer, three days apart, and never again after they tapped it.', 'Pickup and delivery are never asked.']} />} />
  );
}
