// White and gold, plus a dark version (owner, 28 Dec 2026). Every colour, space, corner and text size of the app is here;
// screens never write their own numbers (see DESIGN.md).
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const LIGHT = {
  dark: false,
  bg: '#F8F6F1', card: '#FFFFFF', side: '#FFFFFF', sunk: '#F4F0E8', line: '#EAE4D8',
  ink: '#211A13', soft: '#5E5448', faint: '#7D7264',
  gold: '#A87A1E', goldText: '#80590F', goldSoft: '#F7EED9', onGold: '#FFFFFF', goldFill: '#8E6512',
  ok: '#22724A', okSoft: '#E4F3EA', bad: '#B23A26', badSoft: '#FBE9E4', warn: '#8F5B08', warnSoft: '#FBEFD6', blue: '#2B5FA8', blueSoft: '#E6EEF9',
  shade: 'rgba(33,26,19,0.38)',
  series: ['#A87A1E', '#128463', '#7A5AA6', '#C2583B'], before: '#B9B0A2', grid: '#EFEAE0',
};
const DARK = {
  dark: true,
  bg: '#12100D', card: '#1D1915', side: '#181410', sunk: '#28231D', line: '#332D25',
  ink: '#F4EDE1', soft: '#C2B7A6', faint: '#9C907F',
  gold: '#D0A24A', goldText: '#E3BE72', goldSoft: '#33291A', onGold: '#1A140B', goldFill: '#D0A24A',
  ok: '#6CC596', okSoft: '#1B3226', bad: '#EE8069', badSoft: '#3E211A', warn: '#E8B25A', warnSoft: '#3A2D16', blue: '#8DB4F0', blueSoft: '#1D2A40',
  shade: 'rgba(0,0,0,0.6)',
  series: ['#B98A2A', '#3A9C80', '#9374C9', '#D06A4A'], before: '#6F6658', grid: '#2A251E',
};
// 4 pt steps (IBM Carbon, Microsoft Fluent). Name them, never type them.
export const S = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };
export const R = { sm: 8, md: 12, lg: 18, pill: 999 };
// Text styles: size / line. Apple's names. The serif is only for a screen's title and Arpana's quote.
export const SERIF = 'CormorantGaramond_600SemiBold';
export const SERIF_ITALIC = 'CormorantGaramond_500Medium_Italic';
export const T = {
  title: { fontFamily: SERIF, fontSize: 36, lineHeight: 42 },
  hero: { fontSize: 44, lineHeight: 52, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -1 },
  figure: { fontSize: 24, lineHeight: 30, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -0.4 },
  head: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 22 },
  strong: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  small: { fontSize: 14, lineHeight: 19 },
  tiny: { fontSize: 12, lineHeight: 16 },
};

const Ctx = createContext(null);
const KEY = 'look';
export function ThemeProvider({ children }) {
  const system = useColorScheme();
  const [look, setLook] = useState('auto'); // auto | light | dark
  useEffect(() => { AsyncStorage.getItem(KEY).then((v) => { if (v) setLook(v); }).catch(() => {}); }, []);
  const value = useMemo(() => {
    const dark = look === 'dark' || (look === 'auto' && system === 'dark');
    return { C: dark ? DARK : LIGHT, look, setLook: (v) => { setLook(v); AsyncStorage.setItem(KEY, v).catch(() => {}); } };
  }, [look, system]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useLook = () => useContext(Ctx);
export const useC = () => useContext(Ctx).C;
// const useS = styles((C) => ({ box: { backgroundColor: C.card } }));   then   const s = useS();
export function styles(make) {
  const made = new Map();
  return () => { const C = useC(); if (!made.has(C)) made.set(C, StyleSheet.create(make(C))); return made.get(C); };
}
