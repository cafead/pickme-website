import React, { useState } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { BASE, authHeader } from '../../core/api';
import { useC } from '../../core/theme';
import { Icons } from '../../ui';

// One made picture. They are private, so each is fetched with the iPad's sign-in (the kit's Pic cannot do that).
export default function Shot({ url, ratio, style, fit = 'cover', label, bare }) {
  const C = useC();
  const [bad, setBad] = useState('');
  const box = [{ width: '100%', ...(ratio ? { aspectRatio: ratio } : {}), backgroundColor: bare ? 'transparent' : C.sunk, overflow: 'hidden' }, style];
  if (!url || bad === url) return <View style={[box, { alignItems: 'center', justifyContent: 'center' }]}><Icons.Image size={26} color={C.faint} strokeWidth={1.6} /></View>;
  const uri = /^(file|blob|data):/.test(url) ? url : BASE + url;
  return <View style={box}><Image source={{ uri, headers: uri.startsWith(BASE) ? authHeader() : undefined }} recyclingKey={url} contentFit={fit} transition={150} onError={() => setBad(url)} style={{ width: '100%', height: '100%' }} accessibilityLabel={label} accessible={Boolean(label)} /></View>;
}
