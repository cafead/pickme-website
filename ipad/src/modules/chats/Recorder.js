// The microphone. Hold it and speak, let go and it is sent; slide to the left to throw it away. A short tap keeps it
// recording with both hands free, then Send or Delete. `children` = the typing box, which gives its place to the recording.
import React, { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { act, IconBtn, Press, toast, Txt, Icons as I } from '../../ui';
import { R, S, styles, useC } from '../../core/theme';
import { done as buzz } from '../../core/haptic';
import { dur } from './words';
import { LONGEST, RECORDING, mayRecord } from './voice';

const THROW = -90; const BARS = 34;
export default function Recorder({ children, onVoice, idle, quiet }) {
  const C = useC(); const s = useS();
  const rec = useAudioRecorder(RECORDING); const now = useAudioRecorderState(rec, 110);
  const [mode, setMode] = useState(''); // '' | hold | free
  const [far, setFar] = useState(false);
  const run = useRef({ on: false, began: 0, let: false, x: 0 }); const bars = useRef([]);
  const sec = now.durationMillis / 1000; const full = sec >= LONGEST;

  const start = async () => {
    const r = run.current; if (r.on || Date.now() < quiet.current) return;
    Object.assign(r, { on: true, began: 0, let: false, x: 0 }); bars.current = []; setFar(false); setMode('hold');
    const ok = await act(async () => { await mayRecord(); await rec.prepareToRecordAsync(); rec.record({ forDuration: LONGEST + 1 }); });
    if (!ok) { r.on = false; setMode(''); return; }
    r.began = Date.now(); buzz();
    if (r.let) setMode('free'); // the finger left while the iPad asked for the microphone
  };
  const end = async (keep) => {
    const r = run.current; if (!r.on || !r.began) return;
    const long = Math.min(LONGEST, (Date.now() - r.began) / 1000);
    r.on = false; r.began = 0; setMode('');
    await rec.stop().catch(() => {});
    setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {}); // else every other sound stays on the recording route
    if (!keep) return;
    if (!rec.uri) { toast('The recording did not work. Try it once more.', 'bad'); return; }
    onVoice({ uri: rec.uri, dur: Math.max(1, Math.round(long)), name: 'voice.m4a', type: 'audio/mp4' });
  };
  const letGo = () => {
    const r = run.current; if (!r.on || mode === 'free') return;
    if (!r.began) { r.let = true; return; }
    if (r.x <= THROW) end(false); else if (Date.now() - r.began < 600) setMode('free'); else end(true);
  };
  // It sits on a plain view around the button: in a browser a button never hears a finger that slid off it.
  // One gesture for as long as this shows: made anew while a finger is down, it would never hear the finger leave.
  const does = useRef({}); does.current = { start, letGo, slide: (x) => { run.current.x = x; setFar(x <= THROW); } };
  const touch = useMemo(() => Gesture.Pan().minDistance(0).shouldCancelWhenOutside(false).runOnJS(true).onBegin(() => does.current.start()).onUpdate((e) => does.current.slide(e.translationX)).onFinalize(() => does.current.letGo()), []);

  if (mode && now.isRecording && now.metering !== undefined) { bars.current.push(Math.max(0.12, Math.min(1, (now.metering + 55) / 50))); if (bars.current.length > BARS) bars.current.shift(); }
  return (
    <View style={s.row}>
      {mode ? (
        <View style={s.box} accessibilityLiveRegion="polite">
          {mode === 'free' ? <IconBtn icon={I.Trash2} label="Throw the recording away" color={C.bad} onPress={() => end(false)} testID="voice-drop" /> : <View style={s.dot} />}
          <Txt t="strong" style={{ width: 48, fontVariant: ['tabular-nums'] }}>{dur(Math.min(LONGEST, sec))}</Txt>
          <View style={s.bars}>{bars.current.map((v, n) => <View key={n} style={{ width: 3, height: 24 * v, borderRadius: 2, backgroundColor: far ? C.bad : C.gold }} />)}</View>
          <Txt t="small" c={far ? 'bad' : full ? 'warn' : 'soft'} numberOfLines={1}>{full ? 'Four minutes, the longest' : mode === 'free' ? 'Recording' : far ? 'Let go to delete' : 'Slide left to delete'}</Txt>
        </View>
      ) : children}
      {mode === 'free' ? <Press label="Send the voice message" onPress={() => end(true)} testID="voice-send" style={s.send}><I.ArrowUp size={22} color={C.onGold} strokeWidth={2.4} /></Press> : idle || mode ? (
        <GestureDetector gesture={touch}>
          <View collapsable={false}><View accessible accessibilityRole="button" accessibilityLabel="Record a voice message" accessibilityHint="Starts at once. Send and Delete buttons come up." onAccessibilityTap={async () => { await start(); if (run.current.on) setMode('free'); }} testID="mic" style={[s.mic, mode && s.send]}>
            <I.Mic size={22} color={mode ? C.onGold : C.soft} strokeWidth={1.9} />
          </View></View>
        </GestureDetector>
      ) : null}
    </View>
  );
}
const useS = styles((C) => ({
  row: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: S.xs },
  box: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: S.sm, backgroundColor: C.sunk, borderRadius: R.pill, paddingHorizontal: S.md, overflow: 'hidden' },
  dot: { width: 10, height: 10, borderRadius: R.pill, backgroundColor: C.bad },
  bars: { flex: 1, height: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: S.xs, overflow: 'hidden' },
  mic: { width: 44, height: 44, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center' }, send: { width: 44, height: 44, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: C.goldFill },
}));
