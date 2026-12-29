// Messages (owner, 29 Dec 2026: "a dedicated message page"): every chat with the cafe in one place. On top the general
// chat; under it one row for each order that is still open or already has messages. A tap opens the chat itself.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, Image, ScrollView, StyleSheet, RefreshControl, AppState } from 'react-native';
import { Pressable } from './press';
import { C, S, R, T, NUM } from './theme';
import { useApp } from './store';
import { finished } from './logic';
import { Title, Small, Button, Icon } from './ui';
import { lineOf } from './Chat';

const LOGO = require('../assets/logo.png');
const NP = 345 * 60e3;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Today: the time; before that: the day.
function when(iso) {
  const t = Date.parse(iso || '');
  if (!t) return '';
  const d = new Date(t + NP); const now = new Date(Date.now() + NP);
  if (d.toISOString().slice(0, 10) === now.toISOString().slice(0, 10)) return `${d.getUTCHours() % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${d.getUTCHours() < 12 ? 'AM' : 'PM'}`;
  if (now - d < 2 * 86400e3 && new Date(now - 86400e3).toISOString().slice(0, 10) === d.toISOString().slice(0, 10)) return 'Yesterday';
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
}
const KIND = { dinein: 'At the cafe', pickup: 'Pickup', delivery: 'Delivery' };

// The orders with a chat to show: open ones, and finished ones that have messages. The newest 20.
const chatOrders = (orders, info) => orders.filter((o) => o.kind !== 'booking' && o.key && (!finished(o) || (o.chat && o.chat.count) || (info[o.id] && info[o.id].last))).slice(0, 20);

export default function Messages({ openChat }) {
  const { orders, chatInfo, loadChats, unreadOf, generalId, device } = useApp();
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => chatOrders(orders, chatInfo), [orders, chatInfo]);
  const general = chatInfo[generalId];
  // Finished orders of the last days are asked too: the cafe may have written after the order was closed.
  const askKey = orders.filter((o) => o.kind !== 'booking' && o.key && (!finished(o) || (o.chat && o.chat.count) || Date.now() - Date.parse(o.createdAt) < 7 * 86400e3)).slice(0, 20).map((o) => o.id).join();
  const ask = useCallback(() => {
    const ids = new Set(askKey.split(','));
    return loadChats([{ id: generalId, key: device }, ...orders.filter((o) => ids.has(o.id)).map((o) => ({ id: o.id, key: o.key }))]);
  }, [askKey, generalId, device, loadChats]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!generalId) return undefined;
    ask();
    const t = setInterval(() => { if (AppState.currentState !== 'background') ask(); }, 15000);
    return () => clearInterval(t);
  }, [ask, generalId]);
  const none = general && !general.last && !rows.length;

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: S.l, paddingTop: S.s, paddingBottom: 150 }}
      refreshControl={<RefreshControl refreshing={busy} onRefresh={async () => { setBusy(true); await ask(); setBusy(false); }} colors={[C.gold]} />}>
      <Title>Messages</Title>
      <Small style={{ marginTop: S.xs, marginBottom: S.l }}>Cafe usually replies in a few minutes</Small>
      <View style={st.list}>
        <Line title="Pick Me Cafe" info={general} unread={general ? general.unread : 0} empty="Ask about cakes, the menu or a table" logo onPress={() => openChat(null)} last={!rows.length} testID="chat-general" />
        {rows.map((o, i) => (
          <Line key={o.id} title={o.hasWhole ? 'Cake order' : KIND[o.type] || 'Order'} id={o.id} info={chatInfo[o.id]} unread={unreadOf(o)}
            empty={(o.lines || []).map((l) => `${l.qty} × ${l.name}`).join(', ') || 'Ask about this order'} onPress={() => openChat(o)} last={i === rows.length - 1} testID={`chat-${o.id}`} />
        ))}
      </View>
      {none ? (
        <View style={st.empty}>
          <Text style={T.head}>No messages yet</Text>
          <Small style={{ textAlign: 'center' }}>Write to us before you order, or send a photo of the cake you want. Each order you make gets its own chat here.</Small>
          <Button title="Say hello" icon="message-circle" onPress={() => openChat(null)} style={{ marginTop: S.m }} />
        </View>
      ) : null}
    </ScrollView>
  );
}

function Line({ title, id, info, unread, empty, logo, onPress, last, testID }) {
  const m = info && info.last;
  const text = m ? `${m.mine ? 'You: ' : ''}${lineOf(m.m)}` : empty;
  const time = m ? when(m.at) : '';
  return (
    <Pressable onPress={onPress} testID={testID} accessibilityRole="button" accessibilityLabel={`${title}${id ? ` · ${id}` : ''}${unread ? `, ${unread} new` : ''}. ${text}${time ? `, ${time}` : ''}`} style={({ pressed }) => [st.line, pressed && { backgroundColor: C.goldSoft }]}>
      {logo ? <Image source={LOGO} style={st.pic} /> : <View style={st.pic}><Icon name="receipt-text" color={C.goldDark} /></View>}
      <View style={[st.body, last && { borderBottomWidth: 0 }]}>
        <View style={{ flex: 1 }}>
          <Text style={[T.head, unread ? { fontWeight: '700' } : null]} numberOfLines={1}>{title}</Text>
          {id ? <Text style={[T.small, NUM, { fontSize: 12, lineHeight: 16 }]} numberOfLines={1}>{id}</Text> : null}
          <Text style={[T.small, unread ? { color: C.ink, fontWeight: '600' } : null]} numberOfLines={1}>{text}</Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2, minWidth: 20 }}>
          <Text style={[T.small, NUM, unread ? { color: C.goldDark, fontWeight: '600' } : null]}>{time}</Text>
          {unread ? <View style={st.badge}><Text style={st.badgeText}>{unread > 99 ? '99+' : unread}</Text></View> : null}
        </View>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  list: { backgroundColor: C.card, borderRadius: R.l, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  line: { flexDirection: 'row', alignItems: 'center', gap: S.m, paddingLeft: S.l },
  pic: { width: 40, height: 40, resizeMode: 'contain', alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: S.m, minHeight: 72, paddingVertical: S.s, paddingRight: S.l, borderBottomWidth: 1, borderBottomColor: C.line },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: C.goldDark, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 12, lineHeight: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  empty: { alignItems: 'center', gap: S.xs, paddingHorizontal: S.xl, paddingTop: S.xxl },
});
