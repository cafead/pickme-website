// Chat with the cafe's staff (not the driver): about one order, or before ordering. "Help (Chat with us)".
// The server keeps the messages; this screen asks for new ones every 4 seconds while it is open.
//
// Next build (owner, 5 Dec 2026: "make every chat work like WhatsApp / Messenger, every feature except chat
// backgrounds"), full screen now:
// - photos (several at once, with a caption; full screen with pinch zoom), the cafe's files (tap to open), the cafe's
//   voice messages (played inside the app at 1x / 1.5x / 2x), your location, links with a small preview, phone numbers;
// - ticks on your messages (✓ sent, ✓✓ delivered, blue ✓✓ seen), "edited", deleted messages, "Forwarded", pinned
//   messages on top, day lines, big emojis, "Cafe usually replies in a few minutes" (owner's choice: never who is
//   online or typing);
// - hold a message: react, reply, copy (share sheet), edit (15 minutes), delete (for me / for everyone), pin, info;
//   swipe right to reply; tap twice for a heart; search; a button down to the newest with how many came;
// - the outbox: a message shows at once with a clock and is sent again by itself until the cafe has it.
// 13 Dec 2026 (runtime n4): voice messages (hold the microphone) and files (the + > File) can be sent too
// (on the web build only photos and location; the website's own chat does both).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, StyleSheet, FlatList, Image, Linking, Modal, KeyboardAvoidingView, Platform, Animated, PanResponder, Share, Keyboard, Dimensions, StatusBar, Easing, AccessibilityInfo } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { Pressable, tap } from './press';
import { C, SERIF, shadow } from './theme';
import { chatGet, chatPost, chatAct, chatReact, chatMedia, linkPreview, BASE } from './api';
import { CAN } from './native';

let WebView = null;
if (Platform.OS !== 'web') WebView = require('react-native-webview').WebView; // eslint-disable-line global-require

const EMOJI = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const NP = 345 * 60e3;
const clock = (iso) => { const d = new Date(Date.parse(iso) + NP); if (isNaN(d)) return ''; const h = d.getUTCHours(); return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const day = (iso) => new Date(Date.parse(iso) + NP).toISOString().slice(0, 10);
const dayName = (iso) => { const d = day(iso); if (d === day(new Date().toISOString())) return 'Today'; if (d === day(new Date(Date.now() - 86400e3).toISOString())) return 'Yesterday'; return new Date(Date.parse(iso) + NP).toUTCString().slice(0, 11); };
const dur = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.round((s || 0) % 60)).padStart(2, '0')}`;
const full = (u) => (/^(https?|file|content|blob|data):/.test(u || '') ? u : BASE + u);
const EDIT_MIN = 15;
export const lineOf = (m) => {
  if (!m) return '';
  if (m.deleted) return '🚫 This message was deleted';
  const t = m.text || '';
  if (m.voice) return `🎤 Voice message (${dur(m.voice.dur)})`;
  const n = (m.photos || []).length || (m.photo ? 1 : 0);
  if (n) return `📷 ${n > 1 ? `${n} photos` : 'Photo'}${t ? ` · ${t}` : ''}`;
  if (m.file) return `📄 ${m.file.name}${t ? ` · ${t}` : ''}`;
  if (m.loc) return '📍 Location';
  return t;
};
const EMO = /^(?:\p{Extended_Pictographic}|\p{Emoji_Presentation}|\p{Emoji_Modifier}|️|‍|\s)+$/u;
const bigEmoji = (t) => { const v = String(t || '').trim(); if (!v || v.length > 24 || !EMO.test(v)) return 0; const n = [...v.replace(/[️‍\s]|\p{Emoji_Modifier}/gu, '')].length; return n >= 1 && n <= 3 ? n : 0; };
const PART = /(https?:\/\/[^\s<>"]+|www\.[^\s<>"]+\.[a-z]{2,}[^\s<>"]*|(?:\+?977[- ]?)?9[678]\d{8})/g;
function parts(text) {
  const out = []; let last = 0; const s = String(text || '');
  s.replace(PART, (m, _g, i) => { if (i > last) out.push({ t: s.slice(last, i) }); const c = m.replace(/[.,!?)]+$/, ''); out.push(/^(\+|9)/.test(c) ? { t: c, tel: c.replace(/[^\d+]/g, '') } : { t: c, url: /^www\./.test(c) ? `https://${c}` : c }); if (c.length < m.length) out.push({ t: m.slice(c.length) }); last = i + m.length; return m; });
  if (last < s.length) out.push({ t: s.slice(last) });
  return out;
}
const previews = new Map();
const preview = (u) => { if (!previews.has(u)) previews.set(u, linkPreview(u).then((r) => r.preview || null).catch(() => null)); return previews.get(u); };

// ---------- the outbox (kept on the phone) ----------
const OUT = 'pm.chat.outbox';
const newCid = () => `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
async function readBox() { try { return JSON.parse((await AsyncStorage.getItem(OUT)) || '[]'); } catch (e) { return []; } }
const writeBox = (b) => AsyncStorage.setItem(OUT, JSON.stringify(b.slice(-40))).catch(() => {});

export function ChatSheet({ chat, onClose, name, phone }) {
  const inset = useSafeAreaInsets();
  const [view, setView] = useState(null);
  const [box, setBox] = useState([]);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [reply, setReply] = useState(null);
  const [editing, setEditing] = useState(null);
  const [menu, setMenu] = useState(null);
  const [del, setDel] = useState(false);
  const [info, setInfo] = useState(null);
  const [photos, setPhotos] = useState(null);
  const [attach, setAttach] = useState(false);
  const [find, setFind] = useState(null);
  const [findAt, setFindAt] = useState(0);
  const [down, setDown] = useState({ show: false, n: 0 });
  const [flash, setFlash] = useState('');
  const [pinAt, setPinAt] = useState(0);
  const list = useRef(null);
  const input = useRef(null);
  const atBottom = useRef(true);
  const count = useRef(0);
  const sending = useRef(false);
  const pendingEnd = useRef(true);
  const id = chat && chat.id;

  const load = useCallback(async () => {
    if (!chat) return;
    try { const r = await chatGet(chat.id, chat.key, true); setView(r); setErr(''); settle(r.msgs); } catch (e) { if (e.status !== 404 && !e.offline) setErr(e.message); }
  }, [chat]); // eslint-disable-line react-hooks/exhaustive-deps
  const settle = async (msgs) => { const have = new Set((msgs || []).map((m) => m.cid).filter(Boolean)); const b = await readBox(); const left = b.filter((v) => !(v.chat === id && have.has(v.cid))); if (left.length !== b.length) await writeBox(left); setBox(left.filter((v) => v.chat === id)); };
  useEffect(() => {
    if (!id) return undefined;
    setView(null); setText(''); setReply(null); setEditing(null); setFind(null); setErr(''); pendingEnd.current = true; count.current = 0;
    readBox().then((b) => setBox(b.filter((v) => v.chat === id)));
    load(); flush();
    [300, 800, 1500].forEach((ms) => setTimeout(() => { if (pendingEnd.current) end(false); }, ms));
    const t = setInterval(load, 4000);
    const t2 = setInterval(flush, 8000);
    return () => { clearInterval(t); clearInterval(t2); };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sends what waits in the outbox for this chat (photos go up first).
  async function flush() {
    if (sending.current || !chat) return;
    sending.current = true;
    try {
      let b = await readBox();
      for (const item of b.filter((v) => v.chat === chat.id)) {
        try {
          const body = { ...item.body };
          if (item.media && item.media.file) { const f = item.media.file; const u = await chatMedia(chat.id, chat.key, f); body.file = { url: u.url, name: u.name || f.name, size: u.size, mime: u.mime }; }
          if (item.media && item.media.voice) { const u = await chatMedia(chat.id, chat.key, { uri: item.media.voice.uri, name: 'voice.m4a', mime: 'audio/mp4' }); body.voice = { url: u.url, dur: item.media.voice.dur, size: u.size }; }
          if (item.local) { body.photos = await Promise.all(item.local.map(async (p) => { const r = await chatMedia(chat.id, chat.key, p); return { url: r.url, w: p.w, h: p.h }; })); }
          const r = await chatPost(chat.id, chat.key, { ...body, name, phone });
          setView(r);
          b = (await readBox()).filter((v) => v.cid !== item.cid);
        } catch (e) {
          b = await readBox();
          const v = b.find((x) => x.cid === item.cid);
          if (v) { if (e.offline || !e.status || e.status >= 500 || e.status === 429) v.state = 'wait'; else { v.state = 'failed'; v.error = e.message; } }
        }
        await writeBox(b);
      }
      setBox(b.filter((v) => v.chat === chat.id));
    } finally { sending.current = false; }
  }
  async function send(fixed, extra, local, media) {
    const t = (fixed != null ? fixed : text).trim();
    if (editing && fixed == null) {
      const m = editing; setEditing(null); setText('');
      try { setView(await chatAct(chat.id, chat.key, m.id, 'edit', { text: t })); } catch (e) { setErr(e.message); setEditing(m); setText(t); }
      return;
    }
    if (!t && !extra && !local && !media) return;
    const rep = reply;
    setText(''); setReply(null); setErr('');
    const item = { chat: chat.id, cid: newCid(), at: new Date().toISOString(), state: 'sending', body: { ...(t ? { text: t } : {}), ...(extra || {}), ...(rep && !rep.out ? { replyTo: rep.id } : {}), cid: undefined }, local: local || null, media: media || null };
    item.body.cid = item.cid;
    const b = await readBox(); b.push(item); await writeBox(b); setBox(b.filter((v) => v.chat === chat.id));
    atBottom.current = true; pendingEnd.current = true;
    await flush();
    const left = (await readBox()).find((v) => v.cid === item.cid);
    if (left && left.state === 'failed') { setErr(`${left.error || 'That message was not sent.'} Your text is back in the box: try again.`); await writeBox((await readBox()).filter((v) => v.cid !== item.cid)); setBox((x) => x.filter((v) => v.cid !== item.cid)); if (t) setText(t); }
  }
  const pick = async (k) => {
    setAttach(false);
    try {
      if (k === 'loc') {
        const p = await Location.requestForegroundPermissionsAsync();
        if (!p.granted) throw new Error('Allow the location for Pick Me Cafe to share where you are.');
        const at = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High, mayShowUserSettingsDialog: false });
        await send('', { loc: { lat: at.coords.latitude, lng: at.coords.longitude, label: '' } });
        return;
      }
      if (k === 'file') {
        const DP = require('expo-document-picker'); // eslint-disable-line global-require
        const d = await DP.getDocumentAsync({ type: ['application/pdf', 'image/*', 'text/plain', 'text/csv', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], copyToCacheDirectory: true, multiple: false });
        if (d.canceled || !d.assets || !d.assets.length) return;
        const a = d.assets[0];
        if (a.size && a.size > 10 * 1024 * 1024) throw new Error('That file is bigger than 10 MB. Please choose a smaller one.');
        const cap = text.trim(); setText('');
        await send(cap, null, null, { file: { uri: a.uri, name: a.name || 'file', mime: a.mimeType || 'application/octet-stream', size: a.size || 0 } });
        return;
      }
      const r = k === 'camera'
        ? (await ImagePicker.requestCameraPermissionsAsync()).granted ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 }) : { canceled: true }
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 10, quality: 0.9 });
      if (r.canceled || !r.assets || !r.assets.length) return;
      // Made smaller on the phone first (1600 px at most): a 4 MB photo becomes about 300 KB.
      const small = await Promise.all(r.assets.slice(0, 10).map(async (a) => { const o = await manipulateAsync(a.uri, (a.width || 1600) > 1600 ? [{ resize: { width: 1600 } }] : [], { compress: 0.75, format: SaveFormat.JPEG }); return { uri: o.uri, w: o.width, h: o.height, name: 'photo.jpg', mime: 'image/jpeg' }; }));
      const cap = text.trim(); setText('');
      await send(cap, null, small);
    } catch (e) { setErr(e.message || 'That did not work. Please try again.'); }
  };

  const msgs = useMemo(() => {
    const server = (view && view.msgs) || [];
    const waiting = box.filter((p) => !server.some((m) => m.cid === p.cid)).map((p) => ({ id: `out-${p.cid}`, cid: p.cid, out: p, at: p.at, from: 'customer', text: p.body.text || '', tick: p.state, ...(p.local ? { photos: p.local.map((x) => ({ url: x.uri, w: x.w, h: x.h })) } : {}), ...(p.body.loc ? { loc: p.body.loc } : {}), ...(p.media && p.media.file ? { file: { name: p.media.file.name, url: '', gone: true } } : {}), ...(p.media && p.media.voice ? { voice: { dur: p.media.voice.dur, url: '' } } : {}) }));
    return [...server, ...waiting];
  }, [view, box]);
  useEffect(() => {
    const n = msgs.length;
    if (n > count.current && count.current && !atBottom.current) setDown((d) => ({ show: true, n: d.n + n - count.current }));
    else if (n > count.current) setTimeout(() => end(true), 60);
    count.current = n;
  }, [msgs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = Keyboard.addListener('keyboardDidShow', () => setTimeout(() => end(true), 120)); return () => k.remove(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  function end(animated) { try { list.current && list.current.scrollToEnd({ animated }); } catch (e) { /* not drawn */ } setDown({ show: false, n: 0 }); }
  const jump = (mid) => { pendingEnd.current = false; const i = msgs.findIndex((v) => v.id === mid); if (i < 0) return; try { list.current.scrollToIndex({ index: i, animated: true, viewPosition: 0.3 }); } catch (e) { /* not drawn */ } setFlash(mid); setTimeout(() => setFlash(''), 1400); };
  const hits = useMemo(() => (find && find.trim().length >= 2 ? msgs.filter((m) => !m.deleted && lineOf(m).toLowerCase().includes(find.trim().toLowerCase())).map((m) => m.id) : []), [find, msgs]);
  useEffect(() => { if (hits.length) { setFindAt(hits.length - 1); jump(hits[hits.length - 1]); } }, [hits.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = (d) => { if (!hits.length) return; const i = (findAt + d + hits.length) % hits.length; setFindAt(i); jump(hits[i]); };

  const react = async (m, e) => { setMenu(null); try { const r = await chatReact(chat.id, chat.key, m.id, e); setView(r); } catch (er) { setErr(er.message); } };
  const doAct = async (m, a, body) => { setMenu(null); setDel(false); try { const r = await chatAct(chat.id, chat.key, m.id, a, body); setView(r); } catch (e) { setErr(e.message); } };
  const startReply = (m) => { setMenu(null); setEditing(null); setReply(m); setTimeout(() => input.current && input.current.focus(), 80); };
  const hold = (m) => {
    if (m.out) { if (m.out.state !== 'sending') flush(); return; }
    tap(); setDel(false); setMenu(m);
  };
  // Voice messages (13 Dec 2026, native build): hold the microphone, let go to send, slide left to cancel.
  const rec = useRecorder(); // a stand-in that never records on the store app 2.1.0 (no expo-audio there)
  const recRef = useRef(rec); recRef.current = rec;
  const sendRef = useRef(send); sendRef.current = send;
  const holdMic = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { tap(); recRef.current.start().catch((e) => setErr(e.message || 'The microphone did not start.')); },
    onPanResponderMove: (e, g) => recRef.current.slide(g.dx),
    onPanResponderRelease: async () => { const r = await recRef.current.stop(); if (r) await sendRef.current('', null, null, { voice: r }); },
    onPanResponderTerminate: () => { recRef.current.cancel(); },
    onPanResponderTerminationRequest: () => false,
  })).current;

  const pins = (view && view.pins) || [];
  const pin = pins.length ? pins[pinAt % pins.length] : null;
  const mine = (m) => m.from === 'customer';
  const title = chat && chat.title ? `Help · ${chat.title}` : 'Help (Chat with us)';

  return (
    <Modal visible={Boolean(chat)} animationType="slide" onRequestClose={() => (photos ? setPhotos(null) : menu ? setMenu(null) : onClose())} statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
        <View style={[st.head, { paddingTop: inset.top + 8 }]}>
          <Pressable onPress={onClose} style={st.headBtn} accessibilityRole="button" accessibilityLabel="Close the chat" testID="chat-close"><Text style={{ fontSize: 22, color: C.brown }}>‹</Text></Pressable>
          <View style={{ flex: 1 }}>
            <Text style={st.title} numberOfLines={1} testID="chat-title">{title}</Text>
            <Text style={st.sub} numberOfLines={1}>{(view && view.note) || 'Cafe usually replies in a few minutes'}</Text>
          </View>
          <Pressable onPress={() => setFind(find == null ? '' : null)} style={st.headBtn} accessibilityRole="button" accessibilityLabel="Search in this chat" testID="chat-search"><Text style={{ fontSize: 17 }}>🔍</Text></Pressable>
        </View>
        {find != null ? (
          <View style={st.findRow}>
            <TextInput autoFocus value={find} onChangeText={setFind} placeholder="Search in this chat" placeholderTextColor={C.muted} style={st.find} accessibilityLabel="Search in this chat" />
            <Text style={{ color: C.muted, fontSize: 12, minWidth: 34, textAlign: 'center' }} accessibilityLiveRegion="polite">{hits.length ? `${findAt + 1}/${hits.length}` : find.trim().length >= 2 ? 'None' : ''}</Text>
            <Pressable onPress={() => step(-1)} style={st.small} hitSlop={4} accessibilityRole="button" accessibilityLabel="Earlier match"><Text>▲</Text></Pressable>
            <Pressable onPress={() => step(1)} style={st.small} hitSlop={4} accessibilityRole="button" accessibilityLabel="Later match"><Text>▼</Text></Pressable>
          </View>
        ) : null}
        {pin ? (
          <Pressable onPress={() => { jump(pin.id); setPinAt((n) => n + 1); }} style={st.pin} accessibilityRole="button" accessibilityLabel={`Pinned: ${pin.text}`}>
            <Text>📌</Text>
            <View style={{ flex: 1 }}><Text style={{ color: C.goldDark, fontWeight: '700', fontSize: 12 }}>Pinned{pins.length > 1 ? ` ${(pinAt % pins.length) + 1} of ${pins.length}` : ''}</Text><Text style={{ color: C.ink, fontSize: 13 }} numberOfLines={1}>{pin.text}</Text></View>
          </Pressable>
        ) : null}
        <FlatList ref={list} style={{ flex: 1 }} data={msgs} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 14, gap: 6 }} keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => { if (pendingEnd.current) end(false); }}
          onScrollBeginDrag={() => { pendingEnd.current = false; }}
          onScroll={(e) => { const { contentOffset: o, contentSize: c, layoutMeasurement: l } = e.nativeEvent; const gap = c.height - (o.y + l.height); atBottom.current = gap < 120; if (atBottom.current && down.show) setDown({ show: false, n: 0 }); else if (gap > 400 && !down.show) setDown((d) => ({ ...d, show: true })); }}
          scrollEventThrottle={100}
          onScrollToIndexFailed={(e) => setTimeout(() => { try { list.current.scrollToIndex({ index: e.index, animated: true, viewPosition: 0.3 }); } catch (er) { /* give up */ } }, 250)}
          ListEmptyComponent={view ? (
            <View style={st.empty}>
              <Text style={{ fontSize: 36 }}>💬</Text>
              <Text style={st.emptyTitle}>Ask us anything</Text>
              <Text style={st.emptyText}>Write to our staff here: a cake style (send a photo), your order, a table. We answer during opening hours. For something urgent, please call the cafe.</Text>
              <Pressable onPress={() => pick('photos')} style={st.cta} accessibilityRole="button" testID="chat-first-photo"><Text style={{ color: '#fff', fontWeight: '700' }}>📷  Send a photo</Text></Pressable>
            </View>
          ) : (
            // Loading the first time: grey bubbles where the messages will be (no spinner).
            <View style={{ gap: 10, paddingTop: 6 }} accessibilityLabel="Loading the messages">
              {[[0, 180], [1, 130], [0, 220], [1, 150]].map(([me, w], i) => <View key={i} style={{ alignSelf: me ? 'flex-end' : 'flex-start', width: w, height: 44, borderRadius: 18, backgroundColor: '#EFE8DC' }} />)}
            </View>
          )}
          renderItem={({ item: m, index }) => {
            const prev = msgs[index - 1];
            return (
              <View>
                {!prev || day(prev.at) !== day(m.at) ? <Text style={st.day}>{dayName(m.at)}</Text> : null}
                <Bubble m={m} mine={mine(m)} hit={flash === m.id || hits[findAt] === m.id} onHold={hold} onReply={startReply} onHeart={(x) => react(x, '❤️')} onQuote={jump} onPhotos={(l, i) => setPhotos({ l, i })} />
              </View>
            );
          }} />
        {down.show ? (
          <Pressable onPress={() => end(true)} style={st.down} accessibilityRole="button" accessibilityLabel="Go to the newest message">
            <Text style={{ fontSize: 18, color: C.brown }}>⌄</Text>
            {down.n ? <View style={st.downN}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{down.n}</Text></View> : null}
          </Pressable>
        ) : null}
        {err ? <Pressable onPress={() => setErr('')} style={st.err}><Text style={{ color: C.bad, flex: 1 }}>{err}</Text><Text style={{ color: C.bad }}>✕</Text></Pressable> : null}
        {reply || editing ? (
          <View style={st.replyBar}>
            <View style={{ flex: 1, borderLeftWidth: 3, borderLeftColor: C.goldDark, paddingLeft: 10 }}>
              <Text style={{ color: C.goldDark, fontWeight: '700', fontSize: 13 }} numberOfLines={1}>{editing ? 'Edit message' : `Reply to ${mine(reply) ? 'yourself' : reply.by || 'Pick Me Cafe'}`}</Text>
              <Text style={{ color: C.muted, fontSize: 13 }} numberOfLines={1}>{lineOf(editing || reply)}</Text>
            </View>
            <Pressable onPress={() => { setReply(null); if (editing) { setEditing(null); setText(''); } }} style={st.small} accessibilityRole="button" accessibilityLabel="Cancel"><Text style={{ color: C.muted, fontWeight: '700' }}>✕</Text></Pressable>
          </View>
        ) : null}
        <View style={[st.form, { paddingBottom: Math.max(inset.bottom, 10) }]}>
          {!editing ? <Pressable onPress={() => { Keyboard.dismiss(); setAttach(true); }} style={st.plus} accessibilityRole="button" accessibilityLabel="Send a photo, a file or your location" testID="chat-attach"><Text style={{ fontSize: 24, color: C.goldDark }}>＋</Text></Pressable> : null}
          <TextInput ref={input} value={text} onChangeText={setText} placeholder={editing ? 'Change the message' : 'Type a message'} placeholderTextColor={C.muted} multiline maxLength={2000} style={st.input} accessibilityLabel="Your message" testID="chat-input" textBreakStrategy="simple" />
          {text.trim() || editing || Platform.OS === 'web' || !CAN.voice ? (
            <Pressable onPress={() => send()} disabled={!text.trim() && !editing} style={[st.send, !text.trim() && !editing && { opacity: 0.45 }]} accessibilityRole="button" accessibilityLabel={editing ? 'Save the change' : 'Send'} testID="chat-send"><Text style={{ color: '#fff', fontSize: 19 }}>{editing ? '✓' : '➤'}</Text></Pressable>
          ) : (
            <View testID="chat-mic" {...holdMic.panHandlers} style={st.send} accessible accessibilityRole="button" accessibilityLabel="Voice message" accessibilityHint="Hold to record, let go to send, slide left to cancel"><Text style={{ color: '#fff', fontSize: 19 }}>🎤</Text></View>
          )}
        </View>
        {rec.on ? (
          <View style={[st.form, st.recBar, { paddingBottom: Math.max(inset.bottom, 10) }]} pointerEvents="none">
            <Text style={{ color: C.bad, fontSize: 18 }}>●</Text>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16, width: 54, fontVariant: ['tabular-nums'] }}>{dur(rec.secs)}</Text>
            <Text style={{ flex: 1, color: rec.cancelling ? C.bad : C.muted, fontWeight: '700' }} numberOfLines={1}>{rec.cancelling ? 'Let go to cancel' : '‹ Slide left to cancel'}</Text>
          </View>
        ) : null}
      </KeyboardAvoidingView>

      {/* the + : photos, camera, location */}
      <Modal visible={attach} transparent animationType="fade" onRequestClose={() => setAttach(false)}>
        <Pressable style={st.shade} onPress={() => setAttach(false)} accessible={false} />
        <View style={[st.sheet, { paddingBottom: Math.max(inset.bottom, 16) }]}>
          <Text style={st.sheetTitle}>Send</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {[['photos', '🖼', 'Photos'], ['camera', '📸', 'Camera'], ...(CAN.file ? [['file', '📄', 'File']] : []), ['loc', '📍', 'Location']].map(([k, i, l]) => (
              <Pressable key={k} onPress={() => pick(k)} style={st.attach} accessibilityRole="button" accessibilityLabel={l} testID={`attach-${k}`}><Text style={{ fontSize: 28 }}>{i}</Text><Text style={{ color: C.ink, fontWeight: '600' }}>{l}</Text></Pressable>
            ))}
          </View>
          <Row label="Cancel" onPress={() => setAttach(false)} />
        </View>
      </Modal>

      {/* holding a message */}
      <Modal visible={Boolean(menu)} transparent animationType="fade" onRequestClose={() => setMenu(null)}>
        <Pressable style={st.shade} onPress={() => setMenu(null)} accessible={false} />
        {menu ? (
          <View style={[st.sheet, { paddingBottom: Math.max(inset.bottom, 16) }]}>
            {del ? (
              <View style={{ gap: 8 }}>
                <Text style={st.sheetTitle}>Delete this message?</Text>
                {mine(menu) && Date.now() - Date.parse(menu.at) < 2 * 86400e3 ? <Row label="Delete for everyone" bad onPress={() => doAct(menu, 'delete', { everyone: true })} /> : null}
                <Row label="Delete for me" onPress={() => doAct(menu, 'delete', { everyone: false })} />
                <Row label="Cancel" onPress={() => setDel(false)} />
              </View>
            ) : (
              <View>
                <Text style={{ color: C.muted, marginBottom: 10 }} numberOfLines={2}>{lineOf(menu)}</Text>
                {!menu.deleted ? (
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                    {EMOJI.map((e) => <Pressable key={e} onPress={() => react(menu, e)} style={[st.emoji, (menu.reacts || []).some((r) => r.mine && r.e === e) && { backgroundColor: C.gold }]} accessibilityRole="button" accessibilityLabel={`React ${e}`}><Text style={{ fontSize: 24 }}>{e}</Text></Pressable>)}
                  </View>
                ) : null}
                {!menu.deleted ? <Row icon="↩" label="Reply" onPress={() => startReply(menu)} /> : null}
                {menu.text && !menu.deleted ? <Row icon="⧉" label="Copy" onPress={() => { setMenu(null); Share.share({ message: menu.text }).catch(() => {}); }} /> : null}
                {mine(menu) && !menu.deleted && Date.now() - Date.parse(menu.at) < EDIT_MIN * 60e3 && !menu.loc ? <Row icon="✎" label="Edit" onPress={() => { const m = menu; setMenu(null); setReply(null); setEditing(m); setText(m.text || ''); setTimeout(() => input.current && input.current.focus(), 80); }} /> : null}
                {!menu.deleted ? <Row icon="📌" label={menu.pinned ? 'Unpin' : 'Pin'} onPress={() => doAct(menu, 'pin', { on: !menu.pinned })} /> : null}
                {!menu.deleted ? <Row icon="ⓘ" label="Info" onPress={() => { const m = menu; setMenu(null); setInfo(m); }} /> : null}
                <Row icon="🗑" label="Delete" bad onPress={() => setDel(true)} />
                <Row label="Cancel" onPress={() => setMenu(null)} />
              </View>
            )}
          </View>
        ) : null}
      </Modal>

      {/* message info */}
      <Modal visible={Boolean(info)} transparent animationType="fade" onRequestClose={() => setInfo(null)}>
        <Pressable style={st.shade} onPress={() => setInfo(null)} accessible={false} />
        {info ? (
          <View style={[st.sheet, { paddingBottom: Math.max(inset.bottom, 16) }]}>
            <Text style={st.sheetTitle}>Message info</Text>
            <Text style={{ color: C.ink, marginBottom: 6 }}>Sent {dayName(info.at)} at {clock(info.at)}{mine(info) ? '' : ` by ${info.by || 'Pick Me Cafe'}`}</Text>
            {info.edited ? <Text style={{ color: C.muted, marginBottom: 6 }}>Edited at {clock(info.edited)}</Text> : null}
            {mine(info) ? <Text style={{ color: info.tick === 'seen' ? '#2F8FD0' : C.muted }}>{info.tick === 'seen' ? '✓✓ Seen by the cafe' : info.tick === 'got' ? '✓✓ Delivered to the cafe' : '✓ Sent'}</Text> : null}
            <Row label="Close" onPress={() => setInfo(null)} />
          </View>
        ) : null}
      </Modal>
      {photos ? <Viewer list={photos.l} start={photos.i} onClose={() => setPhotos(null)} /> : null}
    </Modal>
  );
}

function Row({ icon, label, onPress, bad }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.row, pressed && { backgroundColor: C.goldSoft }]} accessibilityRole="button" accessibilityLabel={label}>
      {icon ? <Text style={{ width: 26, textAlign: 'center', fontSize: 17, color: bad ? C.bad : C.goldDark }}>{icon}</Text> : null}
      <Text style={{ color: bad ? C.bad : C.ink, fontSize: 16, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

// "Reduce motion" (the phone's accessibility setting): a swiped message snaps back without moving.
let reduce = false;
AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduce = Boolean(v); }).catch(() => {});
const back = (x) => { if (reduce) x.setValue(0); else Animated.timing(x, { toValue: 0, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); };
// One message: swipe right to reply, hold for the menu, tap twice for a heart.
function Bubble({ m, mine, hit, onHold, onReply, onHeart, onQuote, onPhotos }) {
  const x = useRef(new Animated.Value(0)).current;
  const fired = useRef(false);
  const lastTap = useRef(0);
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (e, g) => g.dx > 12 && Math.abs(g.dy) < 10,
    // One buzz when the swipe is far enough to reply; back into place in 200 ms, easing out, no bounce.
    onPanResponderMove: (e, g) => { const v = Math.max(0, Math.min(g.dx, 90)); x.setValue(v); if (v >= 64 && !fired.current) { fired.current = true; tap(); } else if (v < 64) fired.current = false; },
    onPanResponderRelease: () => { if (fired.current && !m.deleted && !m.out) onReply(m); fired.current = false; back(x); },
    onPanResponderTerminate: () => back(x),
  })).current;
  const big = !m.deleted && !(m.photos || m.photo || m.file || m.voice || m.loc) ? bigEmoji(m.text) : 0;
  const pics = m.photos || (m.photo ? [{ url: m.photo }] : null);
  const fg = mine ? '#fff' : C.brown;
  const sub = mine ? 'rgba(255,255,255,0.8)' : C.muted;
  const tapIt = () => { const t = Date.now(); if (t - lastTap.current < 300) { lastTap.current = 0; if (!m.deleted && !m.out) { tap(); onHeart(m); } } else lastTap.current = t; };
  const tick = m.tick === 'seen' ? '✓✓' : m.tick === 'got' ? '✓✓' : m.tick === 'sent' ? '✓' : m.tick === 'failed' ? '⚠︎' : m.tick ? '🕓' : '';
  return (
    <View style={{ flexDirection: 'row', justifyContent: mine ? 'flex-end' : 'flex-start' }}>
      <View style={{ maxWidth: '82%' }}>
        <Animated.View {...pan.panHandlers} style={{ alignItems: mine ? 'flex-end' : 'flex-start', transform: [{ translateX: x }] }}>
          <Pressable onPress={tapIt} onLongPress={() => onHold(m)} delayLongPress={320} accessibilityHint="Hold for more: react, reply, copy, edit, delete" testID={`msg-${m.id}`}
            style={[big ? { paddingHorizontal: 4, minWidth: 54 * big } : [st.bubble, mine ? st.mine : st.theirs, { minWidth: 86 }], hit && { borderWidth: 2, borderColor: '#D98A1B' }]}>
            {!mine && !big ? <Text style={st.by} numberOfLines={1}>{m.by || 'Pick Me Cafe'}</Text> : null}
            {m.fwd ? <Text style={{ color: sub, fontStyle: 'italic', fontSize: 12 }}>↪ Forwarded</Text> : null}
            {m.deleted ? <Text style={{ color: sub, fontStyle: 'italic' }}>🚫 {mine ? 'You deleted this message' : 'This message was deleted'}</Text> : (
              <View>
                {m.reply ? (
                  <Pressable onPress={() => onQuote(m.reply.id)} style={[st.quote, mine && { backgroundColor: 'rgba(255,255,255,0.16)', borderLeftColor: '#F3DFAE' }]}>
                    <Text style={{ color: mine ? '#F3DFAE' : C.goldDark, fontWeight: '700', fontSize: 12 }} numberOfLines={1}>{m.reply.name}</Text>
                    <Text style={{ color: mine ? 'rgba(255,255,255,0.88)' : C.muted, fontSize: 13 }} numberOfLines={2}>{m.reply.text}</Text>
                  </Pressable>
                ) : null}
                {pics ? <Pics list={pics} onOpen={(i) => onPhotos(pics, i)} /> : null}
                {m.photoGone ? <Text style={{ color: sub, fontSize: 13, fontStyle: 'italic' }}>📷 Photo removed after 5 days</Text> : null}
                {m.file ? <Pressable onPress={() => !m.file.gone && Linking.openURL(`${full(m.file.url)}?n=${encodeURIComponent(m.file.name)}`)} style={[st.card, mine && { backgroundColor: 'rgba(255,255,255,0.16)' }]} accessibilityRole="link"><Text style={{ fontSize: 26 }}>📄</Text><View style={{ flex: 1 }}><Text style={{ color: fg, fontWeight: '700' }} numberOfLines={2}>{m.file.name}</Text><Text style={{ color: sub, fontSize: 12 }}>{m.file.gone ? 'Removed' : 'Tap to open'}</Text></View></Pressable> : null}
                {m.voice ? <Voice v={m.voice} mine={mine} /> : null}
                {m.loc ? <Pressable onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${m.loc.lat},${m.loc.lng}`)} style={[st.card, mine && { backgroundColor: 'rgba(255,255,255,0.16)' }]} accessibilityRole="link"><Text style={{ fontSize: 26 }}>📍</Text><View style={{ flex: 1 }}><Text style={{ color: fg, fontWeight: '700' }}>{m.loc.label || 'Location'}</Text><Text style={{ color: sub, fontSize: 12 }}>Open in Maps</Text></View></Pressable> : null}
                {m.text ? <Rich text={m.text} big={big} color={fg} mine={mine} /> : null}
                {m.text && !big ? <LinkCard text={m.text} mine={mine} /> : null}
              </View>
            )}
            <View style={st.foot}>
              {m.pinned ? <Text style={{ fontSize: 10, marginRight: 3 }}>📌</Text> : null}
              {m.edited && !m.deleted ? <Text style={{ color: big ? C.muted : sub, fontSize: 11, marginRight: 4 }}>edited</Text> : null}
              <Text style={{ color: big ? C.muted : sub, fontSize: 11 }} numberOfLines={1}>{clock(m.at)}</Text>
              {mine && tick ? <Text style={{ marginLeft: 4, fontSize: 11.5, fontWeight: '800', color: m.tick === 'seen' ? '#7FD0FF' : big ? C.muted : sub }} accessibilityLabel={m.tick === 'seen' ? 'Seen' : m.tick === 'got' ? 'Delivered' : 'Sent'}>{tick}</Text> : null}
            </View>
          </Pressable>
          {(m.reacts || []).length ? <View style={st.reacts}><Text style={{ fontSize: 14 }}>{m.reacts.map((r) => r.e).join(' ')}</Text>{m.reacts.some((r) => !r.mine) ? <Text style={{ fontSize: 11, color: C.muted }}>{m.reacts.some((r) => r.mine) ? ' you and the cafe' : ' the cafe'}</Text> : null}</View> : null}
        </Animated.View>
      </View>
    </View>
  );
}
function Rich({ text, big, color, mine }) {
  const ps = useMemo(() => parts(text), [text]);
  const link = { color: mine ? '#DCEEFF' : '#2D6CDF', textDecorationLine: 'underline' };
  return <Text textBreakStrategy="simple" style={big ? { fontSize: 44, lineHeight: 52 } : { color, fontSize: 15, lineHeight: 21 }}>{ps.map((p, i) => (p.url ? <Text key={i} style={link} onPress={() => Linking.openURL(p.url)}>{p.t}</Text> : p.tel ? <Text key={i} style={link} onPress={() => Linking.openURL(`tel:${p.tel}`)}>{p.t}</Text> : <Text key={i}>{p.t}</Text>))}</Text>;
}
function LinkCard({ text, mine }) {
  const u = (parts(text).find((p) => p.url) || {}).url;
  const [p, setP] = useState(null);
  useEffect(() => { let live = true; if (u) preview(u).then((v) => live && setP(v)); return () => { live = false; }; }, [u]);
  if (!u || !p) return null;
  return (
    <Pressable onPress={() => Linking.openURL(p.url)} style={[st.card, { marginTop: 6 }, mine && { backgroundColor: 'rgba(255,255,255,0.16)' }]} accessibilityRole="link">
      {p.image ? <Image source={{ uri: p.image }} style={{ width: 48, height: 48, borderRadius: 8 }} /> : null}
      <View style={{ flex: 1 }}><Text numberOfLines={2} style={{ color: mine ? '#fff' : C.brown, fontWeight: '700', fontSize: 13 }}>{p.title}</Text><Text style={{ color: mine ? 'rgba(255,255,255,0.8)' : C.muted, fontSize: 12 }} numberOfLines={1}>{p.host}</Text></View>
    </Pressable>
  );
}
function Pics({ list, onOpen }) {
  const W = 230;
  const one = list.length === 1;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3, width: W, marginBottom: 4 }}>
      {list.slice(0, 4).map((p, i) => {
        const w = one ? W : list.length === 3 && i === 0 ? W : (W - 3) / 2;
        const h = one ? Math.max(150, Math.min(290, p.w && p.h ? (W * p.h) / p.w : W)) : list.length === 3 && i === 0 ? 140 : (W - 3) / 2;
        return (
          <Pressable key={i} onPress={() => !p.gone && onOpen(i)} style={{ width: w, height: h, borderRadius: 12, overflow: 'hidden', backgroundColor: C.line }} accessibilityRole="imagebutton" accessibilityLabel="Photo, open it full screen">
            {p.gone ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.muted, fontSize: 12 }}>📷 Removed</Text></View> : <Image source={{ uri: full(p.url) }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />}
            {i === 3 && list.length > 4 ? <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' }]}><Text style={{ color: '#fff', fontSize: 24, fontWeight: '700' }}>+{list.length - 4}</Text></View> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
// Holding the microphone (13 Dec 2026, needs the app build with expo-audio): records AAC, one channel, 64 kbit/s
// (about 0.5 MB a minute) until let go; sliding to the left cancels; 4 minutes at most. The same as the staff app.
const NO_REC = { on: false, cancelling: false, secs: 0, async start() {}, slide() {}, async stop() { return null; }, cancel() {} };
// CAN.voice never changes while the app runs, so the hooks below are always called in the same order.
function useRecorder() {
  if (!CAN.voice) return NO_REC;
  return useAudioRecorderReal(); // eslint-disable-line react-hooks/rules-of-hooks
}
function useAudioRecorderReal() {
  const A = require('expo-audio'); // eslint-disable-line global-require
  const opts = useMemo(() => ({ ...A.RecordingPresets.HIGH_QUALITY, sampleRate: 22050, numberOfChannels: 1, bitRate: 64000 }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const r = A.useAudioRecorder(opts);
  const stt = A.useAudioRecorderState(r, 250);
  const [on, setOn] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const going = useRef(false);
  const dx = useRef(0);
  const msRef = useRef(0); msRef.current = stt.durationMillis || 0;
  const secs = Math.floor((stt.durationMillis || 0) / 1000);
  const api0 = {
    on, cancelling, secs,
    async start() {
      const p = await A.AudioModule.requestRecordingPermissionsAsync();
      if (!p.granted) throw new Error('Allow the microphone for Pick Me Cafe to send a voice message.');
      await A.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await r.prepareToRecordAsync();
      r.record();
      going.current = true; dx.current = 0;
      setOn(true); setCancelling(false);
    },
    slide(x) { dx.current = x; setCancelling(x < -80); },
    async stop() {
      if (!going.current) return null;
      going.current = false;
      const ms = msRef.current;
      try { await r.stop(); } catch (e) { /* stopped already */ }
      A.setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
      setOn(false); setCancelling(false);
      if (dx.current < -80 || ms < 800 || !r.uri) return null;
      return { uri: r.uri, dur: Math.round(ms / 1000) };
    },
    cancel() { if (going.current) { going.current = false; r.stop().catch(() => {}); } setOn(false); setCancelling(false); },
  };
  useEffect(() => { if (on && secs >= 240) api0.stop(); }, [on, secs]); // eslint-disable-line react-hooks/exhaustive-deps
  return api0;
}

// The cafe's voice message, played inside the app: a small hidden web page with the sound (no new app parts needed).
const SPEEDS = [1, 1.5, 2];
function Voice({ v, mine }) {
  const [on, setOn] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [speed, setSpeed] = useState(1);
  const web = useRef(null);
  const audioWeb = useRef(null);
  const fg = mine ? '#fff' : C.goldDark;
  if (v.gone) return <Text style={{ color: mine ? '#fff' : C.muted, fontStyle: 'italic' }}>🎤 Voice message removed</Text>;
  const html = `<html><body><audio id="a" src="${full(v.url)}" preload="auto"></audio><script>var a=document.getElementById('a');function s(t){window.ReactNativeWebView.postMessage(JSON.stringify(t))}a.ontimeupdate=function(){s({at:a.currentTime})};a.onended=function(){a.currentTime=0;s({end:1})};a.onplay=function(){s({playing:1})};a.onpause=function(){s({playing:0})};</script></body></html>`;
  const run = (js) => { if (web.current) web.current.injectJavaScript(`${js};true;`); };
  const toggle = () => {
    if (Platform.OS === 'web') { if (!audioWeb.current) { audioWeb.current = new window.Audio(full(v.url)); audioWeb.current.ontimeupdate = () => setAt(audioWeb.current.currentTime); audioWeb.current.onended = () => setPlaying(false); } audioWeb.current.playbackRate = speed; if (playing) { audioWeb.current.pause(); setPlaying(false); } else { audioWeb.current.play(); setPlaying(true); } return; }
    if (!on) { setOn(true); setPlaying(true); return; }
    run(playing ? 'a.pause()' : `a.playbackRate=${speed};a.play()`);
  };
  const next = () => { const s2 = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; setSpeed(s2); run(`a.playbackRate=${s2}`); if (audioWeb.current) audioWeb.current.playbackRate = s2; };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, width: 220, paddingVertical: 2 }}>
      <Pressable onPress={toggle} style={[st.play, { backgroundColor: mine ? 'rgba(255,255,255,0.2)' : C.goldSoft }]} accessibilityRole="button" accessibilityLabel={playing ? 'Pause the voice message' : 'Play the voice message'}><Text style={{ color: fg, fontWeight: '800' }}>{playing ? '❚❚' : '▶'}</Text></Pressable>
      <View style={{ flex: 1 }}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: mine ? 'rgba(255,255,255,0.3)' : C.line }}><View style={{ height: 4, borderRadius: 2, backgroundColor: mine ? '#fff' : C.gold, width: `${v.dur ? Math.min(100, (at / v.dur) * 100) : 0}%` }} /></View>
        <Text style={{ color: mine ? 'rgba(255,255,255,0.8)' : C.muted, fontSize: 11.5, marginTop: 4 }}>🎤 {dur(at || v.dur)}</Text>
      </View>
      <Pressable onPress={next} style={st.speed} accessibilityRole="button" accessibilityLabel={`Speed ${speed} times`}><Text style={{ color: fg, fontWeight: '800', fontSize: 12 }}>{speed}x</Text></Pressable>
      {on && WebView ? (
        <WebView ref={web} source={{ html, baseUrl: BASE }} style={{ width: 1, height: 1, opacity: 0, position: 'absolute' }} mediaPlaybackRequiresUserAction={false} allowsInlineMediaPlayback originWhitelist={['*']}
          onLoadEnd={() => run(`a.playbackRate=${speed};a.play()`)}
          onMessage={(e) => { try { const d = JSON.parse(e.nativeEvent.data); if (d.at != null) setAt(d.at); if (d.end) { setPlaying(false); setAt(0); } if (d.playing != null) setPlaying(Boolean(d.playing)); } catch (er) { /* ignore */ } }} />
      ) : null}
    </View>
  );
}
// Photos full screen: swipe between them, pinch or tap twice to zoom.
function Viewer({ list, start, onClose }) {
  const W = Dimensions.get('window').width;
  const H = Dimensions.get('screen').height;
  const [at, setAt] = useState(start || 0);
  const [zoomed, setZoomed] = useState(false);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <FlatList style={{ flex: 1 }} data={list} horizontal pagingEnabled scrollEnabled={!zoomed} initialScrollIndex={start || 0} getItemLayout={(d, i) => ({ length: W, offset: W * i, index: i })} keyExtractor={(p, i) => String(i)} showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / W))}
          renderItem={({ item }) => <Zoom uri={full(item.url)} w={W} h={H} onZoom={setZoomed} />} />
        <View style={{ position: 'absolute', top: (Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 44) + 6, left: 12, right: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={onClose} style={st.viewerBtn} accessibilityRole="button" accessibilityLabel="Close the photo"><Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>✕</Text></Pressable>
          <Text style={{ color: '#fff' }}>{list.length > 1 ? `${at + 1} of ${list.length}` : ''}</Text>
          <Pressable onPress={() => Linking.openURL(full(list[at].url))} style={[st.viewerBtn, { width: 'auto', paddingHorizontal: 14 }]} accessibilityRole="button" accessibilityLabel="Save the photo"><Text style={{ color: '#fff', fontWeight: '700' }}>Save</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}
function Zoom({ uri, w, h, onZoom }) {
  const sc = useRef(new Animated.Value(1)).current;
  const tx = useRef(new Animated.Value(0)).current;
  const ty = useRef(new Animated.Value(0)).current;
  const S = useRef({ s: 1, x: 0, y: 0, d0: 0, s0: 1, x0: 0, y0: 0, tap: 0 }).current;
  const set = (v, x, y) => { S.s = v; S.x = x; S.y = y; sc.setValue(v); tx.setValue(x); ty.setValue(y); onZoom(v > 1.02); };
  const dist = (t) => Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: (e) => { const n = Date.now(); if (e.nativeEvent.touches.length === 1 && n - S.tap < 280) set(S.s > 1.02 ? 1 : 2.2, 0, 0); S.tap = n; return e.nativeEvent.touches.length >= 2 || S.s > 1.02; },
    onMoveShouldSetPanResponder: (e) => e.nativeEvent.touches.length >= 2 || S.s > 1.02,
    onPanResponderGrant: (e) => { const t = e.nativeEvent.touches; S.s0 = S.s; S.x0 = S.x; S.y0 = S.y; S.d0 = t.length >= 2 ? dist(t) : 0; },
    onPanResponderMove: (e, g) => { const t = e.nativeEvent.touches; if (t.length >= 2) { if (!S.d0) S.d0 = dist(t); set(Math.max(1, Math.min(4, (S.s0 * dist(t)) / S.d0)), S.x, S.y); } else if (S.s > 1.02) set(S.s, S.x0 + g.dx, S.y0 + g.dy); },
    onPanResponderRelease: () => { S.d0 = 0; if (S.s <= 1.02) set(1, 0, 0); },
  })).current;
  return (
    <View {...pan.panHandlers} style={{ width: w, height: h, justifyContent: 'center', overflow: 'hidden' }}>
      <Animated.Image source={{ uri }} resizeMode="contain" style={{ width: w, height: h * 0.8, transform: [{ translateX: tx }, { translateY: ty }, { scale: sc }] }} />
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingBottom: 10, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.line },
  headBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: SERIF, fontSize: 20, color: C.brown, fontWeight: '700' },
  sub: { color: C.ok, fontSize: 12.5, marginTop: 1 },
  findRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.line },
  find: { flex: 1, minWidth: 0, height: 40, borderRadius: 20, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff', paddingHorizontal: 14, color: C.brown },
  small: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3EDE3' },
  pin: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 7, backgroundColor: C.goldSoft, borderBottomWidth: 1, borderBottomColor: C.line },
  day: { alignSelf: 'center', color: C.muted, fontSize: 12, marginVertical: 8, backgroundColor: '#F1EADC', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, overflow: 'hidden' },
  bubble: { borderRadius: 18, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6 },
  mine: { backgroundColor: C.goldDark, borderBottomRightRadius: 6 },
  theirs: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, borderBottomLeftRadius: 6 },
  by: { color: C.goldDark, fontSize: 12, fontWeight: '700', marginBottom: 2 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', marginTop: 3 },
  quote: { borderLeftWidth: 3, borderLeftColor: C.goldDark, backgroundColor: '#F6F0E4', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 5 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F6F0E4', borderRadius: 12, padding: 8, marginBottom: 4, width: 230 },
  reacts: { flexDirection: 'row', alignItems: 'center', marginTop: -4, marginHorizontal: 8, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: C.line, paddingHorizontal: 7, paddingVertical: 2 },
  play: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  speed: { paddingHorizontal: 8, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(160,140,100,0.5)' },
  down: { position: 'absolute', right: 16, bottom: 96, width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', ...shadow },
  downN: { position: 'absolute', top: -6, right: -4, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  err: { flexDirection: 'row', gap: 8, marginHorizontal: 12, marginBottom: 6, padding: 10, borderRadius: 12, backgroundColor: C.badSoft },
  replyBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line },
  recBar: { position: 'absolute', left: 0, right: 62, bottom: 0, alignItems: 'center', minHeight: 64, borderTopWidth: 0 },
  form: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 10, paddingTop: 8, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line },
  plus: { width: 42, height: 46, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 46, maxHeight: 120, borderWidth: 1, borderColor: C.line, borderRadius: 23, backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, color: C.brown, fontSize: 15 },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.goldDark, alignItems: 'center', justifyContent: 'center' },
  shade: { ...StyleSheet.absoluteFillObject, backgroundColor: C.shade },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18 },
  sheetTitle: { fontFamily: SERIF, fontSize: 20, color: C.brown, fontWeight: '700', marginBottom: 12 },
  attach: { flex: 1, height: 92, borderRadius: 16, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', gap: 6 },
  emoji: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1EADC' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 50, paddingHorizontal: 8, borderRadius: 12 },
  empty: { alignItems: 'center', paddingVertical: 50, paddingHorizontal: 24, gap: 8 },
  emptyTitle: { fontFamily: SERIF, fontSize: 20, color: C.brown, fontWeight: '700' },
  emptyText: { color: C.muted, textAlign: 'center', lineHeight: 20 },
  cta: { marginTop: 8, minHeight: 46, paddingHorizontal: 20, borderRadius: 23, backgroundColor: C.goldDark, alignItems: 'center', justifyContent: 'center' },
  viewerBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
});
