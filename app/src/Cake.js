import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { Pressable } from './press';
import { C, S, R, T } from './theme';
import { useApp } from './store';
import { wholeCakes, cakeOptions, cakeAddons, cakePhoto, pounds, rs } from './logic';
import { Photo, Title, Body, Small, Button, Chip, Note, Rows, Stepper } from './ui';

// Pick a cake, a size and choices, then go to checkout (date, time and the name on the cake are asked there).
export default function Cake({ preselect, startCheckout }) {
  const { content: c } = useApp();
  const cakes = useMemo(() => wholeCakes(c), [c]);
  const k = c.cake || {};
  const [id, setId] = useState(preselect || (cakes[0] && cakes[0].item.id));
  const [size, setSize] = useState(null);
  const [opts, setOpts] = useState([]);
  const [adds, setAdds] = useState({}); // add-on id: how many
  useEffect(() => { if (preselect) setId(preselect); }, [preselect]);
  const cake = cakes.find((x) => x.item.id === id) || cakes[0];
  useEffect(() => { setSize(cake ? cake.sizes[0].label : null); setOpts([]); setAdds({}); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!cake) return <View style={{ padding: 24 }}><Body>Whole cakes are not available to pre-order right now. Please call us.</Body></View>;
  const sz = cake.sizes.find((p) => p.label === size) || cake.sizes[0];
  const choices = cakeOptions(c);
  const lb = pounds(sz.label);
  const extra = choices.filter((o) => opts.includes(o.id)).reduce((s, o) => s + Math.round((Number(o.price) || 0) * (o.perPound ? lb : 1)), 0);
  const addons = cakeAddons(c);
  const addCost = addons.reduce((s, o) => s + Number(o.price) * (adds[o.id] || 0), 0);
  const unit = Number(sz.price) + extra + addCost;
  const chosenAdds = addons.filter((o) => adds[o.id] > 0);
  const serves = k.serveMin && k.serveMax ? `Serves about ${Math.round(k.serveMin * lb)} to ${Math.round(k.serveMax * lb)} people` : '';
  const notice = Math.max(Number(k.noticeHours) || 0, ...choices.filter((o) => opts.includes(o.id)).map((o) => Number(o.notice) || 0));

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: 150 }}>
      <Title>{k.title || 'Order a cake'}</Title>
      {k.text ? <Body style={{ marginTop: 6 }}>{k.text}</Body> : null}

      <View style={st.big}>
        <Photo uri={cakePhoto(c, cake.item)} style={{ width: '100%', height: 230 }} noel />
        {/* The cake's name is on the chooser below (owner, 29 Nov 2026); only its description stays here. */}
        {cake.item.desc ? <View style={{ padding: S.l }}><Small>{cake.item.desc}</Small></View> : null}
      </View>

      <Text style={st.h}>Choose the cake</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}>
        {cakes.map((x) => (
          <Pressable key={x.item.id} onPress={() => setId(x.item.id)} style={[st.pick, x.item.id === cake.item.id && st.pickOn]} accessibilityRole="button" accessibilityState={{ selected: x.item.id === cake.item.id }}>
            <Photo uri={cakePhoto(c, x.item)} style={{ width: 72, height: 72 }} round />
            <Text style={st.pickName} numberOfLines={2}>{x.item.name}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <Text style={st.h}>Size</Text>
      <View style={st.wrap}>{cake.sizes.map((p) => <Chip key={p.label} text={p.label || 'Whole'} sub={rs(p.price)} on={p === sz} onPress={() => setSize(p.label)} />)}</View>
      {serves ? <Small style={{ marginTop: 6 }}>{serves}</Small> : null}

      {choices.length ? (
        <>
          <Text style={st.h}>Choices</Text>
          <View style={st.wrap}>
            {choices.map((o) => {
              const on = opts.includes(o.id);
              const cost = Math.round((Number(o.price) || 0) * (o.perPound ? lb : 1));
              return <Chip key={o.id} text={o.name} sub={cost ? `+ ${rs(cost)}` : 'Free'} on={on} onPress={() => setOpts((x) => (on ? x.filter((y) => y !== o.id) : [...x, o.id]))} />;
            })}
          </View>
        </>
      ) : null}

      {addons.length ? (
        <>
          <Text style={st.h}>Add to the cake</Text>
          <Rows>
            {addons.map((o) => <AddOn key={o.id} o={o} n={adds[o.id] || 0} set={(v) => setAdds((a) => ({ ...a, [o.id]: Math.max(0, Math.min(20, v)) }))} />)}
          </Rows>
        </>
      ) : null}

      <View style={{ marginTop: S.xl }}><Note>Please order at least {notice} hours before you need it. You choose the date, time and the name to write on the cake at the next step.</Note></View>
      <Button title={`Continue · ${rs(unit)}`} onPress={() => startCheckout({
        itemId: cake.item.id, label: sz.label || '', name: cake.item.name, image: cakePhoto(c, cake.item), price: unit,
        extras: opts, addons: chosenAdds.length ? Object.fromEntries(chosenAdds.map((o) => [o.id, adds[o.id]])) : undefined,
        extraNames: [...choices.filter((o) => opts.includes(o.id)).map((o) => o.name), ...chosenAdds.map((o) => (adds[o.id] > 1 ? `${o.name} × ${adds[o.id]}` : o.name))], qty: 1, whole: true, notice,
      })} />
    </ScrollView>
  );
}

const AddOn = ({ o, n, set, last }) => (
  <View style={[st.add, last && { borderBottomWidth: 0 }]}>
    <View style={{ flex: 1 }}><Text style={T.head}>{o.name}</Text><Small>{rs(o.price)} each</Small></View>
    <Stepper n={n} onLess={() => set(n - 1)} onMore={() => set(n + 1)} less={`One less ${o.name}`} more={`One more ${o.name}`} />
  </View>
);

const st = StyleSheet.create({
  big: { backgroundColor: C.card, borderRadius: R.l, overflow: 'hidden', marginTop: S.l, borderWidth: 1, borderColor: C.line },
  h: { ...T.label, marginTop: S.xl, marginBottom: S.s },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: S.s },
  pick: { width: 112, alignItems: 'center', paddingVertical: S.m, paddingHorizontal: S.s, borderRadius: R.m, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  pickOn: { borderColor: C.goldDark, backgroundColor: C.goldSoft },
  pickName: { color: C.brown, fontSize: 13, lineHeight: 18, height: 36, fontWeight: '500', textAlign: 'center', marginTop: S.s },
  add: { flexDirection: 'row', alignItems: 'center', gap: S.m, paddingVertical: S.s, paddingLeft: S.l, paddingRight: S.s, borderBottomWidth: 1, borderBottomColor: C.line },
});
