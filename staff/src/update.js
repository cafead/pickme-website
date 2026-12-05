// The app's own updates. A new APK built on GitHub (release "staff-N") is announced by the server.
// Version 1.14 (owner, 1 Dec 2026): the app checks, downloads and installs by itself, with nobody asked and nothing to
// confirm, on phones where Android allows an app to update itself silently (Android 12 and later; the small native
// module modules/self-update). It installs when the app leaves the screen (the phone is put down) or has not been
// touched for 10 minutes, and only when nothing is being worked on: no open online order, table call or delivery, no
// order with unsaved lines and no open sheet in Billing, no photo being chosen. On older phones, or when Android
// wants a tap after all, the app goes back to the notice and Android's own installer (one tap on Install).
// It also clears what is of no use any more: old update files, unused install sessions, old picked photos.
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Device from 'expo-device';
import { version } from './api';
import Constants from 'expo-constants';
import { BUILD } from './notify';

// The Google Play build (extra.dist 'play') is updated by Google Play itself: no APK download or install from here.
export const fromPlay = ((Constants.expoConfig && Constants.expoConfig.extra) || {}).dist === 'play';

// One line in the phone's log for each step of an update (read when something does not work on a phone).
const say = (text) => { try { console.log(`[update] ${text}`); } catch (e) { /* no log */ } };
let Self = null;
try { Self = Platform.OS === 'android' && ((Constants.expoConfig && Constants.expoConfig.extra) || {}).dist !== 'play' ? require('expo').requireOptionalNativeModule('PmSelfUpdate') : null; } catch (e) { Self = null; } // eslint-disable-line global-require
export const canSilent = () => { try { return Boolean(Self && Self.canSilent()); } catch (e) { return false; } };
// "By itself" is switched off on a phone where Android asked for a tap after all or refused (until the next version).
let autoOff = false;
export const canAuto = () => canSilent() && !autoOff;
export async function loadAuto() {
  try { autoOff = (await AsyncStorage.getItem('pms.autoOff')) === String(BUILD); } catch (e) { autoOff = false; }
  return canAuto();
}

// When the phone was last touched (App.js and the billing page tell us), so an update never interrupts work.
let last = Date.now();
export const touched = () => { last = Date.now(); };
export const idleFor = () => Date.now() - last;
// Billing says when an order has lines that are not saved or a sheet is open (a cart forgotten for 2 hours no longer counts).
let billBusy = false;
export const setBusy = (on) => { billBusy = Boolean(on); };
// "Not now" for a while: the photo picker or Android's installer is open (the app leaves the screen for them).
let holdUntil = 0;
export const hold = (ms) => { holdUntil = Math.max(holdUntil, Date.now() + ms); };
export const free = () => Date.now() > holdUntil && !(billBusy && idleFor() < 2 * 3600e3);

const fileOf = (v) => `${FileSystem.cacheDirectory}PickMeCafeStaff-${v.build}.apk`;

// What this phone tells the cafe's server with each check: the app's version, the phone and its Android, and whether
// updates install by themselves here. The owner sees it under "Phones and versions". No personal data.
async function thisPhone() {
  let device = '';
  try {
    device = (await AsyncStorage.getItem('pms.device')) || '';
    if (!device) { device = `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`; await AsyncStorage.setItem('pms.device', device); }
  } catch (e) { /* no id: the phone is listed by its login only */ }
  const why = Platform.OS === 'android' && !canAuto() ? ((await autoWhy()) || (Number(Platform.Version) < 31 ? 'Android before 12' : !Self ? 'not in this build' : 'installing apps is not allowed for the app')) : '';
  return { build: BUILD, device, platform: Platform.OS, maker: Device.manufacturer || Device.brand || '', model: Device.modelName || '', os: String(Device.osVersion || ''), auto: Platform.OS === 'android' ? canAuto() : undefined, why: String(why || '').slice(0, 200) };
}
export async function checkUpdate() {
  try {
    const v = await version(await thisPhone());
    if (Platform.OS !== 'android' || fromPlay) return null; // iPhone: TestFlight / App Store; Play build: Google Play
    return v && v.build > BUILD && BUILD > 0 && v.url ? v : null;
  } catch (e) { return null; }
}
async function download(v, onProgress) {
  const file = fileOf(v);
  // Already downloaded in full (by the automatic update): no second download.
  const have = await FileSystem.getInfoAsync(file).catch(() => null);
  if (have && have.exists && Number(v.size) > 0 && have.size === Number(v.size)) { onProgress(1, have.size, have.size); return file; }
  // Some phones do not get the file's size from the download itself: the size the server knows is used then.
  const job = FileSystem.createDownloadResumable(v.url, file, {}, (p) => { const total = p.totalBytesExpectedToWrite > 0 ? p.totalBytesExpectedToWrite : Number(v.size) || 0; onProgress(total ? Math.min(1, p.totalBytesWritten / total) : 0, p.totalBytesWritten, total); });
  const done = await job.downloadAsync();
  if (!done || (done.status && done.status >= 400)) throw new Error('The update could not be downloaded. Check the internet and try again.');
  return done.uri;
}
// "Update now": downloads and installs. Gives 'silent' (the app closes and comes back updated) or 'ask' (Android's installer is open).
export async function installUpdate(v, onProgress) {
  const file = await download(v, onProgress);
  if (canAuto()) {
    try { const id = await Self.prepare(file); ready = null; await Self.commit(id); return 'silent'; } catch (e) { /* Android's own installer instead */ }
  }
  const uri = await FileSystem.getContentUriAsync(file);
  hold(10 * 60e3);
  // FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', { data: uri, type: 'application/vnd.android.package-archive', flags: 1 | 0x10000000 });
  return 'ask';
}

/* ---------- by itself ---------- */
let ready = null; // { build, id }: downloaded and copied into an install session, waiting for a quiet moment
let busy = false;
export const silentReady = (v) => Boolean(ready && (!v || ready.build === v.build));
export async function prepareSilent(v) {
  if (!v || !canAuto() || busy || silentReady(v)) return silentReady(v);
  busy = true;
  try { const file = await download(v, () => {}); const id = await Self.prepare(file); ready = { build: v.build, id }; say(`ready: build ${v.build}, session ${id}`); } catch (e) { ready = null; say(`could not make the update ready: ${e && e.message}`); }
  busy = false;
  return silentReady(v);
}
export async function commitSilent() {
  if (!ready || !Self) return false;
  const r = ready; ready = null;
  say(`installing build ${r.build} by itself`);
  try { await Self.commit(r.id); return true; } catch (e) { say(`the install was refused: ${e && e.message}`); return false; }
}
// Did Android want a tap after all, or refuse? Then this phone goes back to the notice with the Update button.
// Gives whether "by itself" is still on.
export function noteResult() {
  let r = '';
  try { r = Self ? String(Self.takeResult() || '') : ''; } catch (e) { r = ''; }
  if (r) say(`Android's answer to the last update: ${r}`);
  if (r === 'ask' || r.startsWith('failed')) {
    autoOff = true; ready = null;
    AsyncStorage.setItem('pms.autoOff', String(BUILD)).catch(() => {});
    AsyncStorage.setItem('pms.autoWhy', r.slice(0, 200)).catch(() => {});
  }
  return canAuto();
}
export const autoWhy = () => AsyncStorage.getItem('pms.autoWhy').catch(() => '');

/* ---------- clearing what is of no use any more ---------- */
// keep = the build number of an update that is waiting (its file is still needed). Gives the bytes cleared.
export async function sweep(keep) {
  let freed = 0;
  if (Platform.OS !== 'android') return freed;
  const drop = async (path) => { const i = await FileSystem.getInfoAsync(path).catch(() => null); if (!i || !i.exists) return; await FileSystem.deleteAsync(path, { idempotent: true }).then(() => { freed += i.size || 0; }).catch(() => {}); };
  try {
    const dir = FileSystem.cacheDirectory;
    for (const n of await FileSystem.readDirectoryAsync(dir)) {
      const m = /^PickMeCafeStaff-(\d+)\.apk$/.exec(n);
      // An update file for this version, an older one, or one that is not the waiting update.
      if (m && (Number(m[1]) <= BUILD || Number(m[1]) !== Number(keep))) await drop(dir + n);
    }
    // Copies the photo picker and the camera left behind, after a day.
    for (const sub of ['ImagePicker/', 'ImageManipulator/', 'Camera/', 'DocumentPicker/']) {
      const names = await FileSystem.readDirectoryAsync(dir + sub).catch(() => []);
      for (const n of names) {
        const info = await FileSystem.getInfoAsync(dir + sub + n).catch(() => null);
        if (info && info.exists && !info.isDirectory && Date.now() / 1000 - (info.modificationTime || 0) > 86400) await drop(dir + sub + n);
      }
    }
    // Install sessions that were never used keep a full copy of an APK.
    if (!keep && !ready && !busy && Self) Self.clear();
  } catch (e) { /* nothing to clear */ }
  return freed;
}
