// One message. The cafe's side is at the right in soft gold, everyone else at the left on white. Hold it for the menu, slide
// it to the right to answer, tap it twice for a heart: the hands' habits from WhatsApp.
import React, { memo, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { act, Btn, Pic, Press, Txt, Icons as I } from '../../ui';
import { R, S, T, styles, useC } from '../../core/theme';
import { OUT } from '../../core/motion';
import { time } from '../../core/format';
import { tick as buzz } from '../../core/haptic';
import { call, openUrl } from '../../core/out';
import { Ban, CheckCheck, CircleAlert, Forward, Reply } from './icons';
import { FileCard, LinkCard, Photos, Place, Voice } from './Parts';
import { bigEmoji, firstUrl, initials, lineOf, parts } from './words';

const FAR = 56; // how far a slide must go to mean "answer"
const TICK = { sent: 'sent', got: 'delivered', seen: 'seen' };

function Marked({ text, find }) { // the words searched for, marked
  const C = useC(); const at = find ? text.toLowerCase().indexOf(find) : -1;
  if (at < 0) return text;
  return <>{text.slice(0, at)}<Text style={{ backgroundColor: C.gold, color: C.onGold }}>{text.slice(at, at + find.length)}</Text><Marked text={text.slice(at + find.length)} find={find} /></>;
}
function Words({ text, find, after }) {
  const C = useC();
  return (
    <Txt>
      {parts(text).map((p, n) => {
        const inside = <Marked text={p.t} find={find} />;
        if (p.at) return <Text key={n} style={{ color: C.goldText, fontWeight: '600' }}>{inside}</Text>;
        if (p.url || p.tel) return <Text key={n} accessibilityRole="link" onPress={() => act(() => (p.url ? openUrl(p.url) : call(p.tel)))} style={{ color: C.blue, textDecorationLine: 'underline' }}>{inside}</Text>;
        return <Text key={n}>{inside}</Text>;
      })}
      {after}
    </Txt>
  );
}
export function Ticks({ m, size = 15 }) {
  const C = useC();
  if (m.state) return m.state === 'failed' ? <CircleAlert size={size} color={C.bad} /> : <I.Clock size={size - 2} color={C.faint} />;
  if (!m.out || !m.tick || m.deleted) return null;
  const Icon = m.tick === 'sent' ? I.Check : CheckCheck;
  return <Icon size={size} color={m.tick === 'seen' ? C.blue : C.faint} strokeWidth={2.2} />;
}
export function Face({ name, uri, size = 44, online }) {
  const C = useC(); const letters = initials(name);
  return (
    <View>
      {uri ? <Pic uri={uri} size={size} round /> : <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.goldSoft, alignItems: 'center', justifyContent: 'center' }}>{letters ? <Txt t={size > 36 ? 'strong' : 'tiny'} c="goldText" style={{ fontWeight: '600' }} maxFontSizeMultiplier={1}>{letters}</Txt> : <I.User size={size * 0.45} color={C.goldText} strokeWidth={1.8} />}</View>}
      {online ? <View style={{ position: 'absolute', right: -1, bottom: -1, width: 13, height: 13, borderRadius: 7, backgroundColor: C.ok, borderWidth: 2, borderColor: C.card }} /> : null}
    </View>
  );
}
function Quote({ name, text, onPress, style }) {
  const s = useS();
  return <Press still={!onPress} disabled={!onPress} onPress={onPress} label={`Answer to ${name}: ${text}`} style={[s.quote, { opacity: 1 }, style]}><Txt t="tiny" c="goldText" numberOfLines={1} style={{ fontWeight: '700' }}>{name}</Txt><Txt t="small" c="soft" numberOfLines={2}>{text}</Txt></Press>;
}

// The bubble itself, also drawn (without `on`) above the menu while a message is held.
export function Body({ m, name, find, on = {} }) {
  const C = useC(); const s = useS();
  const big = !m.reply && !m.pics && !m.file && !m.voice && !m.loc && bigEmoji(m.text);
  const url = m.text && !m.pics && !m.file ? firstUrl(m.text) : '';
  const foot = `${m.edited ? 'Edited ' : ''}${time(m.at)}`;
  const room = <Text style={[T.tiny, { color: 'transparent' }]} accessibilityElementsHidden>{`\u00A0\u00A0\u00A0${foot.replace(/ /g, '\u00A0')}${m.pinned ? '\u00A0'.repeat(5) : ''}${m.out ? '\u00A0'.repeat(6) : ''}`}</Text>;
  const words = Boolean(m.text) && !big;
  return (
    <View style={[s.bubble, m.out ? s.out : s.in, big && s.bare]}>
      {name ? <Txt t="tiny" c="goldText" numberOfLines={1} style={{ fontWeight: '700' }}>{name}</Txt> : null}
      {m.fwd ? <View style={s.inline}><Forward size={13} color={C.faint} /><Txt t="tiny" c="faint">Forwarded</Txt></View> : null}
      {m.reply ? <Quote name={m.reply.name} text={m.reply.text} onPress={on.jump && (() => on.jump(m.reply.id))} /> : null}
      {m.pics ? <Photos pics={m.pics} onOpen={on.photos || (() => {})} /> : null}
      {m.file ? <FileCard file={m.file} /> : null}
      {m.voice ? <Voice voice={m.voice} /> : null}
      {m.loc ? <Place loc={m.loc} /> : null}
      {url && !m.deleted ? <LinkCard url={url} /> : null}
      {m.deleted ? <View style={s.inline}><Ban size={15} color={C.faint} /><Txt t="small" c="faint">This message was deleted{room}</Txt></View> : null}
      {big ? <Text style={T.hero} maxFontSizeMultiplier={1.2}>{m.text.trim()}</Text> : words ? <Words text={m.text} find={find} after={room} /> : null}
      <View style={[s.foot, (words || m.deleted) && s.over]} pointerEvents="none">
        {m.pinned ? <I.Pin size={12} color={C.faint} /> : null}
        <Txt t="tiny" c="faint" style={{ fontVariant: ['tabular-nums'] }}>{foot}</Txt>
        <Ticks m={m} />
      </View>
    </View>
  );
}

// on: { menu(m, rect), reply(m), heart(m), jump(id), photos(list, n), who(m), again(cid), drop(cid) }, the same object always.
function Message({ m, name, face, first, last, group, find, lit, on }) {
  const C = useC(); const s = useS(); const still = useReducedMotion();
  const box = useRef(null); const x = useSharedValue(0); const passed = useRef(false);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const arrow = useAnimatedStyle(() => ({ opacity: Math.min(1, x.get() / FAR), transform: [{ scale: 0.6 + Math.min(1, x.get() / FAR) * 0.4 }] }));
  const menu = () => box.current && box.current.measureInWindow((px, py, width, height) => on.menu(m, { x: px, y: py, width, height }));
  const live = !m.deleted && !m.state;
  const pan = Gesture.Pan().enabled(live).activeOffsetX(14).failOffsetX(-10).failOffsetY([-12, 12]).runOnJS(true)
    .onUpdate((e) => { const to = Math.max(0, Math.min(FAR + 16, e.translationX)); if (to >= FAR && !passed.current) { passed.current = true; buzz(); } if (to < FAR) passed.current = false; if (!still) x.set(to); })
    .onFinalize(() => { if (passed.current) on.reply(m); passed.current = false; x.set(withTiming(0, { duration: 200, easing: OUT })); });
  const hold = Gesture.LongPress().enabled(!m.state).minDuration(320).runOnJS(true).onStart(() => { buzz(); menu(); });
  const twice = Gesture.Tap().enabled(live).numberOfTaps(2).runOnJS(true).onStart(() => on.heart(m));
  const plain = !m.pics && !m.file && !m.voice && !m.loc;
  const said = `${m.out ? name || 'You' : name || face || ''}, ${time(m.at)}. ${m.reply ? `Answer to: ${m.reply.text}. ` : ''}${lineOf(m)}${m.state === 'failed' ? `. Not sent: ${m.error}` : m.state ? '. Waiting to be sent' : m.out && m.tick ? `. ${TICK[m.tick]}` : ''}`;
  const speak = { accessibilityLabel: said, accessibilityHint: live ? 'Has a menu' : undefined, accessibilityActions: m.state ? [] : [{ name: 'activate' }, { name: 'reply', label: 'Reply' }, { name: 'menu', label: 'Open the menu' }], onAccessibilityAction: (e) => (e.nativeEvent.actionName === 'reply' ? on.reply(m) : menu()) };
  return (
    <View style={{ paddingTop: first ? S.md : 3, paddingHorizontal: S.lg, alignItems: m.out ? 'flex-end' : 'flex-start' }}>
      <View style={[{ flexDirection: 'row', alignItems: 'flex-end', gap: S.sm, maxWidth: '82%' }]}>
        {group && !m.out ? <View style={{ width: 30 }}>{last ? <Face name={face} uri={m.avatar} size={30} /> : null}</View> : null}
        <Animated.View style={[s.arrow, arrow]} pointerEvents="none"><Reply size={18} color={C.goldText} /></Animated.View>
        <GestureDetector gesture={Gesture.Race(pan, hold, twice)} touchAction="pan-y" userSelect="none">
          <Animated.View ref={box} style={[{ flexShrink: 1 }, slide]} testID={`msg-${m.id || m.cid}`} accessible={plain} {...speak}>
            <Body m={m} name={first ? name : ''} find={find} on={on} />
            {lit ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, s.lit]} /> : null}
          </Animated.View>
        </GestureDetector>
        {plain ? null : <View accessible accessibilityRole="button" accessibilityLabel={`${said}. Open its menu`} onAccessibilityTap={menu} style={s.touch} />}
      </View>
      {m.reacts && m.reacts.length ? (
        <Press onPress={() => on.who(m)} hitSlop={10} label={`Reactions: ${m.reacts.map((r) => `${r.e} ${r.names.join(', ')}`).join('; ')}`} style={[s.reacts, group && !m.out && { marginLeft: 46 }]} testID={`reacts-${m.id}`}>
          {m.reacts.map((r) => <Txt key={r.e} t="small">{r.e}{(r.n || r.names.length) > 1 ? ` ${r.n || r.names.length}` : ''}</Txt>)}
        </Press>
      ) : null}
      {m.state === 'waiting' && m.tried ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}><Txt t="small" c="soft">Sent when the internet is back</Txt><Btn small kind="quiet" title="Delete" onPress={() => on.drop(m.cid)} /></View>
      ) : null}
      {m.state === 'failed' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', gap: S.xs }}>
          <Txt t="small" c="bad">Not sent. {m.error}</Txt><Btn small kind="quiet" title="Send again" onPress={() => on.again(m.cid)} /><Btn small kind="quiet" title="Delete" onPress={() => on.drop(m.cid)} />
        </View>
      ) : null}
    </View>
  );
}
export default memo(Message);

const useS = styles((C) => ({
  bubble: { borderRadius: R.lg, paddingHorizontal: S.md, paddingVertical: S.sm, gap: S.xs, borderWidth: StyleSheet.hairlineWidth, minWidth: 84, maxWidth: 520 },
  out: { backgroundColor: C.goldSoft, borderColor: C.goldSoft, borderBottomRightRadius: S.xs }, in: { backgroundColor: C.card, borderColor: C.line, borderBottomLeftRadius: S.xs },
  bare: { backgroundColor: 'transparent', borderColor: 'transparent', paddingHorizontal: 0 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: S.xs },
  foot: { flexDirection: 'row', alignItems: 'center', gap: S.xs, alignSelf: 'flex-end' }, over: { position: 'absolute', right: S.md, bottom: S.sm },
  quote: { borderLeftWidth: 3, borderLeftColor: C.gold, borderRadius: R.sm, backgroundColor: C.bg, paddingHorizontal: S.sm, paddingVertical: S.xs, minWidth: 140 },
  arrow: { position: 'absolute', left: -34, bottom: S.sm, width: 30, height: 30, borderRadius: 15, backgroundColor: C.goldSoft, alignItems: 'center', justifyContent: 'center' },
  touch: { position: 'absolute', bottom: 0, width: 1, height: 1 }, // only for VoiceOver: a photo or a file is a button of its own
  lit: { borderRadius: R.lg, borderWidth: 2, borderColor: C.gold },
  reacts: { flexDirection: 'row', gap: S.xs, marginTop: -6, marginHorizontal: S.sm, paddingHorizontal: S.sm, minHeight: 26, alignItems: 'center', borderRadius: R.pill, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
}));
