// Small pieces both this part and "Offers and wheel" use.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { S, T, useC } from '../../core/theme';
import { call, whatsapp } from '../../core/out';
import { act, Btn, Card, Count, Icons as I, IconBtn, Pic, Row, toast, Txt } from '../../ui';
import { useNames } from '../team/data';
import { byWhom, initials, signed, whatOf, when } from './data';

// A toast belongs to the panel in front and goes away with it. After a panel closes, this says it on the page instead.
export const tell = (text) => setTimeout(() => toast(text), 500);

// Their photo, or the first letters of the name, or a person.
export function Face({ c, size = 44 }) {
  const C = useC();
  const letters = initials(c);
  if ((c && c.photo) || !letters) return <Pic uri={c && c.photo} size={size} round icon={c && c.guest ? I.Phone : I.User} />;
  return <View accessible={false} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.goldSoft, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.goldText, fontWeight: '600', fontSize: Math.round(size * 0.36) }} allowFontScaling={false}>{letters}</Text></View>;
}
export const Reach = ({ phone, text, small }) => (small ? (
  <View style={{ flexDirection: 'row' }}><IconBtn icon={I.MessageCircle} label="Write on WhatsApp" onPress={() => act(() => whatsapp(phone, text))} /><IconBtn icon={I.Phone} label="Call" onPress={() => act(() => call(phone))} /></View>
) : <><Btn icon={I.MessageCircle} title="WhatsApp" onPress={() => act(() => whatsapp(phone, text))} /><Btn icon={I.Phone} title="Call" onPress={() => act(() => call(phone))} /></>);

// Figures side by side: small label, big figure, small caption. items: [{ label, value, format, sub }]
export function Figures({ items, min = 130 }) {
  const C = useC();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.lg }}>
      {items.filter(Boolean).map((f) => (
        <View key={f.label} accessible style={{ flexGrow: 1, flexBasis: min, gap: S.xxs }}>
          <Txt t="small" c="soft">{f.label}</Txt>
          {typeof f.value === 'number' ? <Count value={f.value} format={f.format || ((n) => n.toLocaleString('en-IN'))} style={[T.figure, { color: C.ink }]} /> : <Txt t="figure">{f.value}</Txt>}
          {f.sub ? <Txt t="tiny" c="faint">{f.sub}</Txt> : null}
        </View>))}
    </View>
  );
}
// A long list in steps, so the page opens quickly.
export function More({ list, step = 25, children, what = 'more' }) {
  const [n, setN] = useState(step);
  return <View>{list.slice(0, n).map((x, i) => children(x, i, i === Math.min(n, list.length) - 1))}{list.length > n ? <Btn kind="quiet" title={`Show ${Math.min(step, list.length - n)} ${what}`} onPress={() => setN(n + step)} style={{ alignSelf: 'flex-start', marginTop: S.xs }} /> : null}</View>;
}
// Changes of points, newest first. `who(line)` names the person when the list is about everybody.
export function Ledger({ list, who, onPick, step }) {
  const names = useNames();
  return (
    <More list={list} step={step} what="older changes">{(l, i, last) => {
      const name = who ? who(l) : ''; const what = whatOf(l);
      return <Row key={l.id || i} last={last} title={name || what} sub={[name && what, l.order, l.kind === 'birthday' || l.kind === 'cashback' ? '' : l.note, when(l.at), byWhom(l.by, names)].filter(Boolean).join(', ')} right={<Txt t="strong" c={l.amount > 0 ? 'ok' : 'ink'} style={{ fontVariant: ['tabular-nums'] }}>{signed(l.amount)}</Txt>} onPress={onPick ? () => onPick(l) : undefined} />;
    }}</More>
  );
}
// The rules as they are, with the door to the place where they are changed.
export function Rules({ title, lines, onDoor, door = 'Change' }) {
  const C = useC();
  return (
    <Card style={{ gap: S.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt t="head" style={{ flex: 1 }} accessibilityRole="header">{title}</Txt><Btn kind="quiet" small title={door} onPress={onDoor} /></View>
      {lines.filter(Boolean).map((t) => <View key={t} style={{ flexDirection: 'row', gap: S.sm }}><I.Check size={16} color={C.goldText} style={{ marginTop: S.xxs }} /><Txt t="small" c="soft" style={{ flex: 1 }}>{t}</Txt></View>)}
    </Card>
  );
}
