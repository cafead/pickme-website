// One conversation. A new question goes to the bottom; when its answer is there, the question stands at the top of the page so
// she reads the answer from its beginning.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { S } from '../../core/theme';
import { Btn, Load, toast } from '../../ui';
import { askAgain } from './data';
import { Answer, Question } from './Answer';

const PAGE = 30; // turns shown at first

export default function Chat({ id, live, offline }) {
  const [more, setMore] = useState(PAGE);
  const page = useRef(null);
  const asked = useRef(0); // where the newest question stands on the page
  const follow = useRef(true);
  const chat = live.data;
  const busy = Boolean(chat && chat.busy);
  const n = chat ? chat.msgs.length : 0;
  useEffect(() => { follow.current = true; }, [n, id]);
  useEffect(() => {
    if (busy) return undefined;
    const t = setTimeout(() => { if (page.current) page.current.scrollTo({ y: Math.max(0, asked.current - S.md), animated: true }); follow.current = false; }, 80);
    return () => clearTimeout(t);
  }, [busy, id]);
  const again = useCallback((think) => { askAgain(id, think).catch((e) => toast(e.message, 'bad')); }, [id]);
  return (
    <ScrollView ref={page} style={{ flex: 1 }} testID="ask-chat" keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
      onContentSizeChange={() => { if (follow.current && busy && page.current) page.current.scrollToEnd({ animated: true }); }} onScrollBeginDrag={() => { follow.current = false; }}
      contentContainerStyle={{ paddingVertical: S.lg, paddingHorizontal: S.xs, gap: S.xl, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
      <Load of={live} rows={4}>
        {(c) => (
          <>
            {c.msgs.length > more ? <Btn small title="Show earlier questions" onPress={() => setMore(more + PAGE)} style={{ alignSelf: 'center' }} /> : null}
            {c.msgs.slice(-more).map((m, i, all) => {
              const newest = i === all.length - 1 || (i === all.length - 2 && m.role === 'me');
              return m.role === 'me'
                ? <View key={m.id} onLayout={newest ? (e) => { asked.current = e.nativeEvent.layout.y; } : undefined}><Question m={m} /></View>
                : <Answer key={m.id} m={m} chat={c.id} title={(all[i - 1] && all[i - 1].text) || c.title} last={newest} offline={offline} onAgain={again} />;
            })}
          </>
        )}
      </Load>
    </ScrollView>
  );
}
