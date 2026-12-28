// Photos, videos and the website's own pictures. A tap puts one on the design (or in the frame that is chosen); in a reel it
// becomes the next shot. New ones come from the iPad's photos, its camera or its files.
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { change, refresh, useLive } from '../../core/live';
import { del } from '../../core/api';
import { Btn, Empty, IconBtn, Load, Press, Seg, Txt, act, ask, toast, Icons as I } from '../../ui';
import { LIB, addToLibrary, fromCamera, fromFiles, fromPhotos } from './files';
import { Thumb } from './Thumb';
import { call, tap, useLink } from './link';
import { useFor, usePictures } from '../photos/data';

const mins = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
// Sends the chosen files one after the other and says how far it is.
export function useAdding() {
  const [now, setNow] = useState(null);
  const add = async (choose) => {
    let list;
    try { list = await choose(); } catch (e) { toast(e.message, 'bad'); return []; }
    const made = [];
    for (let i = 0; i < list.length; i += 1) {
      const said = (p) => setNow({ p, text: `Adding ${list.length > 1 ? `${i + 1} of ${list.length}` : list[i].name}` });
      said(0);
      try {
        const m = await addToLibrary(list[i], said);
        made.push(m);
        change(LIB, (d) => ({ ...d, media: [m, ...d.media] }));
        tap('added', m);
        if (m.kind === 'video') tap('still', m.id);
      } catch (e) { toast(e.message, 'bad'); }
    }
    setNow(null);
    if (made.length) { toast(made.length === 1 ? 'Added to the studio.' : `${made.length} files added to the studio.`); setTimeout(() => refresh(LIB), 1500); }
    return made;
  };
  return { now, add };
}
export function Adding({ now }) {
  const C = useC();
  if (!now) return null;
  return <View accessibilityLiveRegion="polite" style={{ gap: 6 }}><Txt t="small" c="soft">{now.text}</Txt><View style={{ height: 6, borderRadius: 3, backgroundColor: C.line }}><View style={{ height: 6, borderRadius: 3, backgroundColor: C.gold, width: `${Math.round(now.p * 100)}%` }} /></View></View>;
}
function Tile({ m, width, tidy, onTap }) {
  const C = useC();
  return (
    <View style={{ width }}>
      <Press onPress={onTap} label={`${m.kind === 'video' ? 'Video' : 'Photo'}: ${m.name || 'no name'}`} testID={`media-${m.id}`}>
        <Thumb uri={m.thumb || (m.kind === 'video' ? '' : m.url)} icon={m.kind === 'video' ? I.Video : I.Image} style={{ width: '100%', aspectRatio: 1, borderRadius: R.sm }} />
        {m.kind === 'video' ? <View style={{ position: 'absolute', left: 5, bottom: 5, flexDirection: 'row', gap: 3, alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.62)', borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 }}><I.Play size={10} color="#FFFFFF" /><Txt t="tiny" c="#FFFFFF">{m.dur ? mins(m.dur) : 'Video'}</Txt></View> : null}
      </Press>
      {tidy ? <IconBtn icon={I.Trash2} size={16} color={C.bad} label={`Delete ${m.name || 'this file'}`} style={{ position: 'absolute', right: 0, top: 0, backgroundColor: C.card }} onPress={async () => {
        if (!await ask(`Delete "${m.name || 'this file'}"?`, 'Designs that use it will show an empty place.', 'Delete it')) return;
        if (await act(() => del(`${LIB}/media/${m.id}`), 'Deleted.')) { change(LIB, (d) => ({ ...d, media: d.media.filter((x) => x.id !== m.id) })); tap('gone', m.id); refresh(LIB); }
      }} /> : null}
    </View>
  );
}
export function Photos({ onUse }) {
  const live = useLive(LIB, 60);
  const state = useLink('state');
  const { now, add } = useAdding();
  const [kind, setKind] = useState('image');
  const [tidy, setTidy] = useState(false);
  const [show, setShow] = useState(60);
  const [w, setW] = useState(0);
  const maker = usePictures();
  const made = maker.data ? maker.data.rows : [];
  // A picture from the photo maker is private until it is used: the server puts it with the website's pictures first.
  const useMade = (r) => act(async () => { const url = await useFor(r.id, 'studio'); await call('added', { id: `made-${r.id}`, kind: 'image', name: r.words || 'Picture', url, thumb: url }); await call('media', `made-${r.id}`); if (onUse) onUse(); });
  const list = useMemo(() => (kind === 'made' ? made.map((r) => ({ id: r.id, kind: 'image', name: r.words, url: r.url, thumb: r.small, row: r })) : live.data ? (kind === 'site' ? live.data.site : live.data.media.filter((m) => m.kind === kind)) : []), [live.data, kind, made]);
  const cols = Math.max(3, Math.floor((w + S.sm) / (96 + S.sm))), each = Math.floor((w - S.sm * (cols - 1)) / cols);
  const nextShot = async (made) => { for (const m of made) if (state && state.reel && state.mode === '') await tap('media', m.id); };
  return (
    <View style={{ gap: S.md }} onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))}>
      {state && state.mode ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}><Txt t="small" c="goldText" style={{ flex: 1, fontWeight: '600' }}>{state.mode}</Txt><Btn small kind="quiet" title="Stop" onPress={() => { tap('cancelPick'); }} /></View>
        : <Txt t="small" c="soft">{state && state.reel ? 'Tap a photo or video to add it as the next shot.' : 'Tap a photo to add it. When a photo on the design is chosen, the new one takes its place.'}</Txt>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <Btn icon={I.Image} title="From my photos" onPress={() => add(fromPhotos).then(nextShot)} disabled={Boolean(now)} style={{ flexGrow: 1 }} testID="add-photos" />
        <Btn icon={I.Camera} title="Camera" onPress={() => add(fromCamera).then(nextShot)} disabled={Boolean(now)} style={{ flexGrow: 1 }} />
        <Btn icon={I.Folder} title="Files" onPress={() => add(() => fromFiles(['image/*', 'video/*'])).then(nextShot)} disabled={Boolean(now)} style={{ flexGrow: 1 }} />
      </View>
      <Adding now={now} />
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Seg small options={[['image', 'Photos'], ['video', 'Videos'], ['site', 'Website'], ...(made.length ? [['made', 'Made']] : [])]} style={{ flexShrink: 1 }} value={kind} onChange={(v) => { setKind(v); setTidy(false); setShow(60); }} />
        <View style={{ flex: 1 }} />
        {kind !== 'site' && kind !== 'made' && list.length ? <IconBtn icon={tidy ? I.Check : I.Trash2} size={18} on={tidy} label={tidy ? 'Done deleting' : 'Choose files to delete'} onPress={() => setTidy(!tidy)} testID="tidy" /> : null}
      </View>
      <Load of={live} rows={3}>{() => (list.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          {w ? list.slice(0, show).map((m) => <Tile key={m.id} m={{ kind: 'image', ...m }} width={each} tidy={tidy && kind !== 'site' && kind !== 'made'} onTap={() => { if (m.row) { useMade(m.row); return; } tap('media', m.id); if (onUse) onUse(); }} />) : null}
          {list.length > show ? <Btn title={`Show more (${list.length - show})`} onPress={() => { setShow(show + 120); }} style={{ width: '100%' }} /> : null}
        </View>
      ) : <Empty icon={kind === 'video' ? I.Video : I.Image} title={kind === 'site' ? 'No photos on the website yet' : kind === 'video' ? 'No videos yet' : 'No photos yet'} text={kind === 'site' ? 'Photos of the menu, cakes and events show here.' : 'Add some with the buttons above.'} />)}</Load>
    </View>
  );
}
