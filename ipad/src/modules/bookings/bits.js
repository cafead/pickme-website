// Small pieces the pages of this part share.
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Star from 'lucide-react-native/icons/star';
import { S, useC } from '../../core/theme';
import { call, whatsapp } from '../../core/out';
import { act, Btn, Chips, Field, Sheet, Txt, Icons as I } from '../../ui';

// The card beside a list: once shown it stays, also when something new comes in above it. It changes when she chooses
// another (`sel`), goes to another day or filter (`key`), or when it is gone from the list.
export function useStay(list, sel, key, find) {
  const kept = useRef({ key: '', id: '' });
  if (kept.current.key !== key) kept.current = { key, id: '' };
  const b = list.find((x) => x.id === sel) || list.find((x) => x.id === kept.current.id) || find() || null;
  kept.current.id = b ? b.id : '';
  return b;
}

// One fact of a booking: small grey label, the words under it. Nothing when there is nothing to say.
export const Fact = ({ label, text }) => (text ? <View accessible style={{ gap: S.xxs }}><Txt t="tiny" c="faint">{label}</Txt><Txt selectable>{text}</Txt></View> : null);

export function Stars({ n, size = 16, onPick }) {
  const C = useC();
  const one = (i) => <Star size={size} color={i <= n ? C.gold : C.before} fill={i <= n ? C.gold : 'transparent'} strokeWidth={1.8} />;
  if (!onPick) return <View accessible accessibilityLabel={`${n} of 5 stars`} style={{ flexDirection: 'row', gap: S.xxs }}>{[1, 2, 3, 4, 5].map((i) => <React.Fragment key={i}>{one(i)}</React.Fragment>)}</View>;
  return <View style={{ flexDirection: 'row', marginLeft: -S.sm }}>{[1, 2, 3, 4, 5].map((i) => <Pressable key={i} accessibilityRole="button" accessibilityLabel={`${i} ${i === 1 ? 'star' : 'stars'}`} accessibilityState={{ selected: i === n }} onPress={() => onPick(i)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>{one(i)}</Pressable>)}</View>;
}

export const Call = ({ phone, small }) => <Btn small={small} icon={I.Phone} title="Call" label={`Call ${phone}`} onPress={() => act(() => call(phone))} />;

// Writing to a guest. The words are ready, she can change them, and WhatsApp opens with them: she presses Send there herself.
// texts: [[name, words], …]. onOpened runs once WhatsApp was opened.
export function WriteSheet({ open, onClose, to, phone, texts, onOpened }) {
  const [pick, setPick] = useState(texts[0][0]);
  const [text, setText] = useState(texts[0][1]);
  const first = texts[0][0];
  useEffect(() => { if (open) { setPick(texts[0][0]); setText(texts[0][1]); } }, [open, first]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async () => { if (await act(() => whatsapp(phone, text.trim()))) { onClose(); if (onOpened) onOpened(); } };
  return (
    <Sheet open={open} onClose={onClose} title={`Write to ${to}`} action="Open WhatsApp" onAction={send} actionOff={!text.trim()}>
      {texts.length > 1 ? <Chips options={texts.map((t) => t[0])} value={pick} onChange={(v) => { setPick(v); setText(texts.find((t) => t[0] === v)[1]); }} /> : null}
      <Field label="Your message" value={text} onChangeText={setText} multiline testID="write-text" hint={`WhatsApp opens with these words for ${phone}. Nothing is sent before you press Send there.`} />
    </Sheet>
  );
}
