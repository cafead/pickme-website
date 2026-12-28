// Sizes and prices of one item. One price needs no size name; two or more do, because orders and bills go by the name.
import React, { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { S, useC } from '../../core/theme';
import { Btn, Press, Section, Txt, Icons as I } from '../../ui';
import Sort from './Sort';
import { Cell, RemoveBtn } from './parts';
import { move } from './items';

// onRename(from, to, key): a size got a new name, told when she leaves its box.
export default function Sizes({ prices, onChange, onRename }) {
  const was = useRef('');
  const C = useC();
  const put = (i, x, key) => onChange(prices.map((p, n) => (n === i ? { ...p, ...x } : p)), key && `${key}${i}`);
  const names = prices.map((p) => String(p.label || '').trim().toLowerCase());
  const twice = names.some((n, i) => names.indexOf(n) !== i);
  const free = prices.some((p) => !(Number(p.price) > 0));
  return (
    <Section title="Sizes and prices" note={prices.length > 1 ? undefined : 'Leave the size empty when there is one price'} gap={S.sm}>
      <Sort data={prices} keyOf={(p, i) => `s${i}`} labelOf={(p) => p.label || 'this size'} onMove={(a, b) => { const l = [...prices]; move(l, a, b); onChange(l); }} render={(p, grip, i) => (
        <View style={[{ gap: S.sm, paddingVertical: S.sm, backgroundColor: C.card }, i < prices.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
            {grip ? <View style={{ marginLeft: -S.md, marginRight: -S.sm }}>{grip}</View> : null}
            <Cell label={`Size ${i + 1}, name`} value={p.label || ''} onChange={(label) => put(i, { label }, 'label')} placeholder="Size" onFocus={() => { was.current = p.label || ''; }} onBlur={() => onRename && onRename(was.current, p.label || '', `label${i}`)} style={{ flex: 1 }} testID={`size-${i}`} />
            <Txt t="small" c="soft">Rs</Txt>
            <Cell number label={`Size ${i + 1}, price in rupees`} value={p.price} onChange={(price) => put(i, { price }, 'price')} style={{ width: 96 }} testID={`price-${i}`} />
            {prices.length > 1 ? <RemoveBtn label={`Take off ${p.label || 'this size'}`} onPress={() => onChange(prices.filter((_, n) => n !== i))} testID={`size-remove-${i}`} /> : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingLeft: grip ? S.xxl : 0 }}>
            <Cell label={`Size ${i + 1}, small note`} value={p.note || ''} onChange={(note) => put(i, { note }, 'note')} placeholder="Small note (optional)" style={{ flex: 1 }} testID={`size-note-${i}`} />
            <Press still role="checkbox" state={{ checked: Boolean(p.whole) }} label="Whole cake, ordered ahead" onPress={() => put(i, { whole: !p.whole })} testID={`whole-${i}`} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: S.sm }}>{p.whole ? <I.CircleCheck size={20} color={C.goldText} /> : <I.Circle size={20} color={C.faint} />}<Txt t="small" c={p.whole ? 'ink' : 'soft'}>Whole cake</Txt></Press>
          </View>
        </View>)} />
      {twice ? <Txt t="small" c="bad">{prices.length > 1 && names.includes('') ? 'With more than one price, give each size a name.' : 'Two sizes have the same name. Orders would use the price of the first one.'}</Txt> : free ? <Txt t="small" c="warn">A size without a price is not shown to customers.</Txt> : null}
      <Btn kind="quiet" icon={I.Plus} title="Add a size" onPress={() => onChange([...prices, { label: '', price: 0 }])} style={{ alignSelf: 'flex-start' }} testID="add-size" />
    </Section>
  );
}
