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
// Next build (owner, 5 Dec 2026: "every chat like WhatsApp"): the conversation itself is ChatRoom.js (photos, files,
// voice messages, location, edit, delete, pin, forward, info, ticks, typing, online / last seen, @names, search,
// mute, the outbox). Here: the header with the rooms.
import React, { useCallback } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as api from './api';
import { useApp } from './store';
import { C, themed } from './theme';
import { Press, Avatar } from './ui';
import ChatRoom from './ChatRoom';

const first = (n) => String(n || '').split(' ')[0];

// `switcher` (1.14): the Customers | Team switch of the Chats tab, shown in the header.
// `room` (2.0.1): 'team' (everyone) or the private chat's id; `onRoom` changes it (App.js keeps it, so a notification
// can open the right one and Android's Back goes from a private chat to the team).
export default function Team({ active, pad = 0, switcher, room = 'team', onRoom }) {
  const inset = useSafeAreaInsets();
  const { data, refresh, session } = useApp();
  const owner = session && session.role === 'admin';
  const team = data.team || { msgs: [], unread: 0 };
  const rows = ((team.dms || {}).rows) || [];
  const priv = room !== 'team';
  const row = priv ? rows.find((r) => r.id === room) || (!owner && rows[0]) : null;
  const where = priv ? `dm:${room}` : 'team';

  const load = useCallback(() => (priv ? api.dm(room).catch((e) => { if (e.status === 403 || e.status === 404) onRoom && onRoom('team'); throw e; }) : api.teamChat()), [priv, room, onRoom]);
  const post = useCallback(async (body) => { const v = priv ? await api.dmPost(room, body) : await api.teamPost(body); refresh(); return v; }, [priv, room, refresh]);
  const react = useCallback(async (m, e) => { const v = priv ? await api.dmReact(room, m.id, e) : await api.teamReact(m.id, e); refresh(); return v; }, [priv, room, refresh]);
  const act = useCallback(async (m, a, body) => { const v = priv ? await api.dmAct(room, m.id, a, body) : await api.teamAct(m.id, a, body); if (a !== 'info') refresh(); return v; }, [priv, room, refresh]);
  const seen = useCallback(async () => { if (priv) await api.dmSeen(room); else await api.teamSeen(); refresh(); }, [priv, room, refresh]);
  const typing = useCallback((on) => api.teamTyping(where, on), [where]);
  const mute = useCallback(async (on) => { await api.teamMute(where, on); refresh(); }, [where, refresh]);
  const statusOf = useCallback((v) => {
    if (!v) return '';
    if (v.typing && v.typing.length) return `${v.typing.join(', ')} ${v.typing.length > 1 ? 'are' : 'is'} typing…`;
    if (!priv) return v.online && v.online.length ? `Online: ${v.online.map(first).join(', ')}` : '';
    return '';
  }, [priv]);

  const title = priv ? (row ? row.name : 'Private chat') : 'Team chat';
  const sub = priv ? (owner ? `Private · only you and ${first(title)}` : 'Private · only you and the owner') : 'Staff, rider and owner';
  const chips = [{ id: 'team', label: 'Everyone', icon: '👥', count: team.muted ? 0 : team.unread }, ...rows.map((r) => ({ id: r.id, label: owner ? first(r.name) : 'Owner', icon: r.role === 'rider' ? '🛵' : '🔒', count: r.muted ? 0 : r.unread, photo: r.photo, online: r.online }))];

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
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
                <View>
                  {c.photo ? <Avatar uri={api.imageUrl(c.photo)} name={c.label} size={22} /> : <Text style={{ fontSize: 14 }}>{c.icon}</Text>}
                  {c.online ? <View style={s.dot} /> : null}
                </View>
                <Text style={{ color: on ? C.ink : '#E9DCC3', fontWeight: '800', fontSize: 14 }} numberOfLines={1}>{c.label}</Text>
                {c.count ? <View style={s.badge}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{c.count > 99 ? '99+' : c.count}</Text></View> : null}
              </Press>
            );
          })}
        </ScrollView>
      </View>
      <ChatRoom key={where} active={active} roomKey={where} where="team" forwardFrom={where}
        load={load} post={post} react={react} act={act} seen={seen} typing={typing} mute={mute} statusOf={priv ? undefined : statusOf}
        isMine={(m) => Boolean(m.mine)} whoOf={(m) => (m.mine ? 'You' : m.name)} showHead={!priv} dark mineColor={C.dark}
        members={!priv ? team.members : null} canDelAll={(m, mine) => mine || owner} pad={pad}
        inputId="team-input" sendId="team-send"
        placeholder={priv ? (owner ? `Write to ${first(title)}` : 'Write to the owner') : 'Write to the team (@ to mention)'}
        empty={priv ? { icon: '🔒', text: owner ? `Write to ${first(title)} here. Only the two of you see this chat.` : 'Write to the owner here. Only you and the owner see this chat.' } : { icon: '👥', text: 'Write to the whole team here: staff, the rider and the owner. Customers never see this.' }} />
    </View>
  );
}
const s = themed(() => ({
  top: { backgroundColor: C.dark, paddingHorizontal: 18, paddingBottom: 14, borderBottomLeftRadius: 22, borderBottomRightRadius: 22 },
  room: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.12)', maxWidth: 180 },
  roomOn: { backgroundColor: '#fff' },
  dot: { position: 'absolute', right: -2, bottom: -2, width: 9, height: 9, borderRadius: 5, backgroundColor: C.ok, borderWidth: 1.5, borderColor: C.dark },
  badge: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
}));
