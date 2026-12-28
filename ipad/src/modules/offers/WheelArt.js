// The wheel with slices as wide as the real chances.
import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';
import { useC } from '../../core/theme';

export default function WheelArt({ odds, size = 132, off }) {
  const C = useC(); const r = size / 2; const R = r - 6;
  const color = { 50: C.gold, 10: C.gold, 5: C.goldSoft, 0: C.sunk };
  // Many thin slices read as a wheel: each prize is dealt out around it in tens, its width still its true share.
  const slices = []; const turns = 5;
  for (let t = 0; t < turns; t += 1) odds.forEach((o) => { if (o.percent !== 50) slices.push([o.percent, o.chances / turns]); else if (t === 0) slices.push([50, o.chances]); });
  let a = -Math.PI / 2; const p = (x) => `${r + Math.cos(x) * R},${r + Math.sin(x) * R}`;
  return (
    <Svg width={size} height={size} opacity={off ? 0.4 : 1} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Circle cx={r} cy={r} r={r - 2} fill="none" stroke={C.gold} strokeWidth={3} />
      {slices.map(([percent, share], i) => { const from = a; a += (share / 100) * 2 * Math.PI; return <Path key={i} d={`M${r},${r}L${p(from)}A${R},${R} 0 ${a - from > Math.PI ? 1 : 0} 1 ${p(a)}Z`} fill={color[percent]} fillOpacity={percent === 10 ? 0.45 : 1} stroke={C.line} strokeWidth={1} />; })}
      <Circle cx={r} cy={r} r={size * 0.11} fill={C.card} stroke={C.gold} strokeWidth={3} />
    </Svg>
  );
}
