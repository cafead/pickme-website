// Choosing a letter from the camera, the photos or the Files app, and choosing the signature and stamp pictures.
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { upload } from '../../../core/api';
import { refresh } from '../../../core/live';
import { blobOf, choosePhoto } from '../../../core/photo';
import { LIST } from './model';
import { settled } from '../../../core/layer';

async function fromFiles(type) {
  await settled(); const r = await DocumentPicker.getDocumentAsync({ type, copyToCacheDirectory: true });
  const a = !r.canceled && r.assets && r.assets[0];
  return a ? { uri: a.uri, name: a.name || 'letter', type: a.mimeType || 'application/octet-stream', size: a.size } : null;
}
// from: 'camera' | 'photos' | 'files'
export const pickScan = (from) => (from === 'files' ? fromFiles(['application/pdf', 'image/jpeg', 'image/png']) : choosePhoto({ camera: from === 'camera', side: 2400, quality: 0.86 }));
// `letter`: the written letter this is the signed copy of; its number, date and subject go with it.
export async function sendScan(f, letter) {
  const blob = await blobOf(f);
  if (blob.size > 20 * 1024 * 1024) throw new Error('This file is bigger than 20 MB. Choose a smaller one, or take a photo of the letter.');
  const q = { name: f.name, ...(letter ? { ref: letter.ref, subject: letter.subject, date: letter.date, to: letter.to, letter: letter.id } : {}) };
  const r = await upload(`/api/admin/letters/scan?${Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v || '')}`).join('&')}`, blob, f.type);
  refresh(LIST());
  return r;
}
// Signature and stamps keep their clear background, so photos are saved as PNG here (core/photo.js makes JPEG).
async function pngFromPhotos() {
  await settled(); const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  const a = !r.canceled && r.assets && r.assets[0];
  if (!a) return null;
  const m = ImageManipulator.manipulate(a.uri);
  if (Math.max(a.width, a.height) > 1200) m.resize(a.width >= a.height ? { width: 1200 } : { height: 1200 });
  const done = await (await m.renderAsync()).saveAsync({ format: SaveFormat.PNG });
  return { uri: done.uri, type: 'image/png' };
}
export async function changeMark(kind, from) {
  const f = from === 'files' ? await fromFiles(['image/svg+xml', 'image/png', 'image/jpeg']) : await pngFromPhotos();
  if (!f) return false;
  const blob = await blobOf(f);
  if (blob.size > 3 * 1024 * 1024) throw new Error('This picture is bigger than 3 MB. Choose a smaller one.');
  await upload(`/api/admin/letters/asset/${kind}`, blob, f.type);
  await refresh(LIST());
  return true;
}
