// The studio's own questions ("Name for this template"), asked in a small native panel.
import React, { useEffect, useState } from 'react';
import { Field, Sheet } from '../../ui';
import { answer, put, useLink } from './link';

export function Naming() {
  const q = useLink('asking');
  const [v, setV] = useState('');
  useEffect(() => { if (q) setV(q.value || ''); }, [q]);
  const end = (value) => { answer(q.id, value); put('asking', null); };
  return <Sheet open={Boolean(q)} onClose={() => end(null)} title="Give it a name" action="Save it" onAction={() => end(v.trim())} actionOff={!v.trim()}><Field label={q ? q.text.replace(/ \(.*\)|:$/g, '').replace(/:$/, '') : ''} value={v} onChangeText={setV} autoFocus maxLength={80} onSubmitEditing={() => v.trim() && end(v.trim())} testID="naming" /></Sheet>;
}
