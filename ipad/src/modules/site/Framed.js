// A photo in its frame, drawn exactly as the website does it (site.css ".pic"): moved with x and y, zoomed with z, or shown
// whole with a soft copy of itself around it (plain = without that copy: a logo, a QR).
import React, { useEffect, useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { Image as Soft } from 'expo-image';
import { imageUrl } from '../../core/api';
import { useC } from '../../core/theme';
import { Icons as I } from '../../ui';

export const NORMAL = { x: 50, y: 50, z: 1, fit: 'cover' };
export const small = (u, w) => (/images\.unsplash\.com/.test(u) && /[?&]w=\d+/.test(u) ? u.replace(/([?&]w=)\d+/, `$1${w}`) : imageUrl(u, w));
const sizes = new Map();
function useSize(uri) {
  const [s, setS] = useState(sizes.get(uri));
  useEffect(() => {
    let on = true;
    setS(sizes.get(uri));
    if (uri && !sizes.has(uri)) Image.getSize(uri, (w, h) => { sizes.set(uri, { w, h }); if (on) setS({ w, h }); }, () => {});
    return () => { on = false; };
  }, [uri]);
  return s;
}
export default function Framed({ uri, crop, ratio = 1.5, style, radius = 12, arch, plain, onLayout }) {
  const C = useC();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [bad, setBad] = useState('');
  const src = uri ? small(uri, 960) : '';
  const nat = useSize(src);
  const k = { ...NORMAL, ...crop };
  const seat = (e) => { const { width, height } = e.nativeEvent.layout; setBox({ w: width, h: height }); if (onLayout) onLayout(width, height); };
  const frame = [{ width: '100%', aspectRatio: ratio, borderRadius: radius, overflow: 'hidden', backgroundColor: C.sunk, alignItems: 'center', justifyContent: 'center' }, arch && { borderTopLeftRadius: 999, borderTopRightRadius: 999 }, style];
  if (!uri || bad === src) return <View style={frame} onLayout={seat}><I.Image size={28} color={C.faint} strokeWidth={1.5} /></View>;
  const scale = nat && box.w ? (k.fit === 'contain' ? Math.min : Math.max)(box.w / nat.w, box.h / nat.h) : 0;
  const w = scale * (nat ? nat.w : 0); const h = scale * (nat ? nat.h : 0);
  return (
    <View style={frame} onLayout={seat}>
      {!plain && (k.fit === 'contain' || k.z < 1) ? <Soft source={{ uri: small(uri, 160) }} blurRadius={18} contentFit="cover" style={{ position: 'absolute', left: '-10%', top: '-10%', width: '120%', height: '120%', opacity: 0.9, ...(Platform.OS === 'web' ? { filter: 'blur(18px)' } : {}) }} /> : null}
      <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden', transform: [{ scale: k.z }], transformOrigin: `${k.x}% ${k.y}%` }}>
        <Image source={{ uri: src }} onError={() => setBad(src)} accessibilityIgnoresInvertColors resizeMode={scale ? 'stretch' : 'cover'} style={scale ? { position: 'absolute', width: w, height: h, left: ((box.w - w) * k.x) / 100, top: ((box.h - h) * k.y) / 100 } : { width: '100%', height: '100%' }} />
      </View>
    </View>
  );
}
