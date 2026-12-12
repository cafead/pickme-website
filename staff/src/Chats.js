// Messages from customers. Staff answer here; the driver does not chat. Each order has its own thread, and a
// guest can also write before ordering.
import React, { useCallback, useState } from 'react';
import { View, Text, Linking, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as api from './api';
import { useApp } from './store';
import { C, ago, shadow, themed } from './theme';
import { Press, Rise, Empty, Small, Btn, Seg, useToast } from './ui';
import ChatRoom from './ChatRoom';
import { Ticks } from './ChatBits';

const QUICK = ['On it!', 'Your order is being made now.', 'It leaves the cafe in a few minutes.', 'Our driver is on the way.', 'Sorry for the wait, it is almost ready.', 'Thank you!'];
// The customers' chat as ChatRoom draws it: every message is from a customer's chat (an old `photo` is the photo the
// customer sent), and a cafe message written by another staff member says who wrote it.
const shape = (v) => (v && v.msgs ? { ...v, msgs: v.msgs.map((m) => ({ ...m, fromCustomer: true, ...(m.from === 'staff' && !m.mine ? { byLine: m.name || 'Pick Me Cafe' } : {}) })) } : v);

// Version 1.13: a tab like the others (the bottom bar stays); `pad` is the room the bottom bar takes.
// `switcher` (1.14): the Customers | Team switch of the Chats tab, shown above the list (not inside a conversation).
// Next build (owner, 5 Dec 2026): the conversation is ChatRoom.js (like WhatsApp; customers see "Cafe usually replies
// in a few minutes", never who is online or typing).
export default function Chats({ open, thread, onClose, onThread, pad = 0, switcher }) {
  const inset = useSafeAreaInsets();
  const { data, refresh, session } = useApp();
  const [t, setT] = useState(null);
  const [past, setPast] = useState(null); // version 2.0: closed chats (null = the open list is shown)
  const toast = useToast();
  const owner = session && session.role === 'admin';
  const showPast = async (on) => { if (!on) return setPast(null); setPast([]); try { setPast((await api.pastChats()).rows || []); } catch (e) { setPast([]); } };
  // Version 2.0 (owner, 1 Dec 2026): a chat that is sorted out is closed: it leaves the list and waits under "Past
  // chats"; it comes back here by itself when the customer writes again.
  const closeIt = async () => { try { await api.closeChat(thread); toast('Chat closed. It comes back if the customer writes again.'); onThread(''); refresh(); } catch (e) { toast(e.message, 'bad'); } };
  const reopen = async () => { try { await api.closeChat(thread, true); toast('Chat open again'); refresh(); setPast(null); } catch (e) { toast(e.message, 'bad'); } };
  const load = useCallback(async () => shape(await api.chat(thread)), [thread]);
  const post = useCallback(async (body) => { const v = shape(await api.chatPost(thread, body)); refresh(); return v; }, [thread, refresh]);
  const react = useCallback(async (m, e) => shape(await api.chatReact(thread, m.id, e)), [thread]);
  const act = useCallback(async (m, a, body) => { const v = await api.chatAct(thread, m.id, a, body); return a === 'info' ? v : shape(v); }, [thread]);
  const mute = useCallback(async (on) => { await api.chatMute(thread, on); refresh(); }, [thread, refresh]);
  const onView = useCallback((v) => setT(v), []);
  const row = data.chats.rows.find((x) => x.id === thread);
  const name = thread && /^g-/.test(thread) ? ((t && t.name) || (row && row.name) || 'A guest') : thread;
  const phone = (t && t.phone) || (row && row.phone) || '';
  const whoOf = (m) => (m.from === 'staff' ? (m.mine ? 'You' : m.name || 'Pick Me Cafe') : ((t && t.name) || 'Customer'));
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={[s.top, { paddingTop: inset.top + 10 }]}>
        <View style={s.topRow}>
          {thread ? <Press testID="chat-back" onPress={() => onThread('')} style={s.back}><Text style={{ color: '#fff', fontSize: 20, fontWeight: '700' }}>‹</Text></Press> : null}
          <View style={{ flex: 1 }}>
            {!thread ? <Text style={{ color: '#D9BF86', fontSize: 13, fontWeight: '600' }}>From customers</Text> : null}
            <Text style={{ color: '#fff', fontSize: thread ? 20 : 26, fontWeight: '800' }} numberOfLines={1}>{thread ? name : past ? 'Past chats' : 'Messages'}</Text>
            {thread && t && t.name && !/^g-/.test(thread) ? <Text style={{ color: '#D9BF86', fontSize: 13 }} numberOfLines={1}>{t.name}</Text> : null}
          </View>
          {!thread ? <Press testID="past-chats" onPress={() => showPast(!past)} style={s.pastBtn} scale={0.94} accessibilityRole="button" accessibilityLabel={past ? 'Show open chats' : 'Show past chats'}><Text style={s.pastT}>{past ? 'Open chats' : `Past${data.chats.pastCount ? ` · ${data.chats.pastCount}` : ''}`}</Text></Press> : null}
          {thread && phone ? <Btn small kind="soft" icon="📞" title="Call" onPress={() => Linking.openURL(`tel:${phone}`)} /> : null}
          {thread && t ? (t.closed ? <Btn small kind="soft" title="Open again" onPress={reopen} /> : <Btn testID="chat-close" small kind="soft" icon="✓" title="Close" onPress={closeIt} />) : null}
        </View>
        {!thread ? switcher || null : null}
        {/* Build of 9 Dec 2026 (owner): no wide Open / Past bar; past chats behind a small button in the top right corner. */}
      </View>
      {!thread ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: pad + 30 }}>
          {(past || data.chats.rows).length ? (past || data.chats.rows).map((r, n) => (
            <Rise key={r.id} delay={Math.min(n, 8) * 45}>
              <Press onPress={() => onThread(r.id)} scale={0.98} style={s.row}>
                <View style={[s.avatar, r.unread && !r.muted && { backgroundColor: C.bad }]}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{(r.name || (r.kind === 'guest' ? 'G' : '#')).slice(0, 1).toUpperCase()}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.ink, fontWeight: '800', fontSize: 15 }} numberOfLines={1}>{r.name || (r.kind === 'guest' ? 'A guest' : r.id)}{r.muted ? '  🔕' : ''}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
                    {r.last && r.last.from === 'staff' ? <Ticks tick={r.last.tick} /> : null}
                    <Text style={{ flex: 1, color: r.unread ? C.ink : C.muted, fontWeight: r.unread ? '700' : '400', marginLeft: r.last && r.last.from === 'staff' ? 4 : 0 }} numberOfLines={2}>{r.last ? `${r.last.from === 'staff' ? 'You: ' : ''}${r.last.text}` : ''}</Text>
                  </View>
                  <Text style={{ color: C.muted, fontSize: 12, marginTop: 2 }} numberOfLines={1}>{r.kind === 'order' ? `Order ${r.id}` : 'Asked before ordering'}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <Small>{ago(r.lastAt)}</Small>
                  {r.unread ? <View style={[s.badge, r.muted && { backgroundColor: C.muted }]}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>{r.unread}</Text></View> : null}
                </View>
              </Press>
            </Rise>
          )) : past ? <Empty icon="🗂" title="No past chats" text="Chats you close are kept here for 14 days." /> : <Empty icon="💬" title="No open chats" text="When a customer writes from the website or the app, it shows here and this phone rings." />}
        </ScrollView>
      ) : (
        <ChatRoom key={thread} active={open} roomKey={`cust:${thread}`} where="cust" forwardFrom={`cust:${thread}`}
          load={load} post={post} react={react} act={act} mute={mute} onView={onView}
          statusOf={() => (t && t.kind === 'order' ? `Order ${thread}` : 'Asked before ordering')}
          isMine={(m) => m.from === 'staff'} whoOf={whoOf} showHead={false} dark mineColor={C.gold} quick={QUICK}
          canDelAll={(m, mine) => mine && (m.mine || owner)} pad={pad} placeholder="Answer the customer"
          empty={{ icon: '✍️', text: 'Write the first one. The customer sees it on their order page.' }} />
      )}
    </View>
  );
}
const s = themed(() => ({
  pastBtn: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(217,191,134,0.55)', alignItems: 'center', justifyContent: 'center' },
  pastT: { color: '#F3E9D2', fontSize: 13, fontWeight: '700' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  top: { backgroundColor: C.dark, paddingHorizontal: 14, paddingBottom: 14, borderBottomLeftRadius: 22, borderBottomRightRadius: 22 },
  back: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 20, padding: 14, marginBottom: 10, ...shadow },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  badge: { minWidth: 22, height: 22, borderRadius: 11, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
}));
