// One conversation, like WhatsApp (next build, owner 5 Dec 2026). Used by the Team chat, the private chats and the
// customers' chats; each passes how to load, send and change messages (Team.js, Chats.js) and draws its own header.
// Here: the pinned bar, "typing…" / online / last seen, search, mute, the list with day lines, a "New messages" line,
// a button down to the newest (with how many came while you were up), the typing box with + (photos, camera, file,
// location), the microphone (hold to record, slide left to cancel), @names, quick answers, replies, editing, and the
// outbox: a message shows at once with a clock and is sent again by itself until the server has it.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, FlatList, TextInput, Keyboard, ScrollView, PanResponder, Share, Platform } from 'react-native';
import * as api from './api';
import { C, clock, themed } from './theme';
import { Press, Empty, KeyboardLift, useToast, Btn } from './ui';
import { Bubble, ReplyBar, HoldSheet, WhoSheet, InfoSheet, ForwardSheet, AttachSheet, PhotoViewer, SkeletonChat } from './ChatBits';
import * as K from './chatkit';

const NP_DAY = (iso) => new Date(Date.parse(iso) + 345 * 60e3).toISOString().slice(0, 10);
const dayName = (iso) => {
  const d = NP_DAY(iso); const today = NP_DAY(new Date().toISOString()); const yest = NP_DAY(new Date(Date.now() - 86400e3).toISOString());
  return d === today ? 'Today' : d === yest ? 'Yesterday' : new Date(Date.parse(iso) + 345 * 60e3).toUTCString().slice(0, 11);
};
const lastSeen = (o) => {
  if (!o) return '';
  if (o.online) return 'online';
  if (!o.at) return '';
  const min = Math.round((Date.now() - Date.parse(o.at)) / 60e3);
  return min < 60 ? `last seen ${Math.max(1, min)} min ago` : NP_DAY(o.at) === NP_DAY(new Date().toISOString()) ? `last seen today at ${clock(o.at)}` : `last seen ${dayName(o.at)} at ${clock(o.at)}`;
};
const EDIT_MIN = 15;

export default function ChatRoom(props) {
  const { active, roomKey, where, load, post, react, act, seen, typing, mute, isMine, whoOf, showHead, mineColor, dark, quick, placeholder, members, pad = 0, onView, empty, canDelAll, forwardFrom, inputId = 'chat-input', sendId = 'chat-send', statusOf, avatarOf } = props;
  const toast = useToast();
  const [view, setView] = useState(null);
  const [text, setText] = useState('');
  const [reply, setReply] = useState(null);
  const [editing, setEditing] = useState(null);
  const [hold, setHold] = useState(null);
  const [who, setWho] = useState(null);
  const [info, setInfo] = useState(null);
  const [fwd, setFwd] = useState(null);
  const [attach, setAttach] = useState(false);
  const [photos, setPhotos] = useState(null);
  const [find, setFind] = useState(null); // null = closed; '' or the words
  const [findAt, setFindAt] = useState(0);
  const [down, setDown] = useState({ show: false, n: 0 });
  const [pinAt, setPinAt] = useState(0);
  const [boxV, setBoxV] = useState(0);
  const [newLine, setNewLine] = useState('');
  const list = useRef(null);
  const input = useRef(null);
  const atBottom = useRef(true);
  const lastCount = useRef(0);
  const typedAt = useRef(0);
  const firstLoad = useRef(true);
  const pendingEnd = useRef(false); // the first time a chat shows: straight to the newest message, once it is drawn

  // ---------- loading and the outbox ----------
  const apply = useCallback((v) => { if (!v) return; setView(v); K.settle(roomKey, v.msgs); if (onView) onView(v); }, [roomKey, onView]);
  const sender = useCallback(async (body) => { const v = await post(body); apply(v); return v; }, [post, apply]);
  const refresh = useCallback(async () => { try { apply(await load()); } catch (e) { /* next time */ } }, [load, apply]);
  useEffect(() => { setView(null); setReply(null); setEditing(null); setFind(null); setNewLine(''); firstLoad.current = true; lastCount.current = 0; }, [roomKey]);
  useEffect(() => K.onOutbox(() => setBoxV((n) => n + 1)), []);
  useEffect(() => {
    if (!active) return undefined;
    refresh();
    const t = setInterval(refresh, 3500);
    // Messages that waited for the internet go by themselves.
    const t2 = setInterval(() => { if (K.pending(roomKey).some((v) => v.state === 'wait')) K.flush(roomKey).then(apply).catch(() => {}); }, 8000);
    return () => { clearInterval(t); clearInterval(t2); };
  }, [active, roomKey, refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  // The outbox keeps what was not sent when the app closed: its sender is this chat.
  useEffect(() => { K.register(roomKey, sender, where); K.flush(roomKey).catch(() => {}); }, [roomKey, sender, where]);

  const msgs = useMemo(() => {
    const server = (view && view.msgs) || [];
    const waiting = K.pending(roomKey).filter((p) => !server.some((m) => m.cid === p.cid)).map((p) => ({
      id: `out-${p.cid}`, cid: p.cid, at: p.at, mine: true, out: p, text: p.body.text || '', tick: p.state,
      ...(p.body.loc ? { loc: p.body.loc } : {}),
      ...(p.local && p.local.photos ? { photos: p.local.photos.map((x) => ({ url: x.uri, w: x.w, h: x.h })) } : p.body.photos ? { photos: p.body.photos } : {}),
      ...(p.local && p.local.file ? { file: { name: p.local.file.name, size: p.local.file.size } } : p.body.file ? { file: p.body.file } : {}),
      ...(p.local && p.local.voice ? { voice: { dur: p.local.voice.dur, url: p.local.voice.uri } } : p.body.voice ? { voice: p.body.voice } : {}),
    }));
    return [...server, ...waiting];
  }, [view, roomKey, boxV]); // eslint-disable-line react-hooks/exhaustive-deps

  // Read: the unread number goes; "New messages" marks where they start the first time the chat is opened.
  const unread = view ? view.unread || 0 : 0;
  useEffect(() => {
    if (!active || !view) return;
    if (firstLoad.current) {
      firstLoad.current = false;
      const others = view.msgs.filter((m) => !isMine(m));
      if (unread > 0 && others.length >= unread) setNewLine(others[others.length - unread].id);
      pendingEnd.current = true;
      // The list draws in parts and photos load late: go to the newest a few times until the user scrolls himself.
      [80, 300, 700, 1300].forEach((ms) => setTimeout(() => { if (pendingEnd.current) scrollEnd(false); }, ms));
    }
    if (unread && seen) seen().catch(() => {});
  }, [active, view, unread]); // eslint-disable-line react-hooks/exhaustive-deps
  // New messages: follow them when at the bottom, else count them on the down button.
  useEffect(() => {
    const n = msgs.length;
    if (n > lastCount.current && lastCount.current) {
      if (atBottom.current) setTimeout(() => scrollEnd(true), 60); else setDown((d) => ({ show: true, n: d.n + (n - lastCount.current) }));
    }
    lastCount.current = n;
  }, [msgs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = Keyboard.addListener('keyboardDidShow', () => setTimeout(() => scrollEnd(true), 120)); return () => k.remove(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  function scrollEnd(animated) { try { list.current && list.current.scrollToEnd({ animated }); } catch (e) { /* not drawn yet */ } setDown({ show: false, n: 0 }); }
  const onScroll = (e) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const gap = contentSize.height - (contentOffset.y + layoutMeasurement.height);
    atBottom.current = gap < 120;
    if (atBottom.current) { if (down.show) setDown({ show: false, n: 0 }); } else if (gap > 400 && !down.show) setDown((d) => ({ ...d, show: true }));
  };
  const jump = (id) => {
    pendingEnd.current = false;
    const i = msgs.findIndex((v) => v.id === id);
    if (i < 0) { toast('That message is too old to show here.'); return; }
    try { list.current.scrollToIndex({ index: i, animated: true, viewPosition: 0.3 }); } catch (e) { /* not drawn yet */ }
    setFlash(id);
  };
  const [flash, setFlash] = useState('');
  useEffect(() => { if (!flash) return undefined; const t = setTimeout(() => setFlash(''), 1400); return () => clearTimeout(t); }, [flash]);

  // ---------- search ----------
  const hits = useMemo(() => {
    if (!find || find.trim().length < 2) return [];
    const q = find.trim().toLowerCase();
    return msgs.filter((m) => !m.deleted && (K.lineOf(m).toLowerCase().includes(q) || String(whoOf(m) || '').toLowerCase().includes(q))).map((m) => m.id);
  }, [find, msgs]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (hits.length) { setFindAt(hits.length - 1); jump(hits[hits.length - 1]); } }, [hits.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const stepFind = (d) => { if (!hits.length) return; const i = (findAt + d + hits.length) % hits.length; setFindAt(i); jump(hits[i]); };

  // ---------- sending ----------
  const send = async (fixed, extra, local) => {
    const body0 = (fixed != null ? fixed : text).trim();
    if (editing && fixed == null) {
      const m = editing;
      setEditing(null); setText('');
      try { apply(await act(m, 'edit', { text: body0 })); } catch (e) { toast(e.message, 'bad'); setEditing(m); setText(body0); }
      return;
    }
    if (!body0 && !extra && !local) return;
    const rep = fixed == null ? reply : null;
    if (fixed == null) { setText(''); setReply(null); }
    const body = { cid: K.newCid(), ...(body0 ? { text: body0 } : {}), ...(extra || {}), ...(rep && !rep.out ? { replyTo: rep.id } : {}) };
    atBottom.current = true;
    if (typing) typing(false).catch(() => {});
    const v = await K.queue(roomKey, body, local, sender, where);
    if (v) apply(v);
    const left = K.pending(roomKey).find((p) => p.cid === body.cid);
    if (left && left.state === 'failed') { toast(left.error || 'Not sent.', 'bad'); K.drop(body.cid); if (fixed == null && body0) setText(body0); }
  };
  const onType = (v) => {
    setText(v);
    if (typing && v && Date.now() - typedAt.current > 3500) { typedAt.current = Date.now(); typing(true).catch(() => {}); }
  };
  const pickAttach = async (k) => {
    setAttach(false);
    try {
      if (k === 'photos' || k === 'camera') {
        const ph = k === 'camera' ? await K.takePhoto() : await K.pickPhotos();
        if (ph.length) { const cap = text.trim(); setText(''); await send(cap, null, { photos: ph }); }
      } else if (k === 'file') {
        const f = await K.pickFile();
        if (f) await send('', null, { file: f });
      } else if (k === 'loc') {
        const loc = await K.myLocation();
        await send('', { loc });
      }
    } catch (e) { toast(e.message || 'That did not work. Please try again.', 'bad'); }
  };

  // ---------- the long-press menu ----------
  const mineOf = (m) => Boolean(m.mine) || isMine(m);
  const openMenu = (m) => {
    if (m.out) {
      // A message still in the outbox: send it again or take it back.
      if (m.out.state === 'failed' || m.out.state === 'wait') K.retry(m.cid).then(apply); else toast('Sending…');
      return;
    }
    const mine = mineOf(m);
    const text0 = K.lineOf(m);
    setHold({ m, who: mine ? 'You' : whoOf(m), text: text0, reacts: m.reacts, deleted: m.deleted, can: {
      copy: Boolean(m.text) && !m.deleted, forward: Boolean(forwardFrom) && !m.deleted, pin: !m.deleted, pinned: Boolean(m.pinned), info: !m.deleted,
      edit: mine && !m.deleted && !m.voice && !m.file && !m.loc && Date.now() - Date.parse(m.at) < EDIT_MIN * 60e3,
      delAll: !m.deleted && Boolean(canDelAll && canDelAll(m, mine)),
    } });
  };
  const doReact = async (m, e) => { setHold(null); setWho(null); try { apply(await react(m, e)); } catch (err) { toast(err.message || 'That did not work. Please try again.', 'bad'); } };
  const startReply = (m) => { setHold(null); setEditing(null); setReply(m); setTimeout(() => input.current && input.current.focus(), 80); };
  const doAct = async (m, a, body) => { try { const r = await act(m, a, body); if (a === 'info') setInfo(r); else apply(r); } catch (e) { toast(e.message, 'bad'); } };

  // ---------- @names ----------
  const at = /(^|\s)@([\p{L}\p{N}_.-]{0,20})$/u.exec(text);
  const tagList = members && at ? members.filter((p) => p.name.toLowerCase().startsWith(at[2].toLowerCase()) || p.name.toLowerCase().split(' ').some((w) => w.startsWith(at[2].toLowerCase()))).slice(0, 6) : [];
  const tag = (p) => { setText(text.replace(/@([\p{L}\p{N}_.-]{0,20})$/u, `@${p.name.split(' ')[0]} `)); };
  const names = members ? members.map((p) => p.name.split(' ')[0]) : null;

  // ---------- voice ----------
  const rec = useRecorder();
  const recRef = useRef(rec); recRef.current = rec;
  const sendRef = useRef(send); sendRef.current = send;
  const holdMic = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => recRef.current.start().catch((e) => toast(e.message, 'bad')),
    onPanResponderMove: (e, g) => recRef.current.slide(g.dx),
    onPanResponderRelease: async () => { const r = await recRef.current.stop(); if (r) await sendRef.current('', null, { voice: r }); },
    onPanResponderTerminate: () => { recRef.current.cancel(); },
    onPanResponderTerminationRequest: () => false,
  })).current;

  const pins = (view && view.pins) || [];
  const pin = pins.length ? pins[pinAt % pins.length] : null;
  const status = statusOf ? statusOf(view) : (view && view.typing && view.typing.length ? `${view.typing.join(', ')} ${view.typing.length > 1 ? 'are' : 'is'} typing…` : view && view.other ? lastSeen(view.other) : '');
  const typingNow = Boolean(view && view.typing && view.typing.length);

  return (
    <View style={{ flex: 1 }}>
      <KeyboardLift style={{ flex: 1, backgroundColor: C.bg }}>
        {/* status, search and mute */}
        <View style={s.bar}>
          {find != null ? (
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <TextInput testID="chat-find" autoFocus value={find} onChangeText={setFind} placeholder="Search in this chat" placeholderTextColor={C.muted} style={s.find} />
              <Text style={{ color: C.muted, fontSize: 12, minWidth: 30, textAlign: 'center' }} accessibilityLiveRegion="polite">{hits.length ? `${findAt + 1}/${hits.length}` : find.trim().length >= 2 ? 'None' : ''}</Text>
              <Press onPress={() => stepFind(-1)} style={s.icon} hitSlop={6} accessibilityRole="button" accessibilityLabel="Earlier match"><Text style={s.iconT}>▲</Text></Press>
              <Press onPress={() => stepFind(1)} style={s.icon} hitSlop={6} accessibilityRole="button" accessibilityLabel="Later match"><Text style={s.iconT}>▼</Text></Press>
              <Press onPress={() => setFind(null)} style={s.icon} hitSlop={6} accessibilityRole="button" accessibilityLabel="Close the search"><Text style={s.iconT}>✕</Text></Press>
            </View>
          ) : (
            <>
              <Text style={{ flex: 1, color: typingNow ? C.ok : C.muted, fontSize: 13, fontWeight: typingNow ? '700' : '500' }} numberOfLines={1}>{status}</Text>
              <Press testID="chat-search" onPress={() => setFind('')} style={s.icon} hitSlop={6} accessibilityRole="button" accessibilityLabel="Search in this chat"><Text style={s.iconT}>🔍</Text></Press>
              {mute ? <Press testID="chat-mute" onPress={async () => { try { await mute(!(view && view.muted)); refresh(); toast(view && view.muted ? 'Sound on for this chat' : 'Muted: no ring for this chat'); } catch (e) { toast(e.message, 'bad'); } }} style={s.icon} hitSlop={6} accessibilityRole="button" accessibilityLabel={view && view.muted ? 'Turn the sound on for this chat' : 'Mute this chat'}><Text style={s.iconT}>{view && view.muted ? '🔕' : '🔔'}</Text></Press> : null}
            </>
          )}
        </View>
        {pin ? (
          <Press testID="chat-pin" onPress={() => { jump(pin.id); setPinAt((n) => n + 1); }} scale={0.99} style={s.pin}>
            <Text style={{ fontSize: 14 }}>📌</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.goldDark, fontWeight: '800', fontSize: 12 }}>Pinned{pins.length > 1 ? ` ${(pinAt % pins.length) + 1} of ${pins.length}` : ''}</Text>
              <Text style={{ color: C.ink, fontSize: 13 }} numberOfLines={1}>{pin.text}</Text>
            </View>
          </Press>
        ) : null}
        <FlatList style={{ flex: 1 }} keyboardShouldPersistTaps="handled" ref={list} data={msgs} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 14, gap: 6 }}
          onScroll={onScroll} scrollEventThrottle={100}
          onContentSizeChange={() => { if (pendingEnd.current) { try { list.current.scrollToEnd({ animated: false }); } catch (e) { /* not yet */ } } }}
          onScrollBeginDrag={() => { pendingEnd.current = false; }}
          onScrollToIndexFailed={(e) => setTimeout(() => { try { list.current.scrollToIndex({ index: e.index, animated: true, viewPosition: 0.3 }); } catch (er) { /* give up */ } }, 250)}
          ListEmptyComponent={view ? (
            <View>
              <Empty icon={empty.icon} title="No messages yet" text={empty.text} />
              <Btn small kind="line" title="Write the first message" style={{ alignSelf: 'center', marginTop: 4 }} onPress={() => input.current && input.current.focus()} />
            </View>
          ) : <SkeletonChat />}
          renderItem={({ item: m, index }) => {
            const prev = msgs[index - 1];
            const newDay = !prev || NP_DAY(prev.at) !== NP_DAY(m.at);
            const mine = mineOf(m);
            const head = showHead && !mine && (newDay || !prev || whoOf(prev) !== whoOf(m) || mineOf(prev));
            return (
              <View>
                {newDay ? <Text style={s.day}>{dayName(m.at)}</Text> : null}
                {newLine === m.id ? <View style={s.newLine}><Text style={{ color: C.goldDark, fontWeight: '800', fontSize: 12 }}>New messages</Text></View> : null}
                <Bubble m={m} mine={mine} head={head} name={whoOf(m)} avatar={avatarOf ? avatarOf(m) : m.photo} showAvatar={showHead} dark={dark} mineColor={mineColor} names={names}
                  hit={flash === m.id || (find && hits[findAt] === m.id)}
                  onReply={startReply} onHold={openMenu} onReacts={setWho} onQuote={jump} onPhotos={(l, i) => setPhotos({ l, i })}
                  onHeart={m.out ? undefined : (x) => doReact(x, '❤️')} />
              </View>
            );
          }} />
        {down.show ? (
          <Press testID="chat-down" onPress={() => scrollEnd(true)} style={[s.down, { bottom: 120 + pad }]} accessibilityRole="button" accessibilityLabel={down.n ? `Go to the newest message, ${down.n} new` : 'Go to the newest message'}>
            <Text style={{ color: C.ink, fontSize: 18, fontWeight: '800' }}>⌄</Text>
            {down.n ? <View style={s.downN}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{down.n}</Text></View> : null}
          </Press>
        ) : null}
        {tagList.length ? (
          <ScrollView horizontal keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={s.tags}>
            {tagList.map((p) => <Press key={p.id} onPress={() => tag(p)} style={s.tag}><Text style={{ color: C.ink, fontWeight: '700' }} numberOfLines={1}>@{p.name}</Text></Press>)}
          </ScrollView>
        ) : null}
        {editing ? <ReplyBar title="Edit message" reply={{ text: editing.text }} onClose={() => { setEditing(null); setText(''); }} /> : <ReplyBar reply={reply && { who: mineOf(reply) ? 'yourself' : whoOf(reply), text: K.lineOf(reply) }} onClose={() => setReply(null)} />}
        {quick && quick.length && !editing ? (
          // The quick answers (2.0.2 fix kept, and made sure for large text and the night look: a fixed text size and
          // a colour that always stands out from the chip; the chip grows with its text and never shrinks).
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 8, gap: 8, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
            {quick.map((q) => (
              <Press key={q} testID="chat-quick" onPress={() => send(q)} style={s.quick}>
                <Text numberOfLines={1} allowFontScaling={false} textBreakStrategy="simple" style={s.quickText}>{q}</Text>
              </Press>
            ))}
          </ScrollView>
        ) : null}
        {rec.on ? (
          <View style={[s.form, { paddingBottom: pad + 10, alignItems: 'center' }]}>
            <Text style={{ color: C.bad, fontSize: 18 }}>●</Text>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16, width: 54 }}>{K.dur(rec.secs)}</Text>
            <Text style={{ flex: 1, color: rec.cancelling ? C.bad : C.muted, fontWeight: '700' }} numberOfLines={1}>{rec.cancelling ? 'Let go to cancel' : '‹ Slide left to cancel'}</Text>
            <View {...holdMic.panHandlers} style={[s.send, { backgroundColor: C.bad, transform: [{ scale: 1.25 }] }]}><Text style={{ color: '#fff', fontSize: 20 }}>🎤</Text></View>
          </View>
        ) : (
          <View style={[s.form, { paddingBottom: pad + 10 }]}>
            {!editing ? <Press testID="chat-attach" onPress={() => { Keyboard.dismiss(); setAttach(true); }} style={s.plus} accessibilityRole="button" accessibilityLabel="Send a photo, a file or your location"><Text style={{ color: C.goldDark, fontSize: 24, fontWeight: '700' }}>＋</Text></Press> : null}
            <TextInput ref={input} testID={inputId} value={text} onChangeText={onType} placeholder={editing ? 'Change the message' : placeholder} placeholderTextColor="#B3A794" style={s.input} multiline maxLength={2000} textBreakStrategy="simple" />
            {text.trim() || editing ? (
              <Press testID={sendId} onPress={() => send()} style={[s.send, { backgroundColor: mineColor || C.dark }]} accessibilityRole="button" accessibilityLabel={editing ? 'Save the change' : 'Send'}><Text style={{ color: '#fff', fontSize: 18, fontWeight: '800' }}>{editing ? '✓' : '➤'}</Text></Press>
            ) : (
              <View testID="chat-mic" {...holdMic.panHandlers} style={[s.send, { backgroundColor: mineColor || C.dark }]} accessible accessibilityRole="button" accessibilityLabel="Voice message" accessibilityHint="Hold to record, let go to send, slide left to cancel"><Text style={{ color: '#fff', fontSize: 19 }}>🎤</Text></View>
            )}
          </View>
        )}
      </KeyboardLift>

      <HoldSheet msg={hold} onClose={() => setHold(null)}
        onReact={(e) => doReact(hold.m, e)} onReply={() => startReply(hold.m)}
        onCopy={() => { const m = hold.m; setHold(null); copy(m.text, toast); }}
        onForward={() => { const m = hold.m; setHold(null); setFwd(m); }}
        onEdit={() => { const m = hold.m; setHold(null); setReply(null); setEditing(m); setText(m.text || ''); setTimeout(() => input.current && input.current.focus(), 80); }}
        onPin={() => { const m = hold.m; setHold(null); doAct(m, 'pin', { on: !m.pinned }); }}
        onInfo={() => { const m = hold.m; setHold(null); doAct(m, 'info'); }}
        onDelete={(all) => { const m = hold.m; setHold(null); doAct(m, 'delete', { everyone: all }); }} />
      <WhoSheet msg={who} onClose={() => setWho(null)} onReact={(e) => doReact(who, e)} />
      <InfoSheet info={info} onClose={() => setInfo(null)} />
      <ForwardSheet open={Boolean(fwd)} onClose={() => setFwd(null)} onSend={async (to) => { const m = fwd; setFwd(null); try { const r = await api.forward(forwardFrom, m.id, to); toast(`Forwarded to ${r.sent}`); refresh(); } catch (e) { toast(e.message, 'bad'); } }} />
      <AttachSheet open={attach} onClose={() => setAttach(false)} onPick={pickAttach} />
      {photos ? <PhotoViewer list={photos.l} start={photos.i} onClose={() => setPhotos(null)} /> : null}
    </View>
  );
}

// Copy: the clipboard (expo-clipboard); a phone without it gets the share sheet, which can copy too.
async function copy(text, toast) {
  try { const Cl = require('expo-clipboard'); await Cl.setStringAsync(String(text || '')); toast('Copied'); } catch (e) { Share.share({ message: String(text || '') }).catch(() => {}); }
}

// Holding the microphone: records (AAC, one channel, 64 kbit/s: about 0.5 MB a minute) until let go; sliding to the
// left cancels; 4 minutes at most.
function useRecorder() {
  const A = require('expo-audio');
  const opts = useMemo(() => ({ ...A.RecordingPresets.HIGH_QUALITY, sampleRate: 22050, numberOfChannels: 1, bitRate: 64000 }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const r = A.useAudioRecorder(opts);
  const st = A.useAudioRecorderState(r, 250);
  const [on, setOn] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const going = useRef(false);
  const dx = useRef(0);
  const msRef = useRef(0); msRef.current = st.durationMillis || 0;
  const secs = Math.floor((st.durationMillis || 0) / 1000);
  const api0 = {
    on, cancelling, secs,
    async start() {
      const p = await A.AudioModule.requestRecordingPermissionsAsync();
      if (!p.granted) throw new Error('Allow the microphone for Pick Me Cafe Staff to send voice messages.');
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
  // 4 minutes at most.
  useEffect(() => { if (on && secs >= 240) api0.stop(); }, [on, secs]); // eslint-disable-line react-hooks/exhaustive-deps
  return api0;
}

const s = themed(() => ({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 6, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.line, minHeight: 44 },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft2 },
  iconT: { fontSize: 14, color: C.ink },
  find: { flex: 1, minWidth: 0, height: 36, borderRadius: 18, backgroundColor: C.bg, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, color: C.ink, fontSize: 15 },
  pin: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 7, backgroundColor: C.goldSoft, borderBottomWidth: 1, borderBottomColor: C.line },
  day: { alignSelf: 'center', color: C.muted, fontSize: 12, fontWeight: '700', marginVertical: 8, backgroundColor: C.soft2, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, overflow: 'hidden' },
  newLine: { alignSelf: 'stretch', alignItems: 'center', paddingVertical: 4, marginVertical: 6, backgroundColor: C.goldSoft, borderRadius: 10 },
  down: { position: 'absolute', right: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line, elevation: 4 },
  downN: { position: 'absolute', top: -6, right: -4, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  tags: { paddingHorizontal: 12, paddingVertical: 6, gap: 8 },
  tag: { paddingHorizontal: 12, height: 34, borderRadius: 17, backgroundColor: C.goldSoft, borderWidth: 1, borderColor: C.gold, justifyContent: 'center', maxWidth: 200 },
  quick: { backgroundColor: C.goldSoft, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9, minHeight: 38, justifyContent: 'center', borderWidth: 1, borderColor: C.gold, flexShrink: 0, flexGrow: 0 },
  quickText: { color: C.ink, fontWeight: '700', fontSize: 14, includeFontPadding: false, flexShrink: 0 },
  form: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 10, paddingTop: 8, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line },
  plus: { width: 42, height: 46, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, maxHeight: 120, minHeight: 46, backgroundColor: C.bg, borderWidth: 1.5, borderColor: C.line, borderRadius: 22, paddingHorizontal: 16, paddingVertical: Platform.OS === 'ios' ? 12 : 9, fontSize: 16, color: C.ink },
  send: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
}));
