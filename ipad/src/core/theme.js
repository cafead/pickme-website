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
  ok: '#22724A', okSoft: '#E4F3EA', bad: '#B23A26', badSoft: '#FBE9E4', warn: '#8F5B08', warnSoft: '#FBEFD6', blue: '#2B5FA8', blues: ['#2B5FA8', '#6B93CC', '#A3BDE0'], blueSoft: '#E6EEF9',
  shade: 'rgba(33,26,19,0.38)', edge: '#EAE4D8', photo: 1, paper: 1,
  knob: '#FFFFFF', onInk: '#FFFFFF', okOnInk: '#9AD8B4', badOnInk: '#F0A08F', bar: '#E3CD9C',
  series: ['#A87A1E', '#128463', '#7A5AA6', '#C2583B'], before: '#B9B0A2', grid: '#EFEAE0',
};
// The dark version follows the post Dipendra chose for it (28 Dec 2026, "9 ways to make your dark mode look less generic"), kept in
// gold: black with a dark green tint; what is closer is lighter (page, card, and UP for a panel over the page); the side list
// darker than the page; soft green and red; words at about 90% white and one step thinner (`thin`); photos a little dimmer (`photo`);
// a light upper edge on cards (`edge`); and on the homepage the colour of the day's photo behind the heading (kit's Screen, `wash`).
const DARK = {
  dark: true,
  bg: '#0C1512', card: '#14201B', side: '#08100D', sunk: '#1D2B25', line: '#25342D', edge: '#35473F',
  ink: '#E6E8E3', soft: '#B1BAB2', faint: '#8A968E',
  gold: '#CDA557', goldText: '#DDBD7C', goldSoft: '#2C2A19', onGold: '#17150C', goldFill: '#CDA557',
  ok: '#86BF9F', okSoft: '#1A3428', bad: '#DD9382', badSoft: '#3A2520', warn: '#DDB26C', warnSoft: '#342C19', blue: '#9BB9DA', blues: ['#9BB9DA', '#6F8FB4', '#4B6A8E'], blueSoft: '#1B2C39',
  shade: 'rgba(3,8,6,0.62)', photo: 0.88, paper: 0.72,
  knob: '#FFFFFF', onInk: '#FFFFFF', okOnInk: '#9AD8B4', badOnInk: '#F0A08F', bar: '#5A4A2C',
  series: ['#B98A2A', '#3A9C80', '#9374C9', '#D06A4A'], before: '#64716A', grid: '#1E2B25',
};
// A panel over the page (kit's Sheet) wears these: the same colours, one step nearer to the light.
const UP = { ...DARK, bg: '#17241F', card: '#1F2E28', sunk: '#293A33', line: '#32443C', edge: '#43584E', grid: '#293A33', goldSoft: '#38341F', okSoft: '#22402F', badSoft: '#472D26', warnSoft: '#41361F', blueSoft: '#243745' };

// 4 pt steps (IBM Carbon, Microsoft Fluent). Name them, never type them.
export const S = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };
export const R = { xs: 4, sm: 8, md: 12, lg: 18, pill: 999 };
// Text styles: size / line. Apple's names. The serif is only for a screen's title and Arpana's quote.
export const SERIF = 'CormorantGaramond_600SemiBold';
export const SERIF_ITALIC = 'CormorantGaramond_500Medium_Italic';
export const T = {
  title: { fontFamily: SERIF, fontSize: 36, lineHeight: 42 },
  hero: { fontSize: 44, lineHeight: 52, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -1 },
  figure: { fontSize: 24, lineHeight: 30, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -0.4 },
  figureSmall: { fontSize: 20, lineHeight: 26, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -0.2 }, // several beside each other
  name: { fontFamily: SERIF, fontSize: 28, lineHeight: 34 }, // the app's own name, an idea's name
  quote: { fontFamily: SERIF_ITALIC, fontSize: 25, lineHeight: 32 },
  lead: { fontSize: 18, lineHeight: 26 }, // the first words of something to read
  head: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 22 },
  strong: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  small: { fontSize: 14, lineHeight: 19 },
  tiny: { fontSize: 12, lineHeight: 16 },
  side: { fontSize: 15, lineHeight: 20 }, tab: { fontSize: 11, lineHeight: 14 }, // the list at the left, wide and narrow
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
// What stands over the page: lighter in the dark version, unchanged in the white one.
export function Raised({ children }) {
  const was = useContext(Ctx);
  const value = useMemo(() => (was.C.dark ? { ...was, C: UP } : was), [was]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
// What customers see is ivory and gold only: their pages keep the white version, whatever this iPad's own look is.
export function Daylight({ children }) {
  const was = useContext(Ctx);
  const value = useMemo(() => ({ ...was, C: LIGHT }), [was]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
// Light words on a dark ground look bolder than they are, so the dark version takes the next thinner weight.
const THINNER = { 700: '600', 600: '500', bold: '600' };
export function thin(C, style) {
  if (!C.dark) return style;
  const f = StyleSheet.flatten(style) || {};
  return THINNER[f.fontWeight] ? [style, { fontWeight: THINNER[f.fontWeight] }] : style;
}
export const useLook = () => useContext(Ctx);
export const useC = () => useContext(Ctx).C;
// const useS = styles((C) => ({ box: { backgroundColor: C.card } }));   then   const s = useS();
export function styles(make) {
  const made = new Map();
  return () => { const C = useC(); if (!made.has(C)) made.set(C, StyleSheet.create(make(C))); return made.get(C); };
}
