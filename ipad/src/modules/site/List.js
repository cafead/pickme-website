// A list inside a panel (cards, photos, questions): drag by the handle, the eye shows or hides, a press opens the entry.
import React, { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { tick } from '../../core/haptic';
import { S, useC } from '../../core/theme';
import { act, Btn, IconBtn, Pic, Press, toast, Txt, Icons as I } from '../../ui';
import { useNav } from '../../nav/context';
import { editAll, now } from './draft';
import { getAt, join, segment, setAt } from './path';
import { manyPhotos } from './photos';

export const titleOf = (f, item, c) => String((f.title ? f.title(item, c) : item.title || item.name || item.caption) || 'No name yet');
const move = (l, from, to) => { const x = l.slice(); x.splice(to, 0, x.splice(from, 1)[0]); return x; };
export const moveIn = (path, from, to) => editAll((c) => setAt(c, path, move(getAt(c, path), from, to)));

function Entry({ f, item, c, path, i, n, drag, setDrag, heights, open }) {
  const C = useC(); const narrow = useNav().width < 560; // the pill goes under the name
  const live = useRef({}); live.current = { i, n, path };
  const last = useRef(i);
  const grip = useMemo(() => {
    const spot = (dy) => { let to = live.current.i; let left = dy; const step = Math.sign(dy); while (step && to + step >= 0 && to + step < live.current.n) { const h = heights.current[to + step] || 60; if (left * step <= h / 2) break; left -= step * h; to += step; } return to; };
    // `last` is a ref: the three steps of a gesture are compiled apart from each other, so they cannot share a plain variable.
    return Gesture.Pan().runOnJS(true).minDistance(0)
      .onStart(() => { last.current = live.current.i; tick(); setDrag({ from: last.current, to: last.current, dy: 0 }); })
      .onUpdate((e) => { const to = spot(e.translationY); if (to !== last.current) { last.current = to; tick(); } setDrag({ from: live.current.i, to, dy: e.translationY }); })
      .onFinalize(() => { const from = live.current.i; setDrag(null); if (last.current !== from) moveIn(live.current.path, from, last.current); });
  }, []);
  const mine = drag && drag.from === i;
  const h = drag ? heights.current[drag.from] || 60 : 0;
  const shift = !drag || mine ? 0 : i > drag.from && i <= drag.to ? -h : i < drag.from && i >= drag.to ? h : 0;
  const shown = !f.show || item[f.show] !== false;
  const sub = f.sub && f.sub(item, c);
  const name = titleOf(f, item, c);
  const actions = [i > 0 && { name: 'up', label: 'Move up' }, i < n - 1 && { name: 'down', label: 'Move down' }].filter(Boolean);
  return (
    <Animated.View onLayout={(e) => { heights.current[i] = e.nativeEvent.layout.height; }} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 60, paddingRight: S.xs, borderBottomWidth: i < n - 1 ? 1 : 0, borderBottomColor: C.line, backgroundColor: mine ? C.goldSoft : C.card, borderRadius: mine ? 12 : 0, zIndex: mine ? 2 : 0, transform: [{ translateY: mine ? drag.dy : shift }], ...(drag && !mine ? { transitionProperty: ['transform'], transitionDuration: 160 } : {}) }}>
      {n > 1 ? <GestureDetector gesture={grip}><View testID={`grip-${i}`} accessibilityLabel={`Move ${name}`} accessibilityActions={actions} onAccessibilityAction={(e) => moveIn(path, i, i + (e.nativeEvent.actionName === 'up' ? -1 : 1))} accessible style={{ width: 36, minHeight: 52, alignItems: 'center', justifyContent: 'center', cursor: 'grab' }}><I.GripVertical size={18} color={C.faint} /></View></GestureDetector> : null}
      <Press still label={[name, sub].filter(Boolean).join(', ')} testID={`entry-${i}`} onPress={() => open([{ k: f.k, s: segment(getAt(c, path), i) }])} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 56, paddingVertical: S.sm }}>
        {f.thumb ? <Pic uri={typeof f.thumb === 'function' ? f.thumb(item) : item[f.thumb]} size={44} /> : null}
        <View style={{ flex: 1, opacity: shown ? 1 : 0.55 }}><Txt t="strong" numberOfLines={2}>{name}</Txt>{sub || !shown ? <Txt t="small" c="soft" numberOfLines={2}>{[!shown && 'Hidden', sub].filter(Boolean).join(' · ')}</Txt> : null}{f.right && narrow ? <View style={{ flexDirection: 'row', paddingTop: S.xs }}>{f.right(item, c)}</View> : null}</View>
        {f.right && !narrow ? f.right(item, c) : null}
      </Press>
      {f.show ? <IconBtn icon={shown ? I.Eye : I.EyeOff} color={shown ? undefined : C.faint} label={shown ? `Hide ${name}` : `Show ${name}`} onPress={() => editAll((x) => setAt(x, join(path, segment(getAt(x, path), i), f.show), !shown))} /> : null}
      <I.ChevronRight size={18} color={C.faint} />
    </Animated.View>
  );
}
export default function List({ f, path, c, open }) {
  const items = getAt(c, path) || [];
  const [drag, setDrag] = useState(null);
  const [busy, setBusy] = useState('');
  const heights = useRef({});
  const put = (x) => editAll((n) => { const l = getAt(n, path) || []; return setAt(n, path, f.first ? [x, ...l] : [...l, x]); });
  const add = async () => {
    if (!f.photos) { put(f.blank(c)); const l = now(path); open([{ k: f.k, s: segment(l, f.first ? 0 : l.length - 1) }]); return; }
    const room = f.photos.max ? f.photos.max - items.length : 20;
    await act(async () => {
      const n = await manyPhotos({ limit: room, album: f.photos.album, full: f.photos.full && f.photos.full(c, path), onStep: setBusy, onPhoto: put });
      if (n) toast(`${n} ${n === 1 ? 'photo' : 'photos'} added`);
    });
    setBusy('');
  };
  const full = f.photos && f.photos.max && items.length >= f.photos.max;
  return (
    <View style={{ gap: S.sm }}>
      {items.length ? <View>{items.map((x, i) => <Entry key={`${segment(items, i)}`} f={f} item={x} c={c} path={path} i={i} n={items.length} drag={drag} setDrag={setDrag} heights={heights} open={open} />)}</View> : <Txt t="small" c="faint">{f.empty || 'Nothing here yet.'}</Txt>}
      {f.fixed ? null : <Btn small icon={f.photos ? I.Image : I.Plus} title={f.add || 'Add one'} onPress={add} disabled={full} style={{ alignSelf: 'flex-start' }} testID={`add-${f.k}`} />}
      {busy || full ? <Txt t="small" c="soft" accessibilityLiveRegion="polite">{busy || `Full: ${f.photos.max} photos at most.`}</Txt> : null}
    </View>
  );
}
