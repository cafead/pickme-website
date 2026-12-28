// Recording a voice message, four minutes at most.
import { useEffect, useRef, useState } from 'react';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';

const KIND = { ...RecordingPresets.HIGH_QUALITY, sampleRate: 22050, numberOfChannels: 1, bitRate: 64000 };
export function useRecorder() {
  const r = useAudioRecorder(KIND);
  const state = useAudioRecorderState(r, 500);
  const [on, setOn] = useState(false);
  const from = useRef(0);
  const quiet = () => setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
  const start = async () => {
    const p = await AudioModule.requestRecordingPermissionsAsync();
    if (!p.granted) throw new Error('Pick Me Owner may not use the microphone yet. Open the iPad\'s Settings, then Apps, Pick Me Owner, and allow Microphone.');
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await r.prepareToRecordAsync(); r.record(); from.current = Date.now(); setOn(true);
  };
  const stop = async () => {
    const dur = Math.round((Date.now() - from.current) / 1000);
    await r.stop().catch(() => {}); quiet(); setOn(false);
    return dur < 1 || !r.uri ? null : { uri: r.uri, dur: Math.min(240, dur) };
  };
  const cancel = async () => { await r.stop().catch(() => {}); quiet(); setOn(false); };
  const secs = Math.floor((state.durationMillis || 0) / 1000);
  useEffect(() => { if (on && secs >= 240) r.pause(); }, [on, secs, r]);
  return { on, secs, start, stop, cancel };
}
