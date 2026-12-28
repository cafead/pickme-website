// Every page of this part: the kit's screen with the bar for changes that are not saved yet at the bottom, and a scroll that a
// dragged row can move (Sort.js).
import React, { useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { S, useC } from '../../core/theme';
import { appear } from '../../core/motion';
import { useNav } from '../../nav/context';
import { ago, plural } from '../../core/format';
import { ask, Btn, IconBtn, Load, Press, Row, Screen, Sheet, Txt, Icons as I } from '../../ui';
import Clash from './Clash';
import { clashRead, redo, save, throwAway, undo, useDraft } from './draft';
import { ScrollCtx } from './Sort';

export function useScroller() {
  const ref = useRef(null); const y = useRef(0);
  const ctx = useMemo(() => ({ ref, y }), []);
  return { ref, ctx, onScroll: (e) => { y.current = e.nativeEvent.contentOffset.y; } };
}
export function SaveBar({ d }) {
  const C = useC();
  const inset = useSafeAreaInsets();
  const { width } = useNav();
  const [list, setList] = useState(false);
  if (!d.dirty && !d.canRedo) return null;
  const n = d.changes.length;
  const drop = async () => { if (await ask('Throw away your changes?', `${plural(n, 'change')} will be gone. The website stays as it is now.`, 'Throw them away')) { throwAway(); setList(false); } };
  return (
    <Animated.View entering={appear} style={{ backgroundColor: C.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingHorizontal: S.xl, paddingTop: S.sm, paddingBottom: Math.max(S.sm, inset.bottom), flexDirection: 'row', alignItems: 'center', gap: S.sm }} testID="save-bar">
      {n ? (
        <Press still onPress={() => setList(true)} label={`${plural(n, 'change')} not saved. See them`} testID="changes" style={{ flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
          <I.TriangleAlert size={18} color={C.warn} />
          <Txt t="strong" numberOfLines={1} style={{ flexShrink: 1 }}>{width < 560 ? `${n} not saved` : `${plural(n, 'change')} not saved`}</Txt>
          <I.ChevronUp size={18} color={C.faint} />
        </Press>
      ) : <Txt t="small" c="soft" style={{ flex: 1 }}>Everything is as on the website</Txt>}
      <IconBtn icon={I.Undo2} label="Undo the last change" disabled={!d.canUndo} onPress={undo} testID="undo" />
      <IconBtn icon={I.Redo2} label="Do it again" disabled={!d.canRedo} onPress={redo} testID="redo" />
      <Btn kind="main" icon={I.Save} title={width < 560 ? 'Save' : 'Save to the website'} label="Save to the website" disabled={!n} busy={d.saving} onPress={save} testID="save" />
      <Sheet open={list && n > 0} onClose={() => setList(false)} title="Not saved yet" action="Save" busy={d.saving} onAction={async () => { if (await save()) setList(false); }}>
        <Txt t="small" c="soft">Customers see these on the website and in the app once you save.{d.at ? ` Last change ${ago(new Date(d.at).toISOString())}.` : ''}</Txt>
        <View>{d.changes.map((x, i) => <Row key={`${x.title}${i}`} icon={I.Pencil} title={x.title} sub={x.what.charAt(0).toUpperCase() + x.what.slice(1)} lines={3} last={i === n - 1} />)}</View>
        <Btn kind="bad" icon={I.Trash2} title="Throw away the changes" onPress={drop} style={{ alignSelf: 'flex-start' }} testID="throw-away" />
      </Sheet>
    </Animated.View>
  );
}
// A column that scrolls by itself and can be moved by a dragged row.
export function Scroll({ s, style, children }) {
  const own = useScroller(); const at = s || own;
  return <ScrollCtx.Provider value={at.ctx}><ScrollView ref={at.ref} onScroll={at.onScroll} scrollEventThrottle={16} style={style} contentContainerStyle={{ gap: S.lg, paddingBottom: S.xxxl + S.lg }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets>{children}</ScrollView></ScrollCtx.Provider>;
}
// Inside a `fixed` page: the form at the left and the phone at the right, which stays in sight while she works. On half a screen
// only the form (the page then shows the phone in a sheet).
export const SPLIT = 680;
export function Split({ left, right }) {
  const { width } = useNav();
  if (width < SPLIT) return <Scroll style={{ flex: 1 }}>{left}</Scroll>;
  return <View style={{ flex: 1, flexDirection: 'row', gap: S.lg }}><Scroll style={{ flex: 1.45 }}>{left}</Scroll><Scroll style={{ flex: 1 }}>{right}</Scroll></View>;
}
// children(c, d): c = the content with her changes in it. `fixed`: the page scrolls its own columns.
export function Page({ children, fixed, head, ...rest }) {
  const d = useDraft();
  const s = useScroller();
  const body = <Load of={{ ...d.live, data: d.c }} rows={6}>{(c) => children(c, d)}</Load>;
  return (
    <View style={{ flex: 1 }}>
      <ScrollCtx.Provider value={s.ctx}><Screen live={d.live} head={d.clash.length ? <View style={{ paddingBottom: S.md, gap: S.sm }}><Clash list={d.clash} onClose={clashRead} />{head}</View> : head} {...(fixed ? { scroll: false } : { scrollRef: s.ref, onScroll: s.onScroll })} {...rest}>{body}</Screen></ScrollCtx.Provider>
      <SaveBar d={d} />
    </View>
  );
}
