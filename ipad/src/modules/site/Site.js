// Edit website: every panel of the website's admin page, native. Wide: the list at the left, the open panel at the right.
// Narrow: the list, and a panel opens as a page of its own. One draft, one Save.
import React, { useContext, useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { Active } from '../../core/live';
import { S, R, useC } from '../../core/theme';
import { useNav } from '../../nav/context';
import { act, ask, Btn, Empty, IconBtn, Load, Press, Row, Screen, SearchBox, Section, toast, Txt, Icons as I } from '../../ui';
import Clash from '../menu/Clash';
import { clashRead, dropAll, redo, save, undo, useAt, useDraft } from './draft';
import { Seek } from './fields';
import { find } from './find';
import Panel, { changedPanels, nameAt, resolve, seeSite } from './Panel';
import { GROUPS, panelOf } from './panels';
import Start from './Start';

// Scrolls to a box the search found.
function useSeek() {
  const scroll = useRef(null); const y = useRef(0);
  const seek = (node, onlyIfHidden) => {
    const box = scroll.current;
    if (!node || !box) return;
    const frame = box.getNativeScrollRef ? box.getNativeScrollRef() : box;
    frame.measureInWindow((sx, sy, sw, sh) => node.measureInWindow((nx, ny, nw, nh) => (onlyIfHidden && ny >= sy && ny + nh <= sy + sh) || box.scrollTo({ y: Math.max(0, y.current + ny - sy - 90), animated: true })));
  };
  return { scroll, seek, y, onScroll: (e) => { y.current = e.nativeEvent.contentOffset.y; } };
}
function Bar({ draft, see = '/', title = 'See the website' }) {
  const { width } = useNav(); // on half a screen the four always fit beside the title, so Save keeps its place
  const names = changedPanels().map((p) => p.name);
  const go = () => act(() => save(`iPad: ${names.join(', ') || 'website'}`), 'The website is saved');
  return (
    <>
      <IconBtn icon={I.Undo2} label="Undo" disabled={!draft.canUndo} onPress={undo} testID="undo" />
      <IconBtn icon={I.Redo2} label="Redo" disabled={!draft.canRedo} onPress={redo} testID="redo" />
      {see === false ? (width < 700 ? <View style={{ width: 44 }} /> : null) : width < 700 ? <IconBtn icon={I.ExternalLink} label="See it on the website" onPress={() => seeSite(see)} testID="see" /> : <Btn icon={I.ExternalLink} title={title} label="See it on the website" onPress={() => seeSite(see)} />}
      <Btn kind="main" icon={I.Save} title="Save" onPress={go} busy={draft.saving} disabled={!draft.dirty} testID="save" />
    </>
  );
}
function Unsaved({ draft }) {
  const C = useC();
  if (draft.clash.length) return <View style={{ gap: S.sm, paddingBottom: S.md }}><Clash list={draft.clash} onClose={clashRead} find={nameAt} />{draft.dirty ? <Unsaved draft={{ ...draft, clash: [] }} /> : null}</View>;
  if (!draft.dirty) return null;
  const names = changedPanels().map((p) => p.name);
  const drop = async () => { if (await ask('Take back all your changes?', 'The website stays as customers see it now. Undo brings your changes back.', 'Take back')) dropAll(); };
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, backgroundColor: C.warnSoft, borderRadius: R.md, paddingLeft: S.md, minHeight: 44, marginBottom: S.md }}>
      <I.Pencil size={16} color={C.warn} /><Txt t="small" style={{ flex: 1 }} numberOfLines={2}>Not on the website yet: {names.join(', ') || 'your changes'}</Txt>
      <Btn small kind="quiet" title="Take back" label="Take back all changes" onPress={drop} testID="take-back" />
    </View>
  );
}
const NOTE = 'Your changes wait here until you save.';
// Leaving the part with something unsaved is fine (the draft stays), but she should know.
function useReminder(dirty) {
  const front = useContext(Active);
  const was = useRef(front);
  useEffect(() => { if (was.current && !front && dirty) toast('Edit website has changes that are not saved yet.', 'bad'); was.current = front; }, [front, dirty]);
}
function List({ c, at, open, plain, spot }) {
  const C = useC();
  const marked = new Set(changedPanels().map((p) => p.id));
  return GROUPS.map(([name, panels]) => {
    const rows = panels.map((p, i) => {
      const on = at === p.id; const Icon = p.icon;
      if (plain) return <Row key={p.id} icon={Icon} title={p.name} sub={p.say(c)} lines={1} onPress={() => open(p.id, [])} last={i === panels.length - 1} testID={`panel-${p.id}`} right={marked.has(p.id) ? <Txt t="small" c="warn">Not saved</Txt> : null} />;
      return (
        <View key={p.id} ref={on ? spot : undefined} collapsable={false}><Press still label={`${p.name}, ${p.say(c)}${marked.has(p.id) ? ', not saved' : ''}`} state={{ selected: on }} testID={`panel-${p.id}`} onPress={() => open(p.id, [])} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 52, borderRadius: R.md, paddingHorizontal: S.md, backgroundColor: on ? C.goldSoft : 'transparent' }}>
          <Icon size={18} color={on ? C.goldText : C.soft} strokeWidth={1.9} />
          <View style={{ flex: 1 }}><Txt c={on ? 'goldText' : 'ink'} numberOfLines={1} style={{ fontWeight: on ? '600' : '500', fontSize: 15 }}>{p.name}</Txt><Txt t="tiny" c="faint" numberOfLines={1}>{p.say(c)}</Txt></View>
          {marked.has(p.id) ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.warn }} /> : null}
        </Press></View>
      );
    });
    return plain ? <Section key={name} title={name} gap={0}>{rows}</Section> : <View key={name} style={{ gap: S.xxs }}><Txt t="tiny" c="faint" accessibilityRole="header" style={{ fontWeight: '600', paddingHorizontal: S.md, paddingTop: S.md, paddingBottom: S.xs }}>{name}</Txt>{rows}</View>;
  });
}
function Found({ q, c, open, go, clear }) {
  const list = find(q, c);
  if (!list.length) return <Empty icon={I.Search} title="Nothing found" text="Try another word, like hours, photo, delivery or Christmas." action="Clear the search" onAction={clear} style={{ paddingVertical: S.xl }} />;
  return <View>{list.map((x, i) => <Row key={x.key} icon={x.part ? I.ArrowUpRight : x.icon} tone={x.part ? 'blue' : undefined} title={x.title} sub={x.sub} onPress={() => (x.part ? go(x.part) : open(x.id, x.at, x.focus, true))} last={i === list.length - 1} testID={`found-${i}`} />)}</View>;
}

export default function Site({ params, push }) {
  const draft = useDraft();
  const { c } = draft;
  const { go, width } = useNav();
  const wide = width >= 880;
  const C = useC();
  const [at, setAt] = useAt({ id: '', at: [], focus: '' });
  const [q, setQ] = useState('');
  const pane = useSeek(); const side = useSeek(); const spot = useRef(null);
  // The chosen row is always in sight in the list, also when a door from another part opened its panel.
  useEffect(() => { if (!wide || !at.id) return undefined; const t = setTimeout(() => side.seek(spot.current, true), 120); return () => clearTimeout(t); }, [at.id, wide, Boolean(c), Boolean(q.trim())]);
  const memo = useRef(new Map()); // where each page of the pane was scrolled to
  useReminder(draft.dirty);
  const open = (id, steps = [], focus = '', top = false) => {
    if (!wide) { push('panel', { id, at: steps, focus }); return; }
    if (!at.at.length) memo.current.set(at.id, pane.y.current);
    setAt({ id, at: steps, focus });
    if (!focus) setTimeout(() => pane.scroll.current && pane.scroll.current.scrollTo({ y: top || steps.length || !memo.current.has(id) ? 0 : memo.current.get(id), animated: false }), 0);
  };
  // Another part of the app can open a panel here: go('site', 'main', { panel: 'delivery' })
  useEffect(() => { if (params.panel && panelOf(params.panel)) open(params.panel, params.at || [], params.focus); }, [params.panel, params.stamp]);
  if (!c) return <Screen title="Edit website" note={NOTE} live={draft.live}><Section><Load of={{ ...draft.live, data: null }} rows={8}>{() => null}</Load></Section></Screen>;
  const search = <SearchBox value={q} onChange={setQ} placeholder={wide ? 'Search the settings' : 'Where do I change the opening hours?'} />;
  const found = q.trim() ? <Found q={q} c={c} open={open} go={go} clear={() => setQ('')} /> : null;
  if (!wide) {
    return (
      <Screen title="Edit website" note={NOTE} live={draft.live} actions={<Bar draft={draft} />} head={<Unsaved draft={draft} />}>
        {search}
        {found ? <Section gap={0}>{found}</Section> : <><Start base={draft.base} draft={draft} open={open} /><List c={c} open={open} plain /></>}
      </Screen>
    );
  }
  const up = () => open(at.id, at.at.slice(0, -1));
  return (
    <Screen title="Edit website" note={NOTE} live={draft.live} actions={<Bar draft={draft} />} head={<Unsaved draft={draft} />} scroll={false} wide>
      <View style={{ flex: 1, flexDirection: 'row', gap: S.lg }}>
        <View style={{ width: 288, gap: S.sm }}>
          {search}
          <ScrollView ref={side.scroll} onScroll={side.onScroll} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: S.xxl }}>
            {found || <>
              <Press still label="Quick switches" state={{ selected: !at.id }} testID="panel-start" onPress={() => open('')} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 48, borderRadius: R.md, paddingHorizontal: S.md, backgroundColor: at.id ? 'transparent' : C.goldSoft }}><I.SlidersHorizontal size={18} color={at.id ? C.soft : C.goldText} /><Txt c={at.id ? 'ink' : 'goldText'} style={{ fontSize: 15, fontWeight: at.id ? '500' : '600' }}>Quick switches</Txt></Press>
              <List c={c} at={at.id} open={open} spot={spot} />
            </>}
          </ScrollView>
        </View>
        <Seek.Provider value={pane.seek}>
          <ScrollView ref={pane.scroll} onScroll={pane.onScroll} scrollEventThrottle={16} style={{ flex: 1 }} contentContainerStyle={{ gap: S.lg, paddingBottom: S.xxxl, maxWidth: 820 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}>
            {at.id ? <Panel id={at.id} at={at.at} focus={at.focus} c={c} open={open} moved={(steps) => setAt({ id: at.id, at: steps, focus: '' })} up={up} /> : <Start base={draft.base} draft={draft} open={open} />}
          </ScrollView>
        </Seek.Provider>
      </View>
    </Screen>
  );
}

// A panel as a page of its own (portrait, narrow windows).
export function PanelPage({ params, push, back }) {
  const draft = useDraft();
  const pane = useSeek();
  const { id, focus } = params;
  const [{ at }, setAt] = useAt({ at: params.at || [] });
  if (!draft.c) return <Screen title="Edit website" back={back} live={draft.live}><Section><Load of={{ ...draft.live, data: null }} rows={6}>{() => null}</Load></Section></Screen>;
  const here = resolve(id, at, draft.c);
  return (
    <Screen title={here ? here.title : panelOf(id).name} back={back} live={draft.live} actions={<Bar draft={draft} see={panelOf(id).see} title="See it" />} head={<Unsaved draft={draft} />} scrollRef={pane.scroll} onScroll={pane.onScroll}>
      <Seek.Provider value={pane.seek}><Panel id={id} at={at} focus={focus} c={draft.c} heading={false} moved={(steps) => setAt({ at: steps })} open={(i, steps, f = '') => push('panel', { id: i, at: steps, focus: f })} up={back} /></Seek.Provider>
    </Screen>
  );
}
