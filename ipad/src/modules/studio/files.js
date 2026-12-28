// Files in and out: photos, videos and music to the studio's own library, and finished designs to iPadOS's share window.
import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Sharing from 'expo-sharing';
import { File, Paths, UploadTask } from 'expo-file-system';
import { BASE, authHeader } from '../../core/api';

const web = Platform.OS === 'web';
export const LIB = '/api/admin/studio';
const MAX = 150e6;
const FITS = /^(image\/(jpeg|png|webp|gif)|video\/|audio\/)/;
const kindOf = (a) => a.mimeType || a.type || '';

/* ---------- choosing ---------- */
export async function fromPhotos(what = ['images', 'videos'], many = true) {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: what, quality: 1, allowsMultipleSelection: many, selectionLimit: many ? 20 : 1, orderedSelection: many, preferredAssetRepresentationMode: 'compatible' });
  return r.canceled ? [] : r.assets.map((a) => ({ uri: a.uri, name: a.fileName || (a.type === 'video' ? 'Video' : 'Photo'), type: kindOf(a), w: a.width, h: a.height, dur: (a.duration || 0) / 1000, size: a.fileSize || 0 }));
}
export async function fromCamera() {
  const ok = await ImagePicker.requestCameraPermissionsAsync();
  if (!ok.granted) throw new Error('Pick Me Owner may not use the camera yet. Open the iPad\'s Settings, then Apps, Pick Me Owner, and allow Camera.');
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  return r.canceled ? [] : r.assets.map((a) => ({ uri: a.uri, name: 'Photo', type: kindOf(a) || 'image/jpeg', w: a.width, h: a.height, dur: 0, size: a.fileSize || 0 }));
}
export async function fromFiles(type, multiple = true) {
  const r = await DocumentPicker.getDocumentAsync({ type, multiple, copyToCacheDirectory: true, base64: false });
  return r.canceled ? [] : r.assets.map((a) => ({ uri: a.uri, name: a.name, type: a.mimeType || '', w: 0, h: 0, dur: 0, size: a.size || 0 }));
}
// iPhone photos (HEIC) and other kinds the studio cannot draw become a JPG first; a PNG keeps its see-through parts.
async function ready(f) {
  if (FITS.test(f.type)) return f;
  if (f.type && !/^image\//.test(f.type)) throw new Error(`"${f.name}" is not a photo, video or music file.`);
  const made = await (await ImageManipulator.manipulate(f.uri).renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.95 });
  return { ...f, uri: made.uri, type: 'image/jpeg', w: made.width, h: made.height, size: 0 };
}

/* ---------- sending ---------- */
const said = (status, text) => { let j = {}; try { j = JSON.parse(text); } catch (e) { /* not the cafe's own answer */ } if (status >= 200 && status < 300) return j; throw new Error(j.error || 'The file could not be sent. Check the internet and try again.'); };
export async function sendFile(path, f, onPart = () => {}) {
  if (web) {
    const blob = await (await fetch(f.uri)).blob();
    return new Promise((ok, no) => {
      const x = new XMLHttpRequest();
      x.open('POST', BASE + path); Object.entries(authHeader()).forEach(([k, v]) => x.setRequestHeader(k, v)); x.setRequestHeader('Content-Type', f.type || blob.type || 'application/octet-stream');
      x.upload.onprogress = (e) => onPart(e.loaded / Math.max(1, e.total));
      x.onload = () => { try { ok(said(x.status, x.responseText)); } catch (e) { no(e); } };
      x.onerror = () => no(new Error('The file could not be sent. Check the internet and try again.'));
      x.send(blob);
    });
  }
  const r = await new UploadTask(new File(f.uri), BASE + path, { httpMethod: 'POST', headers: { ...authHeader(), 'Content-Type': f.type || 'application/octet-stream' }, onProgress: (p) => onPart(p.bytesSent / Math.max(1, p.totalBytes)) }).uploadAsync();
  return said(r.status, r.body);
}
export async function addToLibrary(file, onPart) {
  const f = await ready(file);
  if (f.size > MAX) throw new Error(`"${f.name}" is larger than 150 MB. Choose a shorter video.`);
  const q = new URLSearchParams({ name: f.name.replace(/\.[^.]+$/, '').slice(0, 100), w: String(Math.round(f.w || 0)), h: String(Math.round(f.h || 0)), dur: String(f.dur || 0) });
  return sendFile(`${LIB}/media?${q}`, f, onPart);
}
export async function textOf(f) { return web ? (await fetch(f.uri)).text() : new File(f.uri).text(); }

/* ---------- out ---------- */
const TYPES = { png: ['image/png', 'public.png'], jpg: ['image/jpeg', 'public.jpeg'], pdf: ['application/pdf', 'com.adobe.pdf'], mp4: ['video/mp4', 'public.mpeg-4'], webm: ['video/webm', undefined], json: ['application/json', 'public.json'] };
const at = (name) => new File(Paths.cache, name.replace(/[^\w .-]+/g, ' ').trim());
// The page sends a finished file in pieces; each is added to a file on the iPad before the next one is asked for.
export async function piece({ name, i, b64 }) {
  const f = at(name);
  if (!i) { if (f.exists) f.delete(); f.create(); }
  await f.write(b64, { encoding: 'base64', append: i > 0 });
  return { ok: true };
}
// iPadOS's own window: Save Image, Save Video, Save to Files, AirDrop, Instagram, WhatsApp, Mail.
export async function hand(name) {
  if (web) return undefined; // the browser copy has already saved it
  const [mimeType, UTI] = TYPES[name.split('.').pop()] || [];
  return Sharing.shareAsync(at(name).uri, { mimeType, UTI });
}
