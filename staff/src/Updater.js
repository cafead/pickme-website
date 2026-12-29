// The update window ("Update now"): a clear progress bar with the percentage and megabytes while the new version
// downloads. Since 1.14 the app then installs it by itself where Android allows that (the app closes and comes back
// updated); otherwise Android's own installer opens and asks for one tap on Install.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Modal, Animated, Easing } from 'react-native';
import { C, shadow } from './theme';
import { Btn, Bar, Small, Icon } from './ui';
import { installUpdate, canAuto } from './update';

const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
export default function Updater({ update, open, onClose }) {
  const [p, setP] = useState({ f: 0, done: 0, total: 0 });
  const [state, setState] = useState('ask'); // ask | loading | ready | failed
  const [err, setErr] = useState('');
  const [how, setHow] = useState('ask'); // 'silent': installing by itself; 'ask': Android's installer is open
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (open) { setState('ask'); setP({ f: 0, done: 0, total: 0 }); setErr(''); } }, [open]);
  useEffect(() => { const a = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true })); if (state === 'loading') a.start(); return () => a.stop(); }, [state, spin]);
  if (!update) return null;
  const go = async () => {
    setState('loading'); setErr('');
    try { const r = await installUpdate(update, (f, done, total) => setP({ f, done: done || 0, total: total || 0 })); setHow(r === 'silent' ? 'silent' : 'ask'); setP((v) => ({ ...v, f: 1 })); setState('ready'); } catch (e) { setErr(e.message || 'The update could not be downloaded.'); setState('failed'); }
  };
  const pct = Math.round(p.f * 100);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={state === 'loading' ? undefined : onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: C.shade, alignItems: 'center', justifyContent: 'center', padding: 22 }}>
        <View style={{ width: '100%', backgroundColor: C.bg, borderRadius: 14, padding: 22, ...shadow, elevation: 14 }}>
          <Text style={{ fontSize: 22, fontWeight: '700', color: C.ink }}>Version {update.version || `1.${update.build}`}</Text>
          {(update.notes || []).slice(0, 6).map((x) => <Small key={x} style={{ marginTop: 4 }}>• {x}</Small>)}
          {state === 'ask' && canAuto() ? <Small style={{ marginTop: 12 }}>This phone updates by itself when nothing is open. You can also update now.</Small> : null}
          {state === 'ask' ? <Btn kind="blue" title={`${canAuto() ? 'Update now' : 'Download and update'}${update.size ? ` (${mb(update.size)})` : ''}`} style={{ marginTop: 18 }} onPress={go} /> : null}
          {state === 'loading' || state === 'ready' ? (
            <View style={{ marginTop: 18 }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginBottom: 8 }}>
                <Text style={{ fontSize: 38, fontWeight: '700', color: C.blue, flex: 1 }}>{pct}%</Text>
                {state === 'loading' ? <Animated.View style={{ marginBottom: 8, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}><Icon e="↻" color={C.blue} /></Animated.View> : null}
              </View>
              <Bar value={p.f} color={C.blue} height={8} />
              <Small style={{ marginTop: 8 }}>{state === 'ready' ? (how === 'silent' ? 'Installing by itself. The app closes for a moment and comes back updated (tap the notice "Pick Me Cafe Staff is updated" if it does not open).' : 'Downloaded. Android now asks: tap Install (or Update).') : p.total ? `${mb(p.done)} of ${mb(p.total)}. Keep the app open.` : 'Downloading… keep the app open.'}</Small>
              {state === 'ready' && how !== 'silent' ? <Btn kind="blue" title="Open the installer again" style={{ marginTop: 14 }} onPress={go} /> : null}
            </View>
          ) : null}
          {state === 'failed' ? <View style={{ marginTop: 16 }}><Small style={{ color: C.bad }}>{err}</Small><Btn kind="blue" title="Try again" style={{ marginTop: 12 }} onPress={go} /></View> : null}
          {state !== 'loading' ? <Btn kind="ghost" title={state === 'ready' ? 'Close' : 'Later'} style={{ marginTop: 6 }} onPress={onClose} /> : null}
        </View>
      </View>
    </Modal>
  );
}
