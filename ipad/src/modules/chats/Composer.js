// Where she types. Return sends when a keyboard is attached to the iPad and makes a new line on the glass one; the button
// always sends. A quick answer goes at once, as in the staff app. What is typed is kept for each chat until it is sent.
import React, { useEffect, useRef, useState } from 'react';
import { Image, Platform, ScrollView, TextInput, View } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { IconBtn, Press, Txt, Icons as I } from '../../ui';
import { R, S, T, styles, useC } from '../../core/theme';
import { size } from './words';
import { draftOf, keepDraft } from './outbox';
import { kindOf, typing } from './rooms';
import { Reply } from './icons';
import Recorder from './Recorder';

const web = Platform.OS === 'web';
const QUICK = ['On it!', 'Your order is being made now.', 'It leaves the cafe in a few minutes.', 'Our rider is on the way.', 'Sorry for the wait, it is almost ready.', 'Thank you!'];
const SHORTCUTS = 150; // with a keyboard attached iPadOS shows only its bar of shortcuts, never taller than this

export default function Composer({ room, names, reply, editing, tray, setTray, onDrop, onAttach, onSend, onVoice }) {
  const C = useC(); const s = useS(); const input = useRef(null); const plus = useRef(null);
  const [text, setText] = useState(() => draftOf(room));
  const hard = useKeyboardState((k) => k.isVisible && k.height > 0 && k.height <= SHORTCUTS); // the small floating keyboard tells no height
  const quiet = useRef(0); // the microphone takes the place of Send at once: a double tap must not start it
  const before = useRef(null); // what was being typed when an edit began
  useEffect(() => {
    if (editing) { before.current = text; setText(editing.text || ''); } else if (before.current !== null) setText(before.current);
    if (editing || reply) input.current && input.current.focus();
    if (!editing) before.current = null;
  }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (reply && input.current) input.current.focus(); }, [reply]);
  useEffect(() => () => typing(room, false), [room]);
  const type = (t) => { setText(t); if (!editing) keepDraft(room, t); typing(room, Boolean(t.trim())); };
  const ready = Boolean(text.trim() || tray.pics.length || tray.file);
  const send = () => { const t = text.trim(); if (!ready || (editing && !t)) return; onSend(t); quiet.current = Date.now() + 600; setText(''); if (!editing) keepDraft(room, ''); else before.current = draftOf(room); typing(room, false); };
  const key = (e) => { const n = e.nativeEvent; if (web && n.key === 'Enter' && !n.shiftKey && !n.isComposing) { e.preventDefault(); send(); } };
  const at = /(?:^|\s)@([\p{L}\p{N}_.-]*)$/u.exec(text); // a name being typed at the end
  const found = at && names.length ? names.filter((n) => n.toLowerCase().startsWith(at[1].toLowerCase())).slice(0, 8) : [];
  const attached = tray.pics.length > 0 || tray.file;
  const bar = editing ? { Icon: I.Pencil, name: 'Changing your message', text: editing.text } : reply ? { Icon: Reply, name: `Answer to ${reply.name}`, text: reply.text } : null;
  return (
    <View style={s.all}>
      {found.length ? <Strip>{found.map((n) => <Chip key={n} text={`@${n}`} onPress={() => { type(`${text.slice(0, text.length - at[1].length)}${n} `); input.current.focus(); }} />)}</Strip>
        : kindOf(room) === 'cust' && !text && !attached && !bar ? <Strip>{QUICK.map((q) => <Chip key={q} text={q} onPress={() => onSend(q)} />)}</Strip> : null}
      {bar ? (
        <View style={s.bar}><bar.Icon size={18} color={C.goldText} /><View style={{ flex: 1 }}><Txt t="tiny" c="goldText" style={{ fontWeight: '700' }}>{bar.name}</Txt><Txt t="small" c="soft" numberOfLines={1}>{bar.text}</Txt></View><IconBtn icon={I.X} size={18} label={editing ? 'Stop changing it' : 'Do not answer this one'} onPress={onDrop} /></View>
      ) : null}
      {attached ? (
        <Strip>
          {tray.pics.map((p) => <View key={p.uri}><Image source={{ uri: p.uri }} style={s.thumb} accessibilityLabel="A photo to send" /><Off label="Take this photo out" onPress={() => setTray({ ...tray, pics: tray.pics.filter((q) => q !== p) })} /></View>)}
          {tray.file ? <View><View style={s.file}><I.FileText size={20} color={C.goldText} /><View style={{ maxWidth: 180 }}><Txt t="small" numberOfLines={1} style={{ fontWeight: '600' }}>{tray.file.name}</Txt><Txt t="tiny" c="soft">{size(tray.file.size)}</Txt></View></View><Off label="Take this file out" onPress={() => setTray({ ...tray, file: null })} /></View> : null}
        </Strip>
      ) : null}
      <View style={s.row}>
        {editing ? null : <View ref={plus} collapsable={false}><IconBtn icon={I.Plus} size={24} label="Add photos, a file or a place" testID="attach" onPress={() => plus.current.measureInWindow((x, y, width, height) => onAttach({ x, y, width, height }))} /></View>}
        <Recorder quiet={quiet} idle={!ready && !editing} onVoice={onVoice}>
          <TextInput ref={input} value={text} onChangeText={type} multiline onKeyPress={key} submitBehavior={hard && !web ? 'submit' : 'newline'} onSubmitEditing={web ? undefined : send} testID="say"
            rows={web ? Math.min(6, text.split('\n').length) : undefined} placeholder={attached ? 'Add some words' : 'Message'} accessibilityLabel="Message" placeholderTextColor={C.faint} selectionColor={C.gold} keyboardAppearance={C.dark ? 'dark' : 'light'} maxFontSizeMultiplier={1.6} style={[T.body, s.input]} />
        </Recorder>
        {ready || editing ? <Press label={editing ? 'Save the change' : 'Send'} disabled={!ready} onPress={send} testID="send" style={s.send}>{editing ? <I.Check size={22} color={C.onGold} strokeWidth={2.4} /> : <I.ArrowUp size={22} color={C.onGold} strokeWidth={2.4} />}</Press> : null}
      </View>
    </View>
  );
}
const Strip = ({ children }) => <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: S.sm, paddingHorizontal: S.md, paddingTop: S.sm }}>{children}</ScrollView>;
const Chip = ({ text, onPress }) => { const s = useS(); return <Press label={text} hitSlop={4} onPress={onPress} style={s.chip}><Txt t="small" c="soft" style={{ fontWeight: '600' }} maxFontSizeMultiplier={1.3}>{text}</Txt></Press>; };
const Off = ({ label, onPress }) => { const s = useS(); const C = useC(); return <Press label={label} hitSlop={10} onPress={onPress} style={s.off}><I.X size={14} color={C.card} strokeWidth={2.6} /></Press>; };
const useS = styles((C) => ({
  all: { backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: S.xs, padding: S.sm },
  input: { flex: 1, minHeight: 44, maxHeight: 140, paddingHorizontal: S.lg, paddingTop: 11, paddingBottom: 11, borderRadius: R.lg + 4, backgroundColor: C.sunk, color: C.ink, outlineStyle: 'none' },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: C.goldFill },
  chip: { minHeight: 38, justifyContent: 'center', paddingHorizontal: S.md, borderRadius: R.pill, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  bar: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingLeft: S.lg, paddingRight: S.sm, paddingTop: S.xs },
  thumb: { width: 72, height: 72, borderRadius: R.md, backgroundColor: C.sunk },
  file: { height: 72, flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingHorizontal: S.md, paddingRight: S.xxl, borderRadius: R.md, backgroundColor: C.sunk },
  off: { position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: R.md, alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft },
}));
