import React from 'react';
import { StyleSheet, View } from 'react-native';
import { R, S, SERIF, useC } from '../../core/theme';
import { dayName } from '../../core/format';
import { tick } from '../../core/haptic';
import { IconBtn, Icons, Pill, Press, Txt } from '../../ui';
import { KINDS } from './kinds';
import { costOf, mark } from './data';
import Photo from './Photo';

export function Heart({ r, style }) {
  const C = useC();
  return <IconBtn icon={({ size, color }) => <Icons.Heart size={size} color={r.heart ? C.bad : color} fill={r.heart ? C.bad : 'transparent'} strokeWidth={1.9} />} label={r.heart ? 'Take the heart away' : 'I love it'} style={style} testID="idea-heart" onPress={() => { tick(); mark(r, 'heart', !r.heart); }} />;
}
const facts = (r) => (r.kind === 'own' ? '' : r.date ? dayName(r.date) : costOf(r));

// The first idea of the newest set, as a magazine's cover: her own photo beside big words, or a large drawing.
export function Cover({ r, photo, wide, isNew, onPress }) {
  const C = useC();
  const K = KINDS[r.kind];
  return (
    <View style={{ backgroundColor: C.goldSoft, borderRadius: R.lg, overflow: 'hidden' }}>
      <Press still onPress={onPress} label={`${K.one}: ${r.title}`} testID="idea-cover" style={{ flexDirection: wide ? 'row' : 'column-reverse' }}>
        <View style={{ flex: wide ? 1.15 : undefined, padding: S.xl, gap: S.md, justifyContent: 'center', minHeight: wide ? 300 : undefined }}>
          <Txt style={{ fontFamily: SERIF, fontSize: wide ? 46 : 38, lineHeight: wide ? 50 : 42 }} maxFontSizeMultiplier={1.3}>{r.title}</Txt>
          <Txt c="soft" style={{ maxWidth: 440 }}>{r.line}</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, alignItems: 'center', paddingRight: wide ? 0 : 48 }}>{isNew ? <Pill tone="gold" text="New" style={{ backgroundColor: C.card }} /> : null}<Txt t="small" c="goldText" style={{ fontWeight: '600' }}>{K.one}{facts(r) ? `, ${facts(r)}` : ''}</Txt></View>
        </View>
        <Photo uri={photo} style={wide ? { flex: 1 } : { height: 240 }} instead={<View style={[{ alignItems: 'center', justifyContent: 'center' }, wide ? { flex: 0.7 } : { height: 130 }]}><K.icon size={wide ? 150 : 96} color={C.gold} strokeWidth={0.7} /></View>} />
      </Press>
      <Heart r={r} style={{ position: 'absolute', bottom: S.md, right: S.md, backgroundColor: C.card }} />
    </View>
  );
}
export default function IdeaCard({ r, photo, isNew, onPress }) {
  const C = useC();
  const K = KINDS[r.kind] || KINDS.own;
  return (
    <View style={{ backgroundColor: C.card, borderRadius: R.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line, overflow: 'hidden' }}>
      <Press still onPress={onPress} label={`${K.one}: ${r.title || r.text || 'My idea'}`} testID="idea-card">
        <Photo uri={photo} style={{ height: 170 }} instead={<K.icon size={34} color={C.gold} strokeWidth={1.2} style={{ marginTop: S.lg, marginLeft: S.lg, marginBottom: -S.xs }} />} />
        <View style={{ padding: S.lg, gap: S.sm, paddingBottom: 0 }}>
          <Txt style={{ fontFamily: SERIF, fontSize: 27, lineHeight: 30 }} maxFontSizeMultiplier={1.4}>{r.title || r.text || 'My idea'}</Txt>
          {(r.line || (r.title && r.text)) ? <Txt t="small" c="soft" numberOfLines={5} style={{ fontSize: 15, lineHeight: 21 }}>{r.line || r.text}</Txt> : null}
          {r.tried || isNew ? <View style={{ flexDirection: 'row', gap: S.xs }}>{isNew ? <Pill tone="gold" text="New" /> : null}{r.tried ? <Pill tone="ok" icon={Icons.Check} text="Tried" /> : null}</View> : null}
        </View>
      </Press>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: S.lg, paddingRight: S.xs, paddingBottom: S.xs }}><Txt t="small" c="faint" style={{ flex: 1 }}>{[K.one, facts(r)].filter(Boolean).join(', ')}</Txt><Heart r={r} /></View>
    </View>
  );
}
