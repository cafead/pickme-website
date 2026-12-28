// Moving a photo in its frame and zooming with two fingers. It changes the site's own numbers (SitePhoto.js), so what she sees here
// is what the website and the app show. The small frames show the same photo in the shapes it is used in.
import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { S, R, useC } from '../../core/theme';
import { tick } from '../../core/haptic';
import { Btn, Columns, Empty, IconBtn, Section, Seg, Toggle, Txt, Icons as I } from '../../ui';
import SitePhoto, { cropOf, ZMAX, ZMIN } from './SitePhoto';
import { edit } from './draft';
import { Page } from './Page';

const SHAPES = [['round', 'Round', 1], ['wide', 'Wide', 1.6], ['tall', 'Tall', 0.8]];
const inside = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// How far the photo travels on the screen when its x (or y) goes from 0 to 100. box = the frame, len = the photo inside it at zoom 1.
const reach = (box, len, z) => { const r = box - z * len; return Math.abs(r) > box * 0.06 ? r : z < 1 ? box * (1 - z) : 0; };

export default function Photo({ params, back }) { return <Page title="Position and zoom" note={params.name} back={back}>{(c) => (params.url ? <Tool c={c} url={params.url} first={params.shape || 'round'} /> : <Empty icon={I.Image} title="No photo to move" action="Go back" onAction={back} />)}</Page>; }

function Tool({ c, url, first }) {
  const C = useC();
  const [shape, setShape] = useState(first); const [size, setSize] = useState(null); const [w, setW] = useState(0); const [hand, setHand] = useState(null);
  const saved = cropOf(c.crops, url);
  const k = hand || saved;
  const ratio = SHAPES.find((s) => s[0] === shape)[2];
  const box = { w, h: w / ratio };
  const from = useRef(null); const last = useRef(null); const busy = useRef({}); // which of the two gestures is going on
  const put = (n) => { const r = { x: Math.round(inside(n.x, 0, 100)), y: Math.round(inside(n.y, 0, 100)), z: Math.round(inside(n.z, ZMIN, ZMAX) * 100) / 100, fit: n.fit }; edit((d) => { d.crops[url] = r; }, `crop:${url}`); };
  const begin = (g) => { busy.current[g] = true; from.current = from.current || { ...k, dx: 0, dy: 0, s: 1 }; };
  const show = () => {
    const f = from.current; const z = inside(f.z * f.s, ZMIN, ZMAX);
    const pw = size ? size.width : 1; const ph = size ? size.height : 1;
    const s = k.fit === 'contain' ? Math.min(box.w / pw, box.h / ph) : Math.max(box.w / pw, box.h / ph);
    const rx = reach(box.w, pw * s, z); const ry = reach(box.h, ph * s, z);
    const n = { x: rx ? inside(f.x + (f.dx / rx) * 100, 0, 100) : f.x, y: ry ? inside(f.y + (f.dy / ry) * 100, 0, 100) : f.y, z, fit: k.fit };
    last.current = n; setHand(n);
  };
  // Both gestures report their end, also the one that never began: the photo is let go when the last one that did begin is over.
  const end = (g) => { if (!busy.current[g]) return; delete busy.current[g]; if (Object.keys(busy.current).length) return; if (last.current) put(last.current); from.current = null; last.current = null; setHand(null); };
  const pan = Gesture.Pan().runOnJS(true).minDistance(2).averageTouches(true).onStart(() => begin('pan')).onUpdate((e) => { if (from.current) { from.current.dx = e.translationX; from.current.dy = e.translationY; show(); } }).onFinalize(() => end('pan'));
  const pinch = Gesture.Pinch().runOnJS(true).onStart(() => begin('pinch')).onUpdate((e) => { if (from.current) { from.current.s = e.scale; show(); } }).onFinalize(() => end('pinch'));
  const zoom = (n) => { tick(); put({ ...k, z: Math.round((k.z + n) * 20) / 20 }); };
  const nudge = (x, y) => { tick(); put({ ...k, x: k.x + x, y: k.y + y }); };
  const changed = Boolean((c.crops || {})[url]);
  return (
    <Columns share={1.5} at={640} left={(
      <Section title="Drag the photo, pinch to zoom" right={<Seg small options={SHAPES.map(([id, n]) => [id, n])} value={shape} onChange={setShape} />}>
        <View style={{ alignItems: 'center' }}>
          <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ width: '100%', maxWidth: shape === 'tall' ? 400 : shape === 'round' ? 460 : 620 }}>
            <GestureDetector gesture={Gesture.Simultaneous(pan, pinch)}>
              <View testID="crop" accessible accessibilityLabel={`The photo at ${Math.round(k.z * 100)} percent`} style={{ width: '100%', height: box.h || 300, borderRadius: shape === 'round' ? 999 : R.lg, overflow: 'hidden', cursor: 'grab', touchAction: 'none' }}><View pointerEvents="none" style={{ flex: 1 }}><SitePhoto uri={url} crop={k} onSize={setSize} w={1280} style={{ flex: 1 }} /></View></View>
            </GestureDetector>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: S.xs }}>
          <IconBtn icon={I.Minus} label="Zoom out" disabled={k.z <= ZMIN} onPress={() => zoom(-0.05)} testID="zoom-out" />
          <Txt t="strong" center style={{ minWidth: 58, fontVariant: ['tabular-nums'] }} testID="zoom">{Math.round(k.z * 100)}%</Txt>
          <IconBtn icon={I.Plus} label="Zoom in" disabled={k.z >= ZMAX} onPress={() => zoom(0.05)} testID="zoom-in" />
          <View style={{ width: 1, height: 24, backgroundColor: C.line, marginHorizontal: S.sm }} />
          <IconBtn icon={I.ChevronLeft} label="Move the photo left" onPress={() => nudge(5, 0)} testID="left" />
          <IconBtn icon={I.ChevronUp} label="Move the photo up" onPress={() => nudge(0, 5)} />
          <IconBtn icon={I.ChevronDown} label="Move the photo down" onPress={() => nudge(0, -5)} />
          <IconBtn icon={I.ChevronRight} label="Move the photo right" onPress={() => nudge(-5, 0)} />
        </View>
      </Section>)} right={(
      <Section title="In every shape" note="Where this photo is used, it moves together">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md, alignItems: 'flex-end' }}>
          {[['Menu', 90, 90, 45], ['Tall card', 144, 90, 12], ['Gallery, cakes', 88, 110, 12]].map(([n, a, b, r]) => <View key={n} style={{ gap: S.xs }}><SitePhoto uri={url} crop={k} w={320} style={{ width: a, height: b, borderRadius: r }} /><Txt t="tiny" c="faint" center>{n}</Txt></View>)}
        </View>
        <Toggle title="Show the whole photo" note="Nothing is cut off; the empty part is a soft copy of the photo" value={k.fit === 'contain'} onChange={(v) => put({ ...k, fit: v ? 'contain' : 'cover' })} last />
        <Btn icon={I.RefreshCw} title="Back to the middle" disabled={!changed} onPress={() => edit((d) => { delete d.crops[url]; })} style={{ alignSelf: 'flex-start' }} testID="crop-reset" />
      </Section>)} />
  );
}
