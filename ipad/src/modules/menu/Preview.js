// How it looks on a customer's phone: the website's three menu looks drawn natively from public/css/site.css and menu-pop.css at
// a phone's width (390), then made smaller as a whole. The colours and sizes typed here are the website's, not this app's.
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import ShoppingCart from 'lucide-react-native/icons/shopping-cart';
import { SERIF, S, useC } from '../../core/theme';
import { imageUrl } from '../../core/api';
import { npNow } from '../../core/format';
import SitePhoto from './SitePhoto';
import { cutOf, toneOf, usePop, wordOf } from './pop';
import { hoursOf, hoursText, MARKS } from './items';

const PHONE = 390;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(String(h).slice(i, i + 2), 16) || 0);
const mix = (a, b, part) => { const x = rgb(a); const y = rgb(b); return `rgb(${x.map((v, i) => Math.round(v * part + y[i] * (1 - part))).join(',')})`; };
const clear = (h, a) => `rgba(${rgb(h).join(',')},${a})`;
const siteRs = (n) => `Rs. ${(Number(n) || 0).toLocaleString('en-IN')}`;
const Word = (p) => <Text allowFontScaling={false} {...p} />;

function Marks({ x, c, pop }) {
  if (((c.menu || {}).marks || {}).show === false) return null;
  return (x.tags || []).map((t) => {
    if (t === 'veg' || t === 'nonveg') { const col = t === 'veg' ? '#2E7D4F' : '#8E2A1E'; return <View key={t} style={pop && { padding: 2, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.92)' }}><Svg width={15} height={15} viewBox="0 0 16 16"><Rect x="1" y="1" width="14" height="14" rx="2" fill="none" stroke={col} strokeWidth="1.6" />{t === 'veg' ? <Circle cx="8" cy="8" r="3.6" fill={col} /> : <Path d="M8 4.2l3.9 7H4.1z" fill={col} />}</Svg></View>; }
    const m = MARKS.find(([id]) => id === t); if (!m) return null;
    const col = pop ? '#FFF6E6' : t === 'spicy' ? '#9B2C1F' : t === 'nuts' ? c.theme.muted : '#24693F';
    return <Word key={t} style={{ fontSize: 10.5, lineHeight: 16, paddingHorizontal: 8, borderRadius: 99, borderWidth: 1, borderColor: col, color: col, textTransform: 'uppercase', letterSpacing: 0.6 }}>{m[1]}</Word>;
  });
}
function Prices({ x, cat, c, look, tone }) {
  const T = c.theme; const pop = look === 'pop'; const small = look === 'list';
  if (x.available === false) return <Word style={{ fontSize: 14, fontStyle: 'italic', color: pop ? 'rgba(255,246,230,0.86)' : T.muted }}>Not available today</Word>;
  const h = hoursOf(x, cat); const t = npNow().toISOString().slice(11, 16); const later = h && ((h.from && t < h.from) || (h.to && t > h.to));
  return (x.prices || []).filter((p) => Number(p.price) > 0).map((p, i) => (
    <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: small ? 4 : 6, minHeight: pop ? 40 : small ? 34 : 36, paddingLeft: pop ? 13 : small ? 8 : 11, paddingRight: later && !p.whole ? 11 : 4, borderRadius: 99, borderWidth: pop ? 0 : 1, borderColor: clear(T.gold, 0.5), backgroundColor: pop ? '#FFFBF3' : T.surface, opacity: later && !p.whole ? 0.55 : 1, maxWidth: '100%' }}>
      {p.label ? <Word numberOfLines={1} style={{ flexShrink: 1, fontSize: pop ? 13 : small ? 11 : 12.5, color: pop ? '#6F5B48' : T.muted }}>{p.label}{p.note ? ` · ${p.note}` : ''}</Word> : null}
      <Word style={{ fontSize: pop ? 13 : small ? 11.5 : 12.5, fontWeight: '500', color: pop ? '#3B2A1A' : T.ink }}>{siteRs(p.price)}</Word>
      {later && !p.whole ? null : <View style={{ minWidth: pop ? 30 : 26, height: pop ? 30 : small ? 24 : 28, borderRadius: 15, flexDirection: 'row', gap: 5, paddingHorizontal: p.whole && !small ? 10 : 0, alignItems: 'center', justifyContent: 'center', backgroundColor: pop ? tone[0] : T.button || T.accent }}>{p.whole ? <ShoppingCart size={13} color="#FFFFFF" /> : null}{p.whole && small ? null : <Word style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '500' }}>{p.whole ? 'Pre-order' : '+'}</Word>}</View>}
    </View>));
}
export function SiteItem({ x, cat, c, look, pop, n = 0 }) {
  const T = c.theme; const off = x.available === false; const h = hoursOf(x, cat); const photo = Boolean(x.image);
  const name = x.name || 'Name of the item';
  const badge = (st) => (x.badge ? <Word style={[{ fontSize: 10, lineHeight: 16, letterSpacing: 1, textTransform: 'uppercase', paddingHorizontal: 9, paddingVertical: 1, borderRadius: 99, borderWidth: 1, borderColor: clear(T.gold, 0.5), backgroundColor: mix(T.gold, T.surface, 0.26), color: T.ink, overflow: 'hidden' }, st]}>{x.badge}</Word> : null);
  const served = (color) => (h ? <Word style={{ fontSize: 12.5, color }}>Served {hoursText(h)}</Word> : null);
  const row = { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 };
  if (look === 'pop') {
    const tone = toneOf(pop, x, n); const cut = cutOf(pop, x);
    return (
      <View style={{ marginTop: photo ? 36 : 0, borderRadius: 28, minHeight: photo ? 176 : 120, opacity: off ? 0.75 : 1 }}>
        <LinearGradient colors={[tone[1], tone[0]]} start={{ x: 0.9, y: 0 }} end={{ x: 0.35, y: 0.75 }} style={[StyleSheet.absoluteFill, { borderRadius: 28, overflow: 'hidden', justifyContent: 'center' }]}><View style={{ width: 900, marginLeft: 12, marginBottom: 20 }}><Word style={{ fontFamily: SERIF, fontSize: 101, lineHeight: 110, color: '#000000', opacity: 0.2 }}>{wordOf(pop, name)}</Word></View></LinearGradient>
        {photo ? <View style={{ position: 'absolute', zIndex: 2, right: 24, top: -40, width: '42%', height: 166, justifyContent: 'flex-end', alignItems: 'center', opacity: off ? 0.7 : 1 }}>{cut ? <Image source={imageUrl(cut.src)} contentFit="contain" contentPosition="bottom" style={{ width: '100%', height: '100%' }} /> : <LinearGradient colors={['#FFF8E8', T.gold, '#FFF8E8']} style={{ width: 142, height: 142, borderRadius: 71, padding: 4 }}><SitePhoto uri={x.image} crops={c.crops} style={{ flex: 1, borderRadius: 67 }} w={320} /></LinearGradient>}</View> : null}
        <View style={{ flex: 1, padding: 16, paddingTop: 18, gap: 12, justifyContent: 'space-between' }}>
          <View style={{ width: photo ? '50%' : '100%', minHeight: photo ? 104 : 60, gap: 5, alignItems: 'flex-start' }}>{badge({ backgroundColor: '#FFF6E6', borderColor: 'transparent', color: '#3B2A1A' })}<View style={row}><Word style={{ fontFamily: SERIF, fontSize: 22, lineHeight: 24, color: '#FFF6E6' }}>{name}</Word><Marks x={x} c={c} pop /></View>{x.desc ? <Word numberOfLines={2} style={{ fontSize: 13.8, lineHeight: 18.5, color: 'rgba(255,246,230,0.84)' }}>{x.desc}</Word> : null}{served('#FFE2A0')}</View>
          <View style={[row, { gap: 8 }]}><Prices x={x} cat={cat} c={c} look={look} tone={tone} /></View>
        </View>
      </View>
    );
  }
  if (look === 'cards') {
    return (
      <View style={{ borderRadius: Number(T.radius) || 18, borderWidth: 1, borderColor: clear(T.gold, 0.5), backgroundColor: T.surface, overflow: 'hidden' }}>
        <View><SitePhoto uri={x.image} crops={c.crops} style={{ width: '100%', aspectRatio: 1.6, opacity: off ? 0.6 : 1 }} w={640} /><LinearGradient colors={[clear(T.surface, 0), T.surface]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '30%' }} />{badge({ position: 'absolute', top: 12, left: 12, backgroundColor: T.ink, borderColor: T.ink, color: T.bg })}</View>
        <View style={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16, gap: 8 }}><View style={row}><Word style={{ fontFamily: SERIF, fontSize: 21, lineHeight: 23, color: off ? T.muted : T.ink }}>{name}</Word><Marks x={x} c={c} /></View>{x.desc ? <Word style={{ fontSize: 14.7, lineHeight: 22, color: T.muted }}>{x.desc}</Word> : null}{served(T.accent)}<View style={[row, { paddingTop: 6 }]}><Prices x={x} cat={cat} c={c} look={look} /></View></View>
      </View>
    );
  }
  return (
    <View style={{ borderRadius: 46, padding: 3, margin: -3, backgroundColor: clear(T.gold, 0.1) }}>
      <LinearGradient colors={[T.surface, mix(T.gold, T.surface, 0.07)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.4 }} style={{ flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 86, borderRadius: 43, borderWidth: 1, borderColor: clear(T.gold, 0.72), paddingRight: 12, paddingLeft: photo ? 0 : 22 }}>
        {photo ? <LinearGradient colors={['#F4E6C4', T.gold, '#9C7A3C', '#F4E6C4']} style={{ width: 86, height: 86, borderRadius: 43, padding: 3, margin: -1 }}><SitePhoto uri={x.image} crops={c.crops} style={{ flex: 1, borderRadius: 40, borderWidth: 2, borderColor: T.surface, opacity: off ? 0.7 : 1 }} w={320} /></LinearGradient> : null}
        <View style={{ flex: 1, gap: 7, paddingVertical: 10 }}><View style={row}><Word numberOfLines={2} style={{ flexShrink: 1, fontFamily: SERIF, fontSize: 18, lineHeight: 20, color: off ? T.muted : T.ink }}>{name}</Word><Marks x={x} c={c} />{badge()}</View>{served(T.accent)}<View style={[row, { gap: 5 }]}><Prices x={x} cat={cat} c={c} look={look} /></View></View>
      </LinearGradient>
    </View>
  );
}
// A phone with the section's name and its items; `rows` = [{ x, cat }].
export default function Phone({ c, rows, look, title, tall, style }) {
  const C = useC();
  const pop = usePop(look === 'pop');
  const [w, setW] = useState(0); const [h, setH] = useState(0);
  const T = c.theme; const k = w / PHONE; // in the dark version a little dimmer, like every photo
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`How it looks on a phone: ${title}`} onLayout={(e) => setW(e.nativeEvent.layout.width)} style={[{ width: '100%', maxWidth: PHONE, alignSelf: 'center', height: Math.min(h * k, tall || 9999) || 200, borderRadius: 30, borderWidth: 5, borderColor: C.line, overflow: 'hidden', backgroundColor: T.bg }, C.dark && { opacity: C.photo }, style]}>
      {w ? (
        <View pointerEvents="none" onLayout={(e) => setH(e.nativeEvent.layout.height)} style={{ position: 'absolute', left: 0, top: 0, width: PHONE, transform: [{ scale: k }], transformOrigin: 'top left', paddingHorizontal: 16, paddingTop: 18, paddingBottom: 26, gap: 16 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'center' }}><Word numberOfLines={1} style={{ backgroundColor: T.accent, color: '#FFFFFF', fontSize: 16, lineHeight: 24, paddingHorizontal: 18, paddingVertical: 9, borderRadius: 21, overflow: 'hidden' }}>{title}</Word></View>
          {rows.length ? <View style={{ gap: look === 'list' ? S.md : S.lg }}>{rows.map(({ x, cat }, i) => <SiteItem key={x.id || i} x={x} cat={cat} c={c} look={look} pop={pop} n={i} />)}</View> : <Word style={{ textAlign: 'center', color: T.muted, fontSize: 16 }}>Nothing here yet</Word>}
        </View>
      ) : null}
    </View>
  );
}
