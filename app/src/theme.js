import { Platform } from 'react-native';

// Ivory and gold, like the website.
export const C = {
  bg: '#FAF6EF',
  card: '#FFFDF9',
  ink: '#2B2118',
  muted: '#6F604F',
  gold: '#A8843A',
  goldDark: '#8A6A2A',
  goldSoft: '#EFE5CF',
  brown: '#4A3220',
  line: '#E6DCCB',
  ok: '#3F7D4E',
  okSoft: '#E3F0E5',
  bad: '#A33A2B',
  badSoft: '#F6E2DE',
  shade: 'rgba(43,33,24,0.45)',
};

export const SERIF = Platform.select({ android: 'serif', ios: 'Georgia', default: 'Georgia, serif' });

export const shadow = Platform.select({
  android: { elevation: 2 },
  default: { shadowColor: '#3B2A1A', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
});

// Design tokens (29 Dec 2026); the rules behind them are in app/DESIGN.md.
export const S = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, huge: 48 }; // spacing
export const R = { s: 8, m: 12, l: 14, sheet: 20, pill: 999 }; // corners: controls, cards, big cards and photos, sheets, tags
export const NUM = { fontVariant: ['tabular-nums'] }; // prices, counts and times line up
export const T = {
  page: { fontFamily: SERIF, color: C.brown, fontSize: 28, lineHeight: 34 }, // one a screen
  section: { fontFamily: SERIF, color: C.brown, fontSize: 22, lineHeight: 28 },
  head: { color: C.brown, fontSize: 16, lineHeight: 22, fontWeight: '600' }, // the name of a card or row
  body: { color: C.ink, fontSize: 15, lineHeight: 22 },
  small: { color: C.muted, fontSize: 13, lineHeight: 18 },
  label: { color: C.muted, fontSize: 13, lineHeight: 18, fontWeight: '600' }, // above a group of choices or a box
  price: { color: C.brown, fontSize: 15, lineHeight: 22, fontWeight: '600', fontVariant: ['tabular-nums'] },
};
