// The studio's own questions ("Name for this template"), asked in a small native panel.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Row, Sheet, Txt, Field, Icons as I } from '../../ui';
import { answer, put, useLink } from './link';

// The same design was changed on another device while it was open here: she says which one stays.
export function Newer() {
  const q = useLink('newer');
  const end = (v) => { if (!q) return; answer(q.id, v); put('newer', null); };
  return (
    <Sheet open={Boolean(q)} onClose={() => end('copy')} title="Changed on another device">
      <Txt c="soft">{q ? `"${q.name}" was changed on another device while it was open here. What do you want to keep?` : ''}</Txt>
      <View>
        <Row icon={I.Copy} title="Keep both" sub="Mine is saved as a copy" onPress={() => end('copy')} testID="newer-copy" />
        <Row icon={I.Check} title="Keep mine only" sub="The other device's changes are lost" onPress={() => end('mine')} testID="newer-mine" />
        <Row icon={I.RefreshCw} title="Show the other one" sub="My changes since I opened it are lost" onPress={() => end('other')} last testID="newer-other" />
      </View>
    </Sheet>
  );
}
export function Naming() {
  const q = useLink('asking');
  const [v, setV] = useState('');
  useEffect(() => { if (q) setV(q.value || ''); }, [q]);
  const end = (value) => { answer(q.id, value); put('asking', null); };
  return <Sheet open={Boolean(q)} onClose={() => end(null)} title="Give it a name" action="Save it" onAction={() => end(v.trim())} actionOff={!v.trim()}><Field label={q ? q.text.replace(/ \(.*\)|:$/g, '').replace(/:$/, '') : ''} value={v} onChangeText={setV} autoFocus maxLength={80} onSubmitEditing={() => v.trim() && end(v.trim())} testID="naming" /></Sheet>;
}
