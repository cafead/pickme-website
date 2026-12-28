// The day's money as a picture: where it came from (left), where it should be now (right). The thicker the ribbon, the more
// money. Gold is cash and passes through the drawer; blue is online and goes straight to the bank.
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { S, useC } from '../../core/theme';
import { plural, time } from '../../core/format';
import { Txt } from '../../ui';
import { NUM, apart, exact, over, spentOf, startName } from './data';

// The parts of the picture, from the server's own figures. s: the drawer (open or closed), or null when nobody opened it.
export function partsOf(s, online, isToday) {
  const cashIn = []; const cashOut = []; const net = [];
  if (s) {
    cashIn.push({ name: startName(s), note: `counted ${time(s.openedAt)}`, value: s.float });
    cashIn.push({ name: 'Cash from guests', note: 'bills paid in cash', value: s.sales });
    if (s.drivers) cashIn.push({ name: 'From the rider', note: 'cash from deliveries', value: s.drivers });
    if (s.expected < 0) cashIn.push({ name: 'Not written down', note: 'more went out than came in', value: -s.expected, tone: 'bad' });
    if (spentOf(s)) cashOut.push({ name: 'Spent for the cafe', note: 'expenses in cash', value: spentOf(s) });
    if (s.given) cashOut.push({ name: 'Given back', note: 'to customers', value: s.given });
    if (s.deposit) cashOut.push({ name: 'Community bank', note: 'given to the collector', value: s.deposit });
    if (s.handed) cashOut.push({ name: 'With you', note: 'handed over', value: s.handed });
    const end = s.closedAt ? { note: apart(s.diff) ? `counted: ${over(s.diff)}` : 'counted, it matches', tone: apart(s.diff) ? 'bad' : 'ok' } : { note: isToday ? 'should be there now' : 'still open, not counted', tone: isToday ? '' : 'warn' };
    cashOut.push({ name: s.closedAt ? 'Should be in the drawer' : 'In the drawer', value: Math.max(0, s.expected), strong: true, ...end });
  }
  (online || []).forEach((r) => net.push({ name: r.payment, note: plural(r.count, 'payment'), value: r.total }));
  const seen = (online || []).filter((r) => r.seen).length;
  const bank = net.length ? [{ name: 'Your bank account', note: seen === net.length ? 'seen in the bank' : seen || (online || []).some((r) => r.before) ? 'partly seen in the bank' : 'not checked yet', tone: seen === net.length ? 'ok' : '', value: net.reduce((t, r) => t + r.value, 0), strong: true }] : [];
  return { cashIn: cashIn.filter((x, i) => x.value || i === 0), cashOut, net, bank };
}
const SLOT = 64, THICK = 92, THIN = 16, BAR = 8; // online money is beside the point here, so it stays a thin line
const sum = (list) => list.reduce((t, x) => t + x.value, 0);
// One group (cash, or online): its two columns and the ribbons between them, from `top` down.
function place(left, right, scale, top, xs, hub, slot) {
  const thick = (v) => (v > 0 ? Math.max(3, v * scale) : 0);
  const col = (list) => { let y = 0; const out = list.map((x) => { const t = thick(x.value); const h = Math.max(slot, t + S.md); const n = { ...x, t, h, y }; y += h; return n; }); return [out, y]; };
  const [L, lh] = col(left); const [R, rh] = col(right);
  const height = Math.max(lh, rh);
  const put = (list, h) => list.forEach((n) => { n.top = top + (height - h) / 2 + n.y; n.mid = n.top + n.h / 2; });
  put(L, lh); put(R, rh);
  const stack = (list) => { const all = list.reduce((t, n) => t + n.t, 0); let y = top + (height - all) / 2; list.forEach((n) => { n.at = y; y += n.t; }); return all; };
  const tall = Math.max(stack(L), stack(R));
  const [a, b, c, d] = xs; // inner edges: left bars, hub left, hub right, right bars
  const ribbon = (x1, y1, x2, y2, t) => { const m = (x1 + x2) / 2; return `M${x1},${y1}C${m},${y1} ${m},${y2} ${x2},${y2}L${x2},${y2 + t}C${m},${y2 + t} ${m},${y1 + t} ${x1},${y1 + t}Z`; };
  const middle = (b + c) / 2;
  const ribbons = [...L.map((n) => ({ key: `l${n.name}`, tone: n.tone, d: ribbon(a, n.mid - n.t / 2, hub ? b : middle, n.at, n.t), t: n.t })), ...R.map((n) => ({ key: `r${n.name}`, d: ribbon(hub ? c : middle, n.at, d, n.mid - n.t / 2, n.t), t: n.t }))];
  return { L, R, height, ribbons: ribbons.filter((r) => r.t), hub: hub ? { y: top + (height - tall) / 2, h: Math.max(tall, 4) } : null };
}
function Label({ n, w, right, x }) {
  return (
    <View style={{ position: 'absolute', left: x, top: n.top, width: w, height: n.h, justifyContent: 'center', alignItems: right ? 'flex-start' : 'flex-end' }}>
      <Txt t="strong" style={NUM} numberOfLines={1} maxFontSizeMultiplier={1.2}>{exact(n.value)}</Txt>
      <Txt t="tiny" c={n.tone === 'bad' ? 'bad' : n.strong ? 'ink' : 'soft'} style={{ fontWeight: '600', textAlign: right ? 'left' : 'right' }} numberOfLines={2} maxFontSizeMultiplier={1.2}>{n.name}</Txt>
      {n.note ? <Txt t="tiny" c={n.tone || 'faint'} style={{ textAlign: right ? 'left' : 'right' }} numberOfLines={2} maxFontSizeMultiplier={1.2}>{n.note}</Txt> : null}
    </View>
  );
}
export default function Flow({ drawer, online, isToday }) {
  const C = useC();
  const [w, setW] = useState(0);
  const p = useMemo(() => partsOf(drawer, online, isToday), [drawer, online, isToday]);
  const g = useMemo(() => {
    if (!w) return null;
    const side = Math.min(190, Math.floor(w * 0.31));
    const xs = [side + S.md + BAR, w / 2 - BAR / 2, w / 2 + BAR / 2, w - side - S.md - BAR];
    const slot = side < 175 ? SLOT + S.xl : SLOT; // on a narrow page the words go on two lines
    const scale = THICK / Math.max(1, sum(p.cashIn), sum(p.net));
    const cash = p.cashIn.length ? place(p.cashIn, p.cashOut, scale, S.xl, xs, true, slot) : null;
    const from = cash ? S.xl + cash.height + S.lg : 0;
    const net = p.net.length ? place(p.net, p.bank, Math.min(scale, THIN / Math.max(1, sum(p.net))), from, xs, false, slot) : null;
    return { side, xs, cash, net, height: from + (net ? net.height : -S.lg) };
  }, [w, p]);
  const says = [...p.cashIn.map((x) => `${x.name} ${exact(x.value)}`), 'went into the drawer.', ...p.cashOut.map((x) => `${x.name} ${exact(x.value)}, ${x.note || ''}.`), ...p.net.map((x) => `${x.name} ${exact(x.value)} went to the bank.`)].join(' ');
  const draw = (one, color, soft = 1) => (one ? (
    <React.Fragment key={color}>
      {one.ribbons.map((r) => <Path key={r.key} d={r.d} fill={r.tone === 'bad' ? C.bad : color} fillOpacity={(C.dark ? 0.32 : 0.24) * soft} />)}
      {[...one.L.map((n) => [n, g.xs[0] - BAR]), ...one.R.map((n) => [n, g.xs[3]])].map(([n, x]) => <Rect key={`${n.name}${x}`} x={x} y={n.mid - Math.max(n.t, 3) / 2} width={BAR} height={Math.max(n.t, 3)} rx={3} fill={n.value ? (n.tone === 'bad' && n.name === 'Not written down' ? C.bad : color) : C.line} />)}
      {one.hub ? <Rect x={g.xs[1]} y={one.hub.y} width={BAR} height={one.hub.h} rx={3} fill={color} /> : null}
    </React.Fragment>) : null);
  return (
    <View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} accessible accessibilityRole="image" accessibilityLabel={says} testID="flow">
      {g ? (
        <View style={{ height: g.height }}>
          <Svg width={w} height={g.height}>{draw(g.cash, C.gold)}{draw(g.net, C.blue, 0.7)}</Svg>
          {g.cash ? <Txt t="tiny" c="goldText" center style={{ position: 'absolute', left: w / 2 - 80, width: 160, top: g.cash.hub.y - 22, fontWeight: '600' }} maxFontSizeMultiplier={1.2}>The drawer</Txt> : null}
          {[g.cash, g.net].filter(Boolean).map((one, i) => <React.Fragment key={i}>{one.L.map((n) => <Label key={n.name} n={n} w={g.side} x={0} />)}{one.R.map((n) => <Label key={n.name} n={n} w={g.side} x={w - g.side} right />)}</React.Fragment>)}
        </View>
      ) : null}
    </View>
  );
}
