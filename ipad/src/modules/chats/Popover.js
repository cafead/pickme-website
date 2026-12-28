// A small menu beside what was pressed. It lies over the conversation, not in a window of its own, so a sheet or the photo
// chooser can open straight after it. `at` = the place pressed, inside the box this is drawn in: { x, y, width, height }.
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { Press, Txt } from '../../ui';
import { R, S, styles, useC } from '../../core/theme';
import { appear } from '../../core/motion';

const WIDE = 252; const TALL = 46; const EDGE = S.md;
// items: [{ icon, text, bad, run, stay }]; `top` is drawn above the menu (emojis, the message itself), topHeight = its height.
export default function Popover({ at, items, onClose, right, top, topHeight = 0 }) {
  const C = useC(); const s = useS(); const still = useReducedMotion();
  const [box, setBox] = useState(null);
  const list = items.filter(Boolean);
  const high = topHeight + list.length * TALL;
  // Beside the thing pressed: under it, or as far up as it takes for the whole menu to show.
  const want = top ? at.y - 60 : at.y + at.height + S.xs;
  const y = box ? Math.max(EDGE, Math.min(want < 0 ? EDGE : want, box.height - high - EDGE)) : 0;
  const x = right ? { right: box ? Math.max(EDGE, box.width - at.x - at.width) : 0 } : { left: Math.max(EDGE, Math.min(at.x, box ? box.width - WIDE - EDGE : 0)) };
  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setBox(e.nativeEvent.layout)} accessibilityViewIsModal onAccessibilityEscape={onClose}>
      <Pressable accessibilityLabel="Close the menu" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: C.shade }]} testID="menu-shade" />
      {box ? (
        <Animated.View entering={still ? undefined : appear} pointerEvents="box-none" style={[{ position: 'absolute', top: y, gap: S.sm, alignItems: right ? 'flex-end' : 'flex-start' }, x]}>
          {top}
          <View style={s.menu} accessibilityRole="menu">
            {list.map((i, n) => (
              <Press key={i.text} still role="menuitem" label={i.text} onPress={() => { if (!i.stay) onClose(); i.run(); }} style={[s.item, n > 0 && s.line]}>
                <Txt c={i.bad ? 'bad' : 'ink'} style={{ flex: 1 }} numberOfLines={1}>{i.text}</Txt>
                <i.icon size={19} color={i.bad ? C.bad : C.soft} strokeWidth={1.9} />
              </Press>
            ))}
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}
const useS = styles((C) => ({
  menu: { width: WIDE, borderRadius: R.md, backgroundColor: C.card, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  item: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: TALL, paddingHorizontal: S.lg },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
}));
