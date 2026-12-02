// Version 2.0.1 (owner, 2 Dec 2026): WhatsApp-style parts shared by the Team chat, the private chats and the
// customers' chats: swipe a message to the right (or hold it) to reply with a quote, hold it to react with an emoji,
// tap a reaction to see who reacted, tap a quote to jump to the message it answers.
import React, { useRef, useState } from 'react';
import { View, Text, TextInput, Animated, PanResponder } from 'react-native';
import { C, shadow, themed } from './theme';
import { Press, Sheet, Btn, Small } from './ui';

export const QUICK_EMOJI = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

// A message that can be swiped to the right to reply (and held for the emoji sheet).
export function Swipe({ onReply, onHold, style, children }) {
  const x = useRef(new Animated.Value(0)).current;
  const fired = useRef(false);
  const pan = useRef(PanResponder.create({
    // Only a clear sideways swipe to the right: the list still scrolls up and down.
    onMoveShouldSetPanResponder: (e, g) => g.dx > 12 && Math.abs(g.dy) < 10,
    onPanResponderGrant: () => { fired.current = false; },
    onPanResponderMove: (e, g) => { const v = Math.max(0, Math.min(g.dx, 90)); x.setValue(v); if (v >= 64) fired.current = true; },
    onPanResponderRelease: () => { if (fired.current && onReply) onReply(); Animated.spring(x, { toValue: 0, useNativeDriver: true, speed: 20, bounciness: 6 }).start(); },
    onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
  })).current;
  const hint = x.interpolate({ inputRange: [0, 64], outputRange: [0, 1], extrapolate: 'clamp' });
  return (
    <View>
      <Animated.Text style={[s.replyHint, { opacity: hint }]}>↩</Animated.Text>
      <Animated.View {...pan.panHandlers} style={[style, { transform: [{ translateX: x }] }]}>
        <Press quiet scale={0.98} onLongPress={onHold} delayLongPress={320}>{children}</Press>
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
      <Text style={{ color: dark ? 'rgba(255,255,255,0.88)' : C.muted, fontSize: 13 }} numberOfLines={2}>{reply.text}</Text>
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

// Above the typing box while answering a message.
export function ReplyBar({ reply, onClose }) {
  if (!reply) return null;
  return (
    <View style={s.replyBar}>
      <View style={{ flex: 1, borderLeftWidth: 3, borderLeftColor: C.gold, paddingLeft: 10 }}>
        <Text style={{ color: C.goldDark, fontWeight: '800', fontSize: 13 }} numberOfLines={1}>Reply to {reply.who}</Text>
        <Text style={{ color: C.muted, fontSize: 13 }} numberOfLines={1}>{reply.text || '📷 Photo'}</Text>
      </View>
      <Press testID="reply-x" onPress={onClose} style={s.replyX}><Text style={{ color: C.muted, fontWeight: '800' }}>✕</Text></Press>
    </View>
  );
}

// Held message: the emoji row, any other emoji, and Reply. `msg` = { who, text, reacts }.
export function HoldSheet({ msg, onClose, onReact, onReply }) {
  const [any, setAny] = useState('');
  const close = () => { setAny(''); onClose(); };
  return (
    <Sheet open={Boolean(msg)} onClose={close}>
      {msg ? (
        <View>
          <Small numberOfLines={2} style={{ marginBottom: 12 }}>{msg.who}: {msg.text || '📷 Photo'}</Small>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 }}>
            {QUICK_EMOJI.map((e, i) => {
              const on = (msg.reacts || []).some((r) => r.e === e && r.mine);
              return <Press key={e} testID={`react-${i}`} onPress={() => { setAny(''); onReact(e); }} style={[s.emoji, on && s.emojiOn]}><Text style={{ fontSize: 26 }}>{e}</Text></Press>;
            })}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 12 }}>
            <TextInput value={any} onChangeText={setAny} placeholder="+ Any other emoji" placeholderTextColor="#B3A794" style={[s.input, { flex: 1, maxHeight: 48 }]} maxLength={16} />
            <Btn small kind="line" title="Use it" disabled={!any.trim()} onPress={() => { const e = any.trim(); setAny(''); onReact(e); }} />
          </View>
          <Btn kind="dark" icon="↩" title="Reply" onPress={() => { setAny(''); onReply(); }} />
        </View>
      ) : null}
    </Sheet>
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

const s = themed(() => ({
  quote: { borderLeftWidth: 3, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 6 },
  quoteDark: { backgroundColor: 'rgba(255,255,255,0.14)', borderLeftColor: '#F3DFAE' },
  quoteLight: { backgroundColor: '#F6F0E4', borderLeftColor: C.gold },
  quoteName: { color: C.goldDark, fontWeight: '800', fontSize: 12.5 },
  reacts: { flexDirection: 'row', gap: 6, marginTop: -6, backgroundColor: C.card, borderRadius: 14, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: C.line, ...shadow },
  replyHint: { position: 'absolute', left: 4, top: '40%', fontSize: 18, color: C.muted },
  replyBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line },
  replyX: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3EDE3' },
  emoji: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F6F0E4' },
  emojiOn: { backgroundColor: C.gold },
  input: { backgroundColor: '#FBF8F2', borderWidth: 1.5, borderColor: C.line, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, fontSize: 16, color: C.ink },
}));
