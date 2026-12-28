// Finding words in this chat: how many, and up and down between them. The newest is shown first.
import React, { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { IconBtn, Txt, Icons as I } from '../../ui';
import { R, S, T, useC } from '../../core/theme';
import { lineOf } from './words';

export default function SearchBar({ msgs, value, onChange, onGo, onClose }) {
  const C = useC(); const [n, setN] = useState(0); const find = value.trim().toLowerCase();
  const hits = find ? msgs.filter((m) => m.id && `${lineOf(m)} ${m.name || ''}`.toLowerCase().includes(find)).map((m) => m.id).reverse() : [];
  useEffect(() => { setN(0); if (!hits.length) return undefined; const t = setTimeout(() => onGo(hits[0]), 250); return () => clearTimeout(t); }, [find]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = (by) => { const to = (n + by + hits.length) % hits.length; setN(to); onGo(hits[to]); };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs, padding: S.sm, paddingLeft: S.lg, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.line }}>
      <TextInput autoFocus value={value} onChangeText={onChange} placeholder="Find in this chat" accessibilityLabel="Find in this chat" placeholderTextColor={C.faint} autoCorrect={false} returnKeyType="search" onSubmitEditing={() => hits.length && step(1)} submitBehavior="submit" testID="find-text" style={[T.body, { flex: 1, minHeight: 44, paddingHorizontal: S.md, borderRadius: R.md, backgroundColor: C.sunk, color: C.ink, lineHeight: undefined, outlineStyle: 'none' }]} />
      <Txt t="small" c="soft" center style={{ minWidth: 62, fontVariant: ['tabular-nums'] }} accessibilityLiveRegion="polite">{!find ? '' : hits.length ? `${n + 1} of ${hits.length}` : 'None'}</Txt>
      <IconBtn icon={I.ChevronUp} label="Older" disabled={hits.length < 2} onPress={() => step(1)} testID="find-older" />
      <IconBtn icon={I.ChevronDown} label="Newer" disabled={hits.length < 2} onPress={() => step(-1)} testID="find-newer" />
      <IconBtn icon={I.X} label="Close the search" onPress={onClose} />
    </View>
  );
}
