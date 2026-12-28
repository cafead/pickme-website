// What a message can carry besides words: photos, a file, a voice message, a place, the card of a link.
import React, { useEffect, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import { act, Press, Txt, Icons as I } from '../../ui';
import { R, S, styles, useC } from '../../core/theme';
import { get, imageUrl } from '../../core/api';
import { maps, openUrl, shareFromServer } from '../../core/out';
import { FileSpreadsheet } from './icons';
import { dur, size } from './words';
import { nextRate, play, seek, useVoice } from './voice';

const PIC_W = 280;
const src = (p) => imageUrl(p.url || p.uri);
// One photo in its own shape, two to four in a square grid, the rest counted on the fourth.
export function Photos({ pics, onOpen }) {
  const s = useS(); const C = useC();
  const there = pics.filter((p) => !p.gone);
  if (!there.length) return <View style={s.gone}><I.Image size={18} color={C.faint} /><Txt t="small" c="faint">{pics.length > 1 ? 'The photos were' : 'The photo was'} removed (kept for a few days only)</Txt></View>;
  const one = there.length === 1; const half = (PIC_W - 3) / 2;
  const ratio = one && there[0].w && there[0].h ? Math.max(0.6, Math.min(1.8, there[0].w / there[0].h)) : 4 / 3;
  return (
    <View style={{ width: PIC_W, flexDirection: 'row', flexWrap: 'wrap', gap: S.xs, borderRadius: R.md, overflow: 'hidden' }}>
      {there.slice(0, 4).map((p, n) => (
        <Press key={p.url || p.uri} still label={one ? 'Photo, open' : `Photo ${n + 1} of ${there.length}, open`} role="imagebutton" onPress={() => onOpen(there, n)}
          style={{ width: one || (there.length === 3 && n === 0) ? PIC_W : half, height: one ? PIC_W / ratio : half, backgroundColor: C.sunk }}>
          <Image source={{ uri: src(p) }} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityIgnoresInvertColors />
          {n === 3 && there.length > 4 ? <View style={[StyleSheet.absoluteFill, s.more]}><Txt t="figure" c="#FFFFFF">+{there.length - 4}</Txt></View> : null}
        </Press>
      ))}
    </View>
  );
}
export function FileCard({ file }) {
  const s = useS(); const C = useC();
  const Icon = /\.(xlsx?|csv)$/i.test(file.name) ? FileSpreadsheet : I.FileText;
  const open = () => act(() => (Platform.OS === 'web' ? openUrl(imageUrl(file.url)) : shareFromServer(`${file.url}?n=${encodeURIComponent(file.name)}`, file.name)));
  return (
    <Press still disabled={!file.url} label={`File ${file.name}, ${file.gone ? 'removed' : `${size(file.size)}, open or save`}`} onPress={open} style={s.card}>
      <View style={s.icon}><Icon size={20} color={C.goldText} strokeWidth={1.9} /></View>
      <View style={{ flex: 1 }}><Txt t="small" numberOfLines={2} style={{ fontWeight: '600' }}>{file.name}</Txt><Txt t="tiny" c="soft">{file.gone ? 'Removed after a few days' : size(file.size)}</Txt></View>
    </Press>
  );
}
export function Voice({ voice }) {
  const s = useS(); const C = useC(); const v = useVoice();
  const url = voice.url || voice.uri; const on = v.url === url;
  const long = (on && v.dur) || voice.dur || 0; const part = on && long ? Math.min(1, v.at / long) : 0;
  const [w, setW] = useState(1);
  if (voice.gone) return <View style={s.gone}><I.Mic size={18} color={C.faint} /><Txt t="small" c="faint">The voice message was removed (kept for a few days only)</Txt></View>;
  const Icon = on && v.playing ? I.Pause : I.Play;
  return (
    <View style={s.voice}>
      <Press label={on && v.playing ? 'Pause' : `Play the voice message, ${dur(voice.dur)}`} onPress={() => act(() => play(url))} style={s.play}><Icon size={20} color={C.onGold} fill={C.onGold} strokeWidth={1.5} /></Press>
      <Press still role="adjustable" label="Place in the voice message" hitSlop={8} onLayout={(e) => setW(e.nativeEvent.layout.width)} onPress={(e) => on && seek(Math.max(0, Math.min(1, e.nativeEvent.locationX / w)))} style={{ flex: 1, height: 32, justifyContent: 'center' }}>
        <View pointerEvents="none" style={s.track}><View style={[s.done, { width: `${part * 100}%` }]} /></View>
        <View pointerEvents="none" style={[s.knob, { left: part * (w - 12) }]} />
      </Press>
      <Txt t="tiny" c="soft" style={{ width: 32, fontVariant: ['tabular-nums'] }}>{dur(on && (v.playing || v.at) ? v.at : voice.dur)}</Txt>
      <Press label={`Speed ${v.rate}, change`} hitSlop={8} onPress={nextRate} style={s.rate}><Txt t="tiny" style={{ fontWeight: '700' }}>{v.rate}x</Txt></Press>
    </View>
  );
}
export function Place({ loc }) {
  const s = useS(); const C = useC();
  return (
    <Press still label={`Place: ${loc.label || 'shared location'}, open in Maps`} onPress={() => act(() => maps(loc.lat, loc.lng))} style={s.card}>
      <View style={s.icon}><I.MapPin size={20} color={C.goldText} strokeWidth={1.9} /></View>
      <View style={{ flex: 1 }}><Txt t="small" numberOfLines={2} style={{ fontWeight: '600' }}>{loc.label || 'Shared location'}</Txt><Txt t="tiny" c="soft">Open in Maps</Txt></View>
    </Press>
  );
}
const cards = new Map(); // a link is asked for once
export function LinkCard({ url }) {
  const s = useS(); const [p, setP] = useState(null); const live = useRef(true);
  useEffect(() => {
    live.current = true;
    if (!cards.has(url)) cards.set(url, get(`/api/link-preview?u=${encodeURIComponent(url)}`).then((r) => r.preview).catch(() => { cards.delete(url); return null; }));
    cards.get(url).then((r) => { if (live.current) setP(r); });
    return () => { live.current = false; };
  }, [url]);
  if (!p) return null;
  return (
    <Press still label={`Link: ${p.title || p.host}`} role="link" onPress={() => act(() => openUrl(p.url || url))} style={s.link}>
      {p.image ? <Image source={{ uri: p.image }} style={{ width: '100%', height: 130 }} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
      <View style={{ padding: S.md, gap: S.xxs }}><Txt t="tiny" c="faint">{p.host}</Txt><Txt t="small" numberOfLines={2} style={{ fontWeight: '600' }}>{p.title || url}</Txt>{p.desc ? <Txt t="tiny" c="soft" numberOfLines={2}>{p.desc}</Txt> : null}</View>
    </Press>
  );
}
const useS = styles((C) => ({
  gone: { flexDirection: 'row', alignItems: 'center', gap: S.sm, padding: S.sm, maxWidth: PIC_W },
  more: { backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }, // over a photo in both looks
  card: { width: PIC_W, flexDirection: 'row', alignItems: 'center', gap: S.md, padding: S.md, minHeight: 60, borderRadius: R.md, backgroundColor: C.bg },
  icon: { width: 38, height: 38, borderRadius: R.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: C.goldSoft },
  voice: { width: PIC_W, flexDirection: 'row', alignItems: 'center', gap: S.sm, padding: S.xs },
  play: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: C.goldFill },
  track: { height: 4, borderRadius: 2, backgroundColor: C.before, overflow: 'hidden' }, done: { height: 4, backgroundColor: C.goldText },
  knob: { position: 'absolute', width: 12, height: 12, borderRadius: R.sm, backgroundColor: C.goldText },
  rate: { minWidth: 36, height: 26, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  link: { minWidth: PIC_W, alignSelf: 'stretch', borderRadius: R.md, overflow: 'hidden', backgroundColor: C.bg },
}));
