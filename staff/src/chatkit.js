// Next build (owner, 5 Dec 2026: "make every chat work like WhatsApp / Messenger"): what the chats of the staff app
// share besides the look (ChatBits.js) and the conversation screen (ChatRoom.js):
// - the outbox: a message is shown at once with a clock, kept on the phone, and sent again until the server has it
//   (each message carries its own `cid`, so the server keeps it once even when it arrives twice);
// - choosing photos (several, made smaller first), taking one, choosing a file, sharing the location;
// - voice messages (expo-audio): recording and playing at 1x / 1.5x / 2x;
// - links, phone numbers and @names inside a message.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as api from './api';

// ---------- a message as one short line (lists, quotes, notifications) ----------
export const dur = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.round((s || 0) % 60)).padStart(2, '0')}`;
export function lineOf(m) {
  if (!m) return '';
  if (m.deleted) return '🚫 This message was deleted';
  const t = String(m.text || '');
  if (m.voice) return `🎤 Voice message${m.voice.dur ? ` (${dur(m.voice.dur)})` : ''}`;
  if (m.photos && m.photos.length) return `📷 ${m.photos.length > 1 ? `${m.photos.length} photos` : 'Photo'}${t ? ` · ${t}` : ''}`;
  if (m.photo && m.from) return `📷 Photo${t ? ` · ${t}` : ''}`;
  if (m.file) return `📄 ${m.file.name}${t ? ` · ${t}` : ''}`;
  if (m.loc) return `📍 Location${m.loc.label ? `: ${m.loc.label}` : ''}`;
  return t;
}
// Only emojis (1 to 3): shown big, without a bubble.
const EMO = /^(?:\p{Extended_Pictographic}|\p{Emoji_Presentation}|\p{Emoji_Modifier}|️|‍|\s)+$/u;
export const bigEmoji = (t) => { const s = String(t || '').trim(); if (!s || s.length > 24 || !EMO.test(s)) return false; const n = [...s.replace(/[️‍\s]|\p{Emoji_Modifier}/gu, '')].length; return n >= 1 && n <= 3 ? n : false; };

// ---------- links, phone numbers and @names ----------
const PART = /(https?:\/\/[^\s<>"]+|www\.[^\s<>"]+\.[a-z]{2,}[^\s<>"]*|(?:\+?977[- ]?)?9[678]\d{8}|@[\p{L}\p{N}_.-]{2,30})/gu;
export function parts(text) {
  const out = [];
  let last = 0;
  String(text || '').replace(PART, (m, _g, i) => {
    if (i > last) out.push({ t: text.slice(last, i) });
    const clean = m.replace(/[.,!?)]+$/, '');
    const rest = m.slice(clean.length);
    if (clean[0] === '@') out.push({ t: clean, at: clean.slice(1) });
    else if (/^(\+|9)/.test(clean)) out.push({ t: clean, tel: clean.replace(/[^\d+]/g, '') });
    else out.push({ t: clean, url: /^www\./.test(clean) ? `https://${clean}` : clean });
    if (rest) out.push({ t: rest });
    last = i + m.length;
    return m;
  });
  if (last < String(text || '').length) out.push({ t: text.slice(last) });
  return out;
}
export const firstUrl = (text) => { const p = parts(text).find((v) => v.url); return p ? p.url : ''; };
const previews = new Map();
export async function preview(u) {
  if (previews.has(u)) return previews.get(u);
  const p = api.linkPreview(u).then((r) => r.preview || null).catch(() => null);
  previews.set(u, p);
  return p;
}

// ---------- the outbox ----------
const KEY = 'pm.outbox.v1';
let box = null; // [{ key, cid, body, local, at, state: 'sending' | 'wait' | 'failed', error }]
const listeners = new Set();
const emit = () => listeners.forEach((f) => f());
export const onOutbox = (f) => { listeners.add(f); return () => listeners.delete(f); };
async function load() { if (box) return box; try { box = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]'); } catch (e) { box = []; } box.forEach((v) => { if (v.state === 'sending') v.state = 'wait'; }); return box; }
const save = () => AsyncStorage.setItem(KEY, JSON.stringify(box.slice(-60))).catch(() => {});
export const newCid = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
export const pending = (key) => (box || []).filter((v) => v.key === key);
// Removes what the server now has (its cid is in the chat).
export function settle(key, msgs) {
  if (!box) return;
  const have = new Set((msgs || []).map((m) => m.cid).filter(Boolean));
  const before = box.length;
  box = box.filter((v) => !(v.key === key && have.has(v.cid)));
  if (box.length !== before) { save(); emit(); }
}
export async function drop(cid) { await load(); box = box.filter((v) => v.cid !== cid); save(); emit(); }
// `sender(body)` posts the message; `where` = 'team' | 'cust' (where its files go up). Files not uploaded yet are
// in `local` ({ photos: [{ uri, name, mime, w, h }], file: { uri, name, mime, size }, voice: { uri, dur } }).
const senders = new Map();
export const register = (key, sender, where) => senders.set(key, { sender, where });
export async function queue(key, body, local, sender, where) {
  await load();
  senders.set(key, { sender, where });
  box.push({ key, cid: body.cid, body, local: local || null, at: new Date().toISOString(), state: 'sending' });
  save(); emit();
  return flush(key);
}
let busy = false;
export async function flush(only) {
  await load();
  if (busy) return null;
  busy = true;
  let view = null;
  try {
    for (const item of box.slice()) {
      if (only && item.key !== only) continue;
      const s = senders.get(item.key);
      if (!s) continue;
      item.state = 'sending'; emit();
      try {
        const body = { ...item.body };
        if (item.local) {
          if (item.local.photos) body.photos = [...(body.photos || []), ...(await Promise.all(item.local.photos.map(async (p) => { const r = await api.uploadMedia(s.where, p); return { url: r.url, w: p.w, h: p.h }; })))];
          if (item.local.file) { const r = await api.uploadMedia(s.where, item.local.file); body.file = { url: r.url, name: r.name, size: r.size, mime: r.mime }; }
          if (item.local.voice) { const r = await api.uploadMedia(s.where, { uri: item.local.voice.uri, name: 'voice.m4a', mime: 'audio/mp4' }); body.voice = { url: r.url, dur: item.local.voice.dur, size: r.size }; }
          item.local = null; item.body = body; save();
        }
        view = await s.sender(body);
        box = box.filter((v) => v.cid !== item.cid);
      } catch (e) {
        if (e.offline || !e.status || e.status >= 500 || e.status === 429) item.state = 'wait';
        else { item.state = 'failed'; item.error = e.message; }
      }
      save(); emit();
    }
  } finally { busy = false; }
  return view;
}
export const retry = async (cid) => { await load(); const v = box.find((x) => x.cid === cid); if (v) { v.state = 'wait'; save(); } return flush(v && v.key); };

// ---------- choosing what to send ----------
// Photos are made smaller on the phone first (1600 px at most, JPEG 0.75): a phone photo of 4 MB becomes about 300 KB.
async function small(a) {
  try {
    const M = require('expo-image-manipulator');
    const w = a.width || 1600;
    const out = await M.manipulateAsync(a.uri, w > 1600 ? [{ resize: { width: 1600 } }] : [], { compress: 0.75, format: M.SaveFormat.JPEG });
    return { uri: out.uri, w: out.width, h: out.height, name: 'photo.jpg', mime: 'image/jpeg' };
  } catch (e) { return { uri: a.uri, w: a.width, h: a.height, name: a.fileName || 'photo.jpg', mime: a.mimeType || 'image/jpeg' }; }
}
export async function pickPhotos() {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 10, quality: 0.9 });
  if (r.canceled || !r.assets) return [];
  return Promise.all(r.assets.slice(0, 10).map(small));
}
export async function takePhoto() {
  const p = await ImagePicker.requestCameraPermissionsAsync();
  if (!p.granted) throw new Error('Allow the camera for Pick Me Cafe Staff in the phone settings.');
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
  if (r.canceled || !r.assets) return [];
  return [await small(r.assets[0])];
}
export async function pickFile() {
  const D = require('expo-document-picker');
  const r = await D.getDocumentAsync({ type: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/plain', 'text/csv', 'image/*'], copyToCacheDirectory: true, multiple: false });
  if (r.canceled || !r.assets || !r.assets[0]) return null;
  const a = r.assets[0];
  if (a.size && a.size > 10e6) throw new Error('That file is too big (10 MB at most).');
  return { uri: a.uri, name: a.name, mime: a.mimeType || '', size: a.size || 0 };
}
export async function myLocation() {
  const p = await Location.requestForegroundPermissionsAsync();
  if (!p.granted) throw new Error('Allow the location for Pick Me Cafe Staff to share where you are.');
  const at = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  return { lat: at.coords.latitude, lng: at.coords.longitude, label: '' };
}
export const mapUrl = (loc) => (Platform.OS === 'ios' ? `https://maps.apple.com/?q=${loc.lat},${loc.lng}` : `https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lng}`);
export const fileIcon = (f) => { const n = String((f && f.name) || '').toLowerCase(); return /\.pdf$/.test(n) ? '📕' : /\.(xlsx?|csv)$/.test(n) ? '📗' : /\.docx?$/.test(n) ? '📘' : '📄'; };
export const size = (n) => (!n ? '' : n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
