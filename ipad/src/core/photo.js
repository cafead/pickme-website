// Choosing or taking a photo, making it small enough, and sending it to the cafe's server.
//   const p = await choosePhoto({ camera: true });   null when she changed her mind
//   const { url } = await sendPhoto(p);              '/uploads/…' for the website's content
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { upload } from './api';
import { settled } from './layer';

const HELP = 'Pick Me Owner may not use the camera yet. Open the iPad\'s Settings, then Apps, Pick Me Owner, and allow Camera.';

async function smaller(a, side, quality) {
  const big = Math.max(a.width || 0, a.height || 0);
  const m = ImageManipulator.manipulate(a.uri);
  if (big > side) m.resize(a.width >= a.height ? { width: side } : { height: side });
  const done = await (await m.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: quality });
  return { uri: done.uri, width: done.width, height: done.height, type: 'image/jpeg', name: a.fileName || 'photo.jpg' };
}
// { camera, many: 10, side: 1600, quality: 0.82, edit: false }. One photo gives an object, `many` gives a list.
export async function choosePhoto({ camera = false, many = 0, side = 1600, quality = 0.82, edit = false } = {}) {
  if (camera) { const p = await ImagePicker.requestCameraPermissionsAsync(); if (!p.granted) throw new Error(HELP); }
  const opt = { mediaTypes: ['images'], quality: 1, allowsEditing: edit, ...(many ? { allowsMultipleSelection: true, selectionLimit: many, orderedSelection: true } : {}) };
  await settled(); const r = await (camera ? ImagePicker.launchCameraAsync(opt) : ImagePicker.launchImageLibraryAsync(opt));
  if (r.canceled || !r.assets || !r.assets.length) return null;
  const list = [];
  for (const a of r.assets) list.push(await smaller(a, side, quality)); // one after another: big photos fill the memory
  return many ? list : list[0];
}
export const blobOf = async (p) => (await fetch(p.uri)).blob();
export const sendPhoto = async (p, path = '/api/admin/upload') => upload(path, await blobOf(p), p.type || 'image/jpeg');
