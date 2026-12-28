// A photo exactly as the website draws it (.pic in public/css/site.css, crops in public/js/app.js). The position and zoom belong
// to the photo's address, in content.crops: x and y are the part of the photo that stays in place (0 to 100), z the zoom (0.3 to
// 4), fit 'contain' = the whole photo. Zoomed out or whole, the empty part of the frame is a soft copy of the same photo.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useC } from '../../core/theme';
import { imageUrl } from '../../core/api';
import { Icons as I } from '../../ui';

export const ZMIN = 0.3, ZMAX = 4;
const clamp = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
export const cropOf = (crops, url) => { const k = (crops || {})[url] || {}; return { x: clamp(k.x, 0, 100, 50), y: clamp(k.y, 0, 100, 50), z: clamp(k.z, ZMIN, ZMAX, 1), fit: k.fit === 'contain' ? 'contain' : 'cover' }; };
const needsFill = (k) => k.fit === 'contain' || k.z < 1;
export const photoUrl = (u, w) => (/^https:\/\/images\.unsplash\.com\/[^?]+\?/.test(u || '') ? u.replace(/([?&]w=)\d+/, `$1${w}`) : imageUrl(u, w));

export default function SitePhoto({ uri, crops, crop, style, w = 640, onSize, label }) {
  const C = useC();
  if (!uri) return <View style={[{ backgroundColor: C.sunk, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, style]}><I.Image size={20} color={C.faint} strokeWidth={1.6} /></View>;
  const k = crop || cropOf(crops, uri);
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: C.sunk }, style]} accessible={Boolean(label)} accessibilityLabel={label} accessibilityRole={label ? 'image' : undefined}>
      {needsFill(k) ? <Image source={photoUrl(uri, 160)} contentFit="cover" blurRadius={26} style={{ position: 'absolute', left: '-18%', right: '-18%', top: '-18%', bottom: '-18%' }} /> : null}
      <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', transform: [{ scale: k.z }], transformOrigin: `${k.x}% ${k.y}%` }]}>
        <Image source={photoUrl(uri, w)} contentFit={k.fit} contentPosition={{ left: `${k.x}%`, top: `${k.y}%` }} style={StyleSheet.absoluteFill} onLoad={onSize ? (e) => onSize(e.source) : undefined} accessibilityIgnoresInvertColors />
      </View>
    </View>
  );
}
