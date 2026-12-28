// Starting a bill: photograph it (every page), take photos or a PDF that are on the iPad, or write it by hand.
import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { R, S, useC } from '../../core/theme';
import { post, upload } from '../../core/api';
import { blobOf, choosePhoto } from '../../core/photo';
import { newId } from '../../core/format';
import { Notice, ask, Btn, Card, Press, Sheet, toast, Txt, Icons as I } from '../../ui';
import { P, billPath, refreshAll } from './data';
import { Thumb } from './Viewer';

const MAX = 8;
function Way({ icon: Icon, title, text, onPress, testID }) {
  const C = useC();
  return <Press still onPress={onPress} label={`${title}. ${text}`} testID={testID} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 64 }}><View style={{ width: 44, height: 44, borderRadius: R.md, backgroundColor: C.goldSoft, alignItems: 'center', justifyContent: 'center' }}><Icon size={22} color={C.goldText} strokeWidth={1.8} /></View><View style={{ flex: 1 }}><Txt t="strong">{title}</Txt><Txt t="small" c="soft">{text}</Txt></View><I.ChevronRight size={18} color={C.faint} /></Press>;
}

// claude: { on, usedUp }. onOpen(id) opens the new bill.
export default function AddBill({ open, onClose, claude, onOpen }) {
  const [pages, setPages] = useState([]);
  const [busy, setBusy] = useState('');
  const id = useRef(''); // the same bill when a page did not go through and she tries again
  const reads = claude ? claude.on && !claude.usedUp : true;
  const end = () => { setPages([]); setBusy(''); id.current = ''; onClose(); };
  const close = async () => { if (busy) return; if (pages.length && !(await ask('Leave these photos?', 'The bill has not been added yet.', 'Leave them', { no: 'Go on' }))) return; end(); };
  const add = (list) => setPages((old) => { const all = [...old, ...list.map((p) => ({ ...p, key: newId('p') }))]; if (all.length > MAX) toast(`A bill can have ${MAX} pages. The rest were left out.`, 'bad'); return all.slice(0, MAX); });
  const pick = async (how) => {
    try {
      if (how === 'pdf') {
        const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
        if (!r.canceled && r.assets) { if (r.assets[0].size > 12e6) toast('This PDF is too big (over 12 MB). Take photos of it instead.', 'bad'); else add(r.assets.map((a) => ({ uri: a.uri, type: 'application/pdf', name: a.name }))); }
      } else { const r = await choosePhoto(how === 'camera' ? { camera: true, side: 2000, quality: 0.85 } : { many: MAX, side: 2000, quality: 0.85 }); if (r) add([].concat(r)); }
    } catch (e) { toast(e.message, 'bad'); }
  };
  const byHand = async () => { setBusy('hand'); try { const b = await post(P, { id: newId('b') }); refreshAll(); end(); onOpen(b.id); } catch (e) { toast(e.message, 'bad'); setBusy(''); } };
  const go = async () => {
    try {
      id.current = id.current || newId('b'); await post(P, { id: id.current });
      for (let i = 0; i < pages.length; i += 1) { setBusy(`Sending page ${i + 1} of ${pages.length}`); await upload(`${billPath(id.current)}/file?fid=${pages[i].key}&name=${encodeURIComponent(pages[i].name || '')}`, await blobOf(pages[i]), pages[i].type || 'image/jpeg'); }
      if (reads) await post(`${billPath(id.current)}/read`);
      const made = id.current; refreshAll(); end(); onOpen(made);
    } catch (e) { toast(`${e.message} The photos are still here.`, 'bad'); setBusy(''); }
  };
  return (
    <Sheet open={open} title="Add a supplier bill" onClose={close} action={pages.length ? (reads ? 'Read the bill' : 'Go on') : undefined} onAction={go} busy={Boolean(busy)}>
      {claude && !reads ? <Notice title={claude.usedUp ? 'This month\'s Claude limit is used up' : 'Claude is not switched on yet'} text={`The bill is not read by itself. Add its photo and write the figures beside it.${claude.usedUp ? '' : ' Dipendra has to switch it on.'}`} /> : null}
      {pages.length ? (
        <Card style={{ gap: S.lg }}>
          <Txt t="strong">{busy || (pages.length === 1 ? 'One page' : `${pages.length} pages`)}</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.lg }}>{pages.map((p, i) => <Thumb key={p.key} file={p} size={120} label={`page ${i + 1}`} onRemove={busy ? undefined : () => setPages(pages.filter((q) => q !== p))} />)}</View>
          <Txt t="small" c="soft">Is every line sharp and the whole bill in the picture? A page that is dark or bent is read wrong more often.</Txt>
          {pages.length < MAX && !busy ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}><Btn small icon={I.Camera} title="Photograph another page" onPress={() => pick('camera')} /><Btn small icon={I.Image} title="Choose more photos" onPress={() => pick('photos')} /></View> : null}
        </Card>
      ) : (
        <>
          <Card style={{ gap: S.xs }}>
            <Way icon={I.Camera} title="Photograph the bill" text="Flat on a table, in good light. One photo for each page." onPress={() => pick('camera')} testID="way-camera" />
            <Way icon={I.Image} title="Choose photos" text="Photos of the bill that are already on this iPad." onPress={() => pick('photos')} testID="way-photos" />
            <Way icon={I.FileText} title="Choose a PDF" text="A bill that came by email or WhatsApp." onPress={() => pick('pdf')} testID="way-pdf" />
          </Card>
          <Card><Way icon={I.Pencil} title="Write it by hand" text="Without a photo. One can be added later." onPress={busy ? undefined : byHand} testID="way-hand" /></Card>
          <Txt t="small" c="faint">{reads ? 'Claude reads the lines and prices, you check them beside the photo. Nothing is counted before you save. Each bill read uses a little of the Claude credit.' : 'Nothing is counted before you save.'}</Txt>
        </>
      )}
    </Sheet>
  );
}
