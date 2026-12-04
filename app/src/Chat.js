// Chat with the cafe's staff (not the driver): about one order, or before ordering.
// The server keeps the messages; this sheet asks for new ones every 4 seconds while it is open.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView, Image, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { Pressable } from './press';
import { C } from './theme';
import { chatGet, chatSend, chatPhoto, chatReact, BASE } from './api';
import { Sheet, Small, Note } from './ui';

// Version 2.0.1 (owner, 2 Dec 2026): like WhatsApp, tap or hold a message for the emoji row and Reply.
const EMOJI = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const clock = (iso) => { const d = new Date(iso); if (isNaN(d)) return ''; const h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

export function ChatSheet({ chat, onClose, name, phone }) {
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [pick, setPick] = useState(''); // the message whose emoji row is open
  const [reply, setReply] = useState(null); // the message being answered
  const list = useRef(null);
  const input = useRef(null);
  const id = chat && chat.id;
  useEffect(() => {
    if (!id) return undefined;
    setMsgs([]); setErr(''); setText(''); setPick(''); setReply(null);
    let live = true;
    const load = async () => {
      try { const r = await chatGet(chat.id, chat.key, true); if (live) { setMsgs(r.msgs || []); setErr(''); } } catch (e) { if (live && e.status !== 404) setErr(e.message); }
    };
    load();
    const t = setInterval(load, 4000);
    return () => { live = false; clearInterval(t); };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(() => list.current && list.current.scrollToEnd({ animated: true }), 80); return () => clearTimeout(t); }, [msgs.length]);
  const send = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true); setErr('');
    try { const r = await chatSend(chat.id, chat.key, t, name, phone, reply && reply.id); setMsgs(r.msgs || []); setText(''); setReply(null); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const react = async (m, e) => {
    setPick('');
    try { const r = await chatReact(chat.id, chat.key, m.id, e); setMsgs(r.msgs || []); } catch (er) { setErr(er.message); }
  };
  // Version 2.0: send a photo (a cake style you want). Made smaller on the phone first.
  const sendPhoto = async () => {
    if (busy) return;
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (r.canceled || !r.assets || !r.assets[0]) return;
      setBusy(true); setErr('');
      const small = await manipulateAsync(r.assets[0].uri, [{ resize: { width: Math.min(1400, r.assets[0].width || 1400) } }], { compress: 0.82, format: SaveFormat.JPEG });
      const out = await chatPhoto(chat.id, chat.key, small.uri, name, phone);
      setMsgs(out.msgs || []);
    } catch (e) { setErr(e.message || 'The photo could not be sent.'); }
    setBusy(false);
  };
  return (
    <Sheet keepFooter open={Boolean(chat)} onClose={onClose} title={chat && chat.title ? `Chat · ${chat.title}` : 'Chat with the cafe'}
      footer={(
        <View>
          {err ? <View style={{ marginBottom: 8 }}><Note kind="bad">{err}</Note></View> : null}
          {reply ? (
            <View style={s.replyBar}>
              <View style={{ flex: 1, borderLeftWidth: 3, borderLeftColor: C.goldDark, paddingLeft: 10 }}>
                <Text style={{ color: C.goldDark, fontWeight: '700', fontSize: 13 }} numberOfLines={1}>Reply to {reply.from === 'customer' ? 'yourself' : reply.by || 'Pick Me Cafe'}</Text>
                <Text style={{ color: C.muted, fontSize: 13 }} numberOfLines={1}>{reply.text || '📷 Photo'}</Text>
              </View>
              <Pressable onPress={() => setReply(null)} style={s.replyX} accessibilityRole="button" accessibilityLabel="Cancel the reply"><Text style={{ color: C.muted, fontWeight: '700' }}>✕</Text></Pressable>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
            <Pressable onPress={sendPhoto} disabled={busy} style={s.photoBtn} accessibilityRole="button" accessibilityLabel="Send a photo"><Text style={{ fontSize: 20 }}>📷</Text></Pressable>
            <TextInput ref={input} value={text} onChangeText={setText} placeholder="Type a message" placeholderTextColor={C.muted} multiline maxLength={600} style={s.input} accessibilityLabel="Your message" testID="chat-input" />
            <Pressable onPress={send} disabled={busy || !text.trim()} style={[s.send, (busy || !text.trim()) && { opacity: 0.45 }]} accessibilityRole="button" accessibilityLabel="Send"><Text style={{ color: '#fff', fontSize: 20 }}>➤</Text></Pressable>
          </View>
        </View>
      )}>
      <ScrollView ref={list} style={{ maxHeight: 360 }} nestedScrollEnabled>
        {!msgs.length ? <Small style={{ textAlign: 'center', paddingVertical: 26 }}>Write to our staff here. We answer during opening hours. For something urgent, please call the cafe.</Small> : null}
        {msgs.map((m) => {
          const me = m.from === 'customer';
          return (
            <View key={m.id} style={[s.row, me ? { alignItems: 'flex-end' } : { alignItems: 'flex-start' }]}>
              <Pressable onPress={() => setPick(pick === m.id ? '' : m.id)} onLongPress={() => setPick(m.id)} style={[s.bubble, me ? s.mine : s.theirs]} accessibilityHint="Tap to react or reply">
                {!me ? <Text style={s.by}>{m.by || 'Pick Me Cafe'}</Text> : null}
                {m.reply ? (
                  <View style={[s.quote, me ? { backgroundColor: 'rgba(255,255,255,0.16)', borderLeftColor: '#F3DFAE' } : null]}>
                    <Text style={{ color: me ? '#F3DFAE' : C.goldDark, fontWeight: '700', fontSize: 12 }} numberOfLines={1}>{m.reply.name}</Text>
                    <Text style={{ color: me ? 'rgba(255,255,255,0.88)' : C.muted, fontSize: 13 }} numberOfLines={2}>{m.reply.text}</Text>
                  </View>
                ) : null}
                {m.photo ? <Pressable onPress={() => Linking.openURL(BASE + m.photo)}><Image source={{ uri: BASE + m.photo }} style={s.pic} resizeMode="cover" accessibilityLabel="Photo" /></Pressable> : null}
                {m.photoGone ? <Text style={{ color: me ? '#fff' : C.muted, fontSize: 13, fontStyle: 'italic' }}>📷 Photo removed after 5 days</Text> : null}
                {m.text ? <Text style={{ color: me ? '#fff' : C.brown, fontSize: 15, lineHeight: 21 }}>{m.text}</Text> : null}
              </Pressable>
              {(m.reacts || []).length ? <View style={s.reacts}><Text style={{ fontSize: 14 }}>{m.reacts.map((r) => r.e).join(' ')}</Text>{m.reacts.some((r) => !r.mine) ? <Text style={{ fontSize: 11, color: C.muted }}>{m.reacts.some((r) => r.mine) ? ' you and the cafe' : ' the cafe'}</Text> : null}</View> : null}
              {pick === m.id ? (
                <View style={s.pickRow}>
                  {EMOJI.map((e) => <Pressable key={e} onPress={() => react(m, e)} style={[s.emoji, (m.reacts || []).some((r) => r.mine && r.e === e) && { backgroundColor: C.goldDark }]} accessibilityRole="button" accessibilityLabel={`React ${e}`}><Text style={{ fontSize: 20 }}>{e}</Text></Pressable>)}
                  <Pressable onPress={() => { setReply(m); setPick(''); setTimeout(() => input.current && input.current.focus(), 80); }} style={s.replyBtn} accessibilityRole="button" accessibilityLabel="Reply"><Text style={{ color: C.goldDark, fontWeight: '700' }}>↩ Reply</Text></Pressable>
                </View>
              ) : null}
              <Text style={s.time}>{clock(m.at)}</Text>
            </View>
          );
        })}
      </ScrollView>
    </Sheet>
  );
}

const s = StyleSheet.create({
  row: { marginBottom: 8 },
  bubble: { maxWidth: '84%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9 },
  mine: { backgroundColor: C.goldDark, borderBottomRightRadius: 6 },
  theirs: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderBottomLeftRadius: 6 },
  by: { color: C.goldDark, fontSize: 12, fontWeight: '700', marginBottom: 2 },
  time: { color: C.muted, fontSize: 11, marginTop: 2, marginHorizontal: 6 },
  input: { flex: 1, minHeight: 46, maxHeight: 110, borderWidth: 1, borderColor: C.line, borderRadius: 22, backgroundColor: '#fff', paddingHorizontal: 16, paddingVertical: 11, color: C.brown, fontSize: 15 },
  photoBtn: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  pic: { width: 200, height: 200, borderRadius: 12, marginBottom: 4 },
  quote: { borderLeftWidth: 3, borderLeftColor: C.goldDark, backgroundColor: '#F6F0E4', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 5 },
  reacts: { flexDirection: 'row', alignItems: 'center', marginTop: -4, marginHorizontal: 8, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: C.line, paddingHorizontal: 7, paddingVertical: 2 },
  pickRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4, marginTop: 6, padding: 6, borderRadius: 22, backgroundColor: '#FBF8F2', borderWidth: 1, borderColor: C.line },
  emoji: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1EADC' },
  replyBtn: { paddingHorizontal: 10, height: 38, justifyContent: 'center' },
  replyBar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  replyX: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3EDE3' },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.goldDark, alignItems: 'center', justifyContent: 'center' },
});
