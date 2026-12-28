// A picture from the studio's own files (they need the owner's sign-in), from the website, or drawn by the studio page.
import React, { useState } from 'react';
import { Image, View } from 'react-native';
import { R, useC } from '../../core/theme';
import { BASE, authHeader, imageUrl } from '../../core/api';
import { Icons as I } from '../../ui';
import { useLink, usePicture } from './link';

const from = (uri) => (!uri ? null : /^(data|blob|https?|file):/.test(uri) ? { uri } : uri.startsWith('/api/') ? { uri: BASE + uri, headers: authHeader() } : { uri: imageUrl(uri, 320) });
export function Thumb({ uri, icon: Icon = I.Image, fit = 'cover', style, label, plain }) {
  const C = useC();
  const ready = useLink('ready'); // the browser copy may load private pictures only after the page has signed in
  const pic = usePicture(uri);
  const [bad, setBad] = useState('');
  const key = `${pic}|${ready}`, src = bad === key ? null : from(pic);
  return (
    <View style={[{ backgroundColor: plain ? 'transparent' : C.sunk, borderRadius: R.sm, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, style]} accessible={Boolean(label)} accessibilityLabel={label}>
      {src ? <Image key={key} source={src} resizeMode={fit} onError={() => setBad(key)} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, width: '100%', height: '100%' }} accessibilityIgnoresInvertColors /> : <Icon size={24} color={C.faint} strokeWidth={1.5} />}
    </View>
  );
}
