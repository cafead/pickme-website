// Choosing what to send: photos (the app's own chooser makes them small), a file, and the length limits.
import * as Picker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { choosePhoto } from '../../core/photo';
import { settled } from '../../core/layer';

const KINDS = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/plain', 'text/csv', 'image/*'];
export const MAX_PHOTOS = 10;
const pic = (p) => ({ uri: p.uri, name: p.name, type: p.type, w: p.width, h: p.height });

export async function pickPhotos(room) { return ((await choosePhoto({ many: room })) || []).slice(0, room).map(pic); }
export async function takePhoto() { const p = await choosePhoto({ camera: true }); return p ? [pic(p)] : []; }
// { pics } for a picture chosen in Files (made into a JPEG: the server does not take Apple's HEIC), { file } for the rest.
export async function pickFile() {
  await settled(); const r = await Picker.getDocumentAsync({ type: KINDS, copyToCacheDirectory: true });
  const a = !r.canceled && r.assets && r.assets[0];
  if (!a) return null;
  if (/^image\//.test(a.mimeType || '') || /\.(heic|jpe?g|png|webp|gif)$/i.test(a.name)) {
    const m = await ImageManipulator.manipulate(a.uri).renderAsync();
    const small = Math.max(m.width, m.height) > 1600 ? await ImageManipulator.manipulate(a.uri).resize(m.width >= m.height ? { width: 1600 } : { height: 1600 }).renderAsync() : m;
    const f = await small.saveAsync({ format: SaveFormat.JPEG, compress: 0.82 });
    return { pics: [pic({ ...f, name: a.name, type: 'image/jpeg' })] };
  }
  if (a.size > 10e6) throw new Error('That file is too big. 10 MB is the most.');
  return { file: { uri: a.uri, name: a.name, type: a.mimeType || 'application/octet-stream', size: a.size || 0 } };
}
