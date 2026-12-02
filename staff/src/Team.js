// The team's own chat (version 1.13): every staff member, the rider and the owner in one room. It has nothing to do
// with Messages (customers): nothing written here is ever shown to a customer.
//
// Version 2.0.1 (owner, 2 Dec 2026):
// - Private chats: the owner writes to EACH staff member (and the rider) on their own; staff and the rider can write
//   privately ONLY to the owner. The chips under the title choose the room: "Everyone" (the team) or a private chat.
//   The server refuses staff-to-staff private messages, so the app only ever offers the owner's chat to staff.
// - Like WhatsApp: swipe a message to the right (or hold it) to reply with a quote; hold a message to react with an
//   emoji (one per person; the same one again takes it off); tap a reaction to see who reacted; tap a quote to jump to
//   the message it answers.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, FlatList, TextInput, StyleSheet, Keyboard, ScrollView, Animated, PanResponder } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as api from './api';
import { useApp } from './store';
import { C, clock, shadow, themed } from './theme';
import { Press, Empty, Avatar, KeyboardLift, Sheet, Btn, Small, useToast } from './ui';

const NP_DAY = (iso) => new Date(Date.parse(iso) + 345 * 60e3).toISOString().slice(0, 10);
const dayName = (iso) => {
  const d = NP_DAY(iso); const today = NP_DAY(new Date().toISOString()); const yest = NP_DAY(new Date(Date.now() - 86400e3).toISOString());
  return d === today ? 'Today' : d === yest ? 'Yesterday' : new Date(Date.parse(iso) + 345 * 60e3).toUTCString().slice(0, 11);
};
const ROLE = { owner: 'Owner', rider: 'Rider', staff: '' };
const QUICK = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const first = (n) => String(n || '').split(' ')[0];

// One message bubble. A swipe to the right (past about a thumb's width) starts a reply, as on WhatsApp.
function Bubble({ m, head, onReply, onHold, onReacts, onQuote }) {
  const x = useRef(new Animated.Value(0)).current;
  const fired = useRef(false);
  const pan = useRef(PanResponder.create({
    // Only a clear sideways swipe to the right: the list still scrolls up and down.
    onMoveShouldSetPanResponder: (e, g) => g.dx > 12 && Math.abs(g.dy) < 10,
    onPanResponderGrant: () => { fired.current = false; },
    onPanResponderMove: (e, g) => { const v = Math.max(0, Math.min(g.dx, 90)); x.setValue(v); if (v >= 64 && !fired.current) { fired.current = true; } },
    onPanResponderRelease: () => { if (fired.current) onReply(m); Animated.spring(x, { toValue: 0, useNativeDriver: true, speed: 20, bounciness: 6 }).start(); },
    onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
  })).current;
  const hint = x.interpolate({ inputRange: [0, 64], outputRange: [0, 1], extrapolate: 'clamp' });
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end', justifyContent: m.mine ? 'flex-end' : 'flex-start' }}>
      <Animated.Text style={[s.replyHint, { opacity: hint }]}>↩</Animated.Text>
      {!m.mine ? <View style={{ width: 32 }}>{head ? <Avatar uri={m.photo ? api.imageUrl(m.photo) : ''} name={m.name} size={32} /> : null}</View> : null}
      <Animated.View {...pan.panHandlers} style={{ maxWidth: '78%', transform: [{ translateX: x }] }}>
        <Press quiet scale={0.98} onLongPress={() => onHold(m)} delayLongPress={320} style={[s.msg, m.mine ? s.me : s.them]}>
          {head ? <Text style={s.name}>{m.name}{ROLE[m.role] && ROLE[m.role] !== m.name ? ` · ${ROLE[m.role]}` : ''}</Text> : null}
          {m.reply ? (
            <Press quiet scale={0.98} onPress={() => onQuote(m.reply.id)} style={[s.quote, m.mine ? s.quoteMe : s.quoteThem]}>
              <Text style={[s.quoteName, m.mine && { color: '#E8CF95' }]} numberOfLines={1}>{m.reply.mine ? 'You' : m.reply.name}</Text>
              <Text style={{ color: m.mine ? 'rgba(255,255,255,0.85)' : C.muted, fontSize: 13 }} numberOfLines={2}>{m.reply.text}</Text>
            </Press>
          ) : null}
          <Text style={{ color: m.mine ? '#fff' : C.ink, fontSize: 15, lineHeight: 21 }}>{m.text}</Text>
          <Text style={{ color: m.mine ? 'rgba(255,255,255,0.75)' : C.muted, fontSize: 11, marginTop: 3, textAlign: 'right' }}>{clock(m.at)}</Text>
        </Press>
        {m.reacts && m.reacts.length ? (
          <Press quiet scale={0.95} onPress={() => onReacts(m)} style={[s.reacts, m.mine ? { alignSelf: 'flex-end', marginRight: 8 } : { alignSelf: 'flex-start', marginLeft: 8 }]}>
            {m.reacts.map((r) => <Text key={r.e} style={{ fontSize: 14, color: C.ink }}>{r.e}{r.n > 1 ? <Text style={{ fontSize: 11, color: C.muted }}> {r.n}</Text> : null}</Text>)}
          </Press>
        ) : null}
      </Animated.View>
    </View>
  );
}

// `switcher` (1.14): the Customers | Team switch of the Chats tab, shown in the header.
// `room` (2.0.1): 'team' (everyone) or the private chat's id; `onRoom` changes it (App.js keeps it, so a notification
// can open the right one and Android's Back goes from a private chat to the team).
export default function Team({ active, pad = 0, switcher, room = 'team', onRoom }) {
  const inset = useSafeAreaInsets();
  const toast = useToast();
  const { data, refresh, session } = useApp();
  const [text, setText] = useState('');
  const [mine, setMine] = useState(null); // the team room right after sending, until the next refresh
  const [dm, setDm] = useState(null); // the open private chat: { id, name, msgs, unread }
  const [reply, setReply] = useState(null); // the message being answered
  const [hold, setHold] = useState(null); // the message held down (emoji row, Reply)
  const [who, setWho] = useState(null); // the message whose reactions are shown
  const [any, setAny] = useState(''); // "+": any other emoji
  const list = useRef(null);
  const input = useRef(null);
  const owner = session && session.role === 'admin';
  const team = data.team || { msgs: [], unread: 0 };
  const rows = ((team.dms || {}).rows) || [];
  const priv = room !== 'team';
  const row = priv ? rows.find((r) => r.id === room) || (!owner && rows[0]) : null;
  // Staff have one private chat (with the owner); a notification names it 'owner', the server names it by their login.
  const msgs = priv ? (dm && (dm.id === room || !owner) ? dm.msgs : []) : (mine && mine.length >= team.msgs.length ? mine : team.msgs);

  // A private chat is fetched when it is opened, when something new arrives in it, and every few seconds while open.
  const lastAt = row && row.last ? row.last.at : '';
  const loadDm = useCallback(async () => { if (!priv) return; try { const r = await api.dm(room); setDm(r); } catch (e) { if (e.status === 403 || e.status === 404) onRoom && onRoom('team'); } }, [priv, room, onRoom]);
  useEffect(() => { if (active && priv) loadDm(); }, [active, priv, room, lastAt, loadDm]);
  useEffect(() => { if (!active || !priv) return undefined; const t = setInterval(loadDm, 6000); return () => clearInterval(t); }, [active, priv, loadDm]);
  useEffect(() => { setReply(null); }, [room]);
  // Reading it: the number on the tab goes away.
  useEffect(() => { if (active && !priv && team.unread) api.teamSeen().then(refresh).catch(() => {}); }, [active, priv, team.unread, refresh]);
  useEffect(() => { if (active && priv && row && row.unread) api.dmSeen(room).then(refresh).catch(() => {}); }, [active, priv, room, row && row.unread, refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (active) setTimeout(() => list.current && list.current.scrollToEnd({ animated: false }), 60); }, [active, room]);
  // The keyboard opens: the newest message stays in view above the typing box.
  useEffect(() => { const k = Keyboard.addListener('keyboardDidShow', () => setTimeout(() => list.current && list.current.scrollToEnd({ animated: true }), 120)); return () => k.remove(); }, []);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    const rep = reply;
    setText(''); setReply(null);
    try {
      if (priv) { const r = await api.dmSend(room, body, rep && rep.id); setDm(r); } else { const r = await api.teamSend(body, rep && rep.id); setMine(r.msgs); }
      refresh();
    } catch (e) { setText(body); setReply(rep); toast(e.message || 'Not sent. Please try again.', 'bad'); }
  };
  const react = async (m, e) => {
    setHold(null); setWho(null); setAny('');
    try {
      if (priv) setDm(await api.dmReact(room, m.id, e)); else { const r = await api.teamReact(m.id, e); setMine(r.msgs); }
      refresh();
    } catch (err) { toast(err.message || 'That did not work. Please try again.', 'bad'); }
  };
  const startReply = (m) => { setHold(null); setReply(m); setTimeout(() => input.current && input.current.focus(), 80); };
  const jump = (id) => {
    const i = msgs.findIndex((v) => v.id === id);
    if (i < 0) { toast('That message is too old to show here.'); return; }
    try { list.current.scrollToIndex({ index: i, animated: true, viewPosition: 0.3 }); } catch (e) { /* not drawn yet */ }
  };
  const title = priv ? (row ? row.name : (dm && dm.name) || 'Private chat') : 'Team chat';
  const sub = priv ? (owner ? `Private · only you and ${first(title)}` : 'Private · only you and the owner') : 'Staff, rider and owner';
  const chips = [{ id: 'team', label: 'Everyone', icon: '👥', count: team.unread }, ...rows.map((r) => ({ id: r.id, label: owner ? first(r.name) : 'Owner', icon: r.role === 'rider' ? '🛵' : '🔒', count: r.unread, photo: r.photo }))];

  return (
    <View style={{ flex: 1 }}>
      <KeyboardLift style={{ flex: 1, backgroundColor: C.bg }}>
        <View style={[s.top, { paddingTop: inset.top + 10 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#D9BF86', fontSize: 13, fontWeight: '600' }}>{sub}</Text>
              <Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }} numberOfLines={1}>{title}</Text>
            </View>
            <Text style={{ fontSize: 26 }}>{priv ? '🔒' : '👥'}</Text>
          </View>
          {switcher || null}
          {/* The rooms: everyone, then the private chats (the owner: one per staff member; staff: only the owner). */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 12 }}>
            {chips.map((c) => {
              const on = c.id === room || (c.id !== 'team' && !owner && priv);
              return (
                <Press key={c.id} testID={`room-${c.id === 'team' ? 'team' : owner ? c.id : 'owner'}`} onPress={() => onRoom && onRoom(c.id)} scale={0.96} style={[s.room, on && s.roomOn]}>
                  {c.photo ? <Avatar uri={api.imageUrl(c.photo)} name={c.label} size={22} /> : <Text style={{ fontSize: 14 }}>{c.icon}</Text>}
                  <Text style={{ color: on ? C.ink : '#E9DCC3', fontWeight: '800', fontSize: 14 }}>{c.label}</Text>
                  {c.count ? <View style={s.badge}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{c.count > 99 ? '99+' : c.count}</Text></View> : null}
                </Press>
              );
            })}
          </ScrollView>
        </View>
        <FlatList ref={list} data={msgs} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 16, gap: 8 }}
          onContentSizeChange={() => list.current && list.current.scrollToEnd({ animated: true })}
          onScrollToIndexFailed={(info) => setTimeout(() => { try { list.current.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.3 }); } catch (e) { /* give up */ } }, 250)}
          ListEmptyComponent={priv
            ? <Empty icon="🔒" title="No messages yet" text={owner ? `Write to ${first(title)} here. Only the two of you see this chat.` : 'Write to the owner here. Only you and the owner see this chat.'} />
            : <Empty icon="👥" title="No messages yet" text="Write to the whole team here: staff, the rider and the owner. Customers never see this." />}
          renderItem={({ item: m, index }) => {
            const prev = msgs[index - 1];
            const newDay = !prev || NP_DAY(prev.at) !== NP_DAY(m.at);
            const head = !m.mine && !priv && (newDay || !prev || prev.name !== m.name || prev.mine);
            return (
              <View>
                {newDay ? <Text style={s.day}>{dayName(m.at)}</Text> : null}
                <Bubble m={m} head={head} onReply={startReply} onHold={setHold} onReacts={setWho} onQuote={jump} />
              </View>
            );
          }} />
        {reply ? (
          <View style={s.replyBar}>
            <View style={{ flex: 1, borderLeftWidth: 3, borderLeftColor: C.gold, paddingLeft: 10 }}>
              <Text style={{ color: C.goldDark, fontWeight: '800', fontSize: 13 }} numberOfLines={1}>Reply to {reply.mine ? 'yourself' : reply.name}</Text>
              <Text style={{ color: C.muted, fontSize: 13 }} numberOfLines={1}>{reply.text}</Text>
            </View>
            <Press testID="reply-x" onPress={() => setReply(null)} style={s.replyX}><Text style={{ color: C.muted, fontWeight: '800' }}>✕</Text></Press>
          </View>
        ) : null}
        <View style={[s.form, { paddingBottom: pad + 10 }]}>
          <TextInput ref={input} testID="team-input" value={text} onChangeText={setText} placeholder={priv ? (owner ? `Write to ${first(title)}` : 'Write to the owner') : 'Write to the team'} placeholderTextColor="#B3A794" style={s.input} multiline maxLength={600} />
          <Press testID="team-send" onPress={send} style={s.send}><Text style={{ color: '#fff', fontSize: 18, fontWeight: '800' }}>➤</Text></Press>
        </View>
      </KeyboardLift>

      {/* Hold a message: an emoji, or Reply. */}
      <Sheet open={Boolean(hold)} onClose={() => { setHold(null); setAny(''); }}>
        {hold ? (
          <View>
            <Small numberOfLines={2} style={{ marginBottom: 12 }}>{hold.mine ? 'You' : hold.name}: {hold.text}</Small>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 }}>
              {QUICK.map((e) => {
                const on = (hold.reacts || []).some((r) => r.e === e && r.mine);
                return <Press key={e} testID={`react-${QUICK.indexOf(e)}`} onPress={() => react(hold, e)} style={[s.emoji, on && s.emojiOn]}><Text style={{ fontSize: 26 }}>{e}</Text></Press>;
              })}
            </View>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 12 }}>
              <TextInput value={any} onChangeText={setAny} placeholder="+ Any other emoji" placeholderTextColor="#B3A794" style={[s.input, { flex: 1, maxHeight: 48 }]} maxLength={16} />
              <Btn small kind="line" title="Use it" disabled={!any.trim()} onPress={() => react(hold, any.trim())} />
            </View>
            <Btn kind="dark" icon="↩" title="Reply" onPress={() => startReply(hold)} />
          </View>
        ) : null}
      </Sheet>

      {/* Tap a reaction: who reacted; your own can be taken off. */}
      <Sheet open={Boolean(who)} onClose={() => setWho(null)} title="Reactions">
        {who ? (
          <View style={{ gap: 10 }}>
            {(who.reacts || []).map((r) => (
              <View key={r.e} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Text style={{ fontSize: 26 }}>{r.e}</Text>
                <Text style={{ flex: 1, color: C.ink, fontSize: 15 }}>{r.names.join(', ')}</Text>
                {r.mine ? <Btn small kind="line" title="Remove mine" onPress={() => react(who, r.e)} /> : null}
              </View>
            ))}
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}
const s = themed(() => ({
  top: { backgroundColor: C.dark, paddingHorizontal: 18, paddingBottom: 14, borderBottomLeftRadius: 22, borderBottomRightRadius: 22 },
  day: { alignSelf: 'center', color: C.muted, fontSize: 12, fontWeight: '700', marginVertical: 8 },
  msg: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9 },
  me: { backgroundColor: C.dark, borderBottomRightRadius: 6 },
  them: { backgroundColor: C.card, borderBottomLeftRadius: 6, ...shadow },
  name: { color: C.goldDark, fontWeight: '800', fontSize: 12.5, marginBottom: 2 },
  quote: { borderLeftWidth: 3, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 6 },
  quoteMe: { backgroundColor: 'rgba(255,255,255,0.12)', borderLeftColor: '#D9BF86' },
  quoteThem: { backgroundColor: '#F6F0E4', borderLeftColor: C.gold },
  quoteName: { color: C.goldDark, fontWeight: '800', fontSize: 12.5 },
  reacts: { flexDirection: 'row', gap: 6, marginTop: -6, backgroundColor: C.card, borderRadius: 14, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: C.line, ...shadow },
  replyHint: { position: 'absolute', left: 4, alignSelf: 'center', fontSize: 18, color: C.muted },
  replyBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line },
  replyX: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3EDE3' },
  room: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.12)' },
  roomOn: { backgroundColor: '#fff' },
  badge: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  emoji: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F6F0E4' },
  emojiOn: { backgroundColor: C.gold },
  form: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 8, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line },
  input: { flex: 1, maxHeight: 110, backgroundColor: '#FBF8F2', borderWidth: 1.5, borderColor: C.line, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, fontSize: 16, color: C.ink },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.dark, alignItems: 'center', justifyContent: 'center' },
}));
