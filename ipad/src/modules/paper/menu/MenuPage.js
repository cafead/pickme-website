// The print menu: what is on the paper at the left, the A4 page at the right. A touch on a word of the paper opens it.
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { S } from '../../../core/theme';
import { act, ask, Btn, Card, Empty, IconBtn, Load, Pill, Screen, Seg, toast, Txt, Icons as I } from '../../../ui';
import { Bench } from '../page/Bench';
import { Preview } from '../page/Preview';
import { printPaper, sharePaper } from '../page/print';
import { bigPriceChanges, discard, redo, save, undo, useDraft } from './store';
import { useSheet } from './useSheet';
import { keepPicture } from './picture';
import { keyInfo, sectionOf } from './model';
import { SectionsPanel, SectionPanel, LinePanel } from './Sections';
import { TextPanel } from './TextPanel';
import More from '../../menu/More';
import { KindsPanel, KindPanel, PagePanel } from './LookPanels';

const TABS = [['sections', 'Sections'], ['kinds', 'Text'], ['page', 'Page']];
const PANELS = { sections: SectionsPanel, kinds: KindsPanel, page: PagePanel, section: SectionPanel, line: LinePanel, text: TextPanel, kind: KindPanel };
// A panel whose section, line or text is gone (deleted, or undone) is left out.
const there = (d, at) => (at.p === 'section' ? sectionOf(d, at.id) : at.p === 'line' ? (sectionOf(d, at.id) || { rows: [] }).rows.some((r) => r.id === at.row) : at.p === 'text' ? keyInfo(d, at.key) : true);

export default function MenuPage({ push, back }) {
  const { live, d, dirty, canUndo, canRedo } = useDraft();
  const sheet = useSheet(d);
  const [stack, setStack] = useState([{ p: 'sections' }]);
  const [fit, setFit] = useState(null);
  const [saving, setSaving] = useState(false); const running = useRef(false);
  const [noPicture, setNoPicture] = useState(false); // saved, but its picture is not in Saved menus yet
  const camera = useRef(null); const scroll = useRef(null);
  const [shoot, setShoot] = useState(null); // the full-size page that is turned into the picture
  const open = (at) => setStack((s) => [...s, at]);
  const goBack = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
  const way = d ? stack.filter((at) => there(d, at)) : stack;
  const at = way[way.length - 1] || { p: 'sections' };
  useEffect(() => { if (scroll.current) scroll.current.scrollTo({ y: 0, animated: false }); }, [stack.length, at.p]);

  const tap = (key) => {
    if (key === 'logo') return setStack([{ p: 'page' }]);
    const i = keyInfo(d, key);
    return i && setStack(i.sec ? [{ p: 'sections' }, { p: 'section', id: i.sec.id }, { p: 'text', key }] : [{ p: 'page' }, { p: 'text', key }]);
  };
  // Saving keeps the content first; the picture for the print shop follows and may fail without harm.
  const doSave = async () => {
    if (running.current) return; // a second tap in the same moment would keep two pictures
    running.current = true; setSaving(true);
    try {
      const big = dirty ? bigPriceChanges() : [];
      if (big.length && !await ask(big.length === 1 ? 'A website price changes a lot' : `${big.length} website prices change a lot`, `${big.slice(0, 6).join('\n')}${big.length > 6 ? `\nand ${big.length - 6} more` : ''}\n\n${big.some((x) => x.endsWith('no price')) ? 'Without a price it cannot be ordered on the website, in the app or in Billing.' : 'The website, the app and Billing get these prices too.'}`, 'Save them', { no: 'Check again' })) return;
      try { await save(); } catch (e) {
        if (e.code !== 'newer') throw e;
        if (!await ask('The paper menu was changed on another device', 'Save yours over it? The other changes to the paper menu are then gone. Website prices changed elsewhere stay.', 'Save mine', { no: 'Not now' })) return;
        await save(true);
      }
      setNoPicture(true); toast('Saved. Making the picture for Saved menus.');
      setShoot({ parts: sheet.parts, body: sheet.body, paper: sheet.paper });
      await new Promise((ok) => { setTimeout(ok, 60); });
      try { await keepPicture(camera.current, sheet.paper); setNoPicture(false); toast('The picture is in Saved menus'); } catch (e) { toast('The menu is saved, but its picture could not be made. Press Make the picture to try once more.', 'bad'); }
    } catch (e) { toast(e.message, 'bad'); } finally { running.current = false; setShoot(null); setSaving(false); }
  };
  const throwAway = async () => { if (await ask('Throw away the changes that are not saved?', 'The paper menu goes back to the last saved one.', 'Throw them away', { no: 'Keep them' })) { discard(); setStack([{ p: 'sections' }]); } };
  const Panel = PANELS[at.p];
  const has = d && d.printMenu && d.printMenu.styles;
  const actions = (
    <>
      <IconBtn icon={I.Undo2} label="Undo" disabled={!canUndo} onPress={undo} testID="menu-undo" /><IconBtn icon={I.Redo2} label="Do it again" disabled={!canRedo} onPress={redo} />
      <More testID="menu-more" items={[sheet.ready && ['Print', I.Printer, () => act(() => printPaper(sheet.html())), 'menu-print'], sheet.ready && ['Share as a PDF', I.Share, () => act(() => sharePaper(sheet.html(), 'Pick Me Cafe menu')), 'menu-share'], ['Saved menus', I.Archive, () => push('saved'), 'menu-saved', 'A picture of each saved menu, for the print shop']]} />
      <Btn kind="main" icon={I.Save} title={!dirty && noPicture ? 'Make the picture' : 'Save'} label={!dirty && noPicture ? 'Make the picture for Saved menus' : 'Save the menu'} busy={saving} disabled={!dirty && !saving && !noPicture} onPress={doSave} testID="menu-save" />
    </>);
  return (
    <Screen title="Print menu" note={!has ? undefined : dirty ? 'Not saved yet' : 'All changes are saved'} back={back} live={live} scroll={false} wide actions={actions}>
      <Load of={live} rows={8}>
        {() => (!d ? null : !has ? <Empty icon={I.FileText} title="No paper menu yet" text="Restart the website once, then it is made from the website menu." /> : (
          <Bench scrollRef={scroll}
            paper={sheet.error && !sheet.parts ? <Empty icon={I.WifiOff} title="The page cannot be shown now" text={sheet.error} action="Try again" onAction={sheet.again} /> : <Preview parts={sheet.parts} body={sheet.body} pick={at.p === 'text' ? at.key : ''} onTap={tap} onFit={setFit} style={{ flex: 1 }} />}
            under={fit ? <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: S.sm }}>{fit.fit < 0.999 ? <Pill tone="warn" text={`Shrunk to ${Math.round(fit.fit * 100)}% to fit one A4 page`} /> : <Pill tone="ok" text={fit.spare >= 1 ? `Fits one A4 page, ${Math.floor(fit.spare)} mm free` : 'Fits one A4 page'} />}<Txt t="small" c="faint">Touch a word to change it</Txt></View> : null}>
            {way.length === 1 ? <Seg options={TABS} value={at.p} onChange={(p) => setStack([{ p }])} /> : null}
            <Panel d={d} at={at} open={open} back={goBack} />
            {way.length === 1 && dirty ? <Card style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.md }}><Txt t="small" c="soft" style={{ flex: 1, minWidth: 180 }}>Your changes stay on this iPad until you save them. Names and prices reach the website when you save.</Txt><Btn small kind="bad" title="Throw away the changes" onPress={throwAway} /></Card> : null}
          </Bench>))}
      </Load>
      {shoot ? <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: 0, top: 0, width: 794, height: 1123, opacity: 0.01, zIndex: -1 }}><Preview ref={camera} still parts={shoot.parts} body={shoot.body} style={{ flex: 1 }} /></View> : null}
    </Screen>
  );
}
