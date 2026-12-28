// A photo of the website: choose, take, move it inside its frame, zoom, or take it off.
import React, { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { R, S, useC } from '../../core/theme';
import { act, Btn, Field, Toggle, Txt, Icons as I } from '../../ui';
import { edit } from './draft';
import Framed, { NORMAL } from './Framed';
import Slide from './Slide';
import { onePhoto } from './photos';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// The place inside the frame is kept for each photo (its address), so the same photo sits the same everywhere on the website.
export function Crop({ uri, crop, ratio, arch }) {
  const C = useC();
  const k = { ...NORMAL, ...crop };
  const live = useRef({}); live.current = { k, uri };
  const box = useRef({ w: 1, h: 1 });
  const start = useRef(k);
  const put = (x) => edit(['crops', live.current.uri], { ...live.current.k, ...x });
  const gesture = useMemo(() => {
    const pan = Gesture.Pan().runOnJS(true).minDistance(2).onStart(() => { start.current = live.current.k; }).onUpdate((e) => { const s = start.current; put({ x: Math.round(clamp(s.x - ((e.translationX / box.current.w) * 100) / s.z, 0, 100)), y: Math.round(clamp(s.y - ((e.translationY / box.current.h) * 100) / s.z, 0, 100)) }); });
    const pinch = Gesture.Pinch().runOnJS(true).onStart(() => { start.current = live.current.k; }).onUpdate((e) => put({ z: Number(clamp(start.current.z * e.scale, 0.3, 4).toFixed(2)) }));
    return Gesture.Simultaneous(pan, pinch);
  }, []);
  const side = (v, less, more) => (v === 50 ? 'Middle' : v < 50 ? `${50 - v} ${less}` : `${v - 50} ${more}`);
  return (
    <View style={{ gap: S.sm }}>
      <GestureDetector gesture={gesture}><View accessibilityLabel="Drag the photo to move it, pinch to zoom" style={{ borderWidth: 2, borderColor: C.gold, borderRadius: R.md, borderTopLeftRadius: arch ? R.pill : R.md, borderTopRightRadius: arch ? R.pill : R.md }}><Framed uri={uri} crop={k} ratio={ratio} arch={arch} onLayout={(w, h) => { box.current = { w, h }; }} /></View></GestureDetector>
      <Txt t="small" c="faint">Drag the photo to move it. Pinch, or slide below, to zoom.</Txt>
      <Named name="Zoom" value={`${Math.round(k.z * 100)}%`}><Slide label="Zoom" value={k.z} min={0.3} max={4} step={0.05} say={(v) => `${Math.round(v * 100)}%`} onChange={(z) => put({ z })} /></Named>
      <Named name="Left and right" value={side(k.x, 'to the right', 'to the left')}><Slide label="Left and right" flip value={k.x} onChange={(x) => put({ x })} /></Named>
      <Named name="Up and down" value={side(k.y, 'down', 'up')}><Slide label="Up and down" flip value={k.y} onChange={(y) => put({ y })} /></Named>
      <Toggle title="Show the whole photo" note="Nothing is cut off. The empty part of the frame is filled softly." value={k.fit === 'contain'} onChange={(v) => put({ fit: v ? 'contain' : 'cover' })} last />
      <Btn small title="Back to the middle" onPress={() => edit(['crops', uri], undefined)} style={{ alignSelf: 'flex-start' }} />
    </View>
  );
}
export const Named = ({ name, value, children }) => <View><View style={{ flexDirection: 'row' }}><Txt t="small" c="soft" style={{ flex: 1, fontWeight: '600' }}>{name}</Txt><Txt t="small" c="soft" style={{ fontVariant: ['tabular-nums'] }}>{value}</Txt></View>{children}</View>;

export default function Photo({ label, hint, value, onChange, crops, ratio = 1.5, keep, max, arch }) {
  const [open, setOpen] = useState('');
  const pickOne = (camera) => act(async () => { const url = await onePhoto({ camera, keep, max }); if (url) onChange(url); });
  const crop = (crops || {})[value];
  return (
    <View style={{ gap: S.sm }}>
      <Txt t="small" c="soft" style={{ fontWeight: '600' }}>{label}</Txt>
      {open === 'crop' && value ? <Crop uri={value} crop={crop} ratio={ratio} arch={arch} /> : value ? <View style={{ maxWidth: keep || arch ? 200 : Math.min(420, 260 * ratio) }}><Framed plain={keep} uri={value} crop={keep ? { fit: 'contain' } : crop} ratio={ratio} arch={arch} /></View> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <Btn small icon={I.Image} title={value ? 'Change the photo' : 'Choose a photo'} onPress={() => pickOne(false)} label={`${value ? 'Change' : 'Choose'}: ${label}`} />
        {keep ? null : <Btn small icon={I.Camera} title="Take a photo" onPress={() => pickOne(true)} />}
        {value && !keep ? <Btn small icon={I.Move} title={open === 'crop' ? 'Done moving' : 'Move and zoom'} onPress={() => setOpen(open === 'crop' ? '' : 'crop')} /> : null}
        <Btn small icon={I.Link} title={open === 'link' ? 'Hide the link' : 'Use a link'} onPress={() => setOpen(open === 'link' ? '' : 'link')} />
        {value ? <Btn small kind="bad" icon={I.X} title="Take it off" onPress={() => { onChange(''); setOpen(''); }} /> : null}
      </View>
      {open === 'link' ? <Field label="Link of the photo" value={value} onChangeText={(v) => onChange(v.trim())} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://" hint="From another website, or an address that starts with /uploads/" /> : null}
      {hint ? <Txt t="small" c="faint">{hint}</Txt> : null}
    </View>
  );
}
