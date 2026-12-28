// The photo gallery of the website: order by dragging, words, small label, position and zoom.
import React, { useState } from 'react';
import { View } from 'react-native';
import { R, S, useC } from '../../core/theme';
import { useNav } from '../../nav/context';
import { plural } from '../../core/format';
import { ask, Btn, Empty, Field, IconBtn, Press, Section, Sheet, Txt, Icons as I } from '../../ui';
import { edit } from './draft';
import { Page } from './Page';
import Sort from './Sort';
import SitePhoto from './SitePhoto';
import { PhotoBox, sendNew } from './parts';
import { move } from './items';

const put = (x, key) => edit((d) => Object.assign(d.gallery, x), key);
// Photos have no id on the website, so the address is the key; the same photo twice gets a number behind it.
const keysOf = (list) => { const n = {}; return list.map((g) => { const k = g.image || 'empty'; n[k] = (n[k] || 0) + 1; return n[k] > 1 ? `${k} ${n[k]}` : k; }); };

export default function Gallery({ push, back }) {
  const C = useC(); const { width } = useNav();
  const [busy, setBusy] = useState(false); const [at, setAt] = useState(-1);
  const cols = width >= 900 ? 5 : width >= 680 ? 4 : 3;
  const add = async (camera) => { setBusy(true); await sendNew({ camera, many: !camera, side: 1800 }, (image) => edit((d) => { d.gallery.images = [...(d.gallery.images || []), { image, caption: '', tag: '' }]; })); setBusy(false); };
  return (
    <Page title="Gallery" note="Photos of the cafe on the website and in the app" back={back} actions={<><IconBtn icon={I.Camera} label="Take a photo" disabled={busy} onPress={() => add(true)} /><Btn icon={I.Plus} title="Add photos" busy={busy} onPress={() => add(false)} testID="add-photos" /></>}>
      {(c) => {
        const g = c.gallery; const list = g.images || []; const keys = keysOf(list); const one = list[at];
        const set = (x, key) => edit((d) => Object.assign(d.gallery.images[at], x), key && `${key}:${at}`);
        const drop = async () => { if (await ask('Take this photo out of the gallery?', 'You can undo it until you save.', 'Take it out')) { const i = at; setAt(-1); edit((d) => { d.gallery.images.splice(i, 1); }); } };
        return (
          <>
            <Section title={plural(list.length, 'photo')} note={list.length > 1 ? 'Drag a photo by its handle to change the order' : undefined}>
              {list.length ? <Sort data={list} keyOf={(x, i) => keys[i]} labelOf={(x) => x.caption || 'photo'} cols={cols} gap={S.md} gripStyle={{ position: 'absolute', right: S.xs, top: S.xs, backgroundColor: C.card, borderRadius: R.pill }} onMove={(a, b) => edit((d) => move(d.gallery.images, a, b))} render={(x, grip, i) => (
                <View>
                  <Press onPress={() => setAt(i)} label={`Photo ${i + 1}${x.caption ? `, ${x.caption}` : ''}`} testID={`photo-${i}`} style={{ gap: S.xs }}>
                    <SitePhoto uri={x.image} crops={c.crops} w={320} style={{ width: '100%', aspectRatio: 0.8, borderRadius: R.lg }} />
                    {x.tag ? <Txt t="tiny" c="goldText" numberOfLines={1}>{x.tag}</Txt> : null}<Txt t="small" c={x.caption ? 'ink' : 'faint'} numberOfLines={2}>{x.caption || 'No words'}</Txt>
                  </Press>{grip}
                </View>)} /> : <Empty icon={I.Image} title="No photos in the gallery yet" text="Choose as many as you like at once." action="Add photos" onAction={() => add(false)} />}
            </Section>
            <Section title="Words above the photos">
              <Field label="Title (optional)" value={g.title || ''} onChangeText={(title) => put({ title }, 'gtitle')} maxLength={80} testID="gallery-title" />
              <Field label="Handwritten line (phone app only)" value={g.script || ''} onChangeText={(script) => put({ script }, 'gscript')} maxLength={80} />
            </Section>
            <Sheet open={Boolean(one)} onClose={() => setAt(-1)} title={`Photo ${at + 1} of ${list.length}`} keeps>
              {one ? (
                <>
                  <PhotoBox url={one.image} crops={c.crops} name={one.caption || 'the gallery'} side={1800} keep onChange={(image) => set({ image })} onAdjust={() => { setAt(-1); push('photo', { url: one.image, name: one.caption, shape: 'tall' }); }} />
                  <Field label="Words under the photo (optional)" value={one.caption || ''} onChangeText={(caption) => set({ caption }, 'caption')} maxLength={160} testID="caption" />
                  <Field label="Small label above the words (optional)" value={one.tag || ''} onChangeText={(tag) => set({ tag }, 'tag')} maxLength={40} testID="tag" />
                  <Btn kind="bad" icon={I.Trash2} title="Take it out of the gallery" onPress={drop} style={{ alignSelf: 'flex-start' }} testID="photo-delete" />
                </>) : null}
            </Sheet>
          </>);
      }}
    </Page>
  );
}
