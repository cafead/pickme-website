// Messages on their way. A message shows at once with a clock, is kept on the iPad, and is tried again until the server has
// it. Its `cid` makes the server keep it once even when it arrives twice. (The app's own outbox takes no photos or voice.)
import { useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getToken, upload } from '../../core/api';
import { blobOf } from '../../core/photo';
import { newId } from '../../core/format';
import { whenForgotten } from '../../core/live';
import { mediaPath, sendBody } from './rooms';

// Both names begin with 'live:' because signing out clears everything kept under that word (core/live.js).
const BOX = 'live:chats/outbox'; const DRAFTS = 'live:chats/drafts';
let state = { box: [], drafts: {} };
let from = null; let loaded = null; // the sign-in this belongs to, and its first reading
const subs = new Set();
function put(next) { state = { ...state, ...next }; subs.forEach((f) => f()); }
function setBox(box) { put({ box }); AsyncStorage.setItem(BOX, JSON.stringify(box)).catch(() => {}); }
const alter = (cid, next) => setBox(state.box.map((i) => (i.cid === cid ? { ...i, ...next } : i)));

function ready() { if (from !== getToken()) { from = getToken(); loaded = read(); } return loaded; }
async function read() {
  const [box, drafts] = await Promise.all([BOX, DRAFTS].map((k) => AsyncStorage.getItem(k).then((v) => (v ? JSON.parse(v) : null)).catch(() => null)));
  put({ box: (box || []).map((i) => (i.state === 'sending' ? { ...i, state: 'waiting' } : i)), drafts: drafts || {} });
}
// One function for every drawing: a new one each time would subscribe, and send, again at every change.
const listen = (f) => { subs.add(f); ready().then(() => { if (!timer) flush(); }); return () => subs.delete(f); };
const use = (pick) => useSyncExternalStore(listen, pick, pick);
export function useOutbox(key) { const box = use(() => state.box); return useMemo(() => box.filter((i) => i.key === key), [box, key]); }

/* ---------- sending ---------- */
async function up(key, p) {
  if (p.url) return p;
  const blob = await blobOf(p).catch(() => { throw Object.assign(new Error('It is no longer on this iPad. Delete it and choose it again.'), { status: 410 }); });
  return { ...p, ...(await upload(`${mediaPath(key)}?name=${encodeURIComponent(p.name || 'file')}`, blob, p.type)) };
}
async function sendOne(item) {
  const i = { ...item }; const me = getToken();
  if (i.pics) for (let n = 0; n < i.pics.length; n += 1) { i.pics = [...i.pics]; i.pics[n] = await up(i.key, i.pics[n]); alter(i.cid, { pics: i.pics }); } // what is up stays up when the internet goes
  if (i.file) { i.file = await up(i.key, i.file); alter(i.cid, { file: i.file }); }
  if (i.voice) { i.voice = await up(i.key, i.voice); alter(i.cid, { voice: i.voice }); }
  if (getToken() !== me) throw Object.assign(new Error('Signed out'), { offline: true }); // photos took long: never under the next sign-in
  await sendBody(i.key, {
    cid: i.cid, text: i.text || '', loc: i.loc, ...(i.reply ? { replyTo: i.reply.id } : {}),
    ...(i.pics ? { photos: i.pics.map((p) => ({ url: p.url, w: p.w, h: p.h })) } : {}),
    ...(i.file ? { file: { url: i.file.url, name: i.file.name, size: i.file.size, mime: i.file.mime } } : {}),
    ...(i.voice ? { voice: { url: i.voice.url, dur: i.voice.dur, size: i.voice.size } } : {}),
  });
}
let busy = false; let timer = null; let pause = 6000;
const later = (e) => e.offline || !e.status || e.status >= 500 || e.status === 429 || e.status === 401;
async function flush() {
  if (busy || !getToken()) return;
  busy = true; clearTimeout(timer); timer = null;
  const stuck = new Set(); // a chat whose first message waits: the next ones wait behind it, so the order stays
  for (let item = state.box.find((i) => i.state === 'waiting'); item; item = state.box.find((i) => i.state === 'waiting' && !stuck.has(i.key))) {
    alter(item.cid, { state: 'sending' });
    try { await sendOne(item); setBox(state.box.filter((i) => i.cid !== item.cid)); } catch (e) {
      if (later(e)) { stuck.add(item.key); alter(item.cid, { state: 'waiting', tried: true }); } else alter(item.cid, { state: 'failed', error: e.message });
    }
  }
  busy = false;
  if (stuck.size) { pause = Math.min(60e3, pause * 1.6); timer = setTimeout(flush, pause); } else pause = 6000; // slower and slower, up to a minute
}
AppState.addEventListener('change', (s) => { if (s === 'active') { pause = 6000; flush(); } });
// body: { text, pics, file, voice, loc, reply }
export async function send(key, body) { await ready(); setBox([...state.box, { ...body, key, cid: newId('m').slice(0, 40), at: new Date().toISOString(), state: 'waiting' }]); flush(); }
export function again(cid) { alter(cid, { state: 'waiting', error: '' }); flush(); }
export const drop = (cid) => setBox(state.box.filter((i) => i.cid !== cid));

// How many wait. Read before signing out (Settings).
export const useUnsent = () => use(() => state.box).length;

/* ---------- what is typed but not sent ---------- */
export const useDrafts = () => use(() => state.drafts);
export const draftOf = (key) => state.drafts[key] || '';
let saving = null;
export function keepDraft(key, text) {
  const { [key]: old, ...rest } = state.drafts;
  if ((old || '') === text) return;
  put({ drafts: text.trim() ? { ...rest, [key]: text } : rest });
  clearTimeout(saving); saving = setTimeout(() => AsyncStorage.setItem(DRAFTS, JSON.stringify(state.drafts)).catch(() => {}), 400);
}
// Signed out: nothing written here goes out under the next sign-in.
whenForgotten(() => { clearTimeout(timer); clearTimeout(saving); timer = null; from = null; put({ box: [], drafts: {} }); });
