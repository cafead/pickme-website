// The customers' chat with the cafe: about one order, or as a guest without one. The cafe answers in the chats part.
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Bones, Btn, Empty, IconBtn, Icons as I, Row, SearchBox, Sheet, Txt, act } from '../../ui';
import { R, S, T, useC } from '../../core/theme';
import { Active } from '../../core/live';
import { blobOf, choosePhoto } from '../../core/photo';
import { call } from '../../core/out';
import { newId } from '../../core/format';
import { ask, post, upload } from './client';
import { checkOrders, now, set, useShop } from './store';
import { Notice, Page, useStage } from './Stage';
import { Bubble, plain } from './Bubble';
import { useRecorder } from './record';
import { settled } from '../../core/layer';

const FILES = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/plain', 'text/csv'];
export default function Help({ params, push, back }) {
  const s = useShop();
  const o = params.id && s.orders.find((x) => x.id === params.id);
  const chat = o ? { id: o.id, key: o.key } : { id: `g-${s.device}`, key: s.device };
  return <Page title={o ? `Help, ${o.id}` : 'Help (Chat with us)'} back={back} push={push} scroll={false}>{(c) => <Talk c={c} chat={chat} order={o} push={push} />}</Page>;
}
function Talk({ c, chat, order, push }) {
  const C = useC();
  const s = useShop();
  const on = useContext(Active);
  const { phone: small } = useStage();
  const [v, setV] = useState(null);
  const [fault, setFault] = useState('');
  const [text, setText] = useState('');
  const [reply, setReply] = useState(null);
  const [edit, setEdit] = useState(null);
  const [held, setHeld] = useState(null);
  const [plus, setPlus] = useState(false);
  const [find, setFind] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const list = useRef(null); const count = useRef(0); const spots = useRef({});
  const rec = useRecorder();
  const base = `/api/chat/${encodeURIComponent(chat.id)}`;
  const load = useCallback(() => ask(`${base}?key=${chat.key}&seen=1`).then((x) => { setV(x); setFault(''); }).catch((e) => setFault(e.message)), [base, chat.key]);
  useEffect(() => { if (!on) return undefined; load(); const t = setInterval(load, 4000); return () => { clearInterval(t); if (order) checkOrders(order.id); }; }, [on, load]); // eslint-disable-line react-hooks/exhaustive-deps

  // Everything sent goes through here, so "Looking" and faults are said in one place.
  const run = async (fn) => { setBusy(true); setNote(null); try { const x = await fn(); if (x && x.msgs) setV(x); return true; } catch (e) { setNote(e.looking ? { tone: 'blue', title: 'Nothing was sent. For real, this would:', list: ['Put the message in this chat', 'Ring the chat on the phones of the staff'] } : { tone: 'bad', text: e.message }); return false; } finally { setBusy(false); } };
  const say = (more) => post(base, { key: chat.key, cid: newId('m').slice(0, 30), name: s.profile.name, phone: s.profile.phone, ...(reply ? { replyTo: reply.id } : {}), ...more });
  const send = () => run(async () => {
    const t = text.trim();
    const x = edit ? await post(`${base}/${edit.id}/edit`, { key: chat.key, text: t }) : await say({ text: t });
    setText(''); setReply(null); setEdit(null); return x;
  });
  const file = async (raw, name, type) => upload(`${base}/media?key=${chat.key}&name=${encodeURIComponent(name)}`, raw, type);
  const photos = (camera) => { setPlus(false); run(async () => {
    const got = await choosePhoto(camera ? { camera: true } : { many: 10 }); if (!got) return null;
    const all = []; for (const p of [].concat(got)) { const r = await file(await blobOf(p), 'photo.jpg', 'image/jpeg'); all.push({ url: r.url, w: p.width, h: p.height }); }
    const x = await say({ photos: all, text: text.trim() }); setText(''); setReply(null); return x;
  }); };
  const paper = () => { setPlus(false); run(async () => {
    await settled(); const r = await DocumentPicker.getDocumentAsync({ type: FILES, copyToCacheDirectory: true }); if (r.canceled) return null;
    const a = r.assets[0]; if (a.size > 10e6) throw new Error('This file is bigger than 10 MB. Choose a smaller one.');
    const u = await file(await blobOf(a), a.name, a.mimeType || 'application/octet-stream');
    return say({ file: { url: u.url, name: a.name, size: a.size, mime: a.mimeType || '' } });
  }); };
  const place = () => { setPlus(false); push('map', { for: 'chat' }); };
  useEffect(() => { if (s.picked && s.picked.for === 'chat') { const { pin } = s.picked; set({ picked: null }); run(() => say({ loc: { lat: pin.lat, lng: pin.lng, label: 'Pinned on the map' } })); } }, [s.picked]); // eslint-disable-line react-hooks/exhaustive-deps
  const voice = () => run(async () => {
    if (!rec.on) { if (!now().real) { const e = new Error(''); e.looking = true; throw e; } await rec.start(); return null; }
    const got = await rec.stop(); if (!got) return null;
    const u = await file(await blobOf(got), 'voice.m4a', 'audio/mp4');
    return say({ voice: { url: u.url, dur: got.dur, size: u.size || 0 } });
  });
  const mark = (path, body) => { const m = held; setHeld(null); run(() => post(`${base}${path.replace(':id', m.id)}`, { key: chat.key, ...body })); };

  if (!v) return fault ? <Empty icon={I.WifiOff} title="The chat could not be read" text={fault} action="Try again" onAction={load} /> : <Bones rows={5} />;
  const hits = find ? v.msgs.filter((m) => (m.text || '').toLowerCase().includes(find.toLowerCase())).map((m) => m.id) : [];
  const pins = v.pins || [];
  return (
    <View style={{ flex: 1, gap: S.sm, paddingBottom: S.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Txt t="small" c="soft" style={{ flex: 1 }}>The cafe usually replies in a few minutes.</Txt>
        <IconBtn icon={I.Search} label="Search in this chat" on={find !== null} onPress={() => setFind(find === null ? '' : null)} />
        <IconBtn icon={I.Phone} label="Call the cafe" onPress={() => act(() => call((c.brand || {}).phone))} />
      </View>
      {find !== null ? <View style={{ gap: S.xs }}><SearchBox value={find} onChange={setFind} placeholder="Search in this chat" />{find ? <Txt t="small" c="soft">{hits.length} found</Txt> : null}</View> : null}
      {pins.length ? <Btn small kind="quiet" icon={I.Pin} title={plain(pins[pins.length - 1].text)} label={`Pinned: ${plain(pins[pins.length - 1].text)}`} onPress={() => { const y = spots.current[pins[pins.length - 1].id]; if (y !== undefined && list.current) list.current.scrollTo({ y, animated: true }); }} /> : null}
      <ScrollView ref={list} style={{ flex: 1 }} contentContainerStyle={{ gap: S.sm, paddingVertical: S.sm }} keyboardShouldPersistTaps="handled" onContentSizeChange={() => { if (v.msgs.length !== count.current) { count.current = v.msgs.length; if (list.current) list.current.scrollToEnd({ animated: false }); } }}>
        {v.msgs.length ? v.msgs.map((m, n) => <View key={m.id} onLayout={(e) => { spots.current[m.id] = e.nativeEvent.layout.y; }}><Bubble m={m} before={v.msgs[n - 1]} hit={hits.includes(m.id)} max={small ? 270 : 460} onHold={() => { if (!m.deleted) setHeld(m); }} /></View>)
          : <Empty icon={I.MessageCircle} title="Say hello" text={order ? `Write about order ${order.id}. The cafe sees which order it is.` : 'A customer without an order can ask anything here: a cake idea, a table, the way to the cafe.'} />}
      </ScrollView>
      {note ? <Notice {...note} /> : null}
      {reply || edit ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, borderLeftWidth: 3, borderLeftColor: C.gold, paddingLeft: S.md }}><View style={{ flex: 1 }}><Txt t="tiny" c="goldText">{edit ? 'Changing your message' : 'Answering'}</Txt><Txt t="small" c="soft" numberOfLines={1}>{(edit || reply).text || 'A photo or file'}</Txt></View><IconBtn icon={I.X} label="Stop" onPress={() => { setReply(null); if (edit) setText(''); setEdit(null); }} /></View> : null}
      {rec.on ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><Txt t="strong" c="bad" style={{ flex: 1 }}>Recording, {rec.secs} s</Txt><Btn title="Throw away" onPress={rec.cancel} /><Btn kind="main" icon={I.Send} title="Send" busy={busy} onPress={voice} /></View> : (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: S.xs }}>
          <IconBtn icon={I.Plus} label="Send a photo, a file or a place" onPress={() => setPlus(true)} testID="help-plus" />
          <TextInput value={text} onChangeText={setText} multiline maxLength={2000} placeholder="Write a message" placeholderTextColor={C.faint} accessibilityLabel="Write a message" testID="help-text" style={[T.body, { flex: 1, minHeight: 44, maxHeight: 140, paddingHorizontal: S.md, paddingVertical: S.md, borderRadius: R.md, backgroundColor: C.sunk, color: C.ink, lineHeight: undefined }]} />
          {text.trim() ? <Btn kind="main" icon={I.Send} title="Send" busy={busy} onPress={send} testID="help-send" /> : <IconBtn icon={I.Mic} label="Record a voice message" onPress={voice} testID="help-voice" />}
        </View>)}
      <Sheet open={plus} onClose={() => setPlus(false)} title="Send to the cafe"><Row icon={I.Image} title="Photos" onPress={() => photos(false)} testID="help-photo" /><Row icon={I.Camera} title="Take a photo" onPress={() => photos(true)} /><Row icon={I.Paperclip} title="A file" sub="PDF, Word, Excel or text, up to 10 MB" onPress={paper} testID="help-file" /><Row icon={I.MapPin} title="A place on the map" onPress={place} last /></Sheet>
      <Held m={held} onClose={() => setHeld(null)} mark={mark} onReply={() => { setReply(held); setHeld(null); }} onEdit={() => { setEdit(held); setText(held.text || ''); setHeld(null); }} />
    </View>
  );
}
// What can be done with one message, the same rules as in the customers' app.
function Held({ m, onClose, mark, onReply, onEdit }) {
  if (!m) return null;
  const own = m.from === 'customer'; const age = Date.now() - Date.parse(m.at);
  return (
    <Sheet open onClose={onClose} title="This message">
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: S.xs }}>{['👍', '❤️', '😂', '😮', '🙏'].map((e) => <Btn key={e} kind="quiet" title={e} label={`React ${e}`} onPress={() => mark('/react', { msg: m.id, emoji: e })} />)}</View>
      <Row icon={I.ArrowRight} title="Answer it" onPress={onReply} testID="held-reply" />
      <Row icon={I.Pin} title={m.pinned ? 'Take the pin off' : 'Pin it on top'} onPress={() => mark('/:id/pin', { on: !m.pinned })} testID="held-pin" />
      {own && m.text && age < 15 * 60e3 ? <Row icon={I.Pencil} title="Change the words" sub="For 15 minutes after sending" onPress={onEdit} testID="held-edit" /> : null}
      <Row icon={I.Trash2} title="Delete it for me" last={!own} onPress={() => mark('/:id/delete', {})} />
      {own && age < 2 * 86400e3 ? <Row icon={I.Trash2} title="Delete it for everyone" onPress={() => mark('/:id/delete', { everyone: true })} last testID="held-delete" /> : null}
    </Sheet>
  );
}
