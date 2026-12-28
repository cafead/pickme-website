// The offers that wait for their time, and what the sent ones brought.
import React from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { del } from '../../core/api';
import { refresh } from '../../core/live';
import { useNav } from '../../nav/context';
import { act, ask, Btn, Card, Columns, Empty, Icons as I, Level, Load, Pill, Section, Txt } from '../../ui';
import { Figures, More } from '../customers/bits';
import { itemsOf, lower, moment, nextFree, OFFERS, opens, phones, WHO, WHO_NOTE } from './data';

export default function List({ live, content, push }) {
  const items = itemsOf(content.data); const beside = useNav().width >= 928; // as Columns decides it, inside the page's edges
  const cancel = async (o) => { if (await ask('Cancel this offer?', `"${o.title}" will not be sent.`, 'Cancel the offer') && await act(() => del(`/api/admin/offers/${o.id}`), 'The offer is cancelled')) refresh(OFFERS); };
  const again = (o) => push('compose', { from: { title: o.title, body: o.body, audience: o.audience, page: o.page, item: o.item } });
  return (
    <Load of={live} rows={5}>{(d) => {
      const planned = d.offers.filter((o) => !o.sentAt).sort((a, b) => (a.at < b.at ? -1 : 1)); const sent = d.offers.filter((o) => o.sentAt);
      const free = d.left ? null : nextFree(d.offers);
      const limit = (
        <Card style={{ gap: S.md }}>
          <Figures items={[{ label: 'You can send', value: d.left, format: (n) => (n ? `${n} more` : 'None now'), sub: free ? `the next from ${lower(moment(free))}` : 'in these 7 days' }]} />
          <Level value={(2 - d.left) / 2} tone={d.left ? 'gold' : 'warn'} />
          <Txt t="small" c="soft">At most 2 offers in any 7 days, so customers leave notifications on. Planned ones count too.</Txt>
        </Card>
      );
      return (
        <Columns left={<>
          {beside ? null : limit}
          {planned.length ? <Section title="Waiting for its time"><View style={{ gap: S.lg }}>{planned.map((o) => <Offer key={o.id} o={o} items={items}><Btn small title="Cancel the offer" kind="bad" onPress={() => cancel(o)} testID={`cancel-${o.id}`} /></Offer>)}</View></Section> : null}
          <Section title="Sent">
            {sent.length ? <More list={sent} step={10} what="older offers">{(o, i, last) => <Offer key={o.id} o={o} items={items} line={!last}><Btn small title="Use again" kind="quiet" label={`Use ${o.title} again`} onPress={() => again(o)} /></Offer>}</More>
              : <Empty icon={I.Megaphone} title="No offer sent yet" text={d.optedIn ? `${phones(d.optedIn)} can get one. A short, real offer works best.` : 'No phone has offers switched on yet. Customers do it in the app, under Me, App settings.'} action="Write an offer" onAction={() => push('compose')} />}
          </Section></>}
        right={<>
          {beside ? limit : null}
          <Section title="Who can get one"><View style={{ gap: S.md }}>{Object.keys(WHO).map((k) => <View key={k} accessible style={{ flexDirection: 'row', gap: S.md }}><View style={{ flex: 1 }}><Txt t="strong">{WHO[k][0]}</Txt><Txt t="small" c="soft">{WHO_NOTE[k]}</Txt></View><Txt t="figure">{d.audiences[k]}</Txt></View>)}</View></Section>
        </>} />
      );
    }}</Load>
  );
}
function Offer({ o, items, children, line }) {
  return (
    <View style={{ gap: S.sm, paddingBottom: line ? S.lg : 0, marginBottom: line ? S.md : 0 }}>
      <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'flex-start' }}><Txt t="strong" style={{ flex: 1 }}>{o.title}</Txt>{o.sentAt ? null : <Pill tone="gold" icon={I.Clock} text={moment(o.at)} />}</View>
      <Txt c="soft">{o.body}</Txt>
      <Txt t="small" c="faint">{[o.sentAt ? moment(o.sentAt) : '', WHO[o.audience] ? WHO[o.audience][1] : '', `opens ${opens(o, items).replace(/^The/, 'the')}`].filter(Boolean).join(', ')}</Txt>
      {o.sentAt ? <Figures min={90} items={[{ label: 'Phones', value: o.reached, sub: 'got it' }, { label: 'Opened', value: o.opened, sub: o.reached ? `${Math.round((o.opened / o.reached) * 100)}%` : '' }, { label: 'Ordered', value: o.ordered, sub: 'within a day' }]} /> : null}
      <View style={{ flexDirection: 'row' }}>{children}</View>
    </View>
  );
}
