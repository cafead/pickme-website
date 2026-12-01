// Messages from customers. Staff answer here; the driver does not chat. Each order has its own thread, and a
// guest can also write before ordering.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, FlatList, TextInput, Linking, StyleSheet, ScrollView, Keyboard } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as api from './api';
import { useApp } from './store';
import { C, clock, ago, shadow } from './theme';
import { Press, Rise, Empty, Small, Btn, Pulse, KeyboardLift } from './ui';

const QUICK = ['On it!', 'Your order is being made now.', 'It leaves the cafe in a few minutes.', 'Our driver is on the way.', 'Sorry for the wait, it is almost ready.', 'Thank you!'];

// Version 1.13: a tab like the others (the bottom bar stays); `pad` is the room the bottom bar takes.
// `switcher` (1.14): the Customers | Team switch of the Chats tab, shown above the list (not inside a conversation).
export default function Chats({ open, thread, onClose, onThread, pad = 0, switcher }) {
  const inset = useSafeAreaInsets();
  const { data, refresh } = useApp();
  const [t, setT] = useState(null);
  const [text, setText] = useState('');
  const list = useRef(null);
  useEffect(() => {
    if (!open || !thread) { setT(null); return undefined; }
    let live = true;
    const load = async () => { try { const r = await api.chat(thread); if (live) setT(r); } catch (e) { /* next time */ } };
    load();
    const timer = setInterval(load, 3500);
    return () => { live = false; clearInterval(timer); refresh(); };
  }, [open, thread, refresh]);
  // The keyboard opens: the newest message stays in view above the typing box.
  useEffect(() => { const k = Keyboard.addListener('keyboardDidShow', () => setTimeout(() => list.current && list.current.scrollToEnd({ animated: true }), 120)); return () => k.remove(); }, []);
  const send = async (v) => {
    const body = (v || text).trim();
    if (!body) return;
    setText('');
    try { setT(await api.chatSend(thread, body)); } catch (e) { setText(body); }
  };
  const row = data.chats.rows.find((x) => x.id === thread);
  const name = thread && /^g-/.test(thread) ? ((t && t.name) || (row && row.name) || 'A guest') : thread;
  const phone = (t && t.phone) || (row && row.phone) || '';
  return (
    <View style={{ flex: 1 }}>
      <KeyboardLift style={{ flex: 1, backgroundColor: C.bg }}>
        <View style={[s.top, { paddingTop: inset.top + 10 }]}>
         <View style={s.topRow}>
          {thread ? <Press testID="chat-back" onPress={() => onThread('')} style={s.back}><Text style={{ color: '#fff', fontSize: 20, fontWeight: '700' }}>‹</Text></Press> : null}
          <View style={{ flex: 1 }}>
            {!thread ? <Text style={{ color: '#D9BF86', fontSize: 13, fontWeight: '600' }}>From customers</Text> : null}
            <Text style={{ color: '#fff', fontSize: thread ? 20 : 26, fontWeight: '800' }}>{thread ? name : 'Messages'}</Text>
            {thread && t && t.name && !/^g-/.test(thread) ? <Text style={{ color: '#D9BF86', fontSize: 13 }}>{t.name}</Text> : null}
          </View>
          {thread && phone ? <Btn small kind="soft" icon="📞" title="Call" onPress={() => Linking.openURL(`tel:${phone}`)} /> : null}
         </View>
          {!thread ? switcher || null : null}
        </View>
        {!thread ? (
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: pad + 30 }}>
            {data.chats.rows.length ? data.chats.rows.map((r, n) => (
              <Rise key={r.id} delay={Math.min(n, 8) * 45}>
                <Press onPress={() => onThread(r.id)} scale={0.98} style={s.row}>
                  <View style={[s.avatar, r.unread && { backgroundColor: C.bad }]}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{(r.name || (r.kind === 'guest' ? 'G' : '#')).slice(0, 1).toUpperCase()}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: C.ink, fontWeight: '800', fontSize: 15 }} numberOfLines={1}>{r.name || (r.kind === 'guest' ? 'A guest' : r.id)}</Text>
                    <Text style={{ color: r.unread ? C.ink : C.muted, fontWeight: r.unread ? '700' : '400', marginTop: 2 }} numberOfLines={2}>{r.last ? `${r.last.from === 'staff' ? 'You: ' : ''}${r.last.text}` : ''}</Text>
                    <Text style={{ color: C.muted, fontSize: 12, marginTop: 2 }} numberOfLines={1}>{r.kind === 'order' ? `Order ${r.id}` : 'Asked before ordering'}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 6 }}>
                    <Small>{ago(r.lastAt)}</Small>
                    {r.unread ? <View style={s.badge}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>{r.unread}</Text></View> : null}
                  </View>
                </Press>
              </Rise>
            )) : <Empty icon="💬" title="No messages" text="When a customer writes from the website or their order page, it shows here and this phone rings." />}
          </ScrollView>
        ) : (
          <>
            <FlatList ref={list} data={(t && t.msgs) || []} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 16, gap: 8 }}
              onContentSizeChange={() => list.current && list.current.scrollToEnd({ animated: true })}
              ListEmptyComponent={<Empty icon="✍️" title="No messages yet" text="Write the first one. The customer sees it on their order page." />}
              renderItem={({ item: m }) => (
                <View style={[s.msg, m.from === 'staff' ? s.me : s.them]}>
                  <Text style={{ color: m.from === 'staff' ? '#fff' : C.ink, fontSize: 15, lineHeight: 21 }}>{m.text}</Text>
                  <Text style={{ color: m.from === 'staff' ? 'rgba(255,255,255,0.75)' : C.muted, fontSize: 11, marginTop: 3, textAlign: 'right' }}>{m.from === 'staff' && m.name ? `${m.name} · ` : ''}{clock(m.at)}</Text>
                </View>
              )} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 8, gap: 8 }} keyboardShouldPersistTaps="handled">
              {QUICK.map((q) => <Press key={q} onPress={() => send(q)} style={s.quick}><Text style={{ color: C.goldDark, fontWeight: '700', fontSize: 13 }}>{q}</Text></Press>)}
            </ScrollView>
            <View style={[s.form, { paddingBottom: pad + 10 }]}>
              <TextInput testID="chat-input" value={text} onChangeText={setText} placeholder="Answer the customer" placeholderTextColor="#B3A794" style={s.input} multiline maxLength={600} />
              <Press testID="chat-send" onPress={() => send()} style={s.send}><Text style={{ color: '#fff', fontSize: 18, fontWeight: '800' }}>➤</Text></Press>
            </View>
          </>
        )}
      </KeyboardLift>
    </View>
  );
}
const s = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  top: { backgroundColor: C.dark, paddingHorizontal: 14, paddingBottom: 14, borderBottomLeftRadius: 22, borderBottomRightRadius: 22 },
  back: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 20, padding: 14, marginBottom: 10, ...shadow },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  badge: { minWidth: 22, height: 22, borderRadius: 11, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  msg: { maxWidth: '82%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  me: { alignSelf: 'flex-end', backgroundColor: C.gold, borderBottomRightRadius: 6 },
  them: { alignSelf: 'flex-start', backgroundColor: '#fff', borderBottomLeftRadius: 6, ...shadow },
  quick: { backgroundColor: C.goldSoft, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  form: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 8, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: C.line },
  input: { flex: 1, maxHeight: 110, backgroundColor: '#FBF8F2', borderWidth: 1.5, borderColor: C.line, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, fontSize: 16, color: C.ink },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
});
