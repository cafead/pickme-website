// The front page: three doors, each with a look at its paper, and the newest letters.
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { S, R, useC } from '../../core/theme';
import { BASE } from '../../core/api';
import { useLive } from '../../core/live';
import { useContent } from '../../core/content';
import { useNav } from '../../nav/context';
import { act, Bone, Btn, Card, Dim, Empty, Grid, Load, Row, Screen, Section, Txt, Icons as I } from '../../ui';
import { Preview, RATIO } from './page/Preview';
import { clone, sync } from './menu/model';
import { useSheet } from './menu/useSheet';
import { useLetterPage } from './letters/letterHtml';
import { FIRST, LIST, OPTS, pathOf } from './letters/model';
import { newLetter } from './letters/Actions';
import { subOf, titleOf } from './letters/Letters';
import { linkOf } from './tables/sheet';
import { Qr } from './tables/Tables';

export default function Paper({ push }) {
  const slim = useNav().width < 620;
  const live = useLive(LIST(), 60);
  const web = useContent();
  const [busy, setBusy] = useState(false);
  const letters = (live.data && live.data.letters) || [];
  const write = () => act(async () => { setBusy(true); try { const l = await newLetter(); if (l) open(l); } finally { setBusy(false); } });
  const open = (l) => push('letter', { id: l.id });
  return (
    <Screen title="Print menu and letters" note="Paper for the cafe, printed from here or shared as a PDF" live={[live, web]} actions={<Btn kind="main" icon={I.Plus} title="Write a letter" busy={busy} onPress={write} testID="write" />}>
      {slim ? (
        <Section gap={0}>
          <Row icon={I.Utensils} title="Print menu" sub="The A4 paper menu" onPress={() => push('menu')} testID="door-menu" />
          <Row icon={I.Mail} title="Letters" sub="On the Pick Me letterhead, and signed scans" onPress={() => push('letters')} testID="door-letters" />
          <Row last icon={I.QrCode} title="Table QR codes" sub="One for each table" onPress={() => push('tables')} testID="door-tables" />
        </Section>
      ) : <Grid min={136}>
        <Door title="Print menu" text="The A4 paper menu, with the website's items and prices" onPress={() => push('menu')} testID="door-menu"><MenuLook web={web} /></Door>
        <Door title="Letters" text="Letters on the Pick Me letterhead, and signed scans" onPress={() => push('letters')} testID="door-letters"><LetterLook live={live} /></Door>
        <Door title="Table QR codes" text="One for each table, so guests can order from their seat" onPress={() => push('tables')} testID="door-tables"><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Dim><Qr link={linkOf(BASE, 1)} size={112} /></Dim></View></Door>
      </Grid>}
      <Section title="Newest letters" action={letters.length > 5 ? 'All letters' : undefined} onAction={() => push('letters')} gap={0}>
        <Load of={live} rows={3}>
          {() => (letters.length ? letters.slice(0, 5).map((l, i, a) => <Row key={l.id} icon={l.kind === 'scan' ? I.ScanLine : I.FileText} tone={l.kind === 'scan' ? 'blue' : undefined} title={titleOf(l)} sub={subOf(l)} last={i === a.length - 1} onPress={() => open(l)} testID={`recent-${i}`} />)
            : <Empty icon={I.Mail} title="No letters yet" text="Write one on the Pick Me letterhead, or add a scan of a signed one." />)}
        </Load>
      </Section>
    </Screen>
  );
}
function Door({ title, text, onPress, children, testID }) {
  const C = useC();
  return (
    <Card pad={0} onPress={onPress} label={`${title}. ${text}`} testID={testID} style={{ overflow: 'hidden' }}>
      <View style={{ height: 210, backgroundColor: C.sunk, borderTopLeftRadius: R.lg, borderTopRightRadius: R.lg, overflow: 'hidden' }}>{children}</View>
      <View style={{ padding: S.lg, gap: S.xxs }}><View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt t="head" style={{ flex: 1 }}>{title}</Txt><I.ChevronRight size={18} color={C.faint} /></View><Txt t="small" c="soft">{text}</Txt></View>
    </Card>
  );
}
// The top of a page, looking out of its door.
function Peek({ page }) {
  const C = useC();
  const [w, setW] = useState(0);
  return (
    <View style={{ flex: 1, paddingHorizontal: S.xl, paddingTop: S.lg }} pointerEvents="none"><View onLayout={(e) => setW(e.nativeEvent.layout.width)}><Dim style={{ height: w * RATIO, borderRadius: R.xs }}>{page.error && !page.parts ? <View style={{ alignItems: 'center', paddingTop: S.xxl }}><I.FileText size={36} color={C.faint} strokeWidth={1.5} /></View> : w ? <Preview still parts={page.parts} body={page.body} style={{ flex: 1 }} /> : <Bone h="100%" r={0} />}</Dim></View></View>
  );
}
function MenuLook({ web }) {
  const c = web.data;
  const d = useMemo(() => (c && c.printMenu && c.printMenu.styles ? sync(clone({ menu: c.menu, printMenu: c.printMenu })) : null), [c]);
  return <Peek page={useSheet(d)} />;
}
function LetterLook({ live }) {
  const last = live.data && live.data.letters.find((l) => l.kind === 'written');
  const full = useLive(last ? pathOf(last.id) : null, 0);
  const first = useMemo(() => ({ ref: '', doc: FIRST, opts: { ...OPTS, sig: false, stamp: false } }), []);
  return <Peek page={useLetterPage(last ? full.data : live.data ? first : null, live.data ? live.data.assets : null)} />;
}
