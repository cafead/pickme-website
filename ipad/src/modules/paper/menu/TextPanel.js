// One text of the paper: its words, and its own size, font and colour. A touch on the paper opens it.
import React from 'react';
import { View } from 'react-native';
import { S } from '../../../core/theme';
import { Btn, Card, Field, Txt } from '../../../ui';
import { Choose, Colour, Nudge, PanelTop } from '../page/controls';
import { edit } from './store';
import { FONTS, WEIGHTS, itemOf, keyInfo, look, priceText, roleName, rowName, sectionTitle, setLook, setPrice } from './model';

export function wordsOf(d, key) {
  const i = keyInfo(d, key);
  if (!i) return '';
  if (key === 'note') return d.printMenu.note.text || '';
  if (i.row) return i.role === 'item' ? rowName(d, i.row) : priceText(d, i.row, i.sec, i.col);
  return i.role === 'label' ? i.sec.cols[i.col].label || '' : key.endsWith(':title') ? i.sec.title : i.sec.sub || '';
}
// Writes words where they belong: a linked name or price is the website's own, so it changes there too.
export function setWords(d, key, v) {
  const i = keyInfo(d, key);
  if (!i) return;
  if (key === 'note') { d.printMenu.note.text = v; return; }
  if (i.row) {
    if (i.role === 'price') setPrice(d, i.row, i.sec, i.col, v);
    else if (!i.row.item || i.row.name) i.row.name = v;
    else { const it = itemOf(d, i.row); if (it) it.name = v; }
  } else if (i.role === 'label') i.sec.cols[i.col].label = v;
  else if (key.endsWith(':title')) i.sec.title = v;
  else i.sec.sub = v;
}
export function TextPanel({ d, at: { key }, back, open }) {
  const i = keyInfo(d, key);
  const P = d.printMenu;
  const l = look(P, i.role, key), base = P.styles[i.role], own = P.over[key] || {};
  const put = (prop, v) => edit((x) => setLook(x.printMenu, i.role, key, prop, v), `${prop}:${key}`);
  const web = i.row && i.row.item && !(i.role === 'item' && i.row.name);
  const same = `Like the others (${base.font})`;
  return (
    <>
      <PanelTop title={i.name} note={i.sec ? `In ${sectionTitle(i.sec)}` : undefined} onBack={back} right={i.sec ? <Btn kind="quiet" small title="Whole section" onPress={() => open({ p: 'section', id: i.sec.id })} /> : null} />
      <Card style={{ gap: S.md }}>
        <Field label={i.role === 'price' ? 'Price in rupees' : 'Words'} value={wordsOf(d, key)} onChangeText={(v) => edit((x) => setWords(x, key, v), `w:${key}`)} keyboardType={i.role === 'price' && web ? 'number-pad' : 'default'} multiline={key === 'note'} hint={web ? 'This is the website menu too: it changes there when you save.' : undefined} testID="text-words" />
        {i.row ? <Btn kind="quiet" title="More about this line" onPress={() => open({ p: 'line', id: i.sec.id, row: i.row.id })} style={{ alignSelf: 'flex-start' }} /> : null}
      </Card>
      <Card>
        <Txt t="head" accessibilityRole="header">How it looks</Txt>
        <Nudge label="Size" value={l.size} unit="pt" min={2} max={120} onChange={(v) => put('size', v)} />
        <Choose label="Font" value={own.font || ''} options={[['', same], ...FONTS.map((f) => [f, f])]} onChange={(v) => put('font', v)} />
        <Choose label="Thickness" value={own.weight || ''} options={[['', 'Like the others'], ...WEIGHTS]} onChange={(v) => put('weight', v)} />
        <Colour label="Colour" value={l.color} onChange={(v) => put('color', v)} />
        <Choose label="Slanted" value={own.italic === undefined ? '' : own.italic} options={[['', 'Like the others'], [true, 'Yes'], [false, 'No']]} onChange={(v) => put('italic', v)} />
        <Choose label="Capital letters" value={own.upper === undefined ? '' : own.upper} options={[['', 'Like the others'], [true, 'All capitals'], [false, 'As typed']]} onChange={(v) => put('upper', v)} />
        <Nudge label="Space between letters" value={l.spacing || 0} step={1} min={-20} max={80} onChange={(v) => put('spacing', v)} last />
      </Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <Btn title="Put its look back to normal" disabled={!Object.keys(own).length} onPress={() => edit((x) => { delete x.printMenu.over[key]; })} />
        <Btn kind="quiet" title={`Change all ${roleName(i.role).toLowerCase()}`} onPress={() => open({ p: 'kind', role: i.role })} />
      </View>
      <Txt t="small" c="faint">Only this one text changes here. The others of its kind stay as they are.</Txt>
    </>
  );
}
