// Photos over the whole screen: slide between them, pinch or tap twice to come closer, save or share.
import React, { useRef, useState } from 'react';
import { FlatList, Image, Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { act, IconBtn, ToastHost, Txt, Icons as I } from '../../ui';
import { S } from '../../core/theme';
import { LockCover } from '../../core/lock';
import Layer from '../../core/layer';
import { imageUrl } from '../../core/api';
import { shareFromServer } from '../../core/out';

// Black and white in both looks: a photo is judged against black.
const BLACK = '#000000'; const WHITE = '#FFFFFF'; const BAND = 'rgba(0,0,0,0.5)';
function Photo({ p, width, height }) {
  const ref = useRef(null); const last = useRef(0); const near = useRef(false);
  const tap = (e) => {
    const now = Date.now(); const { locationX: x, locationY: y } = e.nativeEvent;
    if (now - last.current < 300 && Platform.OS === 'ios' && ref.current) { const w = width / 2.5; const h = height / 2.5; ref.current.scrollResponderZoomTo(near.current ? { x: 0, y: 0, width, height, animated: true } : { x: x - w / 2, y: y - h / 2, width: w, height: h, animated: true }); near.current = !near.current; }
    last.current = now;
  };
  return (
    <ScrollView ref={ref} style={{ width, height }} contentContainerStyle={{ width, height }} maximumZoomScale={4} minimumZoomScale={1} centerContent bouncesZoom showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false}>
      <Pressable onPress={tap} accessibilityRole="image" accessibilityLabel="Photo"><Image source={{ uri: imageUrl(p.url || p.uri) }} style={{ width, height }} resizeMode="contain" accessibilityIgnoresInvertColors /></Pressable>
    </ScrollView>
  );
}
export default function Viewer({ pics, start = 0, onClose }) {
  const { width, height } = useWindowDimensions(); const [n, setN] = useState(start); const list = useRef(null);
  const move = (to) => { setN(to); list.current.scrollToIndex({ index: to, animated: true }); };
  const p = pics[n];
  return (
    <Layer open animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape', 'portrait-upside-down', 'landscape-left', 'landscape-right']}>
      <View style={{ flex: 1, backgroundColor: BLACK }} accessibilityViewIsModal onAccessibilityEscape={onClose}>
        <FlatList ref={list} key={width} data={pics} horizontal pagingEnabled initialScrollIndex={n} getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })} keyExtractor={(q) => q.url || q.uri}
          onMomentumScrollEnd={(e) => setN(Math.round(e.nativeEvent.contentOffset.x / width))} showsHorizontalScrollIndicator={false} renderItem={({ item }) => <Photo p={item} width={width} height={height} />} />
        <SafeAreaView edges={['top', 'left', 'right']} pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: BAND, flexDirection: 'row', alignItems: 'center', padding: S.sm, gap: S.sm }}>
          <IconBtn icon={I.X} label="Close the photo" color={WHITE} onPress={onClose} testID="viewer-close" />
          <Txt t="small" c={WHITE} center style={{ flex: 1 }}>{pics.length > 1 ? `${n + 1} of ${pics.length}` : ''}</Txt>
          {pics.length > 1 ? <><IconBtn icon={I.ChevronLeft} label="Photo before" color={WHITE} disabled={!n} onPress={() => move(n - 1)} /><IconBtn icon={I.ChevronRight} label="Next photo" color={WHITE} disabled={n === pics.length - 1} onPress={() => move(n + 1)} /></> : null}
          {p && p.url ? <IconBtn icon={I.Share} label="Save or share this photo" color={WHITE} onPress={() => act(() => shareFromServer(p.url, `Pick Me photo.${p.url.split('?')[0].split('.').pop()}`))} /> : null}
        </SafeAreaView>
        <ToastHost />
        <LockCover />
      </View>
    </Layer>
  );
}
