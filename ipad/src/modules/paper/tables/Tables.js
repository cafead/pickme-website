// QR codes for the tables: a guest scans one, sees the menu and orders with the table number filled in.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { S, R } from '../../../core/theme';
import { BASE } from '../../../core/api';
import { useContent } from '../../../core/content';
import { plural } from '../../../core/format';
import { useNav } from '../../../nav/context';
import { act, Bone, Btn, Card, Columns, Empty, Field, Grid, IconBtn, Load, Screen, Section, Seg, Stepper, Txt, Icons as I } from '../../../ui';
import { printPaper, sharePaper } from '../page/print';
import { useFile } from '../page/files';
import { SIZES, cardPage, cardsOf, qrOf } from './sheet';

const KEEP = 'paper:tables'; // how many and which size she chose last
export function Qr({ link, size = 150 }) {
  const pic = useFile(() => qrOf(link), link);
  return <View style={{ width: size, height: size, backgroundColor: '#FFFFFF', borderRadius: R.sm, alignItems: 'center', justifyContent: 'center' }}>{pic.data && pic.fresh ? <SvgXml xml={pic.data} width={size - 12} height={size - 12} /> : pic.error ? <Txt t="tiny" center style={{ color: '#6F6458' }}>No code without internet</Txt> : <Bone w={size} h={size} />}</View>;
}
export default function Tables({ back }) {
  const live = useContent();
  const { go } = useNav();
  const [set, setSet] = useState({ n: 0, size: '9' });
  const [base, setBase] = useState(BASE);
  const [busy, setBusy] = useState('');
  useEffect(() => { AsyncStorage.getItem(KEEP).then((t) => t && setSet((s) => ({ ...s, ...JSON.parse(t) }))).catch(() => {}); }, []);
  const put = (x) => setSet((s) => { const next = { ...s, ...x }; AsyncStorage.setItem(KEEP, JSON.stringify(next)).catch(() => {}); return next; });
  const good = /^https?:\/\/[^\s/]+\.?[^\s]*$/i.test(base.trim());
  const run = (id, how, cards, size) => act(async () => { setBusy(id); try { await how(await cardPage(cards, size), cards.length === 1 ? cards[0].title.replace('?', '') : 'Table QR codes'); } finally { setBusy(''); } });
  const content = live.data;
  const google = content && content.reviews && content.reviews.googleLink;
  const n = Math.min(60, set.n || (content && Number(content.tables)) || 5);
  const cards = content && good ? cardsOf(base, n, google) : [];
  const pages = Math.ceil(cards.length / Number(set.size));
  return (
    <Screen title="Table QR codes" note="Guests scan one, see the menu and order without paying first. The order arrives with the table number." back={back} live={live} actions={<><IconBtn icon={I.Share} label="Share all as a PDF" disabled={!cards.length || Boolean(busy)} onPress={() => run('share', sharePaper, cards, set.size)} testID="qr-share" /><Btn kind="main" small icon={I.Printer} title="Print all" busy={busy === 'print'} disabled={!cards.length || Boolean(busy)} onPress={() => run('print', printPaper, cards, set.size)} testID="qr-print" /></>}>
      <Load of={live} rows={5}>
        {() => (
          <Columns share={2} left={(
            <Grid min={190}>
              {good ? null : <Empty icon={I.QrCode} title="No codes to show" text="The website address is not complete, so the codes would lead nowhere." action="Use the usual address" onAction={() => setBase(BASE)} />}
              {cards.map((c) => (
                <Card key={c.id} pad={S.md} style={{ alignItems: 'center', gap: S.sm }} testID={`qr-${c.id}`}>
                  <Qr link={c.link} />
                  <Txt t="head" center>{c.title}</Txt><Txt t="small" c="soft" center>{c.text}</Txt>
                  <View style={{ flexDirection: 'row' }}><IconBtn icon={I.Printer} label={`Print ${c.title}`} disabled={Boolean(busy)} onPress={() => run(c.id, printPaper, [c], '1')} testID={`qr-print-${c.id}`} /><IconBtn icon={I.Share} label={`Share ${c.title}`} disabled={Boolean(busy)} onPress={() => run(c.id, sharePaper, [c], '1')} /></View>
                </Card>))}
            </Grid>)}
            right={(
              <>
                <Section title="How to print" gap={S.md}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt style={{ flex: 1 }}>Tables</Txt><Stepper label="tables" value={n} min={1} max={60} onChange={(v) => put({ n: v })} /></View>
                  <View style={{ gap: S.xs }}><Txt t="small" c="soft">Cards on one page</Txt><Seg options={SIZES} value={set.size} onChange={(size) => put({ size })} /></View>
                  {cards.length ? <Txt t="small" c="soft">{plural(pages, 'A4 page')} with lines to cut along. The printer beside one card prints it large on its own page.</Txt> : null}
                </Section>
                <Section title="Website address" gap={S.sm}>
                  <Field accessibilityLabel="Website address" value={base} onChangeText={setBase} autoCapitalize="none" autoCorrect={false} keyboardType="url" error={good ? '' : 'Write the whole address, starting with https://'} hint="Change it only if the website moves." testID="qr-base" />
                </Section>
                {google ? null : <Card style={{ gap: S.sm }}><Txt t="strong">A card for Google reviews</Txt><Txt t="small" c="soft">Add your Google review link to the website's Reviews section, and a "Scan to review us on Google" card is printed too.</Txt><Btn small title="Open the website part" onPress={() => go('site', 'main', { panel: 'reviews', stamp: Date.now() })} style={{ alignSelf: 'flex-start' }} /></Card>}
              </>)} />)}
      </Load>
    </Screen>
  );
}
