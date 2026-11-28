// The app's own updates. A new APK built on GitHub (release "staff-N") is announced by the server; the app shows
// "Update available", downloads the file and opens Android's installer (Android always asks for one tap on Install).
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { version } from './api';
import { BUILD } from './notify';

export async function checkUpdate() {
  if (Platform.OS !== 'android') return null; // iPhone updates come from TestFlight
  try {
    const v = await version();
    return v && v.build > BUILD && BUILD > 0 && v.url ? v : null;
  } catch (e) { return null; }
}
export async function installUpdate(v, onProgress) {
  const file = `${FileSystem.cacheDirectory}PickMeCafeStaff-${v.build}.apk`;
  // Some phones do not get the file's size from the download itself: the size the server knows is used then.
  const job = FileSystem.createDownloadResumable(v.url, file, {}, (p) => { const total = p.totalBytesExpectedToWrite > 0 ? p.totalBytesExpectedToWrite : Number(v.size) || 0; onProgress(total ? Math.min(1, p.totalBytesWritten / total) : 0, p.totalBytesWritten, total); });
  const done = await job.downloadAsync();
  if (!done || (done.status && done.status >= 400)) throw new Error('The update could not be downloaded. Check the internet and try again.');
  const uri = await FileSystem.getContentUriAsync(done.uri);
  // FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', { data: uri, type: 'application/vnd.android.package-archive', flags: 1 | 0x10000000 });
}
