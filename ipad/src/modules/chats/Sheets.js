// The short jobs of a conversation: who has seen a message, who reacted, any emoji, forwarding, a place, a new chat.
import React, { useDeferredValue, useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { act, Badge, Bones, Btn, Card, Empty, Load, Pill, Press, Row, SearchBox, Section, Sheet, Txt, Icons as I } from '../../ui';
import { R, S, T, useC } from '../../core/theme';
import { ago, dayName, dayOf, time } from '../../core/format';
import { get } from '../../core/api';
import { useLive } from '../../core/live';
import { useContent } from '../../core/content';
import { forward, info, react } from './rooms';
import { Face, Ticks } from './Bubble';
import { lineOf } from './words';
import { STATUS, TYPE } from './OrderStrip';

export function InfoSheet({ room, m, onClose }) {
  const [d, setD] = useState(null); const [bad, setBad] = useState('');
  useEffect(() => { info(room, m.id).then(setD).catch((e) => setBad(e.message)); }, [room, m.id]);
  const at = (iso) => `${dayName(dayOf(iso))}, ${time(iso)}`;
  const word = { seen: 'Seen', got: 'Delivered', sent: 'Sent, not delivered yet' };
  return (
    <Sheet open onClose={onClose} title="About this message">
      <Card><Txt c="soft" numberOfLines={3}>{lineOf(m)}</Txt></Card>
      {bad ? <Empty icon={I.TriangleAlert} title="This could not be loaded" text={bad} /> : !d ? <Bones rows={3} /> : (
        <Section>
          <Row icon={I.User} title="Written by" sub={m.own ? 'You' : d.by} />
          <Row icon={I.Clock} title="Sent" sub={at(d.at)} last={!d.edited && !d.tick} />
          {d.edited ? <Row icon={I.Pencil} title="Changed" sub={at(d.edited)} last={!d.tick} /> : null}
          {d.tick && !(d.people || []).length ? <Row icon={I.Eye} title={word[d.tick]} right={<Ticks m={{ out: true, tick: d.tick }} size={20} />} last /> : null}
          {(d.people || []).map((p, n) => <Row key={p.name} icon={I.User} title={p.name} sub={p.seen ? 'Seen' : p.got ? 'Delivered' : 'Not delivered yet'} right={<Ticks m={{ out: true, tick: p.seen ? 'seen' : p.got ? 'got' : 'sent' }} size={20} />} last={n === d.people.length - 1} />)}
        </Section>
      )}
    </Sheet>
  );
}
export function WhoSheet({ room, m, onClose }) {
  return (
    <Sheet open onClose={onClose} title="Reactions">
      <Section>{m.reacts.map((r, n) => <Row key={r.e} title={r.names.join(', ')} last={n === m.reacts.length - 1} right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>{r.mine ? <Btn small kind="quiet" title="Take mine off" onPress={async () => { if (await act(() => react(room, m.id, r.e))) onClose(); }} /> : null}<Txt t="figure">{r.e}</Txt></View>} />)}</Section>
    </Sheet>
  );
}
const MORE = '👍 👎 👏 🙌 🙏 💪 👌 🤝 ❤️ 🧡 💛 💚 💙 💜 🤍 💯 😀 😂 🤣 😊 😍 😘 😎 🤩 🤔 😅 😮 😢 😭 😡 🥳 😴 ✅ ❌ ⚠️ ⏰ 🎉 🎂 🎁 🎄 ☕ 🍰 🍨 🍜 🛵 🔥 ⭐ 🌹'.split(' ');
export function EmojiSheet({ onPick, onClose }) {
  const C = useC();
  return (
    <Sheet open onClose={onClose} title="Choose an emoji">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{MORE.map((e) => <Press key={e} label={e} onPress={() => onPick(e)} style={{ width: 52, height: 52, borderRadius: R.md, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card }}><Txt t="figure">{e}</Txt></Press>)}</View>
      <TextInput placeholder="Or type any other emoji here" accessibilityLabel="Any other emoji" placeholderTextColor={C.faint} value="" onChangeText={(t) => t.trim() && onPick(t.trim())} style={[T.body, { minHeight: 48, borderRadius: R.md, paddingHorizontal: S.lg, backgroundColor: C.sunk, color: C.ink, lineHeight: undefined, outlineStyle: 'none' }]} />
    </Sheet>
  );
}
const placeName = (name) => String(name).replace(/ \(private\)$/, '');
export function ForwardSheet({ room, m, onClose, onDone }) {
  const live = useLive('/api/team/places', 60); const [to, setTo] = useState([]); const [find, setFind] = useState('');
  const C = useC();
  const turn = (id) => setTo((l) => (l.includes(id) ? l.filter((v) => v !== id) : l.length < 5 ? [...l, id] : l));
  const go = async () => { if (await act(() => forward(room, m.id, to), to.length > 1 ? `Forwarded to ${to.length} chats` : 'Forwarded')) onDone(to); };
  return (
    <Sheet open onClose={onClose} title="Forward to" action="Forward" onAction={go} actionOff={!to.length}>
      <Card><Txt c="soft" numberOfLines={2}>{lineOf(m)}</Txt></Card>
      <SearchBox value={find} onChange={setFind} placeholder="Find a chat" />
      <Load of={live}>{(d) => {
        const rows = d.rows.filter((r) => r.id !== room && r.name.toLowerCase().includes(find.trim().toLowerCase()));
        if (!rows.length) return <Empty icon={I.Search} title="No chat found" />;
        return <Section note={to.length === 5 ? 'Five chats is the most at once.' : undefined} title={to.length ? `${to.length} chosen` : 'Choose up to five'}>{rows.map((r, n) => { const on = to.includes(r.id); return (
          <Press key={r.id} still role="checkbox" state={{ checked: on }} label={placeName(r.name)} onPress={() => turn(r.id)} testID={`to-${r.id}`}><Row icon={r.id === 'team' ? I.Users : r.id.startsWith('dm:') ? I.Lock : I.MessageCircle} title={placeName(r.name)} sub={r.id === 'team' ? 'The whole team' : r.id.startsWith('dm:') ? 'Private chat' : 'Customer'} last={n === rows.length - 1} right={on ? <I.CircleCheck size={24} color={C.goldText} /> : <I.Circle size={24} color={C.before} />} /></Press>); })}</Section>;
      }}</Load>
    </Sheet>
  );
}
// iPadOS gives the place of the iPad only to apps with a location part, which this app does not have: the cafe or a search.
export function PlaceSheet({ onPick, onClose }) {
  const c = (useContent().data) || {}; const cafe = (c.delivery && c.delivery.lat && c.delivery) || c.seo || {};
  const [find, setFind] = useState(''); const q = useDeferredValue(find.trim()); const [got, setGot] = useState({ q: '', rows: [], bad: '' });
  useEffect(() => {
    if (q.length < 3) return undefined; let on = true;
    const t = setTimeout(() => get(`/api/geo/search?q=${encodeURIComponent(q)}`).then((r) => on && setGot({ q, rows: r.results || [], bad: '' })).catch((e) => on && setGot({ q, rows: [], bad: e.message })), 500);
    return () => { on = false; clearTimeout(t); };
  }, [q]);
  return (
    <Sheet open onClose={onClose} title="Send a place">
      <SearchBox value={find} onChange={setFind} placeholder="Find a place in or near Hetauda" />
      {q.length >= 3 ? (got.q !== q ? <Bones rows={3} /> : got.rows.length ? <Section>{got.rows.map((r, n) => <Row key={`${r.lat},${r.lng}`} icon={I.MapPin} title={r.name} sub={r.full} value={r.km === undefined ? undefined : `${r.km} km`} last={n === got.rows.length - 1} onPress={() => onPick({ lat: r.lat, lng: r.lng, label: r.name })} />)}</Section>
        : <Empty icon={I.MapPin} title={got.bad ? 'The search did not work' : 'No place found'} text={got.bad || 'Try the name of the road, the area or something well known near it.'} />)
        : cafe.lat ? <Section><Row icon={I.Coffee} title={(c.brand || {}).name || 'Pick Me Cafe'} sub={(c.brand || {}).address} onPress={() => onPick({ lat: Number(cafe.lat), lng: Number(cafe.lng), label: `${(c.brand || {}).name}, ${(c.brand || {}).address}`.slice(0, 120) })} last /></Section> : null}
    </Sheet>
  );
}
// Someone who has not written yet: a customer of a recent order, or one of the team.
export function NewSheet({ team, onPick, onClose }) {
  const orders = useLive('/api/desk/orders', 30); const [find, setFind] = useState(''); const q = find.trim().toLowerCase();
  const has = (...w) => w.join(' ').toLowerCase().includes(q);
  const people = ((team && team.dms.rows) || []).filter((r) => has(r.name));
  return (
    <Sheet open onClose={onClose} title="New message">
      <SearchBox value={find} onChange={setFind} placeholder="Find a name, a phone or an order number" />
      {people.length ? <Section title="The team">{people.map((r, n) => <Press key={r.id} still label={`Write to ${r.name}`} onPress={() => onPick(`dm:${r.id}`)}><View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 60 }}><Face name={r.name} uri={r.photo} online={r.online} /><View style={{ flex: 1 }}><Txt t="strong">{r.name}</Txt><Txt t="small" c="soft">{r.role === 'rider' ? 'Rider' : 'Staff'}</Txt></View><Badge n={r.unread} /></View></Press>)}</Section> : null}
      <Load of={orders} rows={4}>{(list) => {
        const rows = list.filter((o) => (o.phone || o.device) && has(o.name, o.phone, o.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 40);
        if (!rows.length) return people.length ? null : <Empty icon={I.Search} title="Nobody found" text="Only customers with an order can be written to here." />;
        return <Section title="Customers with an order">{rows.map((o, n) => <Row key={o.id} title={o.name || 'No name'} sub={`${TYPE[o.type] || 'Order'}, ${ago(o.createdAt)} · ${o.id}`} right={<Pill text={(STATUS[o.status] || STATUS.pending)[0]} tone={(STATUS[o.status] || STATUS.pending)[1]} />} onPress={() => onPick(`cust:${o.id}`)} last={n === rows.length - 1} />)}</Section>;
      }}</Load>
    </Sheet>
  );
}
