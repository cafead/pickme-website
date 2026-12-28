import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { S } from '../../core/theme';
import { get } from '../../core/api';
import { whenForgotten } from '../../core/live';
import { choosePhoto, sendPhoto } from '../../core/photo';
import { newId } from '../../core/format';
import { Btn, Field, IconBtn, Icons, Pic, Sheet, Txt, act, toast } from '../../ui';
import { hostOf } from './kinds';
import { keepOwn } from './data';

const EMPTY = { title: '', text: '', link: '', photo: '' };
let left = {}; // closed without "Keep it": the words wait here until she opens the same sheet again
whenForgotten(() => { left = {}; }); // signed out: the next person finds nothing here
// Something she saw or thought of: a few words, a link from Instagram or TikTok, a photo. `row` = the one being changed.
export default function OwnSheet({ open, row, onClose }) {
  const [f, setF] = useState(EMPTY);
  const [fault, setFault] = useState({}); // { link } or { title }: said at the box it is about
  const fresh = useRef({ id: '', busy: false }); // one idea, however often "Keep it" is pressed
  const key = row ? row.id : 'new';
  useEffect(() => { if (open) { fresh.current = { id: newId('own'), busy: false }; setF(left[key] || { ...EMPTY, ...row }); setFault({}); } }, [open]);
  const leave = () => { if (['title', 'text', 'link', 'photo'].some((k) => f[k] !== ((row && row[k]) || ''))) left[key] = f; else delete left[key]; onClose(false); };
  const put = (v) => { setFault({}); setF((was) => ({ ...was, ...v })); };
  const linked = (text) => {
    const u = (/https?:\/\/\S+/.exec(text) || [])[0]; // Instagram and TikTok copy a sentence with the link in it
    put({ link: u || text });
    if (u && !f.title) get(`/api/link-preview?u=${encodeURIComponent(u)}`).then(({ preview }) => { if (preview && String(preview.title || '').length > 12) setF((was) => (was.title ? was : { ...was, title: preview.title.slice(0, 90) })); }).catch(() => {}); // only a help
  };
  const paste = () => act(async () => { const t = await Clipboard.getStringAsync(); if (/https?:\/\//.test(t)) linked(t); else throw new Error('No link was copied. In Instagram or TikTok press Share, then Copy link.'); });
  const photo = (camera) => act(async () => { const p = await choosePhoto({ camera }); if (p) put({ photo: (await sendPhoto(p)).url }); });
  const save = async () => {
    const link = f.link.trim();
    if (link && !hostOf(link)) { setFault({ link: 'This is not a link. It starts with https://' }); return; }
    if (![f.title.trim(), f.text.trim(), link, f.photo].some(Boolean)) { setFault({ title: 'Write a few words, paste a link or add a photo.' }); return; }
    if (fresh.current.busy) return;
    fresh.current.busy = true;
    const a = await act(() => keepOwn({ id: row ? row.id : fresh.current.id, title: f.title.trim() || (link && !f.text.trim() ? `Seen on ${hostOf(link)}` : ''), text: f.text.trim(), link, photo: f.photo }));
    fresh.current.busy = false;
    if (a) { delete left[key]; toast(a.sent ? 'Kept in Mine' : 'Kept. It is sent when the internet is back'); onClose(true); }
  };
  return (
    <Sheet open={open} onClose={leave} title={row ? 'Change my idea' : 'My own idea'} action="Keep it" onAction={save}>
      <Field label="Link" value={f.link} onChangeText={linked} autoCapitalize="none" autoCorrect={false} keyboardType="url" error={fault.link} hint="From Instagram, TikTok, anywhere" right={<Btn kind="quiet" small title="Paste" onPress={paste} testID="own-paste" />} testID="own-link" />
      <Field label="Name" value={f.title} onChangeText={(title) => put({ title })} maxLength={90} error={fault.title} placeholder="Pink cup wall" testID="own-title" />
      <Field label="What I like about it" value={f.text} onChangeText={(text) => put({ text })} multiline maxLength={2000} testID="own-text" />
      <View style={{ gap: S.sm }}>
        <Txt t="small" c="soft" style={{ fontWeight: '600' }}>Photo</Txt>
        {f.photo ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}><Pic uri={f.photo} size={96} /><IconBtn icon={Icons.X} label="Remove the photo" onPress={() => put({ photo: '' })} /></View>
          : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Btn icon={Icons.Image} title="Choose a photo" onPress={() => photo(false)} /><Btn icon={Icons.Camera} title="Take a photo" onPress={() => photo(true)} /></View>}
      </View>
    </Sheet>
  );
}
