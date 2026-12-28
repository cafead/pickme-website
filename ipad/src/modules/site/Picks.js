// Choices that are easier to see than to read: fonts, photo borders and Christmas looks.
import React from 'react';
import { Image, View } from 'react-native';
import { BASE } from '../../core/api';
import { openUrl } from '../../core/out';
import { R, S, useC } from '../../core/theme';
import { act, Btn, Grid, Press, Txt, Icons as I } from '../../ui';
import { BORDER, fontArt } from './art';
import { LOOKS } from './christmas';

// The website's fonts (app.js FONTS).
const FONTS = {
  display: ['Marcellus', 'Cormorant Garamond', 'Playfair Display', 'Cinzel', 'DM Serif Display', 'Italiana', 'Fraunces'],
  script: ['Allura', 'Great Vibes', 'Pinyon Script', 'Parisienne', 'Sacramento', 'Dancing Script'],
  body: ['Jost', 'Lora', 'Mulish', 'DM Sans', 'Nunito Sans', 'Karla', 'Plus Jakarta Sans'],
};
export const BORDERS = [
  ['none', 'Plain, no border', ''], ['gold', 'Gold line', 'Everyday'], ['snow', 'Snow', 'Christmas'], ['holly', 'Holly', 'Christmas'], ['lights', 'Fairy lights', 'Christmas'], ['candy', 'Candy canes', 'Christmas'],
  ['web', 'Spider web', 'Halloween'], ['pumpkin', 'Pumpkins', 'Halloween'], ['bats', 'Bats', 'Halloween'], ['hearts', 'Hearts', 'Valentine\'s'], ['petals', 'Rose petals', 'Valentine\'s, Mother\'s Day, Teej'],
  ['confetti', 'Confetti', 'New Year, Holi'], ['stars', 'Stars', 'New Year, Father\'s Day'], ['fireworks', 'Fireworks', 'New Year'], ['marigold', 'Marigold garland', 'Dashain, Tihar, Nepali New Year'], ['diyo', 'Diyo lamps', 'Tihar'],
  ['flags', 'Prayer flags', 'Losar, Buddha Jayanti'], ['balloons', 'Balloons', 'Birthdays, Children\'s Day'], ['sprinkles', 'Sprinkles', 'Celebrations'], ['bunting', 'Bunting', 'Teachers\' Day, parties'],
];
export function FontName({ name, color, height }) {
  const art = fontArt(name);
  if (!art) return <Txt t="head">{name}</Txt>;
  const k = height ? height / art[2] : 1;
  return <Image source={art[0]} style={{ width: art[1] * k, height: art[2] * k }} tintColor={color} resizeMode="contain" accessibilityLabel={name} />;
}
const Tile = ({ on, label, onPress, children, style }) => {
  const C = useC();
  return (
    <Press onPress={onPress} label={label} state={{ selected: on }} style={[{ borderRadius: R.md, borderWidth: 2, borderColor: on ? C.gold : C.line, backgroundColor: on ? C.goldSoft : C.card, padding: S.md, minHeight: 64, justifyContent: 'center' }, style]}>
      {children}
      {on ? <View style={{ position: 'absolute', right: 6, top: 6 }}><I.CircleCheck size={18} color={C.goldText} /></View> : null}
    </Press>
  );
};
const Named = ({ l, children }) => <View style={{ gap: S.sm }}><Txt t="small" c="soft" style={{ fontWeight: '600' }}>{l}</Txt>{children}</View>;

export function FontPick({ f, value, put }) {
  const C = useC();
  return <Named l={f.l}><Grid min={230} gap={S.sm}>{FONTS[f.kind].map((n) => <Tile key={n} on={value === n} label={n} onPress={() => put(n)}><View style={{ height: 40, justifyContent: 'center' }}><FontName name={n} color={C.ink} height={f.kind === 'body' ? 28 : 40} /></View></Tile>)}</Grid></Named>;
}
// The pictures show a white page, as on the website, also in the dark look.
export function BorderPick({ value, put }) {
  return (
    <Grid min={150} gap={S.sm}>
      {BORDERS.map(([id, name, when]) => (
        <Tile key={id} on={(value || 'gold') === id} label={[name, when].filter(Boolean).join(', ')} onPress={() => put(id)} style={{ gap: S.xs, minHeight: 176, justifyContent: 'flex-start' }}>
          <View style={{ backgroundColor: '#FBF6EE', borderRadius: R.sm, alignItems: 'center', overflow: 'hidden' }}><Image source={BORDER[id]} style={{ width: 124, height: 102 }} resizeMode="contain" /></View>
          <Txt t="small" style={{ fontWeight: '600' }}>{name}</Txt>{when ? <Txt t="tiny" c="faint">{when}</Txt> : null}
        </Tile>
      ))}
    </Grid>
  );
}
export function LookPick({ value, put }) {
  const C = useC();
  const at = value || 'velvetroyal';
  return (
    <View style={{ gap: S.md }}>
      <Grid min={260} gap={S.sm}>
        {LOOKS.map(([id, name, note, colours]) => (
          <Tile key={id} on={at === id} label={name} onPress={() => put(id)} style={{ gap: S.sm }}>
            <View style={{ flexDirection: 'row' }}>{colours ? colours.map((x, i) => <View key={x} style={{ width: 30, height: 30, borderRadius: 15, marginLeft: i ? -8 : 0, backgroundColor: x, borderWidth: 1, borderColor: C.line }} />) : <I.Sparkles size={30} color={C.goldText} strokeWidth={1.6} />}</View>
            <Txt t="strong">{name}</Txt>{note ? <Txt t="small" c="soft">{note}</Txt> : null}
          </Tile>
        ))}
      </Grid>
      <Btn small icon={I.ExternalLink} title="Try this look on the website" onPress={() => act(() => openUrl(`${BASE}/?xmas=${at}`))} style={{ alignSelf: 'flex-start' }} />
      <Txt t="small" c="faint">It opens in the browser and only you see it. Customers see a look only while it is switched on.</Txt>
    </View>
  );
}
