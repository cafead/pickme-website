// All letters. With room beside the list the chosen one shows at the right; otherwise it opens on its own page.
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Stamp from 'lucide-react-native/icons/stamp';
import { S, R, useC } from '../../../core/theme';
import { useLive, useOffline } from '../../../core/live';
import { ago, plural } from '../../../core/format';
import { useNav } from '../../../nav/context';
import { act, Btn, Card, Dim, Empty, IconBtn, Load, Press, Row, Screen, SearchBox, Section, Txt, Icons as I } from '../../../ui';
import { Preview, RATIO } from '../page/Preview';
import { printPaper, sharePaper } from '../page/print';
import { FIRST, LIST, pathOf } from './model';
import { useLetterPage } from './letterHtml';
import { sendKept } from './useLetter';
import { ScanView, printScan, shareScan } from './ScanView';
import { AddScan, copyLetter, deleteLetter, heldBack, newLetter, restoreLetter } from './Actions';
import { Marks } from './Marks';

// The words a new letter starts with are not a subject yet.
export const titleOf = (l) => (l.subject && l.subject !== FIRST.subject ? l.subject : (l.scan && l.scan.name) || (l.kind === 'written' ? 'New letter' : 'No subject'));
// "2083/09/13 (28 December 2026)" is long for a list: the English date is enough beside the Nepali number.
const shortDate = (t) => { const m = /\(([^)]+)\)\s*$/.exec(t || ''); return (m ? m[1] : String(t || '')).slice(0, 30); };
export const subOf = (l) => [l.ref || 'No number', shortDate(l.date)].filter(Boolean).join(', ');

export default function Letters({ push, back, params }) {
  const C = useC();
  const beside = useNav().width >= 820;
  const live = useLive(LIST(), 60);
  const off = useOffline();
  const [q, setQ] = useState('');
  const [id, setId] = useState(params.id || '');
  const [sheet, setSheet] = useState('');
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => { if (!off) sendKept(); }, [off]);
  const all = (live.data && live.data.letters) || [];
  const words = q.trim().toLowerCase();
  const list = useMemo(() => all.filter((l) => !words || `${l.ref} ${l.subject} ${l.to} ${l.date} ${l.scan ? l.scan.name : ''}`.toLowerCase().includes(words)), [all, words]);
  const now = all.find((l) => l.id === id) || list[0];
  const open = (l) => push('letter', { id: l.id });
  const write = () => act(async () => { setBusy(true); try { const l = await newLetter(); if (l) open(l); } finally { setBusy(false); } });
  const actions = (
    <>
      <IconBtn icon={Stamp} label="Signature and stamp" onPress={() => setSheet('marks')} testID="open-marks" />
      <Btn icon={I.ScanLine} title="Add a scan" onPress={() => setSheet('scan')} testID="add-scan" />
      <Btn kind="main" icon={I.Plus} title="Write a letter" busy={busy} onPress={write} testID="new-letter" />
    </>);
  const row = (l, i) => {
    const on = beside && now && l.id === now.id;
    return (
      <Press key={l.id} still onPress={() => (beside ? setId(l.id) : open(l))} label={`${titleOf(l)}, ${subOf(l)}`} state={{ selected: on }} testID={`letter-${i}`}
        style={[{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 60, paddingVertical: S.sm, paddingHorizontal: S.sm, marginHorizontal: -S.sm }, on && { backgroundColor: C.goldSoft, borderRadius: R.md }, !on && i < list.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line }]}>
        {l.kind === 'scan' ? <I.ScanLine size={20} color={C.blue} strokeWidth={1.9} accessibilityLabel="Scanned" /> : <I.FileText size={20} color={C.goldText} strokeWidth={1.9} accessibilityLabel="Written" />}
        <View style={{ flex: 1 }}><Txt t="strong" numberOfLines={2}>{titleOf(l)}</Txt><Txt t="small" c="soft" numberOfLines={2}>{subOf(l)}</Txt></View>
        {beside ? null : <I.ChevronRight size={18} color={C.faint} />}
      </Press>);
  };
  const deleted = (live.data && live.data.deleted) || [];
  const left = (
    <View style={{ gap: S.lg }}>
      {all.length > 5 || q ? <SearchBox value={q} onChange={setQ} placeholder="Search number, subject or name" /> : null}
      <Section title={words ? plural(list.length, 'letter') : `Letters (${all.length})`} gap={0}>
        {list.length ? list.map(row) : words ? <Empty icon={I.Search} title="No letter has these words" text="Try the number, the subject or the company." action="Clear the search" onAction={() => setQ('')} />
          : <Empty quiet icon={I.Mail} title="No letters yet" text="Write one on the Pick Me letterhead, or add a scan of a signed one." action="Write the first letter" onAction={write} />}
      </Section>
      {deleted.length ? (
        <Card>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: gone }} onPress={() => setGone(!gone)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }} testID="deleted"><Txt t="strong" style={{ flex: 1 }}>Deleted letters ({deleted.length})</Txt>{gone ? <I.ChevronUp size={18} color={C.faint} /> : <I.ChevronDown size={18} color={C.faint} />}</Pressable>
          {gone ? <><Txt t="small" c="faint">Kept for 30 days, then gone for good.</Txt>{deleted.map((l, i) => <Row key={l.id} title={titleOf(l)} sub={`${l.ref || 'No number'}, deleted ${ago(l.deletedAt)}`} last={i === deleted.length - 1} right={<Btn small title="Bring back" label={`Bring back ${titleOf(l)}`} onPress={() => act(() => restoreLetter(l), 'The letter is back')} testID={`restore-${i}`} />} />)}</> : null}
        </Card>) : null}
    </View>);
  return (
    <Screen title="Letters" note={live.data ? `Next number: ${live.data.nextRef}` : undefined} back={back} live={live} wide actions={actions}>
      <Load of={live} rows={6}>
        {() => (beside && now ? <View style={{ flexDirection: 'row', gap: S.xl, alignItems: 'flex-start' }}><View style={{ flex: 1, minWidth: 0 }}>{left}</View><View style={{ flex: 1.25, minWidth: 0 }}><Beside key={now.id} l={now} assets={live.data.assets} open={open} onGone={() => setId('')} onScan={() => setSheet('signed')} onNew={(l) => { setId(l.id); open(l); }} /></View></View> : left)}
      </Load>
      <AddScan open={sheet === 'scan' || sheet === 'signed'} letter={sheet === 'signed' ? now : null} onClose={() => setSheet('')} onDone={(l) => { setId(l.id); if (!beside || sheet === 'scan') open(l); }} />
      <Marks open={sheet === 'marks'} onClose={() => setSheet('')} assets={(live.data && live.data.assets) || {}} />
    </Screen>
  );
}
function Beside({ l, assets, open, onGone, onScan, onNew }) {
  const [w, setW] = useState(0);
  const [fit, setFit] = useState(null);
  const written = l.kind === 'written';
  const full = useLive(written ? pathOf(l.id) : null, 0);
  const page = useLetterPage(full.data, written ? assets : null);
  const wait = written && !page.ready;
  const out = (run) => act(async () => { if (!await heldBack(full.data, fit)) await run(page.html(), page.name); });
  return (
    <View style={{ gap: S.md }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.sm }}>
        <Btn small icon={I.Pencil} title={written ? 'Change the letter' : 'Open the scan'} onPress={() => open(l)} testID="open-letter" />
        <IconBtn icon={I.Printer} label="Print this letter" disabled={wait} onPress={() => (written ? out(printPaper) : act(() => printScan(l)))} testID="beside-print" />
        <IconBtn icon={I.Share} label="Share this letter as a PDF" disabled={wait} onPress={() => (written ? out(sharePaper) : act(() => shareScan(l)))} />
        {written ? <><IconBtn icon={I.Copy} label="Make a copy with a new number" onPress={() => act(async () => { const c = await copyLetter(l); if (c) onNew(c); })} testID="copy-letter" /><IconBtn icon={I.ScanLine} label="Add the signed copy" onPress={onScan} /></> : null}
        <View style={{ flex: 1 }} />
        <IconBtn icon={I.Trash2} label="Delete this letter" onPress={() => act(async () => { if (await deleteLetter(l)) onGone(); })} testID="delete-letter" />
      </View>
      <Dim style={{ height: w * RATIO || 400 }}>
        {!written ? <ScanView l={l} /> : page.error || (full.error && !full.data) ? <Empty icon={I.FileText} title="The letter cannot be shown now" text={page.error || full.error} action="Try again" onAction={() => { page.again(); full.reload(); }} /> : <Preview parts={page.parts} body={page.body} onFit={setFit} still style={{ flex: 1 }} />}
      </Dim>
    </View>
  );
}
