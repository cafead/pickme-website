// One design open. Landscape: tools at the left, the picture in the middle, its settings at the right. Portrait and half a
// screen: the picture on top, the tools and one panel under it. The drawing page keeps its place; only the space for it changes.
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { R, S, T, useC } from '../../core/theme';
import { Btn, Empty, IconBtn, Line, MoreBtn, Press, Seg, Txt, act, Icons as I } from '../../ui';
import { Nodes } from './Controls';
import { Join } from './Join';
import { Layers } from './Layers';
import { Photos, useAdding, Adding } from './Photos';
import { ShareOut } from './ShareOut';
import { Timeline } from './Timeline';
import { fromFiles } from './files';
import { call, tap, useLink } from './link';

export const WIDE = 960; // from this width the settings have their own place at the right
const RAIL = 84, SIDE = 300;
const TOOLS = [['photos', 'Photos', I.Image], ['text', 'Text', I.Type], ['elements', 'Shapes', I.Box], ['brand', 'Header', I.PanelLeft], ['look', 'Look', I.Palette], ['parts', 'Intros', I.Star, true], ['music', 'Music', I.Music, true], ['claude', 'Ask Claude', I.Sparkles]];
const TITLES = { photos: 'Photos and videos', text: 'Text', elements: 'Shapes, icons and QR codes', brand: 'Header, footer and details', look: 'Colours and look', parts: 'Intros, outros and frames', music: 'Music', claude: 'Ask Claude', set: 'Settings', layers: 'Layers', join: 'Change between shots' };

function Music() {
  const { now, add } = useAdding();
  const panel = useLink('panel');
  return <><Btn icon={I.Plus} title="Add a song from Files" disabled={Boolean(now)} onPress={() => add(() => fromFiles(['audio/*'])).then((l) => l.length && tap('media', l[0].id))} /><Adding now={now} /><Nodes list={panel.nodes} src="panel" /></>;
}
function Panel({ id, state, join, onJoinEnd }) {
  const panel = useLink('panel'), props = useLink('props'), lists = useLink('lists');
  if (id === 'photos') return <Photos />;
  if (id === 'layers') return <Layers state={state} />;
  if (id === 'join') return state.clips[join] && join > 0 ? <Join i={join} onClose={onJoinEnd} /> : null;
  if (id === 'set') return <View key={props.key} style={{ gap: S.md }}><Nodes list={props.nodes} src="props" /></View>;
  if (id === 'claude' && !lists.claude) return <Empty icon={I.Sparkles} title="Not switched on yet" text="Ask Claude changes a design from your own words. It needs a Claude key on the cafe's server first, and each request uses the credit on that key." />;
  if (panel.tab !== id) return null;
  return id === 'music' ? <Music /> : <Nodes list={panel.nodes.filter((n, i) => i || n.text !== TITLES[id])} src="panel" />;
}
// The few things done all the time to what is chosen, right above the picture's lower edge.
function Quick({ state }) {
  const C = useC();
  const one = state.sels.length > 1 ? null : state.layers.find((l) => l.id === state.sel);
  if (state.editing) return <Bubble><Txt t="small" c="soft" style={{ paddingLeft: S.md }}>Typing on the picture</Txt><Btn small kind="quiet" title="Done" onPress={() => { tap('typed'); }} testID="typed" /></Bubble>;
  if (!one || state.playing) return null;
  return (
    <Bubble>
      <IconBtn icon={I.Copy} label="Make a copy" onPress={() => tap('copyItem', one.id)} />
      <IconBtn icon={I.ArrowUp} label="Bring one step forward" onPress={() => tap('order', one.id, 'up')} />
      <IconBtn icon={I.ArrowDown} label="Send one step back" onPress={() => tap('order', one.id, 'down')} />
      <IconBtn icon={I.Lock} on={one.locked} label={one.locked ? 'Unlock it' : 'Lock it in its place'} onPress={() => tap('lock', one.id)} />
      <IconBtn icon={I.Trash2} color={C.bad} label={`Delete ${one.name}`} onPress={() => tap('remove', one.id)} testID="quick-delete" />
    </Bubble>
  );
}
function Bubble({ children }) { const C = useC(); return <View style={{ position: 'absolute', bottom: S.md, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, boxShadow: '0 4px 16px rgba(0,0,0,0.14)' }}>{children}</View>; }
function Tool({ id, name, icon: Icon, on, onPress, flat }) {
  const C = useC();
  return <Press onPress={onPress} label={name} state={{ selected: on }} testID={`tool-${id}`} style={{ width: flat || 72, minHeight: 58, borderRadius: R.md, alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: on ? C.goldSoft : 'transparent' }}><Icon size={21} color={on ? C.goldText : C.soft} strokeWidth={1.8} /><Txt t="tiny" c={on ? 'goldText' : 'soft'} numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontWeight: on ? '600' : '500' }}>{name}</Txt></Press>;
}
function Name({ state }) {
  const C = useC();
  const [v, setV] = useState(state.name);
  const on = useRef(false);
  useEffect(() => { if (!on.current) setV(state.name); }, [state.name]);
  return <TextInput value={v} onChangeText={(t) => { setV(t); tap('name', t); }} onFocus={() => { on.current = true; }} onBlur={() => { on.current = false; }} accessibilityLabel="Name of the design" selectTextOnFocus maxLength={120} returnKeyType="done" testID="design-name" style={[T.strong, { color: C.ink, minHeight: 28, padding: 0, lineHeight: undefined, outlineStyle: 'none' }]} />;
}
// Where the drawing page goes: Studio.js puts it there, under everything drawn here.
export function room({ width, height, inset, tool, reel, bars }) {
  const top = inset.top + 57;
  if (width >= WIDE) return { left: inset.left + RAIL + (tool ? SIDE : 0), top, width: width - inset.left - inset.right - RAIL - (tool ? SIDE : 0) - SIDE, height: height - top - (reel ? bars : 0) };
  const under = 66 + inset.bottom + (tool ? panelHeight(height) : 0) + (reel ? bars : 0);
  return { left: inset.left, top, width: width - inset.left - inset.right, height: Math.max(120, height - top - under) };
}
const panelHeight = (h) => Math.round(Math.min(400, h * 0.38));

export function Editor({ state, sizes, width, height, tool, setTool, onBack, onBars, bars }) {
  const C = useC();
  const inset = useSafeAreaInsets();
  const tab = useLink('tab'), props = useLink('props');
  const [side, setSide] = useState('set');
  const [join, setJoin] = useState(0);
  const [saving, setSaving] = useState(false);
  const [out, setOut] = useState(false);
  const save = async () => { setSaving(true); await act(() => call('save', false), 'Saved'); setSaving(false); };
  const wide = width >= WIDE;
  const small = width < 560; // a small window: the rarer buttons are behind the dots
  const at = room({ width, height, inset, tool, reel: state.reel, bars });
  const go = (id) => { const next = tool === id && !state.mode ? '' : id; setTool(next); tap('tab', ['set', 'layers', 'join', ''].includes(next) ? 'none' : next); };
  // The studio itself opens a list sometimes ("Choose a photo", adding a video to a picture design).
  useEffect(() => { if (tab.at && tab.id !== 'none' && TITLES[tab.id]) setTool(tab.id); }, [tab, setTool]);
  // Choosing something on the picture shows its settings: always at the right, or in the panel when that is not in use.
  const key = props.key;
  useEffect(() => { if (!key) return; setSide((s) => (s === 'join' ? 'set' : s)); if (!wide) setTool((t) => (t === '' || t === 'join' ? 'set' : t)); }, [key, wide, setTool]);
  const openJoin = (i) => { setJoin(i); if (wide) setSide('join'); else setTool('join'); };
  const tools = TOOLS.filter((t) => !t[3] || state.reel);
  const flat = wide ? 0 : Math.max(56, Math.min(76, (width - S.lg) / (tools.length + 2))); // all of them in sight on a narrow screen
  const rail = tools.map(([id, name, icon]) => <Tool key={id} id={id} name={flat && flat < 62 && id === 'claude' ? 'Claude' : name} icon={icon} on={tool === id} onPress={() => go(id)} flat={flat} />);
  const body = (id) => (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView key={id === 'set' ? `set${key}` : id} style={{ flex: 1 }} contentContainerStyle={{ padding: S.lg, paddingTop: S.sm, gap: S.md, paddingBottom: S.xxl + inset.bottom }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" testID={`panel-${id}`}><Panel id={id} state={state} join={join} onJoinEnd={() => (wide ? setSide('set') : setTool(''))} /></ScrollView>
    </KeyboardAvoidingView>
  );
  const heading = (id) => <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingLeft: S.lg, paddingRight: S.xs }}><Txt t="head" numberOfLines={1} style={{ flex: 1 }}>{id === 'set' ? props.title : TITLES[id]}</Txt><IconBtn icon={I.X} label="Close this panel" onPress={() => go(tool)} testID="close-panel" /></View>;
  const box = (style, children) => <View style={[{ position: 'absolute', backgroundColor: C.card }, style]}>{children}</View>;
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} pointerEvents="box-none">
      {box({ left: 0, right: 0, top: 0, paddingTop: inset.top, paddingLeft: inset.left, paddingRight: inset.right }, (
        <>
          <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.sm, gap: wide ? S.xs : 0 }}>
            <IconBtn icon={I.ChevronLeft} size={26} label="Back to my designs" onPress={onBack} testID="studio-back" />
            <View style={{ flex: 1, minWidth: 60 }}><Name state={state} /><Txt t="tiny" c={state.saved === 'Not saved' ? 'warn' : 'faint'} numberOfLines={1} testID="saved">{state.saved || (state.reel ? 'Reel' : `${state.w} × ${state.h}`)}</Txt></View>
            <IconBtn icon={I.Undo2} label="Undo" disabled={!state.undo} onPress={() => tap('undo')} testID="undo" />
            <IconBtn icon={I.Redo2} label="Put it back" disabled={!state.redo} onPress={() => tap('redo')} />
            {width > 700 ? <><IconBtn icon={I.Minus} size={17} label="Smaller on the screen" onPress={() => tap('zoom', 1 / 1.25)} /><Press onPress={() => tap('zoom', 0)} label={`${state.zoom} percent. Fit the design to the screen`} hitSlop={8} style={{ minWidth: 44, minHeight: 36, justifyContent: 'center' }}><Txt t="tiny" c="soft" center>{state.zoom}%</Txt></Press><IconBtn icon={I.Plus} size={17} label="Larger on the screen" onPress={() => tap('zoom', 1.25)} /></> : small ? null : <IconBtn icon={I.ScanLine} size={18} label="Fit the design to the screen" onPress={() => tap('zoom', 0)} />}
            {wide ? <Btn small icon={I.Save} title="Save" busy={saving} onPress={save} testID="studio-save" /> : small ? null : <IconBtn icon={I.Save} label="Save" disabled={saving} onPress={save} testID="studio-save" />}
            <MoreBtn testID="studio-keep" label={small ? 'More: save, fit, a copy, a template' : 'Save a copy or a template'} items={[...(small ? [{ title: 'Save', icon: I.Save, onPress: save, testID: 'studio-save' }, { title: 'Fit to the screen', icon: I.ScanLine, onPress: () => tap('zoom', 0) }] : []), { title: 'Save a copy', icon: I.Copy, onPress: () => act(() => call('save', true), 'Copy saved. You are in the copy now.'), testID: 'save-copy' }, { title: 'Save as my template', icon: I.Star, onPress: () => setTimeout(() => tap('template_save'), 400), testID: 'save-template' }]} />
            {small ? <IconBtn icon={I.Share} label="Share" onPress={() => setOut(true)} testID="studio-share" /> : <Btn small kind="main" icon={I.Share} title="Share" onPress={() => { setOut(true); }} testID="studio-share" style={{ marginLeft: S.xs }} />}
          </View>
          <Line />
        </>
      ))}
      {wide ? (
        <>
          {box({ left: 0, top: at.top, bottom: 0, width: inset.left + RAIL, paddingLeft: inset.left, borderRightWidth: 1, borderRightColor: C.line }, <ScrollView contentContainerStyle={{ alignItems: 'center', gap: S.xs, paddingVertical: S.sm, paddingBottom: inset.bottom + S.sm }}>{rail}</ScrollView>)}
          {tool ? box({ left: inset.left + RAIL, top: at.top, bottom: 0, width: SIDE, borderRightWidth: 1, borderRightColor: C.line }, <>{heading(tool)}{body(tool)}</>) : null}
          {box({ right: 0, top: at.top, bottom: 0, width: SIDE + inset.right, paddingRight: inset.right, borderLeftWidth: 1, borderLeftColor: C.line }, (
            <>
              <View style={{ paddingHorizontal: S.lg, paddingTop: S.md, gap: S.sm }}><Seg small options={[['set', 'Settings'], ['layers', 'Layers']]} value={side} onChange={setSide} />{side === 'set' ? <Txt t="head" numberOfLines={1}>{props.title}</Txt> : null}</View>
              {body(side)}
            </>
          ))}
        </>
      ) : (
        <>
          {tool ? box({ left: 0, right: 0, bottom: 66 + inset.bottom, height: panelHeight(height), borderTopWidth: 1, borderTopColor: C.line }, <>{heading(tool)}{body(tool)}</>) : null}
          {box({ left: 0, right: 0, bottom: 0, height: 66 + inset.bottom, borderTopWidth: 1, borderTopColor: C.line }, (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: S.sm, alignItems: 'flex-start', paddingTop: 3, flexGrow: 1, justifyContent: 'center' }}>
              <Tool id="set" name="Settings" icon={I.SlidersHorizontal} on={tool === 'set'} onPress={() => go('set')} flat={flat} /><Tool id="layers" name="Layers" icon={I.Layers} on={tool === 'layers'} onPress={() => go('layers')} flat={flat} />{rail}
            </ScrollView>
          ))}
        </>
      )}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: at.left, top: at.top, width: at.width, height: at.height }}><Quick state={state} /></View>
      {state.reel ? <View onLayout={(e) => onBars(e.nativeEvent.layout.height)} style={{ position: 'absolute', left: at.left, width: at.width, bottom: wide ? 0 : 66 + inset.bottom + (tool ? panelHeight(height) : 0), paddingBottom: wide ? inset.bottom : 0, backgroundColor: C.card }}><Timeline state={state} onJoin={openJoin} onMusic={() => { if (tool !== 'music') go('music'); }} short={!wide} /></View> : null}
      <ShareOut open={out} onClose={() => setOut(false)} state={state} sizes={sizes} />
    </View>
  );
}
