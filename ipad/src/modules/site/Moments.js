// Albums of guest photos: a wall of photos with a cross on each, as many as 30.
import React, { useState } from 'react';
import { View } from 'react-native';
import { S, useC } from '../../core/theme';
import { act, ask, Btn, Grid, IconBtn, Pic, toast, Txt, Icons as I } from '../../ui';
import { edit, editAll, now } from './draft';
import { stateOf } from './events';
import { getAt, join, setAt } from './path';
import { manyPhotos } from './photos';

const MAX = 30;
export function AlbumPhotos({ item, at }) {
  const C = useC();
  const [busy, setBusy] = useState('');
  const path = join(at, 'photos');
  const photos = item.photos || [];
  const add = async () => {
    await act(async () => {
      const n = await manyPhotos({ limit: MAX - photos.length, album: true, full: item.download, onStep: setBusy, onPhoto: (p) => editAll((c) => setAt(c, path, [...(getAt(c, path) || []), p])) });
      if (n) toast(`${n} ${n === 1 ? 'photo' : 'photos'} added. Save to show ${n === 1 ? 'it' : 'them'}.`);
    });
    setBusy('');
  };
  return (
    <View style={{ gap: S.md }}>
      {photos.length ? (
        <Grid min={120} gap={S.sm}>
          {photos.map((p) => (
            <View key={p.image}>
              <Pic uri={p.image} size={120} style={{ width: '100%', height: 120 }} />
              <View style={{ position: 'absolute', right: 8, top: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: C.card, opacity: 0.9, pointerEvents: 'none' }} />
              <IconBtn icon={I.X} label="Take this photo out" size={16} color={C.ink} onPress={() => edit(path, now(path).filter((x) => x !== p))} style={{ position: 'absolute', right: 0, top: 0 }} />
            </View>
          ))}
        </Grid>
      ) : <Txt t="small" c="faint">No photos yet, so the album is not shown.</Txt>}
      <Btn small icon={I.Image} title="Add photos" onPress={add} disabled={photos.length >= MAX} style={{ alignSelf: 'flex-start' }} testID="add-album-photos" />
      <Txt t="small" c={busy ? 'soft' : 'faint'} accessibilityLiveRegion="polite">{busy || `${photos.length} of ${MAX}${item.download && photos.some((p) => !p.full) ? '. Photos added before the download was switched on download in the website\'s size.' : ''}`}</Txt>
    </View>
  );
}
export const endedAlbums = (c) => c.moments.albums.filter((a) => stateOf(a.date, a.days).key === 'ended');
export function EndedAlbums({ c }) {
  const over = endedAlbums(c);
  const n = over.reduce((s, a) => s + a.photos.length, 0);
  const go = async () => {
    if (await ask(`Delete ${over.length} ended ${over.length === 1 ? 'album' : 'albums'}?`, `When you save, their ${n} photos are deleted from the website for good, to free space.`, 'Delete')) edit('moments.albums', now('moments.albums').filter((a) => !over.some((x) => x.id === a.id)));
  };
  return <Btn small kind="bad" icon={I.Trash2} title={`Delete ended albums (${over.length})`} onPress={go} style={{ alignSelf: 'flex-start' }} />;
}
