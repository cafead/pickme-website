// The bill paper: every word, the logo and the printer's letters, with the paper itself beside it.
import React, { useState } from 'react';
import { View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { S } from '../../../core/theme';
import { upload } from '../../../core/api';
import { blobOf } from '../../../core/photo';
import { act, Btn, Columns, Field, Section, Seg, Stepper, Toggle, Txt, Icons as I } from '../../../ui';
import Paper, { Logo } from '../Paper';
import { billRows, paperAddress, paperPhone, testBill, THANKS } from '../rows';
import { printRows } from '../print';
import PrinterView from './PrinterView';
import { edit } from './draft';
import { settled } from '../../../core/layer';

// The server keeps the first six lines and sixty letters of each.
export const tooLong = (text) => { const l = String(text || '').split('\n').filter((v) => v.trim()); const n = l.findIndex((v) => v.trim().length > 60); return l.length > 6 ? `Only the first 6 lines are printed, these are ${l.length}.` : n >= 0 ? `Line ${n + 1} has ${l[n].trim().length} letters. Only 60 fit, shorten it or use two lines.` : ''; };
// A logo keeps its see-through background, so it is sent as a PNG.
async function chooseLogo() {
  await settled(); const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  if (r.canceled || !r.assets || !r.assets.length) return '';
  const a = r.assets[0]; const m = ImageManipulator.manipulate(a.uri);
  if (Math.max(a.width, a.height) > 1200) m.resize(a.width >= a.height ? { width: 1200 } : { height: 1200 });
  const made = await (await m.renderAsync()).saveAsync({ format: SaveFormat.PNG });
  return (await upload('/api/admin/upload', await blobOf(made), 'image/png')).url;
}
export default function PaperSetup({ s, setup, content }) {
  const [view, setView] = useState('paper');
  const put = (k) => (v) => edit(setup, k, v);
  const show = { miti: s.show.miti !== false, ad: s.show.ad === true };
  const mm = Math.round((Number(s.logoWidth) || 320) / 8);
  const rows = billRows(testBill(), s, content);
  const upLogo = () => act(async () => { const url = await chooseLogo(); if (url) edit(setup, 'logo', url); return true; });
  return (
    <Columns at={720} share={1.05}
      left={<>
        <Section title="Logo" note="Printed on every paper">
          <View style={{ alignItems: 'center', paddingVertical: S.sm }}><Logo setup={s} perMm={3.2} /></View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Btn icon={I.Image} title="Choose a logo" onPress={upLogo} />{s.logo ? <Btn kind="quiet" title="Use the cafe's round mark" onPress={() => edit(setup, 'logo', '')} /> : null}</View>
          <Txt t="small" c="faint">Black on white works best: the receipt printer knows no colours.</Txt>
          <Field label="Words under the logo" value={s.logoText || ''} onChangeText={put('logoText')} maxLength={30} hint="Leave it empty for no words" testID="set-logoText" />
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt style={{ flex: 1 }}>Logo width, mm</Txt><Stepper value={mm} min={15} max={60} label="logo width" onChange={(v) => edit(setup, 'logoWidth', v * 8)} /></View>
        </Section>
        <Section title="Words on the paper" note="An empty line is not printed">
          <Field label="Big line under the logo" value={s.name || ''} onChangeText={put('name')} maxLength={40} testID="set-name" />
          <Field label="Address" value={paperAddress(s, content)} onChangeText={put('address')} maxLength={120} testID="set-address" />
          <Field label="Phone" value={paperPhone(s, content)} onChangeText={put('phone')} maxLength={60} testID="set-phone" />
          <Field label="More lines at the top" value={s.header || ''} onChangeText={put('header')} multiline maxLength={400} hint="One on each line, for example the PAN number. Up to 6 lines of 60 letters" error={tooLong(s.header)} testID="set-header" />
          <Field label="Lines at the bottom" value={s.footer || ''} onChangeText={put('footer')} multiline maxLength={400} hint="One on each line, up to 6 lines of 60 letters" error={tooLong(s.footer)} testID="set-footer" />
        </Section>
        <Section title="Date and guest photo">
          <View>
            <Toggle title="Nepali date" value={show.miti} onChange={(v) => edit(setup, 'show', { ...show, miti: v })} />
            <Toggle title="English date" note={show.miti || show.ad ? undefined : 'With both off, the English date is printed'} value={show.ad} onChange={(v) => edit(setup, 'show', { ...show, ad: v })} />
            <Toggle title="Offer a guest photo" note="Under bills of a table, printed in black and white" value={s.guestPhoto !== false} onChange={put('guestPhoto')} last />
          </View>
          {s.guestPhoto !== false ? <Field label="Line under the photo" value={s.thanks === undefined ? THANKS : s.thanks} onChangeText={put('thanks')} maxLength={100} testID="set-thanks" /> : null}
        </Section>
        <Section title="Receipt printer" note="How the staff phones print. It does not change paper from the iPad.">
          <Seg value={s.paper === 58 ? '58' : '80'} onChange={(v) => edit(setup, 'paper', Number(v))} options={[['80', '80 mm paper'], ['58', '58 mm paper']]} />
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><Txt>Letters on a line</Txt><Txt t="small" c="faint">Fewer leaves more room at the right</Txt></View><Stepper value={Number(s.cols) || 44} min={24} max={48} label="letters on a line" onChange={put('cols')} /></View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><Txt>Empty letters at the left</Txt></View><Stepper value={Number(s.margin) || 0} min={0} max={8} label="empty letters at the left" onChange={put('margin')} /></View>
        </Section>
      </>}
      right={<>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: S.sm }}>
          <Seg small value={view} onChange={setView} options={[['paper', 'The bill'], ['letters', 'From the printer']]} />
          <Btn small icon={I.Printer} title="Print a test bill" onPress={() => act(async () => { await printRows(rows, s, { title: 'Test bill' }); return true; })} testID="test-print" />
        </View>
        {view === 'paper' ? <Paper rows={rows} setup={s} /> : <PrinterView rows={rows} setup={s} />}
        <Txt t="small" c="faint" center>A made-up bill, to see how it looks.</Txt>
      </>}
    />
  );
}
