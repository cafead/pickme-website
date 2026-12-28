// Widths and heights of the website's photos and boxes on computers. Nothing set = the website's own size.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S, useC } from '../../core/theme';
import { ask, Btn, Press, Txt, Icons as I } from '../../ui';
import { edit, editAll } from './draft';
import { setAt } from './path';
import { Named } from './Photo';
import Slide from './Slide';

// [key, name, width (from, to, normal), height (from, to, normal)] : the parts of app.js SIZES
export const PARTS = [
  ['logo', 'Logo', [24, 140, 46]], ['heroPhoto', 'Top photo', [300, 1600, 1100], [300, 1100, 760]], ['heroCard', 'Floating card', [200, 640, 340]], ['arch', 'Speciality photos', [160, 600, 300], [160, 700, 400]],
  ['slides', 'Event slideshow', null, [260, 900, 440]], ['menuPhoto', 'Menu photos (round)', [70, 260, 132]], ['menuCard', 'Menu cards', [180, 560, 270]], ['menuCardPhoto', 'Menu card photos', null, [120, 520, 220]],
  ['cakePhoto', 'Cake section photo', [240, 900, 560], [240, 900, 560]], ['bookingPhoto', 'Booking section photo', [240, 900, 560], [240, 900, 520]], ['storyPhoto', 'Our story photo', [240, 1200, 600], [240, 900, 520]],
  ['gallery', 'Gallery photos', [160, 800, 330], [160, 800, 420]], ['reviewCard', 'Review cards', [180, 560, 260]], ['map', 'Map', [200, 1200, 560], [120, 700, 240]],
];
// The map starts with a height of its own, which is its normal one.
const own = (key, s) => ({ w: s && s.w, h: s && s.h && !(key === 'map' && s.h === 240) ? s.h : undefined });
export const changedSizes = (sizes) => PARTS.filter(([key]) => { const s = own(key, (sizes || {})[key]); return s.w || s.h; }).length;
export default function Sizes({ c }) {
  const C = useC();
  const [open, setOpen] = useState('');
  const sizes = c.sizes || {};
  const crops = Object.keys(c.crops || {}).length;
  const said = (s) => [s.w && `${s.w} px wide`, s.h && `${s.h} px tall`].filter(Boolean).join(', ') || 'Normal';
  const line = (key, axis, name, r) => {
    if (!r) return null;
    const v = own(key, sizes[key])[axis];
    return <Named name={name} value={v ? `${v} px` : 'Normal'}><Slide label={name} value={v || r[2]} min={r[0]} max={r[1]} step={2} say={(x) => `${x} px`} onChange={(x) => edit(`sizes.${key}.${axis}`, x)} /></Named>;
  };
  return (
    <View style={{ gap: S.md }}>
      {PARTS.map(([key, name, w, h]) => {
        const s = own(key, sizes[key]); const on = open === key;
        return (
          <View key={key}>
            <Press still label={`${name}: ${said(s)}`} state={{ expanded: on }} onPress={() => setOpen(on ? '' : key)} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 44 }}><Txt style={{ flex: 1 }}>{name}</Txt><Txt t="small" c={s.w || s.h ? 'goldText' : 'faint'}>{said(s)}</Txt>{on ? <I.ChevronUp size={18} color={C.faint} /> : <I.ChevronDown size={18} color={C.faint} />}</Press>
            {on ? <View style={{ gap: S.sm, paddingBottom: S.md, maxWidth: 460 }}>{line(key, 'w', 'Width', w)}{line(key, 'h', 'Height', h)}{s.w || s.h ? <Btn small title="Back to normal" onPress={() => editAll((x) => setAt(x, `sizes.${key}`, undefined))} style={{ alignSelf: 'flex-start' }} /> : null}</View> : null}
          </View>
        );
      })}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <Btn small title="Every size back to normal" disabled={!changedSizes(sizes)} onPress={async () => { if (await ask('Put every size back to normal?', '', 'Put back')) edit('sizes', {}); }} />
        <Btn small title={`Every photo back in the middle${crops ? ` (${crops})` : ''}`} disabled={!crops} onPress={async () => { if (await ask('Put every photo back in the middle of its frame?', `${crops} ${crops === 1 ? 'photo was' : 'photos were'} moved or zoomed.`, 'Put back')) edit('crops', {}); }} />
      </View>
    </View>
  );
}
