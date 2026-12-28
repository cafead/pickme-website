// A question with ready answers, asked from anywhere in Billing:
//   const why = await choose({ title: 'Why?', options: ['Tapped by mistake'], other: 'Another reason' });   null = she closed it
// Every page of Billing has one <ChoiceHost/>; the page in front asks.
import React, { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { S } from '../../core/theme';
import { Btn, Field, Sheet, Txt } from '../../ui';

let hosts = [];
let closedAt = 0;
export async function choose(q) {
  // iPadOS does not open a panel while another one is still sliding away.
  const wait = Platform.OS === 'web' ? 0 : 600 - (Date.now() - closedAt);
  if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
  const show = hosts[hosts.length - 1];
  return show ? new Promise((done) => show({ ...q, done })) : null;
}
export const asking = () => hosts.some((h) => h.open);

export function ChoiceHost() {
  const [q, setQ] = useState(null);
  const [own, setOwn] = useState('');
  useEffect(() => {
    const show = (next) => { show.open = true; setOwn(''); setQ(next); };
    hosts = [...hosts, show];
    return () => { hosts = hosts.filter((h) => h !== show); };
  }, []);
  const answer = (v) => { hosts.forEach((h) => { h.open = false; }); closedAt = Date.now(); setQ(null); q.done(v); };
  return (
    <Sheet open={q} onClose={() => answer(null)} title={q ? q.title : ''}>
      {q ? (
        <>
          {q.text ? <Txt c="soft">{q.text}</Txt> : null}
          <View style={{ gap: S.sm }}>{(q.options || []).map((o) => <Btn key={o} title={o} kind={o === q.bad ? 'bad' : 'plain'} onPress={() => answer(o)} style={{ minHeight: 52 }} />)}</View>
          {q.other ? (
            <View style={{ gap: S.sm }}>
              <Field label={q.other} value={own} onChangeText={setOwn} maxLength={120} returnKeyType="done" onSubmitEditing={() => own.trim() && answer(own.trim())} testID="choice-other" />
              <Btn kind="main" title={q.otherYes || 'Use this reason'} disabled={!own.trim()} onPress={() => answer(own.trim())} />
            </View>
          ) : null}
        </>
      ) : null}
    </Sheet>
  );
}
