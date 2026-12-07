// The parts of a chat, shared by the Team chat, the private chats and the customers' chats.
// Version 2.0.1 (owner, 2 Dec 2026): swipe a message to the right (or hold it) to reply with a quote, hold it to react
// with an emoji, tap a reaction to see who reacted, tap a quote to jump to the message it answers.
// Next build (owner, 5 Dec 2026: "like WhatsApp / Messenger, every feature except chat backgrounds"): photos (a grid,
// full screen with pinch zoom), files, voice messages (1x / 1.5x / 2x), a location, links with a small preview, phone
// numbers to tap, @names, "Forwarded", "edited", ticks (✓ sent, ✓✓ delivered, blue ✓✓ seen), double-tap for a heart,
// big emojis without a bubble, and the long-press menu (react, reply, copy, forward, edit, delete, pin, info).
//
// The thin-bar bubbles (owner's phone, 5 Dec 2026: "Ohh" broke into "Oh / h", the name into "Ow / ner", the time into
// "6:36 / PM"): Android measured the text of a bubble that shrinks to its message too narrow. A bubble now has a
// width it never goes under (enough for the name and the time on one line), the name and the time never wrap, and the
// text uses Android's simple line breaking.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, Animated, PanResponder, Image, Modal, Linking, FlatList, Dimensions, Platform, StatusBar, Easing, AccessibilityInfo } from 'react-native';
import { tap } from './press';
import { C, shadow, themed, clock } from './theme';
import { Press, Sheet, Btn, Small, Avatar } from './ui';
import * as api from './api';
import { parts, firstUrl, preview, dur, mapUrl, fileIcon, size, bigEmoji } from './chatkit';

export const QUICK_EMOJI = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
// "Reduce motion" (the phone's accessibility setting): messages snap back without moving.
let reduce = false;
AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduce = Boolean(v); }).catch(() => {});
AccessibilityInfo.addEventListener && AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { reduce = Boolean(v); });

// A message that can be swiped to the right to reply, held for the menu, and tapped twice for a heart.
export function Swipe({ onReply, onHold, onDouble, style, children }) {
  const x = useRef(new Animated.Value(0)).current;
  const fired = useRef(false);
  const lastTap = useRef(0);
  const pan = useRef(PanResponder.create({
    // Only a clear sideways swipe to the right: the list still scrolls up and down.
    onMoveShouldSetPanResponder: (e, g) => g.dx > 12 && Math.abs(g.dy) < 10,
    onPanResponderGrant: () => { fired.current = false; },
    // One buzz the moment the swipe is far enough to reply (with the ↩ fully shown), not on every move.
    onPanResponderMove: (e, g) => { const v = Math.max(0, Math.min(g.dx, 90)); x.setValue(v); if (v >= 64 && !fired.current) { fired.current = true; tap(); } else if (v < 64) fired.current = false; },
    onPanResponderRelease: () => { if (fired.current && onReply) onReply(); back(); },
    onPanResponderTerminate: () => back(),
  })).current;
  // Back into place: 200 ms, easing out, no bounce; at once when the phone asks for less motion.
  function back() { if (reduce) { x.setValue(0); return; } Animated.timing(x, { toValue: 0, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }
  const hint = x.interpolate({ inputRange: [0, 64], outputRange: [0, 1], extrapolate: 'clamp' });
  const tapTwice = () => { const t = Date.now(); if (t - lastTap.current < 300) { lastTap.current = 0; if (onDouble) { tap(); onDouble(); } } else lastTap.current = t; };
  // `style` (where the message sits: its largest width, left or right) belongs to the outer box, whose own parent is the
  // full-width row: a width in % of a box that shrinks to its content is what made Android draw thin bars.
  const flat = Array.isArray(style) ? Object.assign({}, ...style) : style || {};
  const { alignItems, ...outer } = flat;
  return (
    <View style={outer}>
      <Animated.Text style={[s.replyHint, { opacity: hint }]}>↩</Animated.Text>
      <Animated.View {...pan.panHandlers} style={[{ alignItems: alignItems || 'flex-start' }, { transform: [{ translateX: x }] }]}>
        <Press quiet scale={0.98} onPress={onDouble ? tapTwice : undefined} onLongPress={onHold ? () => { tap(); onHold(); } : undefined} delayLongPress={320}>{children}</Press>
      </Animated.View>
    </View>
  );
}

// The quoted message inside a bubble. `dark`: the bubble is dark (own messages).
export function Quote({ reply, dark, onPress }) {
  if (!reply) return null;
  return (
    <Press quiet scale={0.98} onPress={onPress} style={[s.quote, dark ? s.quoteDark : s.quoteLight]}>
      <Text style={[s.quoteName, dark && { color: '#F3DFAE' }]} numberOfLines={1}>{reply.mine ? 'You' : reply.name}</Text>
      <Text style={{ color: dark ? 'rgba(255,255,255,0.88)' : C.muted, fontSize: 13 }} numberOfLines={2} textBreakStrategy="simple">{reply.text}</Text>
    </Press>
  );
}

// The emojis under a bubble.
export function Reacts({ list, right, onPress }) {
  if (!list || !list.length) return null;
  return (
    <Press quiet scale={0.95} onPress={onPress} style={[s.reacts, right ? { alignSelf: 'flex-end', marginRight: 8 } : { alignSelf: 'flex-start', marginLeft: 8 }]}>
      {list.map((r) => <Text key={r.e} style={{ fontSize: 14, color: C.ink }}>{r.e}{r.n > 1 ? <Text style={{ fontSize: 11, color: C.muted }}> {r.n}</Text> : null}</Text>)}
    </Press>
  );
}

// Above the typing box while answering (or changing) a message.
export function ReplyBar({ reply, onClose, title }) {
  if (!reply) return null;
  return (
    <View style={s.replyBar}>
      <View style={{ flex: 1, borderLeftWidth: 3, borderLeftColor: C.gold, paddingLeft: 10 }}>
        <Text style={{ color: C.goldDark, fontWeight: '800', fontSize: 13 }} numberOfLines={1}>{title || `Reply to ${reply.who}`}</Text>
        <Text style={{ color: C.muted, fontSize: 13 }} numberOfLines={1}>{reply.text || '📷 Photo'}</Text>
      </View>
      <Press testID="reply-x" onPress={onClose} style={s.replyX}><Text style={{ color: C.muted, fontWeight: '800' }}>✕</Text></Press>
    </View>
  );
}

// ---------- inside a bubble ----------
const TICK = { sent: '✓', got: '✓✓', seen: '✓✓', wait: '🕓', sending: '🕓', failed: '⚠︎' };
export function Ticks({ tick, dark }) {
  if (!tick) return null;
  const color = tick === 'seen' ? '#4FB6F0' : tick === 'failed' ? C.bad : dark ? 'rgba(255,255,255,0.75)' : C.muted;
  return <Text style={{ color, fontSize: 11.5, fontWeight: '800', marginLeft: 4 }} accessibilityLabel={tick === 'seen' ? 'Seen' : tick === 'got' ? 'Delivered' : tick === 'sent' ? 'Sent' : 'Waiting to send'}>{TICK[tick]}</Text>;
}
// Text with links, phone numbers and @names that can be tapped.
export function RichText({ text, style, dark, names }) {
  const list = useMemo(() => parts(text), [text]);
  const link = { color: dark ? '#CFE6FF' : C.blue, textDecorationLine: 'underline' };
  return (
    <Text style={style} textBreakStrategy="simple" selectable={false}>
      {list.map((p, i) => (p.url ? <Text key={i} style={link} onPress={() => Linking.openURL(p.url)}>{p.t}</Text>
        : p.tel ? <Text key={i} style={link} onPress={() => Linking.openURL(`tel:${p.tel}`)}>{p.t}</Text>
          : p.at && (!names || names.some((n) => n.toLowerCase().startsWith(p.at.toLowerCase()))) ? <Text key={i} style={{ fontWeight: '800', color: dark ? '#F3DFAE' : C.goldDark }}>{p.t}</Text>
            : <Text key={i}>{p.t}</Text>))}
    </Text>
  );
}
// A small card for the first link of a message.
export function LinkCard({ text, dark }) {
  const u = firstUrl(text);
  const [p, setP] = useState(null);
  useEffect(() => { let live = true; if (u) preview(u).then((v) => { if (live) setP(v); }); return () => { live = false; }; }, [u]);
  if (!u || !p) return null;
  return (
    <Press quiet scale={0.98} onPress={() => Linking.openURL(p.url)} style={[s.link, dark ? { backgroundColor: 'rgba(255,255,255,0.12)' } : { backgroundColor: C.soft2 }]}>
      {p.image ? <Image source={{ uri: p.image }} style={{ width: 52, height: 52, borderRadius: 8, backgroundColor: C.line }} /> : null}
      <View style={{ flex: 1 }}>
        <Text numberOfLines={2} style={{ color: dark ? '#fff' : C.ink, fontWeight: '800', fontSize: 13 }}>{p.title}</Text>
        <Text numberOfLines={1} style={{ color: dark ? 'rgba(255,255,255,0.75)' : C.muted, fontSize: 12 }}>{p.host}</Text>
      </View>
    </Press>
  );
}
// Photos: one big, or a grid of up to four (the fourth says +N).
export function Photos({ list, onOpen }) {
  const shown = list.slice(0, 4);
  const one = list.length === 1;
  const W = 236;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3, width: one ? W : W, marginBottom: 4 }}>
      {shown.map((p, i) => {
        const w = one ? W : list.length === 3 && i === 0 ? W : (W - 3) / 2;
        const h = one ? Math.max(150, Math.min(300, p.w && p.h ? (W * p.h) / p.w : W)) : list.length === 3 && i === 0 ? 140 : (W - 3) / 2;
        return (
          <Press key={i} quiet scale={0.98} onPress={() => !p.gone && onOpen(i)} style={{ width: w, height: h, borderRadius: 12, overflow: 'hidden', backgroundColor: C.line }}>
            {p.gone ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.muted, fontSize: 12 }}>📷 Removed</Text></View> : <Image source={{ uri: api.imageUrl(p.url) }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />}
            {i === 3 && list.length > 4 ? <View style={s.more}><Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>+{list.length - 4}</Text></View> : null}
          </Press>
        );
      })}
    </View>
  );
}
export function FileCard({ f, dark }) {
  const open = () => !f.gone && Linking.openURL(`${api.imageUrl(f.url)}?n=${encodeURIComponent(f.name || '')}`);
  return (
    <Press quiet scale={0.98} onPress={open} style={[s.file, dark ? { backgroundColor: 'rgba(255,255,255,0.12)' } : { backgroundColor: C.soft2 }]}>
      <Text style={{ fontSize: 28 }}>{fileIcon(f)}</Text>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={2} style={{ color: dark ? '#fff' : C.ink, fontWeight: '800', fontSize: 14 }} textBreakStrategy="simple">{f.name}</Text>
        <Text style={{ color: dark ? 'rgba(255,255,255,0.75)' : C.muted, fontSize: 12 }}>{f.gone ? 'Removed' : `${size(f.size)}${f.size ? ' · ' : ''}Tap to open`}</Text>
      </View>
    </Press>
  );
}
export function LocCard({ loc, dark }) {
  return (
    <Press quiet scale={0.98} onPress={() => Linking.openURL(mapUrl(loc))} style={[s.file, dark ? { backgroundColor: 'rgba(255,255,255,0.12)' } : { backgroundColor: C.soft2 }]}>
      <Text style={{ fontSize: 28 }}>📍</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ color: dark ? '#fff' : C.ink, fontWeight: '800', fontSize: 14 }}>{loc.label || 'Location'}</Text>
        <Text style={{ color: dark ? 'rgba(255,255,255,0.75)' : C.muted, fontSize: 12 }}>Open in Maps</Text>
      </View>
    </Press>
  );
}
// A voice message. The player is made only when it is played (a list of voice messages costs nothing).
const SPEEDS = [1, 1.5, 2];
export function VoiceNote({ v, dark }) {
  const [on, setOn] = useState(false);
  const [speed, setSpeed] = useState(1);
  if (v.gone) return <Text style={{ color: dark ? '#fff' : C.muted, fontStyle: 'italic' }}>🎤 Voice message removed</Text>;
  const next = () => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]);
  return on ? <VoicePlayer v={v} dark={dark} speed={speed} onSpeed={next} />
    : <VoiceRow dark={dark} playing={false} at={0} total={v.dur} onPlay={() => setOn(true)} speed={speed} onSpeed={next} />;
}
function VoiceRow({ dark, playing, at, total, onPlay, speed, onSpeed }) {
  const frac = total ? Math.min(1, at / total) : 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, width: 220, paddingVertical: 2 }}>
      <Press testID="voice-play" onPress={onPlay} style={[s.play, { backgroundColor: dark ? 'rgba(255,255,255,0.18)' : C.goldSoft }]}><Text style={{ color: dark ? '#fff' : C.goldDark, fontSize: 16, fontWeight: '800' }}>{playing ? '❚❚' : '▶'}</Text></Press>
      <View style={{ flex: 1 }}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: dark ? 'rgba(255,255,255,0.3)' : C.line }}><View style={{ height: 4, borderRadius: 2, width: `${frac * 100}%`, backgroundColor: dark ? '#fff' : C.gold }} /></View>
        <Text style={{ color: dark ? 'rgba(255,255,255,0.8)' : C.muted, fontSize: 11.5, marginTop: 4 }}>🎤 {dur(playing || at ? at : total)}</Text>
      </View>
      <Press onPress={onSpeed} style={s.speed}><Text style={{ color: dark ? '#fff' : C.goldDark, fontWeight: '800', fontSize: 12 }}>{speed}x</Text></Press>
    </View>
  );
}
function VoicePlayer({ v, dark, speed, onSpeed }) {
  const A = require('expo-audio');
  const player = A.useAudioPlayer({ uri: api.imageUrl(v.url) });
  const st = A.useAudioPlayerStatus(player);
  useEffect(() => { A.setAudioModeAsync({ playsInSilentMode: true }).catch(() => {}); player.play(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { try { if (player.setPlaybackRate) player.setPlaybackRate(speed); else player.playbackRate = speed; } catch (e) { /* the phone plays at 1x */ } }, [speed, player]);
  useEffect(() => { if (st.didJustFinish) { player.pause(); player.seekTo(0); } }, [st.didJustFinish]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = () => { if (st.playing) player.pause(); else player.play(); };
  return <VoiceRow dark={dark} playing={st.playing} at={st.currentTime || 0} total={st.duration || v.dur} onPlay={toggle} speed={speed} onSpeed={onSpeed} />;
}

// One message. `m`: the message as the server gives it; `mine`; `dark` (own bubble colour is dark);
// `head` (the first of a run from the same person: name and picture); `names` (@names to colour).
export function Bubble({ m, mine, head, name, avatar, dark, mineColor, names, hit, onReply, onHold, onReacts, onQuote, onHeart, onPhotos, showAvatar }) {
  const ownDark = mine && dark;
  const big = !m.deleted && !m.photos && !m.file && !m.voice && !m.loc && !m.photo && bigEmoji(m.text);
  const textColor = ownDark ? '#fff' : C.ink;
  const sub = ownDark ? 'rgba(255,255,255,0.75)' : C.muted;
  const photos = m.photos || (m.photo && m.fromCustomer ? [{ url: m.photo }] : null);
  const body = (
    <View style={[big ? s.big : [s.msg, mine ? [s.me, { backgroundColor: mineColor || C.dark }] : s.them], { minWidth: big ? 58 * big : head && !mine ? 128 : 86 }, hit && s.hit]}>
      {head && !mine ? <Text style={s.name} numberOfLines={1}>{name}</Text> : null}
      {m.fwd ? <Text style={{ color: sub, fontSize: 12, fontStyle: 'italic', marginBottom: 2 }} numberOfLines={1}>↪ Forwarded</Text> : null}
      {m.deleted ? <Text style={{ color: sub, fontStyle: 'italic', fontSize: 14 }} textBreakStrategy="simple">🚫 {mine ? 'You deleted this message' : 'This message was deleted'}</Text> : (
        <View>
          <Quote reply={m.reply} dark={ownDark} onPress={() => m.reply && onQuote && onQuote(m.reply.id)} />
          {photos ? <Photos list={photos} onOpen={(i) => onPhotos && onPhotos(photos, i)} /> : null}
          {m.photoGone ? <Text style={{ color: sub, fontSize: 13, fontStyle: 'italic' }}>📷 Photo removed after 5 days</Text> : null}
          {m.file ? <FileCard f={m.file} dark={ownDark} /> : null}
          {m.voice ? <VoiceNote v={m.voice} dark={ownDark} /> : null}
          {m.loc ? <LocCard loc={m.loc} dark={ownDark} /> : null}
          {m.text ? <RichText text={m.text} dark={ownDark} names={names} style={big ? { fontSize: 44, lineHeight: 52 } : { color: textColor, fontSize: 15, lineHeight: 21 }} /> : null}
          {m.text && !big ? <LinkCard text={m.text} dark={ownDark} /> : null}
        </View>
      )}
      <View style={s.foot}>
        {m.pinned ? <Text style={{ fontSize: 10, marginRight: 4 }}>📌</Text> : null}
        {m.edited && !m.deleted ? <Text style={{ color: sub, fontSize: 11, marginRight: 4 }} numberOfLines={1}>edited</Text> : null}
        <Text style={{ color: big ? C.muted : sub, fontSize: 11 }} numberOfLines={1}>{m.byLine ? `${m.byLine} · ` : ''}{clock(m.at)}</Text>
        {mine ? <Ticks tick={m.tick} dark={ownDark && !big} /> : null}
      </View>
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end', justifyContent: mine ? 'flex-end' : 'flex-start' }}>
      {!mine && showAvatar ? <View style={{ width: 32 }}>{head ? <Avatar uri={avatar ? api.imageUrl(avatar) : ''} name={name} size={32} /> : null}</View> : null}
      <Swipe onReply={() => !m.deleted && onReply && onReply(m)} onHold={() => onHold && onHold(m)} onDouble={!m.deleted && onHeart ? () => onHeart(m) : undefined} style={{ maxWidth: '80%', alignItems: mine ? 'flex-end' : 'flex-start' }}>
        {body}
        <Reacts list={m.reacts} right={mine} onPress={() => onReacts && onReacts(m)} />
      </Swipe>
    </View>
  );
}

// While a chat loads for the first time: grey bubbles where the messages will be (no spinner).
export function SkeletonChat() {
  const rows = [[0, 180], [1, 120], [0, 220], [1, 160], [0, 90]];
  return (
    <View style={{ padding: 14, gap: 10 }} accessibilityLabel="Loading the messages">
      {rows.map(([me, w], i) => <View key={i} style={{ alignSelf: me ? 'flex-end' : 'flex-start', width: w, height: 44, borderRadius: 18, backgroundColor: C.soft2 }} />)}
    </View>
  );
}

// ---------- the long-press menu ----------
// `msg` = { who, text, reacts, can: { edit, copy, forward, pin, pinned, info, del, delAll } }.
export function HoldSheet({ msg, onClose, onReact, onReply, onCopy, onForward, onEdit, onPin, onInfo, onDelete }) {
  const [any, setAny] = useState('');
  const [del, setDel] = useState(false);
  const close = () => { setAny(''); setDel(false); onClose(); };
  const can = (msg && msg.can) || {};
  const act = (f) => () => { setAny(''); setDel(false); f(); };
  return (
    <Sheet open={Boolean(msg)} onClose={close}>
      {msg ? (
        del ? (
          <View style={{ gap: 10 }}>
            <Text style={{ color: C.ink, fontSize: 18, fontWeight: '800' }}>Delete this message?</Text>
            {can.delAll ? <Btn testID="del-all" kind="dark" title="Delete for everyone" onPress={act(() => onDelete(true))} /> : null}
            <Btn testID="del-me" kind="line" title="Delete for me" onPress={act(() => onDelete(false))} />
            <Btn kind="ghost" title="Cancel" onPress={() => setDel(false)} />
          </View>
        ) : (
          <View>
            <Small numberOfLines={2} style={{ marginBottom: 12 }}>{msg.who}: {msg.text || '📷 Photo'}</Small>
            {!msg.deleted ? (
              <>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 }}>
                  {QUICK_EMOJI.map((e, i) => {
                    const on = (msg.reacts || []).some((r) => r.e === e && r.mine);
                    return <Press key={e} testID={`react-${i}`} onPress={act(() => onReact(e))} style={[s.emoji, on && s.emojiOn]}><Text style={{ fontSize: 26 }}>{e}</Text></Press>;
                  })}
                </View>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 12 }}>
                  <TextInput value={any} onChangeText={setAny} placeholder="+ Any other emoji" placeholderTextColor="#B3A794" style={[s.input, { flex: 1, maxHeight: 48 }]} maxLength={16} />
                  <Btn small kind="line" title="Use it" disabled={!any.trim()} onPress={act(() => onReact(any.trim()))} />
                </View>
              </>
            ) : null}
            <View style={s.menu}>
              {!msg.deleted ? <Item testID="m-reply" icon="↩" label="Reply" onPress={act(onReply)} /> : null}
              {can.copy ? <Item testID="m-copy" icon="⧉" label="Copy" onPress={act(onCopy)} /> : null}
              {can.forward ? <Item testID="m-forward" icon="↪" label="Forward" onPress={act(onForward)} /> : null}
              {can.edit ? <Item testID="m-edit" icon="✎" label="Edit" onPress={act(onEdit)} /> : null}
              {can.pin ? <Item testID="m-pin" icon="📌" label={can.pinned ? 'Unpin' : 'Pin'} onPress={act(onPin)} /> : null}
              {can.info ? <Item testID="m-info" icon="ⓘ" label="Info" onPress={act(onInfo)} /> : null}
              <Item testID="m-delete" icon="🗑" label="Delete" bad onPress={() => setDel(true)} />
              <Item testID="m-cancel" icon="✕" label="Cancel" onPress={close} />
            </View>
          </View>
        )
      ) : null}
    </Sheet>
  );
}
function Item({ icon, label, onPress, bad, testID }) {
  return (
    <Press testID={testID} onPress={onPress} scale={0.97} style={s.item}>
      <Text style={{ width: 26, fontSize: 17, color: bad ? C.bad : C.goldDark, textAlign: 'center' }}>{icon}</Text>
      <Text style={{ color: bad ? C.bad : C.ink, fontSize: 16, fontWeight: '700' }}>{label}</Text>
    </Press>
  );
}

// Tap a reaction: who reacted; your own can be taken off.
export function WhoSheet({ msg, onClose, onReact }) {
  return (
    <Sheet open={Boolean(msg)} onClose={onClose} title="Reactions">
      {msg ? (
        <View style={{ gap: 10 }}>
          {(msg.reacts || []).map((r) => (
            <View key={r.e} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text style={{ fontSize: 26 }}>{r.e}</Text>
              <Text style={{ flex: 1, color: C.ink, fontSize: 15 }}>{(r.names || []).join(', ')}</Text>
              {r.mine ? <Btn small kind="line" title="Remove mine" onPress={() => onReact(r.e)} /> : null}
            </View>
          ))}
        </View>
      ) : null}
    </Sheet>
  );
}

// Message info: when it was sent and, for one's own, who has it and who has read it.
export function InfoSheet({ info, onClose }) {
  const when = (iso) => (iso ? `${new Date(Date.parse(iso) + 345 * 60e3).toUTCString().slice(0, 11)} · ${clock(iso)}` : '');
  return (
    <Sheet open={Boolean(info)} onClose={onClose} title="Message info">
      {info ? (
        <View style={{ gap: 10 }}>
          <Text style={{ color: C.ink, fontSize: 15 }}>Sent {when(info.at)}{info.by ? ` by ${info.by}` : ''}</Text>
          {info.edited ? <Text style={{ color: C.muted }}>Edited {when(info.edited)}</Text> : null}
          {(info.people || []).length ? (info.people.map((p) => (
            <View key={p.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ flex: 1, color: C.ink, fontSize: 15, fontWeight: '700' }}>{p.name}</Text>
              <Ticks tick={p.seen ? 'seen' : p.got ? 'got' : 'sent'} />
              <Text style={{ color: C.muted, width: 80 }}>{p.seen ? 'Seen' : p.got ? 'Delivered' : 'Not yet'}</Text>
            </View>
          ))) : info.tick ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Ticks tick={info.tick} /><Text style={{ color: C.muted }}>{info.tick === 'seen' ? 'Seen' : info.tick === 'got' ? 'Delivered' : 'Sent, not delivered yet'}</Text></View>
          ) : null}
        </View>
      ) : null}
    </Sheet>
  );
}

// Forward: choose up to five chats.
export function ForwardSheet({ open, onClose, onSend }) {
  const [rows, setRows] = useState([]);
  const [pick, setPick] = useState([]);
  useEffect(() => { if (!open) return; setPick([]); api.places().then((r) => setRows(r.rows || [])).catch(() => setRows([{ id: 'team', name: 'Team · Everyone', icon: '👥' }])); }, [open]);
  const flip = (id) => setPick((p) => (p.includes(id) ? p.filter((v) => v !== id) : p.length >= 5 ? p : [...p, id]));
  return (
    <Sheet open={open} onClose={onClose} title="Forward to" footer={<Btn testID="fwd-send" kind="dark" title={pick.length ? `Send to ${pick.length}` : 'Choose a chat'} disabled={!pick.length} onPress={() => onSend(pick)} />}>
      <View style={{ gap: 8 }}>
        {rows.map((r) => (
          <Press key={r.id} testID={`fwd-${r.id}`} onPress={() => flip(r.id)} scale={0.98} style={[s.place, pick.includes(r.id) && { borderColor: C.gold, backgroundColor: C.goldSoft }]}>
            <Text style={{ fontSize: 18 }}>{r.icon}</Text>
            <Text style={{ flex: 1, color: C.ink, fontWeight: '700', fontSize: 15 }} numberOfLines={1}>{r.name}</Text>
            <Text style={{ fontSize: 18, color: pick.includes(r.id) ? C.goldDark : C.line }}>{pick.includes(r.id) ? '●' : '○'}</Text>
          </Press>
        ))}
      </View>
    </Sheet>
  );
}

// The + next to the typing box.
export function AttachSheet({ open, onClose, onPick }) {
  const opts = [['photos', '🖼', 'Photos'], ['camera', '📸', 'Camera'], ['file', '📄', 'File (PDF, Word, Excel)'], ['loc', '📍', 'My location']];
  return (
    <Sheet open={open} onClose={onClose} title="Send">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {opts.map(([k, icon, label]) => (
          <Press key={k} testID={`attach-${k}`} onPress={() => onPick(k)} scale={0.96} style={s.attach}>
            <Text style={{ fontSize: 28 }}>{icon}</Text>
            <Text style={{ color: C.ink, fontWeight: '700', fontSize: 13, textAlign: 'center' }} numberOfLines={2}>{label}</Text>
          </Press>
        ))}
      </View>
    </Sheet>
  );
}

// Photos full screen: swipe between them, pinch or tap twice to zoom, Save opens it in the phone's browser to keep.
export function PhotoViewer({ list, start, onClose }) {
  const W = Dimensions.get('window').width;
  const H = Dimensions.get('screen').height;
  const [at, setAt] = useState(start || 0);
  const [zoomed, setZoomed] = useState(false);
  if (!list) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <FlatList style={{ flex: 1 }} data={list} horizontal pagingEnabled scrollEnabled={!zoomed} initialScrollIndex={start || 0} getItemLayout={(d, i) => ({ length: W, offset: W * i, index: i })}
          keyExtractor={(p, i) => `${i}`} showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / W))}
          renderItem={({ item }) => <ZoomImage uri={api.imageUrl(item.url)} width={W} height={H} onZoom={setZoomed} />} />
        <View style={[s.viewerTop, { top: (Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 44) + 6 }]}>
          <Press testID="viewer-x" onPress={onClose} style={s.viewerBtn}><Text style={{ color: '#fff', fontSize: 18, fontWeight: '800' }}>✕</Text></Press>
          <Text style={{ color: '#fff', fontWeight: '700' }}>{list.length > 1 ? `${at + 1} of ${list.length}` : ''}</Text>
          <Press onPress={() => Linking.openURL(api.imageUrl(list[at].url))} style={[s.viewerBtn, { width: 'auto', paddingHorizontal: 14 }]}><Text style={{ color: '#fff', fontWeight: '800' }}>Save</Text></Press>
        </View>
      </View>
    </Modal>
  );
}
function ZoomImage({ uri, width, height, onZoom }) {
  const scale = useRef(new Animated.Value(1)).current;
  const tx = useRef(new Animated.Value(0)).current;
  const ty = useRef(new Animated.Value(0)).current;
  const st = useRef({ s: 1, x: 0, y: 0, d0: 0, s0: 1, x0: 0, y0: 0, tap: 0 }).current;
  const set = (sv, x, y) => { st.s = sv; st.x = x; st.y = y; scale.setValue(sv); tx.setValue(x); ty.setValue(y); onZoom(sv > 1.02); };
  const dist = (t) => Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: (e) => e.nativeEvent.touches.length >= 2 || st.s > 1.02,
    onMoveShouldSetPanResponder: (e) => e.nativeEvent.touches.length >= 2 || st.s > 1.02,
    onPanResponderGrant: (e) => {
      const t = e.nativeEvent.touches;
      st.s0 = st.s; st.x0 = st.x; st.y0 = st.y; st.d0 = t.length >= 2 ? dist(t) : 0;
      if (t.length === 1) { const now = Date.now(); if (now - st.tap < 280) set(1, 0, 0); st.tap = now; }
    },
    onPanResponderMove: (e, g) => {
      const t = e.nativeEvent.touches;
      if (t.length >= 2) { if (!st.d0) st.d0 = dist(t); set(Math.max(1, Math.min(4, (st.s0 * dist(t)) / st.d0)), st.x, st.y); } else if (st.s > 1.02) set(st.s, st.x0 + g.dx, st.y0 + g.dy);
    },
    onPanResponderRelease: () => { st.d0 = 0; if (st.s <= 1.02) set(1, 0, 0); },
  })).current;
  const lastTap = useRef(0);
  const dbl = () => { const n = Date.now(); if (n - lastTap.current < 280) set(st.s > 1.02 ? 1 : 2.2, 0, 0); lastTap.current = n; };
  return (
    <View {...pan.panHandlers} style={{ width, height, justifyContent: 'center', overflow: 'hidden' }}>
      <Press quiet scale={1} onPress={dbl}>
        <Animated.Image source={{ uri }} style={{ width, height: height * 0.8, transform: [{ translateX: tx }, { translateY: ty }, { scale }] }} resizeMode="contain" />
      </Press>
    </View>
  );
}

const s = themed(() => ({
  quote: { borderLeftWidth: 3, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 6 },
  quoteDark: { backgroundColor: 'rgba(255,255,255,0.14)', borderLeftColor: '#F3DFAE' },
  quoteLight: { backgroundColor: C.soft2, borderLeftColor: C.gold },
  quoteName: { color: C.goldDark, fontWeight: '800', fontSize: 12.5 },
  reacts: { flexDirection: 'row', gap: 6, marginTop: -6, backgroundColor: C.card, borderRadius: 14, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: C.line, ...shadow },
  replyHint: { position: 'absolute', left: 4, top: '40%', fontSize: 18, color: C.muted },
  replyBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line },
  replyX: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft2 },
  emoji: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft2 },
  emojiOn: { backgroundColor: C.gold },
  input: { backgroundColor: C.bg, borderWidth: 1.5, borderColor: C.line, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, fontSize: 16, color: C.ink },
  msg: { borderRadius: 18, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6 },
  me: { borderBottomRightRadius: 6 },
  them: { backgroundColor: C.card, borderBottomLeftRadius: 6, ...shadow },
  big: { paddingHorizontal: 4 },
  hit: { borderWidth: 2, borderColor: C.amber },
  name: { color: C.goldDark, fontWeight: '800', fontSize: 12.5, marginBottom: 2 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', marginTop: 3, flexShrink: 0 },
  link: { flexDirection: 'row', gap: 8, alignItems: 'center', borderRadius: 10, padding: 6, marginTop: 6, width: 236 },
  file: { flexDirection: 'row', gap: 10, alignItems: 'center', borderRadius: 12, padding: 10, marginBottom: 4, width: 236 },
  more: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  play: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  speed: { paddingHorizontal: 8, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(160,140,100,0.5)' },
  menu: { borderRadius: 16, backgroundColor: C.bg, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, height: 50, borderBottomWidth: 1, borderBottomColor: C.line },
  place: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card },
  attach: { width: '47%', height: 96, borderRadius: 16, backgroundColor: C.bg, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 8 },
  viewerTop: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  viewerBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
}));
