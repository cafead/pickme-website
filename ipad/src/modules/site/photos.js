// Photos for the website. Pictures that must stay sharp and see-through (a logo, a QR code) go as PNG; the rest as in core/photo.js.
import * as Picker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { upload } from '../../core/api';
import { blobOf, choosePhoto, sendPhoto } from '../../core/photo';
import { settled } from '../../core/layer';

async function openLibrary(limit) {
  await settled(); const r = await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, preferredAssetRepresentationMode: Picker.UIImagePickerPreferredAssetRepresentationMode.Compatible, ...(limit > 1 ? { allowsMultipleSelection: true, selectionLimit: limit, orderedSelection: true } : {}) });
  return r.canceled ? [] : r.assets || [];
}
async function made(a, side, format, compress) {
  const m = ImageManipulator.manipulate(a.uri);
  if (Math.max(a.width || 0, a.height || 0) > side) m.resize(a.width >= a.height ? { width: side } : { height: side });
  const p = await (await m.renderAsync()).saveAsync({ format, compress });
  return { uri: p.uri, type: format === SaveFormat.PNG ? 'image/png' : 'image/jpeg' };
}
// One photo, sent. Gives its address on the website, or '' when she changed her mind.
export async function onePhoto({ camera, keep, max = 1800 } = {}) {
  if (!keep) { const p = await choosePhoto({ camera, side: max }); return p ? (await sendPhoto(p)).url : ''; }
  const [a] = await openLibrary(1);
  if (!a) return '';
  return (await sendPhoto(await made(a, Math.min(max, 1400), SaveFormat.PNG, 1))).url;
}
// Many photos, one after another (all together would fill the iPad's memory). `album`: photos of guests, deleted from the
// server when their album goes. `full`: also the photo in full quality, for guests to download.
export async function manyPhotos({ limit = 10, album, full, onStep, onPhoto }) {
  const list = (await openLibrary(limit)).slice(0, limit); // a browser does not keep to the limit
  let n = 0;
  for (const a of list) {
    onStep(`Sending photo ${n + 1} of ${list.length}. Stay on this page.`);
    const p = await made(a, 1800, SaveFormat.JPEG, 0.82);
    const { url } = await sendPhoto(p, album ? '/api/admin/upload?moment=1' : '/api/admin/upload');
    let whole = '';
    if (full) { try { whole = (await upload('/api/admin/upload-full', await blobOf({ uri: a.uri }), a.mimeType || 'image/jpeg')).url; } catch (e) { if (e.offline) throw e; } } // too large: guests get the website's size
    onPhoto(album ? { image: url, full: whole } : { image: url, caption: '', text: '' });
    n += 1;
  }
  return n;
}
