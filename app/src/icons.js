// Interface icons (29 Dec 2026): line icons from Lucide (ISC licence, lucide.dev) as a small font, assets/icons.ttf,
// holding only the icons named here. No new native part: the store apps (runtimes n3 and n4) already carry Expo's font
// loader (ExpoFontLoader). Where the font cannot be loaded the old symbols show instead, so a button is never empty.
// One size (20) and one stroke everywhere; see app/DESIGN.md. To add an icon: subset the Lucide font again with the
// new name and put its code here.
import React, { useEffect, useState } from 'react';
import { Platform, Text } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { Asset } from 'expo-asset';

const FAMILY = 'PmIcons';
const FONT = require('../assets/icons.ttf');

const CODES = {
  house: 0xe0f5, coffee: 0xe096, cake: 0xe344, 'message-circle': 0xe116, 'receipt-text': 0xe5ac,
  'user-round': 0xe468, 'calendar-days': 0xe2b9, phone: 0xe133, 'map-pin': 0xe111, gift: 0xe0e1,
  'users-round': 0xe46e, 'circle-question-mark': 0xe082, 'lock-keyhole': 0xe531, settings: 0xe154,
  'file-text': 0xe0cc, 'log-out': 0xe10e, bell: 0xe059, 'a-large-small': 0xe587, download: 0xe0b2,
  'key-round': 0xe4a3, smartphone: 0xe163, fingerprint: 0xe2cb, 'scan-face': 0xe371, 'trash-2': 0xe18e,
  camera: 0xe064, image: 0xe0f6, megaphone: 0xe235, snowflake: 0xe165, vibrate: 0xe223, 'chevron-right': 0xe06f,
  'chevron-left': 0xe06e, 'chevron-down': 0xe06d, 'chevron-up': 0xe070, x: 0xe1b2, check: 0xe06c,
  'check-check': 0xe38e, plus: 0xe13d, minus: 0xe11c, search: 0xe151, heart: 0xe0f2, star: 0xe176, bike: 0xe1d2,
  'shopping-bag': 0xe15b, history: 0xe1f5, 'rotate-ccw': 0xe148, 'ferris-wheel': 0xe47f, pin: 0xe259, reply: 0xe22a,
  forward: 0xe229, copy: 0xe09e, pencil: 0xe1f9, info: 0xe0f9, play: 0xe13c, pause: 0xe12e, mic: 0xe118,
  send: 0xe152, clock: 0xe087, 'triangle-alert': 0xe193, ban: 0xe051, 'graduation-cap': 0xe234,
  'briefcase-business': 0xe5d5, 'arrow-right': 0xe049, leaf: 0xe2de, 'external-link': 0xe0b9, utensils: 0xe2f6,
  'square-pen': 0xe172, 'circle-check': 0xe226, 'heart-fill': 0xf8f0, 'star-fill': 0xf8f1,
};
// Shown only when the font could not be loaded.
const OLD = {
  house: '⌂', coffee: '☕', cake: '🎂', 'message-circle': '💬', 'receipt-text': '🧾', 'user-round': '☺', 'calendar-days': '📅', phone: '📞', 'map-pin': '📍',
  gift: '🎁', 'users-round': '🤝', 'circle-question-mark': '?', 'lock-keyhole': '🔒', settings: '⚙︎', 'file-text': '📄', 'log-out': '↪', bell: '🔔', 'a-large-small': 'Aa',
  download: '↓', 'key-round': '🔑', smartphone: '📱', fingerprint: '👆', 'scan-face': '🙂', 'trash-2': '🗑', camera: '📷', image: '🖼', megaphone: '📣', snowflake: '❄︎', vibrate: '📳',
  'chevron-right': '›', 'chevron-left': '‹', 'chevron-down': '⌄', 'chevron-up': '⌃', x: '✕', check: '✓', 'check-check': '✓✓', plus: '+', minus: '−', search: '🔍', heart: '♡', 'heart-fill': '♥',
  star: '☆', 'star-fill': '★', bike: '🛵', 'shopping-bag': '🛍', history: '↻', 'rotate-ccw': '↻', 'ferris-wheel': '🎡', pin: '📌', reply: '↩', forward: '↪', copy: '⧉', pencil: '✎', info: 'ⓘ', play: '▶',
  pause: '❚❚', mic: '🎤', send: '➤', clock: '🕓', 'triangle-alert': '⚠︎', ban: '🚫', 'graduation-cap': '🎓', 'briefcase-business': '💼', 'arrow-right': '→', leaf: '🌿', 'external-link': '↗',
  utensils: '🍴', 'square-pen': '✎', 'circle-check': '✓',
};

let state = 'wait'; // wait (nothing drawn yet) | on | off (the old symbols)
const subs = new Set();
const set = (v) => { if (state === v) return; state = v; subs.forEach((f) => f(v)); };
async function load() {
  try {
    const asset = Asset.fromModule(FONT);
    if (Platform.OS === 'web') {
      const face = new window.FontFace(FAMILY, `url(${asset.uri})`);
      await face.load();
      document.fonts.add(face);
    } else {
      const loader = requireOptionalNativeModule('ExpoFontLoader');
      if (!loader || !loader.loadAsync) { set('off'); return; }
      const have = loader.getLoadedFonts ? loader.getLoadedFonts() : [];
      if (!have.includes(FAMILY)) {
        await asset.downloadAsync();
        if (!asset.localUri) { set('off'); return; }
        await loader.loadAsync(FAMILY, asset.localUri);
      }
    }
    set('on');
  } catch (e) { set('off'); }
}
load();
setTimeout(() => { if (state === 'wait') set('off'); }, 2500); // a slow or stuck load: symbols now, icons when they come

export const hasIcon = (name) => Object.prototype.hasOwnProperty.call(CODES, name);
export function Icon({ name, size = 20, color = '#4A3220', style }) {
  const [st, setSt] = useState(state);
  useEffect(() => { subs.add(setSt); setSt(state); return () => { subs.delete(setSt); }; }, []);
  const box = { width: size, height: size, lineHeight: size, textAlign: 'center', color, includeFontPadding: false };
  const on = st === 'on' && hasIcon(name);
  return (
    <Text allowFontScaling={false} accessible={false} accessibilityElementsHidden importantForAccessibility="no" aria-hidden selectable={false}
      style={[box, on ? { fontFamily: FAMILY, fontSize: size, fontWeight: '400' } : { fontSize: Math.round(size * 0.85) }, style]}>
      {on ? String.fromCharCode(CODES[name]) : st === 'wait' ? '' : OLD[name] || ''}
    </Text>
  );
}
