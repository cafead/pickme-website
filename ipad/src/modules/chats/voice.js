// Voice messages: one player for the whole app (a second message stops the first), and how recording is set up.
import { useSyncExternalStore } from 'react';
import { AudioQuality, IOSOutputFormat, createAudioPlayer, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import { imageUrl } from '../../core/api';
import { toast } from '../../ui';

const NONE = { url: '', playing: false, at: 0, dur: 0, bad: '' };
let state = { ...NONE, rate: 1 };
let player = null;
const subs = new Set();
const put = (next) => { state = { ...state, ...next }; subs.forEach((f) => f()); };
export const useVoice = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);

function listen(s) {
  if (!state.url) return;
  if (s.error) { put({ playing: false, bad: state.url }); toast('This voice message cannot be played here. Hold it and choose "Open in Safari".', 'bad'); return; }
  if (s.didJustFinish) { player.pause(); player.seekTo(0); put({ playing: false, at: 0 }); return; }
  put({ playing: s.playing, at: s.currentTime || 0, dur: Number.isFinite(s.duration) ? s.duration : 0 });
}
export async function play(url) {
  if (!player) { player = createAudioPlayer(null, { updateInterval: 100 }); player.addListener('playbackStatusUpdate', listen); }
  if (state.url === url && state.playing) { player.pause(); return; }
  await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});
  if (state.url !== url || state.bad === url) { put({ ...NONE, url, playing: true }); player.replace({ uri: imageUrl(url) }); }
  player.setPlaybackRate(state.rate, 'high');
  player.play();
}
export function seek(share) { if (player && state.dur) { player.seekTo(share * state.dur); put({ at: share * state.dur }); } }
export function nextRate() { const rate = { 1: 1.5, 1.5: 2, 2: 1 }[state.rate]; put({ rate }); if (player) player.setPlaybackRate(rate, 'high'); }
function hush() { if (player && state.url) { player.pause(); put({ ...NONE }); } }

export const LONGEST = 240; // seconds; the server takes 4 MB
// Small and clear for a voice: one channel, 64 kbit/s, about half a megabyte a minute.
export const RECORDING = {
  extension: '.m4a', sampleRate: 22050, numberOfChannels: 1, bitRate: 64000, isMeteringEnabled: true,
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.MEDIUM, linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false },
  web: { mimeType: 'audio/webm', bitsPerSecond: 64000 },
};
export async function mayRecord() {
  const p = await requestRecordingPermissionsAsync();
  if (!p.granted) throw new Error('Pick Me Owner may not use the microphone yet. Open the iPad\'s Settings, then Apps, Pick Me Owner, and allow Microphone.');
  hush();
  await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
}
