// The team's own chat (version 1.13): every staff member, the rider and the owner in one room. It has nothing to do
// with Messages (customers): nothing written here is ever shown to a customer.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, FlatList, TextInput, StyleSheet, Keyboard } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as api from './api';
import { useApp } from './store';
import { C, clock, shadow, themed } from './theme';
import { Press, Empty, Avatar, KeyboardLift } from './ui';

const NP_DAY = (iso) => new Date(Date.parse(iso) + 345 * 60e3).toISOString().slice(0, 10);
const dayName = (iso) => {
  const d = NP_DAY(iso); const today = NP_DAY(new Date().toISOString()); const yest = NP_DAY(new Date(Date.now() - 86400e3).toISOString());
  return d === today ? 'Today' : d === yest ? 'Yesterday' : new Date(Date.parse(iso) + 345 * 60e3).toUTCString().slice(0, 11);
};
const ROLE = { owner: 'Owner', rider: 'Rider', staff: '' };

// `switcher` (1.14): the Customers | Team switch of the Chats tab, shown in the header.
export default function Team({ active, pad = 0, switcher }) {
  const inset = useSafeAreaInsets();
  const { data, refresh } = useApp();
  const [text, setText] = useState('');
  const [mine, setMine] = useState(null); // the room right after sending, until the next refresh
  const list = useRef(null);
  const team = data.team || { msgs: [], unread: 0 };
  const msgs = mine && mine.length >= team.msgs.length ? mine : team.msgs;
  // Reading it: the number on the tab goes away.
  useEffect(() => { if (active && team.unread) api.teamSeen().then(refresh).catch(() => {}); }, [active, team.unread, refresh]);
  useEffect(() => { if (active) setTimeout(() => list.current && list.current.scrollToEnd({ animated: false }), 60); }, [active]);
  // The keyboard opens: the newest message stays in view above the typing box.
  useEffect(() => { const k = Keyboard.addListener('keyboardDidShow', () => setTimeout(() => list.current && list.current.scrollToEnd({ animated: true }), 120)); return () => k.remove(); }, []);
  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setText('');
    try { const r = await api.teamSend(body); setMine(r.msgs); refresh(); } catch (e) { setText(body); }
  };
  return (
    <View style={{ flex: 1 }}>
      <KeyboardLift style={{ flex: 1, backgroundColor: C.bg }}>
        <View style={[s.top, { paddingTop: inset.top + 10 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#D9BF86', fontSize: 13, fontWeight: '600' }}>Staff, rider and owner only</Text>
              <Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>Team chat</Text>
            </View>
            <Text style={{ fontSize: 26 }}>👥</Text>
          </View>
          {switcher || null}
        </View>
        <FlatList ref={list} data={msgs} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 16, gap: 8 }}
          onContentSizeChange={() => list.current && list.current.scrollToEnd({ animated: true })}
          ListEmptyComponent={<Empty icon="👥" title="No messages yet" text="Write to the whole team here: staff, the rider and the owner. Customers never see this." />}
          renderItem={({ item: m, index }) => {
            const prev = msgs[index - 1];
            const newDay = !prev || NP_DAY(prev.at) !== NP_DAY(m.at);
            const head = !m.mine && (newDay || !prev || prev.name !== m.name || prev.mine);
            return (
              <View>
                {newDay ? <Text style={s.day}>{dayName(m.at)}</Text> : null}
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end', justifyContent: m.mine ? 'flex-end' : 'flex-start' }}>
                  {!m.mine ? <View style={{ width: 32 }}>{head ? <Avatar uri={m.photo ? api.imageUrl(m.photo) : ''} name={m.name} size={32} /> : null}</View> : null}
                  <View style={[s.msg, m.mine ? s.me : s.them]}>
                    {head ? <Text style={s.name}>{m.name}{ROLE[m.role] && ROLE[m.role] !== m.name ? ` · ${ROLE[m.role]}` : ''}</Text> : null}
                    <Text style={{ color: m.mine ? '#fff' : C.ink, fontSize: 15, lineHeight: 21 }}>{m.text}</Text>
                    <Text style={{ color: m.mine ? 'rgba(255,255,255,0.75)' : C.muted, fontSize: 11, marginTop: 3, textAlign: 'right' }}>{clock(m.at)}</Text>
                  </View>
                </View>
              </View>
            );
          }} />
        <View style={[s.form, { paddingBottom: pad + 10 }]}>
          <TextInput testID="team-input" value={text} onChangeText={setText} placeholder="Write to the team" placeholderTextColor="#B3A794" style={s.input} multiline maxLength={600} />
          <Press testID="team-send" onPress={send} style={s.send}><Text style={{ color: '#fff', fontSize: 18, fontWeight: '800' }}>➤</Text></Press>
        </View>
      </KeyboardLift>
    </View>
  );
}
const s = themed(() => ({
  top: { backgroundColor: C.dark, paddingHorizontal: 18, paddingBottom: 14, borderBottomLeftRadius: 22, borderBottomRightRadius: 22 },
  day: { alignSelf: 'center', color: C.muted, fontSize: 12, fontWeight: '700', marginVertical: 8 },
  msg: { maxWidth: '78%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9 },
  me: { backgroundColor: C.dark, borderBottomRightRadius: 6 },
  them: { backgroundColor: C.card, borderBottomLeftRadius: 6, ...shadow },
  name: { color: C.goldDark, fontWeight: '800', fontSize: 12.5, marginBottom: 2 },
  form: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 8, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line },
  input: { flex: 1, maxHeight: 110, backgroundColor: '#FBF8F2', borderWidth: 1.5, borderColor: C.line, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, fontSize: 16, color: C.ink },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.dark, alignItems: 'center', justifyContent: 'center' },
}));
