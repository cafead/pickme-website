import React, { useState } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { useC } from '../../core/theme';
import { imageUrl } from '../../core/api';

// Her own photo, filling its box. `instead` is drawn when there is none, or when it cannot be loaded.
export default function Photo({ uri, style, instead = null }) {
  const C = useC();
  const [bad, setBad] = useState('');
  if (!uri || bad === uri) return instead;
  return <View style={[{ backgroundColor: C.sunk, overflow: 'hidden' }, style]}><Image source={{ uri: imageUrl(uri, 960) }} contentFit="cover" transition={150} onError={() => setBad(uri)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' }} accessible={false} /></View>;
}
