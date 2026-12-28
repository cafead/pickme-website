// Arpana's signature and the cafe's two stamps. They are kept on the cafe's server only and shown to owners only.
import React, { useState } from 'react';
import { Image, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { S, R, useC } from '../../../core/theme';
import { act, Bone, Btn, Card, Sheet, Txt, Icons as I } from '../../../ui';
import { dataUrl, useFile } from '../page/files';
import { changeMark } from './files';

const ALL = [['signature', 'Signature', 'Signature'], ['stamp', 'Stamp, drawn', 'Drawn stamp'], ['stampScan', 'Stamp, real', 'Real stamp']];
// iPadOS cannot show an SVG address as a picture, so that one is drawn by a small still page.
function MarkPic({ address, name }) {
  const C = useC();
  const pic = useFile(() => dataUrl(address), address);
  const box = { width: 104, height: 78, borderRadius: R.sm, borderWidth: 1, borderColor: C.line, backgroundColor: '#FFFFFF', overflow: 'hidden' };
  if (!address) return <View style={[box, { alignItems: 'center', justifyContent: 'center', backgroundColor: C.sunk }]}><Txt t="tiny" c="faint">None yet</Txt></View>;
  if (!pic.data) return <Bone w={104} h={78} />;
  if (/^data:image\/svg/.test(pic.data) && !global.document) return <View style={box} pointerEvents="none" accessibilityLabel={name}><WebView source={{ html: `<body style="margin:0;display:grid;place-items:center;height:100vh"><img src="${pic.data}" style="max-width:90%;max-height:90%"></body>` }} originWhitelist={['about:*']} scrollEnabled={false} /></View>;
  return <Image source={{ uri: pic.data }} accessibilityLabel={name} resizeMode="contain" style={box} />;
}
export function Marks({ open, onClose, assets }) {
  const [busy, setBusy] = useState('');
  const take = (kind, from, name) => act(async () => { setBusy(kind + from); try { return await changeMark(kind, from); } finally { setBusy(''); } }, `${name} changed`);
  return (
    <Sheet open={open} onClose={onClose} title="Signature and stamp">
      <Txt c="soft">They are kept on the cafe's server and only owners can see them. A clear background is best; a photo on white paper works too, because white does not print.</Txt>
      {ALL.map(([kind, title, short]) => (
        <Card key={kind} style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
          <MarkPic address={assets[kind]} name={short} />
          <View style={{ flex: 1, gap: S.sm }}>
            <Txt t="strong">{title}</Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
              <Btn small icon={I.Image} title="From Photos" label={`${short}: choose from Photos`} busy={busy === `${kind}photos`} onPress={() => take(kind, 'photos', short)} />
              <Btn small icon={I.Folder} title="From Files" label={`${short}: choose from Files`} busy={busy === `${kind}files`} onPress={() => take(kind, 'files', short)} testID={`mark-${kind}`} />
            </View>
          </View>
        </Card>))}
      <Txt t="small" c="faint">The drawn stamp is clean and sharp; the real one is cut from a scanned letter. Each letter chooses one.</Txt>
    </Sheet>
  );
}
