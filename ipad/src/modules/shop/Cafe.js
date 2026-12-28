// About the cafe: the story, the photos, guest moments, what guests say, where it is, a message to the cafe, and the school.
import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Columns, Field, Grid, Icons as I, Pill, Press, Row, Sheet, Txt, act } from '../../ui';
import { S } from '../../core/theme';
import { BASE } from '../../core/api';
import { openUrl, whatsapp } from '../../core/out';
import { useContent } from '../../core/content';
import { adLabel, addDays, today } from '../../core/format';
import { ask, post } from './client';
import { useShop } from './store';
import { Head, Notice, SendBtn, menu, site } from './Stage';
import { Album, Block, Photo, Stars, Strip } from './parts';
import { Visit } from './Home';
import { latin } from '../orders/digits';

const shows = (c, id) => !(c.sections || []).some((x) => x.id === id && x.show === false);
export default function Cafe({ c, push }) {
  return (
    <>
      {shows(c, 'story') ? <Story c={c} /> : null}
      <More push={push} c={c} />
      {shows(c, 'gallery') ? <Gallery c={c} /> : null}
      {shows(c, 'moments') ? <Moments c={c} /> : null}
      {shows(c, 'reviews') ? <Reviews c={c} /> : null}
      <Visit c={c} />
      <Message c={c} push={push} />
      <Social c={c} />
    </>
  );
}
function Story({ c }) {
  const k = c.story || {};
  return (
    <Columns share={1} at={700} left={<Photo uri={k.image} px={960} style={{ width: '100%', height: 260 }} />}
      right={<View style={{ flex: 1, justifyContent: 'center', gap: S.sm }}><Head script={k.script} title={k.title} text={k.text} change={site('story', 'the story')} />{k.side ? <Txt t="strong" c="goldText">{k.side}</Txt> : null}</View>} />
  );
}
// The Barista School comes from the owner's own copy of the website, because customers do not get it while it is hidden.
function More({ push, c }) {
  const { data: own } = useContent();
  const school = own && own.school;
  return (
    <Card pad={S.md}>
      {school ? <Row icon={I.Coffee} title={school.title || 'Barista School'} sub={own.schoolHidden ? 'Customers do not see this yet' : 'Classes at the cafe'} onPress={() => push('school')} testID="open-school" /> : null}
      <Row icon={I.Users} title={((own || c).jobs || {}).strip || 'Work at Pick Me'} sub="The form for people who want to work here" onPress={() => push('jobs')} testID="open-jobs" />
      <Row icon={I.CalendarDays} title="Book a table" onPress={() => push('book')} last />
    </Card>
  );
}
// Small photos; a tap shows one full size with the next and the one before.
function Pictures({ photos, title }) {
  const [at, setAt] = useState(-1);
  return (
    <>
      <Grid min={130} gap={S.sm}>{photos.map((p, n) => <Press key={`${p.image}${n}`} onPress={() => setAt(n)} label={p.caption || `Photo ${n + 1}`}><Photo uri={p.image} px={320} style={{ width: '100%', aspectRatio: 1 }} />{p.caption ? <Txt t="tiny" c="soft" numberOfLines={1} style={{ paddingTop: S.xs }}>{p.caption}</Txt> : null}</Press>)}</Grid>
      <Sheet open={at >= 0} onClose={() => setAt(-1)} title={title} wide>{at >= 0 ? <Album photos={photos} at={at} /> : null}</Sheet>
    </>
  );
}
function Gallery({ c }) {
  const g = c.gallery || {}; const photos = (g.images || []).filter((p) => p && p.image);
  return <View style={{ gap: S.md }}><Head script={g.script} title={g.title || 'Gallery'} change={menu('gallery', 'the gallery')} />{photos.length ? <Pictures photos={photos} title={g.title || 'Gallery'} /> : <Txt c="soft">No photos here yet.</Txt>}</View>;
}
function Moments({ c }) {
  const m = c.moments || {};
  const day = today();
  const albums = (m.albums || []).filter((a) => a && a.show !== false && (a.photos || []).length && (!a.date || (a.date <= day && (!Number(a.days) || addDays(a.date, Number(a.days)) > day))));
  return (
    <View style={{ gap: S.md }}>
      <Head script={m.script} title={m.title || 'Guest moments'} text={m.text} change={site('moments', 'the guest albums')} />
      {albums.length ? albums.map((a) => <Block key={a.id || a.title} label={[a.title, a.date ? adLabel(a.date) : ''].filter(Boolean).join(', ')} right={a.download !== false && m.download !== false ? <Btn small kind="quiet" icon={I.Download} title="All photos" onPress={() => act(() => openUrl(`${BASE}/api/moments/${encodeURIComponent(a.id)}.zip`))} /> : null}><Pictures photos={a.photos.map((p) => (typeof p === 'string' ? { image: p } : p))} title={a.title || 'Guest moments'} /></Block>) : <Txt c="soft">No album is showing now, so customers do not see this part.</Txt>}
      {albums.length && m.privacy ? <Txt t="small" c="faint">{m.privacy}</Txt> : null}
    </View>
  );
}
function Reviews({ c }) {
  const r = c.reviews || {};
  const [mine, setMine] = useState(null);
  const [write, setWrite] = useState(false);
  const load = useCallback(() => ask('/api/reviews').then(setMine).catch(() => setMine([])), []);
  useEffect(() => { load(); }, [load]);
  const google = String(r.googleQuotes || '').split(/\n\s*\n/).map((b) => b.trim().split('\n')).filter((b) => b.length > 1).map(([name, ...rest]) => ({ name, text: rest.join('\n') }));
  return (
    <View style={{ gap: S.md }}>
      <Head script={r.script} title={r.title || 'What our guests say'} change={site('reviews', 'the Google reviews and links')} />
      {r.rating ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><Stars n={Math.round(Number(r.rating))} /><Txt t="small" c="soft">{r.rating}{r.count ? ` from ${r.count} reviews` : ''}</Txt></View> : null}
      <Strip>
        {google.map((x) => <Quote key={x.name} name={x.name} text={x.text} n={5} from="Google" />)}
        {(mine || []).map((x) => <Quote key={x.id} name={x.name} text={x.text} n={x.rating} from={x.favorite ? `Loves ${x.favorite}` : 'On our website'} />)}
      </Strip>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <Btn icon={I.Pencil} title={r.formTitle || 'Leave a review'} onPress={() => setWrite(true)} testID="review-open" />
        {r.googleLink ? <Btn icon={I.ExternalLink} title={r.googleButton || 'Review us on Google'} onPress={() => act(() => openUrl(r.googleLink))} /> : null}
      </View>
      <Sheet open={write} onClose={() => setWrite(false)} title={r.formTitle || 'Leave a review'}><Write onSent={load} /></Sheet>
    </View>
  );
}
const Quote = ({ name, text, n, from }) => <Card style={{ width: 290, gap: S.sm }}><Stars n={n} /><Txt t="small" numberOfLines={9}>{text}</Txt><Txt t="strong">{name}</Txt><Pill text={from} /></Card>;
function Write({ onSent }) {
  const { profile } = useShop();
  const [f, setF] = useState({ name: profile.name, rating: 0, text: '', favorite: '' });
  const [sent, setSent] = useState(false);
  const put = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  if (sent) return <Notice tone="ok" title="Thank you" text="It waits for a yes under Bookings, reviews and messages before customers see it." />;
  return (
    <View style={{ gap: S.lg }}>
      <Block label="Stars"><Stars n={f.rating} size={28} onChange={put('rating')} /></Block>
      <Field label="Name" value={f.name} onChangeText={put('name')} maxLength={60} testID="review-name" />
      <Field label="How was it?" value={f.text} onChangeText={put('text')} multiline maxLength={600} testID="review-text" />
      <Field label="Favourite thing (optional)" value={f.favorite} onChangeText={put('favorite')} maxLength={80} />
      <SendBtn form={f} icon={I.Send} title="Send the review" testID="review-send" check={() => (!f.rating ? 'Choose the stars first.' : !f.name.trim() ? 'Write a name.' : f.text.trim().length < 3 ? 'Write a few words.' : '')} onSend={async () => { await post('/api/reviews', { name: f.name.trim(), text: f.text.trim(), rating: f.rating, favorite: f.favorite.trim() }); setSent(true); onSent(); }} would={['Send this review to the cafe', 'Wait for your yes before anyone sees it']} />
    </View>
  );
}
function Message({ c, push }) {
  const v = c.visit || {}; const b = c.brand || {};
  const { profile } = useShop();
  const [f, setF] = useState({ name: profile.name, phone: profile.phone, text: '' });
  const [sent, setSent] = useState(false);
  const put = (k) => (x) => { setSent(false); setF((y) => ({ ...y, [k]: x })); };
  return (
    <Card style={{ gap: S.md }}>
      <Head title={v.messageTitle || 'Send us a message'} text={v.messageText} change={site('visit', 'the words above the message form')} />
      <Field label="Name (optional)" value={f.name} onChangeText={put('name')} maxLength={80} />
      <Field label="Phone (optional)" value={f.phone} onChangeText={(t) => put('phone')(latin(t))} keyboardType="phone-pad" maxLength={20} />
      <Field label="Message" value={f.text} onChangeText={put('text')} multiline maxLength={600} testID="msg-text" />
      {sent ? <Notice tone="ok" text="Sent. It is under Bookings, reviews and messages." /> : null}
      <SendBtn form={f} icon={I.Send} title="Send the message" testID="msg-send" check={() => (f.text.trim() ? '' : 'Write the message first.')} onSend={async () => { await post('/api/messages', { name: f.name.trim(), phone: f.phone.trim(), text: f.text.trim() }); setSent(true); setF({ ...f, text: '' }); }} would={['Save this message for the cafe', 'Tell the owner by email, when email is set up']} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Btn title="WhatsApp" icon={I.MessageCircle} onPress={() => act(() => whatsapp(b.whatsapp || b.phone, f.text))} /><Btn title="Help (Chat with us)" icon={I.MessageCircle} onPress={() => push('help')} /></View>
    </Card>
  );
}
function Social({ c }) {
  const list = (c.social || []).filter((x) => x.show !== false && x.url);
  if (!list.length) return null;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, alignItems: 'center' }}>{list.map((x) => <Btn key={x.type} small icon={I.ExternalLink} title={x.type.charAt(0).toUpperCase() + x.type.slice(1)} onPress={() => act(() => openUrl(x.url))} />)}{site('social', 'the links to Instagram, Facebook and TikTok')}</View>;
}
