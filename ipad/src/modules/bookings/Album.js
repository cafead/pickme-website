// One guest album: its photos, its name and days, and deleting it.
import React, { useState } from 'react';
import { View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { useContent } from '../../core/content';
import { shareFromServer } from '../../core/out';
import { plural } from '../../core/format';
import { act, ask, Btn, Card, Columns, Empty, Grid, Load, Pic, Pill, Press, Screen, Section, Sheet, Txt, Icons as I } from '../../ui';
import { dropAlbums, editAlbum, MAX, pick, sendAll, stateOf, TONE } from './albumData';
import { AlbumFields, PhotoButtons } from './Albums';

const same = (a, f) => ['title', 'date', 'days', 'download'].every((k) => String(a[k] || '') === String(f[k] || ''));

export function AlbumPage({ params, back }) {
  const web = useContent();
  const a = web.data && ((web.data.moments || {}).albums || []).find((x) => x.id === params.id);
  return <Screen title={a ? a.title : 'Album'} note={a ? plural((a.photos || []).length, 'photo') : undefined} back={back} live={web} actions={a ? <Pill text={stateOf(a)[1]} tone={TONE[stateOf(a)[0]]} /> : null}><Load of={web}>{() => (a ? <Album a={a} back={back} /> : <Card><Empty icon={I.Image} title="This album is gone" text="It was deleted, with its photos." action="See the albums" onAction={back} /></Card>)}</Load></Screen>;
}
function Album({ a, back }) {
  const C = useC();
  const [draft, setDraft] = useState(null);
  const [say, setSay] = useState('');
  const [open, setOpen] = useState('');
  const f = draft || a; const photos = a.photos || []; const at = photos.findIndex((p) => p.image === open);
  const add = (camera) => act(async () => {
    const l = await pick(a.download, MAX - photos.length, camera); if (!l) return null;
    try { const sent = await sendAll(l, a.download, setSay); await editAlbum(a.id, (x) => { x.photos = [...(x.photos || []), ...sent].slice(0, MAX); }, `Photos added to ${a.title}`); return true; } finally { setSay(''); }
  });
  const save = async () => { if (await act(() => editAlbum(a.id, (x) => Object.assign(x, { title: f.title.trim() || a.title, date: f.date, days: Number(f.days) || 1, download: Boolean(f.download) }), `Album ${a.title} changed`), 'Saved, and on the website')) setDraft(null); };
  const drop = async () => { if (await ask(`Delete the album "${a.title}"?`, `Its ${plural(photos.length, 'photo')} are deleted for good.`, 'Delete the album')) { if (await act(() => dropAlbums([a.id], `Album ${a.title} deleted`), 'Album deleted')) back(); } };
  const out = async () => { if (await ask('Take this photo out?', 'It is deleted from the website for good.', 'Take it out')) { if (await act(() => editAlbum(a.id, (x) => { x.photos = x.photos.filter((p) => p.image !== open); }, `Photo taken out of ${a.title}`), 'Taken out')) setOpen(''); } };
  const cover = async () => { if (await act(() => editAlbum(a.id, (x) => { const p = x.photos.find((y) => y.image === open); x.photos = [p, ...x.photos.filter((y) => y !== p)]; }, `New cover for ${a.title}`), 'This is the cover now')) setOpen(''); };
  return (
    <>
      <Columns share={1.5}
        left={<Section title="Photos" note={photos.length ? 'The first one is the cover. Touch a photo to see it large.' : undefined}>
          <PhotoButtons left={MAX - photos.length} onAdd={add} disabled={Boolean(say)} />
          {say ? <Txt t="small" c="goldText" accessibilityLiveRegion="polite">{say}. Keep this page open.</Txt> : null}
          {photos.length ? <Grid min={130} gap={S.sm}>{photos.map((p, i) => <Press key={p.image} onPress={() => setOpen(p.image)} label={`Photo ${i + 1}${i ? '' : ', the cover'}`} testID={`ph-${i}`}><Pic uri={p.image} size={300} style={{ width: '100%', height: 130, borderRadius: R.md }} /></Press>)}</Grid> : <Empty icon={I.Image} title="No photos in this album" text="Without photos it does not show on the website." />}
        </Section>}
        right={<Section title="About the album">
          <AlbumFields f={f} put={(x) => setDraft({ ...f, ...x })} />
          {draft && !same(a, f) ? <View style={{ flexDirection: 'row', gap: S.sm }}><Btn kind="main" title="Save the changes" onPress={save} testID="al-save" /><Btn title="Undo" onPress={() => setDraft(null)} /></View> : null}
          {a.download && photos.some((p) => !p.full) ? <Txt t="small" c="faint">Photos added before downloads were allowed go out in the website's size.</Txt> : null}
          <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}>
            {a.download && stateOf(a)[0] === 'now' ? <Btn small icon={I.Download} title="Save all photos" onPress={() => act(() => shareFromServer(`/api/moments/${a.id}.zip`, `${a.title}.zip`))} /> : null}
            <Btn small kind="bad" icon={I.Trash2} title="Delete the album" onPress={drop} testID="al-delete" />
          </View>
        </Section>} />
      <Sheet open={at >= 0} onClose={() => setOpen('')} title={`Photo ${at + 1} of ${photos.length}`} wide>
        <Pic uri={open} size={900} style={{ width: '100%', height: 480, backgroundColor: C.sunk, resizeMode: 'contain' }} />
        <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}>
          <Btn icon={I.ChevronLeft} title="Before" disabled={at <= 0} onPress={() => setOpen(photos[at - 1].image)} /><Btn icon={I.ChevronRight} title="Next" disabled={at >= photos.length - 1} onPress={() => setOpen(photos[at + 1].image)} />
          <View style={{ flex: 1 }} />
          {at > 0 ? <Btn icon={I.Star} title="Make it the cover" onPress={cover} /> : null}
          <Btn kind="bad" icon={I.Trash2} title="Take it out" onPress={out} testID="ph-out" />
        </View>
      </Sheet>
    </>
  );
}
