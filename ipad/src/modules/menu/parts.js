// Small pieces the pages of this part share: a price box, a time, a photo with its tools, a list to choose from.
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { S, R, T, useC } from '../../core/theme';
import { t12 } from '../../core/format';
import { choosePhoto, sendPhoto } from '../../core/photo';
import { Btn, Field, IconBtn, Press, Sheet, toast, Txt, Icons as I } from '../../ui';
import SitePhoto from './SitePhoto';

// Keeps what she types ("" while she clears it) and gives a number out.
function useNumber(value, onChange) {
  const [text, setText] = useState(value ? String(value) : '');
  useEffect(() => { if ((Number(text) || 0) !== (Number(value) || 0)) setText(value ? String(value) : ''); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return [text, (t) => { const v = t.replace(/[^\d.]/g, ''); setText(v); onChange(Number(v) || 0); }];
}
export function NumField({ value, onChange, zero, ...rest }) {
  const [text, put] = useNumber(value, onChange);
  return <Field value={text} onChangeText={put} keyboardType="number-pad" inputMode="numeric" placeholder={zero || '0'} selectTextOnFocus maxLength={7} {...rest} />;
}
// A bare box for tables, with no label of its own above it.
// `lines`: a long name goes on to a second line instead of being cut.
export function Cell({ value, onChange, label, number, lines, style, placeholder, testID, onFocus, onBlur }) {
  const C = useC();
  const [on, setOn] = useState(false);
  const [text, put] = useNumber(value, onChange);
  return <TextInput accessibilityLabel={label} value={number ? text : value} multiline={Boolean(lines)} {...(lines ? { numberOfLines: String(value || '').length > 20 ? 2 : 1, scrollEnabled: false, submitBehavior: 'blurAndSubmit' } : {})} onChangeText={number ? put : lines ? (t) => onChange(t.replace(/\s*\n\s*/g, ' ')) : onChange} placeholder={placeholder || (number ? '0' : '')} placeholderTextColor={C.faint} selectionColor={C.gold} selectTextOnFocus={Boolean(number)} maxLength={number ? 7 : 80} keyboardType={number ? 'number-pad' : 'default'} keyboardAppearance={C.dark ? 'dark' : 'light'} testID={testID}
    onFocus={() => { setOn(true); if (onFocus) onFocus(); }} onBlur={() => { setOn(false); if (onBlur) onBlur(); }}
    style={[T.body, { minHeight: 44, paddingHorizontal: S.md, borderRadius: R.md, borderWidth: 1.5, borderColor: on ? C.gold : 'transparent', backgroundColor: on ? C.card : C.sunk, color: C.ink, lineHeight: undefined, outlineStyle: 'none', minWidth: 0 }, lines && { paddingVertical: S.sm + S.xxs }, number && { textAlign: 'right', fontVariant: ['tabular-nums'], fontWeight: '600' }, style]} />;
}
// A box that opens a sheet to choose one: options [[value, name, second line]]
export function Pick({ label, title, value, options, onChange, empty = 'Choose', hint, style, testID }) {
  const C = useC();
  const [open, setOpen] = useState(false);
  const now = options.find((o) => o[0] === value);
  return (
    <View style={[{ gap: S.sm }, style]}>
      {label ? <Txt t="small" c="soft" style={{ fontWeight: '600' }}>{label}</Txt> : null}
      <Press still onPress={() => setOpen(true)} label={`${label || title}: ${now ? now[1] : empty}`} testID={testID} style={{ minHeight: 47, flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingHorizontal: S.md, borderRadius: R.md, backgroundColor: C.sunk }}>
        <Txt c={now ? 'ink' : 'faint'} style={{ flex: 1 }} numberOfLines={1}>{now ? now[1] : empty}</Txt><I.ChevronDown size={18} color={C.faint} />
      </Press>
      {hint ? <Txt t="small" c="faint">{hint}</Txt> : null}
      <Sheet open={open} onClose={() => setOpen(false)} title={title || label}>
        <View>{options.map(([v, name, sub], i) => <Press key={String(v)} still label={name} state={{ selected: v === value }} onPress={() => { onChange(v); setOpen(false); }} testID={`pick-${v}`} style={[{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.sm }, i < options.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }]}><View style={{ flex: 1 }}><Txt t={v === value ? 'strong' : 'body'}>{name}</Txt>{sub ? <Txt t="small" c="soft">{sub}</Txt> : null}</View>{v === value ? <I.Check size={20} color={C.goldText} /> : null}</Press>)}</View>
      </Sheet>
    </View>
  );
}
const HOURS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`).filter((t) => t >= '05:00' && t <= '22:30');
export function TimePick({ value, none, ...rest }) {
  const list = value && !HOURS.includes(value) ? [...HOURS, value].sort() : HOURS;
  return <Pick value={value || ''} options={[['', none], ...list.map((t) => [t, t12(t)])]} {...rest} />;
}
// "Served from … until …": one item or a whole section, like breakfast.
export function Hours({ from, to, onChange, what }) {
  return (
    <View style={{ gap: S.sm }}>
      <View style={{ flexDirection: 'row', gap: S.md }}>
        <TimePick label="Served from" value={from} none="Any time" onChange={(timeFrom) => onChange({ timeFrom })} style={{ flex: 1 }} testID="time-from" />
        <TimePick label="Served until" value={to} none="Closing time" onChange={(timeTo) => onChange({ timeTo })} style={{ flex: 1 }} testID="time-to" />
      </View>
      {from && to && from >= to ? <Txt t="small" c="bad">The second time is before the first, so {what} could never be ordered.</Txt> : from || to ? <Txt t="small" c="faint">Outside these hours guests see {what} and the hours, but cannot order.</Txt> : null}
    </View>
  );
}
export async function sendNew(opt, onUrl) {
  try {
    const p = await choosePhoto(opt); if (!p) return;
    const list = Array.isArray(p) ? p : [p];
    for (const one of list) { const { url } = await sendPhoto(one); onUrl(url); } // eslint-disable-line no-await-in-loop
    toast(list.length > 1 ? `${list.length} photos added. Press Save when you are ready.` : 'Photo added. Press Save when you are ready.');
  } catch (e) { toast(e.message, 'bad'); }
}
// One photo of the website with everything that can be done with it. `keep`: it can be changed here but not taken away.
export function PhotoBox({ url, crops, onChange, onAdjust, ratio = 1.6, round, hint, name, keep, side = 1400 }) {
  const C = useC();
  const [busy, setBusy] = useState(false); const [link, setLink] = useState(null);
  const pick = async (camera) => { setBusy(true); await sendNew({ camera, side }, onChange); setBusy(false); };
  const good = link !== null && (/^https:\/\/\S+$/.test(link.trim()) || /^\/uploads\/\S+$/.test(link.trim()));
  return (
    <View style={{ gap: S.md }}>
      <Pressable onPress={url ? onAdjust : () => pick(false)} disabled={busy} accessibilityRole="button" accessibilityLabel={url ? `Photo of ${name}. Change its position and zoom` : 'Choose a photo'} testID="photo" style={{ alignSelf: round ? 'center' : 'stretch', width: round ? 180 : undefined, borderRadius: round ? 90 : R.lg, overflow: 'hidden' }}>
        {url ? <SitePhoto uri={url} crops={crops} style={{ width: '100%', aspectRatio: round ? 1 : ratio }} w={960} /> : <View style={{ width: '100%', aspectRatio: round ? 1 : 2.4, borderRadius: round ? 90 : R.lg, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.line, backgroundColor: C.sunk, alignItems: 'center', justifyContent: 'center', gap: S.sm }}><I.Camera size={26} color={C.faint} /><Txt t="small" c="soft">{busy ? 'Sending the photo' : 'No photo yet'}</Txt></View>}
      </Pressable>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <Btn small icon={I.Image} title={url ? 'Another photo' : 'Choose a photo'} busy={busy} onPress={() => { pick(false); }} testID="photo-choose" />
        <Btn small icon={I.Camera} title="Take one" disabled={busy} onPress={() => { pick(true); }} />
        {url ? <Btn small icon={I.Move} title="Position and zoom" onPress={onAdjust} testID="photo-adjust" /> : null}
        <Btn small icon={I.Link} title="Web link" onPress={() => setLink(/^https/.test(url || '') ? url : '')} testID="photo-link" />
        {url && !keep ? <Btn small kind="bad" icon={I.Trash2} title="Remove" label="Remove the photo" onPress={() => onChange('')} testID="photo-remove" /> : null}
      </View>
      {hint ? <Txt t="small" c="faint">{hint}</Txt> : null}
      <Sheet open={link !== null} onClose={() => setLink(null)} title="Photo from a web link" action="Use this photo" actionOff={!good} onAction={() => { onChange(link.trim()); setLink(null); }}>
        <Field label="Address of the photo" value={link || ''} onChangeText={setLink} autoCapitalize="none" autoCorrect={false} keyboardType="url" autoFocus hint="It starts with https:// and must open only the photo itself." error={link && link.length > 8 && !good ? 'This is not an address that starts with https://' : ''} testID="link" />
        {good ? <SitePhoto uri={link.trim()} style={{ width: '100%', aspectRatio: 1.6, borderRadius: R.lg }} /> : null}
      </Sheet>
    </View>
  );
}
// A line she can put in order, open, and see the state of.
export function MoveRow({ grip, image, crops, title, sub, right, onPress, last, testID, off }) {
  const C = useC();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.card }, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }]}>
      {grip ? <View style={{ marginLeft: -S.md }}>{grip}</View> : null}
      <Press still onPress={onPress} label={[title, typeof sub === 'string' ? sub : ''].filter(Boolean).join(', ')} testID={testID} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 60, paddingVertical: S.sm }}>
        {image !== undefined ? <SitePhoto uri={image} crops={crops} w={160} style={{ width: 48, height: 48, borderRadius: 24, opacity: off ? 0.45 : 1 }} /> : null}
        <View style={{ flex: 1, gap: S.xxs }}><Txt t="strong" c={off ? 'soft' : 'ink'} numberOfLines={2}>{title}</Txt>{sub ? <Txt t="small" c="soft" numberOfLines={2}>{sub}</Txt> : null}</View>
        {right}
        {onPress ? <I.ChevronRight size={18} color={C.faint} /> : null}
      </Press>
    </View>
  );
}
export const RemoveBtn = ({ label, onPress, testID }) => { const C = useC(); return <IconBtn icon={I.Trash2} size={18} color={C.bad} label={label} onPress={onPress} testID={testID} />; };
