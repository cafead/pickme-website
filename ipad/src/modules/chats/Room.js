// One conversation, whichever kind: its top, the order it is about, the messages, and where she types.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Keyboard, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { KeyboardAvoidingView, KeyboardProvider } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { act, Badge, Bones, Btn, Empty, IconBtn, Press, toast, Txt, Icons as I } from '../../ui';
import { R, S, useC } from '../../core/theme';
import { Active, refresh, useLive } from '../../core/live';
import { dayName, dayOf, bsLabel } from '../../core/format';
import { call, openUrl, whatsapp } from '../../core/out';
import { imageUrl } from '../../core/api';
import { again, drop, send, useOutbox } from './outbox';
import { DESK, TEAM, closeChat, edit, idOf, kindOf, markRead, mute, pathOf, pin, react, remove, shape, unreadOf } from './rooms';
import { MAX_PHOTOS, pickFile, pickPhotos, takePhoto } from './media';
import { useTitle } from './people';
import { lineOf } from './words';
import { ArchiveRestore, BellOff, ChevronsDown, Forward, PinOff, Reply, SmilePlus } from './icons';
import Bubble, { Body, Face } from './Bubble';
import Composer from './Composer';
import OrderStrip from './OrderStrip';
import Popover from './Popover';
import SearchBar from './SearchBar';
import Viewer from './Viewer';
import { EmojiSheet, ForwardSheet, InfoSheet, PlaceSheet, WhoSheet } from './Sheets';

const HANDY = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const TOGETHER = 5 * 60e3; const NOTHING = { pics: [], file: null };
const keyOf = (i) => i.key;

// Messages keep their object while nothing in them changed, so a poll every few seconds draws nothing again.
function useMessages(room, data, waiting) {
  const kept = useRef(new Map());
  return useMemo(() => {
    const now = new Map();
    const have = new Set();
    const msgs = ((data && data.msgs) || []).filter((m) => !m.hidden).map((m) => { const text = JSON.stringify(m); const old = kept.current.get(m.id); const keep = old && old.text === text ? old : { text, m: shape(room, m) }; now.set(m.id, keep); if (m.cid) have.add(m.cid); return keep.m; });
    kept.current = now;
    return [...msgs, ...waiting.filter((i) => !have.has(i.cid)).map((i) => ({ ...i, id: '', out: true, own: true, who: 'me' }))];
  }, [room, data, waiting]);
}
// Newest first (the list is upside down): messages, a line for each day, and where the new ones begin.
function rowsOf(msgs, newFrom) {
  const out = [];
  msgs.forEach((m, n) => {
    const a = msgs[n - 1]; const z = msgs[n + 1]; const day = dayOf(m.at);
    const joins = (x, y) => x && y && x.out === y.out && (x.who === y.who || y.who === 'me') && Math.abs(Date.parse(y.at) - Date.parse(x.at)) < TOGETHER && dayOf(x.at) === dayOf(y.at);
    if (!a || dayOf(a.at) !== day) out.push({ key: `day-${day}`, day });
    if (m.id && m.id === newFrom) out.push({ key: 'new', fresh: true });
    out.push({ key: m.cid || m.id, m, first: !joins(a, m) || Boolean(m.id && m.id === newFrom), last: !joins(m, z) });
  });
  return out.reverse();
}

export default function Room({ room, unread = 0, back }) {
  const C = useC(); const inset = useSafeAreaInsets(); const active = React.useContext(Active);
  const kind = kindOf(room); const id = idOf(room);
  const live = useLive(pathOf(room), 3.5); const d = live.data;
  const waiting = useOutbox(room); const msgs = useMessages(room, d, waiting);
  const title = useTitle(room, d);
  const [opened] = useState(() => Date.now()); const [newFrom, setNewFrom] = useState(null);
  const [reply, setReply] = useState(null); const [editing, setEditing] = useState(null); const [tray, setTray] = useState(NOTHING);
  const [open, setOpen] = useState(null); // what lies over the conversation: { name, m?, at? }
  const [search, setSearch] = useState(null); const [lit, setLit] = useState(''); const [pinAt, setPinAt] = useState(0);
  const [away, setAway] = useState(false); const [seenId, setSeenId] = useState('');
  const list = useRef(null); const whole = useRef(null);
  const last = msgs.filter((m) => m.id).slice(-1)[0]; const newest = last ? last.id : '';

  const left = unreadOf(room, useLive(DESK, 15).data, useLive(TEAM, 12).data);
  useEffect(() => { live.reload(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- at once, not with the next round
  // Where the new messages begin: counted back from the end, once, with the first answer that came after opening.
  useEffect(() => {
    if (newFrom !== null || !d || live.at < opened) return;
    const theirs = msgs.filter((m) => m.id && !m.out && !m.deleted); const n = unread || left;
    setNewFrom(n && theirs.length ? theirs[Math.max(0, theirs.length - n)].id : '');
  }, [d, live.at, msgs, newFrom, opened, unread, left]);
  useEffect(() => { if (active && live.at >= opened) markRead(room, left); }, [room, newest, active, left > 0, live.at >= opened]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (newest && kind !== 'team') refresh(kind === 'cust' ? DESK : TEAM); }, [newest, kind]); // its row in the list says the same
  useEffect(() => { if (!away) setSeenId(newest); }, [away, newest]);
  const missed = away ? msgs.length - 1 - msgs.findIndex((m) => m.id === seenId) - waiting.length : 0;

  const rows = useMemo(() => rowsOf(msgs, newFrom), [msgs, newFrom]);
  const at = useRef({}); at.current = { rows, msgs, d };
  const jump = useCallback((to) => {
    const index = at.current.rows.findIndex((r) => r.m && r.m.id === to);
    if (index < 0) { toast('That message is older than what is kept here.', 'bad'); return; }
    setLit(to); setTimeout(() => setLit((v) => (v === to ? '' : v)), 1600);
    list.current.scrollToIndex({ index, viewPosition: 0.5, animated: true });
  }, []);
  const missedRow = ({ index, averageItemLength }) => { list.current.scrollToOffset({ offset: index * averageItemLength, animated: false }); setTimeout(() => list.current && list.current.scrollToIndex({ index, viewPosition: 0.5, animated: true }), 90); };
  const show = useCallback((name, m, rect) => { if (!rect) { setOpen({ name, m }); return; } Keyboard.dismiss(); whole.current.measureInWindow((x, y) => setOpen({ name, m, at: { ...rect, x: rect.x - x, y: rect.y - y } })); }, []);
  const answer = useCallback((m) => { setEditing(null); setReply({ id: m.id, name: m.out && m.own ? 'you' : m.name || at.current.title, text: lineOf(m) }); }, []);
  at.current.title = title.name;
  const on = useMemo(() => ({ menu: (m, rect) => show('message', m, rect), reply: answer, heart: (m) => act(() => react(room, m.id, '❤️')), jump, photos: (pics, n) => setOpen({ name: 'photos', pics, n }), who: (m) => show('who', m), again, drop }), [room, show, answer, jump]);
  const shut = () => setOpen(null);
  const push = (body) => { send(room, { reply, ...body }); setReply(null); setTray(NOTHING); setNewFrom(''); };
  // Her own message is always shown: down to it once it is in the list.
  useEffect(() => { if (!waiting.length) return undefined; const t = setTimeout(() => list.current && list.current.scrollToOffset({ offset: 0, animated: true }), 60); return () => clearTimeout(t); }, [waiting.length]);
  const said = async (text) => { if (editing) { const m = editing; setEditing(null); if (text !== m.text) await act(() => edit(room, m.id, text)); return; } push({ text, pics: tray.pics.length ? tray.pics : undefined, file: tray.file || undefined }); };
  const put = (more) => more && setTray((t) => ({ pics: [...t.pics, ...(more.pics || [])].slice(0, MAX_PHOTOS), file: more.file || t.file }));
  const pick = (run) => act(async () => { put(await run()); });

  const messageMenu = (m) => {
    if (m.deleted) return [{ icon: I.Trash2, text: 'Delete for me', bad: true, run: () => act(() => remove(room, m.id, false)) }];
    const fresh = Date.now() - Date.parse(m.at) < 15 * 60e3; const everyone = kind !== 'cust' || m.out;
    const media = m.voice || m.file;
    return [
      { icon: Reply, text: 'Reply', run: () => answer(m) },
      m.text && { icon: I.Copy, text: 'Copy', run: () => act(() => Clipboard.setStringAsync(m.text), 'Copied') },
      { icon: Forward, text: 'Forward', run: () => show('forward', m) },
      m.own && fresh && !m.voice && !m.loc && { icon: I.Pencil, text: 'Edit', run: () => { setReply(null); setEditing(m); } },
      { icon: m.pinned ? PinOff : I.Pin, text: m.pinned ? 'Unpin' : 'Pin', run: () => act(() => pin(room, m.id, !m.pinned)) },
      media && media.url && { icon: I.ExternalLink, text: 'Open in Safari', run: () => act(() => openUrl(imageUrl(media.url))) },
      { icon: I.Info, text: 'Info', run: () => show('info', m) },
      { icon: I.Trash2, text: 'Delete', bad: true, stay: true, run: () => setOpen({ ...open, name: 'delete', everyone }) },
    ];
  };
  const deleteMenu = (m) => [
    open.everyone && { icon: I.Trash2, text: 'Delete for everyone', bad: true, run: () => act(() => remove(room, m.id, true)) },
    { icon: I.Trash2, text: 'Delete for me', bad: true, run: () => act(() => remove(room, m.id, false)) },
    { icon: I.X, text: 'Keep it', run: () => {} },
  ];
  const moreMenu = [
    { icon: d && d.muted ? I.Bell : BellOff, text: d && d.muted ? 'Ring again' : 'Mute', run: () => act(() => mute(room, !d.muted)) },
    title.phone && { icon: I.MessageCircle, text: 'Write on WhatsApp', run: () => act(() => whatsapp(title.phone)) },
    title.phone && { icon: I.Copy, text: 'Copy the phone number', run: () => act(() => Clipboard.setStringAsync(title.phone), 'Copied') },
    kind === 'cust' && d && d.msgs.length > 0 && { icon: d.closed ? ArchiveRestore : I.Archive, text: d.closed ? 'Open the chat again' : 'Close the chat', run: () => act(() => closeChat(room, Boolean(d.closed))) },
  ];
  const attachMenu = [
    { icon: I.Image, text: 'Photos', run: () => pick(async () => ({ pics: await pickPhotos(MAX_PHOTOS - tray.pics.length) })) },
    { icon: I.Camera, text: 'Camera', run: () => pick(async () => ({ pics: await takePhoto() })) },
    { icon: I.FileText, text: 'File', run: () => pick(pickFile) },
    { icon: I.MapPin, text: 'Place', run: () => show('place') },
  ];

  const names = useMemo(() => (kind === 'team' && d ? [...new Set([...(d.members || []).map((p) => String(p.name).split(' ')[0]), 'Everyone'])] : []), [kind, d]);
  const find = search ? search.trim().toLowerCase() : '';
  const render = useCallback(({ item: r }) => (r.day ? <Mark text={`${dayName(r.day)}`} sub={bsLabel(r.day)} /> : r.fresh ? <Mark text="New messages" gold />
    : <Bubble m={r.m} name={r.m.out ? (r.m.own ? '' : r.m.name) : kind === 'team' || r.m.role === 'owner' ? r.m.name : ''} face={r.m.name || title.name} group={kind === 'team'} first={r.first} last={r.last} find={find} lit={Boolean(lit) && lit === r.m.id} on={on} />), [kind, title.name, find, lit, on]);
  const pins = (d && d.pins) || []; const p = pins[pinAt % (pins.length || 1)];
  const more = useRef(null);
  const nothing = live.error && !d;
  return (
    <KeyboardProvider>
      <View ref={whole} collapsable={false} style={{ flex: 1, backgroundColor: C.bg }}>
        <KeyboardAvoidingView behavior="padding" automaticOffset style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 64, paddingLeft: back ? S.xs : S.lg, paddingRight: S.sm, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.line }}>
            {back ? <IconBtn icon={I.ChevronLeft} size={26} label="Back to the chats" onPress={back} testID="back" /> : null}
            {kind === 'team' ? <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: C.goldSoft, alignItems: 'center', justifyContent: 'center' }}><I.Users size={20} color={C.goldText} /></View> : <Face name={title.name} uri={title.photo} size={42} online={title.online} />}
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><Txt t="head" numberOfLines={1} accessibilityRole="header" style={{ flexShrink: 1 }}>{title.name}</Txt>{d && d.muted ? <BellOff size={15} color={C.faint} accessibilityLabel="Muted" /> : null}</View>
              <Txt t="small" c={title.typing ? 'goldText' : live.offline ? 'warn' : 'soft'} numberOfLines={1} accessibilityLiveRegion="polite">{live.offline ? 'No internet. Messages go when it is back.' : title.sub}</Txt>
            </View>
            {title.phone ? <IconBtn icon={I.Phone} label={`Call ${title.name}`} onPress={() => act(() => call(title.phone))} testID="call" /> : null}
            <IconBtn icon={I.Search} label="Search in this chat" on={search !== null} onPress={() => setSearch(search === null ? '' : null)} testID="find" />
            <View ref={more} collapsable={false}><IconBtn icon={I.Ellipsis} label="More" disabled={!d} onPress={() => more.current.measureInWindow((x, y, width, height) => show('more', null, { x, y, width, height }))} testID="more" /></View>
          </View>
          {search !== null ? <SearchBar msgs={msgs} value={search} onChange={setSearch} onGo={jump} onClose={() => setSearch(null)} /> : null}
          {kind === 'cust' && !/^g-/.test(id) ? <OrderStrip id={id} /> : null}
          {p ? (
            <Press still label={`Pinned: ${p.text}. Go to it`} onPress={() => { jump(p.id); setPinAt(pinAt + 1); }} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 46, paddingHorizontal: S.lg, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.line }}>
              <I.Pin size={16} color={C.goldText} /><Txt t="small" numberOfLines={1} style={{ flex: 1 }}>{p.text}</Txt>{pins.length > 1 ? <Txt t="tiny" c="faint">{(pinAt % pins.length) + 1} of {pins.length}</Txt> : null}
            </Press>
          ) : null}
          <View style={{ flex: 1 }}>
            {!d && !msgs.length ? <View style={{ padding: S.xl }}>{nothing ? <Empty icon={live.offline ? I.WifiOff : I.TriangleAlert} title={live.offline ? 'No internet connection' : 'This chat could not be loaded'} text={live.offline ? 'This chat has not been opened on this iPad before.' : live.error} action="Try again" onAction={live.reload} /> : <Bones rows={5} />}</View>
              : !msgs.length ? <Empty icon={I.MessageCircle} title="No messages yet" text={kind === 'cust' ? 'What you write shows on the customer\'s order page and in their app.' : kind === 'team' ? 'Everyone in the team reads what is written here.' : `Only you and ${title.name} read this chat.`} style={{ flex: 1, justifyContent: 'center' }} />
                : <FlatList ref={list} data={rows} inverted keyExtractor={keyOf} renderItem={render} initialNumToRender={18} windowSize={9} onScrollToIndexFailed={missedRow} contentContainerStyle={{ paddingVertical: S.md }}
                  keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" scrollEventThrottle={64} onScroll={(e) => setAway(e.nativeEvent.contentOffset.y > 260)} maintainVisibleContentPosition={{ minIndexForVisible: 1, autoscrollToTopThreshold: 80 }} testID="messages" />}
            {away ? <Press label={missed > 0 ? `${missed} new, go to the newest` : 'Go to the newest'} onPress={() => list.current.scrollToOffset({ offset: 0, animated: true })} testID="newest" style={{ position: 'absolute', right: S.lg, bottom: S.md, minWidth: 44, height: 44, borderRadius: R.pill, flexDirection: 'row', gap: S.sm, paddingHorizontal: S.md, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card, borderWidth: 1, borderColor: C.line }}>{missed > 0 ? <Badge n={missed} /> : null}<ChevronsDown size={20} color={C.goldText} /></Press> : null}
          </View>
          {d && d.closed ? <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: S.lg, paddingRight: S.sm, backgroundColor: C.sunk }}><Txt t="small" c="soft" style={{ flex: 1 }}>Closed{d.closed.by ? ` by ${d.closed.by === 'Owner' ? 'you' : d.closed.by}` : ''}. It opens again when the customer writes.</Txt><Btn small kind="quiet" title="Open again" onPress={() => act(() => closeChat(room, true))} /></View> : null}
          <Composer room={room} names={names} reply={reply} editing={editing} tray={tray} setTray={setTray} onDrop={() => { setReply(null); setEditing(null); }} onAttach={(rect) => show('attach', null, rect)} onSend={said} onVoice={(voice) => push({ voice })} />
        </KeyboardAvoidingView>
        <View style={{ height: inset.bottom, backgroundColor: C.card }} />
        {open && open.at && open.name === 'message' ? <Popover at={open.at} right={open.m.out} onClose={shut} items={messageMenu(open.m)} topHeight={60 + Math.min(open.at.height, 220)} top={<Held m={open.m} width={open.at.width} emoji={!open.m.deleted} onMore={() => show('emoji', open.m)} onPick={(e) => { shut(); act(() => react(room, open.m.id, e)); }} />} /> : null}
        {open && open.name === 'delete' ? <Popover at={open.at} right={open.m.out} onClose={shut} items={deleteMenu(open.m)} topHeight={Math.min(open.at.height, 220)} top={<Held m={open.m} width={open.at.width} />} /> : null}
        {open && open.at && open.name === 'more' ? <Popover at={open.at} right onClose={shut} items={moreMenu} /> : null}
        {open && open.at && open.name === 'attach' ? <Popover at={open.at} onClose={shut} items={attachMenu} /> : null}
      </View>
      {open && open.name === 'photos' ? <Viewer pics={open.pics} start={open.n} onClose={shut} /> : null}
      {open && open.name === 'info' ? <InfoSheet room={room} m={open.m} onClose={shut} /> : null}
      {open && open.name === 'who' ? <WhoSheet room={room} m={open.m} onClose={shut} /> : null}
      {open && open.name === 'emoji' ? <EmojiSheet onClose={shut} onPick={(e) => { shut(); act(() => react(room, open.m.id, e)); }} /> : null}
      {open && open.name === 'forward' ? <ForwardSheet room={room} m={open.m} onClose={shut} onDone={shut} /> : null}
      {open && open.name === 'place' ? <PlaceSheet onClose={shut} onPick={(loc) => { shut(); push({ loc }); }} /> : null}
    </KeyboardProvider>
  );
}
// A day, or the line where the new messages begin.
function Mark({ text, sub, gold }) {
  const C = useC();
  return <View style={{ alignItems: 'center', paddingTop: S.lg, paddingBottom: S.xs }}><View style={{ backgroundColor: gold ? C.goldSoft : C.sunk, borderRadius: R.pill, paddingHorizontal: S.md, paddingVertical: S.xs }}><Txt t="tiny" c={gold ? 'goldText' : 'soft'} style={{ fontWeight: '600' }}>{text}{sub ? `  ·  ${sub}` : ''}</Txt></View></View>;
}
// The message that is held, above its menu, with the quick emojis.
function Held({ m, width, emoji, onPick, onMore }) {
  const C = useC();
  return (
    <View style={{ gap: S.sm, alignItems: m.out ? 'flex-end' : 'flex-start' }}>
      {emoji ? (
        <View style={{ flexDirection: 'row', height: 52, alignItems: 'center', paddingHorizontal: S.xs, borderRadius: R.pill, backgroundColor: C.card }}>
          {HANDY.map((e) => { const mine = (m.reacts || []).some((r) => r.e === e && r.mine); return <Press key={e} label={mine ? `Take ${e} off` : `React ${e}`} onPress={() => onPick(e)} style={{ width: 46, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: mine ? C.goldSoft : 'transparent' }}><Txt t="figure">{e}</Txt></Press>; })}
          <IconBtn icon={SmilePlus} label="Another emoji" onPress={onMore} testID="more-emoji" />
        </View>
      ) : null}
      <View pointerEvents="none" style={{ maxHeight: 220, overflow: 'hidden', width }}><Body m={m} /></View>
    </View>
  );
}
