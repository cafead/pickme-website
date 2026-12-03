// Messages from customers. Staff answer here; the driver does not chat. Each order has its own thread, and a
// guest can also write before ordering.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, FlatList, TextInput, Linking, StyleSheet, ScrollView, Keyboard, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as api from './api';
import { useApp } from './store';
import { C, clock, ago, shadow, themed } from './theme';
import { Press, Rise, Empty, Small, Btn, Pulse, KeyboardLift, Seg, useToast } from './ui';
import { Swipe, Quote, Reacts, ReplyBar, HoldSheet, WhoSheet } from './ChatBits';

const QUICK = ['On it!', 'Your order is being made now.', 'It leaves the cafe in a few minutes.', 'Our driver is on the way.', 'Sorry for the wait, it is almost ready.', 'Thank you!'];

// Version 1.13: a tab like the others (the bottom bar stays); `pad` is the room the bottom bar takes.
// `switcher` (1.14): the Customers | Team switch of the Chats tab, shown above the list (not inside a conversation).
export default function Chats({ open, thread, onClose, onThread, pad = 0, switcher }) {
  const inset = useSafeAreaInsets();
  const { data, refresh } = useApp();
  const [t, setT] = useState(null);
  const [text, setText] = useState('');
  const [past, setPast] = useState(null); // version 2.0: closed chats (null = the open list is shown)
  const toast = useToast();
  const list = useRef(null);
  const input = useRef(null);
  // Version 2.0.1: reply with a quote and emoji reactions, as in the team chat.
  const [reply, setReply] = useState(null);
  const [hold, setHold] = useState(null);
  const [who, setWho] = useState(null);
  useEffect(() => { setReply(null); }, [thread]);
  const showPast = async (on) => { if (!on) return setPast(null); setPast([]); try { setPast((await api.pastChats()).rows || []); } catch (e) { setPast([]); } };
  // Version 2.0 (owner, 1 Dec 2026): a chat that is sorted out is closed: it leaves the list and waits under "Past
  // chats"; it comes back here by itself when the customer writes again.
  const closeIt = async () => { try { await api.closeChat(thread); toast('Chat closed. It comes back if the customer writes again.'); onThread(''); refresh(); } catch (e) { toast(e.message, 'bad'); } };
  const reopen = async () => { try { await api.closeChat(thread, true); toast('Chat open again'); refresh(); setPast(null); } catch (e) { toast(e.message, 'bad'); } };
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
    const rep = v ? null : reply;
    setText(''); if (!v) setReply(null);
    try { setT(await api.chatSend(thread, body, rep && rep.id)); } catch (e) { setText(body); setReply(rep); }
  };
  const react = async (m, e) => { setHold(null); setWho(null); try { setT(await api.chatReact(thread, m.id, e)); } catch (err) { toast(err.message, 'bad'); } };
  const startReply = (m) => { setHold(null); setReply(m); setTimeout(() => input.current && input.current.focus(), 80); };
  const jump = (mid) => { const i = ((t && t.msgs) || []).findIndex((v) => v.id === mid); if (i < 0) { toast('That message is too old to show here.'); return; } try { list.current.scrollToIndex({ index: i, animated: true, viewPosition: 0.3 }); } catch (e) { /* not drawn yet */ } };
  const whoOf = (m) => (m.from === 'staff' ? (m.name || 'Pick Me Cafe') : ((t && t.name) || 'Customer'));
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
          {thread && t ? (t.closed ? <Btn small kind="soft" title="Open again" onPress={reopen} /> : <Btn testID="chat-close" small kind="soft" icon="✓" title="Close" onPress={closeIt} />) : null}
         </View>
          {!thread ? switcher || null : null}
          {!thread ? <Seg style={{ marginTop: 8 }} value={past ? 'past' : 'open'} onChange={(v) => showPast(v === 'past')} items={[{ key: 'open', label: 'Open', count: data.chats.unread }, { key: 'past', label: `Past chats${data.chats.pastCount ? ` (${data.chats.pastCount})` : ''}` }]} /> : null}
        </View>
        {!thread ? (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: pad + 30 }}>
            {(past || data.chats.rows).length ? (past || data.chats.rows).map((r, n) => (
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
            )) : past ? <Empty icon="🗂" title="No past chats" text="Chats you close are kept here for 14 days." /> : <Empty icon="💬" title="No open chats" text="When a customer writes from the website or the app, it shows here and this phone rings." />}
          </ScrollView>
        ) : (
          <>
            <FlatList keyboardShouldPersistTaps="handled" ref={list} data={(t && t.msgs) || []} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 16, gap: 8 }}
              onContentSizeChange={() => list.current && list.current.scrollToEnd({ animated: true })}
              ListEmptyComponent={<Empty icon="✍️" title="No messages yet" text="Write the first one. The customer sees it on their order page." />}
              onScrollToIndexFailed={(info) => setTimeout(() => { try { list.current.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.3 }); } catch (e) { /* give up */ } }, 250)}
              renderItem={({ item: m }) => (
                <Swipe onReply={() => startReply(m)} onHold={() => setHold(m)} style={{ maxWidth: '82%', alignSelf: m.from === 'staff' ? 'flex-end' : 'flex-start' }}>
                <View style={[s.msg, m.from === 'staff' ? s.me : s.them]}>
                  <Quote reply={m.reply} dark={m.from === 'staff'} onPress={() => m.reply && jump(m.reply.id)} />
                  {m.photo ? <Press onPress={() => Linking.openURL(api.BASE + m.photo)} scale={0.98}><Image source={{ uri: api.BASE + m.photo }} style={s.photo} resizeMode="cover" /></Press> : null}
                  {m.photoGone ? <Text style={{ color: C.muted, fontSize: 13, fontStyle: 'italic' }}>📷 Photo removed after 5 days</Text> : null}
                  {m.text ? <Text style={{ color: m.from === 'staff' ? '#fff' : C.ink, fontSize: 15, lineHeight: 21 }}>{m.text}</Text> : null}
                  <Text style={{ color: m.from === 'staff' ? 'rgba(255,255,255,0.75)' : C.muted, fontSize: 11, marginTop: 3, textAlign: 'right' }}>{m.from === 'staff' && m.name ? `${m.name} · ` : ''}{clock(m.at)}</Text>
                </View>
                <Reacts list={m.reacts} right={m.from === 'staff'} onPress={() => setWho(m)} />
                </Swipe>
              )} />
            <ReplyBar reply={reply && { who: whoOf(reply), text: reply.text }} onClose={() => setReply(null)} />
            {/* 2.0.2 (owner, 3 Dec 2026): the chips showed empty on the owner's phone (large text): they keep their height, a
                border and a strong text colour, and the text never grows past 1.3 times. */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 8, gap: 8, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
              {QUICK.map((q) => <Press key={q} testID="chat-quick" onPress={() => send(q)} style={s.quick}><Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={s.quickText}>{q}</Text></Press>)}
            </ScrollView>
            <View style={[s.form, { paddingBottom: pad + 10 }]}>
              <TextInput ref={input} testID="chat-input" value={text} onChangeText={setText} placeholder="Answer the customer" placeholderTextColor="#B3A794" style={s.input} multiline maxLength={600} />
              <Press testID="chat-send" onPress={() => send()} style={s.send}><Text style={{ color: '#fff', fontSize: 18, fontWeight: '800' }}>➤</Text></Press>
            </View>
          </>
        )}
      </KeyboardLift>
      <HoldSheet msg={hold && { who: whoOf(hold), text: hold.text, reacts: hold.reacts }} onClose={() => setHold(null)} onReact={(e) => react(hold, e)} onReply={() => startReply(hold)} />
      <WhoSheet msg={who} onClose={() => setWho(null)} onReact={(e) => react(who, e)} />
    </View>
  );
}
const s = themed(() => ({
  photo: { width: 220, height: 220, borderRadius: 12, marginBottom: 4, backgroundColor: C.line },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  top: { backgroundColor: C.dark, paddingHorizontal: 14, paddingBottom: 14, borderBottomLeftRadius: 22, borderBottomRightRadius: 22 },
  back: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 20, padding: 14, marginBottom: 10, ...shadow },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  badge: { minWidth: 22, height: 22, borderRadius: 11, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  msg: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  me: { backgroundColor: C.gold, borderBottomRightRadius: 6 },
  them: { backgroundColor: C.card, borderBottomLeftRadius: 6, ...shadow },
  quick: { backgroundColor: C.goldSoft, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9, minHeight: 38, justifyContent: 'center', borderWidth: 1, borderColor: C.gold, flexShrink: 0 },
  quickText: { color: C.ink, fontWeight: '700', fontSize: 13, includeFontPadding: false },
  form: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 8, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line },
  input: { flex: 1, maxHeight: 110, backgroundColor: '#FBF8F2', borderWidth: 1.5, borderColor: C.line, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, fontSize: 16, color: C.ink },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
}));
