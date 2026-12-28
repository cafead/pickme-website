// Draws the studio's settings and lists with native controls. The page says what there is (studio-bridge.js, `read`), each
// control here sends its change back by its id. So a setting added to the website's studio is here too, without a new screen.
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { R, S, T, useC } from '../../core/theme';
import { Btn, Field, IconBtn, Line, Pill, Press, Txt, Icons as I } from '../../ui';
import { Color } from './Color';
import { Slider } from './Slider';
import { Thumb } from './Thumb';
import { tap } from './link';

const shut = new Map(); // which groups she closed or opened, by their title
function Group({ n, src }) {
  const C = useC();
  const key = `${src}|${n.title}`;
  const [open, setOpen] = useState(shut.has(key) ? shut.get(key) : n.open);
  const flip = () => { shut.set(key, !open); setOpen(!open); };
  return (
    <View>
      <Line />
      <Press still onPress={flip} label={n.title} state={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48 }}>
        <Txt t="strong" style={{ flex: 1 }}>{n.title}</Txt>{open ? <I.ChevronUp size={18} color={C.faint} /> : <I.ChevronDown size={18} color={C.faint} />}
      </Press>
      {open ? <View style={{ gap: S.md, paddingBottom: S.lg }}><Nodes list={n.kids} src={src} /></View> : null}
    </View>
  );
}
// The list opens under its box, so the design stays in sight while she tries one after the other.
function Choose({ n, send }) {
  const C = useC();
  const [open, setOpen] = useState(false);
  const now = n.opts.find((o) => o[0] === n.value);
  return (
    <View style={{ gap: S.xs }}>
      {n.label ? <Txt t="small" c="soft">{n.label}</Txt> : null}
      <Press still onPress={() => setOpen(!open)} label={`${n.label}: ${now ? now[1] : ''}. Change it`} state={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, borderRadius: R.md, backgroundColor: C.sunk, paddingHorizontal: S.md, gap: S.sm }}>
        <Txt numberOfLines={1} style={{ flex: 1 }}>{now ? now[1] : 'Choose'}</Txt>{open ? <I.ChevronUp size={18} color={C.faint} /> : <I.ChevronDown size={18} color={C.faint} />}
      </Press>
      {open ? n.opts.map((o) => { const on = o[0] === n.value; return <Press key={o[0]} still onPress={() => send('change', o[0])} label={o[1]} state={{ selected: on }} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: S.md, borderRadius: R.md, backgroundColor: on ? C.goldSoft : 'transparent' }}><Txt t="small" c={on ? 'goldText' : 'ink'} style={{ flex: 1, fontWeight: on ? '600' : '400' }}>{o[1]}</Txt>{on ? <I.Check size={18} color={C.goldText} /> : null}</Press>; }) : null}
    </View>
  );
}
function Num({ n, send }) {
  const C = useC();
  const [text, setText] = useState(null);
  const shown = text === null ? String(n.value) : text;
  const fit = (v) => Math.max(n.min === null ? -1e6 : n.min, Math.min(n.max === null ? 1e6 : n.max, Number(v.toFixed(2))));
  const by = (d) => { send('input', fit(n.value + d * n.step)); send('change', fit(n.value + d * n.step)); };
  const done = () => { if (text !== null) { const v = Number(text.replace(',', '.')); if (text.trim() && Number.isFinite(v)) { send('input', fit(v)); send('change', fit(v)); } } setText(null); };
  return (
    <View style={{ gap: S.xs, flexGrow: 1, flexBasis: 128 }}>
      {n.label ? <Txt t="small" c="soft">{n.label}</Txt> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.sunk, borderRadius: R.md }}>
        <IconBtn icon={I.Minus} size={16} label={`${n.label} less`} onPress={() => by(-1)} style={{ width: 38 }} />
        <TextInput value={shown} onChangeText={setText} onBlur={done} onSubmitEditing={done} selectTextOnFocus keyboardType="numbers-and-punctuation" accessibilityLabel={n.label} style={[T.small, { flex: 1, minWidth: 36, minHeight: 44, textAlign: 'center', color: C.ink, lineHeight: undefined, padding: 0, fontVariant: ['tabular-nums'], outlineStyle: 'none' }]} />
        <IconBtn icon={I.Plus} size={16} label={`${n.label} more`} onPress={() => by(1)} style={{ width: 38 }} />
      </View>
    </View>
  );
}
function Words({ n, send }) {
  const [text, setText] = useState(n.value);
  const on = useRef(false), wait = useRef(0);
  useEffect(() => { if (!on.current) setText(n.value); }, [n.value]);
  useEffect(() => () => clearTimeout(wait.current), []);
  const typed = (t) => { setText(t); clearTimeout(wait.current); if (!n.search) wait.current = setTimeout(() => send('input', t), 250); };
  const done = () => { on.current = false; clearTimeout(wait.current); if (n.search) return; if (text !== n.value) { send('input', text); send('change', text); } };
  return <Field style={{ maxWidth: '100%' }} label={n.label || undefined} accessibilityLabel={n.label || n.ph || 'Words'} value={text} onChangeText={typed} onFocus={() => { on.current = true; }} onBlur={done} onSubmitEditing={() => (n.search ? send('search', text) : done())} returnKeyType={n.search ? 'search' : 'done'} submitBehavior={n.area ? 'newline' : 'blurAndSubmit'} multiline={n.area} placeholder={n.ph} maxLength={n.max || undefined} autoCorrect={!n.search} autoCapitalize={/https/.test(n.ph || '') ? 'none' : 'sentences'} />;
}
function Chip({ n, send }) {
  const C = useC();
  const fg = n.look === 'bad' ? C.bad : n.on ? C.goldText : C.soft;
  return (
    <Press onPress={() => send('click')} disabled={n.off} label={n.text} state={{ selected: n.on }} hitSlop={3} style={{ minHeight: 40, paddingHorizontal: S.md, borderRadius: R.md, justifyContent: 'center', backgroundColor: n.on ? C.goldSoft : C.card, borderWidth: 1, borderColor: n.on ? C.gold : C.line, flexShrink: 1 }}>
      <Txt t="small" c={fg} style={{ fontWeight: '600' }}>{n.text}</Txt>
    </Press>
  );
}
function Card({ n, src, width }) {
  const C = useC();
  if (n.icon) return <Press onPress={() => tap('use', src, n.id, 'click')} label={`Icon ${n.label}`} style={{ width, height: width, borderRadius: R.sm, borderWidth: 1, borderColor: C.line, backgroundColor: '#F4F0E8', padding: S.sm }}><Thumb uri={n.pic} plain fit="contain" style={{ flex: 1 }} /></Press>;
  if (n.sw) return (
    <Press onPress={() => tap('use', src, n.id, 'click')} label={`Colours: ${n.label}`} state={{ selected: n.on }} style={{ width, gap: 6, padding: S.sm, borderRadius: R.md, borderWidth: n.on ? 2 : 1, borderColor: n.on ? C.gold : C.line, backgroundColor: C.card }}>
      <View style={{ flexDirection: 'row', height: 26, borderRadius: R.sm, overflow: 'hidden' }}>{n.sw.map((c, i) => <View key={i} style={{ flex: 1, backgroundColor: c }} />)}</View>
      <Txt t="tiny" numberOfLines={1} style={{ fontWeight: '600' }}>{n.label}</Txt>
    </Press>
  );
  return (
    <View style={{ width }}>
      <Press onPress={() => tap('use', src, n.id, 'click')} label={n.label} state={{ selected: n.on }} style={{ gap: 6 }}>
        <View style={{ borderRadius: R.sm + 2, borderWidth: 2, borderColor: n.on ? C.gold : 'transparent' }}>
          <Thumb uri={n.pic} icon={n.sound ? I.Music : I.Image} fit={n.ar ? 'contain' : 'cover'} style={{ width: '100%', aspectRatio: n.ar ? Math.max(0.6, Math.min(3.4, n.ar)) : 1 }} />
        </View>
        <Txt t="tiny" c="soft" numberOfLines={2}>{n.label}</Txt>
      </Press>
      {n.badge ? <Pill text={n.badge} style={{ position: 'absolute', left: 6, top: 6 }} /> : null}
      {n.del ? <IconBtn icon={I.Trash2} size={16} label={`Delete ${n.label}`} color={C.bad} onPress={() => tap('use', src, n.del, 'click')} style={{ position: 'absolute', right: 0, top: 0, backgroundColor: C.card }} /> : null}
    </View>
  );
}
const MIN = { icon: 52, theme: 120, wide: 210, part: 116, card: 116 };
function Cards({ n, src }) {
  const [w, setW] = useState(0);
  const cols = Math.max(1, Math.floor((w + S.sm) / (MIN[n.size] + S.sm))), each = Math.floor((w - S.sm * (cols - 1)) / cols);
  return <View onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))} style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: S.sm, rowGap: S.md }}>{w ? n.kids.map((k, i) => (k.k === 'card' ? <Card key={k.id} n={k} src={src} width={each} /> : <View key={i} style={{ width: '100%' }}><Node n={k} src={src} /></View>)) : null}</View>;
}
function Track({ n, src }) {
  const C = useC();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingVertical: S.xs }}>
      <IconBtn icon={n.playing ? I.Pause : I.Play} label={n.playing ? `Stop ${n.title}` : `Listen to ${n.title}`} on={n.playing} onPress={() => tap('use', src, n.id, 'click')} style={{ backgroundColor: C.sunk }} />
      <View style={{ flex: 1 }}><Txt t="small" numberOfLines={2} style={{ fontWeight: '600' }}>{n.title}</Txt><Txt t="tiny" c="soft" numberOfLines={1}>{n.sub}</Txt><Txt t="tiny" c="faint" numberOfLines={2}>{n.note}</Txt></View>
      <Btn small title={n.busy ? 'Adding' : 'Use'} busy={n.busy} disabled={n.off} onPress={() => { tap('use', src, n.use, 'click'); }} />
    </View>
  );
}
function Tick({ n, send }) {
  const C = useC();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 44, flexGrow: 1 }}><Txt t="small" style={{ flex: 1 }}>{n.label}</Txt><Switch value={n.value} disabled={n.off} onValueChange={(v) => send('check', v)} accessibilityLabel={n.label} trackColor={{ true: C.gold, false: C.line }} thumbColor="#FFFFFF" ios_backgroundColor={C.line} activeThumbColor="#FFFFFF" /></View>;
}
function Button({ n, send }) {
  const C = useC();
  if (n.hold) return <Pressable onPressIn={() => send('hold')} onPressOut={() => send('let')} disabled={n.off} accessibilityRole="button" accessibilityLabel={n.text} style={({ pressed }) => ({ minHeight: 44, borderRadius: R.md, backgroundColor: pressed ? C.goldSoft : C.sunk, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: S.sm, opacity: n.off ? 0.45 : 1 })}><I.Eye size={18} color={C.soft} /><Txt t="small" style={{ fontWeight: '600' }}>{n.text}</Txt></Pressable>;
  return <Btn title={n.text} small={n.look === 'link'} kind={n.look === 'bad' ? 'bad' : n.look === 'link' ? 'quiet' : 'plain'} disabled={n.off} onPress={() => { send('click'); }} style={n.look === 'link' ? { alignSelf: 'flex-start' } : { flexGrow: 1 }} />;
}
function Node({ n, src }) {
  const C = useC();
  const send = (type, value) => tap('use', src, n.id, type, value);
  switch (n.k) {
    case 'sec': return <Group n={n} src={src} />;
    case 'h': return <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 36, marginTop: S.xs }}><Txt t="strong" accessibilityRole="header" style={{ flex: 1 }}>{n.text}</Txt>{n.btn ? <Button n={{ ...n.btn, look: 'link' }} send={(type) => tap('use', src, n.btn.id, type)} /> : null}</View>;
    case 'p': return <Txt t="small" c={n.bad ? 'bad' : 'soft'}>{n.text}</Txt>;
    case 'list': return <View style={{ gap: S.xs }}>{n.items.map((t, i) => <View key={i} style={{ flexDirection: 'row', gap: S.sm }}><I.Check size={16} color={C.ok} /><Txt t="small" style={{ flex: 1 }}>{t}</Txt></View>)}</View>;
    case 'slider': return <Slider label={n.label} value={n.value} min={n.min} max={n.max} step={n.step} unit={n.unit} onMove={(v) => send('input', v)} onDone={(v) => send('change', v)} />;
    case 'color': return <Color label={n.label} value={n.value} any={n.any} dots={n.dots} onPick={(v) => send('color', v)} />;
    case 'select': return <Choose n={n} send={send} />;
    case 'num': return <Num n={n} send={send} />;
    case 'text': return <Words n={n} send={send} />;
    case 'check': case 'radio': return <Tick n={n} send={send} />;
    case 'btn': return <Button n={n} send={send} />;
    case 'chips': return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{n.kids.map((k) => <Chip key={k.id} n={k} send={(type) => tap('use', src, k.id, type)} />)}</View>;
    case 'row': return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, alignItems: 'center' }}>{n.kids.map((k, i) => <Node key={k.id || i} n={k} src={src} />)}</View>;
    case 'grid': return <Cards n={n} src={src} />;
    case 'track': return <Track n={n} src={src} />;
    case 'card': return <Card n={n} src={src} width={150} />;
    case 'group': return <View style={{ gap: S.sm }}>{n.label ? <Txt t="small" c="soft">{n.label}</Txt> : null}<Nodes list={n.kids} src={src} /></View>;
    default: return null; // pictures inside a hint
  }
}
export function Nodes({ list, src }) { return list.map((n, i) => <Node key={n.id || `${n.k}${n.title || n.text || ''}${i}`} n={n} src={src} />); }
