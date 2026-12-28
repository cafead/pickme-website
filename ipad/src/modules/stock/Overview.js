// How the store room stands, in one look: how many are low, what runs out first, and the way to the shopping list.
import React from 'react';
import { View } from 'react-native';
import { R, S, T, useC } from '../../core/theme';
import { plural } from '../../core/format';
import { Btn, Empty, Press, Row, Section, Txt, Icons as I } from '../../ui';
import { counted, leftText, shopping, stateOf } from './data';
import { lasts } from './use';
import { Jar } from './Jar';

const PARTS = [['out', 'Finished', 'bad'], ['low', 'Running low', 'warn'], ['ok', 'Enough', 'ok'], ['unknown', 'Not counted', 'before']];
export function Overview({ data, speeds, onPick, onFilter, push, short }) {
  const C = useC();
  const n = { out: 0, low: 0, ok: 0, unknown: 0 }; data.items.forEach((i) => { n[stateOf(i)] += 1; });
  const shop = shopping(data);
  const first = data.items.filter(counted).map((i) => ({ i, s: speeds(i) })).filter((x) => x.s && stateOf(x.i) !== 'out' && x.s.days < 14).sort((a, b) => a.s.days - b.s.days).slice(0, short ? 3 : 6);
  const some = data.items.some(counted);
  if (!some) return <Section><Empty icon={I.Package} title="Nothing counted yet" text="Walk through the store room once with the iPad and write what is there. From then on the app keeps the levels and makes the shopping list itself." action="Start counting" onAction={() => push('count')} /></Section>;
  return (
    <>
      <Section gap={S.lg} pad={S.xl}>
        <View accessible accessibilityLabel={PARTS.map(([k, t]) => `${n[k]} ${t.toLowerCase()}`).join(', ')} style={{ flexDirection: 'row', gap: 2, height: 12 }}>{PARTS.filter(([k]) => n[k]).map(([k, , c]) => <View key={k} style={{ flexGrow: n[k], flexBasis: 0, minWidth: 6, borderRadius: R.xs, backgroundColor: C[c] }} />)}</View>
        <View style={{ flexDirection: 'row', gap: S.sm }}>{PARTS.map(([k, t, c]) => <Press key={k} still onPress={() => onFilter(k)} label={`${n[k]} ${t.toLowerCase()}, show them`} style={{ flex: 1, gap: 2 }}><Txt style={[T.figure, { color: C.ink }]}>{n[k]}</Txt><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 8, height: 8, borderRadius: R.xs, backgroundColor: C[c] }} /><Txt t="small" c="soft" style={{ flexShrink: 1 }}>{t}</Txt></View></Press>)}</View>
      </Section>
      <Section title="Shopping list" note={shop.all.length ? [shop.buy.length ? `${plural(shop.buy.length, 'thing')} to buy` : '', shop.ordered.length ? `${shop.ordered.length} ordered` : ''].filter(Boolean).join(', ') : 'Nothing to buy right now'} right={<Btn icon={I.ShoppingBasket} title="Open the list" onPress={() => push('shopping')} testID="open-shopping" />} gap={S.sm}>
        {shop.buy.length && !short ? <Txt t="small" c="soft" numberOfLines={3}>{shop.buy.map((r) => r.name).join(', ')}</Txt> : null}
      </Section>
      {first.length ? <Section title="Runs out first" note="From how fast each thing was used" gap={0}>{first.map(({ i, s }, k) => <Row key={i.id} title={i.name} sub={leftText(i)} last={k === first.length - 1} onPress={() => onPick(i.id)} right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}><Txt t="small" c={s.days < 3 ? 'bad' : 'soft'}>{lasts(s.days)}</Txt><Jar item={i} w={22} /></View>} />)}</Section>
        : short ? null : <Section title="Runs out first"><Txt t="small" c="soft">When use is written down for two days or more, this says how long each thing lasts. Press the minus beside a thing when one is opened, or count again now and then.</Txt></Section>}
    </>
  );
}
