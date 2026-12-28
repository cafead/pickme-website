// Putting a backup back from a file. Two questions, because the website changes for every visitor at once.
import React, { useState } from 'react';
import { View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File, UploadTask } from 'expo-file-system';
import { S } from '../../core/theme';
import { BASE, authHeader, request } from '../../core/api';
import { refresh } from '../../core/live';
import { CONTENT } from '../../core/content';
import { plural } from '../../core/format';
import { act, ask, Btn, Icons as I, Row, Screen, Section, Txt } from '../../ui';
import { HISTORY, LOG, size, stamp } from './data';
import { MakeSheet } from './Backups';
import { settled } from '../../core/layer';

const PATH = '/api/admin/restore';
// Straight from the file, piece by piece: with photos it can be hundreds of MB, too much for the iPad's memory.
async function send(file, onPart) {
  if (file.file) return request(PATH, { method: 'POST', raw: file.file, type: 'application/zip', timeout: 20 * 60e3 }); // in a browser
  const lost = (offline) => Object.assign(new Error('No answer from the cafe.'), { offline });
  const r = await new UploadTask(new File(file.uri), BASE + PATH, { httpMethod: 'POST', headers: { ...authHeader(), 'Content-Type': 'application/zip' }, onProgress: (p) => onPart(p.bytesSent / Math.max(1, p.totalBytes)) }).uploadAsync().catch(() => { throw lost(true); });
  let j = null; try { j = JSON.parse(r.body); } catch (e) { /* not the cafe's own answer */ }
  if (r.status >= 200 && r.status < 300 && j) return j;
  throw j && j.error ? new Error(j.error) : lost(true);
}
export default function Restore({ push, back }) {
  const [file, setFile] = useState(null); const [make, setMake] = useState(false); const [busy, setBusy] = useState(false); const [fault, setFault] = useState(''); const [done, setDone] = useState(null); const [part, setPart] = useState(0);
  const choose = () => act(async () => {
    await settled(); const r = await DocumentPicker.getDocumentAsync({ type: ['application/zip', 'application/x-zip-compressed', 'public.zip-archive'], copyToCacheDirectory: true });
    if (r.canceled) return;
    setFault(''); setDone(null); setFile(r.assets[0]);
  });
  const go = async () => {
    if (!await ask('Is this the right file?', `${file.name}${file.size ? `, ${size(file.size)}` : ''}`, 'Yes, this one', { bad: false, no: 'Choose another' })) return;
    if (!await ask('Replace the website with this backup?', 'The menu, prices, texts and photos that visitors see become those of the file, at once.', 'Replace the website', { no: 'Stop' })) return;
    setBusy(true); setFault(''); setPart(0);
    try {
      const r = await send(file, (p) => setPart(Math.floor(p * 20) * 5)); // told in steps of 5%
      setDone(r); setFile(null);
      refresh(CONTENT, HISTORY, LOG);
    } catch (e) { setFault(e.offline ? 'The file did not arrive. Check the internet and try again. If it stops again, look at the website first: it may have arrived after all.' : e.message); } finally { setBusy(false); }
  };
  return (
    <Screen title="Put a backup back" back={back} testID="restore">
      {done ? <Done d={done} push={push} /> : null}
      <Section title="The file" note="A backup file that was made here or in the website's admin (.zip)">
        {file ? <Row icon={I.Archive} title={file.name} sub={file.size ? size(file.size) : ''} last right={<Btn small title="Choose another" onPress={choose} disabled={busy} />} /> : <Btn kind="main" icon={I.Folder} title="Choose the file" onPress={choose} style={{ alignSelf: 'flex-start' }} testID="choose-file" />}
        {fault ? <Txt t="small" c="bad" accessibilityLiveRegion="polite">{fault}</Txt> : null}
        {file ? <Btn kind="main" icon={I.Undo2} title={busy ? (part > 0 && part < 100 ? `${part}% sent. Keep the app open.` : 'Putting it back. Keep the app open.') : 'Put this backup back'} busy={busy} onPress={go} style={{ alignSelf: 'flex-start' }} testID="restore-go" /> : null}
      </Section>
      <Section title="What happens" gap={S.xs}>
        <Row icon={I.Globe} title="The website becomes the one in the file" sub="What it is now stays under Website versions, so you can come back" lines={3} />
        <Row icon={I.Receipt} title="Orders, bookings and customers are only added" sub="Nothing that came in since then is deleted or changed" lines={3} />
        <Row icon={I.Key} title="Logins and passwords stay as they are" sub="They are never in a backup. Customers from the file choose a new password once." lines={3} last />
      </Section>
      <Section title="To be safe">
        <Txt t="body" c="soft">Make a backup of today first. Then you have both.</Txt>
        <Btn icon={I.Archive} title="Make a backup file" onPress={() => setMake(true)} style={{ alignSelf: 'flex-start' }} />
      </Section>
      <MakeSheet open={make} onClose={() => setMake(false)} />
    </Screen>
  );
}
function Done({ d, push }) {
  const n = [['photos', 'photo'], ['orders', 'order'], ['bookings', 'booking'], ['reviews', 'review'], ['messages', 'message']].filter(([k]) => d[k]).map(([k, one]) => plural(d[k], one));
  return (
    <Section title="The backup is back" testID="restored">
      <Txt t="body" c="soft">{d.createdAt ? `It was made ${stamp(d.createdAt)}. ` : ''}{d.website ? 'The website now shows it. ' : ''}{n.length ? `Added: ${n.join(', ')}.` : 'Nothing was missing, so nothing had to be added.'}</Txt>
      <View style={{ flexDirection: 'row' }}><Btn icon={I.History} title="See the website versions" onPress={() => push('versions')} /></View>
    </Section>
  );
}
