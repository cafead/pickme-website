// The day's movements, one under the other. A press opens the one.
import React from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { adLabel, dayOf, time } from '../../core/format';
import { Pill, Row, Txt } from '../../ui';
import I from './icons';
import { NUM, signed } from './data';

const TONE = { exp: 'gold', dep: 'blue', hand: 'ok', back: 'warn', count: 'gold' };
// A count made after midnight stands with the day of its drawer, so it says its own day.
const whenOf = (m) => (m.day && m.day !== dayOf(m.at) ? `${time(m.at)}, ${adLabel(dayOf(m.at))}` : time(m.at));
const CHEVRON = 30; // rows that do not open keep their amount in line with the others
export function MoveRow({ m, onOpen, last }) {
  return (
    <Row icon={I[m.icon]} tone={TONE[m.kind]} title={m.title} sub={[whenOf(m), m.sub].filter(Boolean).join(', ')} last={last} onPress={m.row ? () => onOpen(m) : undefined} testID={`move-${m.kind}`}
      style={m.off ? { opacity: 0.6 } : null}
      right={<View style={{ alignItems: 'flex-end', gap: S.xxs, marginRight: m.row ? 0 : CHEVRON }}><Txt t="strong" style={[NUM, m.off && { textDecorationLine: 'line-through' }]}>{signed(m)}</Txt>{m.tag ? <Pill text={m.tag[0]} tone={m.tag[1]} style={{ alignSelf: 'flex-end' }} /> : null}</View>} />
  );
}
export default function Moves({ list, onOpen }) { return <View>{list.map((m, i) => <MoveRow key={m.key} m={m} onOpen={onOpen} last={i === list.length - 1} />)}</View>; }
