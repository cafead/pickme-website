// "Make a template from a picture": she chooses a picture of a design she likes and what to take from it; Google's free
// Gemini reads the layout (only when its free key is on the cafe's server), and the studio opens it as a new design.
import React, { useState } from 'react';
import { Platform, View } from 'react-native';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { S } from '../../core/theme';
import { Btn, Chips, Empty, Field, Section, Sheet, Toggle, Txt, toast, Icons as I } from '../../ui';
import { fromPhotos } from './files';
import { Thumb } from './Thumb';
import { call, useLink } from './link';

const SIZES = [['post45', 'Post 4:5'], ['square', 'Square'], ['story', 'Story']];
export function FromPicture({ open, onClose, can, onMade }) {
  const now = useLink('making');
  const [pic, setPic] = useState(null);
  const [size, setSize] = useState('post45');
  const [o, setO] = useState({ colors: true, text: 'new', logo: 'mine', photos: 'slots', note: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setO({ ...o, [k]: v });
  const choose = async () => {
    try {
      const [f] = await fromPhotos(['images'], false);
      if (!f) return;
      const m = ImageManipulator.manipulate(f.uri);
      if (Math.max(f.w, f.h) > 2400) m.resize(f.w > f.h ? { width: 2400 } : { height: 2400 });
      const p = await (await m.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.9, base64: true });
      setPic({ uri: Platform.OS === 'web' ? f.uri : p.uri, data: p.base64.startsWith('data:') ? p.base64 : `data:image/jpeg;base64,${p.base64}`, ar: p.width / p.height });
    } catch (e) { toast('That picture could not be opened. Try another one.', 'bad'); }
  };
  const make = async () => {
    setBusy(true);
    try { await call('picture', pic.data, size, o); setPic(null); onMade(); } catch (e) { toast(e.message, 'bad'); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Template from a picture" action={can ? 'Make it' : undefined} onAction={make} actionOff={!pic} busy={busy}>
      {!can ? <Empty icon={I.Key} title="Not switched on yet" text="This is free, but it needs a free Google Gemini key on the cafe's server first (one without billing, so Google cannot charge it). Claude can show you how." /> : (
        <>
          <Txt t="small" c="soft">Choose a picture of a design you like. The studio copies its layout, and you put in your own photos and words. The picture is sent to Google to be read.</Txt>
          {pic ? <Thumb uri={pic.uri} fit="contain" style={{ height: 240, width: '100%' }} label="The picture you chose" /> : null}
          <Btn icon={I.Image} title={pic ? 'Choose another picture' : 'Choose a picture'} onPress={choose} />
          {busy ? <Txt c="goldText" accessibilityLiveRegion="polite">{(now && now.text) || 'Reading the picture. This takes about 10 to 30 seconds.'}</Txt> : null}
          <Section title="Size"><Chips options={SIZES} value={size} onChange={setSize} /></Section>
          <Section title="What to take from it">
            <Toggle title="Its colours" value={o.colors} onChange={set('colors')} />
            <View style={{ gap: S.sm }}><Txt t="small" c="soft">Words</Txt><Chips options={[['new', 'New words for Pick Me'], ['as', 'Its words, as written'], ['off', 'I will write them']]} value={o.text} onChange={set('text')} /></View>
            <View style={{ gap: S.sm }}><Txt t="small" c="soft">Logo</Txt><Chips options={[['mine', 'My logo in its place'], ['cut', 'Cut out its logo'], ['none', 'No logo']]} value={o.logo} onChange={set('logo')} /></View>
            <View style={{ gap: S.sm }}><Txt t="small" c="soft">Photos</Txt><Chips options={[['slots', 'Empty places for mine'], ['cut', 'Cut out its photos']]} value={o.photos} onChange={set('photos')} /></View>
            <Field label="Anything else?" hint={`${300 - o.note.length} characters left.`} value={o.note} onChangeText={set('note')} maxLength={300} multiline placeholder="Keep the price list, drop the phone number" />
            <Txt t="small" c="faint">Cut out only logos and photos that are yours to use, such as your own old posts.</Txt>
          </Section>
        </>
      )}
    </Sheet>
  );
}
