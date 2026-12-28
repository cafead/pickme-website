// The reel under the picture: play, the shots in order with the change between them, when each item shows, and the music.
// One ruler for all of it: the finger on the ruler moves the play line.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { R, S, useC } from '../../core/theme';
import { Btn, IconBtn, Press, Txt, Icons as I } from '../../ui';
import { Thumb } from './Thumb';
import { tap, useLink } from './link';

const sec = (n) => `${(Math.round(n * 10) / 10).toFixed(1)} s`;
const NAME = 92; // the names at the left of the bars

function PlayLine({ k, height }) {
  const C = useC();
  const { t } = useLink('time');
  return <View pointerEvents="none" style={{ position: 'absolute', left: NAME + t * k - 1, top: 0, width: 2, height, backgroundColor: C.bad }}><View style={{ position: 'absolute', left: -5, top: 0, width: 12, height: 12, borderRadius: 6, backgroundColor: C.bad }} /></View>;
}
function Clock({ len }) { const { t } = useLink('time'); return <Txt t="small" c="soft" style={{ fontVariant: ['tabular-nums'], minWidth: 108 }}>{sec(Math.min(t, len))} of {sec(len)}</Txt>; }

// One item's bar: slide it to move it in time, slide an end to make it longer or shorter.
function Bar({ l, len, k, on }) {
  const C = useC();
  const drag = (edge) => Gesture.Pan().runOnJS(true).minDistance(3).onStart(() => tap('bar', l.id, edge, 'start', 0)).onUpdate((e) => { setOff({ edge, d: e.translationX / k }); tap('bar', l.id, edge, 'move', e.translationX / k); }).onFinalize((e, ok) => { if (ok) tap('bar', l.id, edge, 'end', 0); setOff(null); });
  const [off, setOff] = useState(null);
  const a0 = l.a || 0, b0 = l.b == null ? len : l.b;
  let a = a0, b = b0;
  if (off) { if (off.edge !== 'r') a = Math.max(0, Math.min(b0 - 0.3, a0 + off.d)); if (off.edge === 'r') b = Math.min(len, Math.max(a0 + 0.3, b0 + off.d)); if (!off.edge && b0 < len) b = Math.min(len, b0 + (a - a0)); }
  const w = Math.max(28, (b - a) * k);
  const end = (edge) => <GestureDetector gesture={drag(edge)}><View accessibilityLabel={`${l.name}, ${edge === 'l' ? 'start' : 'end'}`} style={{ position: 'absolute', [edge === 'l' ? 'left' : 'right']: -6, top: -6, width: 26, height: 40, justifyContent: 'center', alignItems: 'center' }}><View style={{ width: 4, height: 14, borderRadius: 2, backgroundColor: on ? C.onGold : C.faint }} /></View></GestureDetector>;
  return (
    <View style={{ flexDirection: 'row', height: 32, alignItems: 'center' }}>
      <Press still onPress={() => tap('select', l.id)} label={`Choose ${l.name}`} style={{ width: NAME, height: 32, justifyContent: 'center', paddingRight: S.sm }}><Txt t="tiny" c={on ? 'goldText' : 'soft'} numberOfLines={1} style={{ fontWeight: on ? '700' : '500' }}>{l.name}</Txt></Press>
      <View style={{ width: len * k }}>
        <View style={{ marginLeft: a * k, width: w, height: 28 }}>
          <GestureDetector gesture={drag('')}><View testID={`bar-${l.id}`} style={{ flex: 1, borderRadius: R.sm, backgroundColor: on ? C.goldFill : C.goldSoft, opacity: l.hidden ? 0.4 : 1, justifyContent: 'center', paddingHorizontal: 18 }}><Txt t="tiny" c={on ? 'onGold' : 'goldText'} numberOfLines={1}>{a <= 0.01 && b >= len - 0.05 ? 'The whole time' : `${sec(a)} to ${sec(b)}`}{l.tied ? ', this shot' : ''}</Txt></View></GestureDetector>
          {end('l')}{end('r')}
        </View>
      </View>
    </View>
  );
}
function Clip({ c, i, k, on, onJoin, onMove }) {
  const C = useC();
  const w = Math.max(46, (c.e - c.s) * k);
  const [dx, setDx] = useState(0);
  const now = useRef(null), held = useRef(false);
  now.current = { i, onMove };
  // Hold, then slide: the shot goes to another place in the reel. Made once, so drawing again while it slides cannot
  // break the slide off.
  const gesture = useMemo(() => {
    const drag = Gesture.Pan().runOnJS(true).activateAfterLongPress(280).onStart(() => { held.current = true; }).onUpdate((e) => setDx(e.translationX)).onFinalize((e) => { if (held.current) now.current.onMove(now.current.i, e.translationX); held.current = false; setDx(0); });
    return Gesture.Exclusive(drag, Gesture.Tap().runOnJS(true).onEnd(() => tap('clip', now.current.i)));
  }, []);
  return (
    <View style={{ width: w, zIndex: dx ? 5 : 1, transform: [{ translateX: dx }] }}>
      <GestureDetector gesture={gesture}>
        <View><View accessible accessibilityRole="button" accessibilityLabel={`${c.name}, ${sec(c.e - c.s)}. Hold to move it`} accessibilityState={{ selected: on }} accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => tap('clip', i)} testID={`clip-${i}`} style={{ height: 56, marginRight: 2, borderRadius: R.sm, borderWidth: 2, borderColor: on ? C.gold : 'transparent', overflow: 'hidden', backgroundColor: c.color || C.sunk, opacity: dx ? 0.8 : 1 }}>
          {c.type === 'color' ? null : <Thumb uri={c.pic} icon={c.type === 'video' ? I.Video : I.Image} style={{ flex: 1, borderRadius: 0 }} />}
          <View style={{ position: 'absolute', left: 3, bottom: 3, right: 3, flexDirection: 'row' }}><View style={{ backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 5, paddingHorizontal: 5 }}><Txt t="tiny" c="#FFFFFF" numberOfLines={1}>{sec(c.e - c.s)}</Txt></View></View>
        </View></View>
      </GestureDetector>
      {i > 0 && !dx ? <Press onPress={() => onJoin(i)} label={`Change into ${c.name}: ${c.trans}`} testID={`join-${i}`} hitSlop={8} style={{ position: 'absolute', left: -15, top: 14, width: 30, height: 30, borderRadius: 15, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}><I.ArrowRight size={14} color={C.goldText} /></Press> : null}
    </View>
  );
}
export function Timeline({ state, onJoin, onMusic, short }) {
  const C = useC();
  const [w, setW] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [bars, setBars] = useState(!short);
  const { playing } = useLink('time');
  const len = Math.max(0.5, state.len), k = Math.max(8, ((w - NAME - S.lg) / len) * zoom);
  const items = state.layers.filter((l) => l.group !== 'frame');
  const scrub = Gesture.Pan().runOnJS(true).minDistance(0).onBegin((e) => tap('seek', Math.max(0, Math.min(len, (e.x - NAME) / k)))).onUpdate((e) => tap('seek', Math.max(0, Math.min(len, (e.x - NAME) / k))));
  const step = len * k < 260 ? 5 : k < 34 ? 2 : 1;
  const move = (i, dx) => {
    const c = state.clips[i], mid = (c.s + c.e) / 2 + dx / k;
    let to = 0;
    state.clips.forEach((x, j) => { if (j !== i && (x.s + x.e) / 2 < mid) to += 1; });
    tap('clipMove', i, to);
  };
  const sheet = useRef(null);
  useEffect(() => { if (sheet.current && zoom === 1) sheet.current.scrollTo({ x: 0, animated: false }); }, [zoom]);
  const tall = 26 + 60 + (bars ? items.length * 32 + 34 : 0);
  if (!state.clips.length) return <View key="empty" style={{ padding: S.md, flexDirection: 'row', alignItems: 'center', gap: S.md, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.card }}><I.Video size={20} color={C.goldText} /><Txt t="small" c="soft" style={{ flex: 1 }}>The reel is empty. Open Photos and tap a photo or video: each one becomes a shot.</Txt></View>;
  return (
    <View key="reel" style={{ borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.card }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.sm, minHeight: 48 }}>
        <IconBtn icon={playing ? I.Pause : I.Play} on label={playing ? 'Stop' : 'Play the reel'} onPress={() => tap('play')} testID="play" style={{ marginRight: S.sm }} />
        <Clock len={state.len} />
        <View style={{ flex: 1 }} />
        {w > 520 ? <Btn small kind="quiet" title="Fit to 10 s" label="Fit the reel to 10 seconds" onPress={() => { tap('fitTen'); }} /> : null}
        {w > 520 && state.loose ? <Btn small kind="quiet" title="Keep with shots" label="Keep each item with the shot it is on" onPress={() => { tap('tieAll'); }} /> : null}
        <IconBtn icon={I.Minus} size={16} label="Show more of the timeline" disabled={zoom <= 1} onPress={() => setZoom(Math.max(1, zoom / 1.5))} /><IconBtn icon={I.Plus} size={16} label="Look closer at the timeline" disabled={zoom >= 8} onPress={() => setZoom(zoom * 1.5)} />
        <IconBtn icon={bars ? I.ChevronDown : I.ChevronUp} label={bars ? 'Hide the items' : 'Show when each item appears'} onPress={() => setBars(!bars)} testID="bars" />
      </View>
      <ScrollView style={{ maxHeight: short ? 150 : 210 }} nestedScrollEnabled>
        <ScrollView ref={sheet} horizontal showsHorizontalScrollIndicator={zoom > 1} contentContainerStyle={{ paddingHorizontal: S.sm, paddingBottom: S.sm, minHeight: tall }}>
          <View style={{ width: NAME + len * k }}>
            <GestureDetector gesture={scrub}>
              <View testID="ruler" accessible accessibilityRole="adjustable" accessibilityLabel="Play line" style={{ height: 26, justifyContent: 'center' }}>
                {Array.from({ length: Math.floor(len / step) + 1 }, (_, i) => <Txt key={i} t="tiny" c="faint" style={{ position: 'absolute', left: NAME + i * step * k + 2 }}>{i * step}</Txt>)}
              </View>
            </GestureDetector>
            <View style={{ flexDirection: 'row', height: 60 }}>
              <View style={{ width: NAME, height: 56, justifyContent: 'center' }}><Txt t="tiny" c="soft">Shots</Txt></View>
              {state.clips.map((c, i) => <Clip key={c.id} c={c} i={i} k={k} on={state.clip === i} onJoin={onJoin} onMove={move} />)}
            </View>
            {bars ? items.map((l) => <Bar key={l.id} l={l} len={len} k={k} on={state.sel === l.id || state.sels.includes(l.id)} />) : null}
            {bars ? <Press still onPress={onMusic} label={state.audio ? `Music: ${state.audio.name}` : 'Add music'} style={{ flexDirection: 'row', height: 34, alignItems: 'center' }}><View style={{ width: NAME }}><Txt t="tiny" c="soft">Music</Txt></View><View style={{ width: len * k, height: 28, borderRadius: R.sm, justifyContent: 'center', paddingHorizontal: S.sm, backgroundColor: state.audio ? C.okSoft : C.sunk }}><Txt t="tiny" c={state.audio ? 'ok' : 'faint'} numberOfLines={1}>{state.audio ? state.audio.name : 'None. Tap to add music'}</Txt></View></Press> : null}
            <PlayLine k={k} height={tall} />
          </View>
        </ScrollView>
      </ScrollView>
    </View>
  );
}
