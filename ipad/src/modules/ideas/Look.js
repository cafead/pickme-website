import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { openUrl } from '../../core/out';
import { Btn, SearchBox, Txt, act } from '../../ui';
import { PLACES } from './kinds';

// Four buttons that open a search in Instagram, TikTok, Pinterest or YouTube (their own apps when they are on the iPad).
export function Places({ words }) {
  const q = encodeURIComponent(words.trim());
  if (!q) return <Txt t="small" c="soft">Type words first, then choose where to look.</Txt>;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{PLACES.map(([name, url]) => <Btn key={name} small title={name} onPress={() => act(() => openUrl(url(q)))} style={{ flexGrow: 1, flexBasis: '40%' }} />)}</View>;
}
export default function Look() {
  const [words, setWords] = useState('');
  return <View style={{ gap: S.md }}><SearchBox value={words} onChange={setWords} placeholder="Small cafe garden, Korean latte" /><Places words={words} /></View>;
}
