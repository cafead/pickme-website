// Small pieces that several pages of this part use.
import React from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { adLabel, plural } from '../../core/format';
import { Pill, Row, Spark, Txt, Icons as I } from '../../ui';
import { day, inDays, pc, rp } from './data';

// "Up 10%": red when a price rose, green when it fell.
export function Move({ pct, style }) { return <Pill style={style} tone={pct > 0 ? 'bad' : 'ok'} icon={pct > 0 ? I.TrendingUp : I.TrendingDown} text={`${pct > 0 ? 'Up' : 'Down'} ${pc(pct)}`} />; }
// The small line beside a price: from its lowest to its highest, so a rise can be seen (the kit's Spark starts at zero).
export function Trend({ prices, w }) { const lo = Math.min(...prices); return <Spark values={prices.map((p) => p - lo)} w={w} />; }
export const moveText = (m) => `${rp(m.was)} before, on ${day(m.date)} (${adLabel(m.date)})${m.same ? '' : `, from ${m.supplier}`}`;

export function Owed({ b }) { return b.left > 0 ? <Pill tone={b.late ? 'bad' : 'warn'} icon={I.Clock} text={b.left < b.total ? `${rp(b.left)} to pay` : b.late ? 'Late' : 'Not paid'} /> : null; }
// One bill in a list. `by`: what stands first, the supplier (default) or the day (on a supplier's own page).
export function BillRow({ b, onPress, last, by = 'supplier' }) {
  const what = b.status === 'draft' ? b.reading ? 'Claude is reading it' : b.fault ? 'Could not be read' : 'Waiting for your check' : '';
  const sub = [by === 'supplier' && b.date ? `${day(b.date)}` : '', b.status === 'draft' ? what : b.no, b.billNo ? `bill ${b.billNo}` : '', b.found && b.found.length ? b.found.join(', ') : ''].filter(Boolean).join(' · ');
  return (
    <Row icon={b.status === 'draft' ? I.ScanLine : I.Receipt} tone={b.status === 'draft' ? 'warn' : b.late ? 'bad' : undefined} title={by === 'supplier' ? b.supplier || 'New bill' : day(b.date)} sub={sub} last={last} onPress={onPress} testID={`bill-${b.id}`}
      right={<View style={{ alignItems: 'flex-end', gap: S.xs }}>{b.total ? <Txt t="strong" style={{ fontVariant: ['tabular-nums'] }}>{rp(b.total)}</Txt> : null}<View style={{ flexDirection: 'row', gap: S.xs }}>{b.stuck ? <Pill tone="bad" text="Not finished" /> : null}{b.ups ? <Pill tone="bad" icon={I.TrendingUp} text={`${plural(b.ups, 'price')} up`} /> : null}<Owed b={b} /></View></View>} />
  );
}
export const dueText = (b) => (b.due ? `${b.late ? 'Should have been paid' : 'To pay'} ${inDays(b.due)} (${day(b.due)})` : 'No day set for paying');
