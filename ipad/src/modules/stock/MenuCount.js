// Menu things that are counted (cake slices, ramen, cigarettes). Bills and online orders take them off by themselves; at 0 the
// website and the app show them as sold out.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { S, R, T, useC } from '../../core/theme';
import { put } from '../../core/api';
import { change } from '../../core/live';
import { plural } from '../../core/format';
import { act, ask, Btn, Card, Chips, Empty, Field, Grid, IconBtn, Level, Load, Pic, Pill, Press, Row, SearchBox, Section, Sheet, Stepper, toast, Txt, Icons as I } from '../../ui';
import { fullName, menuState, SETUP, setStock, stepStock, toNum } from './data';

const WORD = { out: 'Sold out', low: 'Running low', ok: 'Enough' }; const TONE = { out: 'bad', low: 'warn', ok: 'ok' };
function Piece({ x, low, onType }) {
  const C = useC();
  const state = menuState(x, low);
  const stop = async () => { if (await ask(`Stop counting ${fullName(x)}?`, 'It stays on the menu and can always be ordered. You can count it again later.', 'Stop counting', { no: 'Go on counting' })) setStock(x, null, `${x.name} is no longer counted`); };
  return (
    <Card style={{ gap: S.md }} testID={`piece-${x.key}`}>
      <View style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
        <Pic uri={x.image} size={52} icon={I.Utensils} />
        <View style={{ flex: 1 }}><Txt t="strong" numberOfLines={2}>{x.name}</Txt><Txt t="small" c="soft">{x.label || x.group}</Txt></View>
        <IconBtn icon={I.X} size={18} label={`Stop counting ${fullName(x)}`} onPress={stop} style={{ marginRight: -S.sm, alignSelf: 'flex-start', marginTop: -S.xs }} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pill text={WORD[state]} tone={TONE[state]} style={{ alignSelf: 'center' }} />
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <IconBtn icon={I.Minus} label={`One ${fullName(x)} less`} disabled={x.left <= 0} onPress={() => stepStock(x, -1)} testID="less" />
          <Press onPress={() => onType(x)} label={`${x.left} left. Type the number`} testID="type" style={{ minWidth: 56, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: R.sm, backgroundColor: C.sunk }}><Txt style={[T.figure, { color: C.ink }]}>{x.left}</Txt></Press>
          <IconBtn icon={I.Plus} label={`One ${fullName(x)} more`} onPress={() => stepStock(x, 1)} testID="more" />
        </View>
      </View>
      <Level value={low ? x.left / (low * 3) : x.left ? 1 : 0} tone={TONE[state]} />
    </Card>
  );
}
export function MenuCount({ live }) {
  const [add, setAdd] = useState(false); const [type, setType] = useState(null); const [rules, setRules] = useState(false);
  return (
    <Load of={live} rows={5}>{(d) => (
      <>
        <Section title={d.counted.length ? `${plural(d.counted.length, 'item')} counted` : 'Counted items'} note="Every bill and every online order takes them off. At 0 the website and the app show them as sold out." gap={S.sm}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{d.counted.length ? <Btn icon={I.Plus} title="Count another item" onPress={() => setAdd(true)} testID="count-another" /> : null}<Btn icon={I.SlidersHorizontal} title="Low number and sections" onPress={() => setRules(true)} testID="rules" /></View>
        </Section>
        {d.counted.length ? <Grid min={250} gap={S.md}>{d.counted.slice().sort((a, b) => a.left - b.left || (a.name < b.name ? -1 : 1)).map((x) => <Piece key={x.key} x={x} low={d.low} onType={setType} />)}</Grid>
          : <Card><Empty icon={I.Cake} title="No menu item is counted yet" text="Write how many slices of a cake there are this morning. Customers then never order the slice that is gone." action="Count an item" onAction={() => setAdd(true)} /></Card>}
        <PickSheet open={add} data={d} onClose={() => setAdd(false)} />
        <TypeSheet x={type} onClose={() => setType(null)} />
        <RulesSheet open={rules} data={d} onClose={() => setRules(false)} />
      </>)}</Load>
  );
}
function TypeSheet({ x, onClose }) {
  const [v, setV] = useState(''); const [bad, setBad] = useState('');
  useEffect(() => { if (x) { setV(String(x.left)); setBad(''); } }, [x]);
  if (!x) return <Sheet open={false} onClose={onClose} title="" />;
  const save = async () => { const n = toNum(v); if (n === null || n % 1) { setBad('Type a whole number, 0 when it is gone.'); return; } if (await setStock(x, n, `${fullName(x)}: ${n} left`)) onClose(); };
  return <Sheet open onClose={onClose} title={fullName(x)} action="Save the count" onAction={save}><Field label="How many are left" value={v} onChangeText={(t) => { setV(t); setBad(''); }} error={bad} keyboardType="number-pad" autoFocus selectTextOnFocus onSubmitEditing={save} style={{ maxWidth: 220 }} testID="piece-left" /></Sheet>;
}
function PickSheet({ open, data, onClose }) {
  const [q, setQ] = useState(''); const [x, setX] = useState(null); const [v, setV] = useState(''); const [bad, setBad] = useState('');
  useEffect(() => { if (open) { setQ(''); setX(null); setV(''); setBad(''); } }, [open]);
  const hits = data.free.filter((i) => `${i.name} ${i.label} ${i.group}`.toLowerCase().includes(q.trim().toLowerCase()));
  const save = async () => { const n = toNum(v); if (n === null || n % 1) { setBad('Type a whole number.'); return; } if (await setStock(x, n, `${fullName(x)} is counted now`)) onClose(); };
  return (
    <Sheet open={open} onClose={onClose} title="Count another item" action={x ? 'Start counting' : undefined} onAction={save}>
      {x ? <><Row image={x.image} title={fullName(x)} sub={x.group} last right={<Btn small title="Choose another" onPress={() => setX(null)} />} /><Field label="How many are there now" value={v} onChangeText={(t) => { setV(t); setBad(''); }} error={bad} keyboardType="number-pad" autoFocus onSubmitEditing={save} style={{ maxWidth: 220 }} testID="pick-left" /></>
        : <><SearchBox value={q} onChange={setQ} placeholder="Find a cake, ramen or counter item" />
          {hits.length ? <View>{hits.slice(0, 60).map((i, k, a) => <Row key={i.key} image={i.image} title={fullName(i)} sub={i.group} last={k === a.length - 1} onPress={() => setX(i)} testID={`pick-${i.key}`} />)}</View>
            : <Empty icon={I.Search} title={q ? 'Nothing with these words can be counted' : 'Everything that can be counted is counted'} text={'Only things sold in pieces are counted: cakes, pastries, ramen and counter items. Another section? Add it under "Low number and sections".'} style={{ paddingVertical: S.lg }} />}</>}
    </Sheet>
  );
}
function RulesSheet({ open, data, onClose }) {
  const [low, setLow] = useState(3); const [on, setOn] = useState([]); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setLow(data.low); setOn(data.chosen); setBusy(false); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    if (!on.length) { toast('Choose at least one section.', 'bad'); return; }
    const other = on.slice().sort().join('|') !== data.chosen.slice().sort().join('|');
    setBusy(true); const r = await act(() => put('/api/admin/bill-setup', { lowStock: low, ...(other ? { stockGroups: on } : {}) }), 'Saved'); setBusy(false);
    if (r) { change(SETUP, (s) => ({ ...s, lowStock: r.lowStock, stockGroups: r.stockGroups })); onClose(); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Low number and sections" action="Save" onAction={save} busy={busy}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}><View style={{ flex: 1 }}><Txt t="strong">Running low at</Txt><Txt t="small" c="soft">When this many are left, the staff phones ring once.</Txt></View><Stepper value={low} onChange={setLow} max={999} label="left" /></View>
      <View style={{ gap: S.sm }}><Txt t="strong">Sections that are sold in pieces</Txt><Txt t="small" c="soft">Items of these sections can be counted. Drinks made to order are best left out.</Txt><Chips many options={data.sections} value={on} onChange={setOn} /></View>
    </Sheet>
  );
}
