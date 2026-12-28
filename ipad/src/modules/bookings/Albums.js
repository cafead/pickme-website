// The guest photo albums of the website, and making a new one.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { R, S } from '../../core/theme';
import { saveContent, useContent } from '../../core/content';
import { newId, plural, today } from '../../core/format';
import { done } from '../../core/haptic';
import { act, ask, Btn, Card, Empty, Field, Grid, Load, Pic, Pill, Press, Section, Sheet, Stepper, toast, Toggle, Txt, Icons as I } from '../../ui';
import { addAlbum, dropAlbums, MAX, pick, sendAll, stateOf, TONE } from './albumData';
import { DayField } from './Dates';

export default function Albums({ adding, setAdding, push }) {
  const web = useContent();
  const [words, setWords] = useState(false);
  return (
    <Load of={web}>{(c) => {
      const m = c.moments || {}; const albums = m.albums || []; const sec = (c.sections || []).find((x) => x.id === 'moments'); const shown = !sec || sec.show !== false; const over = albums.filter((a) => stateOf(a)[0] === 'over');
      const clear = async () => { if (await ask(`Delete ${plural(over.length, 'ended album')}?`, `Their ${plural(over.reduce((n, a) => n + (a.photos || []).length, 0), 'photo')} are deleted for good, to free space.`, 'Delete them')) act(() => dropAlbums(over.map((a) => a.id), 'Ended albums deleted'), 'Deleted'); };
      return (
        <>
          <Section title="Guest photos on the website" note="Under Gallery. An album hides itself after its last day." action="Change the words" onAction={() => setWords(true)} gap={0}>
            <Toggle title="Show the guest photos" note={!shown ? 'Nobody sees them now' : albums.some((a) => stateOf(a)[0] === 'now') ? undefined : 'No album is running, so the section stays hidden'} value={shown} onChange={(v) => act(() => saveContent((x) => { const s = (x.sections || []).find((y) => y.id === 'moments'); if (s) s.show = v; }, 'Guest photos shown or hidden'), v ? 'Guest photos are on the website' : 'Guest photos are hidden')} last />
          </Section>
          {albums.length ? <View style={{ maxWidth: albums.length * 440 }}><Grid min={260}>{albums.map((a) => <AlbumTile key={a.id} a={a} onPress={() => push('album', { id: a.id })} />)}</Grid></View> : <Card><Empty icon={I.Camera} title="No albums yet" text="Photos of guests, or a photographer's photos of a party. Ask the guests first. Each album shows for the days you choose." action="Make an album" onAction={() => setAdding(true)} /></Card>}
          {over.length ? <Btn kind="quiet" icon={I.Trash2} title={`Delete ${plural(over.length, 'ended album')}`} onPress={clear} style={{ alignSelf: 'flex-start' }} testID="al-clear" /> : null}
          <NewAlbum open={adding} onClose={() => setAdding(false)} onMade={(id) => push('album', { id })} />
          <Words open={words} onClose={() => setWords(false)} m={m} />
        </>);
    }}</Load>
  );
}
function AlbumTile({ a, onPress }) {
  const [st, text] = stateOf(a); const ph = (a.photos || [])[0];
  return (
    <Card pad={0} onPress={onPress} label={`${a.title}, ${plural((a.photos || []).length, 'photo')}, ${text}`} testID={`al-${a.id}`} style={{ overflow: 'hidden' }}>
      <Pic uri={ph && ph.image} size={400} style={{ width: '100%', height: 170, borderRadius: 0, opacity: st === 'over' ? 0.55 : 1 }} />
      <View style={{ padding: S.lg, gap: S.sm }}><Txt t="strong" numberOfLines={2}>{a.title}</Txt><Txt t="small" c="soft">{plural((a.photos || []).length, 'photo')}{a.download ? ', guests may download' : ''}</Txt><Pill text={text} tone={TONE[st]} /></View>
    </Card>
  );
}

// The boxes of an album; also on the album's own page.
export function AlbumFields({ f, put }) {
  return (
    <>
      <Field label="Name of the album" value={f.title} onChangeText={(title) => put({ title })} maxLength={80} testID="al-title" />
      <DayField label="First day on the website" value={f.date || today()} onChange={(date) => put({ date })} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}><Txt style={{ flex: 1 }}>For how many days</Txt><Stepper value={Number(f.days) || 1} min={1} max={365} onChange={(days) => put({ days })} label="days" /></View>
      <Toggle title="Guests may download the photos" note="In full size, for a photographer's photos of a party" value={f.download} onChange={(download) => put({ download })} last />
    </>
  );
}
function NewAlbum({ open, onClose, onMade }) {
  const fresh = () => ({ title: 'At Pick Me today', date: today(), days: 2, download: false });
  const [f, setF] = useState(fresh);
  const [photos, setPhotos] = useState([]);
  const [say, setSay] = useState('');
  const [busy, setBusy] = useState(false);
  const put = (x) => setF((o) => ({ ...o, ...x }));
  const add = (camera) => act(async () => { const l = await pick(f.download, MAX - photos.length, camera); if (l) setPhotos((p) => [...p, ...l].slice(0, MAX)); });
  const save = async () => {
    setBusy(true);
    const id = newId('album');
    const ok = await act(async () => { const sent = await sendAll(photos, f.download, setSay); setSay('Putting the album on the website'); await addAlbum({ id, title: f.title.trim() || 'Guest moments', date: f.date, days: f.days, download: f.download, photos: sent }); return true; });
    setBusy(false); setSay('');
    if (ok) { done(); toast('The album is on the website'); setF(fresh()); setPhotos([]); onClose(); onMade(id); }
  };
  return (
    <Sheet open={open} onClose={busy ? () => {} : onClose} title="New album" action="Put on the website" onAction={save} actionOff={!photos.length} busy={busy}>
      <AlbumFields f={f} put={(x) => { put(x); if (x.download !== undefined) setPhotos((p) => p.map(({ sent, ...q }) => q)); }} />
      <PhotoButtons left={MAX - photos.length} onAdd={add} disabled={busy} />
      {say ? <Txt t="small" c="goldText" accessibilityLiveRegion="polite">{say}. Keep this open.</Txt> : <Txt t="small" c="faint">{photos.length ? `${plural(photos.length, 'photo')} chosen. The first one is the cover.` : `Up to ${MAX} photos. Ask the guests before you show them.`}</Txt>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        {photos.map((p) => <Press key={p.uri} disabled={busy} onPress={() => setPhotos(photos.filter((x) => x !== p))} label="Leave this photo out"><Pic uri={p.uri} size={92} /><View style={{ position: 'absolute', top: 4, right: 4, borderRadius: R.pill, backgroundColor: 'rgba(0,0,0,0.55)', padding: S.xs }}><I.X size={14} color="#FFFFFF" /></View></Press>)}
      </View>
    </Sheet>
  );
}
export function PhotoButtons({ left, onAdd, disabled }) {
  return <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}><Btn icon={I.Image} title={left > 0 ? 'Choose photos' : `The album is full (${MAX})`} disabled={disabled || left <= 0} onPress={() => onAdd(false)} testID="al-choose" /><Btn icon={I.Camera} title="Take a photo" disabled={disabled || left <= 0} onPress={() => onAdd(true)} /></View>;
}
function Words({ open, onClose, m }) {
  const [f, setF] = useState({});
  useEffect(() => { if (open) setF({ script: m.script || '', title: m.title || '', text: m.text || '', privacy: m.privacy || '' }); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const put = (x) => setF((o) => ({ ...o, ...x }));
  const save = async () => { if (await act(() => saveContent((c) => { c.moments = { ...c.moments, ...f }; }, 'Guest photos: words'), 'Saved, and on the website')) onClose(); };
  return (
    <Sheet open={open} onClose={onClose} title="Words above the photos" action="Save" onAction={save}>
      <Field label="Title" value={f.title} onChangeText={(title) => put({ title })} />
      <Field label="Handwritten line" value={f.script} onChangeText={(script) => put({ script })} />
      <Field label="Text under the title" value={f.text} onChangeText={(text) => put({ text })} multiline />
      <Field label="Small line about taking a photo away" value={f.privacy} onChangeText={(privacy) => put({ privacy })} multiline hint="A touch on it opens WhatsApp to the cafe" />
    </Sheet>
  );
}
