// Every price the cafe has paid, thing by thing: what went up, since when, and who sells it cheapest.
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { S, useC } from '../../core/theme';
import { useLive } from '../../core/live';
import { adLabel, plural } from '../../core/format';
import { useNav } from '../../nav/context';
import { Empty, Load, Pill, Press, Row, Screen, SearchBox, Section, Seg, Txt, Icons as I } from '../../ui';
import { day, howMuch, P, pc, rp } from './data';
import { Move, Trend } from './bits';
import PriceLine from './PriceLine';

function ThingRow({ t, on, onPress, last }) {
  const C = useC();
  return (
    <Press still onPress={onPress} state={{ selected: on }} testID={`thing-${t.name}`} label={`${t.name}, ${rp(t.price)} for one ${t.unit}${t.rising ? `, up ${pc(t.move.pct)}` : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 60, paddingVertical: S.sm, paddingHorizontal: S.sm, marginHorizontal: -S.sm, borderRadius: on ? 12 : 0, backgroundColor: on ? C.goldSoft : 'transparent', borderBottomWidth: last || on ? 0 : 0.5, borderBottomColor: C.line }}>
      <View style={{ flex: 1, gap: S.xxs }}><Txt t="strong" numberOfLines={2}>{t.name}</Txt><Txt t="small" c="soft" numberOfLines={1}>{t.supplier}</Txt></View>
      <Trend prices={t.prices} w={64} />
      <View style={{ alignItems: 'flex-end', gap: S.xs, minWidth: 104 }}><Txt t="strong" style={{ fontVariant: ['tabular-nums'] }}>{rp(t.price)}<Txt t="small" c="faint"> / {t.unit}</Txt></Txt>{t.rising ? <Move pct={t.move.pct} style={{ alignSelf: 'flex-end' }} /> : null}</View>
    </Press>
  );
}
export function Prices({ push }) {
  const { width } = useNav(); const side = width >= 880;
  const live = useLive(`${P}/things`, 60); const [q, setQ] = useState(''); const [only, setOnly] = useState('all'); const [key, setKey] = useState('');
  const rows = (live.data && live.data.rows) || []; const up = rows.filter((t) => t.rising);
  const list = useMemo(() => { const w = q.trim().toLowerCase(); return (only === 'up' ? up : rows).filter((t) => !w || `${t.name} ${t.supplier}`.toLowerCase().includes(w)); }, [live.data, q, only]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = side ? (rows.find((t) => t.key === key) || list[0] || {}).key : '';
  const open = (t) => (side ? setKey(t.key) : push('thing', { key: t.key, name: t.name }));
  const left = (
    <Section title={up.length ? `${plural(up.length, 'price')} went up` : 'Prices'} note={up.length ? 'In the last 60 days' : rows.length ? 'Nothing went up in the last 60 days' : undefined}>
      <SearchBox value={q} onChange={setQ} placeholder="Search a thing or a supplier" />
      {up.length ? <Seg small options={[['all', 'All things'], ['up', 'Went up']]} value={only} onChange={setOnly} /> : null}
      <Load of={live} empty={(d) => (d.rows.length ? null : <Empty icon={I.Tag} title="No prices yet" text="Each bill you save adds the prices on it. From the second bill on, a price that rose is shown here." />)}>
        {() => (list.length ? <View>{list.map((t, i) => <ThingRow key={t.key} t={t} on={t.key === shown} onPress={() => open(t)} last={i === list.length - 1 || (list[i + 1] || {}).key === shown} />)}</View> : <Empty icon={I.Search} title="Nothing with these words" text="Try the thing's name in English or as it is written on the bill." />)}
      </Load>
    </Section>
  );
  return side && rows.length ? <View style={{ flexDirection: 'row', gap: S.lg, alignItems: 'flex-start' }}><View style={{ flex: 1 }}>{left}</View><View style={{ flex: 1.15 }}><Thing id={shown} push={push} /></View></View> : left;
}

function Thing({ id, push }) {
  const live = useLive(id ? `${P}/thing?key=${encodeURIComponent(id)}` : null, 60);
  return <View style={{ gap: S.lg }}><Load of={live}>{(t) => <Detail t={t} push={push} />}</Load></View>;
}
function Detail({ t, push }) {
  const m = t.move; const last = t.rows[t.rows.length - 1]; const list = [...t.rows].reverse(); const best = t.suppliers[0];
  return (
    <>
      <Section title={t.name} right={m ? <Move pct={m.pct} /> : <Pill tone="ok" text="Steady" />}>
        <View><Txt t="figure">{rp(last.price)}<Txt c="soft" style={{ fontWeight: '400', letterSpacing: 0 }}> for one {t.unit}</Txt></Txt>
          <Txt t="small" c={m && m.pct > 0 ? 'bad' : 'soft'}>{m ? `${rp(Math.abs(m.now - m.was))} ${m.pct > 0 ? 'more' : 'less'} since ${day(m.since)} (${adLabel(m.since)}). It was ${rp(m.was)}${m.other ? ', from another supplier' : ''}.` : t.rows.length > 1 ? 'The same price on every bill.' : 'Bought once so far, so there is nothing to compare yet.'}</Txt></View>
        {t.rows.length > 1 ? <PriceLine rows={t.rows} unit={t.unit} name={t.name} /> : null}
        <Txt t="small" c="soft">In the last year: {howMuch(t.year.qty, t.unit)} for {rp(t.year.money)}. VAT and discounts are counted in.</Txt>
      </Section>
      {t.suppliers.length > 1 ? <Section title="Who sells it" note="The newest price from each">{<View>{t.suppliers.map((s, i) => <Row key={s.id} title={s.name} sub={day(s.date)} value={rp(s.price)} right={s === best ? <Pill tone="ok" text="Cheapest" /> : null} onPress={() => push('supplier', { id: s.id })} last={i === t.suppliers.length - 1} />)}</View>}</Section> : null}
      <Section title="Bills with it">{<View>{list.slice(0, 30).map((r, i) => <Row key={`${r.billId}${r.lineId}`} icon={I.Receipt} title={day(r.date)} sub={`${r.supplier} · ${howMuch(r.qty, t.unit)}`} value={rp(r.price)} onPress={() => push('bill', { id: r.billId })} last={i === Math.min(list.length, 30) - 1} />)}</View>}</Section>
    </>
  );
}
export function ThingPage({ params, push, back }) { return <Screen title={params.name || 'Price'} back={back}><Thing id={params.key} push={push} /></Screen>; }
