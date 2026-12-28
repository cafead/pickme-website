// Choosing what the caller wants: the menu with search and sections, and the extras and note of one line.
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { plural, rs } from '../../core/format';
import { tick } from '../../core/haptic';
import { Btn, Chips, Empty, Field, Load, Pic, Press, SearchBox, Sheet, Stepper, Txt, Icons as I } from '../../ui';
import { extrasFor } from './menu';

export function MenuSheet({ open, onClose, menu, lines, onAdd }) {
  const [group, setGroup] = useState(''); const [q, setQ] = useState('');
  useEffect(() => { if (open) setQ(''); }, [open]);
  const count = useMemo(() => lines.reduce((m, l) => ({ ...m, [l.key]: (m[l.key] || 0) + l.qty }), {}), [lines]);
  const n = lines.reduce((s, l) => s + l.qty, 0);
  return (
    <Sheet open={open} onClose={onClose} title={n ? `${plural(n, 'item')} on the order` : 'Add items'} wide scroll={false}>
      <View style={{ flex: 1 }}>
        <View style={{ padding: S.lg, gap: S.md }}>
          <SearchBox value={q} onChange={setQ} placeholder="Search the menu" />
          {menu.data && !q.trim() ? <Chips options={menu.data.map((g) => [g.id, g.name])} value={group || (menu.data[0] || {}).id} onChange={setGroup} /> : null}
        </View>
        <ScrollView key={q ? 'q' : group} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: S.lg, paddingBottom: S.xxxl }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          <Load of={menu} rows={6}>{(groups) => {
            const t = q.trim().toLowerCase();
            const items = t ? groups.flatMap((g) => g.items.filter((it) => it.name.toLowerCase().includes(t))) : (groups.find((g) => g.id === group) || groups[0] || { items: [] }).items;
            if (!items.length) return <Empty icon={I.Search} title="Nothing on the menu is called that" text="Try a shorter word." action="Clear the search" onAction={() => setQ('')} />;
            return <View>{items.map((it) => <Item key={it.id} it={it} count={count} onAdd={onAdd} />)}</View>;
          }}</Load>
        </ScrollView>
      </View>
    </Sheet>
  );
}
function Item({ it, count, onAdd }) {
  const C = useC();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md, borderBottomWidth: 1, borderBottomColor: C.line }}>
      <Pic uri={it.image} size={48} />
      <View style={{ flex: 1, gap: S.sm }}>
        <Txt t="strong">{it.name}</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          {it.sizes.map((z) => { const n = count[z.key]; return (
            <Press key={z.key} still disabled={z.out} onPress={() => { tick(); onAdd(it, z); }} label={z.out ? `${it.name} ${z.label}, sold out` : `Add ${it.name} ${z.label}, ${rs(z.price)}${n ? `, ${n} on the order` : ''}`} testID={`add-${z.key}`}
              style={{ minHeight: 44, paddingHorizontal: S.md, borderRadius: R.md, flexDirection: 'row', alignItems: 'center', gap: S.sm, borderWidth: 1, borderColor: n ? C.gold : C.line, backgroundColor: n ? C.goldSoft : C.card, opacity: z.out ? 0.55 : 1 }}>
              <Txt t="small">{z.label ? `${z.label} ` : ''}<Txt t="small" style={{ fontWeight: '600' }}>{rs(z.price)}</Txt></Txt>
              {z.out ? <Txt t="tiny" c="bad">Sold out</Txt> : z.left !== null ? <Txt t="tiny" c="soft">{z.left} left</Txt> : null}
              {n ? <Txt t="small" c="goldText" style={{ fontWeight: '700' }}>{n}</Txt> : z.out ? null : <I.Plus size={16} color={C.goldText} />}
            </Press>); })}
        </View>
      </View>
    </View>
  );
}
export function LineSheet({ line, content, onClose, onSave, onRemove }) {
  const [d, setD] = useState(null);
  useEffect(() => { setD(line ? { ...line, extras: line.extras || [] } : null); }, [line]);
  const options = line ? extrasFor(content, line) : [];
  return (
    <Sheet open={Boolean(line)} onClose={onClose} title={line ? line.name : ''} action="Save" onAction={() => onSave(d)}>
      {d ? <>
        {d.label ? <Txt t="body">{d.label}, {rs(d.price)}</Txt> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}><Txt t="body" style={{ flex: 1 }}>How many</Txt><Stepper value={d.qty} min={1} max={99} label={d.name} onChange={(qty) => setD({ ...d, qty })} /></View>
        {options.length ? <><Txt t="small" c="soft" style={{ fontWeight: '600', marginBottom: -S.sm }}>Extras</Txt><Chips many options={options.map((o) => [o.id, `${o.name}${Number(o.price) ? ` + ${rs(o.price)}` : ''}`])} value={d.extras.map((x) => x.id)} onChange={(ids) => setD({ ...d, extras: options.filter((o) => ids.includes(o.id)).map((o) => ({ id: o.id, name: o.name, price: Number(o.price) || 0 })) })} /></> : null}
        <Field label="Note for the kitchen" value={d.note} onChangeText={(note) => setD({ ...d, note })} maxLength={80} placeholder="Less ice, no onion" testID="line-note" />
        <Btn kind="bad" small icon={I.Trash2} title="Take it off the order" onPress={onRemove} style={{ alignSelf: 'flex-start' }} testID="line-remove" />
      </> : null}
    </Sheet>
  );
}
