// Where she writes. The words stay when she looks at another conversation. Dictation is the microphone of the iPad's own keyboard.
import React, { useEffect, useRef, useState } from 'react';
import { Image, TextInput, View } from 'react-native';
import ArrowUp from 'lucide-react-native/icons/arrow-up';
import Square from 'lucide-react-native/icons/square';
import { S, R, T, useC } from '../../core/theme';
import { choosePhoto } from '../../core/photo';
import { newId } from '../../core/format';
import { IconBtn, Press, toast, Txt, Icons as I } from '../../ui';
import { sendQuestion, stopAnswer } from './data';

const kept = new Map(); // half-written questions, by conversation ('' = a new one)

// `said`: the page above has said already why nothing can be asked now.
export default function Box({ id = '', busy, off, said, start, onSent }) {
  const C = useC();
  const [v, setV] = useState(kept.get(id) || { text: '', photo: null, think: false });
  const [on, setOn] = useState(false);
  const [going, setGoing] = useState(false);
  const input = useRef(null);
  const once = useRef(null); // the same question sent again after a lost connection keeps its id, so it is asked once
  const put = (x) => { kept.set(id, { ...(kept.get(id) || { text: '', photo: null, think: false }), ...x }); setV(kept.get(id)); };
  // A starter with a gap to fill ("Write a caption for …") is put here for her to finish.
  useEffect(() => { if (start && start.text) { put({ text: start.text }); if (input.current) input.current.focus(); } }, [start]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = (v.text.trim() || v.photo) && !going && !busy && !off;
  const send = async () => {
    if (!ready) return;
    setGoing(true);
    const mark = `${v.text}|${v.photo ? v.photo.uri : ''}|${v.think}`;
    if (!once.current || once.current.mark !== mark) once.current = { mark, id: newId('q') };
    try {
      const q = { text: v.text.trim(), photo: v.photo, think: v.think };
      const c = await sendQuestion({ ...q, id, once: once.current.id }).catch((e) => {
        if (!id || e.status !== 404) throw e; // deleted on another device: the same words start a new conversation
        toast('That conversation was deleted on another device. This is a new one.');
        return sendQuestion({ ...q, once: `${once.current.id}n` });
      });
      once.current = null; put({ text: '', photo: null, think: false });
      if (onSent) onSent(c);
    } catch (e) { toast(e.message, 'bad'); } finally { setGoing(false); }
  };
  const photo = async (camera) => { try { const p = await choosePhoto({ camera, side: 1400, quality: 0.8 }); if (p) put({ photo: p }); } catch (e) { toast(e.message, 'bad'); } };
  return (
    <View style={{ gap: S.xs }}>
      {off && !said ? <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center', paddingHorizontal: S.xs }}><I.TriangleAlert size={16} color={C.warn} /><Txt t="small" c="warn" style={{ flex: 1 }}>{off}</Txt></View> : null}
      <View style={{ backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1.5, borderColor: on ? C.gold : C.line, padding: S.sm }}>
        {v.photo ? (
          <View style={{ width: 96, margin: S.xs }}>
            <Image source={{ uri: v.photo.uri }} accessibilityLabel="Photo to send" style={{ width: 96, height: 72, borderRadius: R.md, backgroundColor: C.sunk }} />
            <Press onPress={() => put({ photo: null })} label="Take the photo off" hitSlop={10} style={{ position: 'absolute', right: -S.sm, top: -S.sm, width: 26, height: 26, borderRadius: 13, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}><I.X size={14} color={C.card} /></Press>
          </View>
        ) : null}
        <TextInput ref={input} value={v.text} onChangeText={(text) => put({ text })} placeholder={id ? 'Ask more' : 'Ask anything about the cafe, or anything else'} accessibilityLabel="Your question" placeholderTextColor={C.faint} selectionColor={C.gold} keyboardAppearance={C.dark ? 'dark' : 'light'}
          multiline maxLength={8000} submitBehavior="submit" returnKeyType="send" onSubmitEditing={send} onFocus={() => setOn(true)} onBlur={() => setOn(false)} testID="ask-text"
          style={[T.body, { minHeight: 44, maxHeight: 170, paddingHorizontal: S.sm, paddingTop: 11, paddingBottom: S.sm, color: C.ink, lineHeight: undefined, outlineStyle: 'none', textAlignVertical: 'top' }]} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}>
          <IconBtn icon={I.Camera} label="Take a photo to ask about" onPress={() => photo(true)} disabled={going} />
          <IconBtn icon={I.Image} label="Choose a photo to ask about" onPress={() => photo(false)} disabled={going} testID="ask-photo" />
          <Press onPress={() => put({ think: !v.think })} role="switch" label="Think harder. Slower and costs more, for hard questions" state={{ checked: v.think }} testID="ask-think"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: S.md, borderRadius: R.md, backgroundColor: v.think ? C.goldSoft : 'transparent' }}>
            <I.Lightbulb size={18} color={v.think ? C.goldText : C.soft} strokeWidth={1.9} /><Txt t="small" c={v.think ? 'goldText' : 'soft'} style={{ fontWeight: '600' }}>{v.think ? 'Thinking harder' : 'Think harder'}</Txt>
          </Press>
          <View style={{ flex: 1 }} />
          {busy
            ? <Press onPress={() => stopAnswer(id).catch((e) => toast(e.message, 'bad'))} label="Stop the answer" testID="ask-stop" style={{ width: 44, height: 44, borderRadius: R.md, alignItems: 'center', justifyContent: 'center', backgroundColor: C.sunk }}><Square size={16} color={C.ink} fill={C.ink} /></Press>
            : <Press onPress={send} disabled={!ready} label="Send the question" testID="ask-send" style={{ width: 44, height: 44, borderRadius: R.md, alignItems: 'center', justifyContent: 'center', backgroundColor: C.goldFill }}><ArrowUp size={22} color={C.onGold} strokeWidth={2.4} /></Press>}
        </View>
      </View>
    </View>
  );
}
