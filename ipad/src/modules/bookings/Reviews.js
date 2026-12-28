// What guests wrote on the website: read, then on the website or not. Beside it, everything about Google reviews.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S } from '../../core/theme';
import { ago } from '../../core/format';
import { post } from '../../core/api';
import { refresh } from '../../core/live';
import { useNav } from '../../nav/context';
import { act, ask, Btn, Card, Chips, Columns, Empty, Field, IconBtn, Load, Pill, Seg, Sheet, Txt, Icons as I } from '../../ui';
import { dropReview, isNew, REVIEWS, setShown } from './data';
import { Stars } from './bits';
import Google from './Google';

const SHOW = [['new', 'To read', isNew], ['on', 'On the website', (r) => r.approved], ['off', 'Kept off', (r) => !r.approved && !isNew(r)], ['all', 'All', () => true]];

export default function Reviews({ live, adding, setAdding }) {
  const wide = useNav().width >= 880;
  const [show, setShow] = useState('');
  const list = live.data || [];
  const pick = show || (list.some(isNew) ? 'new' : 'on');
  const rows = list.filter(SHOW.find((s) => s[0] === pick)[2]);
  const left = (
    <Load of={live}>{() => (
      <View style={{ gap: S.md }}>
        {list.length ? <Chips options={SHOW.map(([k, name, f]) => [k, `${name} (${list.filter(f).length})`])} value={pick} onChange={setShow} /> : null}
        {rows.length ? rows.map((r) => <Review key={r.id} r={r} />) : <Card><Empty icon={list.length ? I.CircleCheck : I.Star} title={!list.length ? 'No reviews yet' : pick === 'new' ? 'You have read them all' : 'Nothing here'} text={!list.length ? 'Reviews that guests write on the website arrive here first. Nothing shows on the website before you say so.' : undefined} action={list.length ? undefined : 'Add a review yourself'} onAction={() => setAdding(true)} /></Card>}
      </View>)}
    </Load>);
  return <><Columns share={1.35} left={wide ? left : <>{left}<Google /></>} right={wide ? <Google /> : null} /><AddReview open={adding} onClose={() => setAdding(false)} onSaved={() => setShow('on')} /></>;
}

function Review({ r }) {
  const fresh = isNew(r);
  const remove = async () => { if (await ask('Delete this review?', 'It goes to the deleted ones and can be brought back from there.', 'Delete it')) dropReview(r); };
  return (
    <Card style={{ gap: S.md }} testID={`rv-${r.id}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, flexWrap: 'wrap' }}>
        <Stars n={r.rating} />
        <Txt t="strong" numberOfLines={1} style={{ flexGrow: 1, flexShrink: 1 }}>{r.name}</Txt>
        <Pill text={fresh ? 'To read' : r.approved ? 'On the website' : 'Kept off'} tone={fresh ? 'bad' : r.approved ? 'ok' : 'plain'} />
      </View>
      <Txt selectable>{r.text}</Txt>
      <Txt t="small" c="faint">{[r.favorite && `Tried ${r.favorite}`, r.source === 'google' ? 'From Google' : 'From the website', ago(r.createdAt)].filter(Boolean).join(', ')}</Txt>
      <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center' }}>
        {r.approved ? <Btn small icon={I.EyeOff} title="Take it off the website" onPress={() => setShown(r, false)} /> : <Btn small kind={fresh ? 'main' : 'plain'} icon={I.Eye} title="Show on the website" onPress={() => setShown(r, true)} testID={`rv-show-${r.id}`} />}
        {fresh ? <Btn small title="Keep it off" onPress={() => setShown(r, false)} testID={`rv-off-${r.id}`} /> : null}
        <View style={{ flex: 1 }} />
        <IconBtn icon={I.Trash2} label={`Delete the review of ${r.name}`} onPress={remove} />
      </View>
    </Card>
  );
}

// A review copied from Google, or one a guest told in the cafe. It shows on the website at once.
function AddReview({ open, onClose, onSaved }) {
  const NEW = { source: 'google', name: '', rating: 5, favorite: '', text: '' };
  const [f, setF] = useState(NEW);
  const [bad, setBad] = useState({});
  const put = (x) => { setF((o) => ({ ...o, ...x })); setBad({}); };
  const save = async () => {
    if (!f.name.trim() || !f.text.trim()) { setBad({ name: f.name.trim() ? '' : 'Write the guest\'s name.', text: f.text.trim() ? '' : 'Write what the guest said.' }); return; }
    if (await act(() => post(REVIEWS, { ...f, name: f.name.trim(), favorite: f.favorite.trim(), text: f.text.trim() }), 'On the website now')) { refresh(REVIEWS); setF(NEW); onClose(); onSaved(); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Add a review" action="Put on the website" onAction={save}>
      <Seg options={[['google', 'From Google'], ['site', 'Said in the cafe']]} value={f.source} onChange={(source) => put({ source })} />
      <View style={{ gap: S.xs }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>Stars</Txt><Stars n={f.rating} size={28} onPick={(rating) => put({ rating })} /></View>
      <Field label="Name of the guest" value={f.name} onChangeText={(name) => put({ name })} error={bad.name} maxLength={60} autoCapitalize="words" testID="rv-name" />
      <Field label="What they wrote, word for word" value={f.text} onChangeText={(text) => put({ text })} error={bad.text} maxLength={800} multiline testID="rv-text" />
      <Field label="What they tried (optional)" value={f.favorite} onChangeText={(favorite) => put({ favorite })} maxLength={100} />
    </Sheet>
  );
}
