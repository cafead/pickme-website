import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { Pressable } from './press';
import { C, SERIF, shadow } from './theme';
import { useApp } from './store';
import { wholeCakes, cakeOptions, cakeAddons, cakePhoto, pounds, rs } from './logic';
import { Photo, Script, Title, Body, Small, Button, Chip, Field, Note } from './ui';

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
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 150 }}>
      <Script>{k.script || 'For your celebration'}</Script>
      <Title>{k.title || 'Order a cake'}</Title>
      {k.text ? <Body style={{ marginTop: 6 }}>{k.text}</Body> : null}

      <View style={[st.big, shadow]}>
        <Photo uri={cakePhoto(c, cake.item)} style={{ width: '100%', height: 230 }} noel />
        {/* The cake's name is on the chooser below (owner, 29 Nov 2026); only its description stays here. */}
        {cake.item.desc ? <View style={{ padding: 14 }}><Small>{cake.item.desc}</Small></View> : null}
      </View>

      <Text style={st.h}>Choose the cake</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {cakes.map((x) => (
          <Pressable key={x.item.id} onPress={() => setId(x.item.id)} style={[st.pick, x.item.id === cake.item.id && st.pickOn]} accessibilityRole="button" accessibilityState={{ selected: x.item.id === cake.item.id }}>
            <Photo uri={cakePhoto(c, x.item)} style={{ width: 70, height: 70 }} round />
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
          {addons.map((o) => {
            const n = adds[o.id] || 0;
            const set = (v) => setAdds((a) => ({ ...a, [o.id]: Math.max(0, Math.min(20, v)) }));
            return (
              <View key={o.id} style={st.add}>
                <View style={{ flex: 1 }}><Text style={st.addName}>{o.name}</Text><Small>{rs(o.price)} each</Small></View>
                <View style={st.step}>
                  <Pressable onPress={() => set(n - 1)} style={st.stepBtn} accessibilityLabel={`One less ${o.name}`}><Text style={st.stepText}>−</Text></Pressable>
                  <Text style={st.stepNum}>{n}</Text>
                  <Pressable onPress={() => set(n + 1)} style={st.stepBtn} accessibilityLabel={`One more ${o.name}`}><Text style={st.stepText}>+</Text></Pressable>
                </View>
              </View>
            );
          })}
        </>
      ) : null}

      <View style={{ marginTop: 14 }}><Note>Please order at least {notice} hours before you need it. You choose the date, time and the name to write on the cake at the next step.</Note></View>
      <Button title={`Continue · ${rs(unit)}`} onPress={() => startCheckout({
        itemId: cake.item.id, label: sz.label || '', name: cake.item.name, image: cakePhoto(c, cake.item), price: unit,
        extras: opts, addons: chosenAdds.length ? Object.fromEntries(chosenAdds.map((o) => [o.id, adds[o.id]])) : undefined,
        extraNames: [...choices.filter((o) => opts.includes(o.id)).map((o) => o.name), ...chosenAdds.map((o) => (adds[o.id] > 1 ? `${o.name} × ${adds[o.id]}` : o.name))], qty: 1, whole: true, notice,
      })} />
    </ScrollView>
  );
}

const st = StyleSheet.create({
  big: { backgroundColor: C.card, borderRadius: 24, overflow: 'hidden', marginTop: 14, borderWidth: 1, borderColor: C.line },
  cakeName: { fontFamily: SERIF, color: C.brown, fontSize: 22 },
  h: { color: C.muted, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', marginTop: 18, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pick: { width: 104, alignItems: 'center', padding: 10, borderRadius: 18, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  pickOn: { borderColor: C.gold, backgroundColor: C.goldSoft },
  add: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 16, paddingVertical: 8, paddingHorizontal: 14, marginBottom: 8 },
  addName: { color: C.brown, fontSize: 15, fontWeight: '600' },
  step: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: C.line, borderRadius: 999, backgroundColor: '#fff' },
  stepBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 20, color: C.brown },
  stepNum: { minWidth: 22, textAlign: 'center', color: C.brown, fontWeight: '700' },
  pickName: { color: C.brown, fontSize: 12, fontWeight: '600', textAlign: 'center', marginTop: 6 },
});
